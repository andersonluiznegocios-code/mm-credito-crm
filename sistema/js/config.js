// =====================================================================
// CONFIGURAÇÕES (perfil Master / quem tiver permissão)
// =====================================================================

// CRUD genérico para cadastros simples
function crudSimples({ tabela, titulo, campos, ordem = "nome", rota }) {
  return {
    modulo: "cfg", titulo, trilha: "Configurações >> " + titulo, perm: rota === "cfg-esteiras" ? "config" : "config",
    async render(el) {
      const linhas = await q(sb.from(tabela).select("*").order(ordem));
      const inp = (c, v) => {
        if (c.tipo === "bool") return `<input type="checkbox" data-k="${c.k}" ${v ? "checked" : ""}>`;
        if (c.tipo === "cor") return `<input type="color" data-k="${c.k}" value="${esc(v || "#1f4fd1")}">`;
        if (c.opcoes) return `<select class="campo" data-k="${c.k}" style="min-width:120px">${c.opcoes().map(([val, n]) => `<option value="${esc(val)}" ${String(val) === String(v ?? "") ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
        return `<input class="campo ${c.peq ? "peq" : ""}" data-k="${c.k}" value="${esc(v ?? "")}" ${c.tipo === "num" ? 'type="number" step="any"' : ""}>`;
      };
      const novo = Object.fromEntries(campos.map((c) => [c.k, c.padrao ?? (c.tipo === "bool" ? true : "")]));
      el.innerHTML = `<div class="painel centro" style="max-width:1000px"><div class="cab">${esc(titulo)}</div>
        <table class="grade"><thead><tr>${campos.map((c) => `<th>${esc(c.n)}</th>`).join("")}<th></th></tr></thead><tbody>
        ${linhas.map((l) => `<tr data-id="${l.id}">${campos.map((c) => `<td>${inp(c, l[c.k])}</td>`).join("")}<td style="white-space:nowrap"><button class="btn peq" data-salvar>Salvar</button> <button class="btn claro peq" data-senha title="Definir uma senha nova">🔑 Trocar senha</button>${u.id !== S.eu.id && (u.perfil !== "master" || S.eu.perfil === "master") ? ` <button class="btn peq" data-excluir style="background:var(--perigo)" title="Excluir usuário">🗑 Excluir</button>` : ""}</td></tr>`).join("")}
        <tr data-id="novo" style="background:var(--creme)">${campos.map((c) => `<td>${inp(c, novo[c.k])}</td>`).join("")}<td><button class="btn mostarda peq" data-salvar>+ Incluir</button></td></tr>
        </tbody></table></div>`;
      $$("[data-salvar]", el).forEach((b) => (b.onclick = async () => {
        const tr = b.closest("tr"), reg = {};
        $$("[data-k]", tr).forEach((i) => {
          const c = campos.find((x) => x.k === i.dataset.k);
          reg[c.k] = c.tipo === "bool" ? i.checked : c.tipo === "num" ? (i.value === "" ? null : Number(i.value)) : (i.value.trim() === "" ? null : i.value.trim());
          if (c.maiusc && reg[c.k]) reg[c.k] = reg[c.k].toUpperCase();
        });
        try {
          if (tr.dataset.id === "novo") await q(sb.from(tabela).insert(reg)); else await q(sb.from(tabela).update(reg).eq("id", tr.dataset.id));
          toast("Salvo.", "ok"); await carregarCache(true); renderRota();
        } catch (e) { erro(e); }
      }));
    },
  };
}

Rotas["cfg-bancos"] = crudSimples({ tabela: "sis_bancos", titulo: "Bancos", rota: "cfg-bancos", campos: [{ k: "nome", n: "Nome", maiusc: true }, { k: "opera", n: "MM digita neste banco", tipo: "bool", padrao: false }, { k: "credor", n: "Aparece como credor", tipo: "bool" }, { k: "ativo", n: "Ativo", tipo: "bool" }] });
Rotas["cfg-convenios"] = crudSimples({ tabela: "sis_convenios", titulo: "Convênios", campos: [{ k: "nome", n: "Nome", maiusc: true }, { k: "ativo", n: "Ativo", tipo: "bool" }] });
Rotas["cfg-tipos"] = crudSimples({ tabela: "sis_tipos_contrato", titulo: "Tipos de Contrato", campos: [{ k: "nome", n: "Nome" }, { k: "ativo", n: "Ativo", tipo: "bool" }] });
Rotas["cfg-motivos"] = crudSimples({ tabela: "sis_motivos_cancelamento", titulo: "Motivos de Cancelamento", campos: [{ k: "nome", n: "Motivo" }, { k: "ativo", n: "Ativo", tipo: "bool" }] });
Rotas["cfg-tabulacoes"] = crudSimples({ tabela: "sis_tabulacoes", titulo: "Tabulações (situações do funil)", ordem: "ordem", campos: [{ k: "ordem", n: "Ordem", tipo: "num", peq: true }, { k: "nome", n: "Nome" }, { k: "cor", n: "Cor", tipo: "cor" },
  { k: "tipo", n: "O que acontece", opcoes: () => [["sem_contato", "Sem contato: volta pro fim da fila (conta tentativa)"], ["agendar", "Agendar retorno (fica com o operador)"], ["encerrar", "Encerra (sai do sorteio)"], ["venda", "Venda (sai do sorteio)"], ["inicio", "Início de contato (situação inicial)"]], padrao: "sem_contato" }, { k: "ativo", n: "Ativo", tipo: "bool" }] });
Rotas["cfg-esteiras"] = crudSimples({ tabela: "sis_esteiras", titulo: "Esteiras", rota: "cfg-esteiras", ordem: "ordem", campos: [{ k: "ordem", n: "Ordem", tipo: "num", peq: true }, { k: "nome", n: "Nome", maiusc: true }, { k: "cor", n: "Cor", tipo: "cor" },
  { k: "situacao_auto", n: "Ao entrar, situação vira", opcoes: () => [["", "Não muda"], ...Object.entries(SITUACAO)] }, { k: "exige_motivo", n: "Exige motivo", tipo: "bool", padrao: false }, { k: "ativo", n: "Ativa", tipo: "bool" }] });
Rotas["cfg-checklist"] = crudSimples({ tabela: "sis_checklist_itens", titulo: "Checklist de Documentos", ordem: "ordem", campos: [{ k: "ordem", n: "Ordem", tipo: "num", peq: true }, { k: "nome", n: "Documento" },
  { k: "banco_id", n: "Só para o banco", opcoes: () => [["", "Todos"], ...S.cache.bancos.filter((b) => b.opera).map((b) => [b.id, b.nome])] }, { k: "convenio_id", n: "Só para o convênio", opcoes: () => [["", "Todos"], ...S.cache.convenios.map((b) => [b.id, b.nome])] },
  { k: "obrigatorio", n: "Obrigatório", tipo: "bool" }, { k: "ativo", n: "Ativo", tipo: "bool" }] });
Rotas["cfg-premios"] = crudSimples({ tabela: "sis_premio_regras", titulo: "Regras de Prêmio (internas)", campos: [{ k: "nome", n: "Nome" }, { k: "base", n: "Base", opcoes: () => [["valor_producao", "Valor de produção"], ["liberacao", "Liberação"], ["total", "Total"]], padrao: "valor_producao" }, { k: "percentual", n: "% prêmio", tipo: "num", peq: true }, { k: "so_averbados", n: "Só averbados", tipo: "bool" }, { k: "ativo", n: "Ativa", tipo: "bool" }] });

// ---------- tabelas, prazos e fatores ----------
Rotas["cfg-tabelas"] = {
  modulo: "cfg", titulo: "Tabelas, Prazos e Fatores", trilha: "Configurações >> Crédito >> Tabelas", perm: "config",
  async render(el, p) {
    await carregarCache(true);
    const banco = p.banco || S.cache.bancos.find((b) => b.opera)?.id;
    const tabs = S.cache.tabelas.filter((t) => String(t.banco_id) === String(banco) && (!p.conv || String(t.convenio_id) === p.conv) && (!p.prod || t.produto === p.prod) && (!p.so || (p.so === "ativas") === t.ativo))
      .sort((a, b) => nomeDe("convenios", a.convenio_id).localeCompare(nomeDe("convenios", b.convenio_id)) || a.produto.localeCompare(b.produto) || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
    el.innerHTML = `
      <div class="painel"><div class="corpo linha-filtros"><label>Banco<select class="campo" id="tbB">${opcoes(S.cache.bancos.filter((b) => b.opera), banco, null)}</select></label>
        <label>Convênio<select class="campo" id="tbC">${opcoes(S.cache.convenios, p.conv, "Todos")}</select></label>
        <label>Produto<select class="campo" id="tbP">${opcoesObj(PRODUTO, p.prod, "Todos")}</select></label>
        <label>Mostrar<select class="campo" id="tbS">${opcoesObj({ ativas: "Só ativas (liberadas no simulador)", inativas: "Só inativas" }, p.so, "Todas")}</select></label>
        <span class="muted">${tabs.length} tabela(s)</span></div></div>
      <div class="painel"><div class="cab">Tabelas de ${esc(nomeDe("bancos", banco))}</div>
        <table class="grade"><thead><tr><th>Tabela</th><th>Produto</th><th>Convênio</th><th>Ativa</th><th>Prazos · fator · comissão %</th><th></th></tr></thead><tbody>
        ${tabs.map((t) => { const pz = S.cache.prazos.filter((x) => x.tabela_id === t.id); return `<tr data-id="${t.id}">
          <td><input class="campo" data-k="nome" value="${esc(t.nome)}"></td><td><select class="campo" data-k="produto">${opcoesObj(PRODUTO, t.produto, null)}</select></td>
          <td><select class="campo" data-k="convenio_id">${opcoes(S.cache.convenios, t.convenio_id, "Todos")}</select></td><td><input type="checkbox" data-k="ativo" ${t.ativo ? "checked" : ""}></td>
          <td>${pz.map((x) => `<div style="display:flex;gap:4px;margin:2px 0" data-pz="${x.id}"><input class="campo peq" data-p="prazo" value="${x.prazo}" type="number" style="width:60px;min-width:60px"><input class="campo" data-p="fator" value="${x.fator ?? ""}" placeholder="fator" style="min-width:120px;width:120px"><input class="campo peq" data-p="comissao_pct" value="${x.comissao_pct ?? ""}" placeholder="%" style="width:60px;min-width:60px"><button class="btn perigo peq" data-delpz="${x.id}">✕</button></div>`).join("")}
            <div style="display:flex;gap:4px;margin:2px 0" data-pz="novo"><input class="campo peq" data-p="prazo" placeholder="prazo" type="number" style="width:60px;min-width:60px"><input class="campo" data-p="fator" placeholder="fator" style="min-width:120px;width:120px"><input class="campo peq" data-p="comissao_pct" placeholder="%" style="width:60px;min-width:60px"></div></td>
          <td><button class="btn peq" data-salvar>Salvar</button></td></tr>`; }).join("")}
        <tr data-id="novo" style="background:var(--creme)"><td><input class="campo" data-k="nome" placeholder="Ex.: COMERCIAL | FLEX 1"></td><td><select class="campo" data-k="produto">${opcoesObj(PRODUTO, "cartao_beneficio", null)}</select></td><td><select class="campo" data-k="convenio_id">${opcoes(S.cache.convenios, "", "Todos")}</select></td><td><input type="checkbox" data-k="ativo" checked></td><td class="muted">salve a tabela e depois inclua os prazos</td><td><button class="btn mostarda peq" data-salvar>+ Incluir</button></td></tr>
        </tbody></table></div>
      <div class="painel"><div class="cab mostarda">Importar várias de uma vez</div><div class="corpo">
        <p>Cole linhas do Excel no formato <b>BANCO ; TABELA ; PRODUTO ; CONVÊNIO ; PRAZO ; FATOR ; COMISSÃO %</b> (produto: CB, CC ou EMP; convênio vazio = todos). Tabelas e prazos existentes são atualizados.</p>
        <textarea class="campo" id="tbImp" style="min-height:120px" placeholder="NEO CRÉDITO;COMERCIAL | FLEX 1;CB;GOVERNO DE SÃO PAULO;96;0,0327471990;18"></textarea>
        <p><button class="btn mostarda" id="bImp">Importar</button></p></div></div>`;
    const filtrar = () => ir("cfg-tabelas?" + paramsStr({ banco: $("#tbB").value, conv: $("#tbC").value, prod: $("#tbP").value, so: $("#tbS").value }));
    ["#tbB", "#tbC", "#tbP", "#tbS"].forEach((x) => ($(x).onchange = filtrar));
    $$("[data-delpz]", el).forEach((b) => (b.onclick = async () => { if (await confirmar("Excluir este prazo?")) { try { await q(sb.from("sis_tabela_prazos").delete().eq("id", b.dataset.delpz)); renderRota(); } catch (e) { erro(e); } } }));
    $$("[data-salvar]", el).forEach((b) => (b.onclick = async () => {
      const tr = b.closest("tr");
      const reg = { banco_id: Number(banco), nome: $('[data-k="nome"]', tr).value.trim(), produto: $('[data-k="produto"]', tr).value, convenio_id: $('[data-k="convenio_id"]', tr).value || null, ativo: $('[data-k="ativo"]', tr).checked };
      if (!reg.nome) return toast("Informe o nome da tabela.", "erro");
      try {
        let id = tr.dataset.id;
        if (id === "novo") id = (await q(sb.from("sis_tabelas").insert(reg).select()))[0].id; else await q(sb.from("sis_tabelas").update(reg).eq("id", id));
        for (const d of $$("[data-pz]", tr)) {
          const v = { tabela_id: Number(id), prazo: Number($('[data-p="prazo"]', d).value), fator: num($('[data-p="fator"]', d).value) || null, comissao_pct: $('[data-p="comissao_pct"]', d).value ? num($('[data-p="comissao_pct"]', d).value) : null };
          if (!v.prazo) continue;
          if (d.dataset.pz === "novo") await q(sb.from("sis_tabela_prazos").upsert(v, { onConflict: "tabela_id,prazo" })); else await q(sb.from("sis_tabela_prazos").update(v).eq("id", d.dataset.pz));
        }
        toast("Tabela salva.", "ok"); renderRota();
      } catch (e) { erro(e); }
    }));
    $("#bImp").onclick = async () => {
      const linhas = $("#tbImp").value.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((l) => l.length >= 6 && l[0]);
      const prodMap = { CB: "cartao_beneficio", CC: "cartao_credito", EMP: "emprestimo", EP: "emprestimo" };
      let ok = 0;
      try {
        for (const [bn, tn, pr, cv, pz, ft, cm] of linhas) {
          const b = S.cache.bancos.find((x) => normalizarCabecalho(x.nome) === normalizarCabecalho(bn));
          if (!b) { toast("Banco não encontrado: " + bn, "erro"); continue; }
          const conv = cv ? S.cache.convenios.find((x) => normalizarCabecalho(x.nome) === normalizarCabecalho(cv)) : null;
          const produto = prodMap[(pr || "CB").toUpperCase()] || "cartao_beneficio";
          let t = (await q(sb.from("sis_tabelas").select("id").eq("banco_id", b.id).eq("nome", tn).eq("produto", produto).limit(1)))[0];
          if (!t) t = (await q(sb.from("sis_tabelas").insert({ banco_id: b.id, nome: tn, produto, convenio_id: conv?.id || null }).select()))[0];
          await q(sb.from("sis_tabela_prazos").upsert({ tabela_id: t.id, prazo: Number(pz), fator: num(ft), comissao_pct: cm ? num(cm) : null }, { onConflict: "tabela_id,prazo" }));
          ok++;
        }
        toast(`${ok} linha(s) importadas.`, "ok"); renderRota();
      } catch (e) { erro(e); }
    };
  },
};

// ---------- usuários ----------
Rotas["cfg-usuarios"] = {
  modulo: "cfg", titulo: "Usuários", trilha: "Configurações >> Pessoas e Acesso >> Usuários", perm: "usuarios",
  async render(el) {
    await carregarCache(true);
    const us = S.cache.usuarios;
    const perfisPermitidos = S.eu.perfil === "master" ? PERFIS : Object.fromEntries(Object.entries(PERFIS).filter(([k]) => k !== "master"));
    el.innerHTML = `<div class="painel"><div class="cab">Usuários do sistema</div>
      <table class="grade"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Equipe</th><th>Ativo</th><th></th></tr></thead><tbody>
      ${us.map((u) => `<tr data-id="${u.id}"><td><input class="campo" data-k="nome" value="${esc(u.nome)}"></td><td>${esc(u.email || "")}</td>
        <td><select class="campo" data-k="perfil" ${u.perfil === "master" && S.eu.perfil !== "master" ? "disabled" : ""}>${opcoesObj(u.perfil === "master" ? PERFIS : perfisPermitidos, u.perfil, null)}</select></td>
        <td><input class="campo" data-k="equipe" value="${esc(u.equipe || "")}"></td><td><input type="checkbox" data-k="ativo" ${u.ativo ? "checked" : ""} ${u.id === S.eu.id ? "disabled" : ""}></td>
        <td style="white-space:nowrap"><button class="btn peq" data-salvar>Salvar</button> <button class="btn claro peq" data-senha title="Definir uma senha nova">🔑 Trocar senha</button>${u.id !== S.eu.id && (u.perfil !== "master" || S.eu.perfil === "master") ? ` <button class="btn peq" data-excluir style="background:var(--perigo)" title="Excluir usuário">🗑 Excluir</button>` : ""}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="painel centro" style="max-width:640px"><div class="cab mostarda">Criar acesso</div><div class="corpo"><table class="form">
        <tr><th>Nome</th><td><input class="campo" id="uNome" style="width:100%"></td></tr><tr><th>E-mail</th><td><input class="campo" id="uEmail" type="email" style="width:100%"></td></tr>
        <tr><th>Senha inicial</th><td><input class="campo" id="uSenha" placeholder="mínimo 6 caracteres"></td></tr>
        <tr><th>Perfil</th><td><select class="campo" id="uPerfil">${opcoesObj(perfisPermitidos, "operador", null)}</select></td></tr><tr><th>Equipe</th><td><input class="campo" id="uEq"></td></tr></table>
        <p style="text-align:center"><button class="btn mostarda" id="bCriarU">Criar usuário</button></p>
        <p class="muted">Se o e-mail já tiver acesso ao Supabase deste projeto, o sistema só libera o perfil.</p></div></div>`;
    $$("[data-salvar]", el).forEach((b) => (b.onclick = async () => {
      const tr = b.closest("tr");
      try { await q(sb.from("sis_usuarios").update({ nome: $('[data-k="nome"]', tr).value.trim(), perfil: $('[data-k="perfil"]', tr).value, equipe: $('[data-k="equipe"]', tr).value.trim() || null, ativo: $('[data-k="ativo"]', tr).checked }).eq("id", tr.dataset.id)); toast("Usuário salvo.", "ok"); await carregarCache(true); } catch (e) { erro(e); }
    }));
    $$("[data-excluir]", el).forEach((b) => (b.onclick = async () => {
      const tr = b.closest("tr"), nome = $('[data-k="nome"]', tr).value.trim();
      if (!(await confirmar(`Excluir o usuário ${nome}? O acesso dele é apagado e não dá pra desfazer. Se ele já tiver contratos, operações ou atendimentos, o sistema não exclui (aí use Inativar).`))) return;
      try { await q(sb.rpc("sis_excluir_usuario", { p_usuario: tr.dataset.id })); toast(nome + " excluído.", "ok"); renderRota(); } catch (e) { erro(e); }
    }));
    $$("[data-senha]", el).forEach((b) => (b.onclick = () => {
      const tr = b.closest("tr"), nome = $('[data-k="nome"]', tr).value;
      modal("Trocar senha · " + nome, `<label>Nova senha (mínimo 6 caracteres)</label><input class="campo" id="nsSenha" style="width:100%" autocomplete="new-password">
        <p class="muted">A senha muda na hora. Passe a nova senha para a pessoa.</p>`,
        [{ texto: "Cancelar", classe: "claro", acao: () => {} },
         { texto: "Salvar senha", classe: "mostarda", acao: async () => {
            const v = $("#nsSenha").value;
            if (v.length < 6) { toast("Mínimo 6 caracteres.", "erro"); return false; }
            await q(sb.rpc("sis_trocar_senha", { p_usuario: tr.dataset.id, p_senha: v }));
            toast("Senha de " + nome + " trocada.", "ok");
          } }]);
    }));
    $("#bCriarU").onclick = async () => {
      const nome = $("#uNome").value.trim(), email = $("#uEmail").value.trim().toLowerCase(), senha = $("#uSenha").value;
      if (!nome || !email || senha.length < 6) return toast("Preencha nome, e-mail e senha (mín. 6).", "erro");
      try {
        // cliente separado para não trocar a sessão de quem está logado
        const aux = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "sis-aux" } });
        const { data, error } = await aux.auth.signUp({ email, password: senha, options: { data: { nome } } });
        let id = data?.user?.id;
        if (error && !/registered|exists/i.test(error.message)) throw error;
        if (!id) id = await q(sb.rpc("sis_id_por_email", { p_email: email }));
        if (!id) throw new Error("Não consegui localizar o usuário criado.");
        await q(sb.from("sis_usuarios").upsert({ id, nome, email, perfil: $("#uPerfil").value, equipe: $("#uEq").value.trim() || null, ativo: true }));
        toast("Usuário criado. Se o Supabase pedir confirmação de e-mail, a pessoa precisa clicar no link recebido.", "ok");
        renderRota();
      } catch (e) { erro(e); }
    };
  },
};

// ---------- permissões ----------
const CHAVES_PERM = {
  esteira_mover: "Mudar esteira / reenviar contratos",
  esteira_devolver: "Devolver contrato para ajuste",
  contrato_editar: "Alterar contratos (valores, situação, formalização…)",
  contratos_ver_todos: "Ver contratos e operações de todos (senão, só os próprios)",
  venda_cadastrar: "Cadastrar venda (gravar operação)",
  campanha_gerenciar: "Gerenciar campanhas (criar, carregar CSV, habilitar operadores)",
  relatorios: "Ver relatórios",
  rotinas_editar: "Editar rotinas de crédito",
  usuarios: "Cadastrar usuários",
  config: "Configurações (bancos, tabelas, esteiras…)",
};
Rotas["cfg-permissoes"] = {
  modulo: "cfg", titulo: "Permissões por Perfil", trilha: "Configurações >> Pessoas e Acesso >> Permissões", perm: "master",
  async render(el) {
    const ps = await q(sb.from("sis_permissoes").select("*"));
    const perfis = ["gerente", "supervisor", "backoffice", "operador"];
    const tem = (pf, k) => ps.find((x) => x.perfil === pf && x.chave === k)?.permitido;
    el.innerHTML = `<div class="painel centro" style="max-width:980px"><div class="cab">Quem pode fazer o quê</div>
      <table class="grade"><thead><tr><th>Permissão</th>${perfis.map((p) => `<th style="text-align:center">${PERFIS[p]}</th>`).join("")}</tr></thead><tbody>
      ${Object.entries(CHAVES_PERM).map(([k, n]) => `<tr><td>${esc(n)}</td>${perfis.map((pf) => `<td style="text-align:center"><input type="checkbox" class="pm" data-pf="${pf}" data-k="${k}" ${tem(pf, k) ? "checked" : ""}></td>`).join("")}</tr>`).join("")}
      </tbody></table><div class="corpo"><p class="muted">O perfil <b>Master</b> sempre pode tudo. As mudanças valem no próximo login da pessoa.</p>
      <p style="text-align:center"><button class="btn mostarda" id="bPm">Salvar permissões</button></p></div></div>`;
    $("#bPm").onclick = async () => {
      try { await q(sb.from("sis_permissoes").upsert($$(".pm").map((c) => ({ perfil: c.dataset.pf, chave: c.dataset.k, permitido: c.checked })), { onConflict: "perfil,chave" })); toast("Permissões salvas.", "ok"); } catch (e) { erro(e); }
    };
  },
};

// ---------- rotinas de crédito ----------
Rotas["cfg-rotinas"] = {
  modulo: "cfg", titulo: "Rotinas de Crédito", trilha: "Configurações >> Crédito >> Rotinas", perm: "rotinas_editar",
  async render(el, p) {
    const conv = p.conv || S.cache.convenios[0]?.id, banco = p.banco || S.cache.bancos.find((b) => b.opera)?.id;
    const [r] = await q(sb.from("sis_rotinas").select("*").eq("convenio_id", conv).eq("banco_id", banco));
    el.innerHTML = `<div class="painel centro" style="max-width:900px"><div class="cab">Rotina / norma de crédito</div><div class="corpo">
      <div class="linha-filtros"><label>Convênio<select class="campo" id="rC">${opcoes(S.cache.convenios, conv, null)}</select></label><label>Banco<select class="campo" id="rB">${opcoes(S.cache.bancos.filter((b) => b.opera), banco, null)}</select></label></div>
      <textarea class="campo" id="rT" style="min-height:320px;margin-top:10px" placeholder="Regras do banco para este convênio: idade, prazos, documentos, compra de dívida, averbação…">${esc(r?.texto || "")}</textarea>
      <p class="muted">${r ? "Última atualização: " + esc(nomeDe("usuarios", r.atualizado_por)) + " · " + dtt(r.atualizado_em) : ""}</p>
      <p style="text-align:center"><button class="btn mostarda" id="rS">Salvar rotina</button></p></div></div>`;
    $("#rC").onchange = $("#rB").onchange = () => ir(`cfg-rotinas?conv=${$("#rC").value}&banco=${$("#rB").value}`);
    $("#rS").onclick = async () => {
      try { await q(sb.from("sis_rotinas").upsert({ convenio_id: Number(conv), banco_id: Number(banco), texto: $("#rT").value, atualizado_por: S.eu.id, atualizado_em: new Date().toISOString() }, { onConflict: "convenio_id,banco_id" })); toast("Rotina salva.", "ok"); renderRota(); } catch (e) { erro(e); }
    };
  },
};
