// Cria acesso de usuário já confirmado (sem mandar e-mail). Só quem tem a permissão 'usuarios'.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";

    const quem = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: podeU, error: ePode } = await quem.rpc("sis_pode", { p_chave: "usuarios" });
    if (ePode || !podeU) return resp({ error: "Sem permissão para criar usuários" }, 403);
    const { data: meuPerfil } = await quem.rpc("sis_meu_perfil");

    const { nome, email, senha, perfil, equipe } = await req.json();
    const em = String(email || "").trim().toLowerCase();
    if (!nome || !em || String(senha || "").length < 6) return resp({ error: "Preencha nome, e-mail e senha (mín. 6)" }, 400);
    const perfis = ["master", "gerente", "supervisor", "backoffice", "operador"];
    const pf = perfis.includes(perfil) ? perfil : "operador";
    if (pf === "master" && meuPerfil !== "master") return resp({ error: "Só o Master cria outro Master" }, 403);

    const adm = createClient(url, service, { auth: { persistSession: false } });
    let id: string | undefined;
    const { data: novo, error: eNovo } = await adm.auth.admin.createUser({
      email: em, password: senha, email_confirm: true, user_metadata: { nome },
    });
    if (novo?.user) id = novo.user.id;
    else if (eNovo && /registered|exists/i.test(eNovo.message)) {
      const { data: idEx } = await quem.rpc("sis_id_por_email", { p_email: em });
      id = idEx as string;
      if (id) await adm.auth.admin.updateUserById(id, { password: senha, email_confirm: true });
    } else if (eNovo) return resp({ error: eNovo.message }, 400);
    if (!id) return resp({ error: "Não consegui localizar o usuário" }, 400);

    const { error: eU } = await adm.from("sis_usuarios").upsert({
      id, nome: String(nome).trim(), email: em, perfil: pf, equipe: (equipe || "").trim() || null, ativo: true,
    });
    if (eU) return resp({ error: eU.message }, 400);
    return resp({ ok: true, id });
  } catch (e) {
    return resp({ error: String((e as Error)?.message || e) }, 500);
  }
});
