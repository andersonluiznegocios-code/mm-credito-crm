// =====================================================================
// CAMPANHAS / FUNIL DE VENDAS · SORTEIO · AGENDA
// =====================================================================

Rotas.campanhas = {
  modulo: "camp", titulo: "Campanhas - Estatísticas e Carga", trilha: "Campanhas / Funil de Vendas >> Operação >> Campanhas", perm: "campanha_gerenciar",
  async render(el, p) {
    const camps = await q(sb.from("sis_campanhas").select("*").order("categoria").order("nome"));
    const ativas = camps.filter((c) => !!p.concluidas === c.concluida);
    const ops = await q(sb.from("sis_campanha_operadores").select("campanha_id"));
    const cont = {};
    await Promise.all(ativas.map(async (c) => {
      cont[c.id] = await q(sb.from("sis_campanha_clientes").select("id", { count: "exact", head: true }).eq("campanha_id", c.id));
    }));
    const cats = {};
    ativas.forEach((c) => (cats[c.categoria || "Sem categoria"] ||= []).push(c));
    el.innerHTML = `
      <div class="painel centro" style="max-width:1000px"><div class="cab">${p.concluidas ? "Campanhas concluídas" : "Campanhas em operação"}</div>
        <table class="grade"><thead><tr><th>Campanha</th><th>Status</th><th>Descrição</th><th>Convênio</th><th class="num">Clientes</th><th class="num">Operadores</th></tr></thead><tbody>
        ${Object.entries(cats).map(([cat, lista]) => `<tr><td colspan="6" style="background:var(--creme-2);font-weight:700">${esc(cat)}</td></tr>` +
          lista.map((c) => `<tr class="clicavel" onclick="ir('campanha?id=${c.id}')"><td><a>${esc(c.nome)}</a></td>
            <td>${c.sorteio_ativo ? '<span class="tag verde">SORTEIO ATIVO</span>' : '<span class="tag vermelha">SORTEIO INATIVO</span>'}</td>
            <td>${esc(c.descricao || "")}</td><td>${esc(nomeDe("convenios", c.convenio_id))}</td>
            <td class="num">${(cont[c.id] || 0).toLocaleString("pt-BR")}</td><td class="num">${ops.filter((o) => o.campanha_id === c.id).length}</td></tr>`).join("")).join("")
          || '<tr><td colspan="6" class="vazio">Nenhuma campanha.</td></tr>'}
        </tbody></table></div>
      <div class="painel centro" style="max-width:1000px"><div class="cab">Opções</div><div class="corpo">
        <a href="#/campanhas${p.concluidas ? "" : "?concluidas=1"}">${p.concluidas ? "Ver campanhas em operação" : "Clique aqui para ver as campanhas concluídas"}</a></div></div>
      <div class="painel centro" style="max-width:1000px"><div class="cab">Criar campanha</div><div class="corpo">
        <table class="form">
          <tr><th>Nome da campanha (*)</th><td><input class="campo" id="nNome" style="width:100%"></td></tr>
          <tr><th>Categoria</th><td><input class="campo" id="nCat" list="listaCats" placeholder="Ex.: GOV SP"><datalist id="listaCats">${Object.keys(cats).map((c) => `<option value="${esc(c)}">`).join("")}</datalist></td></tr>
          <tr><th>Convênio</th><td><select class="campo" id="nConv">${opcoes(S.cache.convenios, "", "Vários / não definido")}</select></td></tr>
          <tr><th>Descrição</th><td><input class="campo" id="nDesc" style="width:100%"></td></tr>
          <tr><th>Copiar operadores de</th><td><select class="campo" id="nCopia">${opcoes(camps, "", "Não copiar")}</select></td></tr>
        </table>
        <p style="text-align:center"><button class="btn mostarda" id="bCriar">Criar campanha</button></p></div></div>`;
    $("#bCriar").onclick = async () => {
      const nome = $("#nNome").value.trim();
      if (!nome) return toast("Informe o nome da campanha.", "erro");
      try {
        const [c] = await q(sb.from("sis_campanhas").insert({ nome, categoria: $("#nCat").value.trim() || null, descricao: $("#nDesc").value.trim() || null, convenio_id: $("#nConv").value || null }).select());
        const copia = $("#nCopia").value;
        if (copia) {
          const lista = await q(sb.from("sis_campanha_operadores").select("usuario_id").eq("campanha_id", copia));
          if (lista.length) await q(sb.from("sis_campanha_operadores").insert(lista.map((o) => ({ campanha_id: c.id, usuario_id: o.usuario_id }))));
        }
        toast("Campanha criada.", "ok");
        ir("campanha?id=" + c.id + "&aba=csv");
      } catch (e) { erro(e); }
    };
  },
};

// ---------- tela de uma campanha ----------
Rotas.campanha = {
  modulo: "camp", titulo: "Campanhas - Estatísticas e Carga", trilha: "Campanhas >> Campanha", perm: "campanha_gerenciar",
  async render(el, p) {
    const [camp] = await q(sb.from("sis_campanhas").select("*").eq("id", p.id));
    if (!camp) { el.innerHTML = '<div class="vazio">Campanha não encontrada.</div>'; return; }
    const aba = p.aba || "estatisticas";
    const total = await q(sb.from("sis_campanha_clientes").select("id", { count: "exact", head: true }).eq("campanha_id", camp.id));
    const abas = [["estatisticas", "📊 Estatísticas"], ["clientes", "🔎 Clientes"], ["excel", "⬇️ Download Excel"], ["editar", "✏️ Editar"], ["csv", "📤 Carregar CSV"], ["operadores", "✔️ Habilitar Operadores"]];
    el.innerHTML = `
      <div class="barra-acoes">${abas.map(([k, n]) => `<a class="${k === aba ? "ativa" : ""}" href="#/campanha?id=${camp.id}&aba=${k}">${n}</a>`).join("")}</div>
      <div class="painel"><table class="form"><tr><th>Campanha / Funil de Vendas</th><td><b>${esc(camp.nome)}</b> ${camp.sorteio_ativo ? '<span class="tag verde">SORTEIO ATIVO</span>' : '<span class="tag vermelha">SORTEIO INATIVO</span>'}</td><th style="width:90px">Clientes</th><td style="width:110px"><b>${total.toLocaleString("pt-BR")}</b></td></tr></table></div>
      <div id="campAba"><div class="carregando">Carregando…</div></div>`;
    const alvo = $("#campAba");
    await CampAbas[aba](alvo, camp, p);
  },
};

const CampAbas = {
  async estatisticas(el, camp, p) {
    let qy = sb.from("sis_campanha_clientes").select("tabulacao_id, encerrado, qtd_tentativas, operador_id").eq("campanha_id", camp.id).limit(100000);
    if (p.op) qy = qy.eq("operador_id", p.op);
    const linhas = await q(qy);
    const tot = linhas.length || 1;
    const por = {};
    linhas.forEach((l) => { const k = l.tabulacao_id || 0; por[k] = (por[k] || 0) + 1; });
    const contatos = await q(sb.from("sis_contatos").select("tabulacao_id, campanha_cliente_id, sis_campanha_clientes!inner(campanha_id)").eq("sis_campanha_clientes.campanha_id", camp.id).limit(100000));
    const incid = {};
    contatos.forEach((c) => { incid[c.tabulacao_id] = (incid[c.tabulacao_id] || 0) + 1; });
    const linhasTab = [{ id: 0, nome: "Ainda não trabalhado", cor: "#b0b7cc" }, ...S.cache.tabulacoes];
    const max = Math.max(...Object.values(por), 1);
    el.innerHTML = `
      <div class="painel centro"><div class="cab">Estatísticas</div><div class="corpo">
        <div class="linha-filtros" style="justify-content:center;margin-bottom:10px"><label>Operador<select class="campo" id="fOp">${opcoes(S.cache.usuarios, p.op, "Indiferente")}</select></label></div>
        <table class="grade"><thead><tr><th>Situação</th><th class="num">Clientes</th><th class="num">Incidências</th><th class="num">%</th><th style="width:35%">Gráfico</th></tr></thead><tbody>
        ${linhasTab.map((t) => `<tr><td><span class="chip" style="background:${esc(t.cor)}">${esc(t.nome)}</span></td><td class="num">${(por[t.id] || 0).toLocaleString("pt-BR")}</td><td class="num">${t.id ? (incid[t.id] || 0) : "-"}</td>
          <td class="num">${(((por[t.id] || 0) / tot) * 100).toFixed(2)}%</td><td><div class="barra-graf" style="width:${((por[t.id] || 0) / max) * 100}%;background:${esc(t.cor)}"></div></td></tr>`).join("")}
        </tbody><tfoot><tr><td>Totais</td><td class="num">${linhas.length.toLocaleString("pt-BR")}</td><td class="num">${contatos.length}</td><td class="num">100%</td><td></td></tr></tfoot></table>
        <p class="muted">Encerrados (venda, sem interesse ou limite de ${camp.max_tentativas} tentativas): <b>${linhas.filter((l) => l.encerrado).length}</b></p>
      </div></div>`;
    $("#fOp").onchange = (e) => ir(`campanha?id=${camp.id}&aba=estatisticas${e.target.value ? "&op=" + e.target.value : ""}`);
  },

  async clientes(el, camp, p) {
    const pag = Number(p.pag || 1), tam = 200;
    let qy = sb.from("sis_campanha_clientes").select("*, sis_clientes(cpf, nome, telefones)", { count: "exact" }).eq("campanha_id", camp.id);
    if (p.tab) qy = p.tab === "0" ? qy.is("tabulacao_id", null) : qy.eq("tabulacao_id", p.tab);
    if (p.op) qy = qy.eq("operador_id", p.op);
    if (p.enc) qy = qy.eq("encerrado", p.enc === "1");
    const { data, count, error } = await qy.order("ordem_sorteio").order("id").range((pag - 1) * tam, pag * tam - 1);
    if (error) throw error;
    const paginas = Math.max(1, Math.ceil((count || 0) / tam));
    const link = (n) => `campanha?id=${camp.id}&aba=clientes&pag=${n}${p.tab ? "&tab=" + p.tab : ""}${p.op ? "&op=" + p.op : ""}${p.enc ? "&enc=" + p.enc : ""}`;
    el.innerHTML = `
      <div class="painel"><div class="cab">Base de clientes</div><div class="corpo">
        <div class="linha-filtros">
          <label>Situação<select class="campo" id="fTab"><option value="">Indiferente</option><option value="0" ${p.tab === "0" ? "selected" : ""}>Ainda não trabalhado</option>${opcoes(S.cache.tabulacoes, p.tab, null)}</select></label>
          <label>Operador<select class="campo" id="fOp">${opcoes(S.cache.usuarios, p.op, "Indiferente")}</select></label>
          <label>Encerrado<select class="campo" id="fEnc"><option value="">Indiferente</option><option value="0" ${p.enc === "0" ? "selected" : ""}>Não</option><option value="1" ${p.enc === "1" ? "selected" : ""}>Sim</option></select></label>
          <button class="btn" id="bFiltrar">Filtrar</button>
        </div></div></div>
      <div class="paginacao"><span><button onclick="ir('${link(Math.max(1, pag - 1))}')">◀</button> Página ${pag} de ${paginas} <button onclick="ir('${link(Math.min(paginas, pag + 1))}')">▶</button></span><span>Listando ${data.length ? (pag - 1) * tam + 1 : 0} a ${(pag - 1) * tam + data.length} de ${(count || 0).toLocaleString("pt-BR")}</span></div>
      <div class="rolagem"><table class="grade"><thead><tr><th><input type="checkbox" id="selTodos"></th><th>Nome</th><th>CPF</th><th>Operador</th><th>Próxima tentativa</th><th>Situação</th><th class="num">Qtd. sorteios</th><th class="num">Tentativas</th><th class="num">Ordem</th><th>Último contato</th><th>Obs.</th></tr></thead><tbody>
      ${data.map((r) => `<tr class="${r.encerrado ? "muted" : ""}"><td><input type="checkbox" class="sel" value="${r.id}"></td>
        <td><a href="#/cliente?cpf=${esc(r.sis_clientes?.cpf)}">${esc(r.sis_clientes?.nome || "(sem nome)")}</a></td><td>${cpfFmt(r.sis_clientes?.cpf)}</td>
        <td>${esc(r.operador_id ? nomeDe("usuarios", r.operador_id) : "-")}${r.em_atendimento ? ' <span class="tag amarela">em atendimento</span>' : ""}</td>
        <td>${r.proxima_tentativa ? dtt(r.proxima_tentativa) : "Não definido"}</td>
        <td>${r.tabulacao_id ? `<span class="chip" style="background:${esc(achar("tabulacoes", r.tabulacao_id)?.cor)}">${esc(nomeDe("tabulacoes", r.tabulacao_id))}</span>` : "Não trabalhado"}${r.encerrado ? ' <span class="tag">encerrado</span>' : ""}</td>
        <td class="num">${r.qtd_sorteios}</td><td class="num">${r.qtd_tentativas}</td><td class="num">${r.ordem_sorteio}</td><td>${dtt(r.ultimo_contato_em)}</td><td>${esc(r.ultimo_contato_obs || "")}</td></tr>`).join("") || '<tr><td colspan="11" class="vazio">Nenhum cliente.</td></tr>'}
      </tbody></table></div>
      <div class="painel centro" style="max-width:640px;margin-top:12px"><div class="cab">Ações com os selecionados</div><div class="corpo linha-filtros" style="justify-content:center">
        <label>Ação<select class="campo" id="aAcao"><option value="">Selecione…</option><option value="situacao">Alterar situação</option><option value="fila">Devolver para a fila (tirar do operador)</option><option value="encerrar">Encerrar (tirar do sorteio)</option><option value="reabrir">Reabrir (voltar ao sorteio)</option><option value="topo">Mandar para o início da fila</option></select></label>
        <label>Situação<select class="campo" id="aTab">${opcoes(S.cache.tabulacoes, "", "—")}</select></label>
        <button class="btn mostarda" id="bAplicar">Aplicar ação</button></div></div>`;
    $("#bFiltrar").onclick = () => { p.tab = $("#fTab").value; p.op = $("#fOp").value; p.enc = $("#fEnc").value; ir(link(1)); };
    $("#selTodos").onchange = (e) => $$(".sel").forEach((c) => (c.checked = e.target.checked));
    $("#bAplicar").onclick = async () => {
      const ids = $$(".sel:checked").map((c) => Number(c.value));
      const acao = $("#aAcao").value;
      if (!ids.length || !acao) return toast("Selecione clientes e a ação.", "erro");
      let upd = {};
      if (acao === "situacao") { if (!$("#aTab").value) return toast("Escolha a situação.", "erro"); upd = { tabulacao_id: Number($("#aTab").value) }; }
      if (acao === "fila") upd = { operador_id: null, em_atendimento: false, proxima_tentativa: null };
      if (acao === "encerrar") upd = { encerrado: true, em_atendimento: false };
      if (acao === "reabrir") upd = { encerrado: false, qtd_tentativas: 0, proxima_tentativa: null };
      if (acao === "topo") upd = { ordem_sorteio: -1 };
      try { await q(sb.from("sis_campanha_clientes").update(upd).in("id", ids)); toast(`${ids.length} cliente(s) atualizados.`, "ok"); renderRota(); } catch (e) { erro(e); }
    };
  },

  async excel(el, camp) {
    el.innerHTML = '<div class="carregando">Gerando arquivo…</div>';
    const linhas = [["CPF", "NOME", "TELEFONES", "OPERADOR", "SITUACAO", "PROXIMA TENTATIVA", "QTD SORTEIOS", "TENTATIVAS", "ENCERRADO", "ULTIMO CONTATO", "OBS"]];
    for (let ini = 0; ; ini += 1000) {
      const d = await q(sb.from("sis_campanha_clientes").select("*, sis_clientes(cpf, nome, telefones)").eq("campanha_id", camp.id).order("id").range(ini, ini + 999));
      d.forEach((r) => linhas.push([r.sis_clientes?.cpf, r.sis_clientes?.nome, (r.sis_clientes?.telefones || []).join(" / "), r.operador_id ? nomeDe("usuarios", r.operador_id) : "", r.tabulacao_id ? nomeDe("tabulacoes", r.tabulacao_id) : "Não trabalhado", r.proxima_tentativa ? dtt(r.proxima_tentativa) : "", r.qtd_sorteios, r.qtd_tentativas, r.encerrado ? "SIM" : "NÃO", r.ultimo_contato_em ? dtt(r.ultimo_contato_em) : "", r.ultimo_contato_obs || ""]));
      if (d.length < 1000) break;
    }
    baixarCSV(`campanha_${camp.nome.replace(/\W+/g, "_")}.csv`, linhas);
    el.innerHTML = `<div class="vazio">Arquivo com ${linhas.length - 1} clientes baixado (abre no Excel).</div>`;
  },

  async editar(el, camp) {
    el.innerHTML = `<div class="painel centro"><div class="cab">Editar campanha</div><div class="corpo"><table class="form">
      <tr><th>Nome</th><td><input class="campo" id="eNome" value="${esc(camp.nome)}" style="width:100%"></td></tr>
      <tr><th>Categoria</th><td><input class="campo" id="eCat" value="${esc(camp.categoria || "")}"></td></tr>
      <tr><th>Descrição</th><td><input class="campo" id="eDesc" value="${esc(camp.descricao || "")}" style="width:100%"></td></tr>
      <tr><th>Convênio</th><td><select class="campo" id="eConv">${opcoes(S.cache.convenios, camp.convenio_id, "Vários / não definido")}</select></td></tr>
      <tr><th>Sorteio</th><td><select class="campo" id="eSort"><option value="1" ${camp.sorteio_ativo ? "selected" : ""}>Ativo</option><option value="0" ${!camp.sorteio_ativo ? "selected" : ""}>Inativo</option></select></td></tr>
      <tr><th>Máx. tentativas sem contato</th><td><input class="campo peq" type="number" min="1" id="eMax" value="${camp.max_tentativas}"> <span class="muted">depois disso o cliente sai do sorteio</span></td></tr>
      <tr><th>Volta pra fila depois de</th><td><input class="campo peq" type="number" min="0" id="eHoras" value="${camp.horas_retorno}"> horas <span class="muted">(quando não houve contato)</span></td></tr>
      <tr><th>Campanha concluída</th><td><select class="campo" id="eConc"><option value="0">Não</option><option value="1" ${camp.concluida ? "selected" : ""}>Sim</option></select></td></tr>
    </table><p style="text-align:center"><button class="btn mostarda" id="bSalvar">Salvar</button></p></div></div>`;
    $("#bSalvar").onclick = async () => {
      try {
        await q(sb.from("sis_campanhas").update({ nome: $("#eNome").value.trim(), categoria: $("#eCat").value.trim() || null, descricao: $("#eDesc").value.trim() || null, convenio_id: $("#eConv").value || null, sorteio_ativo: $("#eSort").value === "1", max_tentativas: Number($("#eMax").value) || 5, horas_retorno: Number($("#eHoras").value) || 0, concluida: $("#eConc").value === "1" }).eq("id", camp.id));
        toast("Campanha salva.", "ok"); renderRota();
      } catch (e) { erro(e); }
    };
  },

  async csv(el, camp) {
    el.innerHTML = `<div class="painel centro"><div class="cab">Carregar CSV</div><div class="corpo">
      <p>Colunas aceitas (a primeira linha é o cabeçalho): <b>CPF</b> (obrigatória), <b>NOME</b>, <b>TELEFONE</b> (ou TELEFONE 1, TELEFONE 2…; vários no mesmo campo separados por ; ou /), <b>NASCIMENTO</b>, <b>MATRICULA</b>, <b>INDICADO POR</b>. Qualquer outra coluna (PMT, MARGEM, ÓRGÃO…) é guardada junto do cliente e aparece no atendimento.</p>
      <p>Clientes que já estão na campanha são ignorados. Novos entram no <b>fim da fila</b> do sorteio.</p>
      <input type="file" id="arq" accept=".csv,.txt"> <button class="btn mostarda" id="bCarregar">Carregar</button>
      <div id="csvRes" style="margin-top:12px"></div></div></div>`;
    $("#bCarregar").onclick = async () => {
      const f = $("#arq").files[0];
      if (!f) return toast("Escolha o arquivo.", "erro");
      const res = $("#csvRes");
      try {
        const buf = await f.arrayBuffer();
        let texto = new TextDecoder("utf-8").decode(buf);
        if (texto.includes("�")) texto = new TextDecoder("windows-1252").decode(buf);
        const regs = lerCSVClientes(texto);
        res.innerHTML = `Lidos <b>${regs.length}</b> clientes. Gravando…`;
        let maxOrdem = (await q(sb.from("sis_campanha_clientes").select("ordem_sorteio").eq("campanha_id", camp.id).order("ordem_sorteio", { ascending: false }).limit(1)))[0]?.ordem_sorteio || 0;
        let novos = 0;
        for (let i = 0; i < regs.length; i += 500) {
          const lote = regs.slice(i, i + 500);
          // clientes novos entram; os que já existem mantêm o cadastro (só ganham telefones novos)
          await q(sb.from("sis_clientes").upsert(lote.map((r) => ({ cpf: r.cpf, nome: r.nome || null, telefones: r.telefones, nascimento: r.nascimento })), { onConflict: "cpf", ignoreDuplicates: true }));
          const cli = await q(sb.from("sis_clientes").select("id, cpf, telefones").in("cpf", lote.map((r) => r.cpf)));
          for (const c of cli) {
            const r = lote.find((x) => x.cpf === c.cpf);
            const novosTel = (r?.telefones || []).filter((t) => !(c.telefones || []).includes(t));
            if (novosTel.length) await sb.from("sis_clientes").update({ telefones: [...(c.telefones || []), ...novosTel] }).eq("id", c.id);
          }
          const mapa = Object.fromEntries(cli.map((c) => [c.cpf, c.id]));
          const ccs = lote.filter((r) => mapa[r.cpf]).map((r) => ({ campanha_id: camp.id, cliente_id: mapa[r.cpf], ordem_sorteio: ++maxOrdem, indicado_por: r.indicado || null, dados: r.extras }));
          const ins = await q(sb.from("sis_campanha_clientes").upsert(ccs, { onConflict: "campanha_id,cliente_id", ignoreDuplicates: true }).select("id"));
          novos += ins.length;
          if (camp.convenio_id) {
            const vinc = lote.filter((r) => r.matricula && mapa[r.cpf]).map((r) => ({ cliente_id: mapa[r.cpf], convenio_id: camp.convenio_id, matricula: r.matricula }));
            if (vinc.length) await q(sb.from("sis_vinculos").upsert(vinc, { onConflict: "cliente_id,convenio_id,matricula", ignoreDuplicates: true }));
          }
          res.innerHTML = `Gravando… ${Math.min(i + 500, regs.length)} de ${regs.length}`;
        }
        res.innerHTML = `<div class="tag verde" style="font-size:14px;padding:6px 10px">✔ ${novos} clientes novos na campanha · ${regs.length - novos} já estavam</div>`;
      } catch (e) { erro(e); res.textContent = "Erro: " + e.message; }
    };
  },

  async operadores(el, camp) {
    const hab = await q(sb.from("sis_campanha_operadores").select("usuario_id").eq("campanha_id", camp.id));
    const set = new Set(hab.map((h) => h.usuario_id));
    const us = S.cache.usuarios.filter((u) => u.ativo);
    el.innerHTML = `<div class="painel centro"><div class="cab">Operadores habilitados no sorteio</div><div class="corpo">
      <p><label><input type="checkbox" id="hTodos"> <b>Marcar todos</b></label></p>
      <table class="grade"><thead><tr><th></th><th>Nome</th><th>Perfil</th><th>Equipe</th></tr></thead><tbody>
      ${us.map((u) => `<tr><td><input type="checkbox" class="hab" value="${u.id}" ${set.has(u.id) ? "checked" : ""}></td><td>${esc(u.nome)}</td><td>${esc(PERFIS[u.perfil])}</td><td>${esc(u.equipe || "-")}</td></tr>`).join("")}
      </tbody></table><p style="text-align:center"><button class="btn mostarda" id="bHab">Salvar habilitações</button></p></div></div>`;
    $("#hTodos").onchange = (e) => $$(".hab").forEach((c) => (c.checked = e.target.checked));
    $("#bHab").onclick = async () => {
      try {
        await q(sb.from("sis_campanha_operadores").delete().eq("campanha_id", camp.id));
        const ids = $$(".hab:checked").map((c) => c.value);
        if (ids.length) await q(sb.from("sis_campanha_operadores").insert(ids.map((u) => ({ campanha_id: camp.id, usuario_id: u }))));
        toast("Operadores salvos.", "ok");
      } catch (e) { erro(e); }
    };
  },
};

function lerCSVClientes(texto) {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) throw new Error("O arquivo não tem linhas de clientes.");
  const delim = [";", ",", "\t", "|"].map((d) => ({ d, n: parseCsvLine(linhas[0], d).length })).sort((a, b) => b.n - a.n)[0].d;
  const cab = parseCsvLine(linhas[0], delim).map((h) => normalizarCabecalho(h));
  const idx = (...n) => cab.findIndex((h) => n.includes(h));
  const iCpf = idx("CPF", "CPF CNPJ", "DOCUMENTO");
  if (iCpf < 0) throw new Error("Não encontrei a coluna CPF. Colunas lidas: " + cab.join(" | "));
  const iNome = idx("NOME", "NOME CLIENTE", "CLIENTE", "NOME DO CLIENTE");
  const iNasc = idx("NASCIMENTO", "DATA NASCIMENTO", "DATA DE NASCIMENTO", "DT NASCIMENTO");
  const iMat = idx("MATRICULA", "MATRÍCULA", "N MATRICULA");
  const iInd = idx("INDICADO POR", "INDICACAO");
  const iTels = cab.map((h, i) => (/^(TELEFONES?|FONES?|CELULAR(ES)?|TEL|WHATSAPP)( \d+)?$/.test(h) ? i : -1)).filter((i) => i >= 0);
  const usados = new Set([iCpf, iNome, iNasc, iMat, iInd, ...iTels]);
  const out = [], vistos = new Set();
  for (let i = 1; i < linhas.length; i++) {
    const c = parseCsvLine(linhas[i], delim);
    let cpf = soDig(c[iCpf]);
    if (!cpf) continue;
    cpf = cpf.padStart(11, "0");
    if (vistos.has(cpf)) continue;
    vistos.add(cpf);
    const tels = [];
    iTels.forEach((t) => String(c[t] || "").split(/[;\/]/).forEach((x) => { const d = soDig(x); if (d.length >= 8 && !tels.includes(d)) tels.push(d); }));
    const extras = {};
    cab.forEach((h, k) => { if (!usados.has(k) && c[k] && c[k] !== "NULL") extras[h] = c[k].trim(); });
    out.push({ cpf, nome: iNome >= 0 ? (c[iNome] || "").trim() : "", telefones: tels, nascimento: iNasc >= 0 ? parseDataNascimento(c[iNasc]) : null, matricula: iMat >= 0 ? (c[iMat] || "").trim() : "", indicado: iInd >= 0 ? c[iInd] : "", extras });
  }
  return out;
}
function normalizarCabecalho(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim(); }
function parseCsvLine(linha, delim = ",") { const out = []; let a = "", dq = false; for (const ch of linha) { if (ch === '"') dq = !dq; else if (ch === delim && !dq) { out.push(a); a = ""; } else a += ch; } out.push(a); return out; }
function parseDataNascimento(v) {
  const t = String(v || "").trim(); let m;
  if ((m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/))) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return null;
}

// ---------- MEUS CLIENTES / SORTEIO ----------
Rotas["meus-clientes"] = {
  modulo: "camp", titulo: "Atendimento - Meus Clientes", trilha: "Campanhas / Funil de Vendas >> Operação >> Meus Clientes",
  async render(el) {
    const minhas = await q(sb.from("sis_campanha_operadores").select("campanha_id, sis_campanhas(id, nome, sorteio_ativo, concluida)").eq("usuario_id", S.eu.id));
    const camps = minhas.map((m) => m.sis_campanhas).filter((c) => c && c.sorteio_ativo && !c.concluida);
    const lista = await q(sb.from("sis_campanha_clientes").select("*, sis_clientes(cpf, nome), sis_campanhas(nome)").eq("operador_id", S.eu.id).eq("encerrado", false).order("proxima_tentativa", { ascending: true, nullsFirst: true }).limit(300));
    const agora = Date.now();
    const icone = (r) => {
      if (r.em_atendimento) return ["🟢", "Em atendimento"];
      if (!r.proxima_tentativa) return ["⚪", "Tentativa não necessária"];
      const t = new Date(r.proxima_tentativa).getTime();
      if (t < agora - 15 * 60000) return ["🔴", "Tentativa atrasada"];
      if (t <= agora + 15 * 60000) return ["🟢", "Tentativa pendente"];
      return ["🔵", "Tentativa mais tarde"];
    };
    el.innerHTML = `
      <div class="painel"><div class="cab">Meus Clientes / Oportunidades</div>
        <div class="fila-op">
          ${camps.length ? `<select class="campo" id="sCamp"><option value="">Todas as minhas campanhas</option>${camps.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("")}</select>
          <button class="btn mostarda btn-sorteio" id="bSortear">🍀 Sortear cliente</button>` : '<span class="muted">Você não está habilitado em nenhuma campanha com sorteio ativo. Peça ao supervisor para te habilitar.</span>'}
        </div>
        <table class="grade"><thead><tr><th></th><th>Cód.</th><th>Cliente</th><th>CPF</th><th>Campanha</th><th>Situação</th><th>Próxima tentativa</th><th>Observação</th><th></th></tr></thead><tbody>
        ${lista.map((r) => { const [ic, t] = icone(r); return `<tr class="clicavel" onclick="ir('cliente?cc=${r.id}')"><td title="${t}">${ic}</td><td>${r.id}</td><td>${esc(r.sis_clientes?.nome || "(sem nome)")}</td><td>${cpfFmt(r.sis_clientes?.cpf)}</td><td>${esc(r.sis_campanhas?.nome)}</td>
          <td>${r.tabulacao_id ? `<span class="chip" style="background:${esc(achar("tabulacoes", r.tabulacao_id)?.cor)}">${esc(nomeDe("tabulacoes", r.tabulacao_id))}</span>` : "Novo"}</td><td>${r.proxima_tentativa ? dtt(r.proxima_tentativa) : "-"}</td><td>${esc(r.ultimo_contato_obs || "")}</td>
          <td><button class="btn claro peq" onclick="event.stopPropagation();liberarCliente(${r.id})" title="Devolver para a fila">Liberar</button></td></tr>`; }).join("") || '<tr><td colspan="9" class="vazio">Nenhum cliente com você. Clique em Sortear cliente.</td></tr>'}
        </tbody></table>
        <div class="legenda" style="padding:8px 12px"><b>Legenda:</b> 🔴 Tentativa atrasada · 🟢 Tentativa pendente / em atendimento · 🔵 Tentativa mais tarde · ⚪ Tentativa não necessária</div>
      </div>`;
    const b = $("#bSortear");
    if (b) b.onclick = async () => {
      b.disabled = true;
      try {
        const { data, error } = await sb.rpc("sis_sortear", { p_campanha: $("#sCamp").value ? Number($("#sCamp").value) : null });
        if (error) throw error;
        if (!data) { toast("Não há clientes disponíveis para sorteio agora.", "erro"); b.disabled = false; return; }
        ir("cliente?cc=" + data);
      } catch (e) { erro(e); b.disabled = false; }
    };
  },
};
async function liberarCliente(id) {
  if (!(await confirmar("Devolver este cliente para a fila do sorteio?"))) return;
  try { await q(sb.rpc("sis_liberar", { p_cc: id })); toast("Cliente devolvido para a fila.", "ok"); renderRota(); } catch (e) { erro(e); }
}

// ---------- AGENDA ----------
Rotas.agenda = {
  modulo: "crm", titulo: "Agenda de Retornos", trilha: "CRM >> Agenda",
  async render(el, p) {
    const gerente = pode("campanha_gerenciar");
    let qy = sb.from("sis_campanha_clientes").select("*, sis_clientes(cpf, nome), sis_campanhas(nome)").eq("encerrado", false).not("proxima_tentativa", "is", null).not("operador_id", "is", null).order("proxima_tentativa").limit(500);
    if (!gerente || !p.todos) qy = qy.eq("operador_id", p.op || S.eu.id);
    if (p.de) qy = qy.gte("proxima_tentativa", p.de + "T00:00:00");
    if (p.ate) qy = qy.lte("proxima_tentativa", p.ate + "T23:59:59");
    const lista = await q(qy);
    const porDia = {};
    lista.forEach((r) => (porDia[new Date(r.proxima_tentativa).toLocaleDateString("pt-BR")] ||= []).push(r));
    el.innerHTML = `
      <div class="painel"><div class="cab">Filtro</div><div class="corpo linha-filtros">
        ${gerente ? `<label>Operador<select class="campo" id="aOp"><option value="">Eu</option><option value="todos" ${p.todos ? "selected" : ""}>Todos</option>${opcoes(S.cache.usuarios, p.op, null)}</select></label>` : ""}
        <label>De<input type="date" class="campo" id="aDe" value="${esc(p.de || "")}"></label><label>Até<input type="date" class="campo" id="aAte" value="${esc(p.ate || "")}"></label>
        <button class="btn" id="aFiltrar">Filtrar</button></div></div>
      ${Object.entries(porDia).map(([dia, rs2]) => `<div class="painel"><div class="cab cobalto">${dia} · ${rs2.length} retorno(s)</div><table class="grade"><thead><tr><th>Hora</th><th>Cliente</th><th>CPF</th><th>Campanha</th><th>Operador</th><th>Situação</th><th>Obs.</th></tr></thead><tbody>
        ${rs2.map((r) => `<tr class="clicavel" onclick="ir('cliente?cc=${r.id}')"><td><b>${new Date(r.proxima_tentativa).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</b>${new Date(r.proxima_tentativa) < new Date() ? ' <span class="tag vermelha">atrasado</span>' : ""}</td>
          <td>${esc(r.sis_clientes?.nome)}</td><td>${cpfFmt(r.sis_clientes?.cpf)}</td><td>${esc(r.sis_campanhas?.nome)}</td><td>${esc(nomeDe("usuarios", r.operador_id))}</td><td>${esc(nomeDe("tabulacoes", r.tabulacao_id))}</td><td>${esc(r.ultimo_contato_obs || "")}</td></tr>`).join("")}
        </tbody></table></div>`).join("") || '<div class="vazio">Nenhum retorno agendado.</div>'}`;
    $("#aFiltrar").onclick = () => {
      const o = $("#aOp")?.value || "";
      ir(`agenda?${o === "todos" ? "todos=1" : o ? "op=" + o : ""}&de=${$("#aDe").value}&ate=${$("#aAte").value}`);
    };
  },
};

// ---------- RELATÓRIO: campanhas por situação ----------
Rotas["rel-campanhas"] = {
  modulo: "camp", titulo: "Diário Global de Campanhas por Situação", trilha: "Campanhas >> Relatórios", perm: "campanha_gerenciar",
  async render(el, p) {
    const de = p.de || new Date().toISOString().slice(0, 10), ate = p.ate || de;
    const cont = await q(sb.from("sis_contatos").select("operador_id, tabulacao_id, criado_em").gte("criado_em", de + "T00:00:00").lte("criado_em", ate + "T23:59:59").limit(50000));
    const ops = [...new Set(cont.map((c) => c.operador_id))];
    const tabs = S.cache.tabulacoes;
    el.innerHTML = `<div class="painel"><div class="cab">Período</div><div class="corpo linha-filtros"><label>De<input type="date" class="campo" id="rDe" value="${de}"></label><label>Até<input type="date" class="campo" id="rAte" value="${ate}"></label><button class="btn" id="rF">Filtrar</button></div></div>
      <div class="rolagem"><table class="grade"><thead><tr><th>Operador</th>${tabs.map((t) => `<th class="num">${esc(t.nome)}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
      ${ops.map((o) => { const m = cont.filter((c) => c.operador_id === o); return `<tr><td>${esc(nomeDe("usuarios", o))}</td>${tabs.map((t) => `<td class="num">${m.filter((c) => c.tabulacao_id === t.id).length || ""}</td>`).join("")}<td class="num"><b>${m.length}</b></td></tr>`; }).join("") || `<tr><td colspan="${tabs.length + 2}" class="vazio">Nenhum contato no período.</td></tr>`}
      </tbody><tfoot><tr><td>Total</td>${tabs.map((t) => `<td class="num">${cont.filter((c) => c.tabulacao_id === t.id).length}</td>`).join("")}<td class="num">${cont.length}</td></tr></tfoot></table></div>`;
    $("#rF").onclick = () => ir(`rel-campanhas?de=${$("#rDe").value}&ate=${$("#rAte").value}`);
  },
};
