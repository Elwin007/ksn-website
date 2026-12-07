// KSN Events — "owner-login" (Supabase Edge Function)
// Owner dashboard login with email approval:
//   1. admin.html sends the owner password            → action "start"
//   2. the password is checked here; if right, an email with ALLOW / DENY buttons goes to OWNER_EMAIL
//   3. the buttons open https://www.ksn.events/owner-approve.html, where one tap sends   → action "decide"
//   4. admin.html asks every few seconds                → action "status"
//      allowed → dashboard opens (once); denied or 10 minutes without an answer → login refused
//
// Set up (once) — see supabase/SETUP.md section 8:
//   • run supabase/owner-login.sql in the SQL Editor (creates the owner_logins table)
//   • Secrets (Project Settings → Edge Functions → Secrets):
//       RESEND_API_KEY = re_xxx                       (never in the website code)
//       OWNER_EMAIL    = the owner's email (where the Allow / Deny email goes; kept only here, never in the website)
//       OWNER_FROM     = KSN Events <security@ksn.events>   (optional; needs ksn.events verified in Resend)
//   • Deploy:  supabase functions deploy owner-login --no-verify-jwt
//   • Put the function address in js/data.js → ownerLoginEndpoint
//
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

import { createClient } from "jsr:@supabase/supabase-js@2";

// Same fingerprint as OWNER in admin.html (salted PBKDF2-SHA256). Can be overridden with secrets.
const PW_SALT = Deno.env.get("OWNER_PW_SALT") ?? "e209456e862ddc1873fb44365a568437";
const PW_HASH = Deno.env.get("OWNER_PW_HASH") ?? "b0da4078f8e74811d3e51f56fd3829a94230921e76022c389fde15b0b1795cb4";
const PW_ROUNDS = 600000;
const OWNER_EMAIL = Deno.env.get("OWNER_EMAIL") ?? "kigalishadesnight@gmail.com";
const FROM = Deno.env.get("OWNER_FROM") ?? "KSN Events <onboarding@resend.dev>";
const SITE = (Deno.env.get("SITE_URL") ?? "https://www.ksn.events").replace(/\/$/, "");
const WAIT_MIN = 10;        // minutes to answer the email
const MAX_TRIES = 5;        // login attempts per 15 minutes (all devices together)

const allowed = ["https://www.ksn.events", "https://ksn.events", "http://localhost:8080"];
const corsFor = (req: Request) => {
  const o = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": allowed.includes(o) ? o : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
    "Vary": "Origin",
  };
};

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));
const randomHex = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function passwordOk(pw: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromHex(PW_SALT), iterations: PW_ROUNDS }, key, 256);
  return same(hex(bits), PW_HASH);
}

/* "Chrome on Windows" from the browser's user-agent text */
function device(ua: string) {
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "a browser";
  const o = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "an unknown device";
  return `${b} on ${o}`;
}
const kigaliTime = (d: Date) =>
  d.toLocaleString("en-GB", { timeZone: "Africa/Kigali", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

Deno.serve(async (req) => {
  const cors = corsFor(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");

    /* ---------- 1. password → send the Allow / Deny email ---------- */
    if (action === "start") {
      const since = new Date(Date.now() - 15 * 60_000).toISOString();
      const { count } = await db.from("owner_logins").select("id", { count: "exact", head: true })
        .gte("created_at", since).in("status", ["wrong", "denied", "pending", "expired"]);
      if ((count ?? 0) >= MAX_TRIES) return json({ error: "too_many" }, 429);

      const ua = req.headers.get("User-Agent") ?? "";
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
      if (!(await passwordOk(String(body?.password ?? "")))) {
        await db.from("owner_logins").insert({ status: "wrong", device: device(ua), ip });
        return json({ error: "wrong_password" }, 401);
      }

      const token = randomHex(), poll = randomHex();
      const expires = new Date(Date.now() + WAIT_MIN * 60_000);
      const { data: row, error } = await db.from("owner_logins").insert({
        status: "pending", token_hash: await sha256(token), poll_hash: await sha256(poll),
        expires_at: expires.toISOString(), device: device(ua), ip,
      }).select("id, created_at").single();
      if (error || !row) return json({ error: "db" }, 500);

      const link = (d: string) => `${SITE}/owner-approve.html?id=${row.id}&t=${token}&d=${d}`;
      const btn = (href: string, bg: string, label: string) =>
        `<a href="${href}" style="display:inline-block;padding:14px 28px;margin:0 8px 8px 0;background:${bg};color:#fff;text-decoration:none;border-radius:8px;font-weight:700;font-size:16px">${label}</a>`;
      const html = `
        <div style="font-family:Arial,sans-serif;max-width:560px;color:#111">
          <h2 style="margin:0 0 12px">Someone is signing in to the KSN Events owner dashboard</h2>
          <p style="margin:0 0 6px">Time: <b>${esc(kigaliTime(new Date(row.created_at)))}</b> (Kigali)</p>
          <p style="margin:0 0 6px">Device: <b>${esc(device(ua))}</b></p>
          ${ip ? `<p style="margin:0 0 6px">IP address: <b>${esc(ip)}</b></p>` : ""}
          <p style="margin:16px 0">Was this you? The login waits for your answer for ${WAIT_MIN} minutes.</p>
          <p>${btn(link("allow"), "#15803D", "Allow")}${btn(link("deny"), "#C60B22", "Deny")}</p>
          <p style="color:#555;font-size:13px">If this was not you, tap <b>Deny</b> and change the owner password. Nobody can open the dashboard without your Allow.</p>
          <p style="color:#777;font-size:12px">KSN Events · Kigali, Rwanda</p>
        </div>`;
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: FROM, to: [OWNER_EMAIL], subject: "Owner login: Allow or Deny?", html }),
      });
      if (!r.ok) {
        await db.from("owner_logins").update({ status: "expired" }).eq("id", row.id);
        return json({ error: "email", detail: (await r.text()).slice(0, 300) }, 502);
      }
      // where it went, partly hidden (the full address stays on the server), e.g. "hb•••••@gmail.com"
      const [user, domain] = OWNER_EMAIL.split("@");
      const sentTo = `${user.slice(0, 2)}•••••@${domain ?? ""}`;
      return json({ id: row.id, poll, expiresAt: expires.toISOString(), sentTo });
    }

    /* the request, checked against its secret (link token or polling secret) */
    const load = async (id: string, secret: string, field: "token_hash" | "poll_hash") => {
      if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{64}$/.test(secret)) return null;
      const { data } = await db.from("owner_logins").select("*").eq("id", id).maybeSingle();
      if (!data || !data[field] || !same(data[field], await sha256(secret))) return null;
      if (data.status === "pending" && new Date(data.expires_at).getTime() < Date.now()) {
        await db.from("owner_logins").update({ status: "expired" }).eq("id", id).eq("status", "pending");
        data.status = "expired";
      }
      return data;
    };

    /* ---------- 2. the owner-approve page: details, then the owner's tap ---------- */
    if (action === "info" || action === "decide") {
      const row = await load(String(body?.id ?? ""), String(body?.t ?? ""), "token_hash");
      if (!row) return json({ error: "not_found" }, 404);
      if (action === "decide" && row.status === "pending") {
        const status = body?.d === "allow" ? "allowed" : "denied";
        const { data } = await db.from("owner_logins").update({ status, decided_at: new Date().toISOString() })
          .eq("id", row.id).eq("status", "pending").select("status").maybeSingle();
        if (data) row.status = data.status;
      }
      return json({ status: row.status, time: kigaliTime(new Date(row.created_at)), device: row.device, ip: row.ip });
    }

    /* ---------- 3. admin.html waiting for the answer ---------- */
    if (action === "status") {
      const row = await load(String(body?.id ?? ""), String(body?.poll ?? ""), "poll_hash");
      if (!row) return json({ error: "not_found" }, 404);
      if (row.status === "allowed") {   // let in once: the same answer can't open a second browser
        await db.from("owner_logins").update({ status: "used" }).eq("id", row.id).eq("status", "allowed");
      }
      return json({ status: row.status });
    }

    return json({ error: "action" }, 400);
  } catch (e) {
    return json({ error: "server", detail: String(e).slice(0, 300) }, 500);
  }
});
