// KSN Events — "send-tickets" (Supabase Edge Function)
// Emails the buyer their tickets as a PDF attachment, using Resend (https://resend.com).
//
// Set up (once):
//   1. Create a Resend account, add and verify your domain (e.g. ksn.events), create an API key.
//   2. In Supabase: Project Settings → Edge Functions → Secrets, add
//        RESEND_API_KEY = re_xxx            (never put this key in the website code)
//        TICKETS_FROM   = KSN Events <tickets@ksn.events>
//   3. Deploy:  supabase functions deploy send-tickets --no-verify-jwt
//   4. Put the function address in js/data.js → ticketEmailEndpoint
//        e.g. https://YOUR-PROJECT.supabase.co/functions/v1/send-tickets
//
// The website sends: { to, name, orderId, eventTitle, tickets: [{ id, holder, tier }], pdfs: [{ fileName, pdfBase64 }] }
// (one PDF per ticket, so each guest can be forwarded only their own ticket)

const cors = {
  "Access-Control-Allow-Origin": "*",            // tighten to your site address when live, e.g. https://ksn.events
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  try {
    const body = await req.json();
    const { to, name, orderId, eventTitle, tickets, pdfs, pdfBase64, fileName } = body ?? {};
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return new Response("Bad email", { status: 400, headers: cors });
    // one attachment per ticket (older pages sent a single pdfBase64)
    const files: { fileName: string; pdfBase64: string }[] = Array.isArray(pdfs) ? pdfs.slice(0, 50) : pdfBase64 ? [{ fileName, pdfBase64 }] : [];
    const total = files.reduce((n, f) => n + String(f?.pdfBase64 ?? "").length, 0);
    if (!files.length || total > 30_000_000 || files.some((f) => !f?.pdfBase64)) return new Response("Bad PDF", { status: 400, headers: cors });

    const list = (Array.isArray(tickets) ? tickets : []).slice(0, 50)
      .map((t: { id: string; holder: string; tier: string }) => `<li><b>${esc(t.holder)}</b> — ${esc(t.tier)} · <code>${esc(t.id)}</code></li>`)
      .join("");

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px">
        <h2 style="margin:0 0 8px">Your tickets for ${esc(eventTitle)}</h2>
        <p>Hi ${esc(name)}, thank you for your order <b>${esc(orderId)}</b>.</p>
        <p>Each ticket is attached as its own PDF. Each one has its own QR code and lets in one person — it can only be used once. Forward each guest only their own ticket.</p>
        <ul>${list}</ul>
        <p>Show the QR code at the entrance (on your phone or printed).</p>
        <p style="color:#777;font-size:12px">KSN Events · Kigali, Rwanda</p>
      </div>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("TICKETS_FROM") ?? "KSN Events <tickets@ksn.events>",
        to: [to],
        subject: `Your tickets — ${eventTitle}`,
        html,
        attachments: files.map((f, i) => ({
          filename: String(f.fileName || `KSN-ticket-${i + 1}.pdf`).replace(/[^\w.-]+/g, "-"),
          content: f.pdfBase64,
        })),
      }),
    });
    if (!r.ok) return new Response(await r.text(), { status: 502, headers: cors });
    return new Response(JSON.stringify({ sent: true }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(String(e), { status: 500, headers: cors });
  }
});
