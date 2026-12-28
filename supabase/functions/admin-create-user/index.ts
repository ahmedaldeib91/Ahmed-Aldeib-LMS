// admin-create-user: lets a signed-in ADMIN create a learner account server-side.
//
// Why: the admin panel used to call auth.signUp() from the browser. Once
// Supabase Auth CAPTCHA protection (Cloudflare Turnstile) is enabled, every
// browser signUp needs a captcha token, which bulk import cannot provide.
// auth.admin.createUser() with the service-role key is not subject to CAPTCHA.
//
// Request:  POST, JSON body <= 8 KB
//   { "email": str, "password": str (8..72), "full_name"?: str,
//     "phone"?: str, "country"?: str, "city"?: str, "send_login"?: "1" }
//   Headers: Authorization: Bearer <admin's access token>, apikey: <publishable key>
// Response: 201 { ok: true, id, email_sent? }  user created (email confirmed); must change password at first login
//           400 invalid input · 401 no/invalid session · 403 not admin
//           405 wrong method · 409 email already registered · 413 too large
//
// Security:
//   * verify_jwt = true at the gateway AND an in-code check: the caller's own
//     JWT is used to call rpc('is_admin') (auth.uid() based); anything but
//     `true` -> 403. The service-role key is used only after that check.
//   * The new account is always a learner (handle_new_user trigger); promoting
//     to admin stays a separate RPC (admin_set_role) that enforces its own check.
//   * Passwords are never logged or echoed. Logs carry masked emails only.
// Env (provided automatically by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY. Optional: ALLOWED_ORIGINS (comma separated).

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MAX_BODY = 8 * 1024;
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = (env("ALLOWED_ORIGINS") ? env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS);
const SITE_URL = (env("SITE_URL") || "https://ahmedaldeib.ly").replace(/\/+$/, "");
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

const EMAIL_RE = /^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[0-9+() -]{5,25}$/;
const KEYS = new Set(["email", "password", "full_name", "phone", "country", "city", "send_login"]);

function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  const allow = ORIGINS.includes(o) || LOCAL_RE.test(o) ? o : ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  };
}

const clean = (v: unknown, max: number) =>
  String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);

function maskEmail(e: string): string {
  const [u, d] = e.split("@");
  return (u ? u[0] + "***" : "***") + "@" + (d ?? "");
}

// Emails the learner their login details (same Brevo settings as certificate-send). The password is never logged.
// Returns "" on success, otherwise a short reason. A failed email never undoes the created account.
// deno-lint-ignore no-explicit-any
async function sendLogin(db: any, to: string, name: string, password: string): Promise<string> {
  let apiKey = "", enabled: boolean | null = null, senderEmail = "ahmedaldeib2024@gmail.com", senderName = "Ahmed Aldeib", replyTo = "";
  try { const { data } = await db.rpc("_integration_secret_get", { p_key: "brevo", p_name: "api_key" }); if (typeof data === "string" && data.length >= 8) apiKey = data; } catch { /* env fallback */ }
  try {
    const { data, error } = await db.rpc("_integration_brevo_config");
    if (!error && data && typeof data === "object") {
      if (typeof data.enabled === "boolean") enabled = data.enabled;
      if (typeof data.sender_email === "string" && EMAIL_RE.test(data.sender_email.trim())) senderEmail = data.sender_email.trim();
      if (typeof data.sender_name === "string" && data.sender_name.trim()) senderName = clean(data.sender_name, 80);
      if (typeof data.reply_to_email === "string" && EMAIL_RE.test(data.reply_to_email.trim())) replyTo = data.reply_to_email.trim();
    } else if (!error && data === null) enabled = true;
  } catch { /* enabled stays null */ }
  if (enabled !== true) return "email disabled";
  apiKey = apiKey || env("BREVO_API_KEY");
  if (!apiKey) return "email key not set";
  const login = `${SITE_URL}/#/login`, hello = name ? `مرحبًا ${name}،` : "مرحبًا،";
  const cell = (k: string, v: string) => `<p style="margin:0 0 8px">${k}: <b dir="ltr">${esc(v)}</b></p>`;
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;padding:24px;background:#f4f6fb;font-family:Tahoma,Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#fff;border-radius:14px;overflow:hidden"><div style="background:#0B1B3A;padding:20px;text-align:center;color:#fff;font-size:22px;font-weight:bold" dir="ltr">Ahmed <span style="color:#F0CC7A">Aldeib</span></div><div style="height:4px;background:#D5A64A"></div><div style="padding:28px;line-height:1.9;color:#1f2937;font-size:16px;text-align:right" dir="rtl"><p style="margin:0 0 12px;font-weight:bold;font-size:18px;color:#0B1B3A">${esc(hello)}</p><p style="margin:0 0 12px">أُنشئ لك حساب في المنصة. بيانات الدخول:</p>${cell("البريد", to)}${cell("الرمز المؤقت", password)}<p style="margin:12px 0">عند دخولك أول مرة سيُطلب منك تغيير الرمز.</p><p style="margin:0"><a href="${esc(login)}" style="color:#1F7BFF">تسجيل الدخول</a></p></div></div></body></html>`;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: { name: senderName, email: senderEmail }, ...(replyTo ? { replyTo: { email: replyTo } } : {}), to: [{ email: to, name: name || undefined }], subject: "بيانات دخولك إلى المنصة", htmlContent: html, textContent: `${hello}\nأُنشئ لك حساب في المنصة.\nالبريد: ${to}\nالرمز المؤقت: ${password}\nعند دخولك أول مرة سيُطلب منك تغيير الرمز.\n${login}`, tags: ["lms", "account_login"] }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!res || !res.ok) { console.error("admin-create-user: brevo", res ? res.status : "network"); return "send failed"; }
  return "";
}

Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) {
    console.error("admin-create-user: missing SUPABASE_* env");
    return json(503, { error: "not configured" });
  }

  // ---- 1. caller must be a signed-in admin (checked with the caller's own JWT)
  const auth = req.headers.get("authorization") ?? "";
  const m = auth.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  if (!m) return json(401, { error: "unauthorized" });
  const asCaller = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${m[1]}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: who, error: whoErr } = await asCaller.auth.getUser(m[1]);
  if (whoErr || !who?.user) return json(401, { error: "unauthorized" });
  const { data: isAdmin, error: admErr } = await asCaller.rpc("is_admin");
  if (admErr) {
    console.error("admin-create-user: is_admin failed", admErr.code ?? "", admErr.message);
    return json(401, { error: "unauthorized" });
  }
  if (isAdmin !== true) return json(403, { error: "forbidden" });

  // ---- 2. parse + validate body
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_BODY) return json(413, { error: "payload too large" });
  let p: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(413, { error: "payload too large" });
    p = JSON.parse(raw);
    if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("bad");
  } catch {
    return json(400, { error: "invalid json" });
  }
  for (const k of Object.keys(p)) if (!KEYS.has(k)) return json(400, { error: "unknown field", field: k });
  for (const k of KEYS) if (p[k] !== undefined && p[k] !== null && typeof p[k] !== "string") return json(400, { error: "invalid field type", field: k });

  const email = String(p.email ?? "").trim().toLowerCase();
  const password = String(p.password ?? "");
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return json(400, { error: "invalid email" });
  if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
    return json(400, { error: "invalid password", detail: "8 to 72 characters" });
  }
  const full_name = clean(p.full_name, 80);
  const phoneRaw = clean(p.phone, 25);
  if (phoneRaw && !PHONE_RE.test(phoneRaw)) return json(400, { error: "invalid phone" });
  const user_metadata = { full_name, phone: phoneRaw, country: clean(p.country, 60), city: clean(p.city, 60), must_change_password: true };

  // ---- 3. create (service role; not subject to CAPTCHA). handle_new_user()
  //         copies full_name/phone/country/city into public.profiles as a learner.
  const svc = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true, user_metadata });
  if (error) {
    const code = String((error as { code?: string }).code ?? ""), msg = String(error.message ?? "");
    if (code === "email_exists" || /already (been )?registered|already exists/i.test(msg)) {
      return json(409, { error: "already registered" });
    }
    if (code === "weak_password" || /password/i.test(msg)) return json(400, { error: "invalid password", detail: msg.slice(0, 200) });
    console.error(`admin-create-user: createUser failed for ${maskEmail(email)}`, error.status ?? "", code);
    return json(500, { error: "create failed" });
  }
  console.log(`admin-create-user: ${who.user.id} created ${data.user?.id} (${maskEmail(email)})`);
  if (p.send_login !== "1") return json(201, { ok: true, id: data.user?.id });
  const why = await sendLogin(svc, email, full_name, password).catch(() => "send failed");
  return json(201, { ok: true, id: data.user?.id, email_sent: !why, ...(why ? { email_error: why } : {}) });
});
