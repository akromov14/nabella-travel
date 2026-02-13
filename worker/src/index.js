export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // CORS (agar kerak bo‘lsa)
    if (request.method === "OPTIONS") {
      return new Response("", { headers: corsHeaders() });
    }

    try {
      // PUBLIC: lead create
      if (url.pathname === "/api/lead" && request.method === "POST") {
        const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
        await rateLimit(env, ip);

        const body = await request.json();
        const lead = validateLead(body);

        const id = crypto.randomUUID();
        const created_at = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO leads (id, name, phone, destination, adults, children, comment, lang, page, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            id,
            lead.name,
            lead.phone,
            lead.destination,
            lead.adults,
            lead.children,
            lead.comment,
            lead.lang,
            lead.page,
            created_at
          )
          .run();

        // Telegram
        const msg = formatTelegram(lead, created_at);
        await sendTelegram(env, msg);

        return json({ ok: true, id }, 200);
      }

      // ADMIN: auth + leads
      if (url.pathname === "/api/admin/login" && request.method === "POST") {
        const { email, password } = await request.json();

        // simple admin check
        if (email !== env.ADMIN_EMAIL || password !== env.ADMIN_PASSWORD) {
          return json({ ok: false, error: "invalid" }, 401);
        }

        // session token
        const token = await signToken(
          { email, ts: Date.now() },
          env.SESSION_SECRET
        );
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": `nabella_admin=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=86400`,
            ...corsHeaders(),
          },
        });
      }

      if (url.pathname === "/api/admin/logout" && request.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": `nabella_admin=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
            ...corsHeaders(),
          },
        });
      }

      if (url.pathname === "/api/admin/me" && request.method === "GET") {
        await requireAdmin(request, env);
        return json({ ok: true }, 200);
      }

      if (url.pathname === "/api/admin/leads" && request.method === "GET") {
        await requireAdmin(request, env);
        const { results } = await env.DB.prepare(
          `SELECT id, name, phone, destination, adults, children, comment, created_at
             FROM leads ORDER BY created_at DESC LIMIT 300`
        ).all();
        return json({ ok: true, items: results }, 200);
      }

      // delete lead
      const delMatch = url.pathname.match(/^\/api\/admin\/leads\/([^/]+)$/);
      if (delMatch && request.method === "DELETE") {
        await requireAdmin(request, env);
        const id = delMatch[1];
        await env.DB.prepare(`DELETE FROM leads WHERE id = ?`).bind(id).run();
        return json({ ok: true }, 200);
      }

      return new Response("Not found", { status: 404, headers: corsHeaders() });
    } catch (err) {
      return json({ ok: false, error: String(err?.message || err) }, 500);
    }
  },
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function validateLead(b) {
  const name = String(b.name || "")
    .trim()
    .slice(0, 80);
  const phone = String(b.phone || "")
    .trim()
    .slice(0, 40);
  if (!name || !phone) throw new Error("name/phone required");

  const destination =
    String(b.destination || "")
      .trim()
      .slice(0, 80) || "Custom";
  const adults = Math.max(1, Math.min(20, Number(b.adults || 1)));
  const children = Math.max(0, Math.min(20, Number(b.children || 0)));
  const comment = String(b.comment || "")
    .trim()
    .slice(0, 500);
  const lang = ["uz", "ru", "en"].includes(b.lang) ? b.lang : "uz";
  const page = String(b.page || "").slice(0, 120);

  return { name, phone, destination, adults, children, comment, lang, page };
}

function formatTelegram(lead, created_at) {
  const lines = [
    `✈️ <b>Nabella Travel — New Lead</b>`,
    `🕒 <b>Date:</b> ${created_at}`,
    `👤 <b>Name:</b> ${escapeHtml(lead.name)}`,
    `📞 <b>Phone:</b> ${escapeHtml(lead.phone)}`,
    `🌍 <b>Destination:</b> ${escapeHtml(lead.destination)}`,
    `👥 <b>Pax:</b> ${lead.adults}A / ${lead.children}C`,
    lead.comment ? `📝 <b>Note:</b> ${escapeHtml(lead.comment)}` : ``,
    lead.page ? `🔗 <b>Page:</b> ${escapeHtml(lead.page)}` : ``,
  ].filter(Boolean);
  return lines.join("\n");
}

async function sendTelegram(env, text) {
  if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID) return;
  const url = `https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TG_CHAT_ID,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) throw new Error("telegram failed");
}

// very simple rate-limit: 1 request / 8 seconds per IP
async function rateLimit(env, ip) {
  const key = `rl:${ip}`;
  const now = Date.now();
  const prev = await env.KV.get(key);
  if (prev && now - Number(prev) < 8000) throw new Error("Too many requests");
  await env.KV.put(key, String(now), { expirationTtl: 60 });
}

// ====== Admin auth (HMAC token) ======
async function requireAdmin(request, env) {
  const cookie = request.headers.get("Cookie") || "";
  const token = cookie
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("nabella_admin="))
    ?.split("=")[1];
  if (!token) throw new Error("unauthorized");
  const payload = await verifyToken(token, env.SESSION_SECRET);
  if (!payload?.email || payload.email !== env.ADMIN_EMAIL)
    throw new Error("unauthorized");
}

async function signToken(payload, secret) {
  const enc = new TextEncoder();
  const data = btoa(JSON.stringify(payload));
  const sig = await hmac(data, secret);
  return `${data}.${sig}`;
}
async function verifyToken(token, secret) {
  const [data, sig] = token.split(".");
  if (!data || !sig) throw new Error("bad token");
  const good = await hmac(data, secret);
  if (!timingSafeEqual(sig, good)) throw new Error("bad token");
  return JSON.parse(atob(data));
}
async function hmac(data, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ])
  );
}
