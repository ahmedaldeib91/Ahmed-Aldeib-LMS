// ai-test-connection: lets a signed-in ADMIN run a small, fixed connection test against an AI provider.
//
// Request:  POST, JSON body <= 2 KB, headers Authorization: Bearer <admin access token>, apikey: <publishable key>
//   { "provider": "google", "model": "gemini-2.5-flash" }      (model optional: provider default_model)
// Response: 200 { ok, provider, model, latency_ms, answer_preview?, tokens?{input,output}, cost?, priced?, key_source?,
//                 error_code?, message? }
//           ok:false is still HTTP 200 (the test ran; the provider/key failed). Error codes:
//             provider_not_connected · model_not_allowed · key_missing · auth_failed · quota_exceeded · rate_limited
//             model_not_found · bad_request · upstream_unavailable · timeout · network_error · empty_answer · too_many_tests
//           400 invalid input · 401 no/invalid session · 403 not admin · 405 wrong method · 413 too large · 503 not configured
//
// Security:
//   * verify_jwt = true at the gateway AND an in-code check with the caller's own JWT (auth.getUser + rpc is_admin).
//   * Key: service-role rpc _integration_secret_get('ai','api_key') (Vault `integration:ai:api_key`, set through the
//     integration-secrets function), then env GEMINI_API_KEY (Google only). The key is sent ONLY in the
//     x-goog-api-key header (never in the URL), and is never logged, returned or stored.
//   * The prompt is fixed; no caller text reaches the provider. Upstream error bodies are not returned (only a code
//     and a short sanitized status message).
//   * Records the result through service-role RPCs _ai_provider_record_test (provider row + ai_system_logs) and
//     _ai_log_usage (ai_usage_logs, kind 'test', cost from the admin-entered price effective now, else unpriced).
//   * At most 6 tests per provider per minute (counted from ai_usage_logs).
// Env (provided by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY. Optional ALLOWED_ORIGINS, GEMINI_API_KEY.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MAX_BODY = 2 * 1024;
const TIMEOUT_MS = 20000;
const MAX_TESTS_PER_MIN = 6;
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = env("ALLOWED_ORIGINS") ? env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const PROVIDERS = new Set(["google", "openai", "anthropic"]);
const MODEL_RE = /^[A-Za-z0-9._:-]{1,80}$/;
const TEST_PROMPT = "This is an automated connection test. Reply with exactly one word: OK";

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

// Masks anything credential-like before it can reach a log, the DB or the response.
function scrub(s: string, key?: string): string {
  let out = String(s ?? "");
  if (key && key.length >= 8) out = out.split(key).join("[redacted]");
  return out
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]")
    .replace(/(sk|rk|pk)-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]*)?/g, "[redacted]")
    .replace(/([?&](key|api_key|apikey|token)=)[^&\s"]+/gi, "$1[redacted]")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .slice(0, 200);
}

type Outcome = {
  ok: boolean; error_code?: string; message?: string; http?: number; latency_ms: number;
  answer?: string; tin?: number; tout?: number;
};

async function callGemini(model: string, key: string, gen: Record<string, unknown>): Promise<Outcome> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const generationConfig: Record<string, unknown> = { temperature: 0, maxOutputTokens: 64 };
  // 2.5 Flash models think by default and would spend the tiny budget on thoughts; disable thinking for the test.
  if (/flash/i.test(model) && /2\.5/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };
  void gen; // provider generation settings are for chat (later phase); the test uses fixed, minimal settings
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const t0 = performance.now();
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: TEST_PROMPT }] }], generationConfig }),
      signal: ctl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    const latency_ms = Math.round(performance.now() - t0);
    const aborted = (e as Error)?.name === "AbortError";
    return { ok: false, latency_ms, error_code: aborted ? "timeout" : "network_error",
             message: aborted ? `no answer within ${TIMEOUT_MS / 1000}s` : "could not reach the provider" };
  }
  let j: any = null;
  try { j = await res.json(); } catch { /* non-JSON body */ }
  clearTimeout(timer);
  const latency_ms = Math.round(performance.now() - t0);
  const upstreamMsg = scrub(j?.error?.message ?? "", key);
  const upstreamStatus = String(j?.error?.status ?? "");
  if (!res.ok) {
    const s = res.status;
    let code = "bad_request";
    if (s === 401 || s === 403 || (s === 400 && /API_KEY_INVALID|API key not valid/i.test(upstreamStatus + " " + upstreamMsg))) code = "auth_failed";
    else if (s === 404) code = "model_not_found";
    else if (s === 429) code = /quota|RESOURCE_EXHAUSTED/i.test(upstreamStatus + " " + upstreamMsg) ? "quota_exceeded" : "rate_limited";
    else if (s >= 500) code = "upstream_unavailable";
    return { ok: false, latency_ms, http: s, error_code: code, message: upstreamMsg || `HTTP ${s}` };
  }
  const parts = j?.candidates?.[0]?.content?.parts;
  const answer = Array.isArray(parts) ? parts.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("").trim() : "";
  const um = j?.usageMetadata ?? {};
  const tin = Number.isFinite(um.promptTokenCount) ? um.promptTokenCount : undefined;
  const outParts = [um.candidatesTokenCount, um.thoughtsTokenCount].filter((n) => Number.isFinite(n));
  const tout = outParts.length ? outParts.reduce((a: number, b: number) => a + b, 0) : undefined;
  if (!answer) {
    const why = scrub(String(j?.candidates?.[0]?.finishReason ?? j?.promptFeedback?.blockReason ?? "no text"), key);
    return { ok: false, latency_ms, http: res.status, error_code: "empty_answer", message: `provider returned no text (${why})`, tin, tout };
  }
  return { ok: true, latency_ms, http: res.status, answer: scrub(answer, key), tin, tout };
}

Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" } });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) {
    console.error("ai-test-connection: missing SUPABASE_* env");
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
    console.error("ai-test-connection: is_admin failed", admErr.code ?? "");
    return json(401, { error: "unauthorized" });
  }
  if (isAdmin !== true) return json(403, { error: "forbidden" });

  // ---- 2. input
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY) return json(413, { error: "payload too large" });
  let p: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(413, { error: "payload too large" });
    p = JSON.parse(raw || "{}");
    if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("bad");
  } catch {
    return json(400, { error: "invalid json" });
  }
  for (const k of Object.keys(p)) if (k !== "provider" && k !== "model") return json(400, { error: "unknown field", field: k });
  const provider = p.provider;
  if (typeof provider !== "string" || !PROVIDERS.has(provider)) return json(400, { error: "invalid provider" });
  if (p.model !== undefined && (typeof p.model !== "string" || !MODEL_RE.test(p.model))) return json(400, { error: "invalid model" });

  const svc = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const actor = who.user.id;
  const record = async (model: string | null, o: Outcome, logUsage: boolean) => {
    const r1 = await svc.rpc("_ai_provider_record_test", {
      p_provider: provider, p_model: model, p_ok: o.ok, p_latency_ms: o.latency_ms,
      p_error_code: o.error_code ?? null, p_error: o.message ?? null, p_http_status: o.http ?? null, p_actor: actor,
    });
    if (r1.error) console.error("ai-test-connection: record_test failed", r1.error.code ?? "");
    if (!logUsage) return null;
    const r2 = await svc.rpc("_ai_log_usage", {
      p: { provider, model, kind: "test", ok: o.ok, input_tokens: o.tin ?? null, output_tokens: o.tout ?? null,
           latency_ms: o.latency_ms, error_code: o.error_code ?? null, user_id: actor },
    });
    if (r2.error) { console.error("ai-test-connection: log_usage failed", r2.error.code ?? ""); return null; }
    return r2.data as { cost: number | null; priced: boolean } | null;
  };

  // ---- 3. provider config (non-secret) + capability checks
  const { data: cfg, error: cfgErr } = await svc.rpc("_ai_provider_runtime", { p_provider: provider });
  if (cfgErr || !cfg) {
    console.error("ai-test-connection: runtime config failed", cfgErr?.code ?? "");
    return json(503, { error: "provider config unavailable" });
  }
  if (!cfg.supported || provider !== "google") {
    const o: Outcome = { ok: false, latency_ms: 0, error_code: "provider_not_connected", message: `${provider} is not connected yet in this phase` };
    await record(null, o, false);
    return json(200, { ok: false, provider, model: null, latency_ms: 0, error_code: o.error_code, message: o.message });
  }
  if (Number(cfg.tests_last_minute ?? 0) >= MAX_TESTS_PER_MIN) {
    return json(200, { ok: false, provider, error_code: "too_many_tests", message: "too many tests in the last minute; wait and retry" });
  }
  const model = (typeof p.model === "string" ? p.model : cfg.default_model) as string | null;
  const models = Array.isArray(cfg.models) ? cfg.models : [];
  const entry = models.find((x: any) => x?.id === model);
  if (!model || !entry || entry.chat !== true) {
    const o: Outcome = { ok: false, latency_ms: 0, error_code: "model_not_allowed", message: "model is not a chat model in this provider's list" };
    await record(model && MODEL_RE.test(model) ? model : null, o, false);
    return json(200, { ok: false, provider, model, latency_ms: 0, error_code: o.error_code, message: o.message });
  }

  // ---- 4. key: Vault first, then env fallback (Google only)
  let key = "", key_source: "vault" | "env" | "none" = "none";
  const { data: vk, error: vkErr } = await svc.rpc("_integration_secret_get", { p_key: "ai", p_name: "api_key" });
  if (vkErr) console.error("ai-test-connection: secret read failed", vkErr.code ?? "");
  if (typeof vk === "string" && vk.trim()) { key = vk.trim(); key_source = "vault"; }
  else if (env("GEMINI_API_KEY")) { key = env("GEMINI_API_KEY"); key_source = "env"; }
  if (!key) {
    const o: Outcome = { ok: false, latency_ms: 0, error_code: "key_missing", message: "no API key: save one in AI settings (or set GEMINI_API_KEY)" };
    await record(model, o, false);
    return json(200, { ok: false, provider, model, latency_ms: 0, key_source, error_code: o.error_code, message: o.message });
  }

  // ---- 5. the test call
  const o = await callGemini(model, key, cfg.generation ?? {});
  key = "";
  const usage = await record(model, o, true);
  console.log(`ai-test-connection: ${actor} ${provider}/${model} ok=${o.ok} code=${o.error_code ?? "-"} ${o.latency_ms}ms`);
  return json(200, {
    ok: o.ok, provider, model, latency_ms: o.latency_ms, key_source,
    answer_preview: o.ok ? (o.answer ?? "").slice(0, 200) : undefined,
    tokens: o.tin !== undefined || o.tout !== undefined ? { input: o.tin ?? null, output: o.tout ?? null } : undefined,
    cost: usage?.cost ?? null, priced: usage?.priced ?? false,
    error_code: o.error_code, message: o.ok ? undefined : o.message, http_status: o.ok ? undefined : o.http,
  });
});
