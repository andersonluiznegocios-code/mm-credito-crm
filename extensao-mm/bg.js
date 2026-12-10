// Central da extensão MM:
// 1) repassa os telefones lidos no InfoQualy para o sistema da MM;
// 2) a cada 15 min (seg–sáb, 8h–20h) pede para a aba do CredBase ler a listagem e entrega no sistema da MM,
//    que atualiza as esteiras. Usa a sessão do CredBase que já está aberta: não faz login, não derruba ninguém.
const MM_URL = "https://andersonluiznegocios-code.github.io/mm-credito-crm/*";
const CB_URL = "https://mkconsig.blueservice.app/*";

const abas = (url) => new Promise((ok) => chrome.tabs.query({ url }, (t) => ok(t || [])));
const enviar = (id, msg) => new Promise((ok) => chrome.tabs.sendMessage(id, msg, (r) => { void chrome.runtime.lastError; ok(r); }));
const guardar = (o) => new Promise((ok) => chrome.storage.local.set(o, ok));
const ler = (k) => new Promise((ok) => chrome.storage.local.get(k, (v) => ok(v[k])));

function agendar() {
  chrome.alarms.get("sync-cb", (a) => { if (!a) chrome.alarms.create("sync-cb", { delayInMinutes: 1, periodInMinutes: 15 }); });
}
chrome.runtime.onInstalled.addListener(agendar);
chrome.runtime.onStartup.addListener(agendar);
agendar();

function horarioComercial() {
  const d = new Date(); const h = d.getHours(), dia = d.getDay();
  return dia >= 1 && dia <= 6 && h >= 8 && h < 20;
}

async function entregarNaMM(pacote) {
  for (const aba of await abas(MM_URL)) {
    const r = await enviar(aba.id, pacote);
    if (r && r.resultado && !r.resultado.erro) { await guardar({ cbPendente: null, cbUltimoResultado: { quando: Date.now(), ...r.resultado } }); return true; }
  }
  await guardar({ cbPendente: pacote }); // entrega quando o sistema da MM for aberto
  return false;
}

async function sincronizar(forcar = false) {
  if (!forcar && !horarioComercial()) return { pulou: "fora do horário" };
  const cb = await abas(CB_URL);
  if (!cb.length) { await guardar({ cbStatus: { quando: Date.now(), msg: "CredBase não está aberto no Chrome" } }); return { erro: "CredBase fechado" }; }
  let lido = null;
  for (const aba of cb) { lido = await enviar(aba.id, { tipo: "cb-ler" }); if (lido && Array.isArray(lido.linhas)) break; }
  if (!lido || !Array.isArray(lido.linhas)) { await guardar({ cbStatus: { quando: Date.now(), msg: (lido && lido.erro) || "não consegui ler o CredBase" } }); return { erro: lido && lido.erro }; }
  const pacote = { tipo: "mm-credbase-linhas", id: String(Date.now()), linhas: lido.linhas, completo: lido.completo === true };
  const ok = await entregarNaMM(pacote);
  await guardar({ cbStatus: { quando: Date.now(), msg: ok ? `${lido.linhas.length} contratos enviados ao sistema da MM` : "lido; aguardando o sistema da MM ser aberto" } });
  return { ok, lidos: lido.linhas.length };
}

chrome.alarms.onAlarm.addListener((a) => { if (a.name === "sync-cb") sincronizar(); });

chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (!msg) return;
  if (msg.tipo === "mm-infoqualy-telefones") {
    abas(MM_URL).then(async (lista) => {
      let entregues = 0;
      for (const aba of lista) { if (await enviar(aba.id, msg)) entregues++; }
      responder({ entregues });
    });
    return true;
  }
  if (msg.tipo === "mm-pronto") { // sistema da MM acabou de abrir: entrega o que ficou pendente
    ler("cbPendente").then((p) => { if (p) setTimeout(() => entregarNaMM(p), 4000); });
    return;
  }
  if (msg.tipo === "cb-sincronizar-agora") { sincronizar(true).then(responder); return true; }
});
