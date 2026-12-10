// Roda dentro do sistema da MM: avisa que a extensão está instalada, guarda o CPF que o operador mandou buscar,
// entrega os telefones do InfoQualy e as linhas do CredBase para a página (que está logada e grava no banco).
document.documentElement.dataset.mmExt = "1";
document.addEventListener("mm-busca-tel", (e) => {
  try { chrome.storage.local.set({ mmBusca: JSON.parse(e.detail) }); } catch (_) {}
});
const esperando = new Map();
window.addEventListener("message", (e) => {
  const d = e.data;
  if (e.source !== window || !d || d.tipo !== "mm-credbase-resultado") return;
  const f = esperando.get(d.id); if (f) { esperando.delete(d.id); f({ resultado: d.resultado }); }
});
chrome.runtime.onMessage.addListener((msg, _s, responder) => {
  if (!msg) return;
  if (msg.tipo === "mm-infoqualy-telefones") {
    window.postMessage(Object.assign({}, msg, { __mmExt: true }), location.origin);
    responder({ ok: true });
  }
  if (msg.tipo === "mm-credbase-linhas") {
    esperando.set(msg.id, responder);
    setTimeout(() => { if (esperando.has(msg.id)) { esperando.delete(msg.id); responder({ resultado: { erro: "o sistema da MM não respondeu" } }); } }, 60000);
    window.postMessage(Object.assign({}, msg, { __mmExt: true }), location.origin);
    return true;
  }
});
try { chrome.runtime.sendMessage({ tipo: "mm-pronto" }); } catch (_) {}
