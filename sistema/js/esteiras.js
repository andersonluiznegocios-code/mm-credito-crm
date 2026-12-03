// =====================================================================
// ESTEIRAS · ALTERAÇÃO EM LOTE · DEVOLVER PARA AJUSTE / REENVIAR
// =====================================================================
const SEL_CONTRATO = "*, sis_clientes(nome, cpf), sis_contrato_dividas(banco_credor)";

function colunasContrato(c, comSel = true) {
  const est = achar("esteiras", c.esteira_id);
  const dias = diasDesde(c.esteira_desde), uteis = diasUteisDesde(c.esteira_desde);
  const horas = Math.max(0, Math.floor((Date.now() - new Date(c.esteira_desde)) / 3600000)) % 24;
  return `${comSel ? `<td><input type="checkbox" class="selc" value="${c.id}" onclick="event.stopPropagation()"></td>` : ""}
    <td style="white-space:nowrap"><span class="lapis" title="Abrir contrato">✎</span> <b>${c.id}</b></td><td>${esc(c.codigo_provisorio || "")}</td>
    <td>${c.operacao_id ? `<a href="#/operacao?id=${c.operacao_id}" onclick="event.stopPropagation()">${c.operacao_id}</a>` : "-"}</td>
    <td>${esc(SITUACAO[c.situacao])}</td><td>${dt(c.criado_em)}</td>
    <td>${esc(c.sis_clientes?.nome || "")}</td><td style="white-space:nowrap">${cpfFmt(c.sis_clientes?.cpf)}</td>
    <td>${esc(nomeDe("convenios", c.convenio_id))}</td><td>${esc(nomeDe("bancos", c.banco_id))}</td>
    <td class="num">${brl(c.parcela)}</td><td>${esc((c.sis_contrato_dividas || []).map((d) => d.banco_credor).join(", "))}</td>
    <td class="num"><b>${brl(c.valor_producao)}</b></td><td class="num">${brl(c.liberacao)}</td><td class="num">${brl(c.total)}</td>
    <td>${(c.pendencias || []).map((p) => `<span class="chip" title="${p === "documento_pendente" ? "Abra o contrato para ver quais documentos faltam" : ""}" style="background:${PENDENCIAS[p]?.[1]}">${esc(PENDENCIAS[p]?.[0] || p)}</span>`).join(" ")}${c.devolvido ? ' <span class="tag amarela" title="' + esc(c.devolvido_motivo) + '">↩ devolvido</span>' : ""}</td>
    <td>${esc(c.tipo_contrato)}</td><td>${esc(c.equipe || "")}</td><td>${esc(nomeDe("tabelas", c.tabela_id))}</td><td>${c.prazo || ""}</td>
    <td>${esc(nomeDe("usuarios", c.vendedor_id))}</td>
    <td>${chipEsteira(est)}</td>
    <td style="white-space:nowrap">${dias} dia(s) · ${uteis} útil(eis) · ${String(horas).padStart(2, "0")}h</td>
    <td>${esc(c.comentarios || "")}</td>`;
}
const CAB_CONTRATO = `<th>Cód.</th><th>Cód. provisório</th><th>Operação</th><th>Situação</th><th>Início</th><th>Cliente</th><th>CPF</th><th>Convênio</th><th>Banco</th><th class="num">Parcela</th><th>Bancos quitados</th><th class="num">Valor produção</th><th class="num">Liberação</th><th class="num">Total</th><th>Pendências</th><th>Tipo</th><th>Equipe</th><th>Tabela</th><th>Prazo</th><th>Vendedor</th><th>Esteira</th><th>Tempo na esteira</th><th>Comentários</th>`;
const LEGENDA = `<div class="legenda"><b>Legenda:</b>${Object.values(PENDENCIAS).map(([n, c]) => `<span style="--c:${c}">${n}</span>`).join("")}<span style="--c:#fff3cd">Devolvido para ajuste</span></div>`;

function aplicarFiltrosContrato(qy, f) {
  if (f.cpf) qy = qy.eq("sis_clientes.cpf", soDig(f.cpf).padStart(11, "0"));
  if (f.banco) qy = qy.eq("banco_id", f.banco);
  if (f.convenio) qy = qy.eq("convenio_id", f.convenio);
  if (f.vendedor) qy = qy.eq("vendedor_id", f.vendedor);
  if (f.digitacao) qy = qy.eq("digitacao_situacao", f.digitacao);
  if (f.liberacao) qy = qy.eq("liberacao_situacao", f.liberacao);
  if (f.formalizacao) qy = qy.eq("formalizacao_situacao", f.formalizacao);
  if (f.devolvido) qy = qy.eq("devolvido", true);
  if (f.pendencia) qy = qy.contains("pendencias", [f.pendencia]);
  return qy;
}
function filtrosContratoHTML(f) {
  return `<div class="linha-filtros">
    <label>CPF<input class="campo peq" id="fCpf" value="${esc(f.cpf || "")}"></label>
    <label>Banco<select class="campo" id="fBanco">${opcoes(S.cache.bancos.filter((b) => b.opera), f.banco, "Indiferente")}</select></label>
    <label>Convênio<select class="campo" id="fConv">${opcoes(S.cache.convenios, f.convenio, "Indiferente")}</select></label>
    ${pode("contratos_ver_todos") ? `<label>Vendedor<select class="campo" id="fVend">${opcoes(S.cache.usuarios, f.vendedor, "Indiferente")}</select></label>` : ""}
    <label>Digitação<select class="campo" id="fDig">${opcoesObj({ pendente: "Pendente", digitado: "Digitado", indisponivel: "Indisponível" }, f.digitacao, "Indiferente")}</select></label>
    <label>Formalização<select class="campo" id="fForm">${opcoesObj({ pendente: "Pendente", formalizado: "Formalizado" }, f.formalizacao, "Indiferente")}</select></label>
    <label>Liberação<select class="campo" id="fLib">${opcoesObj({ indisponivel: "Indisponível", pendente: "Pendente", realizada: "Realizada" }, f.liberacao, "Indiferente")}</select></label>
    <label>Pendência<select class="campo" id="fPend">${opcoesObj(Object.fromEntries(Object.entries(PENDENCIAS).map(([k, v]) => [k, v[0]])), f.pendencia, "Indiferente")}</select></label>
    <label><span><input type="checkbox" id="fDev" ${f.devolvido ? "checked" : ""}> Só devolvidos</span></label>
  </div>`;
}
function lerFiltrosContrato() {
  return { cpf: $("#fCpf")?.value || "", banco: $("#fBanco")?.value || "", convenio: $("#fConv")?.value || "", vendedor: $("#fVend")?.value || "", digitacao: $("#fDig")?.value || "", formalizacao: $("#fForm")?.value || "", liberacao: $("#fLib")?.value || "", pendencia: $("#fPend")?.value || "", devolvido: $("#fDev")?.checked ? "1" : "" };
}
const paramsStr = (o) => Object.entries(o).filter(([, v]) => v !== "" && v !== undefined && v !== null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

Rotas.esteiras = {
  modulo: "consig", titulo: "Consignado - Esteiras", trilha: "Crédito Consignado >> BackOffice >> Esteiras",
  async render(el, p) {
    const todos = await q(sb.from("sis_contratos").select("esteira_id, total, esteira_desde").limit(100000));
    const resumoE = {};
    todos.forEach((c) => { const r = (resumoE[c.esteira_id] ||= { n: 0, v: 0 }); r.n++; r.v += Number(c.total); });
    const est = S.cache.esteiras.filter((e) => e.ativo);
    const sel = p.e ? achar("esteiras", p.e) : null;
    el.innerHTML = `
      <div class="painel centro" style="max-width:900px"><div class="cab">Selecionar esteira</div><div class="corpo" style="text-align:center">
        <select class="campo" id="selEst" style="min-width:380px"><option value="">Selecione…</option>${est.map((e) => `<option value="${e.id}" ${sel?.id === e.id ? "selected" : ""}>${esc(e.nome)} (${resumoE[e.id]?.n || 0})</option>`).join("")}</select>
        <a style="margin-left:12px;cursor:pointer" onclick="ir('esteiras?lista=1')">Ver lista completa</a></div></div>
      <div id="corpoEst"></div>`;
    $("#selEst").onchange = (e) => ir("esteiras?e=" + e.target.value);
    const corpo = $("#corpoEst");
    if (!sel) {
      corpo.innerHTML = `<div class="painel centro" style="max-width:900px"><div class="cab cobalto">Todas as esteiras</div>
        <table class="grade"><thead><tr><th>Esteira</th><th class="num">Contratos</th><th class="num">R$</th></tr></thead><tbody>
        ${est.map((e) => `<tr class="clicavel" onclick="ir('esteiras?e=${e.id}')"><td>${chipEsteira(e)}</td><td class="num">${resumoE[e.id]?.n || 0}</td><td class="num">${brl(resumoE[e.id]?.v || 0)}</td></tr>`).join("")}
        </tbody><tfoot><tr><td>Total</td><td class="num">${todos.length}</td><td class="num">${brl(todos.reduce((s, c) => s + Number(c.total), 0))}</td></tr></tfoot></table></div>`;
      return;
    }
    let qy = sb.from("sis_contratos").select(p.cpf ? SEL_CONTRATO.replace("sis_clientes(", "sis_clientes!inner(") : SEL_CONTRATO).eq("esteira_id", sel.id);
    qy = aplicarFiltrosContrato(qy, p);
    const ord = p.ord || "esteira_desde";
    const lista = await q(qy.order(ord, { ascending: ord === "esteira_desde" }).limit(2000));
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const doEst = todos.filter((c) => c.esteira_id === sel.id);
    const faixa = (fn) => { const l = doEst.filter(fn); return `<td class="num">${l.length}</td><td class="num">${brl(l.reduce((s, c) => s + Number(c.total), 0))}</td>`; };
    const d5 = new Date(hoje); d5.setDate(d5.getDate() - 5);
    corpo.innerHTML = `
      <div class="painel centro" style="max-width:900px"><table class="grade"><thead><tr><th>Resumo da esteira ${chipEsteira(sel)}</th><th class="num">Qtd</th><th class="num">R$</th></tr></thead><tbody>
        <tr><td><b>Total de contratos</b></td>${faixa(() => true)}</tr>
        <tr><td>Entraram hoje</td>${faixa((c) => new Date(c.esteira_desde) >= hoje)}</tr>
        <tr><td>De 1 a 5 dias na esteira</td>${faixa((c) => new Date(c.esteira_desde) < hoje && new Date(c.esteira_desde) >= d5)}</tr>
        <tr><td>Mais de 5 dias na esteira</td>${faixa((c) => new Date(c.esteira_desde) < d5)}</tr></tbody></table></div>
      <details class="painel" ${Object.keys(p).length > 1 ? "open" : ""}><summary class="cab" style="cursor:pointer;list-style:none">🔎 Filtro</summary><div class="corpo">
        ${filtrosContratoHTML(p)}
        <div class="linha-filtros" style="margin-top:8px"><label>Ordenar por<select class="campo" id="fOrd">${opcoesObj({ esteira_desde: "Mais tempo na esteira", criado_em: "Data de início (recentes)", id: "Código do contrato", total: "Valor" }, ord, null)}</select></label><button class="btn" id="bFiltrar">Filtrar</button></div></div></details>
      <div class="paginacao"><span>${chipEsteira(sel)}</span><span>${lista.length} contrato(s) · ${rs(lista.reduce((s, c) => s + Number(c.total), 0))}</span></div>
      <div class="rolagem"><table class="grade"><thead><tr><th><input type="checkbox" id="selTodos"></th>${CAB_CONTRATO}</tr></thead><tbody>
        ${lista.map((c) => `<tr class="clicavel ${c.devolvido ? "devolvido" : (c.pendencias || []).length ? "pend" : ""}" onclick="abrirInline(${c.id}, this)">${colunasContrato(c)}</tr>`).join("") || '<tr><td colspan="24" class="vazio">Nenhum contrato nesta esteira.</td></tr>'}
      </tbody></table></div>
      ${LEGENDA}
      ${painelAlterarLote()}`;
    $("#bFiltrar").onclick = () => ir("esteiras?" + paramsStr({ e: sel.id, ...lerFiltrosContrato(), ord: $("#fOrd").value }));
    $("#selTodos").onchange = (e) => $$(".selc").forEach((c) => (c.checked = e.target.checked));
    ligarAlterarLote();
  },
};

// ---------- painel "Alterar contratos selecionados" (esteiras e lista de contratos) ----------
function painelAlterarLote() {
  const acoes = [];
  if (pode("esteira_mover")) acoes.push(["esteira", "Esteira (mover)"], ["reenviar", "Reenviar após ajuste"]);
  if (pode("esteira_devolver") || pode("esteira_mover")) acoes.push(["devolver", "Devolver para ajuste"]);
  if (pode("contrato_editar")) acoes.push(["situacao", "Situação"], ["formalizacao", "Formalização"], ["liberacao", "Liberação"], ["digitacao", "Digitação e lojista"], ["pendencias", "Pendências"], ["detalhes", "Detalhes"]);
  if (!acoes.length) return "";
  return `<div class="painel centro" style="max-width:720px;margin-top:14px"><div class="cab">Alterar contratos selecionados</div><div class="corpo">
    <table class="form"><tr><th>Alterar</th><td><select class="campo" id="lAcao">${opcoesObj(Object.fromEntries(acoes), "", "Selecione")}</select></td></tr></table>
    <div id="lCampos"></div><p style="text-align:center"><button class="btn mostarda" id="lAplicar">Alterar</button></p></div></div>`;
}
const LOTE_CAMPOS = {
  esteira: () => `<table class="form"><tr><th>Atribuir à esteira</th><td><select class="campo" id="lEst">${opcoes(S.cache.esteiras.filter((e) => e.ativo), "")}</select></td></tr><tr><th>Motivo / observação</th><td><input class="campo" id="lMot" style="width:100%"></td></tr></table>`,
  devolver: () => `<table class="form"><tr><th>Motivo da devolução (*)</th><td><textarea class="campo" id="lMot" placeholder="Ex.: trocar banco e tabela, senha de averbação incorreta…"></textarea></td></tr></table><p class="muted">O contrato volta para a esteira inicial (Supervisão) marcado como devolvido. Depois do ajuste, use "Reenviar" e ele volta para a esteira de onde saiu.</p>`,
  reenviar: () => `<table class="form"><tr><th>O que foi ajustado</th><td><input class="campo" id="lMot" style="width:100%"></td></tr></table><p class="muted">Só contratos marcados como devolvidos voltam para a esteira de origem.</p>`,
  situacao: () => `<table class="form"><tr><th>Situação</th><td><select class="campo" id="lSit">${opcoesObj(SITUACAO, "", null)}</select></td></tr><tr><th>Motivo de cancelamento</th><td><select class="campo" id="lMotC">${opcoes(S.cache.motivos, "", "—")}</select></td></tr><tr><th>Data da averbação</th><td><input type="date" class="campo" id="lDAv"></td></tr></table>`,
  formalizacao: () => `<table class="form"><tr><th>Situação</th><td><select class="campo" id="lFS">${opcoesObj({ pendente: "Pendente", formalizado: "Formalizado" }, "", null)}</select></td></tr><tr><th>Tipo</th><td><select class="campo" id="lFT">${opcoesObj({ nao_definido: "Não definido", loja: "Loja", portador: "Portador", correio: "Correio", digital: "Digital (link)" }, "", null)}</select></td></tr></table>`,
  liberacao: () => `<table class="form"><tr><th>Liberação</th><td><select class="campo" id="lLS">${opcoesObj({ indisponivel: "Indisponível", pendente: "Pendente", realizada: "Realizada" }, "", null)}</select></td></tr><tr><th>Tipo</th><td><select class="campo" id="lLT">${opcoesObj({ indefinido: "Indefinido", ted: "TED conta cliente", pix: "PIX", ordem_pagamento: "Ordem de pagamento" }, "", null)}</select></td></tr><tr><th>Data</th><td><input type="date" class="campo" id="lLD"></td></tr></table>`,
  digitacao: () => `<table class="form"><tr><th>Digitação</th><td><select class="campo" id="lDS">${opcoesObj({ indisponivel: "Indisponível", pendente: "Pendente", digitado: "Digitado" }, "", null)}</select></td></tr><tr><th>Cód. lojista</th><td><input class="campo" id="lLoj"></td></tr></table>`,
  pendencias: () => `<table class="form"><tr><th>Pendências</th><td>${Object.entries(PENDENCIAS).map(([k, v]) => `<label style="margin-right:12px"><input type="checkbox" class="lPend" value="${k}"> ${v[0]}</label>`).join("")}</td></tr><tr><th>Modo</th><td><select class="campo" id="lPM"><option value="marcar">Marcar as escolhidas</option><option value="limpar">Limpar todas as pendências</option></select></td></tr></table>`,
  detalhes: () => `<table class="form"><tr><th>Equipe</th><td><input class="campo" id="lEq"></td></tr><tr><th>Tipo de contrato</th><td><select class="campo" id="lTp">${opcoes(S.cache.tipos.map((t) => ({ id: t.nome, nome: t.nome })), "", "Não alterar")}</select></td></tr><tr><th>Localização</th><td><select class="campo" id="lLoc">${opcoesObj({ filial: "Filial", banco: "Banco", cliente: "Cliente", portador: "Portador", promotor: "Promotor" }, "", "Não alterar")}</select></td></tr></table>`,
};
function ligarAlterarLote() {
  const sel = $("#lAcao");
  if (!sel) return;
  sel.onchange = () => { $("#lCampos").innerHTML = sel.value ? LOTE_CAMPOS[sel.value]() : ""; };
  $("#lAplicar").onclick = async () => {
    const ids = $$(".selc:checked").map((c) => Number(c.value));
    const a = sel.value;
    if (!ids.length) return toast("Marque pelo menos um contrato.", "erro");
    if (!a) return toast("Escolha o que alterar.", "erro");
    try {
      let n = ids.length;
      if (a === "esteira") { if (!$("#lEst").value) return toast("Escolha a esteira.", "erro"); n = await q(sb.rpc("sis_mover_esteira", { p_ids: ids, p_esteira: Number($("#lEst").value), p_motivo: $("#lMot").value.trim() || null })); }
      else if (a === "devolver") { n = await q(sb.rpc("sis_devolver", { p_ids: ids, p_motivo: $("#lMot").value.trim() })); }
      else if (a === "reenviar") { n = await q(sb.rpc("sis_reenviar", { p_ids: ids, p_obs: $("#lMot").value.trim() || null })); }
      else {
        let upd = {};
        if (a === "situacao") { upd = { situacao: $("#lSit").value }; if (upd.situacao === "cancelado") { if (!$("#lMotC").value) return toast("Informe o motivo do cancelamento.", "erro"); upd.motivo_cancelamento_id = Number($("#lMotC").value); } if ($("#lDAv").value) upd.averbacao_data = $("#lDAv").value; }
        if (a === "formalizacao") upd = { formalizacao_situacao: $("#lFS").value, formalizacao_tipo: $("#lFT").value };
        if (a === "liberacao") upd = { liberacao_situacao: $("#lLS").value, liberacao_tipo: $("#lLT").value, liberacao_data: $("#lLD").value || null };
        if (a === "digitacao") { upd = { digitacao_situacao: $("#lDS").value }; if ($("#lLoj").value.trim()) upd.cod_lojista = $("#lLoj").value.trim(); if (upd.digitacao_situacao === "digitado") upd.digitacao_data = new Date().toISOString().slice(0, 10); }
        if (a === "detalhes") { if ($("#lEq").value.trim()) upd.equipe = $("#lEq").value.trim(); if ($("#lTp").value) upd.tipo_contrato = $("#lTp").value; if ($("#lLoc").value) upd.localizacao = $("#lLoc").value; if (!Object.keys(upd).length) return toast("Nada para alterar.", "erro"); }
        if (a === "pendencias") {
          if ($("#lPM").value === "limpar") upd = { pendencias: [] };
          else {
            const marc = $$(".lPend:checked").map((c) => c.value);
            if (!marc.length) return toast("Escolha as pendências.", "erro");
            const atuais = await q(sb.from("sis_contratos").select("id, pendencias").in("id", ids));
            for (const c of atuais) await q(sb.from("sis_contratos").update({ pendencias: [...new Set([...(c.pendencias || []), ...marc])] }).eq("id", c.id));
            toast(`Pendências marcadas em ${ids.length} contrato(s).`, "ok"); renderRota(); return;
          }
        }
        await q(sb.from("sis_contratos").update(upd).in("id", ids));
      }
      toast(`${n} contrato(s) atualizado(s).`, "ok");
      renderRota();
    } catch (e) { erro(e); }
  };
}
