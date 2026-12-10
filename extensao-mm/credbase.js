// Roda dentro do CredBase (MK Consig), na sessão que o Anderson já abriu.
// Quando a extensão pede, lê a listagem de contratos da filial MM (em andamento) sem mexer na tela, e devolve as linhas.
(() => {
  if (window.top !== window || window.__mmCredBase) return; window.__mmCredBase = true;
  const DIAS = 120;
  const num = (s) => { const t = (s || "").replace(/[^\d,.-]/g, ""); if (!t) return null; const n = Number(t.replace(/\./g, "").replace(",", ".")); return isNaN(n) ? null : n; };
  const data = (s) => { const m = (s || "").match(/(\d{2})\/(\d{2})\/(\d{2,4})/); if (!m) return null; return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2]}-${m[1]}`; };
  const dataBR = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const URL_LISTA = location.origin + "/consig_contratos_listagem.php";
  const acharForm = (doc) => [...doc.querySelectorAll("form")].find((f) => f.querySelector('[name="data_inicial"]'));

  function camposDoForm(form) {
    const out = [];
    for (const el of form.querySelectorAll("input, select, textarea")) {
      const nome = el.getAttribute("name"); if (!nome || el.disabled) continue;
      const tag = el.tagName.toLowerCase(), tipo = (el.getAttribute("type") || "text").toLowerCase();
      if (tag === "select") {
        const sel = el.querySelector("option[selected]") || el.querySelector("option");
        if (el.multiple) el.querySelectorAll("option[selected]").forEach((o) => out.push([nome, o.value]));
        else if (sel) out.push([nome, sel.value]);
      } else if (tipo === "checkbox" || tipo === "radio") { if (el.hasAttribute("checked")) out.push([nome, el.value || "on"]); }
      else if (!["button", "submit", "file", "image", "reset"].includes(tipo)) out.push([nome, tag === "textarea" ? el.textContent : (el.getAttribute("value") || "")]);
    }
    return out;
  }

  async function ler() {
    // pega o formulário "limpo" do servidor (não usa os filtros que estão na tela do Anderson)
    const pagina = await (await fetch(URL_LISTA, { credentials: "include" })).text();
    const doc = new DOMParser().parseFromString(pagina, "text/html");
    const form = acharForm(doc);
    if (!form) return { erro: "Não achei a listagem do CredBase (sessão caiu? faça login no CredBase)." };
    const optFilial = [...form.querySelectorAll('[name="id_filial"] option')].find((o) => /MM\s*CREDITO/i.test(o.textContent));
    const fixos = {
      id_filial: optFilial ? optFilial.value : "f_25", id_banco: "IND", tipo_contrato: "IND", id_convenio: "IND", cpf: "", codigoContrato: "",
      digitacao_situacao: "ALL", libera_situacao: "ALL", id_motivo: "IND", tipo_op_cartos: "0", agente: "IND", perfil: "IND",
      flag_conf_comissao: "ALL", formalizacao_situacao: "ALL", id_localizacao: "IND", formalizacao_tipo: "ALL",
      formalizacao_responsabilidade: "ALL", formalizacao_id_local: "ALL", marcacoes_status: "TODAS",
      data_final: "", data_averb_inicial: "", data_averb_final: "", data_libera_inicial: "", data_libera_final: "",
      formalizacao_data_ini: "", formalizacao_data_fim: "",
    };
    const base = camposDoForm(form).filter(([k]) => !(k in fixos) && !/^filtro_situacao_|^esteira|^data_inicial$|^pg$/.test(k));
    const porId = new Map(); let completo = false;
    for (let pg = 1; pg <= 30; pg++) {
      const corpo = new URLSearchParams();
      base.forEach(([k, v]) => corpo.append(k, v));
      Object.entries(fixos).forEach(([k, v]) => corpo.append(k, v));
      ["INICIADO", "EM_AVERBACAO", "AVERBADO", "CANCELADO"].forEach((v, i) => corpo.append("filtro_situacao_" + (i + 1), v));
      corpo.append("data_inicial", dataBR(new Date(Date.now() - DIAS * 864e5)));
      corpo.append("pg", pg === 1 ? "" : String(pg));
      const html = await (await fetch(URL_LISTA, { method: "POST", body: corpo, credentials: "include" })).text();
      const d = new DOMParser().parseFromString(html, "text/html");
      const trs = [...d.querySelectorAll("tr")];
      const cab = trs.find((t) => /CPF/.test(t.textContent) && /Esteira/.test(t.textContent) && t.children.length > 15);
      if (!cab) { completo = pg > 1 || /Nenhum|N[ãa]o foram encontrad/i.test(html); break; }
      const nomes = [...cab.children].map((c) => c.textContent.replace(/\s+/g, " ").trim());
      const col = (re) => nomes.findIndex((n) => re.test(n));
      const c = { id: col(/^N.{0,2}\s*Contrato/i), est: col(/^Esteira$/i), sit: col(/^Situa/i), ini: col(/^In[ií]cio/i), cli: col(/^Cliente/i), cpf: col(/^CPF/i),
        vend: col(/^Vendedor/i), banco: col(/^Banco$/i), lib: col(/^Libera/i), tot: col(/^Total$/i), parc: col(/^Parcela/i), prazo: col(/^Prazo/i), tab: col(/^Tabela/i) };
      let novos = 0;
      for (const tr of trs) {
        const cel = [...tr.children].map((x) => x.textContent.replace(/\s+/g, " ").trim());
        if (cel.length < 15 || !/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(cel[c.cpf] || "")) continue;
        const id = (cel[c.id] || "").replace(/\D/g, ""); if (!id || porId.has(id)) continue;
        novos++;
        porId.set(id, { cb_id: id, cpf: cel[c.cpf], cliente: cel[c.cli], banco: cel[c.banco], esteira: cel[c.est], situacao: cel[c.sit],
          inicio: data(cel[c.ini]), total: num(cel[c.tot]), parcela: num(cel[c.parc]), liberacao: num(cel[c.lib]), prazo: num(cel[c.prazo]), tabela: cel[c.tab], vendedor: cel[c.vend] });
      }
      if (!novos) { completo = true; break; }
    }
    return { linhas: [...porId.values()], completo };
  }

  chrome.runtime.onMessage.addListener((msg, _s, responder) => {
    if (!msg || msg.tipo !== "cb-ler") return;
    ler().then(responder).catch((e) => responder({ erro: String(e && e.message || e) }));
    return true;
  });
})();
