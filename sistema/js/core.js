// =====================================================================
// MM CRÉDITO — Sistema de Gestão · núcleo (login, menu, rotas, utilitários)
// =====================================================================
const sb = supabaseClient;
const S = { eu: null, perms: {}, cache: {} };
const Rotas = {};

// ---------- utilitários ----------
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (v) => (v === null || v === undefined || v === "") ? "-" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs = (v) => "R$ " + brl(v || 0);
const num = (v) => { if (v === null || v === undefined) return 0; if (typeof v === "number") return v; const s = String(v).trim(); if (!s) return 0; const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s); return isNaN(n) ? 0 : n; };
const dt = (v) => v ? new Date(v.length === 10 ? v + "T12:00:00" : v).toLocaleDateString("pt-BR") : "-";
const dtt = (v) => v ? new Date(v).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-";
const soDig = (v) => String(v || "").replace(/\D/g, "");
const cpfFmt = (v) => { const d = soDig(v); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : (v || "-"); };
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const pode = (chave) => S.eu?.perfil === "master" || !!S.perms[chave];
const diasDesde = (v) => Math.max(0, Math.floor((Date.now() - new Date(v).getTime()) / 86400000));
function diasUteisDesde(v) { let d = new Date(v), n = 0; const hoje = new Date(); d.setHours(0, 0, 0, 0); while (d < hoje) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w && w !== 6 && d <= hoje) n++; } return n; }
const SITUACAO = { iniciado: "Iniciado", em_averbacao: "Em averbação", averbado: "Averbado", cancelado: "Cancelado" };
const PRODUTO = { cartao_credito: "Cartão de crédito", cartao_beneficio: "Cartão benefício", emprestimo: "Empréstimo consignável" };
const PENDENCIAS = { senha_incorreta: ["Senha incorreta", "#c62828"], boleto_vencido: ["Boleto vencido", "#ef6c00"], documento_pendente: ["Documento pendente", "#6a1b9a"] };
const PERFIS = { master: "Master", gerente: "Gerente", supervisor: "Supervisor", backoffice: "Backoffice / Análise", operador: "Operador" };

function toast(msg, tipo = "") {
  const t = document.createElement("div");
  t.className = "toast " + tipo; t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), tipo === "erro" ? 7000 : 3500);
}
function erro(e) { console.error(e); toast(e?.message || String(e), "erro"); }

// modal genérico: retorna { el, fechar }
function modal(titulo, corpoHTML, botoes = [], largo = false) {
  const f = document.createElement("div");
  f.className = "fundo-modal";
  f.innerHTML = `<div class="modal ${largo ? "largo" : ""}"><div class="cab"><span>${esc(titulo)}</span><button type="button" data-x>✕</button></div>
    <div class="corpo">${corpoHTML}</div><div class="pe"></div></div>`;
  const fechar = () => f.remove();
  f.querySelector("[data-x]").onclick = fechar;
  const pe = f.querySelector(".pe");
  botoes.forEach((b) => {
    const bt = document.createElement("button");
    bt.className = "btn " + (b.classe || ""); bt.textContent = b.texto;
    bt.onclick = async () => { bt.disabled = true; try { const r = await b.acao(f); if (r !== false) fechar(); } catch (e) { erro(e); } finally { bt.disabled = false; } };
    pe.appendChild(bt);
  });
  if (!botoes.length) pe.remove();
  document.body.appendChild(f);
  return { el: f, fechar };
}
function confirmar(msg) {
  return new Promise((res) => {
    modal("Confirmar", `<p>${esc(msg)}</p>`, [
      { texto: "Cancelar", classe: "claro", acao: () => res(false) },
      { texto: "Confirmar", classe: "mostarda", acao: () => res(true) },
    ]);
  });
}
async function q(promessa) { const { data, error, count } = await promessa; if (error) throw error; return count !== undefined && count !== null && data === null ? count : data; }
function opcoes(lista, sel, vazio = "Selecione…", campoNome = "nome") {
  return (vazio !== null ? `<option value="">${esc(vazio)}</option>` : "") +
    lista.map((i) => `<option value="${esc(i.id)}" ${String(i.id) === String(sel ?? "") ? "selected" : ""}>${esc(i[campoNome])}</option>`).join("");
}
function opcoesObj(obj, sel, vazio = "Selecione…") {
  return (vazio !== null ? `<option value="">${esc(vazio)}</option>` : "") +
    Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}" ${k === sel ? "selected" : ""}>${esc(v)}</option>`).join("");
}
function baixarCSV(nome, linhas) {
  const csv = linhas.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = nome; a.click();
}
function chipEsteira(e) { return e ? `<span class="chip" style="background:${esc(e.cor)}">${esc(e.nome)}</span>` : "-"; }

// ---------- cadastros em cache ----------
async function carregarCache(forcar = false) {
  if (S.cache.ok && !forcar) return;
  const [bancos, convenios, esteiras, tabulacoes, tipos, motivos, usuarios, tabelas, prazos] = await Promise.all([
    q(sb.from("sis_bancos").select("*").order("nome")),
    q(sb.from("sis_convenios").select("*").order("nome")),
    q(sb.from("sis_esteiras").select("*").order("ordem")),
    q(sb.from("sis_tabulacoes").select("*").order("ordem")),
    q(sb.from("sis_tipos_contrato").select("*").order("nome")),
    q(sb.from("sis_motivos_cancelamento").select("*").order("nome")),
    q(sb.from("sis_usuarios").select("*").order("nome")),
    q(sb.from("sis_tabelas").select("*").order("nome")),
    q(sb.from("sis_tabela_prazos").select("*").order("prazo")),
  ]);
  Object.assign(S.cache, { bancos, convenios, esteiras, tabulacoes, tipos, motivos, usuarios, tabelas, prazos, ok: true });
}
const achar = (lista, id) => (S.cache[lista] || []).find((x) => String(x.id) === String(id));
const nomeDe = (lista, id) => achar(lista, id)?.nome || "-";

// ---------- menu ----------
const MENU = [
  { id: "inicio", ic: "🏠", nome: "Início", rota: "inicio" },
  { id: "camp", ic: "🎯", nome: "Campanhas / Funil de Vendas", grupos: [
    { nome: "Operação", itens: [["meus-clientes", "Meus Clientes / Sorteio"], ["campanhas", "Campanhas / Funil de Venda", "campanha_gerenciar"]] },
    { nome: "Relatórios", itens: [["rel-campanhas", "Campanhas por Situação", "campanha_gerenciar"], ["agenda", "Agendamentos"]] },
  ] },
  { id: "consig", ic: "💲", nome: "Crédito Consignado", grupos: [
    { nome: "BackOffice", itens: [["esteiras", "Esteiras"], ["contratos", "Contratos"], ["operacoes", "Operações"], ["digitacao", "Digitação de Propostas"]] },
    { nome: "Produção", itens: [["contratos?meus=1", "Meus Contratos"], ["operacoes?minhas=1", "Minhas Operações"], ["pendencias", "Pendências"]] },
    { nome: "Relatórios", itens: [["rel-producao", "Produção (gráficos)", "relatorios"], ["rel-cruzado", "Esteiras x Bancos / Convênios / Vendedores", "relatorios"], ["rel-premios", "Prêmios por Operador", "relatorios"]] },
  ] },
  { id: "crm", ic: "👥", nome: "CRM", grupos: [
    { nome: "Atendimento e Contatos", itens: [["atendimento", "Iniciar / Registrar Atendimento"], ["agenda", "Agenda"], ["busca-telefone", "Busca de Telefone (InfoQualy)"]] },
    { nome: "Relatórios", itens: [["contatos", "Contatos Realizados", "relatorios"]] },
  ] },
  { id: "cfg", ic: "⚙️", nome: "Configurações", grupos: [
    { nome: "Pessoas e Acesso", itens: [["cfg-usuarios", "Usuários", "usuarios"], ["cfg-permissoes", "Permissões por Perfil", "master"]] },
    { nome: "Crédito", itens: [["cfg-bancos", "Bancos", "config"], ["cfg-convenios", "Convênios", "config"], ["cfg-tabelas", "Tabelas, Prazos e Fatores", "config"], ["cfg-tipos", "Tipos de Contrato", "config"], ["cfg-rotinas", "Rotinas de Crédito", "rotinas_editar"]] },
    { nome: "Esteiras e Funil", itens: [["cfg-esteiras", "Esteiras", "config"], ["cfg-tabulacoes", "Tabulações", "config"], ["cfg-motivos", "Motivos de Cancelamento", "config"], ["cfg-checklist", "Checklist de Documentos", "config"]] },
    { nome: "Equipe", itens: [["cfg-premios", "Regras de Prêmio", "config"]] },
  ] },
];

function podeItem(perm) { return !perm || (perm === "master" ? S.eu.perfil === "master" : pode(perm)); }

function montarLayout() {
  $("#raiz").innerHTML = `
  <div class="topo">
    <div class="marca" onclick="ir('inicio')"><img src="../logo.png" alt=""> MM CRÉDITO</div>
    <div class="acoes-topo"><button type="button" onclick="abrirRotinas()">📘 Rotinas de Crédito</button> <button type="button" id="btBuscaTel" onclick="alternarBuscaTel()">🔎 Busca de Telefone</button></div>
    <div class="busca"><input id="buscaCpf" placeholder="Buscar CPF ou nº contrato" onkeydown="if(event.key==='Enter')buscaGlobal(this.value)"></div>
    <div class="sino" id="sino" onclick="abrirAvisos()" title="Avisos dos seus contratos">🔔<span id="sinoN"></span></div>
    <div class="usuario" onclick="editarMeuPerfil()" style="cursor:pointer" title="Minha foto e frase do ranking"><span id="avatarTopo">${fotoHTML(S.eu, "rk-foto topo-img")}</span> Usuário: <b>${esc(S.eu.nome)}</b> · ${esc(PERFIS[S.eu.perfil])}</div>
    <div class="acoes-topo"><button type="button" onclick="sair()">Sair</button></div>
  </div>
  <div class="lateral" id="lateral">
    <div class="modulo" onclick="alternarLateral()"><span class="ic">☰</span><span>Menu principal</span></div>
    ${MENU.map((m) => `<div class="modulo" data-mod="${m.id}" onclick="abrirModulo('${m.id}')" title="${esc(m.nome)}"><span class="ic">${m.ic}</span><span>${esc(m.nome)}</span></div>`).join("")}
  </div>
  <div class="submenu" id="submenu"></div>
  <div class="conteudo" id="conteudo"></div>
  <div class="rodape">MM Crédito Consignado · Sistema de Gestão</div>
  <div class="painel-busca" id="painelBusca">
    <div class="pb-cab"><b>🔎 Busca de Telefone · InfoQualy</b>
      <span><button type="button" onclick="larguraBuscaTel()" title="Aumentar / diminuir">↔</button>
      <button type="button" onclick="abrirJanelaBusca()" title="Abrir numa janela separada">↗ Janela</button>
      <button type="button" onclick="alternarBuscaTel(false)" title="Fechar (a sessão continua aberta)">✕</button></span></div>
    <div class="pb-corpo" id="pbCorpo"></div>
  </div>`;
  document.addEventListener("click", (e) => {
    const sm = $("#submenu");
    if (sm.classList.contains("visivel") && !sm.contains(e.target) && !$("#lateral").contains(e.target)) sm.classList.remove("visivel");
  });
}
function alternarLateral() { $("#lateral").classList.toggle("aberta"); }
function abrirModulo(id) {
  const m = MENU.find((x) => x.id === id);
  const sm = $("#submenu");
  if (m.rota) { sm.classList.remove("visivel"); ir(m.rota); return; }
  if (sm.classList.contains("visivel") && sm.dataset.mod === id) { sm.classList.remove("visivel"); return; }
  sm.dataset.mod = id;
  sm.innerHTML = `<h2>${m.ic} ${esc(m.nome)}</h2>` + m.grupos.map((g) => {
    const itens = g.itens.filter((i) => podeItem(i[2]));
    if (!itens.length) return "";
    return `<h4>${esc(g.nome)}</h4>` + itens.map((i) => `<a href="#/${i[0]}" onclick="document.getElementById('submenu').classList.remove('visivel')">${esc(i[1])}</a>`).join("");
  }).join("");
  sm.classList.add("visivel");
}

// ---------- campos de data no padrão CredBase: [📅] dd/mm/aaaa ----------
// Troca todo <input type="date"> por um campo texto com máscara dd/mm/aaaa + botão de calendário.
// O input original continua na página (escondido, mesmo id), então o resto do código segue lendo .value em AAAA-MM-DD.
const ICONE_CAL = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" fill="#fff" stroke="currentColor" stroke-width="2"/><path d="M3 10h18" stroke="currentColor" stroke-width="2"/><path d="M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="7" y="13" width="3" height="3" fill="currentColor"/><rect x="14" y="13" width="3" height="3" fill="currentColor"/></svg>';
const _valorInput = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
function isoParaBr(v) { return v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10).split("-").reverse().join("/") : ""; }
function dataValida(iso) { const d = new Date(iso + "T12:00:00"); return !isNaN(d) && d.toISOString().slice(0, 10) === iso; }
function mascaraData(dig) { return dig.length > 4 ? `${dig.slice(0, 2)}/${dig.slice(2, 4)}/${dig.slice(4)}` : dig.length > 2 ? `${dig.slice(0, 2)}/${dig.slice(2)}` : dig; }
function datasCB(raiz = document) {
  raiz.querySelectorAll('input[type="date"]:not([data-cb])').forEach((nat) => {
    nat.dataset.cb = "1";
    const caixa = document.createElement("span"); caixa.className = "data-cb";
    const bt = document.createElement("button"); bt.type = "button"; bt.className = "data-cb-btn"; bt.title = "Abrir calendário"; bt.innerHTML = ICONE_CAL; bt.tabIndex = -1;
    const tx = document.createElement("input"); tx.type = "text"; tx.className = (nat.className || "") + " data-cb-txt"; tx.placeholder = "dd/mm/aaaa"; tx.maxLength = 10; tx.inputMode = "numeric"; tx.autocomplete = "off";
    if (nat.disabled) tx.disabled = bt.disabled = true;
    if (nat.readOnly) tx.readOnly = true;
    nat.parentNode.insertBefore(caixa, nat); caixa.append(bt, tx, nat);
    nat.classList.add("data-cb-nativo"); nat.tabIndex = -1;
    tx.value = isoParaBr(_valorInput.get.call(nat));
    // se algum código trocar o valor do campo original, o texto acompanha
    Object.defineProperty(nat, "value", { configurable: true, get() { return _valorInput.get.call(this); }, set(v) { _valorInput.set.call(this, v); tx.value = isoParaBr(_valorInput.get.call(this)); tx.classList.remove("erro"); } });
    const avisar = () => { nat.dispatchEvent(new Event("input", { bubbles: true })); nat.dispatchEvent(new Event("change", { bubbles: true })); };
    const gravar = (iso) => { _valorInput.set.call(nat, iso); avisar(); };
    tx.addEventListener("input", () => {
      const dig = tx.value.replace(/\D/g, "").slice(0, 8);
      tx.value = mascaraData(dig);
      if (dig.length === 8) {
        const iso = `${dig.slice(4)}-${dig.slice(2, 4)}-${dig.slice(0, 2)}`;
        if (dataValida(iso)) { tx.classList.remove("erro"); if (nat.value !== iso) gravar(iso); } else tx.classList.add("erro");
      } else { tx.classList.remove("erro"); if (!dig.length && nat.value) gravar(""); }
    });
    tx.addEventListener("blur", () => {
      let dig = tx.value.replace(/\D/g, "");
      if (dig.length === 4) dig += new Date().getFullYear();          // 10/12 -> 10/12/ano atual
      else if (dig.length === 6) dig = dig.slice(0, 4) + "20" + dig.slice(4); // 10/12/26 -> 10/12/2026
      if (dig.length === 8) { tx.value = mascaraData(dig); tx.dispatchEvent(new Event("input")); }
      else if (dig.length) tx.classList.add("erro");
    });
    tx.addEventListener("keydown", (e) => { if (e.key === "Enter") tx.blur(); if (e.key.toLowerCase() === "h" && !tx.value) { e.preventDefault(); const h = new Date(); tx.value = mascaraData(String(h.getDate()).padStart(2, "0") + String(h.getMonth() + 1).padStart(2, "0") + h.getFullYear()); tx.dispatchEvent(new Event("input")); } });
    nat.addEventListener("change", () => { const br = isoParaBr(_valorInput.get.call(nat)); if (tx.value !== br && (br || tx.value.length === 10)) tx.value = br; });
    bt.onclick = () => { if (bt.disabled) return; try { nat.showPicker(); } catch { nat.focus(); } };
  });
}
new MutationObserver(() => datasCB()).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener("DOMContentLoaded", () => datasCB());

// ---------- Busca de Telefone (InfoQualy) em painel lateral ----------
// O painel fica fora da área de conteúdo, então continua logado enquanto o operador navega pelo sistema.
const INFOQUALY_URL = "https://paineljob.com.br/client/login.php";
// O Chrome bloqueia o login do InfoQualy quando ele está dentro de outro site (cookie de terceiros),
// então o padrão é abrir numa janela própria encaixada no lado direito da tela.
// Se o Chrome do operador liberar cookies para paineljob.com.br, dá para usar o painel embutido (localStorage "buscaTelModo" = "painel").
let _janelaBusca = null;
function abrirJanelaBusca() {
  const w = Math.min(760, Math.round(screen.availWidth * 0.42)), h = screen.availHeight;
  const l = (screen.availLeft || 0) + screen.availWidth - w, t = screen.availTop || 0;
  if (_janelaBusca && !_janelaBusca.closed) { _janelaBusca.focus(); return; }
  _janelaBusca = window.open(INFOQUALY_URL, "infoqualy", `popup=yes,width=${w},height=${h},left=${l},top=${t}`);
  if (!_janelaBusca) toast("O Chrome bloqueou a janela. Libere pop-ups para o sistema da MM (ícone na barra de endereço).", "erro");
}
function alternarBuscaTel(abrir) {
  let modo = "janela"; try { modo = localStorage.getItem("buscaTelModo") || "janela"; } catch {}
  if (modo !== "painel") { if (abrir !== false) abrirJanelaBusca(); return; }
  const pn = $("#painelBusca"); if (!pn) return;
  const vai = abrir === undefined ? !pn.classList.contains("aberto") : abrir;
  if (vai && !$("#pbCorpo").firstChild) $("#pbCorpo").innerHTML = `<iframe src="${INFOQUALY_URL}" title="InfoQualy"></iframe>
    <div class="pb-dica">Não conseguiu entrar aqui? Use <a href="javascript:void 0" onclick="abrirJanelaBusca()">↗ abrir em janela</a>.</div>`;
  pn.classList.toggle("aberto", vai);
  document.body.classList.toggle("com-busca", vai);
  $("#btBuscaTel")?.classList.toggle("ativo", vai);
}
function larguraBuscaTel() { $("#painelBusca").classList.toggle("largo"); document.body.classList.toggle("busca-larga"); }
async function copiarTexto(t, rotulo = "Copiado") {
  try { await navigator.clipboard.writeText(t); toast(`${rotulo}: ${t}`); }
  catch { const a = document.createElement("textarea"); a.value = t; document.body.append(a); a.select(); document.execCommand("copy"); a.remove(); toast(`${rotulo}: ${t}`); }
}

// ---------- Busca de telefone: recebe os números enviados pela extensão "MM Crédito – Busca de Telefone" ----------
// Fluxo: ficha do cliente > 🔎 Buscar telefone > InfoQualy abre (CPF copiado/preenchido) > "Enviar para MM" > telefones caem aqui.
function buscarTelefones(id, cpf, nome) {
  const pend = { id, cpf: soDig(cpf).padStart(11, "0"), nome, ts: Date.now() };
  S.buscaTel = pend;
  try { localStorage.setItem("mmBuscaTel", JSON.stringify(pend)); } catch {}
  document.dispatchEvent(new CustomEvent("mm-busca-tel", { detail: JSON.stringify(pend) })); // a extensão guarda o CPF para preencher no InfoQualy
  copiarTexto(pend.cpf, "CPF copiado");
  abrirJanelaBusca();
  if (!document.documentElement.dataset.mmExt) toast("Dica: instale a extensão MM no Chrome para os telefones voltarem sozinhos para cá.");
}
function normTelefone(t) {
  let d = soDig(t);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2)); if (ddd < 11 || ddd > 99 || d[1] === "0") return null;
  if (d.length === 11 && d[2] !== "9") return null; // celular tem 9 na frente
  if (d.length === 10 && !/[2-5]/.test(d[2])) return null; // fixo começa com 2 a 5
  return d;
}
let _recebendoTel = false;
async function receberTelefones(dados) {
  if (_recebendoTel) return; _recebendoTel = true;
  try {
    const pend = S.buscaTel || (() => { try { return JSON.parse(localStorage.getItem("mmBuscaTel") || "null"); } catch { return null; } })();
    const cpfMsg = dados.cpf ? soDig(dados.cpf).padStart(11, "0") : "";
    const cpf = cpfMsg || pend?.cpf;
    if (!cpf) return toast("Recebi telefones do InfoQualy, mas não sei de qual cliente. Clique em 🔎 Buscar telefone na ficha do cliente primeiro.", "erro");
    const [cli] = await q(sb.from("sis_clientes").select("id, cpf, nome, telefones").eq("cpf", cpf).limit(1));
    if (!cli) return toast(`CPF ${cpfFmt(cpf)} não está cadastrado no sistema da MM.`, "erro");
    const atuais = cli.telefones || [];
    const achados = [...new Set((dados.telefones || []).map(normTelefone).filter((t) => t && t !== cli.cpf))];
    if (!achados.length) return toast("Não achei telefones nessa tela do InfoQualy. Abra o resultado da busca e clique em Enviar para MM de novo.", "erro");
    const aviso = cpfMsg && pend?.cpf && cpfMsg !== pend.cpf ? `<p style="color:#c62828"><b>Atenção:</b> o CPF da tela do InfoQualy (${cpfFmt(cpfMsg)}) é diferente do cliente que você estava buscando. Os telefones vão para o CPF do InfoQualy.</p>` : "";
    const lin = achados.map((t) => { const ja = atuais.includes(t); return `<label style="display:block;padding:4px 0;border-bottom:1px dotted var(--linha)"><input type="checkbox" class="telNovo" value="${t}" ${ja ? "disabled" : "checked"}> <b>${t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`}</b> ${t.length === 11 ? "📱 celular" : "☎️ fixo"} ${ja ? '<span class="muted">· já cadastrado</span>' : ""}</label>`; }).join("");
    const novos = achados.filter((t) => !atuais.includes(t)).length;
    const m = modal("📲 Telefones do InfoQualy", `<p><b>${esc(cli.nome || "")}</b> · CPF ${cpfFmt(cli.cpf)}</p>${aviso}<p class="muted">${achados.length} telefone(s) encontrado(s), ${novos} novo(s). Marque os que vão para o cadastro:</p>${lin}`, [
      { texto: "Cancelar", classe: "claro", acao: () => true },
      { texto: "Salvar no cadastro", classe: "mostarda", acao: async (f) => {
        const sel = $$(".telNovo:checked", f).map((c) => c.value);
        if (!sel.length) return true;
        const [atual] = await q(sb.from("sis_clientes").select("telefones").eq("id", cli.id));
        const lista = [...(atual?.telefones || [])]; sel.forEach((t) => { if (!lista.includes(t)) lista.push(t); });
        await q(sb.from("sis_clientes").update({ telefones: lista }).eq("id", cli.id));
        toast(`${sel.length} telefone(s) salvo(s) no cadastro de ${cli.nome || "cliente"}.`);
        if (lerRota().nome === "cliente") renderRota();
      } },
    ]);
    window.focus();
  } finally { _recebendoTel = false; }
}
window.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.tipo !== "mm-infoqualy-telefones") return;
  const daJanela = e.origin === "https://paineljob.com.br" || e.origin === "https://www.paineljob.com.br";
  const daExtensao = e.source === window && d.__mmExt === true;
  if (!daJanela && !daExtensao) return;
  if (d.id && d.id === window.__ultimoEnvioTel) return; // mesmo envio chegando pelos dois caminhos
  window.__ultimoEnvioTel = d.id;
  receberTelefones(d);
});

// ---------- Sincronização CredBase pela extensão ----------
// A extensão lê a listagem do CredBase (sessão aberta no Chrome) e entrega as linhas aqui; este sistema, logado,
// manda para a função sync-credbase, que atualiza as esteiras. Sem login novo no CredBase.
let _syncCB = false;
async function sincronizarCredBase(d) {
  if (_syncCB || !S.eu || !pode("esteira_mover")) return { erro: "sem permissão ou sem login no sistema MM" };
  _syncCB = true;
  try {
    const { data, error } = await sb.functions.invoke("sync-credbase", { body: { linhas: d.linhas, completo: d.completo === true } });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    if (data?.esteiras_atualizadas) {
      toast(`🔄 CredBase: ${data.esteiras_atualizadas} esteira(s) atualizada(s).`);
      if (["inicio", "esteiras", "contratos"].includes(lerRota().nome)) renderRota();
    }
    return data;
  } catch (e) { console.warn("sync CredBase", e); return { erro: String(e?.message || e) }; }
  finally { _syncCB = false; }
}
window.addEventListener("message", async (e) => {
  const d = e.data;
  if (!d || d.tipo !== "mm-credbase-linhas" || e.source !== window || d.__mmExt !== true || !Array.isArray(d.linhas)) return;
  const r = await sincronizarCredBase(d);
  window.postMessage({ tipo: "mm-credbase-resultado", id: d.id, resultado: r }, location.origin);
});

// ---------- rotas ----------
function ir(rota) { location.hash = "#/" + rota; }
function lerRota() {
  const h = location.hash.replace(/^#\/?/, "") || "inicio";
  const [nome, qs] = h.split("?");
  return { nome, params: Object.fromEntries(new URLSearchParams(qs || "")) };
}
async function renderRota() {
  const { nome, params } = lerRota();
  const r = Rotas[nome] || Rotas.inicio;
  const c = $("#conteudo");
  $$(".lateral .modulo").forEach((m) => m.classList.toggle("ativo", m.dataset.mod === r.modulo));
  if (r.perm && !podeItem(r.perm)) {
    c.innerHTML = `<div class="acesso-negado"><h2>⛔ Acesso negado</h2><p>${esc(S.eu.nome)}, seu perfil não tem permissão para esta tela.<br>Fale com o administrador (perfil Master) para liberar.</p></div>`;
    return;
  }
  c.innerHTML = `<div class="trilha"><span>${esc(r.trilha || r.titulo)}</span><span>${esc(r.titulo)}</span></div><div id="tela"><div class="carregando">Carregando…</div></div>`;
  try { await r.render($("#tela"), params); } catch (e) { erro(e); $("#tela").innerHTML = `<div class="vazio">Não foi possível carregar: ${esc(e.message)}</div>`; }
}
window.addEventListener("hashchange", () => S.eu && renderRota());

// ---------- login ----------
function telaLogin(msg = "") {
  $("#raiz").innerHTML = `
  <div class="login"><form class="login-box" id="fLogin">
    <img src="../logo.png" alt="MM Crédito">
    <h1>MM CRÉDITO</h1><p class="sub">SISTEMA DE GESTÃO DE CONSIGNADO</p>
    <label>E-mail</label><input type="email" id="lEmail" required autocomplete="username">
    <label>Senha</label><input type="password" id="lSenha" required autocomplete="current-password">
    <button class="btn mostarda" type="submit">Entrar →</button>
    <div class="login-erro" id="lErro">${esc(msg)}</div>
  </form></div>`;
  $("#fLogin").onsubmit = async (e) => {
    e.preventDefault();
    $("#lErro").textContent = "Entrando…";
    const { error } = await sb.auth.signInWithPassword({ email: $("#lEmail").value.trim(), password: $("#lSenha").value });
    if (error) { $("#lErro").textContent = "E-mail ou senha inválidos."; return; }
    iniciar();
  };
}
async function sair() { await sb.auth.signOut(); S.eu = null; location.hash = ""; telaLogin(); }

async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return telaLogin();
  const { data: eu } = await sb.from("sis_usuarios").select("*").eq("id", session.user.id).maybeSingle();
  if (!eu || !eu.ativo) { await sb.auth.signOut(); return telaLogin("Seu usuário não está liberado no sistema. Fale com o administrador."); }
  S.eu = eu;
  const perms = await q(sb.from("sis_permissoes").select("chave, permitido").eq("perfil", eu.perfil));
  S.perms = Object.fromEntries(perms.map((p) => [p.chave, p.permitido]));
  await carregarCache();
  montarLayout();
  renderRota();
  iniciarAvisos();
}

// ---------- busca global e rotinas ----------
async function buscaGlobal(v) {
  const d = soDig(v);
  if (!d) return;
  if (d.length < 11) { ir("contrato?id=" + d); return; }
  ir("cliente?cpf=" + d);
}
async function abrirRotinas() {
  const rot = await q(sb.from("sis_rotinas").select("*"));
  const html = S.cache.convenios.filter((c) => c.ativo).map((c) => {
    const bancos = S.cache.bancos.filter((b) => b.opera && b.ativo);
    return `<div class="painel"><div class="cab">${esc(c.nome)}</div><div class="corpo">` + bancos.map((b) => {
      const r = rot.find((x) => x.convenio_id === c.id && x.banco_id === b.id);
      return `<details style="margin:4px 0"><summary><b>${esc(b.nome)}</b> ${r?.texto ? "" : '<span class="muted">(sem rotina cadastrada)</span>'}</summary>
        <div style="white-space:pre-wrap;padding:8px;background:var(--creme);border-radius:6px;margin-top:4px">${esc(r?.texto || "Rotina/norma de crédito ainda não cadastrada.")}</div></details>`;
    }).join("") + `</div></div>`;
  }).join("");
  modal("Rotinas de Crédito", html || '<div class="vazio">Nenhum convênio cadastrado.</div>', [], true);
}

Rotas["busca-telefone"] = { modulo: "crm", titulo: "Busca de Telefone", trilha: "CRM >> Busca de Telefone", render(el) {
  el.innerHTML = '<div class="vazio">A busca do InfoQualy abre numa janela do lado direito da tela. Entre com seu login uma vez e deixe a janela aberta enquanto trabalha. Para voltar a ela, use o botão 🔎 Busca de Telefone no topo.<br><br><button class="btn mostarda" onclick="abrirJanelaBusca()">🔎 Abrir Busca de Telefone</button></div>';
  alternarBuscaTel(true);
} };

// ---------- tela inicial ----------
Rotas.inicio = {
  titulo: "Início", trilha: "Início",
  async render(el) {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const mesIni = new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString();
    let qc = sb.from("sis_contratos").select("id, total, situacao, esteira_id, criado_em, devolvido, pendencias, vendedor_id").gte("criado_em", mesIni);
    const contratos = await q(qc);
    const ativos = contratos.filter((c) => c.situacao !== "cancelado");
    const prodMes = ativos.reduce((s, c) => s + Number(c.total), 0);
    const hojeC = ativos.filter((c) => new Date(c.criado_em) >= hoje);
    // averbados do mês = averbados com data de averbação neste mês (mesmo que o contrato tenha começado antes)
    const iniMesLocal = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-01`;
    let qa = sb.from("sis_contratos").select("id, total").eq("situacao", "averbado").gte("averbacao_data", iniMesLocal);
    const averb = await q(qa);
    // em averbação = carteira aberta na 11.AGUARDANDO AVERBAÇÃO (ou situação "em averbação"), de qualquer mês
    const emAverb = await q(sb.from("sis_contratos").select("id, total").neq("situacao", "cancelado").or("esteira_id.eq.11,situacao.eq.em_averbacao"));
    // liberação de troco = contratos na 13.LIBERAÇÃO TROCO (valor = liberação, o troco do cliente)
    const libTroco = await q(sb.from("sis_contratos").select("id, liberacao").neq("situacao", "cancelado").eq("esteira_id", 13));
    const devolvidos = await q(sb.from("sis_contratos").select("id", { count: "exact", head: true }).eq("devolvido", true));
    const agenda = await q(sb.from("sis_campanha_clientes").select("id", { count: "exact", head: true }).eq("operador_id", S.eu.id).eq("encerrado", false).not("proxima_tentativa", "is", null).lte("proxima_tentativa", new Date().toISOString()));
    const minhasOps = await q(sb.from("sis_operacoes").select("*, sis_clientes(nome, cpf)").or(`operador_id.eq.${S.eu.id},vendedor_id.eq.${S.eu.id}`).order("id", { ascending: false }).limit(8));
    const porEsteira = {};
    ativos.forEach((c) => { porEsteira[c.esteira_id] = (porEsteira[c.esteira_id] || 0) + 1; });
    el.innerHTML = `
      <div class="ola">
        <div class="ola-foto" onclick="editarMeuPerfil()" title="Trocar minha foto e frase">${fotoHTML(S.eu, "rk-foto ola-img")}<span>✏️</span></div>
        <div><h1 style="font-size:34px;color:var(--marinho);margin:0">Olá, ${esc(S.eu.nome.split(" ")[0])} 👋</h1>
        <p class="muted" style="margin:2px 0 0">${hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} · ${pode("contratos_ver_todos") ? "Visão da operação" : "Sua produção"}</p>
        ${S.eu.frase_ranking ? `<div class="rk-frase">“${esc(S.eu.frase_ranking)}”</div>` : (S.eu.foto_url ? "" : '<a href="javascript:void 0" onclick="editarMeuPerfil()" style="font-size:12px">📷 Coloque sua foto e sua frase do ranking</a>')}</div>
      </div>
      <div class="grid4 grid6" style="margin-bottom:16px">
        <div class="kpi"><div class="rot">Produção do mês</div><div class="val">${rs(prodMes)}</div></div>
        <div class="kpi mostarda"><div class="rot">Contratos hoje</div><div class="val">${hojeC.length} · ${rs(hojeC.reduce((s, c) => s + Number(c.total), 0))}</div></div>
        <div class="kpi verde" style="cursor:pointer" onclick="ir('contratos?sit=averbado&avde=${iniMesLocal}')" title="Ver os averbados do mês"><div class="rot">Averbados no mês</div><div class="val">${averb.length} · ${rs(averb.reduce((s, c) => s + Number(c.total), 0))}</div></div>
        <div class="kpi averb" style="cursor:pointer" onclick="ir('contratos?est=11')" title="Ver os contratos aguardando averbação"><div class="rot">Em averbação</div><div class="val">${emAverb.length} · ${rs(emAverb.reduce((s, c) => s + Number(c.total), 0))}</div></div>
        <div class="kpi troco" style="cursor:pointer" onclick="ir('contratos?est=13')" title="Ver os contratos em liberação de troco"><div class="rot">Liberação troco</div><div class="val">${libTroco.length} · ${rs(libTroco.reduce((s, c) => s + Number(c.liberacao), 0))}</div></div>
        <div class="kpi vermelho"><div class="rot">Devolvidos p/ ajuste</div><div class="val">${devolvidos}</div></div>
      </div>
      <div class="grid2">
        <div>
          <div class="painel"><div class="cab">Contratos do mês por esteira</div><div class="corpo">
            ${S.cache.esteiras.filter((e) => porEsteira[e.id]).map((e) => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px dotted var(--linha)">${chipEsteira(e)}<b>${porEsteira[e.id]}</b></div>`).join("") || '<div class="vazio">Nenhum contrato neste mês.</div>'}
            <p style="text-align:center"><a href="#/esteiras">Abrir esteiras →</a></p></div></div>
          <div class="painel"><div class="cab mostarda">Atalhos</div><div class="corpo" style="display:flex;flex-direction:column;gap:8px">
            <button class="btn mostarda btn-sorteio" onclick="ir('meus-clientes')">🍀 Sortear cliente</button>
            <button class="btn" onclick="ir('atendimento')">📞 Iniciar atendimento</button>
            <button class="btn marinho" onclick="ir('agenda')">⏰ Retornos agendados para agora: ${agenda}</button>
          </div></div>
        </div>
        <div class="painel ranking"><div class="cab mostarda">🏆 Ranking de vendas do dia</div>
          <div class="corpo"><div id="rankingLista"><div class="carregando">Carregando…</div></div>
          <p class="rk-rodape"><a href="javascript:void 0" onclick="editarMeuPerfil()">✏️ Minha foto e frase do ranking</a> <span class="muted">· atualiza sozinho a cada 30s</span></p></div></div>
      </div>
      <div class="painel"><div class="cab cobalto">Minhas últimas operações</div>${tabelaOperacoes(minhasOps)}<p style="text-align:center"><a href="#/operacoes?minhas=1">Ver todas →</a></p></div>`;
    iniciarRanking();
  },
};

// ---------- ranking de vendas do dia ----------
const RK = { timer: null, posicoes: null };
const iniciais = (n) => String(n || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
function fotoHTML(u, cls = "rk-foto") {
  return u.foto_url ? `<img class="${cls}" src="${esc(u.foto_url)}" alt="">` : `<div class="${cls} rk-sem">${esc(iniciais(u.nome))}</div>`;
}
async function carregarRanking() {
  const box = $("#rankingLista");
  if (!box) { clearInterval(RK.timer); RK.timer = null; return; }
  const lista = await q(sb.rpc("sis_ranking_dia"));
  const medalha = ["🥇", "🥈", "🥉"];
  box.innerHTML = lista.length ? lista.map((u, i) => `
    <div class="rk-linha ${i === 0 ? "lider" : ""} ${u.usuario_id === S.eu.id ? "eu" : ""}">
      <div class="rk-pos">${medalha[i] || (i + 1) + "º"}</div>
      ${fotoHTML(u)}
      <div class="rk-info"><div class="rk-nome">${esc(u.nome)}</div>
        <div class="rk-sub">${u.esteira_nome ? chipEsteira({ nome: u.esteira_nome, cor: u.esteira_cor }) : ""} <span class="muted">${u.qtd} contrato${u.qtd > 1 ? "s" : ""}</span></div>
        ${i === 0 && u.frase ? `<div class="rk-frase">“${esc(u.frase)}”</div>` : ""}</div>
      <div class="rk-valor">${rs(u.producao)}</div>
    </div>`).join("")
    : '<div class="vazio">Ninguém subiu venda hoje ainda.<br>A primeira venda do dia assume a liderança! 🚀</div>';
  // quem subiu de posição desde a última leitura
  const novas = Object.fromEntries(lista.map((u, i) => [u.usuario_id, i]));
  if (RK.posicoes) {
    lista.forEach((u, i) => {
      const antes = RK.posicoes[u.usuario_id];
      if (antes === undefined || i < antes) celebrarSubida(u, i);
    });
  }
  RK.posicoes = novas;
}
function celebrarSubida(u, pos) {
  let box = $("#popAvisos");
  if (!box) { box = document.createElement("div"); box.id = "popAvisos"; document.body.appendChild(box); }
  const card = document.createElement("div");
  card.className = "pop-aviso pop-ranking";
  card.innerHTML = `${fotoHTML(u, "rk-foto grande")}
    <div><div class="pa-t">🏆 ${esc(u.nome.split(" ")[0])} subiu para ${pos + 1}º lugar!</div>
    ${u.frase ? `<div class="rk-frase">“${esc(u.frase)}”</div>` : ""}
    <div class="muted">Produção hoje: <b>${rs(u.producao)}</b></div></div>
    <button class="btn claro peq" data-ok>OK</button>`;
  $("[data-ok]", card).onclick = () => card.remove();
  box.appendChild(card);
  setTimeout(() => card.remove(), 15000);
  bipe();
}
function iniciarRanking() {
  RK.posicoes = null;
  clearInterval(RK.timer);
  carregarRanking().catch(erro);
  RK.timer = setInterval(() => carregarRanking().catch(console.error), 30000);
}

// ---------- meu perfil: foto e frase do ranking ----------
function reduzirFoto(arq, lado = 320) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const m = Math.min(img.width, img.height);
      const c = document.createElement("canvas"); c.width = c.height = lado;
      c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, lado, lado);
      c.toBlob((b) => (b ? res(b) : rej(new Error("Não consegui ler a imagem"))), "image/jpeg", 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => rej(new Error("Arquivo de imagem inválido"));
    img.src = URL.createObjectURL(arq);
  });
}
function editarMeuPerfil() {
  let novaFoto = null;
  const m = modal("Minha foto e frase do ranking", `
    <div style="display:flex;gap:16px;align-items:center">
      <div id="mpPrev">${fotoHTML(S.eu, "rk-foto gigante")}</div>
      <div><label class="btn claro peq" style="cursor:pointer">📷 Escolher foto<input type="file" id="mpFoto" accept="image/*" hidden></label>
      <p class="muted" style="margin:6px 0 0">A foto é cortada em quadrado automaticamente.</p></div>
    </div>
    <label style="display:block;margin-top:14px"><b>Frase quando você subir no ranking</b></label>
    <input class="campo" id="mpFrase" maxlength="140" placeholder="Ex.: Hoje é dia de bater meta! 💰" value="${esc(S.eu.frase_ranking || "")}" style="width:100%">
    <p class="muted" style="margin:4px 0 0">Aparece pra toda a equipe quando você sobe de posição, e embaixo do seu nome quando estiver em 1º.</p>`,
    [{ texto: "Cancelar", classe: "claro", acao: () => {} },
     { texto: "Salvar", classe: "mostarda", acao: async () => {
        let url = S.eu.foto_url || "";
        if (novaFoto) {
          const caminho = `${S.eu.id}/foto-${Date.now()}.jpg`;
          const { error } = await sb.storage.from("sis-fotos").upload(caminho, novaFoto, { contentType: "image/jpeg" });
          if (error) throw error;
          url = sb.storage.from("sis-fotos").getPublicUrl(caminho).data.publicUrl;
        }
        const frase = $("#mpFrase").value.trim();
        await q(sb.rpc("sis_salvar_meu_perfil", { p_foto_url: url, p_frase: frase }));
        S.eu.foto_url = url; S.eu.frase_ranking = frase;
        toast("Foto e frase salvas!", "ok");
        $("#avatarTopo") && ($("#avatarTopo").innerHTML = fotoHTML(S.eu, "rk-foto topo-img"));
        if (lerRota().nome === "inicio" || !lerRota().nome) renderRota();
        if ($("#rankingLista")) carregarRanking().catch(erro);
      } }]);
  $("#mpFoto", m.el).onchange = async (e) => {
    const arq = e.target.files[0]; if (!arq) return;
    try { novaFoto = await reduzirFoto(arq); $("#mpPrev", m.el).innerHTML = `<img class="rk-foto gigante" src="${URL.createObjectURL(novaFoto)}" alt="">`; } catch (er) { erro(er); }
  };
}

// ---------- seleção múltipla com busca ("Selecione ...") ----------
function multiSel(id, lista, selecionados = []) {
  const sel = new Set((selecionados || []).map(String));
  const rot = () => lista.filter((i) => sel.has(String(i.id))).map((i) => i.nome);
  setTimeout(() => {
    const box = document.getElementById(id);
    if (!box) return;
    const mostrar = () => { const r = rot(); $(".ms-val", box).innerHTML = r.length ? r.map((n) => `<span class="ms-chip">${esc(n)}</span>`).join("") : '<span class="muted">Selecione ...</span>'; };
    box.dataset.valor = [...sel].join(",");
    $(".ms-val", box).onclick = () => {
      const dd = $(".ms-dd", box);
      dd.style.display = dd.style.display === "block" ? "none" : "block";
      if (dd.style.display === "block") $("input.ms-busca", dd).focus();
    };
    $("input.ms-busca", box).oninput = (e) => { const t = normalizarCabecalho(e.target.value); $$(".ms-op", box).forEach((o) => (o.style.display = normalizarCabecalho(o.textContent).includes(t) ? "" : "none")); };
    $$(".ms-op input", box).forEach((c) => (c.onchange = () => { c.checked ? sel.add(c.value) : sel.delete(c.value); box.dataset.valor = [...sel].join(","); mostrar(); }));
    document.addEventListener("click", (e) => { if (!box.contains(e.target)) $(".ms-dd", box).style.display = "none"; });
    mostrar();
  });
  return `<div class="ms" id="${id}"><div class="ms-val"></div><div class="ms-dd"><input class="campo ms-busca" placeholder="buscar…">
    ${lista.map((i) => `<label class="ms-op"><input type="checkbox" value="${esc(i.id)}" ${sel.has(String(i.id)) ? "checked" : ""}> ${esc(i.nome)}</label>`).join("")}</div></div>`;
}
const lerMulti = (id) => (document.getElementById(id)?.dataset.valor || "");
const listaParam = (v) => String(v || "").split(",").filter(Boolean);


// ---------- avisos (popup quando alguém mexe no seu contrato) ----------
async function contarAvisos() {
  const n = await q(sb.from("sis_avisos").select("id", { count: "exact", head: true }).eq("usuario_id", S.eu.id).eq("lido", false));
  const el = $("#sinoN"); if (el) { el.textContent = n || ""; el.style.display = n ? "" : "none"; }
}
function bipe() {
  try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain(); o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.value = 0.12; o.start(); setTimeout(() => { o.stop(); ctx.close(); }, 300); } catch (e) {}
}
function popupAviso(a) {
  let box = $("#popAvisos");
  if (!box) { box = document.createElement("div"); box.id = "popAvisos"; document.body.appendChild(box); }
  const card = document.createElement("div");
  card.className = "pop-aviso";
  const [titulo, ...resto] = a.texto.split("\n");
  card.innerHTML = `<div class="pa-t">🔔 ${esc(titulo)}</div><div class="pa-c">${esc(resto.join("\n"))}</div>
    <div class="pa-r"><span class="muted">${esc(nomeDe("usuarios", a.autor_id))} · ${dtt(a.criado_em)}</span>
    <span><button class="btn peq" data-abrir>Abrir contrato</button> <button class="btn claro peq" data-ok>OK</button></span></div>`;
  const lido = async () => { card.remove(); await sb.from("sis_avisos").update({ lido: true }).eq("id", a.id); contarAvisos(); };
  $("[data-ok]", card).onclick = lido;
  $("[data-abrir]", card).onclick = () => { lido(); ir("contrato?id=" + a.contrato_id); };
  box.appendChild(card);
  bipe();
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification("MM Crédito · " + titulo, { body: resto.join(" ") }); } catch (e) {}
}
function iniciarAvisos() {
  contarAvisos();
  try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {}
  sb.channel("avisos-" + S.eu.id)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "sis_avisos", filter: `usuario_id=eq.${S.eu.id}` }, (m) => { popupAviso(m.new); contarAvisos(); })
    .subscribe();
}
async function abrirAvisos() {
  const l = await q(sb.from("sis_avisos").select("*").eq("usuario_id", S.eu.id).order("criado_em", { ascending: false }).limit(60));
  modal("Avisos dos seus contratos", l.map((a) => `<div class="ocorrencia" style="${a.lido ? "opacity:.6" : "background:#fff6dc"}"><a href="#/contrato?id=${a.contrato_id}" onclick="document.querySelector('.fundo-modal')?.remove()"><b>${esc(a.texto.split("\n")[0])}</b></a><br>${esc(a.texto.split("\n").slice(1).join("\n"))}<small>${esc(nomeDe("usuarios", a.autor_id))} · ${dtt(a.criado_em)}</small></div>`).join("") || '<div class="vazio">Nenhum aviso.</div>',
    [{ texto: "Marcar todos como lidos", classe: "mostarda", acao: async () => { await q(sb.from("sis_avisos").update({ lido: true }).eq("usuario_id", S.eu.id).eq("lido", false)); contarAvisos(); } }], true);
}
