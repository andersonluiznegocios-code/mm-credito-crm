// Roda dentro do InfoQualy (paineljob.com.br): mostra o botão "Enviar para MM",
// lê os telefones da tela que o operador está vendo e manda para o sistema da MM.
(() => {
  if (window.__mmInfoQualy) return; window.__mmInfoQualy = true;
  const soDig = (s) => String(s || "").replace(/\D/g, "");

  // ---- telefones visíveis na página (formatos: (11) 98765-4321, 11 98765 4321, 11987654321, +55...) ----
  function lerTelefones() {
    const texto = document.body ? document.body.innerText : "";
    const cpfsNaTela = new Set((texto.match(/\d{3}\.\d{3}\.\d{3}-\d{2}/g) || []).map(soDig)); // só CPF formatado; CPF cru é filtrado no sistema da MM
    const achados = new Set();
    const re = /(?:\+?55[\s.-]?)?\(?\b(\d{2})\)?[\s.-]*(9\d{4}|[2-5]\d{3})[\s.-]?(\d{4})\b/g;
    let m;
    while ((m = re.exec(texto))) {
      const num = m[1] + m[2] + m[3];
      if (cpfsNaTela.has(num)) continue;            // não confundir CPF com telefone
      const ddd = Number(m[1]); if (ddd < 11 || ddd > 99 || m[1][1] === "0") continue;
      achados.add(num);
    }
    // links tel: e wa.me também contam
    document.querySelectorAll('a[href^="tel:"], a[href*="wa.me/"], a[href*="whatsapp"]').forEach((a) => {
      let d = soDig(a.getAttribute("href")); if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
      if (d.length === 10 || d.length === 11) achados.add(d);
    });
    return [...achados];
  }
  function lerCpf() {
    const t = document.body ? document.body.innerText : "";
    const m = t.match(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/);
    return m ? soDig(m[0]) : "";
  }

  // ---- preenche o CPF pedido pelo sistema da MM no campo de busca (não pesquisa sozinho) ----
  function preencherCpf() {
    chrome.storage.local.get("mmBusca", ({ mmBusca }) => {
      if (!mmBusca || !mmBusca.cpf || Date.now() - (mmBusca.ts || 0) > 15 * 60 * 1000) return;
      const campos = [...document.querySelectorAll("input")].filter((i) => {
        if (i.type && !["text", "search", "tel", "number", ""].includes(i.type)) return false;
        if (i.offsetParent === null || i.value) return false;
        const rot = [i.name, i.id, i.placeholder, i.getAttribute("aria-label"), i.closest("label")?.innerText].join(" ").toLowerCase();
        return /cpf|documento|doc\b|cpf\/cnpj/.test(rot);
      });
      if (campos.length !== 1) return;
      const c = campos[0];
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(c, mmBusca.cpf);
      c.dispatchEvent(new Event("input", { bubbles: true }));
      c.dispatchEvent(new Event("change", { bubbles: true }));
      c.style.outline = "3px solid #e0a800";
      aviso(`CPF ${mmBusca.cpf} preenchido. Clique em pesquisar.`);
    });
  }

  // ---- botão flutuante ----
  if (window.top !== window) { preencherCpf(); return; } // em frames internos só preenche
  const bt = document.createElement("button");
  bt.textContent = "📲 Enviar para MM";
  Object.assign(bt.style, { position: "fixed", right: "18px", bottom: "18px", zIndex: 2147483647, background: "#e0a800", color: "#0b1a3a", border: "2px solid #0b1a3a", borderRadius: "24px", padding: "10px 18px", font: "bold 15px Arial, sans-serif", cursor: "pointer", boxShadow: "0 4px 14px rgba(0,0,0,.35)" });
  const balao = document.createElement("div");
  Object.assign(balao.style, { position: "fixed", right: "18px", bottom: "70px", zIndex: 2147483647, background: "#0b1a3a", color: "#f6f1e3", borderRadius: "8px", padding: "8px 12px", font: "13px Arial, sans-serif", maxWidth: "320px", display: "none", boxShadow: "0 4px 14px rgba(0,0,0,.35)" });
  function aviso(txt, ms = 5000) { balao.textContent = txt; balao.style.display = "block"; clearTimeout(aviso.t); aviso.t = setTimeout(() => (balao.style.display = "none"), ms); }
  document.documentElement.append(bt, balao);

  bt.onclick = () => {
    // inclui telefones de frames internos da mesma página, se houver
    let telefones = lerTelefones();
    document.querySelectorAll("iframe").forEach((f) => { try { const d = f.contentDocument; if (d && d.body) { const r = d.body.innerText.match(/\(?\b\d{2}\)?[\s.-]*(?:9\d{4}|[2-5]\d{3})[\s.-]?\d{4}\b/g) || []; telefones.push(...r.map(soDig)); } } catch (_) {} });
    telefones = [...new Set(telefones)];
    if (!telefones.length) return aviso("Não achei telefones nesta tela. Abra o resultado da busca do cliente e clique de novo.");
    const msg = { tipo: "mm-infoqualy-telefones", id: String(Date.now()) + Math.random().toString(36).slice(2, 6), cpf: lerCpf(), telefones };
    let foi = false;
    try { if (window.opener) { window.opener.postMessage(msg, "https://andersonluiznegocios-code.github.io"); foi = true; } } catch (_) {}
    chrome.runtime.sendMessage(msg, (r) => {
      const ok = foi || (r && r.entregues > 0);
      aviso(ok ? `✓ ${telefones.length} telefone(s) enviado(s). Confira e salve na tela da MM.` : "Abra o sistema da MM no Chrome e clique em 🔎 Buscar telefone na ficha do cliente.");
    });
  };

  preencherCpf();
  new MutationObserver(() => { clearTimeout(preencherCpf.t); preencherCpf.t = setTimeout(preencherCpf, 600); }).observe(document.documentElement, { childList: true, subtree: true });
})();
