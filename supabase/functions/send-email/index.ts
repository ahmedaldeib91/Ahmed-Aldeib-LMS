// send-email: transactional emails for Ahmed Aldeib LMS, sent through Brevo.
//
// Called only by the database (pg_net) with header `x-hook-secret` and body
// `{ "log_id": <bigint> }`. The payload carries no address or content: the
// function claims the email_log row through the service-role-only RPC
// `email_claim`, renders the email from the data the RPC returns, sends it and
// records the outcome with `email_mark`.
//
// Brevo API key, in order of preference:
//   1. Vault secret `integration:brevo:api_key` (set by an admin on the Integrations page through the
//      `integration-secrets` function), read with the service-role-only RPC `_integration_secret_get`.
//   2. Edge Function secret BREVO_API_KEY.
//   Neither -> 503, row returns to queue.
// Sender identity, in order of preference: integrations.config of `brevo` (sender_email, sender_name,
// reply_to_email; service-role-only RPC `_integration_brevo_config`), then BREVO_SENDER_EMAIL /
// BREVO_SENDER_NAME, then the defaults below. The Vault key lookup is cached in memory for 60 s; the brevo
// config is read on every call because it also carries the kill switch. The key value is never logged or returned.
// Kill switch: `enabled` of the `brevo` row (Integrations page > Disable), returned by the same RPC. When it is
// false, or cannot be read (fail closed), nothing is sent: normal mode and test mode with dry_run:false answer
// 503 {"error":"brevo disabled"} (or "brevo state unknown") WITHOUT calling Brevo and WITHOUT claiming the
// email_log row, so it stays queued exactly like in the no-key case. The daily job (email_queue_expiry_reminders,
// 07:00 UTC) re-dispatches queued rows younger than 3 days with fewer than 5 attempts once Brevo is enabled
// again. dry_run requests are never blocked.
// Secrets (Supabase dashboard > Edge Functions > Secrets), never in the repo:
//   INTERNAL_HOOK_SECRET  must equal Vault secret `email_hook_secret`.
//                         Missing -> every call is rejected with 503.
// Optional config (secrets or defaults below):
//   BREVO_API_KEY / BREVO_SENDER_EMAIL / BREVO_SENDER_NAME   fallbacks (see above)
//   SITE_URL                                  public site origin
//
// Extra modes for safe testing (still require the hook secret):
//   { "log_id": N, "dry_run": true }           render only, nothing claimed or sent
//   { "test": "welcome"|"expiry_reminder"|"certificate_issued", "dry_run": true }
//                                              render sample data only
//   { "test": "...", "dry_run": false }        send the sample ONLY to the
//                                              configured sender address (owner);
//                                              refused while Brevo is switched off

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

// ------------------------------------------------------------------ config
// Single place to change the sender later (e.g. no-reply@ahmedaldeib.ly after
// the domain is authenticated in Brevo): set the BREVO_SENDER_EMAIL / NAME
// secrets, or edit these defaults.
const DEFAULT_SENDER_EMAIL = "ahmedaldeib2024@gmail.com";
const DEFAULT_SENDER_NAME = "Ahmed Aldeib";
const DEFAULT_SITE_URL = "https://ahmedaldeib.ly";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const ENV_SENDER_EMAIL = env("BREVO_SENDER_EMAIL") || DEFAULT_SENDER_EMAIL;
const ENV_SENDER_NAME = env("BREVO_SENDER_NAME") || DEFAULT_SENDER_NAME;
const SITE_URL = (env("SITE_URL") || DEFAULT_SITE_URL).replace(/\/+$/, "");

const KINDS = ["welcome", "expiry_reminder", "certificate_issued"] as const;
type Kind = typeof KINDS[number];

// Brand (css/styles.css :root)
const C = {
  ink: "#050B1A",
  navy: "#0B1B3A",
  blue: "#1F7BFF",
  cyan: "#38C8FF",
  gold: "#D5A64A",
  gold2: "#F0CC7A",
  text: "#1f2937",
  muted: "#6b7280",
  bg: "#f4f6fb",
};

// ------------------------------------------------------------------ helpers
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const n = Math.max(ea.length, eb.length);
  for (let i = 0; i < n; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// strip control chars / newlines from values placed in subject or headers
const clean = (v: unknown, max = 120) =>
  String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);

const EMAIL_RE = /^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/;

function maskEmail(e: string): string {
  const [u, d] = e.split("@");
  return (u ? u[0] + "***" : "***") + "@" + (d ?? "");
}

function fmtDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ar-LY", {
      year: "numeric", month: "long", day: "numeric", timeZone: "Africa/Tripoli",
    }).format(new Date(iso));
  } catch {
    return String(iso).slice(0, 10);
  }
}

// ------------------------------------------------------------------ templates
function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px auto 8px"><tr><td align="center" style="border-radius:10px;background:${C.gold}">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:13px 30px;font-family:Tahoma,Arial,sans-serif;font-size:16px;font-weight:bold;color:#1a1204;text-decoration:none;border-radius:10px">${esc(label)}</a>
</td></tr></table>`;
}

function layout(title: string, preheader: string, inner: string): string {
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}" dir="rtl">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden" dir="rtl">
<tr><td style="background:${C.navy};padding:22px 28px;text-align:center">
<div dir="ltr" style="font-family:Arial,sans-serif;font-size:24px;font-weight:bold;color:#ffffff;letter-spacing:.3px">Ahmed <span style="color:${C.gold2}">Aldeib</span></div>
<div style="font-family:Tahoma,Arial,sans-serif;font-size:13px;color:${C.cyan};margin-top:4px">تعلّم إدارة المشاريع</div>
</td></tr>
<tr><td style="height:4px;background:${C.gold};line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:30px 28px;font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.9;color:${C.text};text-align:right" dir="rtl">
${inner}
</td></tr>
<tr><td style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e5e7eb;font-family:Tahoma,Arial,sans-serif;font-size:12px;line-height:1.8;color:${C.muted};text-align:center" dir="rtl">
وصلتك هذه الرسالة لأن لديك حسابًا على منصة أحمد الديب التعليمية.<br>
<a href="${esc(SITE_URL)}" style="color:${C.blue};text-decoration:none" dir="ltr">${esc(SITE_URL.replace(/^https?:\/\//, ""))}</a>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const greet = (name: string) => `<p style="margin:0 0 14px;font-size:18px;font-weight:bold;color:${C.navy}">مرحبًا ${esc(name || "بك")}،</p>`;

interface Rendered { subject: string; html: string; text: string }

function render(kind: Kind, d: Record<string, string>): Rendered {
  const name = clean(d.name, 80);
  if (kind === "welcome") {
    const url = `${SITE_URL}/#/dashboard`;
    return {
      subject: "أهلًا بك في منصة أحمد الديب لإدارة المشاريع",
      html: layout("أهلًا بك", "تم إنشاء حسابك بنجاح", `${greet(name)}
<p style="margin:0 0 12px">يسعدنا انضمامك إلى منصة <b>أحمد الديب</b> لتعلّم إدارة المشاريع والتحضير لشهادات PMI.</p>
<p style="margin:0 0 12px">من لوحتك يمكنك متابعة دوراتك واختباراتك وشهاداتك في مكان واحد.</p>
${button(url, "الدخول إلى لوحتي")}
<p style="margin:16px 0 0;color:${C.muted};font-size:14px">بالتوفيق في رحلتك التعليمية.</p>`),
      text: `مرحبًا ${name}،\nيسعدنا انضمامك إلى منصة أحمد الديب لتعلّم إدارة المشاريع.\nلوحتك: ${url}`,
    };
  }
  if (kind === "expiry_reminder") {
    const course = clean(d.course_title, 120);
    const when = fmtDate(d.expires_at);
    const url = `${SITE_URL}/#/dashboard`;
    return {
      subject: `تذكير: اشتراكك في ${course} ينتهي قريبًا`,
      html: layout("تذكير بانتهاء الاشتراك", `ينتهي اشتراكك في ${course} بتاريخ ${when}`, `${greet(name)}
<p style="margin:0 0 12px">نذكّرك بأن اشتراكك في <b>${esc(course)}</b> سينتهي بتاريخ:</p>
<p style="margin:0 0 16px;text-align:center"><span style="display:inline-block;padding:10px 22px;border-radius:10px;background:#fff7e6;border:1px solid ${C.gold};font-weight:bold;color:${C.navy}">${esc(when)}</span></p>
<p style="margin:0 0 12px">للاستمرار في الوصول إلى المحتوى والاختبارات دون انقطاع، تواصل معنا لتجديد الاشتراك.</p>
${button(url, "عرض اشتراكاتي")}`),
      text: `مرحبًا ${name}،\nاشتراكك في ${course} ينتهي بتاريخ ${when}.\nلوحتك: ${url}`,
    };
  }
  // certificate_issued
  const course = clean(d.course_title, 120);
  const serial = clean(d.serial, 60);
  const verify = `${SITE_URL}/#/verify/${encodeURIComponent(serial)}`;
  return {
    subject: `تهانينا! صدرت شهادتك في ${course}`,
    html: layout("صدرت شهادتك", `رقم الشهادة ${serial}`, `${greet(name)}
<p style="margin:0 0 12px">تهانينا على إتمام <b>${esc(course)}</b>. صدرت شهادتك بنجاح.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:8px 0 6px;border:1px solid #e5e7eb;border-radius:10px;border-top:4px solid ${C.gold}">
<tr><td style="padding:14px 18px;font-family:Tahoma,Arial,sans-serif;font-size:15px;color:${C.text}" dir="rtl">
رقم الشهادة: <b dir="ltr" style="font-family:Consolas,monospace;color:${C.navy}">${esc(serial)}</b>
</td></tr></table>
<p style="margin:12px 0 0">يمكن لأي جهة التحقق من صحة شهادتك عبر الرابط العام:</p>
${button(verify, "التحقق من الشهادة")}
<p style="margin:6px 0 0;font-size:13px;color:${C.muted};text-align:center;word-break:break-all" dir="ltr"><a href="${esc(verify)}" style="color:${C.blue}">${esc(verify)}</a></p>`),
    text: `مرحبًا ${name}،\nصدرت شهادتك في ${course}.\nرقم الشهادة: ${serial}\nالتحقق: ${verify}`,
  };
}

const SAMPLE: Record<Kind, Record<string, string>> = {
  welcome: { name: "متدرب تجريبي <test>" },
  expiry_reminder: { name: "متدرب تجريبي", course_title: "CAPM", expires_at: new Date(Date.now() + 3 * 864e5).toISOString() },
  certificate_issued: { name: "متدرب تجريبي", course_title: "CAPM", serial: "AD-TEST-000" },
};

// ------------------------------------------------------------------ settings (Vault / integrations config, env fallback)
// `enabled` is the kill switch (integrations.enabled of `brevo`): true = send, false = switched off, null = could not
// be read (treated like off: fail closed). The brevo config (switch, sender, reply-to) is read on EVERY call so a
// change on the Integrations page takes effect at once; only the Vault API key is cached (60 s).
interface Settings { enabled: boolean | null; apiKey: string; senderEmail: string; senderName: string; replyTo?: string }
const KEY_CACHE_MS = 60_000;
let keyCache: { at: number; key: string } | null = null;

function serviceClient(): SupabaseClient | null {
  const url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

async function settings(db: SupabaseClient | null): Promise<Settings> {
  let vaultKey = "", cfg: Record<string, unknown> = {}, enabled: boolean | null = null;
  if (db) {
    if (keyCache && Date.now() - keyCache.at < KEY_CACHE_MS) vaultKey = keyCache.key;
    else {
      try {
        const { data, error } = await db.rpc("_integration_secret_get", { p_key: "brevo", p_name: "api_key" });
        if (!error) {
          if (typeof data === "string" && data.length >= 8) vaultKey = data;
          keyCache = { at: Date.now(), key: vaultKey };
        }
      } catch { /* fall back to env */ }
    }
    try {
      const { data, error } = await db.rpc("_integration_brevo_config");
      if (!error && data && typeof data === "object") {
        cfg = data as Record<string, unknown>;
        if (typeof cfg.enabled === "boolean") enabled = cfg.enabled;
      } else if (!error && data === null) {
        enabled = true; // no `brevo` row: nothing was ever switched off
      }
    } catch { /* enabled stays null: nothing is sent */ }
  }
  const cfgEmail = typeof cfg.sender_email === "string" && EMAIL_RE.test(cfg.sender_email.trim()) ? cfg.sender_email.trim() : "";
  const cfgName = typeof cfg.sender_name === "string" ? clean(cfg.sender_name, 80) : "";
  const cfgReply = typeof cfg.reply_to_email === "string" && EMAIL_RE.test(cfg.reply_to_email.trim()) ? cfg.reply_to_email.trim() : "";
  return {
    enabled,
    apiKey: vaultKey || env("BREVO_API_KEY"),
    senderEmail: cfgEmail || ENV_SENDER_EMAIL,
    senderName: cfgName || ENV_SENDER_NAME,
    replyTo: cfgReply || undefined,
  };
}

// Why Brevo must not be called right now (null = go ahead).
const offReason = (st: Settings): string | null =>
  st.enabled === true ? null : st.enabled === false ? "brevo disabled" : "brevo state unknown";

// ------------------------------------------------------------------ Brevo
async function sendBrevo(st: Settings, to: string, toName: string, r: Rendered, kind: string) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": st.apiKey, "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      sender: { name: st.senderName, email: st.senderEmail },
      ...(st.replyTo ? { replyTo: { email: st.replyTo } } : {}),
      to: [{ email: to, name: clean(toName, 80) || undefined }],
      subject: r.subject,
      htmlContent: r.html,
      textContent: r.text,
      tags: ["lms", kind],
    }),
    signal: AbortSignal.timeout(10000),
  });
  const body = await res.text();
  let messageId: string | undefined;
  try { messageId = JSON.parse(body)?.messageId; } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, messageId, error: res.ok ? undefined : body.slice(0, 300) };
}

// ------------------------------------------------------------------ handler
Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const hookSecret = env("INTERNAL_HOOK_SECRET");
  if (!hookSecret) {
    console.error("send-email: INTERNAL_HOOK_SECRET not set; rejecting all calls");
    return json(503, { error: "not configured" });
  }
  if (!timingSafeEqual(req.headers.get("x-hook-secret") ?? "", hookSecret)) {
    return json(401, { error: "unauthorized" });
  }

  let payload: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 2048) return json(413, { error: "payload too large" });
    payload = JSON.parse(raw);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("bad");
  } catch {
    return json(400, { error: "invalid json" });
  }

  const dryRun = payload.dry_run === true;
  const db = serviceClient();

  // ---- test mode: sample data; real send only to the owner's own sender address
  if (payload.test !== undefined) {
    const kind = payload.test as Kind;
    if (!(KINDS as readonly string[]).includes(kind)) return json(400, { error: "invalid test kind" });
    const st = await settings(db);
    const r = render(kind, SAMPLE[kind]);
    if (dryRun) return json(200, { ok: true, dry_run: true, kind, to: maskEmail(st.senderEmail), subject: r.subject, html: r.html });
    const testOff = offReason(st);
    if (testOff) return json(503, { error: testOff });
    if (!st.apiKey) return json(503, { error: "BREVO_API_KEY not set" });
    const s = await sendBrevo(st, st.senderEmail, st.senderName, { ...r, subject: "[اختبار] " + r.subject }, "test");
    return json(s.ok ? 200 : 502, { ok: s.ok, status: s.status, messageId: s.messageId, to: maskEmail(st.senderEmail), error: s.error });
  }

  // ---- normal mode
  const logId = payload.log_id;
  if (typeof logId !== "number" || !Number.isSafeInteger(logId) || logId <= 0) {
    return json(400, { error: "invalid log_id" });
  }

  if (!db) {
    console.error("send-email: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
    return json(503, { error: "not configured" });
  }
  const st = await settings(db);

  // Kill switch (Integrations page): while Brevo is switched off nothing is sent and the row is NOT claimed, so it
  // stays queued exactly like in the no-key case below and the daily job re-dispatches it after re-enabling.
  const off = offReason(st);
  if (!dryRun && off) {
    console.warn(`send-email: ${off}; log ${logId} left queued`);
    return json(503, { error: off });
  }

  // Without a Brevo key do not claim the row: it stays queued and the daily
  // job re-dispatches it (max 5 attempts within 3 days).
  if (!dryRun && !st.apiKey) {
    console.error(`send-email: no Brevo API key (Vault or BREVO_API_KEY); log ${logId} left queued`);
    return json(503, { error: "BREVO_API_KEY not set" });
  }

  const { data: claim, error: claimErr } = await db.rpc("email_claim", { p_log_id: logId, p_dry: dryRun });
  if (claimErr) {
    console.error("send-email: email_claim failed", claimErr.message);
    return json(500, { error: "claim failed" });
  }
  if (!claim?.ok) return json(dryRun ? 200 : 409, { ok: false, reason: claim?.reason, detail: claim?.detail });

  const kind = claim.kind as Kind;
  const d = (claim.data ?? {}) as Record<string, string>;
  const to = String(d.email ?? "").trim();
  const mark = (status: "sent" | "failed" | "queued", error?: string, msgId?: string) =>
    db.rpc("email_mark", { p_log_id: logId, p_status: status, p_error: error ?? null, p_msg_id: msgId ?? null, p_to: to || null });

  if (!(KINDS as readonly string[]).includes(kind) || !EMAIL_RE.test(to)) {
    if (!dryRun) await mark("failed", "invalid kind or recipient");
    return json(422, { ok: false, error: "invalid kind or recipient" });
  }

  const r = render(kind, d);
  if (dryRun) {
    return json(200, { ok: true, dry_run: true, log_id: logId, kind, to: maskEmail(to), subject: r.subject, html_length: r.html.length });
  }

  try {
    const s = await sendBrevo(st, to, d.name, r, kind);
    if (s.ok) {
      await mark("sent", undefined, s.messageId);
      return json(200, { ok: true, log_id: logId, messageId: s.messageId });
    }
    // 5xx / 429: transient -> back to queue for the daily retry; 4xx: permanent
    const transient = s.status >= 500 || s.status === 429;
    await mark(transient ? "queued" : "failed", `brevo ${s.status}: ${s.error ?? ""}`);
    console.error(`send-email: brevo ${s.status} for log ${logId}`);
    return json(502, { ok: false, status: s.status });
  } catch (e) {
    await mark("queued", `network: ${(e as Error).message}`);
    console.error(`send-email: network error for log ${logId}`, (e as Error).message);
    return json(502, { ok: false, error: "network" });
  }
});
