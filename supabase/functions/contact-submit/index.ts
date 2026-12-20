// contact-submit — public "Contact us" form: stores the message and emails it to the owner through Brevo.
// POST { name, email, phone?, topic, message, lang?, website (honeypot, must be empty), t (ms the form was open) }
// Public endpoint (verify_jwt = false): protected by a honeypot, a minimum fill time, field validation and rate limits
// (3 messages per address per day, 4 per IP per hour / 8 per IP per day, 40 per hour overall; CORS limited to the site). The message is saved first; the email is best effort and the row
// records whether it went out (email_sent). The visitor's address is used as Reply-To so the owner just presses "Reply".
// Recipient: secret CONTACT_TO_EMAIL, else info@ahmedaldeib.ly (the sender address stays the Brevo one). Brevo key / sender / kill switch come from the same
// sources as `send-email` (Vault + integrations config, env fallback). Nothing is sent while Brevo is switched off.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// CORS limited to the site (and localhost for development); override with the ALLOWED_ORIGINS secret (comma separated).
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = Deno.env.get("ALLOWED_ORIGINS") ? Deno.env.get("ALLOWED_ORIGINS")!.split(",").map((x) => x.trim()).filter(Boolean) : DEFAULT_ORIGINS;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const corsFor = (req: Request): Record<string, string> => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": ORIGINS.includes(o) || LOCAL_RE.test(o) ? o : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "600", "Vary": "Origin" };
};
const mkJson = (CORS: Record<string, string>) => (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
// Visitor IP is stored only as HMAC-SHA256(service-role key, ip): the key is a server-side secret, so the hash cannot be reversed by
// brute-forcing the IPv4 space. The IP comes from the header the platform sets (cf-connecting-ip, overwritten by the Cloudflare edge);
// the fallback is the LAST x-forwarded-for hop (appended by the proxy), never the first one, which a client can forge. With no IP the
// per-IP limit is skipped and only the per-address and overall limits apply.
const ipHash = async (req: Request, secret: string): Promise<string | null> => {
  const xff = (req.headers.get("x-forwarded-for") || "").split(",").map((x) => x.trim()).filter(Boolean);
  const ip = (req.headers.get("cf-connecting-ip") || xff[xff.length - 1] || "").trim();
  if (!ip || ip.length > 64) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const d = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(d)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
};
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const EMAIL_RE = /^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, " ").trim().slice(0, max);
const line = (v: unknown, max: number) => clean(v, max).replace(/[\r\n]+/g, " ");
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const TOPICS: Record<string, string> = { general: "استفسار عام", subscription: "الاشتراك في دورة", pmp: "دورة PMP", capm: "دورة CAPM", inperson: "الدورات الحضورية", technical: "مشكلة تقنية", other: "أخرى" };

Deno.serve(async (req) => {
  const CORS = corsFor(req), json = mkJson(CORS);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = env("SUPABASE_URL"), svc = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !svc) return json({ error: "not configured" }, 503);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  // honeypot or a form filled impossibly fast: answer like a success, store nothing
  const fake = { ok: true, code: "C" + Math.random().toString(36).slice(2, 7).toUpperCase() };
  if (clean(b.website, 200) !== "" || !(Number(b.t) >= 2500)) return json(fake);

  const name = line(b.name, 80), email = line(b.email, 254).toLowerCase(), message = clean(b.message, 2000);
  let phone = line(b.phone, 30).replace(/[\s\-().]/g, ""); if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  const topic = Object.prototype.hasOwnProperty.call(TOPICS, String(b.topic)) ? String(b.topic) : "general";
  const lang = b.lang === "en" ? "en" : "ar";
  if (name.length < 2) return json({ error: "invalid name" }, 422);
  if (!EMAIL_RE.test(email)) return json({ error: "invalid email" }, 422);
  if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) return json({ error: "invalid phone" }, 422);
  if (message.length < 10) return json({ error: "message too short" }, 422);

  const db = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } });
  const day = new Date(Date.now() - 864e5).toISOString(), hour = new Date(Date.now() - 36e5).toISOString();
  const iph = await ipHash(req, svc);
  const [{ count: perEmail }, { count: overall }, { count: perIpHour }, { count: perIpDay }] = await Promise.all([
    db.from("contact_messages").select("id", { count: "exact", head: true }).eq("email", email).gt("created_at", day),
    db.from("contact_messages").select("id", { count: "exact", head: true }).gt("created_at", hour),
    iph ? db.from("contact_messages").select("id", { count: "exact", head: true }).eq("ip_hash", iph).gt("created_at", hour) : Promise.resolve({ count: 0 }),
    iph ? db.from("contact_messages").select("id", { count: "exact", head: true }).eq("ip_hash", iph).gt("created_at", day) : Promise.resolve({ count: 0 }),
  ]);
  if ((perIpHour ?? 0) >= 4 || (perIpDay ?? 0) >= 8) return json({ error: "rate limit" }, 429);
  if ((perEmail ?? 0) >= 3) return json({ error: "rate limit" }, 429);
  if ((overall ?? 0) >= 40) return json({ error: "busy" }, 429);

  const code = "C" + crypto.randomUUID().replace(/-/g, "").slice(0, 5).toUpperCase();
  const ins = await db.from("contact_messages").insert({ code, name, email, phone: phone || null, topic, message, lang, ip_hash: iph }).select("id").single();
  if (ins.error || !ins.data) { console.error("contact-submit: insert", ins.error?.code); return json({ error: "save failed" }, 500); }

  // email to the owner (best effort)
  let sent = false;
  try {
    let apiKey = "", enabled: boolean | null = null, senderEmail = EMAIL_RE.test(env("BREVO_SENDER_EMAIL")) ? env("BREVO_SENDER_EMAIL") : "no-reply@ahmedaldeib.ly", senderName = "Ahmed Aldeib"; // must be an ACTIVE Brevo sender (no-reply@ahmedaldeib.ly is)
    try { const { data } = await db.rpc("_integration_secret_get", { p_key: "brevo", p_name: "api_key" }); if (typeof data === "string" && data.length >= 8) apiKey = data; } catch { /* env fallback */ }
    try {
      const { data, error } = await db.rpc("_integration_brevo_config");
      if (!error && data && typeof data === "object") {
        if (typeof data.enabled === "boolean") enabled = data.enabled;
        if (typeof data.sender_email === "string" && EMAIL_RE.test(data.sender_email.trim())) senderEmail = data.sender_email.trim();
        if (typeof data.sender_name === "string" && data.sender_name.trim()) senderName = line(data.sender_name, 80);
      } else if (!error && data === null) enabled = true;
    } catch { /* enabled stays null */ }
    apiKey = apiKey || env("BREVO_API_KEY");
    const to = EMAIL_RE.test(env("CONTACT_TO_EMAIL")) ? env("CONTACT_TO_EMAIL") : "info@ahmedaldeib.ly";
    if (enabled === true && apiKey) {
      const row = (k: string, v: string) => `<tr><td style="padding:6px 10px;color:#64748b;white-space:nowrap">${k}</td><td style="padding:6px 10px;color:#0b1f4a;font-weight:700">${v}</td></tr>`;
      const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;padding:24px;background:#f4f6fb;font-family:Tahoma,Arial,sans-serif"><div style="max-width:600px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e3e9f4"><div style="background:#0b1f4a;color:#fff;padding:16px 22px;font-size:18px;font-weight:700">رسالة جديدة من صفحة «تواصل معنا»</div><div style="padding:18px 22px"><table style="border-collapse:collapse;width:100%">${row("الاسم", esc(name))}${row("البريد", `<a href="mailto:${esc(email)}">${esc(email)}</a>`)}${phone ? row("الهاتف", `<span dir="ltr">${esc(phone)}</span>`) : ""}${row("الموضوع", esc(TOPICS[topic]))}${row("الرقم", esc(code))}</table><div style="margin-top:14px;padding:14px;background:#f8fafc;border-radius:10px;line-height:1.9;color:#1e293b;white-space:pre-wrap">${esc(message)}</div><p style="color:#64748b;font-size:13px;margin:14px 0 0">للرد اضغط «Reply» وسيصل ردّك إلى بريد المرسل مباشرة.</p></div></div></body></html>`;
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender: { name: senderName, email: senderEmail }, replyTo: { email, name }, to: [{ email: to }], subject: `تواصل معنا — ${TOPICS[topic]} — ${name} (${code})`, htmlContent: html, tags: ["lms", "contact"] }),
        signal: AbortSignal.timeout(20000),
      }).catch(() => null);
      sent = !!(res && res.ok);
      if (!sent) console.error("contact-submit: brevo", res ? res.status : "network");
    }
  } catch (e) { console.error("contact-submit: mail", String((e as Error)?.message ?? e).slice(0, 120)); }
  if (sent) await db.from("contact_messages").update({ email_sent: true }).eq("id", ins.data.id);
  return json({ ok: true, code });
});
