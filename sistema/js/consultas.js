// =====================================================================
// CONTRATOS · OPERAÇÕES · DIGITAÇÃO · PENDÊNCIAS · RELATÓRIOS
// =====================================================================
function periodoPadrao(p) {
  const h = new Date();
  return { de: p.de || new Date(h.getFullYear(), h.getMonth(), 1).toISOString().slice(0, 10), ate: p.ate || h.toISOString().slice(0, 10) };
}

Rotas.contratos = {
  modulo: "consig", titulo: "Consignado - Listagem de Contratos", trilha: "Crédito Consignado >> BackOffice >> Contratos",
  async render(el, p) {
    const temFiltro = Object.keys(p).length > 0;
    el.innerHTML = `
      <details class="painel" ${temFiltro ? "" : "open"}><summary class="cab" style="cursor:pointer;list-style:none">🔎 Filtros</summary><div class="corpo">
        ${filtrosContratoHTML(p)}
        <div class="linha-filtros" style="margin-top:10px">
          <label>Situação<select class="campo" id="fSit">${opcoesObj(SITUACAO, p.situacao, "Indiferente")}</select></label>
          <label>Esteira<select class="campo" id="fEst">${opcoes(S.cache.esteiras, p.esteira, "Indiferente")}</select></label>
          <label>Tipo<select class="campo" id="fTipo">${opcoes(S.cache.tipos.map((t) => ({ id: t.nome, nome: t.nome })), p.tipo, "Indiferente")}</select></label>
          <label>Código<input class="campo peq" id="fCod" value="${esc(p.cod || "")}"></label>
          <label>Data início de<input type="date" class="campo" id="fDe" value="${esc(p.de || "")}"></label><label>até<input type="date" class="campo" id="fAte" value="${esc(p.ate || "")}"></label>
          <label>Averbação de<input type="date" class="campo" id="fAvDe" value="${esc(p.avde || "")}"></label><label>até<input type="date" class="campo" id="fAvAte" value="${esc(p.avate || "")}"></label>
          <button class="btn mostarda" id="bFiltrar">Filtrar</button></div></div></details>
      <div id="resContratos">${temFiltro ? '<div class="carregando">Buscando…</div>' : '<div class="vazio">Use os filtros e clique em Filtrar.</div>'}</div>`;
    $("#bFiltrar").onclick = () => ir("contratos?" + (paramsStr({ ...lerFiltrosContrato(), situacao: $("#fSit").value, esteira: $("#fEst").value, tipo: $("#fTipo").value, cod: $("#fCod").value, de: $("#fDe").value, ate: $("#fAte").value, avde: $("#fAvDe").value, avate: $("#fAvAte").value, meus: p.meus || "" }) || "todos=1"));
    if (!temFiltro) return;
    let qy = sb.from("sis_contratos").select(p.cpf ? SEL_CONTRATO.replace("sis_clientes(", "sis_clientes!inner(") : SEL_CONTRATO);
    qy = aplicarFiltrosContrato(qy, p);
    if (p.meus) qy = qy.eq("vendedor_id", S.eu.id);
    if (p.situacao) qy = qy.eq("situacao", p.situacao);
    if (p.esteira) qy = qy.eq("esteira_id", p.esteira);
    if (p.tipo) qy = qy.eq("tipo_contrato", p.tipo);
    if (p.cod) qy = qy.eq("id", soDig(p.cod) || 0);
    if (p.de) qy = qy.gte("criado_em", p.de + "T00:00:00");
    if (p.ate) qy = qy.lte("criado_em", p.ate + "T23:59:59");
    if (p.avde) qy = qy.gte("averbacao_data", p.avde);
    if (p.avate) qy = qy.lte("averbacao_data", p.avate);
    const lista = await q(qy.order("id", { ascending: false }).limit(3000));
    const pend = lista.filter((c) => (c.pendencias || []).length).length;
    $("#resContratos").innerHTML = `
      <p style="text-align:center"><b>Do total de ${lista.length} contratos encontrados, ${pend} possuem pendência(s).</b> <button class="btn claro peq" id="bExp">⬇ Exportar Excel</button></p>
      <div class="rolagem"><table class="grade"><thead><tr><th><input type="checkbox" id="selTodos"></th>${CAB_CONTRATO}</tr></thead><tbody>
      ${lista.map((c) => `<tr class="clicavel ${c.devolvido ? "devolvido" : (c.pendencias || []).length ? "pend" : ""}" onclick="abrirInline(${c.id}, this)">${colunasContrato(c)}</tr>`).join("") || '<tr><td colspan="24" class="vazio">Nenhum contrato.</td></tr>'}
      </tbody><tfoot><tr><td colspan="13">Total</td><td class="num">${brl(lista.reduce((s, c) => s + Number(c.valor_producao), 0))}</td><td class="num">${brl(lista.reduce((s, c) => s + Number(c.liberacao), 0))}</td><td class="num">${brl(lista.reduce((s, c) => s + Number(c.total), 0))}</td><td colspan="8"></td></tr></tfoot></table></div>
      ${LEGENDA}${painelAlterarLote()}`;
    $("#selTodos").onchange = (e) => $$(".selc").forEach((c) => (c.checked = e.target.checked));
    ligarAlterarLote();
    $("#bExp").onclick = () => baixarCSV("contratos.csv", [["CODIGO", "OPERACAO", "SITUACAO", "INICIO", "CLIENTE", "CPF", "CONVENIO", "BANCO", "TABELA", "PRAZO", "PARCELA", "QUITACOES", "LIBERACAO", "TOTAL", "ESTEIRA", "DIAS NA ESTEIRA", "VENDEDOR", "EQUIPE", "TIPO", "PROPOSTA BANCO", "CONTRATO BANCO", "AVERBACAO", "PENDENCIAS", "BANCOS QUITADOS"],
      ...lista.map((c) => [c.id, c.operacao_id, SITUACAO[c.situacao], dt(c.criado_em), c.sis_clientes?.nome, c.sis_clientes?.cpf, nomeDe("convenios", c.convenio_id), nomeDe("bancos", c.banco_id), nomeDe("tabelas", c.tabela_id), c.prazo, brl(c.parcela), brl(c.quitacoes), brl(c.liberacao), brl(c.total), nomeDe("esteiras", c.esteira_id), diasDesde(c.esteira_desde), nomeDe("usuarios", c.vendedor_id), c.equipe, c.tipo_contrato, c.cod_proposta, c.cod_contrato_banco, dt(c.averbacao_data), (c.pendencias || []).map((x) => PENDENCIAS[x]?.[0]).join(", "), (c.sis_contrato_dividas || []).map((d) => d.banco_credor).join(", ")])]);
  },
};

Rotas.operacoes = {
  modulo: "consig", titulo: "Consignado - Busca de Operações", trilha: "Crédito Consignado >> BackOffice >> Operações",
  async render(el, p) {
    const { de, ate } = periodoPadrao(p);
    el.innerHTML = `<div class="painel"><div class="cab">Filtros</div><div class="corpo linha-filtros">
      <label>Data inicial<input type="date" class="campo" id="oDe" value="${de}"></label><label>Data final<input type="date" class="campo" id="oAte" value="${ate}"></label>
      <label>Convênio<select class="campo" id="oConv">${opcoes(S.cache.convenios, p.convenio, "Todos")}</select></label>
      <label>Situação<select class="campo" id="oSit">${opcoesObj({ em_andamento: "Em andamento", concluida: "Concluída", recusada: "Recusada", cancelada: "Cancelada", teste: "Teste" }, p.situacao, "Todas")}</select></label>
      ${pode("contratos_ver_todos") ? `<label>Operador<select class="campo" id="oOp">${opcoes(S.cache.usuarios, p.op, "Indiferente")}</select></label>` : ""}
      <label>CPF<input class="campo peq" id="oCpf" value="${esc(p.cpf || "")}"></label><label>Cód. operação<input class="campo peq" id="oCod" value="${esc(p.cod || "")}"></label>
      <button class="btn mostarda" id="oF">Filtrar</button></div></div><div id="oRes"><div class="carregando">Buscando…</div></div>`;
    $("#oF").onclick = () => ir("operacoes?" + paramsStr({ de: $("#oDe").value, ate: $("#oAte").value, convenio: $("#oConv").value, situacao: $("#oSit").value, op: $("#oOp")?.value || "", cpf: $("#oCpf").value, cod: $("#oCod").value, minhas: p.minhas || "" }));
    let qy = sb.from("sis_operacoes").select(p.cpf ? "*, sis_clientes!inner(nome, cpf)" : "*, sis_clientes(nome, cpf)");
    if (p.cod) qy = qy.eq("id", soDig(p.cod) || 0);
    else qy = qy.gte("criado_em", de + "T00:00:00").lte("criado_em", ate + "T23:59:59");
    if (p.convenio) qy = qy.eq("convenio_id", p.convenio);
    if (p.situacao) qy = qy.eq("situacao", p.situacao);
    if (p.op) qy = qy.eq("operador_id", p.op);
    if (p.minhas) qy = qy.or(`operador_id.eq.${S.eu.id},vendedor_id.eq.${S.eu.id}`);
    if (p.cpf) qy = qy.eq("sis_clientes.cpf", soDig(p.cpf).padStart(11, "0"));
    $("#oRes").innerHTML = tabelaOperacoes(await q(qy.order("id", { ascending: false }).limit(2000)));
  },
};

Rotas.digitacao = {
  modulo: "consig", titulo: "Consignado - Controle de Digitações", trilha: "Crédito Consignado >> BackOffice >> Digitação de Propostas",
  async render(el, p) {
    let qy = sb.from("sis_contratos").select("id, banco_id, convenio_id, digitacao_situacao, pendencias, situacao").neq("situacao", "cancelado").in("digitacao_situacao", ["pendente", "digitado"]);
    if (p.convenio) qy = qy.eq("convenio_id", p.convenio);
    const cts = await q(qy.limit(20000));
    const bancos = S.cache.bancos.filter((b) => b.opera && cts.some((c) => c.banco_id === b.id));
    el.innerHTML = `<div class="painel centro" style="max-width:860px"><div class="cab">Filtros</div><div class="corpo linha-filtros" style="justify-content:center">
      <label>Convênio<select class="campo" id="dConv">${opcoes(S.cache.convenios, p.convenio, "Indiferente")}</select></label><button class="btn" id="dF">Filtrar</button></div></div>
      <div class="centro" style="max-width:860px">${bancos.map((b) => {
        const l = cts.filter((c) => c.banco_id === b.id && c.digitacao_situacao === "pendente");
        const prob = l.filter((c) => (c.pendencias || []).length).length;
        return `<div class="card-banco"><div class="logo">${esc(b.nome)}</div><div class="info"><table class="form">
          <tr><th>Contratos a digitar</th><td><b style="font-size:18px">${l.length}</b></td><th>OK</th><td>${l.length - prob}</td><th>C/ problema</th><td style="color:var(--perigo)"><b>${prob}</b></td></tr>
          <tr><th>Já digitados</th><td colspan="5">${cts.filter((c) => c.banco_id === b.id && c.digitacao_situacao === "digitado").length}</td></tr></table></div>
          <div style="text-align:center;font-size:24px;cursor:pointer" title="Ver contratos" onclick="ir('contratos?banco=${b.id}&digitacao=pendente${p.convenio ? "&convenio=" + p.convenio : ""}')">🔍</div></div>`;
      }).join("") || '<div class="vazio">Nenhum contrato pendente de digitação.</div>'}</div>`;
    $("#dF").onclick = () => ir("digitacao?" + paramsStr({ convenio: $("#dConv").value }));
  },
};

Rotas.pendencias = {
  modulo: "consig", titulo: "Pendências", trilha: "Crédito Consignado >> Produção >> Pendências",
  async render(el) {
    let qy = sb.from("sis_contratos").select(SEL_CONTRATO).or("devolvido.eq.true,pendencias.neq.{}").neq("situacao", "cancelado");
    if (!pode("contratos_ver_todos")) qy = qy.eq("vendedor_id", S.eu.id);
    const l = await q(qy.order("esteira_desde").limit(2000));
    const porOp = {};
    l.forEach((c) => (porOp[c.vendedor_id] = (porOp[c.vendedor_id] || 0) + 1));
    el.innerHTML = `<div class="grid4" style="margin-bottom:14px">${Object.entries(porOp).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([u, n]) => `<div class="kpi vermelho"><div class="rot">${esc(nomeDe("usuarios", u))}</div><div class="val">${n}</div></div>`).join("")}</div>
      <div class="rolagem"><table class="grade"><thead><tr><th><input type="checkbox" id="selTodos"></th>${CAB_CONTRATO}</tr></thead><tbody>
      ${l.map((c) => `<tr class="clicavel ${c.devolvido ? "devolvido" : "pend"}" onclick="abrirInline(${c.id}, this)">${colunasContrato(c)}</tr>`).join("") || '<tr><td colspan="24" class="vazio">Nenhuma pendência. 🎉</td></tr>'}</tbody></table></div>${LEGENDA}${painelAlterarLote()}`;
    $("#selTodos").onchange = (e) => $$(".selc").forEach((c) => (c.checked = e.target.checked));
    ligarAlterarLote();
  },
};

// ---------- relatórios ----------
async function contratosPeriodo(de, ate, campo = "criado_em") {
  let qy = sb.from("sis_contratos").select("id, total, liberacao, valor_producao, situacao, esteira_id, banco_id, convenio_id, vendedor_id, equipe, criado_em, averbacao_data");
  qy = campo === "averbacao_data" ? qy.gte(campo, de).lte(campo, ate) : qy.gte(campo, de + "T00:00:00").lte(campo, ate + "T23:59:59");
  return q(qy.limit(50000));
}
function graficoBarras(titulo, grupos) {
  const max = Math.max(...grupos.map((g) => g.v), 1);
  return `<div class="painel"><div class="cab">${esc(titulo)}</div><div class="corpo"><div class="graf-barras">
    ${grupos.map((g) => `<div class="item"><div style="text-align:right;font-weight:600">${esc(g.n)}</div><div><div class="b" style="width:${(g.v / max) * 100}%"></div></div><div><b>${brl(g.v)}</b> <span class="muted">(${g.q})</span></div></div>`).join("") || '<div class="vazio">Sem dados no período.</div>'}
  </div></div></div>`;
}
function agrupar(lista, chave, nome) {
  const m = {};
  lista.forEach((c) => { const k = c[chave] ?? "—"; (m[k] ||= { n: nome(k), v: 0, q: 0 }); m[k].v += Number(c.valor_producao); m[k].q++; });
  return Object.values(m).sort((a, b) => b.v - a.v);
}

Rotas["rel-producao"] = {
  modulo: "consig", titulo: "Gráficos - Valor de Produção", trilha: "Crédito Consignado >> Relatórios >> Produção", perm: "relatorios",
  async render(el, p) {
    const { de, ate } = periodoPadrao(p);
    const base = p.base || "criado_em";
    let l = await contratosPeriodo(de, ate, base);
    if (p.so !== "todos") l = l.filter((c) => c.situacao !== "cancelado");
    el.innerHTML = `<div class="painel"><div class="cab">Filtro</div><div class="corpo linha-filtros">
      <label>De<input type="date" class="campo" id="rDe" value="${de}"></label><label>Até<input type="date" class="campo" id="rAte" value="${ate}"></label>
      <label>Data base<select class="campo" id="rBase">${opcoesObj({ criado_em: "Data de início", averbacao_data: "Data de averbação" }, base, null)}</select></label>
      <label>Contratos<select class="campo" id="rSo">${opcoesObj({ ativos: "Sem cancelados", todos: "Todos" }, p.so || "ativos", null)}</select></label>
      <button class="btn mostarda" id="rF">Filtrar</button></div></div>
      <div class="grid4" style="margin-bottom:14px"><div class="kpi"><div class="rot">Produção</div><div class="val">${rs(l.reduce((s, c) => s + Number(c.valor_producao), 0))}</div></div>
        <div class="kpi mostarda"><div class="rot">Contratos</div><div class="val">${l.length}</div></div>
        <div class="kpi verde"><div class="rot">Averbados</div><div class="val">${l.filter((c) => c.situacao === "averbado").length}</div></div>
        <div class="kpi"><div class="rot">Ticket médio</div><div class="val">${rs(l.length ? l.reduce((s, c) => s + Number(c.valor_producao), 0) / l.length : 0)}</div></div></div>
      ${graficoBarras("Valor de produção por vendedor", agrupar(l, "vendedor_id", (k) => nomeDe("usuarios", k)))}
      <div class="grid2">${graficoBarras("Por equipe", agrupar(l, "equipe", (k) => k))}${graficoBarras("Por esteira", agrupar(l, "esteira_id", (k) => nomeDe("esteiras", k)))}</div>
      <div class="grid2">${graficoBarras("Por banco", agrupar(l, "banco_id", (k) => nomeDe("bancos", k)))}${graficoBarras("Por convênio", agrupar(l, "convenio_id", (k) => nomeDe("convenios", k)))}</div>`;
    $("#rF").onclick = () => ir("rel-producao?" + paramsStr({ de: $("#rDe").value, ate: $("#rAte").value, base: $("#rBase").value, so: $("#rSo").value }));
  },
};

Rotas["rel-cruzado"] = {
  modulo: "consig", titulo: "Esteiras x Bancos / Convênios / Vendedores", trilha: "Crédito Consignado >> Relatórios", perm: "relatorios",
  async render(el, p) {
    const { de, ate } = periodoPadrao(p);
    const eixo = p.eixo || "banco_id";
    const l = await contratosPeriodo(de, ate);
    const lista = eixo === "banco_id" ? "bancos" : eixo === "convenio_id" ? "convenios" : "usuarios";
    const cols = [...new Set(l.map((c) => c[eixo]))];
    const est = S.cache.esteiras.filter((e) => l.some((c) => c.esteira_id === e.id));
    const cel = (eId, k) => { const x = l.filter((c) => c.esteira_id === eId && c[eixo] === k); return x.length ? `${x.length}<br><small>${brl(x.reduce((s, c) => s + Number(c.total), 0))}</small>` : ""; };
    el.innerHTML = `<div class="painel"><div class="cab">Filtro</div><div class="corpo linha-filtros">
      <label>Cruzar esteiras com<select class="campo" id="xE">${opcoesObj({ banco_id: "Bancos", convenio_id: "Convênios", vendedor_id: "Vendedores" }, eixo, null)}</select></label>
      <label>Início de<input type="date" class="campo" id="xDe" value="${de}"></label><label>até<input type="date" class="campo" id="xAte" value="${ate}"></label><button class="btn mostarda" id="xF">Filtrar</button></div></div>
      <div class="rolagem"><table class="grade"><thead><tr><th>Esteira</th>${cols.map((k) => `<th class="num">${esc(nomeDe(lista, k))}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
      ${est.map((e) => { const x = l.filter((c) => c.esteira_id === e.id); return `<tr><td>${chipEsteira(e)}</td>${cols.map((k) => `<td class="num">${cel(e.id, k)}</td>`).join("")}<td class="num"><b>${x.length}</b><br><small>${brl(x.reduce((s, c) => s + Number(c.total), 0))}</small></td></tr>`; }).join("") || '<tr><td class="vazio">Sem contratos no período.</td></tr>'}
      </tbody></table></div>`;
    $("#xF").onclick = () => ir("rel-cruzado?" + paramsStr({ eixo: $("#xE").value, de: $("#xDe").value, ate: $("#xAte").value }));
  },
};

Rotas["rel-premios"] = {
  modulo: "consig", titulo: "Prêmios por Operador", trilha: "Crédito Consignado >> Relatórios >> Prêmios", perm: "relatorios",
  async render(el, p) {
    const { de, ate } = periodoPadrao(p);
    const regras = (await q(sb.from("sis_premio_regras").select("*").eq("ativo", true)));
    const regra = regras.find((r) => String(r.id) === p.regra) || regras[0];
    if (!regra) { el.innerHTML = '<div class="vazio">Cadastre uma regra de prêmio em Configurações → Regras de Prêmio.</div>'; return; }
    let l = await contratosPeriodo(de, ate, regra.so_averbados ? "averbacao_data" : "criado_em");
    l = l.filter((c) => c.situacao !== "cancelado" && (!regra.so_averbados || c.situacao === "averbado"));
    const base = (c) => Number(regra.base === "liberacao" ? c.liberacao : regra.base === "total" ? c.total : c.valor_producao);
    const por = {};
    l.forEach((c) => { const r = (por[c.vendedor_id] ||= { q: 0, b: 0 }); r.q++; r.b += base(c); });
    const linhas = Object.entries(por).sort((a, b) => b[1].b - a[1].b);
    el.innerHTML = `<div class="painel"><div class="cab">Filtro</div><div class="corpo linha-filtros">
      <label>Regra<select class="campo" id="pR">${opcoes(regras, regra.id, null)}</select></label>
      <label>De<input type="date" class="campo" id="pDe" value="${de}"></label><label>Até<input type="date" class="campo" id="pAte" value="${ate}"></label><button class="btn mostarda" id="pF">Calcular</button></div></div>
      <p class="muted">Regra interna: ${regra.percentual}% sobre ${regra.base === "liberacao" ? "a liberação" : regra.base === "total" ? "o total" : "o valor de produção"}${regra.so_averbados ? ", só contratos averbados no período" : ", contratos iniciados no período"}.</p>
      <table class="grade"><thead><tr><th>Operador</th><th>Equipe</th><th class="num">Contratos</th><th class="num">Base</th><th class="num">Prêmio</th></tr></thead><tbody>
      ${linhas.map(([u, r]) => `<tr><td>${esc(nomeDe("usuarios", u))}</td><td>${esc(achar("usuarios", u)?.equipe || "")}</td><td class="num">${r.q}</td><td class="num">${brl(r.b)}</td><td class="num"><b>${brl((r.b * regra.percentual) / 100)}</b></td></tr>`).join("") || '<tr><td colspan="5" class="vazio">Nada no período.</td></tr>'}
      </tbody><tfoot><tr><td colspan="2">Total</td><td class="num">${l.length}</td><td class="num">${brl(linhas.reduce((s, [, r]) => s + r.b, 0))}</td><td class="num">${brl(linhas.reduce((s, [, r]) => s + (r.b * regra.percentual) / 100, 0))}</td></tr></tfoot></table>`;
    $("#pF").onclick = () => ir("rel-premios?" + paramsStr({ regra: $("#pR").value, de: $("#pDe").value, ate: $("#pAte").value }));
  },
};

Rotas.contatos = {
  modulo: "crm", titulo: "Contatos Realizados", trilha: "CRM >> Relatórios >> Contatos", perm: "relatorios",
  async render(el, p) {
    const { de, ate } = periodoPadrao({ de: p.de || new Date().toISOString().slice(0, 10), ate: p.ate });
    let qy = sb.from("sis_contatos").select("*, sis_clientes(nome, cpf)").gte("criado_em", de + "T00:00:00").lte("criado_em", ate + "T23:59:59");
    if (p.op) qy = qy.eq("operador_id", p.op);
    const l = await q(qy.order("criado_em", { ascending: false }).limit(5000));
    el.innerHTML = `<div class="painel"><div class="cab">Filtro</div><div class="corpo linha-filtros">
      <label>De<input type="date" class="campo" id="cDe" value="${de}"></label><label>Até<input type="date" class="campo" id="cAte" value="${ate}"></label>
      <label>Operador<select class="campo" id="cOp">${opcoes(S.cache.usuarios, p.op, "Todos")}</select></label><button class="btn mostarda" id="cF">Filtrar</button></div></div>
      <p><b>${l.length}</b> contato(s).</p>
      <table class="grade"><thead><tr><th>Data</th><th>Operador</th><th>Cliente</th><th>CPF</th><th>Contato</th><th>Tabulação</th><th>Obs.</th></tr></thead><tbody>
      ${l.map((c) => `<tr><td>${dtt(c.criado_em)}</td><td>${esc(nomeDe("usuarios", c.operador_id))}</td><td><a href="#/cliente?id=${c.cliente_id}">${esc(c.sis_clientes?.nome)}</a></td><td>${cpfFmt(c.sis_clientes?.cpf)}</td><td>${esc(TIPOS_CONTATO[c.tipo_contato] || "-")}</td><td>${esc(nomeDe("tabulacoes", c.tabulacao_id))}</td><td>${esc(c.obs || "")}</td></tr>`).join("")}</tbody></table>`;
    $("#cF").onclick = () => ir("contatos?" + paramsStr({ de: $("#cDe").value, ate: $("#cAte").value, op: $("#cOp").value }));
  },
};
