// ai-chat: course AI assistant chat for SUBSCRIBED LEARNERS and an admin PLAYGROUND (AI Assistant Management, phase 3).
//
// Request: POST, JSON body <= 48 KB, headers Authorization: Bearer <user access token>, apikey: <publishable key>
//   { "course_id"?: "capm", "assistant_id"?: "<uuid>", "conversation_id"?: "<uuid>", "message": "...",
//     "mode"?: "learner" | "playground",
//     "playground"?: { "instructions"?: "draft"|"published"|"override", "instructions_override"?: "...", "model_override"?: "..." } }
// Response 200: { ok:true, conversation_id, message_id, user_message_id, answer, answer_status, sources:[{n,title,page,lecture}],
//                 usage:{input_tokens, output_tokens, latency_ms}, limits:{used_day, daily_limit} }
//   playground adds: model, instructions:{kind, version}, retrieval:{results[], eligible_chunks, latency_ms, min_similarity},
//                    timing:{embed, retrieve, generate, total}
// Errors (JSON {ok:false, error_code, message?}):
//   400 invalid_json|invalid_message|message_too_long|invalid_input · 401 unauthorized · 403 not_subscribed|assistant_unavailable|
//   account_inactive|playground_admin_only|forbidden · 404 conversation_not_found · 405 · 413 · 429 rate_limited|budget_exceeded
//   (retry_after) · 502 provider_error (+ detail code for admins) · 503 not_configured|key_missing
//
// Flow: verify user JWT (auth.getUser) -> mode checks (playground = is_admin, overrides only there) -> _ai_chat_access
// (server-side subscription rule: active account + active subscription scope full|exams for the course, active assistant
// with PUBLISHED instructions; admins always) -> _ai_chat_context (instructions / settings / provider / last 6 turns of the
// caller's OWN conversation) -> _ai_chat_begin (per-user lock + limits + store user message) -> query embedding
// (RETRIEVAL_QUERY, embedding model from provider settings) -> _ai_retrieve (course resolved from the assistant inside SQL)
// -> answer policy (owner decision): comprehensive professional answers; the retrieved excerpts are the primary basis, accurate
// general professional knowledge enriches the answer without ever contradicting an excerpt, and the learner is NEVER told whether
// anything is inside or outside the course. By default the model is ALWAYS called, also when nothing relevant was retrieved
// (no excerpts block; the row is then stored as no_source WITH the real answer, so admins can see no source backed it).
// Only in STRICT mode (administrator turned "allow general knowledge" OFF) with nothing relevant retrieved is the standard
// neutral reply returned WITHOUT a model call.
// -> Gemini generateContent (key ONLY in x-goog-api-key header, timeout, one retry on 429/5xx) -> parse (markers, valid
// citations only) -> _ai_chat_record (messages, sources, real usageMetadata tokens, cost via price table, unanswered rows,
// system log on errors).
// Never logged: the key, prompts, learner text, answers. Logs carry only ids, codes and timings.
// Env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY; optional ALLOWED_ORIGINS, GEMINI_API_KEY, AI_MIN_SIMILARITY.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as L from "./lib.ts";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MAX_BODY = 48 * 1024;
const GEN_TIMEOUT_MS = 45000;
const EMBED_TIMEOUT_MS = 20000;
const RETRIEVE_LIMIT = 6;
const MIN_SIM = Number(env("AI_MIN_SIMILARITY")) > 0 ? Number(env("AI_MIN_SIMILARITY")) : 0.55;
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = env("ALLOWED_ORIGINS") ? env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODEL_RE = /^[A-Za-z0-9._:-]{1,80}$/;
const COURSE_RE = /^[A-Za-z0-9_-]{1,64}$/;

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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url: string, key: string, body: unknown, timeoutMs: number): Promise<{ res: Response | null; j: any; err?: string }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body), signal: ctl.signal });
    let j: any = null; try { j = await res.json(); } catch { /* non-JSON */ }
    return { res, j };
  } catch (e) {
    return { res: null, j: null, err: (e as Error)?.name === "AbortError" ? "timeout" : "network_error" };
  } finally { clearTimeout(t); }
}

async function embedQuery(model: string, key: string, text: string): Promise<number[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { res, j, err } = await fetchJson(url, key, { model: `models/${model}`, content: { parts: [{ text }] }, taskType: "RETRIEVAL_QUERY", outputDimensionality: 768 }, EMBED_TIMEOUT_MS);
    if (res && res.ok) {
      const v = Array.isArray(j?.embedding?.values) ? j.embedding.values.map(Number) : [];
      if (v.length !== 768) throw new L.ChatError("bad_embedding", "embedding has wrong dimensions", 502);
      let s = 0; for (const x of v) s += x * x; const n = Math.sqrt(s) || 1;
      return v.map((x: number) => Math.round((x / n) * 1e6) / 1e6);
    }
    const code = res ? L.genErrorCode(res.status, String(j?.error?.status ?? "") + " " + String(j?.error?.message ?? "")) : (err ?? "network_error");
    if (attempt === 0 && (!res || L.retryable(res.status))) { await sleep(800); continue; }
    throw new L.ChatError(code, "embedding failed", 502);
  }
  throw new L.ChatError("upstream_unavailable", "embedding failed", 502);
}

async function generate(model: string, key: string, prompt: L.Prompt, gen: Record<string, unknown>, maxOut: number) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const generationConfig: Record<string, unknown> = { maxOutputTokens: maxOut, temperature: typeof gen.temperature === "number" ? gen.temperature : 0.3 };
  if (typeof gen.top_p === "number") generationConfig.topP = gen.top_p;
  if (typeof gen.top_k === "number") generationConfig.topK = gen.top_k;
  if (/2\.5/.test(model) && /flash/i.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };
  const body = { systemInstruction: prompt.systemInstruction, contents: prompt.contents, generationConfig };
  let last = { code: "upstream_unavailable", http: 0 };
  for (let attempt = 0; attempt < 2; attempt++) {
    const { res, j, err } = await fetchJson(url, key, body, GEN_TIMEOUT_MS);
    if (res && res.ok) return j;
    last = { code: res ? L.genErrorCode(res.status, String(j?.error?.status ?? "") + " " + String(j?.error?.message ?? "")) : (err ?? "network_error"), http: res?.status ?? 0 };
    if (attempt === 0 && (!res || L.retryable(res.status)) && last.code !== "quota_exceeded") {
      const ra = Number(res?.headers.get("retry-after"));
      await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 4000) : 1200);
      continue;
    }
    break;
  }
  throw new L.ChatError(last.code, "generation failed", 502);
}

Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json(405, { ok: false, error_code: "method_not_allowed" });

  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) { console.error("ai-chat: missing SUPABASE_* env"); return json(503, { ok: false, error_code: "not_configured" }); }

  // ---- 1. signed-in user (own JWT)
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  if (!m) return json(401, { ok: false, error_code: "unauthorized" });
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${m[1]}` } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data: who, error: whoErr } = await asCaller.auth.getUser(m[1]);
  if (whoErr || !who?.user) return json(401, { ok: false, error_code: "unauthorized" });
  const uid = who.user.id;

  // ---- 2. input
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY) return json(413, { ok: false, error_code: "payload_too_large" });
  let p: Record<string, any>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(413, { ok: false, error_code: "payload_too_large" });
    p = JSON.parse(raw || "{}");
    if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("bad");
  } catch { return json(400, { ok: false, error_code: "invalid_json" }); }
  for (const k of Object.keys(p)) if (!["course_id", "assistant_id", "conversation_id", "message", "mode", "playground"].includes(k)) return json(400, { ok: false, error_code: "invalid_input", field: k });
  const mode = p.mode === undefined ? "learner" : p.mode;
  if (mode !== "learner" && mode !== "playground") return json(400, { ok: false, error_code: "invalid_input", field: "mode" });
  if (p.course_id !== undefined && (typeof p.course_id !== "string" || !COURSE_RE.test(p.course_id))) return json(400, { ok: false, error_code: "invalid_input", field: "course_id" });
  if (p.assistant_id !== undefined && (typeof p.assistant_id !== "string" || !UUID_RE.test(p.assistant_id))) return json(400, { ok: false, error_code: "invalid_input", field: "assistant_id" });
  if (p.conversation_id != null && (typeof p.conversation_id !== "string" || !UUID_RE.test(p.conversation_id))) return json(400, { ok: false, error_code: "invalid_input", field: "conversation_id" });
  if (!p.course_id && !p.assistant_id) return json(400, { ok: false, error_code: "invalid_input", field: "course_id" });
  let question: string;
  try { question = L.sanitizeMessage(p.message); } catch (e) { const ce = e as L.ChatError; return json(400, { ok: false, error_code: ce.code ?? "invalid_message" }); }

  // ---- 3. playground = admins only; overrides never for non-admins
  const { data: isAdmin } = await asCaller.rpc("is_admin");
  if (mode === "playground" && isAdmin !== true) return json(403, { ok: false, error_code: "playground_admin_only" });
  if (p.playground !== undefined && (mode !== "playground" || isAdmin !== true)) return json(403, { ok: false, error_code: "forbidden" });
  const pg = (p.playground && typeof p.playground === "object" && !Array.isArray(p.playground)) ? p.playground : {};
  for (const k of Object.keys(pg)) if (!["instructions", "instructions_override", "model_override"].includes(k)) return json(400, { ok: false, error_code: "invalid_input", field: "playground." + k });
  const instrSrc = mode === "playground" ? (pg.instructions ?? "draft") : "published";
  if (!["draft", "published", "override"].includes(instrSrc)) return json(400, { ok: false, error_code: "invalid_input", field: "playground.instructions" });
  if (instrSrc === "override" && (typeof pg.instructions_override !== "string" || pg.instructions_override.length > 20000)) return json(400, { ok: false, error_code: "invalid_input", field: "playground.instructions_override" });
  if (pg.model_override !== undefined && (typeof pg.model_override !== "string" || !MODEL_RE.test(pg.model_override))) return json(400, { ok: false, error_code: "invalid_input", field: "playground.model_override" });

  const svc = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

  // ---- 4. server-side access rule
  const { data: acc, error: accErr } = await svc.rpc("_ai_chat_access", { p_user: uid, p_course: p.course_id ?? null, p_assistant: p.assistant_id ?? null });
  if (accErr || !acc) { console.error("ai-chat: access rpc", accErr?.code ?? ""); return json(500, { ok: false, error_code: "server_error" }); }
  if (!acc.allowed) {
    const r = String(acc.reason || "assistant_unavailable");
    return json(403, { ok: false, error_code: r === "no_user" ? "unauthorized" : r === "assistant_mismatch" ? "assistant_unavailable" : r });
  }
  const assistantId: string = acc.assistant_id;

  // ---- 5. context (own conversation only)
  const { data: ctx, error: ctxErr } = await svc.rpc("_ai_chat_context", {
    p_assistant: assistantId, p_user: uid, p_conversation: p.conversation_id ?? null, p_mode: mode,
    p_source: mode === "playground" && instrSrc === "draft" ? "draft" : "published",
  });
  if (ctxErr || !ctx) { console.error("ai-chat: context rpc", ctxErr?.code ?? ""); return json(500, { ok: false, error_code: "server_error" }); }
  if (!ctx.ok) return json(ctx.code === "conversation_not_found" ? 404 : 403, { ok: false, error_code: ctx.code });
  const A = ctx.assistant, P = ctx.provider, S: L.Settings = ctx.settings || {};
  if (mode === "learner" && ctx.instructions?.kind !== "published") return json(403, { ok: false, error_code: "assistant_unavailable" });
  if (A.provider !== "google" || !P.supported || (mode === "learner" && !P.enabled)) return json(403, { ok: false, error_code: "assistant_unavailable", ...(isAdmin === true ? { detail: "provider_disabled" } : {}) });
  let model: string = A.model;
  if (mode === "playground" && pg.model_override) {
    if (!(P.chat_models || []).includes(pg.model_override)) return json(400, { ok: false, error_code: "invalid_input", field: "playground.model_override", message: "not a chat model of the provider" });
    model = pg.model_override;
  }
  const embedModel: string = typeof P.embedding_model === "string" && MODEL_RE.test(P.embedding_model) ? P.embedding_model : "";
  const instructions = instrSrc === "override" ? String(pg.instructions_override) : String(ctx.instructions?.text ?? "");
  const instrInfo = { kind: instrSrc === "override" ? "override" : ctx.instructions?.kind, version: instrSrc === "override" ? null : ctx.instructions?.version ?? null };

  // ---- 6. key
  let key = "";
  const { data: vk } = await svc.rpc("_integration_secret_get", { p_key: "ai", p_name: "api_key" });
  if (typeof vk === "string" && vk.trim()) key = vk.trim(); else if (env("GEMINI_API_KEY")) key = env("GEMINI_API_KEY");
  if (!key) { console.error("ai-chat: no api key"); return json(503, { ok: false, error_code: "provider_error", ...(isAdmin === true ? { detail: "key_missing" } : {}) }); }

  // ---- 7. begin (limits + user message), atomically per user
  const { data: bg, error: bgErr } = await svc.rpc("_ai_chat_begin", { p_user: uid, p_assistant: assistantId, p_conversation: p.conversation_id ?? null, p_mode: mode, p_message: question });
  if (bgErr || !bg) { console.error("ai-chat: begin rpc", bgErr?.code ?? ""); return json(500, { ok: false, error_code: "server_error" }); }
  if (!bg.ok) {
    if (bg.code === "rate_limited" || bg.code === "budget_exceeded") return json(429, { ok: false, error_code: bg.code, scope: bg.scope, retry_after: bg.retry_after ?? null });
    return json(bg.code === "conversation_not_found" ? 404 : 400, { ok: false, error_code: bg.code });
  }
  const convId: string = bg.conversation_id, userMsgId: string = bg.message_id;
  const lang = L.replyLang(A.language, S, question);
  const t0 = Date.now();
  const timing: Record<string, number> = {};
  const record = async (o: Record<string, unknown>) => {
    const { data, error } = await svc.rpc("_ai_chat_record", { p: { conversation_id: convId, user_message_id: userMsgId, user_id: uid, instruction_version: instrInfo.version, ...o } });
    if (error) console.error("ai-chat: record rpc", error.code ?? "");
    return data?.message_id ?? null;
  };
  const fail = async (ce: L.ChatError, providerCalled: boolean) => {
    const lat = Date.now() - t0;
    const answer = lang === "ar" ? "تعذّر الحصول على إجابة الآن. حاول مرة أخرى بعد قليل." : "Could not get an answer right now. Please try again shortly.";
    const mid = await record({ answer, answer_status: "error", error_code: ce.code, model, latency_ms: lat, provider_called: providerCalled, provider_ok: false, error_message: ce.code });
    console.log(`ai-chat: conv=${convId} status=error code=${ce.code} ${lat}ms`);
    const busy = ce.code === "rate_limited_upstream" || ce.code === "quota_exceeded" || ce.code === "upstream_unavailable" || ce.code === "timeout";
    return json(502, { ok: false, error_code: busy ? "provider_busy" : "provider_error", conversation_id: convId, message_id: mid, user_message_id: userMsgId, ...(isAdmin === true ? { detail: ce.code } : {}) });
  };

  // ---- 8. retrieval (course isolation is enforced inside _ai_retrieve)
  let excerpts: L.Excerpt[] = [], eligible = 0;
  let rawResults: L.Excerpt[] = [];
  if (embedModel) {
    let vec: number[];
    const te = Date.now();
    try { vec = await embedQuery(embedModel, key, question); }
    catch (e) {
      await svc.rpc("_ai_log_usage", { p: { provider: "google", model: embedModel, kind: "embed", ok: false, tokens_estimated: true, latency_ms: Date.now() - te, error_code: (e as L.ChatError).code ?? "embed_failed", assistant_id: assistantId, user_id: uid } });
      return await fail(e instanceof L.ChatError ? e : new L.ChatError("embed_failed", "embedding failed", 502), false);
    }
    timing.embed = Date.now() - te;
    await svc.rpc("_ai_log_usage", { p: { provider: "google", model: embedModel, kind: "embed", ok: true, input_tokens: Math.max(1, Math.ceil(question.length / 3.5)), tokens_estimated: true, latency_ms: timing.embed, assistant_id: assistantId, user_id: uid } });
    const tr = Date.now();
    const { data: rr, error: rErr } = await svc.rpc("_ai_retrieve", { p_assistant_id: assistantId, p_query_embedding: "[" + vec.join(",") + "]", p_query_text: question.slice(0, 2000), p_limit: RETRIEVE_LIMIT, p_embedding_model: embedModel, p_course: A.course_id });
    timing.retrieve = Date.now() - tr;
    if (rErr) { console.error("ai-chat: retrieve rpc", rErr.code ?? ""); return await fail(new L.ChatError("retrieval_failed", "retrieval failed", 500), false); }
    rawResults = (rr?.results ?? []) as L.Excerpt[];
    eligible = Number(rr?.eligible_chunks ?? 0);
    excerpts = L.relevant(rawResults, MIN_SIM);
  }
  const allowGeneral = L.generalKnowledgeAllowed(S);   // default ON; false only when the administrator turned it off (strict mode)
  const showSources = S.show_sources !== false;
  const srcOf = (e: L.Excerpt, n: number) => ({ n, chunk_id: e.chunk_id ?? null, source_id: e.source_id ?? null, title: e.source_title || e.file_name || null, page: e.page ?? null, lecture: e.lecture_title ?? null, score: e.score ?? null, similarity: e.similarity ?? null });
  const pgExtra = () => mode !== "playground" ? {} : {
    model, embedding_model: embedModel || null, instructions: instrInfo,
    retrieval: { eligible_chunks: eligible, min_similarity: MIN_SIM, used: excerpts.length,
      results: rawResults.map((r) => ({ title: r.source_title || r.file_name, page: r.page ?? null, lecture: r.lecture_title ?? null, score: r.score ?? null, similarity: r.similarity ?? null, vector_rank: r.vector_rank ?? null, lexical_rank: r.lexical_rank ?? null, used: excerpts.includes(r), preview: String(r.content ?? "").slice(0, 400) })) },
    timing: { ...timing, total: Date.now() - t0 },
  };

  // ---- 9. STRICT mode only (general knowledge turned off) + nothing relevant -> standard neutral reply, no model call.
  //         Default mode never short-circuits: the model is called below, with or without excerpts.
  if (L.answerRoute({ excerptCount: excerpts.length, allowGeneral }) === "neutral_reply") {
    const answer = L.notFoundReply(lang);
    const mid = await record({ answer, answer_status: "no_source", model: null, latency_ms: Date.now() - t0, retrieved_count: 0, provider_called: false, unanswered_reason: "no_source" });
    console.log(`ai-chat: conv=${convId} status=no_source route=neutral eligible=${eligible} ${Date.now() - t0}ms`);
    return json(200, { ok: true, conversation_id: convId, message_id: mid, user_message_id: userMsgId, answer, answer_status: "no_source", sources: [], usage: { input_tokens: 0, output_tokens: 0, latency_ms: Date.now() - t0 }, limits: bg.limits, ...pgExtra() });
  }

  // ---- 10. generate (same fixed policy whether or not excerpts were found)
  const prompt = L.buildPrompt({ courseTitle: (lang === "ar" ? ctx.course?.title_ar || ctx.course?.title_en : ctx.course?.title_en || ctx.course?.title_ar) || A.course_id, lang, settings: S, teachingStyle: A.teaching_style, adminInstructions: instructions, excerpts, history: ctx.history || [], question });
  const maxOut = L.outputTokens(A.max_output_tokens, Number((P.generation || {}).max_output_tokens), S.answer_length);
  const tg = Date.now();
  let j: any;
  try { j = await generate(model, key, prompt, P.generation || {}, maxOut); }
  catch (e) { timing.generate = Date.now() - tg; return await fail(e instanceof L.ChatError ? e : new L.ChatError("generation_failed", "generation failed", 502), true); }
  timing.generate = Date.now() - tg;
  const parsed = L.parseAnswer(j, excerpts.length, lang, key);
  key = "";
  const lat = Date.now() - t0;
  const cited = parsed.status === "answered" ? parsed.cited : [];
  const sources = cited.map((n) => srcOf(excerpts[n - 1], n));
  const top = Math.max(0, ...excerpts.map((e) => Number(e.similarity) || 0));
  // stored status + admin analytics reason (internal only, never shown to the learner): a real answer without any retrieved
  // excerpt is stored as no_source (answer text kept), weak retrieval as low_confidence
  const outcome = L.classifyOutcome({ parsed: parsed.status, excerptCount: excerpts.length, topSimilarity: top, lexicalHit: excerpts.some((e) => e.lexical_rank != null), minSim: MIN_SIM });
  const status = outcome.status, unanswered = outcome.unanswered;
  const answer = parsed.status === "filtered" ? (lang === "ar" ? "لا يمكنني تقديم إجابة على هذا السؤال." : "I can't provide an answer to this question.")
    : parsed.status === "error" ? (lang === "ar" ? "تعذّر الحصول على إجابة كاملة. حاول إعادة صياغة السؤال." : "Could not produce a complete answer. Try rephrasing the question.")
    : parsed.text;
  const mid = await record({ answer, answer_status: status, error_code: parsed.code ?? null, model, input_tokens: parsed.tin ?? null, output_tokens: parsed.tout ?? null, latency_ms: lat, retrieved_count: excerpts.length, sources, provider_called: true, provider_ok: parsed.status !== "error", unanswered_reason: unanswered });
  console.log(`ai-chat: conv=${convId} status=${status} excerpts=${excerpts.length} cited=${cited.length} tin=${parsed.tin ?? "-"} tout=${parsed.tout ?? "-"} ${lat}ms`);
  return json(200, {
    ok: true, conversation_id: convId, message_id: mid, user_message_id: userMsgId, answer, answer_status: status,
    sources: showSources || mode === "playground" ? sources.map((s) => ({ n: s.n, title: s.title, page: s.page, lecture: s.lecture })) : [],
    usage: { input_tokens: parsed.tin ?? null, output_tokens: parsed.tout ?? null, latency_ms: lat }, limits: bg.limits, ...pgExtra(),
  });
});
