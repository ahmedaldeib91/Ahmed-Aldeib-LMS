// platform-health: real server-side health probes for the admin "Platform Health Check" page.
//
// Request:  POST, headers Authorization: Bearer <admin access token>, apikey: <publishable key>
//   body (optional, <= 4 KB): { "checks": ["database","auth","storage","email","api","site","performance"],
//                               "send_test": false }
//   No body / no "checks" = run every check. "send_test": true additionally sends ONE test email through Brevo
//   to the configured sender address itself (never to anyone else).
// Response: 200 { ok, at, overall, results: [{ name, status, latency_ms, details, error? }] }
//   status is one of healthy | warning | critical | unknown. A check that could not actually be performed is
//   reported as "unknown" with the reason, never "healthy".
//           401 no/invalid session · 403 not admin · 400 bad body · 405 wrong method
//
// Checks:
//   database     rpc _health_db_probe() (service role; SECURITY DEFINER, PK index read, size, connections)
//   auth         GET /auth/v1/health and /auth/v1/settings (public settings: email provider, signup, autoconfirm)
//   storage      list buckets (service role), verify `lesson-files` exists and is private, then a round trip on a
//                tiny temporary object `_health/<uuid>.txt`: upload -> signed URL -> download -> compare -> delete.
//                The object is deleted in a finally block; a failed delete is reported as a warning with the path.
//   email        Brevo GET /v3/account (plan, credits), /v3/senders (sender active?), /v3/senders/domains
//                (domain authenticated?). Key and sender are resolved EXACTLY like send-email (settings()):
//                  API key  Vault `integration:brevo:api_key` (RPC _integration_secret_get), else env BREVO_API_KEY.
//                  sender   integrations.config of `brevo` (RPC _integration_brevo_config: sender_email, sender_name,
//                           reply_to_email, each used only if valid), else env BREVO_SENDER_EMAIL / BREVO_SENDER_NAME,
//                           else send-email's defaults.
//                details report the source used: key_source vault|env|none, sender_source and sender_name_source
//                config|env|default, reply_to_source config|none. The on/off switch (integrations.enabled) is enforced
//                by send-email only; this check does not read it, and send_test goes straight to Brevo.
//   api          GET /rest/v1/ (anon key) and GET /functions/v1/send-email (expects 405: reachable, no side effect)
//   site         GET https://ahmedaldeib.ly/ (status, latency)
//   performance  latency summary of the probes above
// Results are recorded with the service-role-only RPC _integration_record_event (integration_events rows and
// integrations.last_* for `supabase` and `brevo`). No secret is ever returned or logged.
// Env (provided by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
// Optional: BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME, SITE_URL, ALLOWED_ORIGINS.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = env("ALLOWED_ORIGINS") ? env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const SEND_EMAIL_DEFAULT_SENDER = "ahmedaldeib2024@gmail.com"; // send-email's DEFAULT_SENDER_EMAIL
const SEND_EMAIL_DEFAULT_NAME = "Ahmed Aldeib"; // send-email's DEFAULT_SENDER_NAME
const EMAIL_RE = /^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/; // same as send-email
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max); // same as send-email
const SITE_URL = (env("SITE_URL") || "https://ahmedaldeib.ly").replace(/\/+$/, "");
const ALL = ["database", "auth", "storage", "email", "api", "site", "performance"] as const;
type CheckName = typeof ALL[number];
type Status = "healthy" | "warning" | "critical" | "unknown";
interface Result { name: CheckName; status: Status; latency_ms: number | null; details: Record<string, unknown>; error?: string }

const RANK: Record<Status, number> = { healthy: 0, unknown: 1, warning: 2, critical: 3 };
const worst = (a: Status[]): Status => a.reduce<Status>((w, s) => (RANK[s] > RANK[w] ? s : w), "healthy");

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

const msSince = (t0: number) => Math.round(performance.now() - t0);
const errMsg = (e: unknown) => String((e as Error)?.message ?? e).replace(/[\u0000-\u001f]+/g, " ").slice(0, 300);

async function timedFetch(url: string, init: RequestInit = {}, timeout = 8000) {
  const t0 = performance.now();
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
  return { res, ms: msSince(t0) };
}

// ------------------------------------------------------------------ checks
async function checkDatabase(svc: SupabaseClient): Promise<Result> {
  const t0 = performance.now();
  const { data, error } = await svc.rpc("_health_db_probe");
  const ms = msSince(t0);
  if (error || !data?.ok) return { name: "database", status: "critical", latency_ms: ms, details: {}, error: error?.message ?? "probe failed" };
  const conn = Number(data.connections), max = Number(data.max_connections);
  const connPct = max > 0 ? Math.round((conn / max) * 100) : null;
  const status: Status = ms > 1500 || (connPct !== null && connPct >= 85) ? "warning" : "healthy";
  return {
    name: "database", status, latency_ms: ms,
    details: { probe_ms: data.probe_ms, db_size_bytes: data.db_size_bytes, server_version: data.server_version,
               connections: conn, max_connections: max, connections_pct: connPct },
  };
}

async function checkAuth(url: string, anon: string): Promise<Result> {
  const headers = { apikey: anon, Authorization: `Bearer ${anon}` };
  try {
    const h = await timedFetch(`${url}/auth/v1/health`, { headers });
    await h.res.body?.cancel();
    if (!h.res.ok) return { name: "auth", status: "critical", latency_ms: h.ms, details: { health_status: h.res.status }, error: `health ${h.res.status}` };
    const s = await timedFetch(`${url}/auth/v1/settings`, { headers });
    let st: Record<string, unknown> = {};
    try { st = await s.res.json(); } catch { /* ignore */ }
    const ext = (st.external ?? {}) as Record<string, unknown>;
    const details: Record<string, unknown> = {
      health_status: h.res.status,
      settings_status: s.res.status,
      email_provider_enabled: ext.email ?? null,
      signup_disabled: st.disable_signup ?? null,
      mailer_autoconfirm: st.mailer_autoconfirm ?? null,
      phone_autoconfirm: st.phone_autoconfirm ?? null,
      sms_provider: st.sms_provider ?? null,
      external_providers_enabled: Object.entries(ext).filter(([k, v]) => v === true && k !== "email").map(([k]) => k),
      captcha: "captcha" in st ? st.captcha : "unknown (not exposed by /auth/v1/settings)",
    };
    const notes: string[] = [];
    if (st.mailer_autoconfirm === true) notes.push("email confirmation is OFF (mailer_autoconfirm=true)");
    if (st.disable_signup === false) notes.push("public sign-up is open");
    details.notes = notes;
    const status: Status = !s.res.ok ? "warning" : (h.ms > 2000 ? "warning" : "healthy");
    return { name: "auth", status, latency_ms: h.ms, details };
  } catch (e) {
    return { name: "auth", status: "critical", latency_ms: null, details: {}, error: errMsg(e) };
  }
}

async function checkStorage(url: string, service: string): Promise<Result> {
  const headers = { apikey: service, Authorization: `Bearer ${service}` };
  const details: Record<string, unknown> = {};
  let status: Status = "healthy";
  const t0 = performance.now();
  try {
    const b = await timedFetch(`${url}/storage/v1/bucket`, { headers });
    if (!b.res.ok) {
      await b.res.body?.cancel();
      return { name: "storage", status: "critical", latency_ms: b.ms, details: { list_status: b.res.status }, error: `list buckets ${b.res.status}` };
    }
    const buckets = (await b.res.json()) as Array<{ id: string; public: boolean }>;
    details.list_ms = b.ms;
    details.buckets = buckets.map((x) => ({ id: x.id, public: x.public }));
    const lf = buckets.find((x) => x.id === "lesson-files");
    details.lesson_files_exists = !!lf;
    details.lesson_files_private = lf ? lf.public === false : null;
    if (!lf) return { name: "storage", status: "critical", latency_ms: msSince(t0), details, error: "bucket lesson-files missing" };
    if (lf.public !== false) status = "critical";
  } catch (e) {
    return { name: "storage", status: "critical", latency_ms: msSince(t0), details, error: errMsg(e) };
  }

  // round trip on a temporary object (deleted in finally)
  const path = `_health/${crypto.randomUUID()}.txt`;
  const payload = `lms-health-${crypto.randomUUID()}`;
  let uploaded = false;
  try {
    const up = await timedFetch(`${url}/storage/v1/object/lesson-files/${path}`, {
      method: "POST", headers: { ...headers, "Content-Type": "text/plain", "x-upsert": "false" }, body: payload,
    });
    await up.res.body?.cancel();
    details.upload_ms = up.ms;
    if (!up.res.ok) throw new Error(`upload ${up.res.status}`);
    uploaded = true;
    const sg = await timedFetch(`${url}/storage/v1/object/sign/lesson-files/${path}`, {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 60 }),
    });
    details.sign_ms = sg.ms;
    if (!sg.res.ok) { await sg.res.body?.cancel(); throw new Error(`sign ${sg.res.status}`); }
    const signed = String(((await sg.res.json()) as { signedURL?: string }).signedURL ?? "");
    if (!signed) throw new Error("no signed URL returned");
    const dl = await timedFetch(`${url}/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`);
    details.download_ms = dl.ms;
    const got = dl.res.ok ? await dl.res.text() : (await dl.res.body?.cancel(), "");
    details.roundtrip_ok = dl.res.ok && got === payload;
    if (!details.roundtrip_ok) throw new Error(`signed download ${dl.res.status}${dl.res.ok ? " content mismatch" : ""}`);
  } catch (e) {
    status = "critical";
    details.roundtrip_ok = false;
    details.roundtrip_error = errMsg(e);
  } finally {
    if (uploaded) {
      try {
        const del = await timedFetch(`${url}/storage/v1/object/lesson-files`, {
          method: "DELETE", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [path] }),
        });
        await del.res.body?.cancel();
        details.cleanup_ok = del.res.ok;
        if (!del.res.ok) { details.leftover_object = path; if (status === "healthy") status = "warning"; }
      } catch (e) {
        details.cleanup_ok = false; details.leftover_object = path; details.cleanup_error = errMsg(e);
        if (status === "healthy") status = "warning";
      }
    }
  }
  return { name: "storage", status, latency_ms: msSince(t0), details, error: status === "critical" ? String(details.roundtrip_error ?? "storage failure") : undefined };
}

async function brevoKey(svc: SupabaseClient): Promise<{ key: string; source: "vault" | "env" | "none" }> {
  try {
    const { data } = await svc.rpc("_integration_secret_get", { p_key: "brevo", p_name: "api_key" });
    if (typeof data === "string" && data.length >= 8) return { key: data, source: "vault" };
  } catch { /* fall back to env */ }
  const k = env("BREVO_API_KEY");
  return k ? { key: k, source: "env" } : { key: "", source: "none" };
}

interface Sender {
  email: string; emailSource: "config" | "env" | "default";
  name: string; nameSource: "config" | "env" | "default";
  replyTo?: string; configError?: string;
}

// Same resolution as send-email's settings(): integrations.config of `brevo` (only values that pass the same checks),
// then env BREVO_SENDER_EMAIL / BREVO_SENDER_NAME, then send-email's defaults.
async function brevoSender(svc: SupabaseClient): Promise<Sender> {
  let cfg: Record<string, unknown> = {}, configError: string | undefined;
  try {
    const { data, error } = await svc.rpc("_integration_brevo_config");
    if (error) configError = errMsg(error);
    else if (data && typeof data === "object") cfg = data as Record<string, unknown>;
  } catch (e) { configError = errMsg(e); }
  const cfgEmail = typeof cfg.sender_email === "string" && EMAIL_RE.test(cfg.sender_email.trim()) ? cfg.sender_email.trim() : "";
  const cfgName = typeof cfg.sender_name === "string" ? clean(cfg.sender_name, 80) : "";
  const cfgReply = typeof cfg.reply_to_email === "string" && EMAIL_RE.test(cfg.reply_to_email.trim()) ? cfg.reply_to_email.trim() : "";
  const envEmail = env("BREVO_SENDER_EMAIL"), envName = env("BREVO_SENDER_NAME");
  return {
    email: cfgEmail || envEmail || SEND_EMAIL_DEFAULT_SENDER, emailSource: cfgEmail ? "config" : envEmail ? "env" : "default",
    name: cfgName || envName || SEND_EMAIL_DEFAULT_NAME, nameSource: cfgName ? "config" : envName ? "env" : "default",
    replyTo: cfgReply || undefined, configError,
  };
}

async function checkEmail(svc: SupabaseClient, sendTest: boolean): Promise<Result> {
  const [{ key, source }, sd] = await Promise.all([brevoKey(svc), brevoSender(svc)]);
  const sender = sd.email, senderName = sd.name;
  const notes: string[] = [];
  const details: Record<string, unknown> = {
    key_source: source,
    effective_sender: sender, sender_source: sd.emailSource,
    effective_sender_name: senderName, sender_name_source: sd.nameSource,
    reply_to: sd.replyTo ?? null, reply_to_source: sd.replyTo ? "config" : "none",
  };
  if (sd.configError) notes.push(`could not read the Brevo integration config (${sd.configError}); the sender shown is the env/default fallback`);
  if (!key) return { name: "email", status: "critical", latency_ms: null, details: { ...details, notes }, error: "no Brevo API key (Vault or BREVO_API_KEY)" };
  const headers = { "api-key": key, Accept: "application/json" };
  try {
    const a = await timedFetch("https://api.brevo.com/v3/account", { headers });
    if (!a.res.ok) {
      await a.res.body?.cancel();
      return { name: "email", status: "critical", latency_ms: a.ms, details: { ...details, account_status: a.res.status },
               error: a.res.status === 401 ? "Brevo rejected the API key (401)" : `Brevo account ${a.res.status}` };
    }
    const acc = (await a.res.json()) as { plan?: Array<{ type?: string; credits?: number; creditsType?: string }>; relay?: { enabled?: boolean } };
    const plan = (acc.plan ?? []).map((p) => ({ type: p.type, credits: p.credits, credits_type: p.creditsType }));
    details.plan = plan;
    details.relay_enabled = acc.relay?.enabled ?? null;
    let status: Status = a.ms > 3000 ? "warning" : "healthy";
    if (sd.configError) status = worst([status, "warning"]);
    if (plan.some((p) => typeof p.credits === "number" && p.credits < 50)) { status = "warning"; notes.push("low Brevo credits"); }

    try {
      const s = await timedFetch("https://api.brevo.com/v3/senders", { headers });
      if (s.res.ok) {
        const list = ((await s.res.json()) as { senders?: Array<{ email?: string; active?: boolean }> }).senders ?? [];
        const me = list.find((x) => (x.email ?? "").toLowerCase() === sender.toLowerCase());
        details.sender_registered = !!me;
        details.sender_active = me ? me.active === true : false;
        if (!me || me.active !== true) { status = worst([status, "warning"]); notes.push("effective sender is not an active Brevo sender"); }
      } else { await s.res.body?.cancel(); details.senders_status = s.res.status; notes.push("could not read Brevo senders"); }
    } catch (e) { details.senders_error = errMsg(e); }

    try {
      const d = await timedFetch("https://api.brevo.com/v3/senders/domains", { headers });
      if (d.res.ok) {
        const doms = ((await d.res.json()) as { domains?: Array<{ domain_name?: string; authenticated?: boolean; verified?: boolean }> }).domains ?? [];
        details.domains = doms.map((x) => ({ domain: x.domain_name, authenticated: x.authenticated ?? null, verified: x.verified ?? null }));
        const dom = sender.split("@")[1]?.toLowerCase() ?? "";
        const match = doms.find((x) => (x.domain_name ?? "").toLowerCase() === dom);
        details.sender_domain = dom;
        details.sender_domain_authenticated = match ? match.authenticated === true : null;
        if (match && match.authenticated !== true) { status = worst([status, "warning"]); notes.push(`domain ${dom} is not authenticated in Brevo`); }
        if (!match) notes.push(`sender domain ${dom} is not a Brevo domain (free-mail senders cannot be DKIM-authenticated)`);
      } else { await d.res.body?.cancel(); details.domains_status = d.res.status; notes.push("domains endpoint not permitted for this key"); }
    } catch (e) { details.domains_error = errMsg(e); }

    if (sendTest) {
      try {
        const t = await timedFetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            sender: { name: senderName, email: sender }, to: [{ email: sender }],
            ...(sd.replyTo ? { replyTo: { email: sd.replyTo } } : {}),
            subject: "[LMS health] test email", textContent: `Platform health check test email (${new Date().toISOString()}).`,
            tags: ["lms", "health"],
          }),
        }, 10000);
        await t.res.body?.cancel();
        details.send_test = { ok: t.res.ok, status: t.res.status, to: sender.replace(/^(.).*@/, "$1***@") };
        if (!t.res.ok) { status = worst([status, "warning"]); notes.push(`test email failed (${t.res.status})`); }
      } catch (e) { details.send_test = { ok: false, error: errMsg(e) }; status = worst([status, "warning"]); }
    }
    details.notes = notes;
    return { name: "email", status, latency_ms: a.ms, details };
  } catch (e) {
    return { name: "email", status: "critical", latency_ms: null, details, error: errMsg(e) };
  }
}

async function checkApi(url: string, anon: string): Promise<Result> {
  const details: Record<string, unknown> = {};
  let status: Status = "healthy";
  let ms: number | null = null;
  try {
    const r = await timedFetch(`${url}/rest/v1/`, { headers: { apikey: anon, Authorization: `Bearer ${anon}` } });
    await r.res.body?.cancel();
    ms = r.ms;
    details.rest_status = r.res.status; details.rest_ms = r.ms;
    if (r.res.status >= 500) status = "critical";
  } catch (e) { status = "critical"; details.rest_error = errMsg(e); }
  try {
    const f = await timedFetch(`${url}/functions/v1/send-email`, { method: "GET" });
    await f.res.body?.cancel();
    details.functions_status = f.res.status; details.functions_ms = f.ms;
    details.functions_reachable = f.res.status < 500;
    if (f.res.status >= 500) status = worst([status, "warning"]);
  } catch (e) { status = worst([status, "warning"]); details.functions_error = errMsg(e); }
  if (ms !== null && ms > 2000) status = worst([status, "warning"]);
  return { name: "api", status, latency_ms: ms, details, error: status === "critical" ? "REST API unreachable" : undefined };
}

async function checkSite(): Promise<Result> {
  try {
    const r = await timedFetch(`${SITE_URL}/`, { redirect: "follow", headers: { "User-Agent": "lms-platform-health/1.0" } }, 10000);
    await r.res.body?.cancel();
    const status: Status = r.res.status >= 500 ? "critical" : (!r.res.ok || r.ms > 3000) ? "warning" : "healthy";
    return { name: "site", status, latency_ms: r.ms, details: { url: SITE_URL + "/", http_status: r.res.status, final_url: r.res.url } };
  } catch (e) {
    return { name: "site", status: "critical", latency_ms: null, details: { url: SITE_URL + "/" }, error: errMsg(e) };
  }
}

function checkPerformance(results: Result[]): Result {
  const lat = results.filter((r) => r.latency_ms !== null).map((r) => ({ check: r.name, ms: r.latency_ms as number }));
  if (lat.length === 0) {
    return { name: "performance", status: "unknown", latency_ms: null, details: {}, error: "no other check measured a latency (run it together with other checks)" };
  }
  const max = Math.max(...lat.map((x) => x.ms));
  const avg = Math.round(lat.reduce((s, x) => s + x.ms, 0) / lat.length);
  const status: Status = max > 8000 ? "critical" : max > 2000 ? "warning" : "healthy";
  return { name: "performance", status, latency_ms: max, details: { latencies: lat, max_ms: max, avg_ms: avg, warn_over_ms: 2000 } };
}

// ------------------------------------------------------------------ handler
Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) {
    console.error("platform-health: missing SUPABASE_* env");
    return json(503, { error: "not configured" });
  }

  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  if (!m) return json(401, { error: "unauthorized" });
  const asCaller = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${m[1]}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: who, error: whoErr } = await asCaller.auth.getUser(m[1]);
  if (whoErr || !who?.user) return json(401, { error: "unauthorized" });
  const { data: isAdmin, error: admErr } = await asCaller.rpc("is_admin");
  if (admErr) return json(401, { error: "unauthorized" });
  if (isAdmin !== true) return json(403, { error: "forbidden" });

  let body: Record<string, unknown> = {};
  try {
    const raw = await req.text();
    if (raw.length > 4096) return json(413, { error: "payload too large" });
    if (raw.trim()) body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  } catch {
    return json(400, { error: "invalid json" });
  }
  for (const k of Object.keys(body)) if (k !== "checks" && k !== "send_test") return json(400, { error: "unknown field", field: k });
  let checks: CheckName[] = [...ALL];
  if (body.checks !== undefined) {
    if (!Array.isArray(body.checks) || body.checks.length === 0 || body.checks.some((c) => !(ALL as readonly string[]).includes(String(c)))) {
      return json(400, { error: "invalid checks", allowed: ALL });
    }
    checks = [...new Set(body.checks as CheckName[])];
  }
  const sendTest = body.send_test === true;

  const svc = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const run: Record<string, () => Promise<Result>> = {
    database: () => checkDatabase(svc),
    auth: () => checkAuth(url, anon),
    storage: () => checkStorage(url, service),
    email: () => checkEmail(svc, sendTest),
    api: () => checkApi(url, anon),
    site: () => checkSite(),
  };
  const settled = await Promise.all(checks.filter((c) => c !== "performance").map(async (c) => {
    try { return await run[c](); } catch (e) { return { name: c, status: "unknown", latency_ms: null, details: {}, error: errMsg(e) } as Result; }
  }));
  const results: Result[] = [...settled];
  if (checks.includes("performance")) results.push(checkPerformance(settled));

  // ---- record (never fails the response)
  const rec = async (key: string, kind: string, ok: boolean, ms: number | null, message: string, status: string | null, error: string | null, details: unknown) => {
    try {
      const { error: e } = await svc.rpc("_integration_record_event", {
        p_key: key, p_kind: kind, p_ok: ok, p_latency_ms: ms, p_message: message.slice(0, 1000),
        p_status: status, p_error: error, p_details: details,
      });
      if (e) console.error("platform-health: record failed", key, e.code ?? "");
    } catch { /* ignore */ }
  };
  const sb = results.filter((r) => ["database", "auth", "storage", "api"].includes(r.name));
  for (const r of sb) await rec("supabase", "health", r.status === "healthy", r.latency_ms, `${r.name}: ${r.status}${r.error ? " - " + r.error : ""}`, null, null, null);
  if (sb.length) {
    const agg = worst(sb.map((r) => r.status));
    const failing = sb.filter((r) => r.status !== "healthy").map((r) => `${r.name}: ${r.error ?? r.status}`).join("; ");
    await rec("supabase", "health", agg === "healthy", Math.max(0, ...sb.map((r) => r.latency_ms ?? 0)), `summary: ${agg}`, agg,
      failing || null, Object.fromEntries(sb.map((r) => [r.name, { status: r.status, latency_ms: r.latency_ms }])));
  }
  const em = results.find((r) => r.name === "email");
  if (em) {
    const d = em.details as Record<string, unknown>;
    await rec("brevo", sendTest ? "send_test" : "health", em.status === "healthy", em.latency_ms, `email: ${em.status}${em.error ? " - " + em.error : ""}`,
      em.status, em.error ?? null,
      { key_source: d.key_source, effective_sender: d.effective_sender, sender_source: d.sender_source, plan: d.plan, sender_active: d.sender_active,
        sender_domain_authenticated: d.sender_domain_authenticated, notes: d.notes });
  }

  const overall = worst(results.map((r) => r.status));
  console.log(`platform-health: ${who.user.id} ran ${checks.join(",")} -> ${overall}`);
  return json(200, { ok: true, at: new Date().toISOString(), overall, results });
});
