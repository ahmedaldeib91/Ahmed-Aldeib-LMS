// integration-secrets: lets a signed-in ADMIN store or clear an integration secret in Supabase Vault.
//
// Request:  POST, JSON body <= 8 KB, headers Authorization: Bearer <admin access token>, apikey: <publishable key>
//   { "action": "set",   "key": "brevo", "name": "api_key", "value": "<secret>" }
//   { "action": "clear", "key": "brevo", "name": "api_key" }
// Response: 200 { ok, key, name, secret_set, hint? }   hint = "…" + last 4 chars, only for secrets >= 12 chars
//           400 invalid input · 401 no/invalid session · 403 not admin · 405 wrong method · 413 too large
//
// Flow / security:
//   * verify_jwt = true at the gateway AND an in-code check with the caller's own JWT: rpc('is_admin') must be true.
//   * Only whitelisted (integration, name) pairs (same list as public._integration_secret_names in the DB).
//   * The service-role client then calls public._integration_secret_put / _integration_secret_clear (service_role
//     only). They upsert/delete Vault secret `integration:<key>:<name>`, update integrations.secret_set/secret_hint,
//     add an integration_events row and ONE audit_logs row ('integration_secret_set' / '_clear') with the admin as
//     actor plus the caller IP / user agent. The value is never logged, echoed or stored anywhere else.
//   * Later phase: send-email can read the key with rpc('_integration_secret_get', {p_key:'brevo', p_name:'api_key'})
//     (service role) and fall back to its BREVO_API_KEY env when null. platform-health already does this.
// Env (provided by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY. Optional ALLOWED_ORIGINS.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MAX_BODY = 8 * 1024;
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = env("ALLOWED_ORIGINS") ? env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

// Keep in sync with public._integration_secret_names(key) (the DB enforces it again).
const ALLOWED: Record<string, string[]> = {
  brevo: ["api_key"],
  mypay: ["api_key", "secret_key", "webhook_secret"],
  ga: ["api_secret"],
  turnstile: ["secret_key"],
  recaptcha: ["secret_key"],
  whatsapp: ["access_token", "app_secret"],
  sms: ["api_key", "api_secret"],
  ai: ["api_key"],
  webhook: ["signing_secret"],
};
const FIELDS = new Set(["action", "key", "name", "value"]);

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

function clientIp(req: Request): string | null {
  const xff = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const ip = xff || (req.headers.get("cf-connecting-ip") ?? "").trim() || (req.headers.get("x-real-ip") ?? "").trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}

Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" } });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) {
    console.error("integration-secrets: missing SUPABASE_* env");
    return json(503, { error: "not configured" });
  }

  // ---- 1. caller must be a signed-in admin (checked with the caller's own JWT)
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  if (!m) return json(401, { error: "unauthorized" });
  const asCaller = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${m[1]}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: who, error: whoErr } = await asCaller.auth.getUser(m[1]);
  if (whoErr || !who?.user) return json(401, { error: "unauthorized" });
  const { data: isAdmin, error: admErr } = await asCaller.rpc("is_admin");
  if (admErr) {
    console.error("integration-secrets: is_admin failed", admErr.code ?? "");
    return json(401, { error: "unauthorized" });
  }
  if (isAdmin !== true) return json(403, { error: "forbidden" });

  // ---- 2. parse + validate (never log the body)
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY) return json(413, { error: "payload too large" });
  let p: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(413, { error: "payload too large" });
    p = JSON.parse(raw);
    if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("bad");
  } catch {
    return json(400, { error: "invalid json" });
  }
  for (const k of Object.keys(p)) if (!FIELDS.has(k)) return json(400, { error: "unknown field", field: k });
  const action = p.action, key = p.key, name = p.name;
  if (action !== "set" && action !== "clear") return json(400, { error: "invalid action" });
  if (typeof key !== "string" || typeof name !== "string" || !ALLOWED[key]?.includes(name)) {
    return json(400, { error: "secret not allowed", allowed: ALLOWED });
  }
  let value = "";
  if (action === "set") {
    if (typeof p.value !== "string") return json(400, { error: "value required" });
    value = p.value.trim();
    if (value.length < 8 || value.length > 4096 || /[\u0000- \u007f]/.test(value)) {
      return json(400, { error: "invalid value", detail: "8..4096 printable characters without spaces" });
    }
  } else if (p.value !== undefined) {
    return json(400, { error: "value not allowed for clear" });
  }

  // ---- 3. write through the service-role-only RPCs (they re-check the actor is an admin)
  const svc = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const ctx = { p_actor: who.user.id, p_ip: clientIp(req), p_ua: (req.headers.get("user-agent") ?? "").slice(0, 300) || null };
  const { data, error } = action === "set"
    ? await svc.rpc("_integration_secret_put", { p_key: key, p_name: name, p_value: value, ...ctx })
    : await svc.rpc("_integration_secret_clear", { p_key: key, p_name: name, ...ctx });
  value = "";
  if (error) {
    console.error(`integration-secrets: ${action} ${key}/${name} failed`, error.code ?? "");
    const bad = error.code === "22023" || error.code === "42501";
    return json(bad ? 400 : 500, { error: bad ? "rejected" : "store failed" });
  }
  console.log(`integration-secrets: ${who.user.id} ${action} ${key}/${name}`);
  return json(200, data);
});
