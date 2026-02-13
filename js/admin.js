const API_BASE = "";

const el = (s) => document.querySelector(s);
const rows = el("#rows");
const dash = el("#dash");
const loginCard = el("#loginCard");
const logoutBtn = el("#logoutBtn");

function toast(msg) {
  alert(msg);
}

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(t || `HTTP ${res.status}`);
  }
  return res.json();
}

function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso || "-";
  }
}

function render(list) {
  const q = (el("#search")?.value || "").toLowerCase().trim();
  const filtered = q
    ? list.filter(
        (x) =>
          (x.name || "").toLowerCase().includes(q) ||
          (x.phone || "").toLowerCase().includes(q) ||
          (x.destination || "").toLowerCase().includes(q)
      )
    : list;

  rows.innerHTML = filtered
    .map(
      (x) => `
    <tr class="border-t hover:bg-slate-50">
      <td class="p-3 text-slate-500">${fmtDate(x.created_at)}</td>
      <td class="p-3 font-bold">${x.name || "-"}</td>
      <td class="p-3">${x.phone || "-"}</td>
      <td class="p-3">
        <span class="inline-flex px-2 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold">
          ${x.destination || "-"}
        </span>
      </td>
      <td class="p-3">${x.adults || 0}A / ${x.children || 0}C</td>
      <td class="p-3 max-w-[320px] truncate">${x.comment || "-"}</td>
      <td class="p-3">
        <button class="px-3 py-2 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700"
          data-del="${x.id}">Delete</button>
      </td>
    </tr>
  `
    )
    .join("");

  document.querySelectorAll("[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.del;
      if (!confirm("Delete lead?")) return;
      await api(`/api/admin/leads/${id}`, { method: "DELETE" });
      await load();
    });
  });
}

async function load() {
  const data = await api("/api/admin/leads");
  render(data.items || []);
}

async function check() {
  try {
    await api("/api/admin/me");
    loginCard.classList.add("hidden");
    dash.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
    await load();
  } catch {
    loginCard.classList.remove("hidden");
    dash.classList.add("hidden");
    logoutBtn.classList.add("hidden");
  }
}

el("#loginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = Object.fromEntries(fd.entries());
  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    toast("Logged in!");
    await check();
  } catch (err) {
    console.error(err);
    toast("Login failed");
  }
});

logoutBtn?.addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" });
  await check();
});

el("#refreshBtn")?.addEventListener("click", load);
el("#search")?.addEventListener("input", load);

check();
