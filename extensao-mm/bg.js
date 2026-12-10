// Repassa os telefones lidos no InfoQualy para as abas abertas do sistema da MM.
const MM_URL = "https://andersonluiznegocios-code.github.io/mm-credito-crm/*";
chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (!msg || msg.tipo !== "mm-infoqualy-telefones") return;
  chrome.tabs.query({ url: MM_URL }, async (abas) => {
    let entregues = 0;
    for (const aba of abas || []) {
      try { await chrome.tabs.sendMessage(aba.id, msg); entregues++; } catch (_) {}
    }
    responder({ entregues });
  });
  return true; // resposta assíncrona
});
