// =====================================================================
// CRM · ATENDIMENTO · FICHA DO CLIENTE · SIMULADOR · GRAVAR OPERAÇÃO
// =====================================================================
const TIPOS_CONTATO = { telefonema: "📞 Telefonema", receptivo: "📲 Telefonema receptivo", whatsapp: "💬 WhatsApp", presencial: "🤝 Presencial", email_sms: "✉️ E-mail ou SMS" };
const MIDIAS = ["Sorteio", "Indicação", "WhatsApp", "Instagram", "SMS", "E-mail", "Site", "Presencial"];

Rotas.atendimento = {
  modulo: "crm", titulo: "Atendimento e Cadastro", trilha: "CRM >> Atendimento e Contatos >> Iniciar / Registrar",
  async render(el, p) {
    el.innerHTML = `
      <div class="painel centro" style="max-width:720px"><div class="cab">Iniciar atendimento / Registrar contato</div><div class="corpo">
        <table class="form">
          <tr><th>Buscar por</th><td><select class="campo" id="tBusca"><option value="cpf">CPF</option><option value="nome">Nome</option><option value="tel">Telefone</option><option value="op">Nº da operação</option></select></td></tr>
          <tr><th>Valor</th><td><input class="campo" id="vBusca" style="width:100%" autofocus></td></tr>
          <tr><th>Contato</th><td class="chips">${Object.entries(TIPOS_CONTATO).map(([k, v], i) => `<label class="tag" style="padding:6px 10px;cursor:pointer"><input type="radio" name="tCont" value="${k}" ${i === 0 ? "checked" : ""}> ${v}</label>`).join("")}</td></tr>
          <tr><th>Mídia</th><td><select class="campo" id="mid"><option value="">Como o cliente chegou até nós?</option>${MIDIAS.map((m) => `<option>${m}</option>`).join("")}</select></td></tr>
        </table>
        <p style="text-align:center"><button class="btn mostarda" id="bPesq">✔ Pesquisar</button></p>
        <div id="resBusca"></div></div></div>`;
    const pesquisar = async () => {
      const tipo = $("#tBusca").value, v = $("#vBusca").value.trim();
      if (!v) return;
      const extra = `&tipo=${$("input[name=tCont]:checked").value}&midia=${encodeURIComponent($("#mid").value)}`;
      if (tipo === "cpf") return ir("cliente?cpf=" + soDig(v).padStart(11, "0") + extra);
      if (tipo === "op") return ir("operacao?id=" + soDig(v));
      let qy = sb.from("sis_clientes").select("id, cpf, nome, telefones").limit(50);
      qy = tipo === "nome" ? qy.ilike("nome", `%${v}%`) : qy.contains("telefones", [soDig(v)]);
      const r = await q(qy);
      $("#resBusca").innerHTML = `<table class="grade"><thead><tr><th>Nome</th><th>CPF</th><th>Telefones</th></tr></thead><tbody>
        ${r.map((c) => `<tr class="clicavel" onclick="ir('cliente?cpf=${esc(c.cpf)}${extra}')"><td>${esc(c.nome)}</td><td>${cpfFmt(c.cpf)}</td><td>${esc((c.telefones || []).join(" / "))}</td></tr>`).join("") || '<tr><td colspan="3" class="vazio">Nenhum cliente encontrado.</td></tr>'}</tbody></table>`;
    };
    $("#bPesq").onclick = pesquisar;
    $("#vBusca").onkeydown = (e) => { if (e.key === "Enter") pesquisar(); };
  },
};

// ---------- FICHA DO CLIENTE ----------
Rotas.cliente = {
  modulo: "crm", titulo: "Atendimento - Ficha do Cliente", trilha: "CRM >> Atendimento >> Cliente",
  async render(el, p) {
    let cc = null, cli = null;
    if (p.cc) {
      [cc] = await q(sb.from("sis_campanha_clientes").select("*, sis_campanhas(*)").eq("id", p.cc));
      if (!cc) { el.innerHTML = '<div class="vazio">Cliente da campanha não encontrado ou não está com você.</div>'; return; }
      [cli] = await q(sb.from("sis_clientes").select("*").eq("id", cc.cliente_id));
    } else if (p.id) {
      [cli] = await q(sb.from("sis_clientes").select("*").eq("id", p.id));
    } else if (p.cpf) {
      [cli] = await q(sb.from("sis_clientes").select("*").eq("cpf", soDig(p.cpf).padStart(11, "0")));
      if (!cli) {
        el.innerHTML = `<div class="painel centro" style="max-width:680px"><div class="cab">Cadastro essencial · cliente novo</div><div class="corpo">
          <table class="form">
            <tr><th>CPF</th><td><b>${cpfFmt(p.cpf)}</b></td></tr>
            <tr><th>Nome completo (*)</th><td><input class="campo" id="nNome" style="width:100%"></td></tr>
            <tr><th>Nome social</th><td><input class="campo" id="nSocial" style="width:100%"></td></tr>
            <tr><th>Data de nascimento (*)</th><td><input type="date" class="campo" id="nNasc"></td></tr>
            <tr><th>Sexo</th><td><select class="campo" id="nSexo"><option></option><option>Masculino</option><option>Feminino</option></select></td></tr>
            <tr><th>Banco</th><td><input class="campo" id="nBanco" list="lBancosBR" style="width:100%"><datalist id="lBancosBR">${["BANCO DO BRASIL", "CAIXA ECONÔMICA FEDERAL", "BRADESCO", "ITAÚ UNIBANCO", "SANTANDER", "NUBANK", "INTER", "C6 BANK", "BANCO PAN", "MERCADO PAGO", "PICPAY", "SICOOB", "SICREDI"].map((b) => `<option value="${b}">`).join("")}</datalist></td></tr>
            <tr><th>Agência</th><td><input class="campo" id="nAg"></td></tr>
            <tr><th>Tipo de conta</th><td><select class="campo" id="nTConta"><option></option><option>Corrente</option><option>Poupança</option></select></td></tr>
            <tr><th>Conta nº</th><td><input class="campo" id="nConta"></td></tr>
            <tr><th>E-mail</th><td><input class="campo" id="nEmail" style="width:100%"></td></tr>
            <tr><th>Telefones</th><td>Celular (*) <input class="campo peq" id="nCel"> Residencial <input class="campo peq" id="nRes"> Comercial <input class="campo peq" id="nCom"></td></tr>
          </table>
          <p style="text-align:center"><button class="btn mostarda" id="bNovo">✔ Confirmar</button></p></div></div>`;
        $("#bNovo").onclick = async () => {
          const nome = $("#nNome").value.trim().toUpperCase(), cel = soDig($("#nCel").value);
          if (!nome || !$("#nNasc").value || !cel) return toast("Preencha nome, nascimento e celular.", "erro");
          try {
            const cad = { nome_social: $("#nSocial").value.trim(), sexo: $("#nSexo").value, banco: $("#nBanco").value.trim().toUpperCase(), agencia: $("#nAg").value.trim(), tipo_conta: $("#nTConta").value, conta: $("#nConta").value.trim(), tel_residencial: soDig($("#nRes").value), tel_comercial: soDig($("#nCom").value) };
            const [n] = await q(sb.from("sis_clientes").insert({ cpf: soDig(p.cpf).padStart(11, "0"), nome, nascimento: $("#nNasc").value, email: $("#nEmail").value.trim() || null, telefones: [cel, soDig($("#nRes").value), soDig($("#nCom").value)].filter(Boolean), cadastro: cad }).select());
            toast("Cliente cadastrado. Agora vincule a matrícula.", "ok");
            ir(`cliente?id=${n.id}&tipo=${p.tipo || ""}&midia=${encodeURIComponent(p.midia || "")}`);
          } catch (e) { erro(e); }
        };
        return;
      }
    }
    if (!cli) { el.innerHTML = '<div class="vazio">Cliente não encontrado.</div>'; return; }
    const vinculos = await q(sb.from("sis_vinculos").select("*").eq("cliente_id", cli.id).order("id"));
    const idade = cli.nascimento ? Math.floor((Date.now() - new Date(cli.nascimento + "T12:00:00")) / 31557600000) : null;
    const ctx = { cli, cc, vinculos, p };
    const aba = p.aba || "atendimento";
    const linkAba = (a) => `cliente?${p.cc ? "cc=" + p.cc : "id=" + cli.id}&aba=${a}${p.vinc ? "&vinc=" + p.vinc : ""}${p.tipo ? "&tipo=" + p.tipo : ""}${p.midia ? "&midia=" + encodeURIComponent(p.midia) : ""}`;
    el.innerHTML = `
      <div class="painel"><table class="form">
        <tr><th>Cliente</th><td><b style="font-size:15px">${esc(cli.nome || "(sem nome)")}</b></td><th style="width:120px">Convênio(s)</th><td>${vinculos.map((v) => esc(nomeDe("convenios", v.convenio_id))).join(", ") || "-"}</td></tr>
        <tr><th>CPF</th><td>${cpfFmt(cli.cpf)}</td><th>Nascimento</th><td>${dt(cli.nascimento)}${idade !== null ? ` (${idade} anos)` : ""}</td></tr>
        <tr><th>Telefones</th><td colspan="3">${(cli.telefones || []).map((t) => `<a href="https://wa.me/55${esc(t)}" target="_blank" rel="noopener" class="tag" style="margin-right:6px">📱 ${esc(t)}</a>`).join("") || "-"} <button type="button" class="btn mostarda" style="padding:2px 10px;font-size:12px;margin-left:6px" onclick="buscarTelefones(${cli.id}, '${esc(cli.cpf)}', '${esc((cli.nome || "").replace(/'/g, ""))}')">🔎 Buscar telefone</button></td></tr>
      </table></div>
      ${cc ? painelTabulacao(cc) : ""}
      <div class="abas">${[["atendimento", "Atendimento Principal"], ["simulacao", "Mensalidade e Simulações"], ["operacoes", "Operações"], ["cadastro", "Cadastro"], ["contatos", "Histórico de Contatos"]].map(([k, n]) => `<button class="${k === aba ? "ativa" : ""}" onclick="ir('${linkAba(k)}')">${n}</button>`).join("")}</div>
      <div id="abaCli"><div class="carregando">Carregando…</div></div>`;
    if (cc) ligarTabulacao(cc);
    await ClienteAbas[aba]($("#abaCli"), ctx);
  },
};

function painelTabulacao(cc) {
  const extras = Object.entries(cc.dados || {});
  return `<div class="painel"><div class="cab mostarda">Campanha: ${esc(cc.sis_campanhas?.nome)} · Tentativas ${cc.qtd_tentativas}/${cc.sis_campanhas?.max_tentativas} · Sorteado ${cc.qtd_sorteios}x</div><div class="corpo">
    ${extras.length ? `<div class="chips" style="margin-bottom:10px">${extras.map(([k, v]) => `<span class="tag">${esc(k)}: <b>${esc(v)}</b></span>`).join("")}</div>` : ""}
    ${cc.ultimo_contato_obs ? `<p class="muted">Último contato (${dtt(cc.ultimo_contato_em)}): ${esc(cc.ultimo_contato_obs)}</p>` : ""}
    <div class="linha-filtros">
      <label>Tabulação<select class="campo" id="tTab">${opcoes(S.cache.tabulacoes.filter((t) => t.ativo && t.tipo !== "inicio"), "", "Selecione…")}</select></label>
      <label id="lblProx" style="display:none">Retornar em<input type="datetime-local" class="campo" id="tProx"></label>
      <label>Contato<select class="campo" id="tTipo">${opcoesObj(TIPOS_CONTATO, "telefonema", null)}</select></label>
      <label style="flex:1">Observação<input class="campo" id="tObs" style="width:100%"></label>
      <button class="btn mostarda" id="bTabular">Tabular e finalizar</button>
    </div>
    <p class="muted" style="margin:6px 0 0">Sem contato (caixa postal, não atende…): o cliente volta pro fim da fila. Agendar: fica com você na data marcada. Venda / Sem interesse: sai do sorteio.</p>
  </div></div>`;
}
function ligarTabulacao(cc) {
  const sel = $("#tTab");
  sel.onchange = () => { const t = achar("tabulacoes", sel.value); $("#lblProx").style.display = t?.tipo === "agendar" ? "" : "none"; };
  $("#bTabular").onclick = async () => {
    const t = achar("tabulacoes", sel.value);
    if (!t) return toast("Escolha a tabulação.", "erro");
    const prox = $("#tProx").value ? new Date($("#tProx").value).toISOString() : null;
    if (t.tipo === "agendar" && !prox) return toast("Informe a data e hora do retorno.", "erro");
    try {
      await q(sb.rpc("sis_tabular", { p_cc: cc.id, p_tabulacao: t.id, p_obs: $("#tObs").value.trim() || null, p_proxima: prox, p_tipo_contato: $("#tTipo").value }));
      toast("Contato registrado.", "ok");
      ir("meus-clientes");
    } catch (e) { erro(e); }
  };
}

const ClienteAbas = {
  async atendimento(el, { cli, vinculos, p, cc }) {
    const ops = await q(sb.from("sis_operacoes").select("*").eq("cliente_id", cli.id).order("id", { ascending: false }).limit(5));
    el.innerHTML = `<div class="grid2">
      <div class="painel"><div class="cab">Convênios e matrículas</div><div class="corpo">
        <table class="grade"><thead><tr><th>Convênio</th><th>Matrícula</th><th>Órgão</th><th class="num">Margem CC</th><th class="num">Margem CB</th><th></th></tr></thead><tbody>
        ${vinculos.map((v) => `<tr><td>${esc(nomeDe("convenios", v.convenio_id))}</td><td>${esc(v.matricula || "-")}</td><td>${esc(v.orgao || "-")}</td><td class="num">${brl(v.margem_cartao_credito)}</td><td class="num">${brl(v.margem_cartao_beneficio)}</td>
          <td><button class="btn peq" onclick="ir('cliente?${cc ? "cc=" + cc.id : "id=" + cli.id}&aba=simulacao&vinc=${v.id}')">Simular</button></td></tr>`).join("") || '<tr><td colspan="6" class="vazio">Nenhum convênio cadastrado para este cliente.</td></tr>'}
        </tbody></table>
        <div class="linha-filtros" style="margin-top:10px"><label>Convênio<select class="campo" id="vConv">${opcoes(S.cache.convenios.filter((c) => c.ativo), cc?.sis_campanhas?.convenio_id)}</select></label>
          <label>Matrícula<input class="campo peq" id="vMat"></label><label>Órgão<input class="campo peq" id="vOrg"></label><button class="btn" id="bVinc">+ Adicionar</button></div>
      </div></div>
      <div class="painel"><div class="cab">Últimas operações</div><div class="corpo">
        <table class="grade"><thead><tr><th>Nº</th><th>Data</th><th>Convênio</th><th>Situação</th><th class="num">Total</th></tr></thead><tbody>
        ${ops.map((o) => `<tr class="clicavel" onclick="ir('operacao?id=${o.id}')"><td>${o.id}</td><td>${dt(o.criado_em)}</td><td>${esc(nomeDe("convenios", o.convenio_id))}</td><td>${esc(o.situacao.replace("_", " "))}</td><td class="num">${brl(o.valor_total)}</td></tr>`).join("") || '<tr><td colspan="5" class="vazio">Nenhuma operação.</td></tr>'}
        </tbody></table></div></div></div>`;
    $("#bVinc").onclick = async () => {
      if (!$("#vConv").value) return toast("Escolha o convênio.", "erro");
      try {
        const [v] = await q(sb.from("sis_vinculos").insert({ cliente_id: cli.id, convenio_id: Number($("#vConv").value), matricula: $("#vMat").value.trim(), orgao: $("#vOrg").value.trim() || null }).select());
        ir(`cliente?${cc ? "cc=" + cc.id : "id=" + cli.id}&aba=simulacao&vinc=${v.id}`);
      } catch (e) { erro(e); }
    };
  },

  async simulacao(el, ctx) {
    const { cli, vinculos, p, cc } = ctx;
    if (!vinculos.length) { el.innerHTML = '<div class="vazio">Cadastre primeiro o convênio e a matrícula do cliente na aba Atendimento Principal.</div>'; return; }
    const v = vinculos.find((x) => String(x.id) === String(p.vinc)) || vinculos[0];
    const credores = await q(sb.from("sis_credores").select("*").eq("vinculo_id", v.id).order("id"));
    const rotaBase = `cliente?${cc ? "cc=" + cc.id : "id=" + cli.id}&aba=simulacao&vinc=${v.id}`;
    const tabelasDe = (banco, produto) => S.cache.tabelas.filter((t) => t.ativo && String(t.banco_id) === String(banco) && t.produto === produto && (!t.convenio_id || t.convenio_id === v.convenio_id));
    const bancosOp = S.cache.bancos.filter((b) => b.opera && b.ativo);
    const bancosCred = S.cache.bancos.filter((b) => b.credor && b.ativo);
    const produtos = ["cartao_credito", "cartao_beneficio", "emprestimo"];
    const margem = { cartao_credito: v.margem_cartao_credito, cartao_beneficio: v.margem_cartao_beneficio, emprestimo: v.margem_emprestimo };
    el.innerHTML = `
      <div id="passo1">
      ${vinculos.length > 1 ? `<div class="linha-filtros" style="margin-bottom:10px"><label>Convênio / matrícula<select class="campo" onchange="ir('cliente?${cc ? "cc=" + cc.id : "id=" + cli.id}&aba=simulacao&vinc='+this.value)">${vinculos.map((x) => `<option value="${x.id}" ${x.id === v.id ? "selected" : ""}>${esc(nomeDe("convenios", x.convenio_id))} · ${esc(x.matricula || "s/ matrícula")}</option>`).join("")}</select></label></div>` : ""}
      <div class="painel centro" style="max-width:560px"><div class="cab">Detalhamento de crédito · ${esc(nomeDe("convenios", v.convenio_id))} · Matrícula ${esc(v.matricula || "-")}</div><div class="corpo">
        <table class="form">
          <tr><th>Margem cartão de crédito</th><td><input class="campo peq" id="mCC" value="${brl(v.margem_cartao_credito)}"></td></tr>
          <tr><th>Margem cartão benefício</th><td><input class="campo peq" id="mCB" value="${brl(v.margem_cartao_beneficio)}"></td></tr>
          <tr><th>Margem empréstimo</th><td><input class="campo peq" id="mEP" value="${brl(v.margem_emprestimo)}"></td></tr>
          <tr><th>Atualização</th><td class="muted">${v.atualizado_por ? esc(nomeDe("usuarios", v.atualizado_por)) + " · " + dtt(v.atualizado_em) : "-"}</td></tr>
        </table><p style="text-align:center"><button class="btn" id="bMarg">✏️ Salvar margens</button></p></div></div>
      ${produtos.map((pr) => `<div class="painel"><div class="cab">Credores de ${PRODUTO[pr]}</div>
        <table class="grade"><thead><tr><th>Credor</th><th class="num">Pendentes</th><th class="num">Pagas</th><th class="num">Prestação</th><th class="num">Dívida (saldo)</th><th>Nº contrato</th><th></th></tr></thead><tbody>
        ${credores.filter((c) => c.produto === pr).map((c) => `<tr><td>${esc(c.banco_nome)}</td><td class="num">${c.parcelas_pendentes ?? "IND"}</td><td class="num">${c.parcelas_pagas ?? "IND"}</td><td class="num">${brl(c.prestacao)}</td><td class="num">${brl(c.saldo_devedor)}</td><td>${esc(c.numero_contrato || "")}</td>
          <td><button class="btn perigo peq" onclick="excluirCredor(${c.id})">✕</button></td></tr>`).join("") || '<tr><td colspan="7" class="muted" style="text-align:center">Nenhum credor.</td></tr>'}
        </tbody></table><div style="text-align:center;padding:6px"><a style="cursor:pointer" onclick="novoCredor(${v.id}, '${pr}')">➕ Adicionar</a></div></div>`).join("")}
      <div class="painel"><div class="cab">Configurações do simulador</div><div class="corpo">
        <table class="form">${produtos.map((pr) => `<tr><th>${PRODUTO[pr]}</th><td>
          <select class="campo" data-banco="${pr}">${opcoes(bancosOp, "", "Banco…")}</select>
          <select class="campo" data-tabela="${pr}"><option value="">Tabela…</option></select>
          <select class="campo" data-prazo="${pr}"><option value="">Prazo…</option></select>
          <span class="muted" data-fator="${pr}"></span></td></tr>`).join("")}</table></div></div>
      <div class="painel"><div class="cab">Simulação</div><div class="corpo" id="simGrade"></div></div>
      <div class="grid2"><div class="painel"><div class="cab">Total da operação</div><div class="corpo" id="simTotal"></div></div>
        <div class="painel"><div class="cab mostarda">Gravar operação</div><div class="corpo">
          <table class="form"><tr><th>Objetivo</th><td><select class="campo" id="sObj"><option value="liberacao_maxima">Liberação máxima</option><option value="reducao_desconto">Redução máxima do desconto</option></select></td></tr>
          <tr><th>Mídia</th><td><select class="campo" id="sMid"><option value="">-</option>${MIDIAS.map((m) => `<option ${m === (p.midia || (cc ? "Sorteio" : "")) ? "selected" : ""}>${m}</option>`).join("")}</select></td></tr></table>
          <p style="text-align:center"><button class="btn mostarda btn-sorteio" id="bAvancar1" ${pode("venda_cadastrar") ? "" : "disabled title='Sem permissão'"}>💾 Gravar operação</button></p>
          <p class="muted" style="text-align:center">Abre a conferência: detalhes da venda, cadastro operacional, documentos e senha. A venda só é gravada no final.</p></div></div></div>
      </div>
      <div id="passo2" style="display:none"></div>`;

    $("#bMarg").onclick = async () => {
      try { await q(sb.from("sis_vinculos").update({ margem_cartao_credito: num($("#mCC").value), margem_cartao_beneficio: num($("#mCB").value), margem_emprestimo: num($("#mEP").value), atualizado_por: S.eu.id, atualizado_em: new Date().toISOString() }).eq("id", v.id)); toast("Margens salvas.", "ok"); renderRota(); } catch (e) { erro(e); }
    };
    window.novoCredor = (vincId, pr) => {
      modal("Adicionar credor · " + PRODUTO[pr], `<table class="form">
        <tr><th>Credor</th><td><input class="campo" id="cBanco" list="lCred" style="width:100%"><datalist id="lCred">${bancosCred.map((b) => `<option value="${esc(b.nome)}">`).join("")}</datalist></td></tr>
        <tr><th>Prestação</th><td><input class="campo peq" id="cPrest"></td></tr><tr><th>Saldo devedor</th><td><input class="campo peq" id="cSaldo"></td></tr>
        <tr><th>Parcelas pendentes / pagas</th><td><input class="campo peq" id="cPend" type="number"> / <input class="campo peq" id="cPag" type="number"></td></tr>
        <tr><th>Nº contrato</th><td><input class="campo" id="cNum"></td></tr></table>`,
      [{ texto: "Cancelar", classe: "claro", acao: () => {} }, { texto: "Adicionar", classe: "mostarda", acao: async () => {
        if (!$("#cBanco").value.trim()) { toast("Informe o credor.", "erro"); return false; }
        await q(sb.from("sis_credores").insert({ vinculo_id: vincId, produto: pr, banco_nome: $("#cBanco").value.trim().toUpperCase(), prestacao: num($("#cPrest").value), saldo_devedor: num($("#cSaldo").value), parcelas_pendentes: $("#cPend").value ? Number($("#cPend").value) : null, parcelas_pagas: $("#cPag").value ? Number($("#cPag").value) : null, numero_contrato: $("#cNum").value.trim() || null }));
        renderRota();
      } }]);
    };
    window.excluirCredor = async (id) => { if (await confirmar("Excluir este credor?")) { try { await q(sb.from("sis_credores").delete().eq("id", id)); renderRota(); } catch (e) { erro(e); } } };

    // selects encadeados banco → tabela → prazo
    let resultado = {};
    const cfg = {};
    produtos.forEach((pr) => {
      const sB = $(`[data-banco="${pr}"]`), sT = $(`[data-tabela="${pr}"]`), sP = $(`[data-prazo="${pr}"]`), sF = $(`[data-fator="${pr}"]`);
      cfg[pr] = { fator: 0 };
      sB.onchange = () => { sT.innerHTML = opcoes(tabelasDe(sB.value, pr), "", "Tabela…"); sP.innerHTML = '<option value="">Prazo…</option>'; Object.assign(cfg[pr], { banco: sB.value, tabela: "", prazo: "", fator: 0 }); sF.textContent = ""; calc(); };
      sT.onchange = () => {
        const pz = S.cache.prazos.filter((x) => String(x.tabela_id) === sT.value);
        sP.innerHTML = opcoes(pz.map((x) => ({ id: x.id, nome: x.prazo + " meses" + (x.fator ? "" : " (sem fator)") })), pz.length === 1 ? pz[0].id : "", "Prazo…");
        cfg[pr].tabela = sT.value; sP.onchange(); };
      sP.onchange = () => {
        const pz = achar("prazos", sP.value);
        Object.assign(cfg[pr], { prazo: pz?.prazo || "", prazoId: sP.value, fator: Number(pz?.fator || 0) });
        sF.textContent = pz ? (pz.fator ? `Fator ${Number(pz.fator).toLocaleString("pt-BR", { maximumFractionDigits: 10 })}` : "⚠ prazo sem fator cadastrado") : "";
        calc(); };
      const unico = bancosOp.filter((b) => tabelasDe(b.id, pr).length);
      if (unico.length === 1) { sB.value = unico[0].id; sB.onchange(); const ts = tabelasDe(unico[0].id, pr); if (ts.length === 1) { sT.value = ts[0].id; sT.onchange(); } }
    });

    // grade de simulação
    $("#simGrade").innerHTML = produtos.map((pr) => `<h3 style="color:var(--marinho);margin:8px 0">${PRODUTO[pr]}</h3>
      <table class="grade" data-grade="${pr}"><thead><tr><th>Incluir</th><th>Credor</th><th class="num">Dívida</th><th class="num">Parcela</th><th class="num">Liberação</th><th class="num">Contrato</th></tr></thead><tbody>
      ${credores.filter((c) => c.produto === pr).map((c) => `<tr><td><input type="checkbox" class="inc" data-cred="${c.id}"></td><td>${esc(c.banco_nome)}</td><td class="num">${brl(c.saldo_devedor)}</td><td class="num"><input class="campo peq parc" data-cred="${c.id}" value="${brl(c.prestacao)}"></td><td class="num" colspan="2"><span class="muted">dívida comprada</span></td></tr>`).join("")}
      <tr><td><input type="checkbox" class="inc" data-margem="1"></td><td>${PRODUTO[pr]} (margem livre)</td><td class="num">-</td><td class="num"><input class="campo peq parc" data-margem="1" value="${brl(margem[pr])}"></td><td class="num" colspan="2"><span class="muted">usa a margem</span></td></tr>
      </tbody><tfoot><tr><td colspan="2">Contrato de ${PRODUTO[pr]}</td><td class="num" data-q></td><td class="num" data-p></td><td class="num" data-l></td><td class="num" data-t></td></tr></tfoot></table>`).join("");
    $$("#simGrade input").forEach((i) => (i.oninput = i.onchange = calc));

    function calc() {
      resultado = {};
      let tq = 0, tl = 0, tt = 0, tp = 0;
      produtos.forEach((pr) => {
        const g = $(`[data-grade="${pr}"]`); if (!g) return;
        let P = 0, Q = 0; const dividas = [];
        $$(".inc", g).forEach((ch) => {
          if (!ch.checked) return;
          const parcela = num($(`.parc[${ch.dataset.cred ? `data-cred="${ch.dataset.cred}"` : 'data-margem="1"'}]`, g).value);
          P += parcela;
          if (ch.dataset.cred) {
            const c = credores.find((x) => String(x.id) === ch.dataset.cred);
            Q += Number(c.saldo_devedor);
            dividas.push({ banco_credor: c.banco_nome, cod_contrato_credor: c.numero_contrato, prestacao: c.prestacao, saldo_devedor: c.saldo_devedor, parcelas_pendentes: c.parcelas_pendentes });
          }
        });
        const f = cfg[pr]?.fator || 0;
        const T = P > 0 && f > 0 ? Math.round((P / f) * 100) / 100 : 0;
        const L = Math.round((T - Q) * 100) / 100;
        $("[data-q]", g).textContent = brl(Q); $("[data-p]", g).textContent = brl(P);
        $("[data-l]", g).innerHTML = P > 0 && !f ? '<span class="tag vermelha">escolha banco/tabela/prazo</span>' : `<span style="color:${L < 0 ? "var(--perigo)" : "inherit"}">${brl(L)}</span>`;
        $("[data-t]", g).textContent = brl(T);
        if (P > 0) {
          resultado[pr] = { P, Q, T, L, dividas, f };
          tq += Q; tl += L; tt += T; tp += P;
        }
      });
      $("#simTotal").innerHTML = `<table class="form">
        ${produtos.map((pr) => `<tr><th>Liberação ${PRODUTO[pr].toLowerCase()}</th><td class="num">${brl(resultado[pr]?.L || 0)}</td></tr>`).join("")}
        <tr><th>Quitações</th><td class="num">${brl(tq)}</td></tr><tr><th>Soma das parcelas</th><td class="num">${brl(tp)}</td></tr>
        <tr><th style="background:var(--marinho);color:var(--mostarda-2)">TOTAL DA OPERAÇÃO</th><td class="num"><b style="font-size:16px">${brl(tt)}</b></td></tr></table>`;
    }
    calc();

    let payload = null;
    const arquivos = []; // { tipo, file }
    $("#bAvancar1").onclick = async () => {
      const prods = Object.keys(resultado);
      if (!prods.length) return toast("Marque pelo menos um credor ou margem.", "erro");
      for (const pr of prods) {
        if (!resultado[pr].f) return toast(`Escolha banco, tabela e prazo de ${PRODUTO[pr]}.`, "erro");
        if (resultado[pr].L < 0) return toast(`A liberação de ${PRODUTO[pr]} ficou negativa. Ajuste a parcela ou os credores.`, "erro");
      }
      payload = {
        cliente_id: cli.id, vinculo_id: v.id, convenio_id: v.convenio_id, campanha_id: cc?.campanha_id || null,
        midia: $("#sMid").value || null, objetivo: $("#sObj").value,
        contratos: prods.map((pr) => ({
          banco_id: cfg[pr].banco, tabela_id: cfg[pr].tabela, prazo: cfg[pr].prazo, fator: cfg[pr].fator, produto: pr,
          tipo_contrato: resultado[pr].Q > 0 ? "Compra" : (pr === "cartao_beneficio" ? "Cartão benefício" : pr === "cartao_credito" ? "Cartão de crédito" : "Margem livre"),
          liberacao: resultado[pr].L, dividas: resultado[pr].dividas,
          _r: { banco: nomeDe("bancos", cfg[pr].banco), tabela: nomeDe("tabelas", cfg[pr].tabela), prazo: cfg[pr].prazo, T: resultado[pr].T, L: resultado[pr].L, Q: resultado[pr].Q, P: Math.round(resultado[pr].T * cfg[pr].fator * 100) / 100, credores: resultado[pr].dividas.map((d) => d.banco_credor).join(", ") },
        })),
      };
      await montarConferencia();
      $("#passo1").style.display = "none"; $("#passo2").style.display = ""; window.scrollTo(0, 0);
    };

    async function montarConferencia() {
      const itens = (await q(sb.from("sis_checklist_itens").select("*").eq("ativo", true).order("ordem")))
        .filter((i) => payload.contratos.some((c) => (!i.banco_id || String(i.banco_id) === String(c.banco_id)) && (!i.convenio_id || i.convenio_id === v.convenio_id)));
      const ja = await q(sb.from("sis_documentos").select("tipo").eq("cliente_id", cli.id));
      const usuarios = S.cache.usuarios.filter((u) => u.ativo);
      const tot = (k) => payload.contratos.reduce((s, c) => s + c._r[k], 0);
      $("#passo2").innerHTML = `
        <div class="painel"><div class="cab">Gravar operação</div><table class="form">
          <tr><th>Operador</th><td>${esc(S.eu.nome)}</td><th>Cliente</th><td><b>${esc(cli.nome || "")}</b> · ${cpfFmt(cli.cpf)}</td></tr>
          <tr><th>Equipe</th><td>${esc(S.eu.equipe || "-")}</td><th>Convênio · matrícula</th><td>${esc(nomeDe("convenios", v.convenio_id))} · ${esc(v.matricula || "-")}</td></tr></table></div>
        <div class="painel"><div class="cab">Detalhes da venda</div><table class="form">
          <tr><th>Objetivo do cliente</th><td>${$("#sObj").selectedOptions[0].text}</td></tr>
          <tr><th>Vendedor</th><td><select class="campo" id="gVend">${opcoes(usuarios, S.eu.id, null)}</select></td></tr>
          <tr><th>Auditor</th><td><select class="campo" id="gAud">${opcoes(usuarios, "", "Sem auditor")}</select></td></tr>
          <tr><th>Tipo de recebimento</th><td><select class="campo" id="gTRec">${opcoesObj({ conta_corrente: "Conta corrente", conta_poupanca: "Conta poupança", ordem_pagamento: "Ordem de pagamento", pix: "PIX" }, "conta_corrente", null)}</select></td></tr>
          <tr><th>Senha de averbação</th><td><input class="campo" id="gSenhaAv" name="averb_${Date.now()}" autocomplete="off" data-lpignore="true"></td></tr></table></div>
        <div class="painel"><div class="cab cobalto">Contratos desta operação</div>
          <table class="grade"><thead><tr><th>Banco</th><th>Tabela</th><th>Prazo</th><th>Produto</th><th>Credores</th><th class="num">Parcela</th><th class="num">Dívida</th><th class="num">Liberação</th><th class="num">Total</th></tr></thead><tbody>
          ${payload.contratos.map((c) => `<tr><td>${esc(c._r.banco)}</td><td>${esc(c._r.tabela)}</td><td>${c._r.prazo}</td><td>${PRODUTO[c.produto]}</td><td>${esc(c._r.credores || "margem livre")}</td><td class="num">${brl(c._r.P)}</td><td class="num">${brl(c._r.Q)}</td><td class="num">${brl(c._r.L)}</td><td class="num"><b>${brl(c._r.T)}</b></td></tr>`).join("")}
          </tbody><tfoot><tr><td colspan="5">Total</td><td class="num">${brl(tot("P"))}</td><td class="num">${brl(tot("Q"))}</td><td class="num">${brl(tot("L"))}</td><td class="num">${brl(tot("T"))}</td></tr></tfoot></table></div>
        <details class="painel"><summary class="cab" style="cursor:pointer;list-style:none">Formalização dos contratos</summary><table class="form">
          <tr><th>Tipo</th><td><select class="campo" id="gFT">${opcoesObj({ nao_definido: "Não definido", digital: "Digital (link)", loja: "Loja", portador: "Portador", correio: "Correio" }, "digital", null)}</select></td></tr>
          <tr><th>Data / hora</th><td><input type="datetime-local" class="campo" id="gFD"></td></tr>
          <tr><th>Instruções</th><td><textarea class="campo" id="gFI"></textarea></td></tr></table></details>
        <details class="painel"><summary class="cab" style="cursor:pointer;list-style:none">Marcações e pendências</summary><div class="corpo">
          ${Object.entries(PENDENCIAS).map(([k, x]) => `<label style="margin-right:16px"><input type="checkbox" class="gPend" value="${k}"> ${x[0]}</label>`).join("")}
          <p><textarea class="campo" id="gObs" placeholder="Observação para o backoffice (vai para as ocorrências)"></textarea></p></div></details>
        <details class="painel"><summary class="cab" style="cursor:pointer;list-style:none">Liberação para o cliente</summary><table class="form">
          <tr><th>Tipo</th><td><select class="campo" id="gLT">${opcoesObj({ indefinido: "Indefinido", ted: "TED conta cliente", pix: "PIX", ordem_pagamento: "Ordem de pagamento" }, "ted", null)}</select></td></tr>
          <tr><th>Detalhes</th><td><textarea class="campo" id="gLD"></textarea></td></tr></table></details>
        <div class="painel"><div class="cab">Cadastro operacional</div><div class="corpo" style="display:flex;align-items:center;gap:14px;justify-content:space-between">
          <span id="statusCad"></span><button class="btn" id="bAbrirCad">📝 Preencher cadastro operacional</button></div></div>
        <div class="painel"><div class="cab">Documentos digitalizados</div><div class="corpo">
          <table class="grade"><thead><tr><th>Documento</th><th>Arquivo</th><th></th></tr></thead><tbody id="listaArq"></tbody></table>
          <p id="statusDocs" style="margin:8px 0"></p>
          <p style="text-align:center"><button class="btn" id="bAbrirDocs">📎 Anexar documentos</button></p></div></div>
        <div class="painel centro" style="max-width:620px"><div class="cab mostarda">Confirmação de registro</div><div class="corpo">
          <table class="form"><tr><th>Sua senha do sistema</th><td><input type="text" autocomplete="username" value="${esc(S.eu.email || "")}" style="position:absolute;left:-9999px" tabindex="-1" aria-hidden="true" readonly><input type="password" class="campo" id="gSenha" autocomplete="current-password"></td></tr></table>
          <p id="gAvisoDoc" style="display:none"><label><input type="checkbox" id="gComPend"> Gravar mesmo assim, com a pendência <b>Documento pendente</b></label></p>
          <p style="text-align:center"><button class="btn claro" id="bVoltarSim">← Voltar para a simulação</button> <button class="btn mostarda btn-sorteio" id="bGravar">💾 Gravar</button></p></div></div>`;

      const atualizarCad = () => {
        const f = camposObrigatoriosFaltando({ nome: cli.nome, nascimento: cli.nascimento, telefones: cli.telefones || [], cadastro: cli.cadastro || {} });
        $("#statusCad").innerHTML = f.length ? `<span class="tag vermelha">Incompleto</span> faltam: ${esc(f.join(", "))}` : '<span class="tag verde">Completo</span>';
        return f;
      };
      const faltaDocs = () => itens.filter((i) => i.obrigatorio && !ja.some((d) => d.tipo === i.nome) && !arquivos.some((a) => a.tipo === i.nome)).map((i) => i.nome);
      const atualizarDocs = () => {
        $("#listaArq").innerHTML = arquivos.map((a, k) => `<tr><td><b>${esc(a.tipo)}</b></td><td>${esc(a.file.name)} <span class="muted">(${Math.ceil(a.file.size / 1024)} KB)</span></td><td><button class="btn perigo peq" data-rm="${k}">✕</button></td></tr>`).join("") || '<tr><td colspan="3" class="muted" style="text-align:center">Nenhum arquivo anexado nesta venda.</td></tr>';
        $$("[data-rm]", $("#listaArq")).forEach((b) => (b.onclick = () => { arquivos.splice(Number(b.dataset.rm), 1); atualizarDocs(); }));
        const f = faltaDocs();
        $("#statusDocs").innerHTML = f.length ? `<span class="tag vermelha">Faltam obrigatórios</span> ${esc(f.join(", "))}` : '<span class="tag verde">Documentos obrigatórios OK</span>';
        $("#gAvisoDoc").style.display = f.length ? "" : "none";
        return f;
      };
      atualizarCad(); atualizarDocs();

      $("#bAbrirCad").onclick = () => {
        const m = modal("Cadastro operacional", `<p class="tag amarela" style="padding:6px 10px">Obrigatórios: ${esc(OBRIGATORIOS.map((o) => o[1]).join(", "))}</p>${formCadastroOperacional(cli)}`, [
          { texto: "Cancelar", classe: "claro", acao: () => {} },
          { texto: "Salvar cadastro", classe: "mostarda", acao: async () => { await salvarCadastroCliente(cli, lerCadastroDaTela(cli)); toast("Cadastro salvo.", "ok"); atualizarCad(); } },
        ], true);
        $("#bCad", m.el)?.remove();
      };
      $("#bAbrirDocs").onclick = () => {
        const linha = () => `<tr><td><select class="campo dTipo">${itens.map((i) => `<option>${esc(i.nome)}</option>`).join("")}<option>Outro</option></select></td><td><input type="file" class="dArq" multiple accept="image/*,application/pdf"></td></tr>`;
        const m = modal("Documentos digitalizados", `<table class="grade"><thead><tr><th>Documento</th><th>Arquivo digitalizado</th></tr></thead><tbody id="linhasDoc">${linha()}${linha()}${linha()}${linha()}${linha()}</tbody></table>
          <p><a style="cursor:pointer" id="maisLinha">➕ Incluir novo arquivo</a></p>`, [
          { texto: "Cancelar", classe: "claro", acao: () => {} },
          { texto: "Salvar", classe: "mostarda", acao: () => { $$("#linhasDoc tr").forEach((tr) => [...$(".dArq", tr).files].forEach((f) => arquivos.push({ tipo: $(".dTipo", tr).value, file: f }))); atualizarDocs(); } },
        ], true);
        $("#maisLinha", m.el).onclick = () => $("#linhasDoc").insertAdjacentHTML("beforeend", linha());
      };
      $("#bVoltarSim").onclick = () => { $("#passo2").style.display = "none"; $("#passo1").style.display = ""; };

      $("#bGravar").onclick = async () => {
        const fc = atualizarCad();
        if (fc.length) return toast("Preencha o cadastro operacional: " + fc.join(", "), "erro");
        const fd = atualizarDocs();
        if (fd.length && !$("#gComPend").checked) return toast("Anexe os documentos obrigatórios ou marque para gravar com pendência.", "erro");
        const senha = $("#gSenha").value;
        if (!senha) return toast("Digite sua senha para confirmar o registro.", "erro");
        const b = $("#bGravar"); b.disabled = true; b.textContent = "Conferindo senha…";
        try {
          const aux = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "sis-confirma" } });
          const { data: { session } } = await sb.auth.getSession();
          const { error: eSenha } = await aux.auth.signInWithPassword({ email: session.user.email, password: senha });
          $("#gSenha").value = "";
          if (eSenha) throw new Error("Senha incorreta.");
          b.textContent = "Gravando…";
          const pend = [...new Set([...$$(".gPend:checked").map((x) => x.value), ...(fd.length ? ["documento_pendente"] : [])])];
          const enviar = {
            ...payload, contratos: payload.contratos.map(({ _r, ...c }) => c), pendencias: pend,
            vendedor_id: $("#gVend").value, auditor_id: $("#gAud").value || null, tipo_recebimento: $("#gTRec").value,
            senha_averbacao: $("#gSenhaAv").value.trim() || null, formalizacao_tipo: $("#gFT").value,
            formalizacao_data: $("#gFD").value ? new Date($("#gFD").value).toISOString() : null, formalizacao_instr: $("#gFI").value.trim() || null,
            liberacao_tipo: $("#gLT").value, liberacao_detalhes: $("#gLD").value.trim() || null, obs: $("#gObs").value.trim() || null,
          };
          const opId = await q(sb.rpc("sis_gravar_operacao", { p: enviar }));
          for (const a of arquivos) {
            const caminho = `${cli.id}/op${opId}/${Date.now()}_${a.file.name.replace(/[^\w.\-]+/g, "_")}`;
            const { error } = await sb.storage.from("sis-documentos").upload(caminho, a.file);
            if (error) throw error;
            await q(sb.from("sis_documentos").insert({ operacao_id: opId, cliente_id: cli.id, tipo: a.tipo, caminho, nome_arquivo: a.file.name, tamanho: a.file.size, mime: a.file.type, usuario_id: S.eu.id }));
          }
          toast(`Operação ${opId} gravada${arquivos.length ? ` com ${arquivos.length} documento(s)` : ""}. Contratos na esteira de Supervisão.`, "ok");
          ir("operacao?id=" + opId);
        } catch (e) { erro(e); b.disabled = false; b.textContent = "💾 Gravar"; }
      };
    }
  },

  async operacoes(el, { cli }) {
    const ops = await q(sb.from("sis_operacoes").select("*").eq("cliente_id", cli.id).order("id", { ascending: false }));
    el.innerHTML = tabelaOperacoes(ops);
  },

  async cadastro(el, { cli }) {
    el.innerHTML = formCadastroOperacional(cli);
    ligarCadastroOperacional(cli);
  },

  async contatos(el, { cli }) {
    const cs = await q(sb.from("sis_contatos").select("*, sis_campanha_clientes(sis_campanhas(nome))").eq("cliente_id", cli.id).order("criado_em", { ascending: false }));
    el.innerHTML = `<table class="grade"><thead><tr><th>Data</th><th>Operador</th><th>Campanha</th><th>Contato</th><th>Tabulação</th><th>Observação</th><th>Retorno</th></tr></thead><tbody>
      ${cs.map((c) => `<tr><td>${dtt(c.criado_em)}</td><td>${esc(nomeDe("usuarios", c.operador_id))}</td><td>${esc(c.sis_campanha_clientes?.sis_campanhas?.nome || "-")}</td><td>${esc(TIPOS_CONTATO[c.tipo_contato] || c.tipo_contato || "-")}</td><td>${esc(nomeDe("tabulacoes", c.tabulacao_id))}</td><td>${esc(c.obs || "")}</td><td>${dtt(c.proxima_tentativa)}</td></tr>`).join("") || '<tr><td colspan="7" class="vazio">Nenhum contato registrado.</td></tr>'}</tbody></table>`;
  },
};

// ---------- CADASTRO OPERACIONAL (usado na ficha do cliente e na ficha do contrato) ----------
const CAMPOS_CADASTRO = [
  ["Identificação e dados pessoais", [["sexo", "Sexo", ["", "Masculino", "Feminino"]], ["estado_civil", "Estado civil", ["", "Solteiro(a)", "Casado(a)", "Divorciado(a)", "Viúvo(a)", "União estável"]], ["nacionalidade", "Nacionalidade"], ["naturalidade", "Naturalidade"], ["uf_naturalidade", "UF naturalidade"], ["rg", "RG"], ["rg_orgao", "Órgão emissor"], ["rg_uf", "UF do RG"], ["rg_emissao", "Data de emissão", "date"], ["pai", "Nome do pai"], ["mae", "Nome da mãe"]]],
  ["Cônjuge", [["conjuge_nome", "Nome"], ["conjuge_cpf", "CPF"], ["conjuge_nascimento", "Nascimento", "date"]]],
  ["Endereço", [["cep", "CEP"], ["logradouro", "Logradouro"], ["numero", "Número"], ["complemento", "Complemento"], ["bairro", "Bairro"], ["cidade", "Cidade"], ["uf", "UF"], ["tipo_residencia", "Tipo de residência", ["", "Própria", "Alugada", "Familiar", "Financiada", "Funcional", "Outros"]]]],
  ["Informações profissionais e funcionais", [["fonte_pagadora", "Empresa / fonte pagadora"], ["cargo", "Cargo / função"], ["orgao_secretaria", "Órgão / secretaria"], ["upag", "UPAG (unidade pagadora)"], ["regime_juridico", "Regime jurídico"], ["situacao_funcional", "Situação funcional"], ["admissao", "Data de admissão", "date"], ["salario", "Salário"]]],
  ["Dados bancários (para liberação)", [["banco", "Banco"], ["tipo_conta", "Tipo de conta", ["", "Corrente", "Poupança"]], ["agencia", "Agência"], ["conta", "Conta com dígito"], ["pix", "Chave PIX"]]],
];
function formCadastroOperacional(cli) {
  const c = cli.cadastro || {};
  const campo = ([k, rot, tipo]) => Array.isArray(tipo)
    ? `<select class="campo" data-cad="${k}">${tipo.map((o) => `<option ${o === (c[k] || "") ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
    : `<input class="campo" data-cad="${k}" type="${tipo === "date" ? "date" : "text"}" value="${esc(c[k] || "")}">`;
  return `<div class="painel"><div class="cab">Cadastro operacional</div><div class="corpo">
    <table class="form"><tr><th>CPF</th><td><b>${cpfFmt(cli.cpf)}</b></td><th>Nome</th><td><input class="campo" id="cadNome" value="${esc(cli.nome || "")}" style="width:100%"></td></tr>
    <tr><th>Nascimento</th><td><input type="date" class="campo" id="cadNasc" value="${esc(cli.nascimento || "")}"></td><th>E-mail</th><td><input class="campo" id="cadEmail" value="${esc(cli.email || "")}"></td></tr>
    <tr><th>Telefones</th><td colspan="3"><input class="campo" id="cadTel" style="width:100%" value="${esc((cli.telefones || []).join(" / "))}" placeholder="separe por /"></td></tr></table>
    ${CAMPOS_CADASTRO.map(([sec, campos]) => `<h3 style="color:var(--cobalto);margin:14px 0 6px">${esc(sec)}</h3><table class="form">${campos.map((cp, i) => i % 2 ? "" : `<tr><th>${esc(cp[1])}</th><td>${campo(cp)}</td>${campos[i + 1] ? `<th>${esc(campos[i + 1][1])}</th><td>${campo(campos[i + 1])}</td>` : "<th></th><td></td>"}</tr>`).join("")}</table>`).join("")}
    <p style="text-align:center"><button class="btn mostarda" id="bCad">Salvar cadastro</button></p></div></div>`;
}
function lerCadastroDaTela(cli) {
  const cad = { ...(cli.cadastro || {}) };
  $$("[data-cad]").forEach((i) => (cad[i.dataset.cad] = i.value.trim()));
  return { nome: $("#cadNome").value.trim().toUpperCase(), nascimento: $("#cadNasc").value || null, email: $("#cadEmail").value.trim() || null, telefones: $("#cadTel").value.split("/").map(soDig).filter(Boolean), cadastro: cad };
}
const OBRIGATORIOS = [["nome", "Nome"], ["nascimento", "Nascimento"], ["telefones", "Celular"], ["rg", "RG"], ["mae", "Nome da mãe"], ["cep", "CEP"], ["logradouro", "Endereço"], ["numero", "Número"], ["cidade", "Cidade"], ["uf", "UF"], ["banco", "Banco"], ["agencia", "Agência"], ["conta", "Conta"]];
function camposObrigatoriosFaltando(d) {
  return OBRIGATORIOS.filter(([k]) => { const v = ["nome", "nascimento", "telefones"].includes(k) ? d[k] : d.cadastro[k]; return Array.isArray(v) ? !v.length : !v; }).map(([, n]) => n);
}
async function salvarCadastroCliente(cli, d) {
  await q(sb.from("sis_clientes").update({ ...d, nome: d.nome || null, atualizado_em: new Date().toISOString() }).eq("id", cli.id));
  Object.assign(cli, d);
}
function ligarCadastroOperacional(cli) {
  $("#bCad").onclick = async () => {
    try { await salvarCadastroCliente(cli, lerCadastroDaTela(cli)); toast("Cadastro salvo.", "ok"); } catch (e) { erro(e); }
  };
}
