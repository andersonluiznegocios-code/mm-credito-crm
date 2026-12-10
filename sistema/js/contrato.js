// =====================================================================
// FICHA DO CONTRATO · OPERAÇÃO
// =====================================================================
Rotas.contrato = {
  modulo: "consig", titulo: "Consignado - Ficha do Contrato", trilha: "Crédito Consignado >> BackOffice >> Contrato",
  async render(el, p) { await renderFicha(el, p.id, p.aba, p.sub); },
};

// ficha aberta (na página própria ou dentro da linha da esteira)
let FICHA = null;
const fichaRefresh = () => FICHA && renderFicha(FICHA.el, FICHA.id, FICHA.aba, FICHA.sub);
const fichaAba = (aba) => renderFicha(FICHA.el, FICHA.id, aba);
const fichaSub = (sub) => renderFicha(FICHA.el, FICHA.id, "edicao", sub);

async function renderFicha(el, id, aba, sub) {
  aba = aba || "resumo";
  FICHA = { el, id, aba, sub, inline: el.classList.contains("ficha-inline") };
  const p = { id, aba, sub };
  {
    const [c] = await q(sb.from("sis_contratos").select("*, sis_clientes(*), sis_vinculos(*)").eq("id", id));
    if (!c) { el.innerHTML = '<div class="vazio">Contrato não encontrado (ou você não tem acesso a ele).</div>'; return; }
    const dividas = await q(sb.from("sis_contrato_dividas").select("*").eq("contrato_id", c.id).order("id"));
    const est = achar("esteiras", c.esteira_id);
    const abas = [["resumo", "Resumo"], ["edicao", "Edição Completa"], ["cadastro", "Cadastro Operacional"], ["ocorrencias", "Ocorrências"], ["documentos", "Documentos"], ["esteiras", "Esteiras"], ["checklist", "Check List"]];
    el.innerHTML = `
      <div class="painel"><table class="form">
        <tr><th>Contrato</th><td><b style="font-size:16px">${c.id}</b> · provisório ${esc(c.codigo_provisorio || "-")} · operação <a href="#/operacao?id=${c.operacao_id}">${c.operacao_id || "-"}</a></td><th>Esteira</th><td>${chipEsteira(est)} <span class="muted">há ${diasDesde(c.esteira_desde)} dia(s)</span></td></tr>
        <tr><th>Cliente</th><td><a href="#/cliente?id=${c.cliente_id}">${esc(c.sis_clientes?.nome)}</a> · ${cpfFmt(c.sis_clientes?.cpf)}</td><th>Situação</th><td><b>${esc(SITUACAO[c.situacao])}</b> ${(c.pendencias || []).map((x) => `<span class="chip" style="background:${PENDENCIAS[x]?.[1]}">${esc(PENDENCIAS[x]?.[0])}</span>`).join(" ")}</td></tr>
        <tr><th>Vendedor</th><td>${esc(nomeDe("usuarios", c.vendedor_id))} ${c.equipe ? "· " + esc(c.equipe) : ""} · ${dtt(c.criado_em)}</td><th>Convênio · Banco</th><td>${esc(nomeDe("convenios", c.convenio_id))} · ${esc(nomeDe("bancos", c.banco_id))}</td></tr>
      </table>
      ${c.devolvido ? `<div style="background:#fff3cd;padding:8px 12px;border-top:1px solid var(--linha)">↩ <b>Devolvido para ajuste</b> por ${esc(nomeDe("usuarios", c.devolvido_por))} em ${dtt(c.devolvido_em)} (veio de ${esc(nomeDe("esteiras", c.devolvido_de_esteira_id))}): <b>${esc(c.devolvido_motivo)}</b></div>` : ""}
      <div style="padding:8px 12px;display:flex;gap:8px;justify-content:flex-end;border-top:1px solid var(--linha)">
        ${pode("esteira_mover") ? `<button class="btn" onclick="acaoContrato(${c.id},'esteira')">➡ Mudar esteira</button>` : ""}
        ${(pode("esteira_devolver") || pode("esteira_mover")) && !c.devolvido ? `<button class="btn mostarda" onclick="acaoContrato(${c.id},'devolver')">↩ Devolver para ajuste</button>` : ""}
        ${pode("esteira_mover") && c.devolvido ? `<button class="btn mostarda" onclick="acaoContrato(${c.id},'reenviar')">✔ Ajuste feito · reenviar para ${esc(nomeDe("esteiras", c.devolvido_de_esteira_id))}</button>` : ""}
      </div></div>
      <div class="abas">${abas.map(([k, n]) => `<button class="${k === aba ? "ativa" : ""}" onclick="fichaAba('${k}')">${n}</button>`).join("")}</div>
      <div id="abaCt"></div>`;
    await ContratoAbas[aba]($("#abaCt", el), c, dividas, p);
  }
}

// documentos obrigatórios que ainda faltam neste contrato
async function docsPendentes(c) {
  const itens = (await q(sb.from("sis_checklist_itens").select("*").eq("ativo", true).eq("obrigatorio", true).order("ordem")))
    .filter((i) => (!i.banco_id || i.banco_id === c.banco_id) && (!i.convenio_id || i.convenio_id === c.convenio_id));
  const docs = await q(sb.from("sis_documentos").select("tipo").or(`contrato_id.eq.${c.id},cliente_id.eq.${c.cliente_id}${c.operacao_id ? `,operacao_id.eq.${c.operacao_id}` : ""}`));
  return itens.filter((i) => !docs.some((d) => d.tipo === i.nome)).map((i) => i.nome);
}

// abre a ficha dentro da própria lista (como no CredBase), logo abaixo da linha clicada
async function abrirInline(id, tr) {
  const aberta = document.querySelector("tr.linha-ficha");
  const mesma = aberta && aberta.dataset.id === String(id);
  if (aberta) aberta.remove();
  $$("tr.aberta").forEach((x) => x.classList.remove("aberta"));
  if (mesma) return;
  const cols = tr.children.length;
  tr.classList.add("aberta");
  tr.insertAdjacentHTML("afterend", `<tr class="linha-ficha" data-id="${id}"><td colspan="${cols}"><div class="ficha-inline"><div class="carregando">Carregando…</div></div></td></tr>`);
  try { await renderFicha(tr.nextElementSibling.querySelector(".ficha-inline"), id); } catch (e) { erro(e); }
}

async function acaoContrato(id, tipo) {
  const corpo = tipo === "esteira" ? LOTE_CAMPOS.esteira() : tipo === "devolver" ? LOTE_CAMPOS.devolver() : LOTE_CAMPOS.reenviar();
  modal(tipo === "esteira" ? "Mudar esteira" : tipo === "devolver" ? "Devolver para ajuste" : "Reenviar após ajuste", corpo, [
    { texto: "Cancelar", classe: "claro", acao: () => {} },
    { texto: "Confirmar", classe: "mostarda", acao: async (f) => {
      if (tipo === "esteira") { if (!$("#lEst", f).value) { toast("Escolha a esteira.", "erro"); return false; } await q(sb.rpc("sis_mover_esteira", { p_ids: [id], p_esteira: Number($("#lEst", f).value), p_motivo: $("#lMot", f).value.trim() || null })); }
      if (tipo === "devolver") await q(sb.rpc("sis_devolver", { p_ids: [id], p_motivo: $("#lMot", f).value.trim() }));
      if (tipo === "reenviar") await q(sb.rpc("sis_reenviar", { p_ids: [id], p_obs: $("#lMot", f).value.trim() || null }));
      toast("Contrato atualizado.", "ok");
      if (FICHA?.inline) renderRota(); else fichaRefresh();
    } },
  ]);
}

const ContratoAbas = {
  async resumo(el, c, dividas) {
    const falta = (c.pendencias || []).includes("documento_pendente") ? await docsPendentes(c) : [];
    el.innerHTML = `
      ${falta.length ? `<div class="aviso-pend">📎 <b>Documentos pendentes:</b> ${esc(falta.join(", "))} <a style="cursor:pointer" onclick="fichaAba('documentos')">anexar →</a></div>` : ""}
      <div class="calculo">
        <div class="bloco"><div class="r">Quitações</div><div class="v">${brl(c.quitacoes)}</div></div><div class="op">+</div>
        <div class="bloco"><div class="r">Liberação</div><div class="v">${brl(c.liberacao)}</div></div><div class="op">=</div>
        <div class="bloco dest"><div class="r">Total</div><div class="v"><b>${brl(c.total)}</b></div></div><div class="op">×</div>
        <div class="bloco"><div class="r">Fator</div><div class="v">${c.fator ? Number(c.fator).toLocaleString("pt-BR", { maximumFractionDigits: 10 }) : "-"}</div></div><div class="op">=</div>
        <div class="bloco dest"><div class="r">Parcela</div><div class="v"><b>${brl(c.parcela)}</b></div></div>
      </div>
      <div class="painel centro" style="max-width:900px"><div class="cab marrom">Dívidas quitadas neste contrato</div>
        <table class="grade"><thead><tr><th>Credor</th><th class="num">Prestação</th><th class="num">Quitação</th><th>Tipo</th><th>Situação</th><th>Boleto</th></tr></thead><tbody>
        ${dividas.map((d) => `<tr><td>${esc(d.banco_credor)}</td><td class="num">${brl(d.prestacao)}</td><td class="num">${brl(d.saldo_devedor)}</td><td>${esc(d.tipo_quitacao || "")}</td><td>${esc(d.situacao.replace("_", " "))}</td><td>${d.boleto_vencimento ? "vence " + dt(d.boleto_vencimento) : "-"}</td></tr>`).join("") || '<tr><td colspan="6" class="muted" style="text-align:center">Sem dívidas (margem livre).</td></tr>'}
        </tbody><tfoot><tr><td>Total</td><td class="num">${brl(dividas.reduce((s, d) => s + Number(d.prestacao), 0))}</td><td class="num">${brl(dividas.reduce((s, d) => s + Number(d.saldo_devedor), 0))}</td><td colspan="3"></td></tr></tfoot></table></div>
      <div class="grid4">
        <div class="painel"><div class="cab cobalto">Referência</div><table class="form"><tr><th>Nº proposta banco</th><td>${esc(c.cod_proposta || "-")}</td></tr><tr><th>Nº contrato banco</th><td>${esc(c.cod_contrato_banco || "-")}</td></tr><tr><th>Cód. provisório</th><td>${esc(c.codigo_provisorio || "-")}</td></tr></table></div>
        <div class="painel"><div class="cab cobalto">Condições</div><table class="form"><tr><th>Tabela</th><td>${esc(nomeDe("tabelas", c.tabela_id))}</td></tr><tr><th>Prazo</th><td>${c.prazo ? c.prazo + " meses" : "-"}</td></tr><tr><th>Tipo</th><td>${esc(c.tipo_contrato)} · ${esc(PRODUTO[c.produto] || "")}</td></tr></table></div>
        <div class="painel"><div class="cab cobalto">Averbação / Digitação</div><table class="form"><tr><th>Digitação</th><td>${esc(c.digitacao_situacao)}${c.digitacao_data ? " · " + dt(c.digitacao_data) : ""}</td></tr><tr><th>Formalização</th><td>${esc(c.formalizacao_situacao)}</td></tr><tr><th>Averbado em</th><td>${dt(c.averbacao_data)}</td></tr></table></div>
        <div class="painel"><div class="cab cobalto">Liberação</div><table class="form"><tr><th>Situação</th><td>${esc(c.liberacao_situacao)}</td></tr><tr><th>Tipo</th><td>${esc(c.liberacao_tipo || "-")}</td></tr><tr><th>Data</th><td>${dt(c.liberacao_data)}</td></tr></table></div>
      </div>
      ${c.comentarios ? `<div class="painel"><div class="cab">Comentários</div><div class="corpo">${esc(c.comentarios)}</div></div>` : ""}`;
  },

  async edicao(el, c, dividas, p) {
    const sub = p.sub || "detalhes";
    const subs = [["detalhes", "Detalhes do Contrato"], ["valores", "Valores do Contrato"], ["formalizacao", "Formalização"], ["liberacao", "Liberação para o Cliente"]];
    const ro = !pode("contrato_editar");
    el.innerHTML = `<div class="abas sub">${subs.map(([k, n]) => `<button class="${k === sub ? "ativa" : ""}" onclick="fichaSub('${k}')">${n}</button>`).join("")}</div>
      ${ro ? '<p class="tag vermelha" style="padding:6px 10px">Seu perfil pode ver, mas não alterar contratos.</p>' : ""}
      <div class="painel centro" style="max-width:980px"><div class="cab">${esc(subs.find((s) => s[0] === sub)[1])}</div><div class="corpo" id="edCorpo"></div></div>`;
    const corpo = $("#edCorpo");
    const salvar = async (upd) => { try { await q(sb.from("sis_contratos").update(upd).eq("id", c.id)); toast("Contrato salvo.", "ok"); fichaRefresh(); } catch (e) { erro(e); } };
    const bt = ro ? "" : '<p style="text-align:center"><button class="btn mostarda" id="bSalvarCt">Salvar</button></p>';

    if (sub === "detalhes") {
      corpo.innerHTML = `<table class="form">
        <tr><th>Número do contrato</th><td>${c.id}</td></tr>
        <tr><th>Início</th><td>${dtt(c.criado_em)} · ${esc(nomeDe("usuarios", c.criado_por))}</td></tr>
        <tr><th>Equipe do vendedor</th><td><input class="campo" id="dEq" value="${esc(c.equipe || "")}"></td></tr>
        <tr><th>Vendedor</th><td><select class="campo" id="dVend">${opcoes(S.cache.usuarios, c.vendedor_id, null)}</select></td></tr>
        <tr><th>Código provisório</th><td><input class="campo" id="dProv" value="${esc(c.codigo_provisorio || "")}"></td></tr>
        <tr><th>Nº da proposta no banco</th><td><input class="campo" id="dProp" value="${esc(c.cod_proposta || "")}"></td></tr>
        <tr><th>Nº do contrato/operação no banco</th><td><input class="campo" id="dCtB" value="${esc(c.cod_contrato_banco || "")}"></td></tr>
        <tr><th>Código órgão</th><td><input class="campo" id="dOrg" value="${esc(c.cod_orgao || "")}"> <span class="muted">(fornecido pelo órgão)</span></td></tr>
        <tr><th>Comentários</th><td><input class="campo" id="dCom" value="${esc(c.comentarios || "")}" style="width:100%"></td></tr>
        <tr><th>Situação</th><td><select class="campo" id="dSit">${opcoesObj(SITUACAO, c.situacao, null)}</select> <select class="campo" id="dMot">${opcoes(S.cache.motivos, c.motivo_cancelamento_id, "Motivo do cancelamento…")}</select></td></tr>
        <tr><th>Localização</th><td><select class="campo" id="dLoc">${opcoesObj({ filial: "Filial", banco: "Banco", cliente: "Cliente", portador: "Portador", promotor: "Promotor" }, c.localizacao, "Selecione")}</select></td></tr>
        <tr><th>Recebimento pelo banco</th><td><select class="campo" id="dRec">${opcoesObj({ indisponivel: "Indisponível", ok: "Recebido OK", problema: "Recebido com problemas" }, c.recebimento_banco, null)}</select></td></tr>
        <tr><th>Tipo de contrato</th><td><select class="campo" id="dTipo">${opcoes(S.cache.tipos.map((t) => ({ id: t.nome, nome: t.nome })), c.tipo_contrato, null)}</select></td></tr>
        <tr><th>Tipo de recebimento</th><td><select class="campo" id="dTRec">${opcoesObj({ ordem_pagamento: "Ordem de pagamento", conta_corrente: "Conta corrente", conta_poupanca: "Conta poupança", pix: "PIX" }, c.tipo_recebimento, "Selecione")}</select></td></tr>
        <tr><th>Senha de averbação</th><td><input class="campo" id="dSenha" value="${esc(c.senha_averbacao || "")}"></td></tr>
        <tr><th>Data da averbação</th><td><input type="date" class="campo" id="dDAv" value="${esc(c.averbacao_data || "")}"></td></tr>
        <tr><th>Pendências</th><td>${Object.entries(PENDENCIAS).map(([k, v]) => `<label style="margin-right:12px"><input type="checkbox" class="dPend" value="${k}" ${(c.pendencias || []).includes(k) ? "checked" : ""}> ${v[0]}</label>`).join("")}</td></tr>
      </table>${bt}`;
      if (!ro) $("#bSalvarCt").onclick = () => {
        const sit = $("#dSit").value;
        if (sit === "cancelado" && !$("#dMot").value) return toast("Informe o motivo do cancelamento.", "erro");
        salvar({ equipe: $("#dEq").value.trim() || null, vendedor_id: $("#dVend").value, codigo_provisorio: $("#dProv").value.trim() || null, cod_proposta: $("#dProp").value.trim() || null, cod_contrato_banco: $("#dCtB").value.trim() || null, cod_orgao: $("#dOrg").value.trim() || null, comentarios: $("#dCom").value.trim() || null, situacao: sit, motivo_cancelamento_id: $("#dMot").value || null, localizacao: $("#dLoc").value || null, recebimento_banco: $("#dRec").value, tipo_contrato: $("#dTipo").value, tipo_recebimento: $("#dTRec").value || null, senha_averbacao: $("#dSenha").value.trim() || null, averbacao_data: $("#dDAv").value || null, pendencias: $$(".dPend:checked").map((x) => x.value) });
      };
    }

    if (sub === "valores") {
      // só as tabelas do banco + convênio + produto do contrato (a atual fica na lista mesmo se for de outro convênio)
      const tabsDe = (b) => S.cache.tabelas.filter((t) => String(t.banco_id) === String(b) && (t.ativo || String(t.id) === String(c.tabela_id))
        && (!c.convenio_id || !t.convenio_id || String(t.convenio_id) === String(c.convenio_id)) && (!c.produto || !t.produto || t.produto === c.produto || String(t.id) === String(c.tabela_id)))
        .sort((a, b2) => a.nome.localeCompare(b2.nome, "pt-BR", { numeric: true }));
      const tabs = tabsDe(c.banco_id);
      corpo.innerHTML = `<table class="form">
        <tr><th>Banco</th><td><select class="campo" id="vBanco">${opcoes(S.cache.bancos.filter((b) => b.opera), c.banco_id)}</select></td></tr>
        <tr><th>Tabela</th><td><select class="campo" id="vTab">${opcoes(tabs, c.tabela_id, "Selecione uma tabela")}</select></td></tr>
        <tr><th>Prazo</th><td><select class="campo" id="vPrazo"></select></td></tr>
        <tr><th>Fator da tabela</th><td><input class="campo" id="vFator" value="${c.fator ?? ""}"> <span class="muted">preenchido pela tabela; pode ajustar</span></td></tr>
        <tr><th>Quitações</th><td><b id="vQuit">${brl(c.quitacoes)}</b> <span class="muted">(soma dos saldos das dívidas abaixo)</span></td></tr>
        <tr><th>Parcela</th><td><input class="campo peq" id="vParc" value="${brl(c.parcela)}"> <span class="muted">fica fixa: ao trocar tabela, prazo ou saldo, o sistema recalcula o total e o troco (igual ao CredBase)</span></td></tr>
        <tr><th>Total</th><td><b id="vTot"></b> <span class="muted">= parcela ÷ fator</span></td></tr>
        <tr><th>Liberação (troco)</th><td><input class="campo peq" id="vLib" value="${brl(c.liberacao)}"> <span class="muted">= total − quitações; se digitar o troco, a parcela é recalculada</span></td></tr>
      </table>
      <h3 style="color:var(--marinho);margin:14px 0 6px">Credores e quitações</h3>
      <table class="grade"><thead><tr><th>Credor</th><th>Cód. contrato</th><th>Tipo quitação</th><th class="num">Prestação</th><th class="num">Saldo devedor</th><th>Situação</th><th>Vencimento boleto</th><th>Linha digitável</th><th></th></tr></thead><tbody id="vDiv">
      ${dividas.map((d) => `<tr data-div="${d.id}"><td><input class="campo" data-k="banco_credor" value="${esc(d.banco_credor)}"></td><td><input class="campo peq" data-k="cod_contrato_credor" value="${esc(d.cod_contrato_credor || "")}"></td>
        <td><select class="campo" data-k="tipo_quitacao" style="min-width:100px">${["BOLETO", "TED", "PIX", "REFIN", "PORTABILIDADE"].map((t) => `<option ${t === d.tipo_quitacao ? "selected" : ""}>${t}</option>`).join("")}</select></td>
        <td><input class="campo peq" data-k="prestacao" value="${brl(d.prestacao)}"></td><td><input class="campo peq" data-k="saldo_devedor" value="${brl(d.saldo_devedor)}"></td>
        <td><select class="campo" data-k="situacao" style="min-width:110px">${opcoesObj({ em_andamento: "Em andamento", quitada: "Quitada", descartada: "Descartada" }, d.situacao, null)}</select></td>
        <td><input type="date" class="campo" data-k="boleto_vencimento" value="${esc(d.boleto_vencimento || "")}" style="min-width:120px"></td><td><input class="campo" data-k="boleto_linha" value="${esc(d.boleto_linha || "")}"></td>
        <td>${ro ? "" : `<button class="btn perigo peq" onclick="this.closest('tr').dataset.del='1';this.closest('tr').style.display='none'">✕</button>`}</td></tr>`).join("")}
      </tbody></table>${ro ? "" : '<p><a style="cursor:pointer" id="vAddDiv">➕ Adicionar dívida</a></p>'}${bt}`;
      const prazos = () => S.cache.prazos.filter((x) => String(x.tabela_id) === $("#vTab").value);
      const fillPrazo = (manter) => { $("#vPrazo").innerHTML = prazos().map((x) => `<option value="${x.prazo}" data-f="${x.fator ?? ""}" ${manter && x.prazo === c.prazo ? "selected" : ""}>${x.prazo} meses</option>`).join("") || '<option value="">-</option>'; };
      const somaQuit = () => $$("#vDiv tr").filter((r) => !r.dataset.del).reduce((s, r) => s + num($('[data-k="saldo_devedor"]', r).value), 0);
      const r2 = (x) => Math.round(x * 100) / 100;
      const fator = () => Number(String($("#vFator").value).replace(",", ".")) || 0;
      // modo "parcela" (padrão, igual ao CredBase): parcela fixa → total = parcela ÷ fator → troco = total − quitações
      // modo "troco": o usuário digitou o troco → total = quitações + troco → parcela = total × fator
      let modo = "parcela";
      const recalc = () => {
        const Q = somaQuit(), F = fator();
        $("#vQuit").textContent = brl(Q);
        if (modo === "parcela") {
          const P = num($("#vParc").value);
          if (P > 0 && F > 0) { const T = r2(P / F); $("#vTot").textContent = brl(T); $("#vLib").value = brl(r2(T - Q)); }
          else $("#vTot").textContent = "-";
        } else {
          const T = r2(Q + num($("#vLib").value)); $("#vTot").textContent = brl(T);
          if (F > 0) $("#vParc").value = brl(r2(T * F));
        }
        $("#vLib").style.color = num($("#vLib").value) < 0 ? "var(--perigo)" : "";
      };
      fillPrazo(true);
      $("#vBanco").onchange = () => { $("#vTab").innerHTML = opcoes(tabsDe($("#vBanco").value), "", "Selecione uma tabela"); fillPrazo(); $("#vFator").value = ""; modo = "parcela"; recalc(); };
      $("#vTab").onchange = () => { fillPrazo(); $("#vPrazo").onchange(); };
      $("#vPrazo").onchange = () => { const f = $("#vPrazo").selectedOptions[0]?.dataset.f; if (f) $("#vFator").value = f; modo = "parcela"; recalc(); };
      $("#vParc").addEventListener("input", () => { modo = "parcela"; });
      $("#vLib").addEventListener("input", () => { modo = "troco"; });
      $("#vFator").addEventListener("input", () => { modo = "parcela"; });
      el.addEventListener("input", recalc); // mudou dívida/saldo: no modo parcela, mantém a parcela e recalcula o troco
      recalc();
      if (!ro) {
        $("#vAddDiv").onclick = () => { $("#vDiv").insertAdjacentHTML("beforeend", `<tr data-div="novo"><td><input class="campo" data-k="banco_credor"></td><td><input class="campo peq" data-k="cod_contrato_credor"></td><td><select class="campo" data-k="tipo_quitacao"><option>BOLETO</option><option>TED</option><option>PIX</option><option>REFIN</option><option>PORTABILIDADE</option></select></td><td><input class="campo peq" data-k="prestacao"></td><td><input class="campo peq" data-k="saldo_devedor"></td><td><select class="campo" data-k="situacao"><option value="em_andamento">Em andamento</option><option value="quitada">Quitada</option><option value="descartada">Descartada</option></select></td><td><input type="date" class="campo" data-k="boleto_vencimento"></td><td><input class="campo" data-k="boleto_linha"></td><td></td></tr>`); };
        $("#bSalvarCt").onclick = async () => {
          try {
            for (const r of $$("#vDiv tr")) {
              const id = r.dataset.div;
              if (r.dataset.del) { if (id !== "novo") await q(sb.from("sis_contrato_dividas").delete().eq("id", id)); continue; }
              const d = {}; $$("[data-k]", r).forEach((i) => (d[i.dataset.k] = i.value.trim() || null));
              d.prestacao = num(d.prestacao); d.saldo_devedor = num(d.saldo_devedor);
              if (!d.banco_credor) continue;
              if (id === "novo") await q(sb.from("sis_contrato_dividas").insert({ ...d, contrato_id: c.id })); else await q(sb.from("sis_contrato_dividas").update(d).eq("id", id));
            }
            recalc();
            if (num($("#vLib").value) < 0 && !(await confirmar("O troco ficou negativo (as quitações passam do total). Salvar assim mesmo?"))) return;
            await salvar({ banco_id: Number($("#vBanco").value) || null, tabela_id: Number($("#vTab").value) || null, prazo: Number($("#vPrazo").value) || null, fator: fator() || null, quitacoes: somaQuit(), liberacao: num($("#vLib").value) });
          } catch (e) { erro(e); }
        };
      }
    }

    if (sub === "formalizacao") {
      corpo.innerHTML = `<table class="form">
        <tr><th>Situação</th><td><select class="campo" id="fS">${opcoesObj({ pendente: "Pendente", formalizado: "Formalizado" }, c.formalizacao_situacao, null)}</select></td></tr>
        <tr><th>Tipo</th><td><select class="campo" id="fT">${opcoesObj({ nao_definido: "Não definido", loja: "Loja", portador: "Portador", correio: "Correio", digital: "Digital (link)" }, c.formalizacao_tipo, null)}</select></td></tr>
        <tr><th>Responsabilidade</th><td><select class="campo" id="fR">${opcoesObj({ interna: "Interna", parceiro: "Parceiro" }, c.formalizacao_resp, null)}</select></td></tr>
        <tr><th>Local</th><td><input class="campo" id="fL" value="${esc(c.formalizacao_local || "")}"></td></tr>
        <tr><th>Data / hora</th><td><input type="datetime-local" class="campo" id="fD" value="${c.formalizacao_data ? new Date(new Date(c.formalizacao_data).getTime() - 3 * 3600000).toISOString().slice(0, 16) : ""}"></td></tr>
        <tr><th>Instruções</th><td><textarea class="campo" id="fI">${esc(c.formalizacao_instr || "")}</textarea></td></tr>
        <tr><th>Digitação no banco</th><td><select class="campo" id="fDig">${opcoesObj({ indisponivel: "Indisponível", pendente: "Pendente", digitado: "Digitado" }, c.digitacao_situacao, null)}</select> em <input type="date" class="campo" id="fDigD" value="${esc(c.digitacao_data || "")}"> · Cód. lojista <input class="campo peq" id="fLoj" value="${esc(c.cod_lojista || "")}"></td></tr>
      </table>${bt}`;
      if (!ro) $("#bSalvarCt").onclick = () => salvar({ formalizacao_situacao: $("#fS").value, formalizacao_tipo: $("#fT").value, formalizacao_resp: $("#fR").value, formalizacao_local: $("#fL").value.trim() || null, formalizacao_data: $("#fD").value ? new Date($("#fD").value).toISOString() : null, formalizacao_instr: $("#fI").value.trim() || null, digitacao_situacao: $("#fDig").value, digitacao_data: $("#fDigD").value || null, cod_lojista: $("#fLoj").value.trim() || null });
    }

    if (sub === "liberacao") {
      const cad = c.sis_clientes?.cadastro || {};
      corpo.innerHTML = `<table class="form">
        <tr><th>Situação</th><td><select class="campo" id="lS">${opcoesObj({ indisponivel: "Indisponível", pendente: "Pendente", realizada: "Realizada" }, c.liberacao_situacao, null)}</select></td></tr>
        <tr><th>Tipo</th><td><select class="campo" id="lT">${opcoesObj({ indefinido: "Indefinido", ted: "TED conta cliente", pix: "PIX", ordem_pagamento: "Ordem de pagamento" }, c.liberacao_tipo, null)}</select></td></tr>
        <tr><th>Data</th><td><input type="date" class="campo" id="lD" value="${esc(c.liberacao_data || "")}"></td></tr>
        <tr><th>Dados bancários do cliente</th><td class="muted">${esc([cad.banco, cad.tipo_conta, cad.agencia && "Ag " + cad.agencia, cad.conta && "Cc " + cad.conta, cad.pix && "PIX " + cad.pix].filter(Boolean).join(" · ") || "Não cadastrados (aba Cadastro Operacional)")}</td></tr>
        <tr><th>Detalhes</th><td><textarea class="campo" id="lDet">${esc(c.liberacao_detalhes || "")}</textarea></td></tr>
      </table>${bt}`;
      if (!ro) $("#bSalvarCt").onclick = () => salvar({ liberacao_situacao: $("#lS").value, liberacao_tipo: $("#lT").value, liberacao_data: $("#lD").value || null, liberacao_detalhes: $("#lDet").value.trim() || null });
    }
  },

  async cadastro(el, c) {
    el.innerHTML = formCadastroOperacional(c.sis_clientes);
    ligarCadastroOperacional(c.sis_clientes);
  },

  async ocorrencias(el, c) {
    const oc = await q(sb.from("sis_ocorrencias").select("*").or(`contrato_id.eq.${c.id}${c.operacao_id ? `,and(operacao_id.eq.${c.operacao_id},contrato_id.is.null)` : ""}`).order("criado_em", { ascending: false }));
    el.innerHTML = `<div class="painel centro" style="max-width:900px"><div class="cab">Ocorrências</div><div class="corpo">
      ${oc.map((o) => `<div class="ocorrencia">${o.automatica ? "⚙️ " : "📝 "}${esc(o.texto)}<small>${dtt(o.criado_em)} · ${esc(nomeDe("usuarios", o.usuario_id))}</small></div>`).join("") || '<div class="vazio">Nenhuma ocorrência.</div>'}
      <div style="margin-top:12px"><textarea class="campo" id="oTxt" placeholder="Escreva uma ocorrência…"></textarea><p style="text-align:center"><button class="btn" id="bOc">Adicionar ocorrência</button></p></div></div></div>`;
    $("#bOc").onclick = async () => {
      const t = $("#oTxt").value.trim(); if (!t) return;
      try { await q(sb.from("sis_ocorrencias").insert({ contrato_id: c.id, operacao_id: c.operacao_id, usuario_id: S.eu.id, texto: t })); fichaRefresh(); } catch (e) { erro(e); }
    };
  },

  async documentos(el, c) {
    const docs = await q(sb.from("sis_documentos").select("*").or(`contrato_id.eq.${c.id}${c.operacao_id ? `,operacao_id.eq.${c.operacao_id}` : ""},and(cliente_id.eq.${c.cliente_id},contrato_id.is.null,operacao_id.is.null)`).order("criado_em", { ascending: false }));
    const itens = await q(sb.from("sis_checklist_itens").select("*").eq("ativo", true).order("ordem"));
    const falta = await docsPendentes(c);
    el.innerHTML = `${falta.length ? `<div class="aviso-pend">📎 <b>Faltam ${falta.length} documento(s) obrigatório(s):</b> ${esc(falta.join(", "))}</div>` : '<div class="aviso-ok">✔ Todos os documentos obrigatórios foram anexados.</div>'}
      <div class="painel"><div class="cab">Documentos digitalizados</div>
      <table class="grade"><thead><tr><th>Documento</th><th>Arquivo</th><th>Data</th><th>Usuário</th><th>Tipo</th><th class="num">Tamanho</th><th></th></tr></thead><tbody>
      ${docs.map((d) => `<tr><td><b>${esc(d.tipo)}</b></td><td>${esc(d.nome_arquivo)}</td><td>${dtt(d.criado_em)}</td><td>${esc(nomeDe("usuarios", d.usuario_id))}</td><td>${esc((d.mime || "").split("/")[1] || "")}</td><td class="num">${d.tamanho ? Math.ceil(d.tamanho / 1024) + " KB" : "-"}</td>
        <td><button class="btn peq" onclick="abrirDoc('${esc(d.caminho)}')">🔍 Ver / baixar</button></td></tr>`).join("") || '<tr><td colspan="7" class="vazio">Nenhum documento.</td></tr>'}
      </tbody></table>
      <div class="corpo linha-filtros" style="justify-content:center;border-top:1px solid var(--linha)">
        <label>Tipo de documento<select class="campo" id="dTipo">${itens.map((i) => `<option>${esc(i.nome)}</option>`).join("")}<option>Outro</option></select></label>
        <label>Arquivo(s)<input type="file" id="dArq" multiple accept="image/*,application/pdf"></label>
        <button class="btn mostarda" id="bUp">➕ Adicionar arquivo</button></div></div>`;
    $("#bUp").onclick = async () => {
      const fs = [...$("#dArq").files];
      if (!fs.length) return toast("Escolha o arquivo.", "erro");
      try {
        for (const f of fs) {
          const caminho = `${c.cliente_id}/${c.id}/${Date.now()}_${f.name.replace(/[^\w.\-]+/g, "_")}`;
          const { error } = await sb.storage.from("sis-documentos").upload(caminho, f);
          if (error) throw error;
          await q(sb.from("sis_documentos").insert({ contrato_id: c.id, cliente_id: c.cliente_id, tipo: $("#dTipo").value, caminho, nome_arquivo: f.name, tamanho: f.size, mime: f.type, usuario_id: S.eu.id }));
        }
        const f2 = await docsPendentes(c);
        if (!f2.length && (c.pendencias || []).includes("documento_pendente") && pode("contrato_editar")) await q(sb.from("sis_contratos").update({ pendencias: c.pendencias.filter((x) => x !== "documento_pendente") }).eq("id", c.id));
        toast(f2.length ? "Documento(s) enviados. Ainda faltam: " + f2.join(", ") : "Documento(s) enviados. Documentação completa.", "ok"); fichaRefresh();
      } catch (e) { erro(e); }
    };
  },

  async esteiras(el, c) {
    const h = await q(sb.from("sis_contrato_esteiras").select("*").eq("contrato_id", c.id).order("criado_em", { ascending: false }));
    el.innerHTML = `<div class="painel centro" style="max-width:900px"><div class="cab">Histórico de alterações de esteira</div>
      <table class="grade"><thead><tr><th>Esteira</th><th>Data</th><th>Usuário</th><th>Motivo</th></tr></thead><tbody>
      ${h.map((x) => `<tr><td>${chipEsteira(achar("esteiras", x.esteira_id))}</td><td>${dtt(x.criado_em)}</td><td>${esc(nomeDe("usuarios", x.usuario_id))}</td><td>${esc(x.motivo || "")}</td></tr>`).join("")}
      </tbody></table></div>`;
  },

  async checklist(el, c) {
    const itens = (await q(sb.from("sis_checklist_itens").select("*").eq("ativo", true).order("ordem")))
      .filter((i) => (!i.banco_id || i.banco_id === c.banco_id) && (!i.convenio_id || i.convenio_id === c.convenio_id));
    const marc = await q(sb.from("sis_contrato_checklist").select("*").eq("contrato_id", c.id));
    const docs = await q(sb.from("sis_documentos").select("tipo").or(`contrato_id.eq.${c.id},cliente_id.eq.${c.cliente_id}`));
    const ro = !pode("contrato_editar");
    el.innerHTML = `<div class="painel centro" style="max-width:800px"><div class="cab">Conferência do check list</div>
      <table class="grade"><thead><tr><th>OK</th><th>Item</th><th>Obrigatório</th><th>Documento anexado</th><th>Conferido por</th></tr></thead><tbody>
      ${itens.map((i) => { const m = marc.find((x) => x.item_id === i.id); const temDoc = docs.some((d) => d.tipo === i.nome); return `<tr><td><input type="checkbox" class="ck" value="${i.id}" ${m?.ok ? "checked" : ""} ${ro ? "disabled" : ""}></td><td>${esc(i.nome)}</td><td>${i.obrigatorio ? "Sim" : "Não"}</td><td>${temDoc ? '<span class="tag verde">anexado</span>' : '<span class="tag">não</span>'}</td><td>${m ? esc(nomeDe("usuarios", m.usuario_id)) + " · " + dtt(m.em) : "-"}</td></tr>`; }).join("") || '<tr><td colspan="5" class="vazio">Nenhum item configurado.</td></tr>'}
      </tbody></table>${ro ? "" : '<p style="text-align:center"><button class="btn mostarda" id="bCk">Salvar conferência</button></p>'}</div>`;
    if (!ro) $("#bCk").onclick = async () => {
      try {
        const linhas = $$(".ck").map((k) => ({ contrato_id: c.id, item_id: Number(k.value), ok: k.checked, usuario_id: S.eu.id, em: new Date().toISOString() }));
        await q(sb.from("sis_contrato_checklist").upsert(linhas, { onConflict: "contrato_id,item_id" }));
        const faltam = itens.filter((i) => i.obrigatorio && !linhas.find((l) => l.item_id === i.id && l.ok));
        if (faltam.length && !(c.pendencias || []).includes("documento_pendente")) await q(sb.from("sis_contratos").update({ pendencias: [...(c.pendencias || []), "documento_pendente"] }).eq("id", c.id));
        if (!faltam.length && (c.pendencias || []).includes("documento_pendente")) await q(sb.from("sis_contratos").update({ pendencias: (c.pendencias || []).filter((x) => x !== "documento_pendente") }).eq("id", c.id));
        toast(faltam.length ? `Conferência salva. Faltam ${faltam.length} item(ns) obrigatório(s): pendência marcada.` : "Conferência salva. Documentação completa.", "ok");
        fichaRefresh();
      } catch (e) { erro(e); }
    };
  },
};

async function abrirDoc(caminho) {
  const { data, error } = await sb.storage.from("sis-documentos").createSignedUrl(caminho, 300);
  if (error) return erro(error);
  window.open(data.signedUrl, "_blank", "noopener");
}

// documentos agrupados por tipo: uma linha por documento, arquivos como links
function tabelaDocsAgrupada(docs) {
  const g = {};
  docs.forEach((d) => (g[d.tipo] ||= []).push(d));
  return Object.entries(g).map(([tipo, l]) => `<tr><td><b>${esc(tipo)}</b></td><td>${l.map((d) => `<a class="arq" onclick="abrirDoc('${esc(d.caminho)}')" title="${esc(d.nome_arquivo)} · ${d.tamanho ? Math.ceil(d.tamanho / 1024) + " KB" : ""}">📄 ${esc(d.nome_arquivo.length > 34 ? d.nome_arquivo.slice(0, 31) + "…" : d.nome_arquivo)}</a>`).join(" ")}</td><td>${dtt(l[0].criado_em)}</td><td>${esc(nomeDe("usuarios", l[0].usuario_id))}</td></tr>`).join("") || '<tr><td colspan="4" class="vazio">Nenhum documento anexado.</td></tr>';
}

// ---------- OPERAÇÃO ----------
function tabelaOperacoes(ops) {
  return `<div class="rolagem"><table class="grade"><thead><tr><th>Data</th><th>Convênio</th><th>Cliente</th><th>Cód. oper.</th><th>Situação</th><th class="num">Quitações</th><th class="num">Liberações</th><th class="num">Valor total</th><th class="num">Soma PMTs</th><th>Operador</th></tr></thead><tbody>
    ${ops.map((o) => `<tr class="clicavel" onclick="ir('operacao?id=${o.id}')"><td>${dt(o.criado_em)}</td><td>${esc(nomeDe("convenios", o.convenio_id))}</td><td>${esc(o.sis_clientes?.nome || "")} ${o.sis_clientes ? "(" + cpfFmt(o.sis_clientes.cpf) + ")" : ""}</td><td><b>${o.id}</b></td><td>${esc(o.situacao.replace("_", " "))}</td>
      <td class="num">${brl(o.quitacao_total)}</td><td class="num">${brl(o.liberacao_total)}</td><td class="num"><b>${brl(o.valor_total)}</b></td><td class="num">${brl(o.soma_pmt)}</td><td>${esc(nomeDe("usuarios", o.operador_id))}</td></tr>`).join("") || '<tr><td colspan="10" class="vazio">Nenhuma operação.</td></tr>'}
    </tbody><tfoot><tr><td colspan="5">Total (${ops.length})</td><td class="num">${brl(ops.reduce((s, o) => s + Number(o.quitacao_total), 0))}</td><td class="num">${brl(ops.reduce((s, o) => s + Number(o.liberacao_total), 0))}</td><td class="num">${brl(ops.reduce((s, o) => s + Number(o.valor_total), 0))}</td><td class="num">${brl(ops.reduce((s, o) => s + Number(o.soma_pmt), 0))}</td><td></td></tr></tfoot></table></div>`;
}

Rotas.operacao = {
  modulo: "consig", titulo: "Crédito Consignado - Detalhes de uma Operação", trilha: "Atendimento >> Operação",
  async render(el, p) {
    const [o] = await q(sb.from("sis_operacoes").select("*, sis_clientes(*), sis_vinculos(*)").eq("id", p.id));
    if (!o) { el.innerHTML = '<div class="vazio">Operação não encontrada.</div>'; return; }
    const cts = await q(sb.from("sis_contratos").select(SEL_CONTRATO).eq("operacao_id", o.id).order("id"));
    const oc = await q(sb.from("sis_ocorrencias").select("*").eq("operacao_id", o.id).is("contrato_id", null).order("criado_em"));
    const docs = await q(sb.from("sis_documentos").select("*").or(`operacao_id.eq.${o.id},contrato_id.in.(${cts.map((c) => c.id).join(",") || 0})`).order("criado_em", { ascending: false }));
    const itensDoc = await q(sb.from("sis_checklist_itens").select("nome").eq("ativo", true).order("ordem"));
    const faltaOp = cts.length ? await docsPendentes(cts[0]) : [];
    const v = o.sis_vinculos;
    el.innerHTML = `
      <div class="painel"><table class="form">
        <tr><th>Cliente</th><td><a href="#/cliente?id=${o.cliente_id}"><b>${esc(o.sis_clientes?.nome)}</b></a></td><th>Convênio</th><td>${esc(nomeDe("convenios", o.convenio_id))}</td></tr>
        <tr><th>CPF</th><td>${cpfFmt(o.sis_clientes?.cpf)}</td><th>Matrícula</th><td>${esc(v?.matricula || "-")}</td></tr></table></div>
      <h2 style="color:var(--marinho);font-size:28px">Operação ${o.id} · <span style="color:var(--cobalto)">${esc(o.situacao.replace("_", " ").toUpperCase())}</span></h2>
      <div class="painel"><table class="form">
        <tr><th>Situação</th><td><select class="campo" id="oSit" ${pode("contrato_editar") ? "" : "disabled"}>${opcoesObj({ em_andamento: "Em andamento", concluida: "Concluída", recusada: "Recusada pela I.F.", cancelada: "Cancelada", teste: "Operação de teste" }, o.situacao, null)}</select></td><th>Início</th><td>${dtt(o.criado_em)}</td></tr>
        <tr><th>Objetivo</th><td>${o.objetivo === "reducao_desconto" ? "Redução máxima do desconto" : "Liberação máxima"}</td><th>Registrada por</th><td>${esc(nomeDe("usuarios", o.operador_id))}${o.vendedor_id && o.vendedor_id !== o.operador_id ? " · vendedor " + esc(nomeDe("usuarios", o.vendedor_id)) : ""}${o.auditor_id ? " · auditor " + esc(nomeDe("usuarios", o.auditor_id)) : ""}</td></tr>
        <tr><th>Mídia</th><td>${esc(o.midia || "-")}</td><th>Margens (CC / CB)</th><td>${brl(v?.margem_cartao_credito)} / ${brl(v?.margem_cartao_beneficio)}</td></tr></table></div>
      <div class="grid2">
        <div class="painel"><div class="cab">Ocorrências</div><div class="corpo">${oc.map((x) => `<div class="ocorrencia">${esc(x.texto)}<small>${dtt(x.criado_em)} · ${esc(nomeDe("usuarios", x.usuario_id))}</small></div>`).join("") || '<div class="muted">-</div>'}</div></div>
        <div class="painel"><div class="cab">Desembolso</div><table class="form"><tr><th>Quitação</th><td class="num">${brl(o.quitacao_total)}</td></tr><tr><th>Liberação</th><td class="num">${brl(o.liberacao_total)}</td></tr><tr><th>Total</th><td class="num"><b>${brl(o.valor_total)}</b></td></tr><tr><th>Soma das parcelas</th><td class="num">${brl(o.soma_pmt)}</td></tr></table></div>
      </div>
      <div class="painel"><div class="cab cobalto">Contratos</div><div class="rolagem"><table class="grade"><thead><tr>${CAB_CONTRATO}</tr></thead><tbody>
        ${cts.map((c) => `<tr class="clicavel ${(c.pendencias || []).length ? "pend" : ""}" onclick="abrirInline(${c.id}, this)">${colunasContrato(c, false)}</tr>`).join("")}</tbody></table></div></div>
      <div class="painel"><div class="cab">Documentos digitalizados</div>
        ${faltaOp.length ? `<div class="aviso-pend" style="margin:0;border-radius:0">📎 <b>Pendentes:</b> ${esc(faltaOp.join(", "))}</div>` : '<div class="aviso-ok" style="margin:0;border-radius:0">✔ Documentação obrigatória completa.</div>'}
        <table class="grade"><thead><tr><th>Documento</th><th>Arquivos</th><th>Data</th><th>Usuário</th></tr></thead><tbody>
        ${tabelaDocsAgrupada(docs, 6)}
        </tbody></table>
        <div class="corpo linha-filtros" style="justify-content:center;border-top:1px solid var(--linha)">
          <label>Tipo de documento<select class="campo" id="opDocTipo">${itensDoc.map((i) => `<option>${esc(i.nome)}</option>`).join("")}<option>Outro</option></select></label>
          <label>Arquivo(s)<input type="file" id="opDocArq" multiple accept="image/*,application/pdf"></label>
          <button class="btn mostarda" id="opDocUp">➕ Adicionar arquivo</button></div></div>`;
    $("#opDocUp").onclick = async () => {
      const fs = [...$("#opDocArq").files];
      if (!fs.length) return toast("Escolha o arquivo.", "erro");
      try {
        for (const f of fs) {
          const caminho = `${o.cliente_id}/op${o.id}/${Date.now()}_${f.name.replace(/[^\w.\-]+/g, "_")}`;
          const { error } = await sb.storage.from("sis-documentos").upload(caminho, f);
          if (error) throw error;
          await q(sb.from("sis_documentos").insert({ operacao_id: o.id, cliente_id: o.cliente_id, tipo: $("#opDocTipo").value, caminho, nome_arquivo: f.name, tamanho: f.size, mime: f.type, usuario_id: S.eu.id }));
        }
        toast("Documento(s) anexados.", "ok"); renderRota();
      } catch (e) { erro(e); }
    };
    const s = $("#oSit");
    s.onchange = async () => { try { await q(sb.from("sis_operacoes").update({ situacao: s.value }).eq("id", o.id)); await q(sb.from("sis_ocorrencias").insert({ operacao_id: o.id, usuario_id: S.eu.id, texto: "Situação da operação alterada para " + s.selectedOptions[0].text + "." })); toast("Operação atualizada.", "ok"); renderRota(); } catch (e) { erro(e); } };
  },
};
