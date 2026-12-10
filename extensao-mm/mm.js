// Roda dentro do sistema da MM: avisa que a extensão está instalada,
// guarda o CPF que o operador mandou buscar e entrega os telefones para a página.
document.documentElement.dataset.mmExt = "1";
document.addEventListener("mm-busca-tel", (e) => {
  try { chrome.storage.local.set({ mmBusca: JSON.parse(e.detail) }); } catch (_) {}
});
chrome.runtime.onMessage.addListener((msg, _s, responder) => {
  if (msg && msg.tipo === "mm-infoqualy-telefones") {
    window.postMessage(Object.assign({}, msg, { __mmExt: true }), location.origin);
    responder({ ok: true });
  }
});
