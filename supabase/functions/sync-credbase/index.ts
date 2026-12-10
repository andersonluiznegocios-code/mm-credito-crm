// Robô CredBase → Sistema MM
// Modo principal (extensão): a extensão da MM lê a listagem pela sessão do CredBase aberta no Chrome do Anderson
// e manda as linhas pelo sistema MM logado. Modo antigo (login próprio) fica como reserva, com o agendamento desligado.
import { createClient } from "npm:@supabase/supabase-js@2";
import { DOMParser } from "npm:linkedom@0.18.5";

const BASE = "https://mkconsig.blueservice.app";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const DIAS_PARA_TRAS = 120;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- sessão HTTP com cookies ----------
class Sessao {
  cookies = new Map<string, string>();
  guardar(r: Response) {
    // @ts-ignore getSetCookie existe no Deno
    const lista: string[] = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    for (const c of lista) {
      const [par] = c.split(";");
      const i = par.indexOf("=");
      if (i > 0) this.cookies.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
    }
  }
  cab(extra: Record<string, string> = {}) {
    return { "User-Agent": UA, Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "), ...extra };
  }
  async ir(caminho: string, init: RequestInit = {}, saltos = 6): Promise<{ r: Response; html: string; url: string }> {
    let url = caminho.startsWith("http") ? caminho : BASE + "/" + caminho.replace(/^\//, "");
    let r: Response;
    let opts: RequestInit = { ...init, redirect: "manual", headers: this.cab((init.headers as Record<string, string>) || {}) };
    for (let i = 0; ; i++) {
      r = await fetch(url, opts);
      this.guardar(r);
      const loc = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && loc && i < saltos) {
        url = new URL(loc, url).toString();
        opts = { method: "GET", redirect: "manual", headers: this.cab() };
        continue;
      }
      break;
    }
    const buf = new Uint8Array(await r.arrayBuffer());
    const ct = r.headers.get("content-type") || "";
    let html = new TextDecoder(/8859-1|latin1|windows-1252/i.test(ct) ? "windows-1252" : "utf-8").decode(buf);
    if (!/charset/i.test(ct) && html.includes("�")) html = new TextDecoder("windows-1252").decode(buf);
    return { r, html, url };
  }
}

const num = (s: string) => {
  const t = (s || "").replace(/[^\d,.-]/g, "");
  if (!t) return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return isNaN(n) ? null : n;
};
const data = (s: string) => {
  const m = (s || "").match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
  if (!m) return null;
  const ano = m[3].length === 2 ? "20" + m[3] : m[3];
  return `${ano}-${m[2]}-${m[1]}`;
};
const hoje = (menosDias = 0) => {
  const d = new Date(Date.now() - 3 * 3600e3 - menosDias * 86400e3);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
};

// monta os campos do formulário como o navegador faria
function camposDoForm(form: any): [string, string][] {
  const out: [string, string][] = [];
  for (const el of form.querySelectorAll("input, select, textarea")) {
    const nome = el.getAttribute("name");
    if (!nome || el.hasAttribute("disabled")) continue;
    const tag = el.tagName.toLowerCase();
    const tipo = (el.getAttribute("type") || "text").toLowerCase();
    if (tag === "select") {
      const sel = el.querySelector("option[selected]") || el.querySelector("option");
      if (el.hasAttribute("multiple")) { for (const o of el.querySelectorAll("option[selected]")) out.push([nome, o.getAttribute("value") ?? o.textContent]); }
      else if (sel) out.push([nome, sel.getAttribute("value") ?? sel.textContent ?? ""]);
    } else if (tipo === "checkbox" || tipo === "radio") {
      if (el.hasAttribute("checked")) out.push([nome, el.getAttribute("value") ?? "on"]);
    } else if (!["button", "submit", "file", "image", "reset"].includes(tipo)) {
      out.push([nome, tag === "textarea" ? el.textContent ?? "" : el.getAttribute("value") ?? ""]);
    }
  }
  return out;
}

async function lerCredBase(usuario: string, senha: string) {
  const s = new Sessao();
  await s.ir("index.php");
  const login = await s.ir("autenticacao_login.php", {
    method: "POST",
    body: new URLSearchParams({ username: usuario, passwd: senha }),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: BASE + "/index.php" },
  });
  const pag = await s.ir("consig_contratos_listagem.php", { headers: { Referer: BASE + "/" } });
  const doc = new DOMParser().parseFromString(pag.html, "text/html");
  const form = [...doc.querySelectorAll("form")].find((f: any) => f.querySelector('[name="data_inicial"]'));
  if (!form) {
    const txt = (login.html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200);
    if (/duplo|fator|c[oó]digo de verifica/i.test(login.html)) throw new Error("O CredBase pediu verificação em duas etapas. O robô não consegue passar por ela.");
    throw new Error("Não consegui entrar no CredBase (usuário/senha ou tela de login mudou). Resposta: " + txt);
  }
  const base = camposDoForm(form);
  const sits = ["filtro_situacao_1", "filtro_situacao_2", "filtro_situacao_3", "filtro_situacao_4"].map((n) => {
    const el = form.querySelector(`[name="${n}"]`);
    return [n, el?.getAttribute("value") || ""] as [string, string];
  }).filter(([, v]) => v);

  const porId = new Map<string, Record<string, unknown>>();
  for (let pg = 1; pg <= 20; pg++) {
    const corpo = new URLSearchParams();
    for (const [k, v] of base) {
      if (k.startsWith("filtro_situacao_") || k === "data_inicial" || k === "data_final" || k === "pg") continue;
      corpo.append(k, v);
    }
    for (const [k, v] of sits) corpo.append(k, v);
    corpo.set("data_inicial", hoje(DIAS_PARA_TRAS));
    corpo.set("data_final", "");
    corpo.set("pg", pg === 1 ? "" : String(pg));
    const r = await s.ir("consig_contratos_listagem.php", {
      method: "POST", body: corpo,
      headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: BASE + "/consig_contratos_listagem.php" },
    });
    const d = new DOMParser().parseFromString(r.html, "text/html");
    const linhas = [...d.querySelectorAll("tr")];
    const cab = linhas.find((tr: any) => /CPF/.test(tr.textContent) && /Esteira/.test(tr.textContent) && tr.querySelectorAll("th,td").length > 15);
    if (!cab) break;
    const nomes = [...cab.querySelectorAll("th,td")].map((c: any) => c.textContent.replace(/\s+/g, " ").trim());
    const col = (re: RegExp) => nomes.findIndex((n) => re.test(n));
    const c = {
      id: col(/^N.{0,2}\s*Contrato/i), esteira: col(/^Esteira$/i), sit: col(/^Situa/i), ini: col(/^In[ií]cio/i),
      cli: col(/^Cliente/i), cpf: col(/^CPF/i), vend: col(/^Vendedor/i), banco: col(/^Banco$/i), lib: col(/^Libera/i),
      total: col(/^Total/i), parc: col(/^Parcela/i), prazo: col(/^Prazo/i), tab: col(/^Tabela/i),
    };
    let novos = 0;
    for (const tr of linhas) {
      const cel = [...tr.querySelectorAll("td")].map((x: any) => x.textContent.replace(/\s+/g, " ").trim());
      if (cel.length < 15) continue;
      const cpf = cel[c.cpf] || "";
      if (!/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(cpf)) continue;
      const id = (cel[c.id] || "").replace(/\D/g, "");
      if (!id || porId.has(id)) continue;
      novos++;
      porId.set(id, {
        cb_id: id, cpf, cliente: cel[c.cli], banco: cel[c.banco], esteira: cel[c.esteira], situacao: cel[c.sit],
        inicio: data(cel[c.ini]), total: num(cel[c.total]), parcela: num(cel[c.parc]), liberacao: num(cel[c.lib]),
        prazo: num(cel[c.prazo]), tabela: cel[c.tab], vendedor: cel[c.vend],
      });
    }
    if (!novos) break;
  }
  return [...porId.values()];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adm = createClient(url, service, { auth: { persistSession: false } });

  // quem pode chamar: o agendamento (x-sync-secret) ou um usuário com permissão de mover esteira
  let origem = "robo";
  let segredo = Deno.env.get("SYNC_SECRET");
  if (!segredo) {
    const { data: sg } = await adm.from("sis_robo_segredo").select("segredo").eq("id", 1).maybeSingle();
    segredo = sg?.segredo;
  }
  if (!(segredo && req.headers.get("x-sync-secret") === segredo)) {
    const quem = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: ok } = await quem.rpc("sis_pode", { p_chave: "esteira_mover" });
    if (!ok) return resp({ error: "Sem permissão" }, 403);
    origem = "manual";
  }

  // Modo extensão: a extensão da MM leu a listagem pela sessão do CredBase aberta no Chrome do Anderson
  // e mandou as linhas prontas (via sistema MM logado). Não faz login no CredBase, então não derruba a sessão dele.
  let corpo: any = {};
  try { corpo = await req.json(); } catch (_) { corpo = {}; }
  if (Array.isArray(corpo?.linhas)) {
    try {
      const linhas = corpo.linhas.slice(0, 3000).filter((l: any) => l && /^\d+$/.test(String(l.cb_id || "")) && /\d{11}/.test(String(l.cpf || "").replace(/\D/g, "")));
      if (!linhas.length) return resp({ error: "Nenhuma linha válida" }, 400);
      const { data, error } = await adm.rpc("sis_credbase_aplicar", { p_linhas: linhas, p_origem: "extensao" });
      if (error) throw error;
      // lista completa dos em andamento: o que estava vinculado e sumiu da lista provavelmente averbou ou cancelou no CredBase
      let sumiram = 0;
      if (corpo.completo === true) {
        const ids = linhas.map((l: any) => String(l.cb_id));
        await adm.from("sis_credbase_contratos").update({ status: "vinculado", obs: null }).in("cb_id", ids).not("contrato_id", "is", null).like("obs", "Saiu da lista%");
        const { data: lst } = await adm.from("sis_credbase_contratos").select("cb_id").eq("status", "vinculado").eq("situacao", "Iniciado").not("cb_id", "in", `(${ids.join(",")})`);
        for (const r of lst || []) {
          await adm.from("sis_credbase_contratos").update({ status: "conferir", obs: "Saiu da lista de em andamento do CredBase: confira se averbou ou cancelou" }).eq("cb_id", r.cb_id);
          sumiram++;
        }
      }
      return resp({ ok: true, ...data, sumiram });
    } catch (e) {
      const msg = String((e as Error)?.message || e).slice(0, 500);
      await adm.rpc("sis_credbase_erro", { p_erro: msg, p_origem: "extensao" });
      return resp({ error: msg }, 500);
    }
  }

  const usuario = Deno.env.get("CREDBASE_USUARIO");
  const senha = Deno.env.get("CREDBASE_SENHA");
  if (!usuario || !senha) {
    const msg = "Falta cadastrar os segredos CREDBASE_USUARIO e CREDBASE_SENHA no Supabase.";
    await adm.rpc("sis_credbase_erro", { p_erro: msg, p_origem: origem });
    return resp({ error: msg }, 400);
  }
  try {
    const linhas = await lerCredBase(usuario, senha);
    const { data, error } = await adm.rpc("sis_credbase_aplicar", { p_linhas: linhas, p_origem: origem });
    if (error) throw error;
    return resp({ ok: true, ...data });
  } catch (e) {
    const msg = String((e as Error)?.message || e).slice(0, 500);
    await adm.rpc("sis_credbase_erro", { p_erro: msg, p_origem: origem });
    return resp({ error: msg }, 500);
  }
});
