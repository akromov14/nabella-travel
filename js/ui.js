window.$ = (sel, root = document) => root.querySelector(sel);
window.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];

window.ui = {
  toast(msg) {
    const el = document.createElement("div");
    el.className =
      "fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] bg-ink text-white px-4 py-3 rounded-2xl shadow-soft border border-white/10";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  },
  setLoading(btn, loading, text) {
    if (!btn) return;
    btn.disabled = loading;
    btn.dataset.old = btn.dataset.old || btn.innerHTML;
    btn.innerHTML = loading
      ? `${text || "Sending..."} <i class="fa-solid fa-spinner fa-spin"></i>`
      : btn.dataset.old;
  },
};
