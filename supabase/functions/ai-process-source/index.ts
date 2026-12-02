// ai-process-source: knowledge-base worker for ADMINS (AI Assistant Management, phase 2).
//
// Request: POST, JSON body <= 4 KB, headers Authorization: Bearer <admin access token>, apikey: <publishable key>
//   { "action": "process", "source_id": "<uuid>" }     extract -> chunk -> embed -> index (pending|failed|updating source)
//   { "action": "reindex", "source_id": "<uuid>" }     ai_source_request_reindex (caller's JWT, audited) then process
//   { "action": "search", "assistant_id": "<uuid>", "query": "...", "limit"?: 1..20 }   admin retrieval test
//   { "action": "cleanup" }                            deletes storage objects of deleted/replaced uploads (queued jobs)
// Responses:
//   process/reindex: 202 { ok:true, status:"processing", source_id, embedding_model }   (work continues in the background;
//                    the UI polls ai_sources_list / ai_source_get)
//                    200 { ok:false, error_code, message }  provider_disabled | no_embedding_model | key_missing | too_many_requests
//                    200 { ok:false, error_code: already_processing | not_claimable, status }   404 source not found
//   search:          200 { ok:true, results[], eligible_chunks, other_model_chunks, course_id, embedding_model, latency_ms{embed,retrieve,total} }
//                    200 { ok:false, error_code, message }   (embedding failure, rate limit, key missing ...)
//   cleanup:         200 { ok:true, deleted, skipped, failed }
//   400 invalid input · 401 no/invalid session · 403 not admin · 404 assistant not found · 405 method · 413 too large · 503 not configured
//
// Pipeline (process): _ai_source_claim (atomic, claim token) -> download with the service role (bucket ai-knowledge or
// lesson-files) -> size + magic-byte check -> extract text (txt/md UTF-8; docx word/document.xml via fflate; pdf per page via
// unpdf; no text -> no_text_extracted, there is NO OCR) -> normalize -> chunk (~1000 chars, 150 overlap, max 600 chunks) ->
// Gemini batchEmbedContents (model = embed-capable model from ai_provider_configs, outputDimensionality 768, taskType
// RETRIEVAL_DOCUMENT; RETRIEVAL_QUERY for search) with retry/backoff on 429/5xx -> _ai_source_stage_chunks (batches) ->
// _ai_source_replace_chunks (one transaction) -> usage log (kind embed, tokens ESTIMATED) ; any failure -> _ai_source_fail
// with a sanitized reason (retry with "reindex").
//
// Security: verify_jwt=true + in-code admin check with the caller's JWT (auth.getUser + rpc is_admin). Key from Vault
// (_integration_secret_get('ai','api_key')) then env GEMINI_API_KEY, sent ONLY in the x-goog-api-key header; never logged,
// returned or stored. No document text or query text is logged. Per-admin limits: 10 process starts and 20 embedding calls
// per minute. Retrieval isolation is enforced in SQL (_ai_retrieve resolves the course from the assistant).
// Env (provided by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY. Optional ALLOWED_ORIGINS, GEMINI_API_KEY.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { unzipSync } from "npm:fflate@0.8.2";
import { extractText, getDocumentProxy } from "npm:unpdf@1.4.0";
import * as L from "./lib.ts";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MAX_BODY = 4 * 1024;
const EMBED_BATCH = 50;            // Gemini batchEmbedContents accepts up to 100 requests per call
const STAGE_BATCH = 100;
const CALL_TIMEOUT_MS = 30000;
const PIPELINE_BUDGET_MS = 130000; // stay below the edge wall-clock limit
const MAX_PROCESS_PER_MIN = 10;
const MAX_EMBEDS_PER_MIN = 20;
const DEFAULT_ORIGINS = ["https://ahmedaldeib.ly", "https://www.ahmedaldeib.ly"];
const ORIGINS = env("ALLOWED_ORIGINS") ? env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODEL_RE = /^[A-Za-z0-9._:-]{1,80}$/;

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

// ---------------------------------------------------------------- embeddings (Gemini)
async function embed(model: string, key: string, texts: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
  title: string | null, deadline: number): Promise<number[][]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`;
  const body = JSON.stringify({
    requests: texts.map((t) => ({
      model: `models/${model}`, content: { parts: [{ text: t }] }, taskType, outputDimensionality: L.EMBED_DIMS,
      ...(title && taskType === "RETRIEVAL_DOCUMENT" ? { title: title.slice(0, 200) } : {}),
    })),
  });
  let lastCode = "upstream_unavailable", lastMsg = "the provider did not answer";
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Date.now() > deadline) throw new L.KbError("timeout", "processing took too long; retry or split the file");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CALL_TIMEOUT_MS);
    let res: Response | null = null, j: any = null;
    try {
      res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body, signal: ctl.signal });
      try { j = await res.json(); } catch { /* non-JSON */ }
    } catch (e) {
      lastCode = (e as Error)?.name === "AbortError" ? "timeout" : "network_error";
      lastMsg = lastCode === "timeout" ? `no answer within ${CALL_TIMEOUT_MS / 1000}s` : "could not reach the provider";
    } finally {
      clearTimeout(timer);
    }
    if (res && res.ok) {
      const embs = Array.isArray(j?.embeddings) ? j.embeddings : [];
      if (embs.length !== texts.length) throw new L.KbError("bad_embedding", "the provider returned an unexpected number of embeddings");
      return embs.map((e: any) => {
        const v = Array.isArray(e?.values) ? e.values.map(Number) : [];
        if (v.length !== L.EMBED_DIMS) {
          throw new L.KbError("bad_dimensions", `embedding model "${model}" returned ${v.length} dimensions instead of ${L.EMBED_DIMS}; choose another embedding model in AI Settings`);
        }
        return L.l2normalize(v);
      });
    }
    if (res) {
      const upstream = L.scrub(String(j?.error?.status ?? "") + " " + String(j?.error?.message ?? ""), key);
      lastCode = L.embedErrorCode(res.status, upstream);
      lastMsg = lastCode === "model_not_found"
        ? `embedding model "${model}" is not available for embeddings at Google; change the embedding model in AI Settings (e.g. gemini-embedding-001)`
        : lastCode === "auth_failed" ? "the provider rejected the API key" : (upstream.trim() || `HTTP ${res.status}`);
      if (!L.retryable(res.status)) throw new L.KbError(lastCode, lastMsg);
      const ra = Number(res.headers.get("retry-after"));
      const wait = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 20000) : Math.min(1000 * 2 ** attempt, 16000) + Math.floor(Math.random() * 400);
      if (Date.now() + wait > deadline) break;
      await sleep(wait);
      continue;
    }
    await sleep(Math.min(1000 * 2 ** attempt, 8000));
  }
  throw new L.KbError(lastCode, lastMsg);
}

// ---------------------------------------------------------------- extraction
type Claim = {
  id: string; claim_token: string; kind: string; title: string; course_id: string; assistant_id: string | null;
  storage_bucket: string | null; storage_path: string | null; mime: string | null; body: string | null; question: string | null; answer: string | null;
};

async function extract(svc: SupabaseClient, c: Claim): Promise<{ pages: L.Page[]; pageCount: number | null }> {
  if (c.kind === "text") return { pages: [{ page: null, text: c.body ?? "" }], pageCount: null };
  if (c.kind === "qa") return { pages: [{ page: null, text: `السؤال: ${c.question ?? ""}\nالإجابة: ${c.answer ?? ""}` }], pageCount: null };
  if (!c.storage_bucket || !c.storage_path || !c.mime) throw new L.KbError("file_missing", "the source has no file");
  const { data, error } = await svc.storage.from(c.storage_bucket).download(c.storage_path);
  if (error || !data) throw new L.KbError("file_missing", "the file could not be read from storage (deleted or moved?)");
  if (data.size > L.MAX_FILE_BYTES) throw new L.KbError("file_too_large", "file larger than 10 MiB");
  const bytes = new Uint8Array(await data.arrayBuffer());
  const kind = L.sniff(bytes, c.mime);
  if (kind === "txt" || kind === "md") return { pages: [{ page: null, text: L.decodeUtf8(bytes) }], pageCount: null };
  if (kind === "docx") {
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" && f.originalSize <= 40 * 1024 * 1024 });
    } catch {
      throw new L.KbError("bad_document", "the DOCX file could not be opened (damaged zip)");
    }
    const xml = files["word/document.xml"];
    if (!xml) throw new L.KbError("bad_document", "word/document.xml is missing or too large in the DOCX file");
    return { pages: [{ page: null, text: L.docxXmlToText(new TextDecoder("utf-8").decode(xml)) }], pageCount: null };
  }
  // pdf
  let pdf: any;
  try { pdf = await getDocumentProxy(bytes); }
  catch { throw new L.KbError("bad_document", "the PDF could not be opened (damaged or password-protected)"); }
  const total = Number(pdf?.numPages ?? 0);
  if (total > L.MAX_PAGES) throw new L.KbError("too_many_pages", `the PDF has ${total} pages; the limit is ${L.MAX_PAGES} — split it`);
  let texts: string[];
  try {
    const r = await extractText(pdf, { mergePages: false });
    texts = Array.isArray(r?.text) ? r.text : [String(r?.text ?? "")];
  } catch {
    throw new L.KbError("bad_document", "text could not be read from the PDF");
  }
  return { pages: texts.map((t, i) => ({ page: i + 1, text: t ?? "" })), pageCount: total || texts.length };
}

// ---------------------------------------------------------------- pipeline
async function pipeline(svc: SupabaseClient, c: Claim, model: string, key: string, actor: string) {
  const t0 = Date.now(), deadline = t0 + PIPELINE_BUDGET_MS;
  let tokens = 0, embedCalls = 0, ok = false, code: string | null = null;
  try {
    const { pages, pageCount } = await extract(svc, c);
    const norm = pages.map((p) => ({ page: p.page, text: L.normalize(p.text) }));
    const full = norm.map((p) => p.text).join("\n\n");
    if (full.replace(/\s/g, "").length < 20) {
      throw new L.KbError("no_text_extracted", c.mime === "application/pdf"
        ? "no text could be extracted: the PDF is probably scanned images; OCR is not supported - upload a text PDF/DOCX or paste the text"
        : "the source contains no usable text");
    }
    const hash = await L.sha256Hex(full);
    const chunks = L.chunkPages(norm);
    if (!chunks.length) throw new L.KbError("no_text_extracted", "the source contains no usable text");
    if (chunks.length > L.MAX_CHUNKS) throw new L.KbError("too_many_chunks", `the text produces ${chunks.length} chunks; the limit is ${L.MAX_CHUNKS} - split the file`);
    let buffer: unknown[] = [];
    for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
      const batch = chunks.slice(i, i + EMBED_BATCH);
      const vecs = await embed(model, key, batch.map((x) => x.content), "RETRIEVAL_DOCUMENT", c.title, deadline);
      embedCalls++;
      tokens += batch.reduce((a, x) => a + x.token_estimate, 0);
      batch.forEach((x, k) => buffer.push({ ordinal: x.ordinal, page: x.page, content: x.content, token_estimate: x.token_estimate, embedding: vecs[k] }));
      if (buffer.length >= STAGE_BATCH && i + EMBED_BATCH < chunks.length) {
        const { error } = await svc.rpc("_ai_source_stage_chunks", { p_id: c.id, p_token: c.claim_token, p_chunks: buffer });
        if (error) throw new L.KbError(/claim lost/.test(error.message ?? "") ? "claim_lost" : "store_failed", "the chunks could not be stored");
        buffer = [];
      }
    }
    const { error } = await svc.rpc("_ai_source_replace_chunks", {
      p_id: c.id, p_token: c.claim_token, p_chunks: buffer, p_page_count: pageCount, p_content_hash: hash,
      p_embedding_model: model, p_char_count: full.length,
    });
    if (error) {
      const m = error.message ?? "";
      throw new L.KbError(/claim lost/.test(m) ? "claim_lost" : /not found/.test(m) ? "source_deleted" : "store_failed", "the index could not be saved");
    }
    ok = true;
  } catch (e) {
    const ke = e instanceof L.KbError ? e : new L.KbError("processing_failed", "unexpected processing error");
    code = ke.code;
    if (!(e instanceof L.KbError)) console.error("ai-process-source: unexpected", (e as Error)?.name ?? "error");
    const { error } = await svc.rpc("_ai_source_fail", { p_id: c.id, p_token: c.claim_token, p_code: ke.code, p_message: L.scrub(ke.message, key) });
    if (error) console.error("ai-process-source: fail rpc", error.code ?? "");
  } finally {
    if (embedCalls > 0 || (code && ["auth_failed", "model_not_found", "quota_exceeded", "rate_limited", "bad_dimensions", "upstream_unavailable", "timeout"].includes(code))) {
      const { error } = await svc.rpc("_ai_log_usage", {
        p: { provider: "google", model, kind: "embed", ok, input_tokens: tokens || null, tokens_estimated: true, latency_ms: Math.min(600000, Date.now() - t0),
             error_code: code, course_id: c.course_id, assistant_id: c.assistant_id, user_id: actor },
      });
      if (error) console.error("ai-process-source: log_usage", error.code ?? "");
    }
    console.log(`ai-process-source: source ${c.id} ok=${ok} code=${code ?? "-"} calls=${embedCalls} ${Date.now() - t0}ms`);
  }
}

// ---------------------------------------------------------------- HTTP
Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) { console.error("ai-process-source: missing SUPABASE_* env"); return json(503, { error: "not configured" }); }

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
  if (admErr) { console.error("ai-process-source: is_admin failed", admErr.code ?? ""); return json(401, { error: "unauthorized" }); }
  if (isAdmin !== true) return json(403, { error: "forbidden" });
  const actor = who.user.id;

  // ---- 2. input
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY) return json(413, { error: "payload too large" });
  let p: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(413, { error: "payload too large" });
    p = JSON.parse(raw || "{}");
    if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("bad");
  } catch { return json(400, { error: "invalid json" }); }
  const action = p.action;
  const allowed: Record<string, string[]> = { process: ["action", "source_id"], reindex: ["action", "source_id"], search: ["action", "assistant_id", "query", "limit"], cleanup: ["action"] };
  if (typeof action !== "string" || !allowed[action]) return json(400, { error: "invalid action" });
  for (const k of Object.keys(p)) if (!allowed[action].includes(k)) return json(400, { error: "unknown field", field: k });

  const svc = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

  // ---- cleanup of storage objects (no provider call)
  if (action === "cleanup") {
    const { data: jobs, error } = await svc.rpc("_ai_cleanup_claim", { p_limit: 50 });
    if (error) { console.error("ai-process-source: cleanup claim", error.code ?? ""); return json(500, { error: "cleanup failed" }); }
    let deleted = 0, skipped = 0, failed = 0;
    for (const j of (jobs ?? []) as { job_id: string; bucket: string; path: string; referenced: boolean }[]) {
      if (j.bucket !== "ai-knowledge" || j.referenced) { skipped++; await svc.rpc("_ai_cleanup_done", { p_job: j.job_id, p_ok: true, p_error: null }); continue; }
      const r = await svc.storage.from("ai-knowledge").remove([j.path]);
      if (r.error) { failed++; await svc.rpc("_ai_cleanup_done", { p_job: j.job_id, p_ok: false, p_error: "storage remove failed" }); }
      else { deleted++; await svc.rpc("_ai_cleanup_done", { p_job: j.job_id, p_ok: true, p_error: null }); }
    }
    return json(200, { ok: true, deleted, skipped, failed });
  }

  // ---- runtime (provider state, embedding model, per-admin counters) + key
  const { data: rt, error: rtErr } = await svc.rpc("_ai_kb_runtime", { p_actor: actor });
  if (rtErr || !rt) { console.error("ai-process-source: runtime", rtErr?.code ?? ""); return json(503, { error: "provider config unavailable" }); }
  if (!rt.supported || !rt.enabled) return json(200, { ok: false, error_code: "provider_disabled", message: "Google Gemini is disabled in AI Settings" });
  const model = typeof rt.embedding_model === "string" && MODEL_RE.test(rt.embedding_model) ? rt.embedding_model : "";
  if (!model) return json(200, { ok: false, error_code: "no_embedding_model", message: "no embedding model: mark one model as Embeddings in AI Settings (e.g. gemini-embedding-001)" });
  let key = "";
  const { data: vk, error: vkErr } = await svc.rpc("_integration_secret_get", { p_key: "ai", p_name: "api_key" });
  if (vkErr) console.error("ai-process-source: secret read failed", vkErr.code ?? "");
  if (typeof vk === "string" && vk.trim()) key = vk.trim(); else if (env("GEMINI_API_KEY")) key = env("GEMINI_API_KEY");
  if (!key) return json(200, { ok: false, error_code: "key_missing", message: "no API key: save one in AI Settings (or set GEMINI_API_KEY)" });

  // ---- search (admin retrieval test)
  if (action === "search") {
    const aid = p.assistant_id, q = typeof p.query === "string" ? p.query.trim() : "";
    if (typeof aid !== "string" || !UUID_RE.test(aid)) return json(400, { error: "invalid assistant_id" });
    if (q.length < 2 || q.length > 1000) return json(400, { error: "query must be 2..1000 characters" });
    const lim = p.limit === undefined ? 8 : Number(p.limit);
    if (!Number.isInteger(lim) || lim < 1 || lim > 20) return json(400, { error: "limit must be 1..20" });
    if (Number(rt.embeds_last_minute ?? 0) >= MAX_EMBEDS_PER_MIN) return json(200, { ok: false, error_code: "too_many_requests", message: "too many embedding calls in the last minute; wait and retry" });
    const t0 = Date.now();
    let vec: number[]; let code: string | null = null;
    try { vec = (await embed(model, key, [L.normalize(q)], "RETRIEVAL_QUERY", null, t0 + 40000))[0]; }
    catch (e) {
      const ke = e instanceof L.KbError ? e : new L.KbError("embedding_failed", "query embedding failed");
      code = ke.code;
      await svc.rpc("_ai_log_usage", { p: { provider: "google", model, kind: "embed", ok: false, tokens_estimated: true, latency_ms: Date.now() - t0, error_code: code, assistant_id: aid, user_id: actor } });
      key = "";
      return json(200, { ok: false, error_code: code, message: L.scrub(ke.message), embedding_model: model });
    }
    key = "";
    const tEmbed = Date.now() - t0;
    await svc.rpc("_ai_log_usage", { p: { provider: "google", model, kind: "embed", ok: true, input_tokens: L.estimateTokens(q), tokens_estimated: true, latency_ms: tEmbed, assistant_id: aid, user_id: actor } });
    const t1 = Date.now();
    const { data: r, error } = await svc.rpc("_ai_retrieve", {
      p_assistant_id: aid, p_query_embedding: "[" + vec.join(",") + "]", p_query_text: q, p_limit: lim, p_embedding_model: model,
    });
    if (error) {
      if (error.code === "P0002") return json(404, { error: "assistant not found" });
      console.error("ai-process-source: retrieve", error.code ?? "");
      return json(500, { error: "retrieval failed" });
    }
    const tRetrieve = Date.now() - t1;
    return json(200, { ok: true, embedding_model: model, searched: "approved_and_indexed_only", ...r, latency_ms: { embed: tEmbed, retrieve: tRetrieve, total: Date.now() - t0 } });
  }

  // ---- process / reindex
  const sid = p.source_id;
  if (typeof sid !== "string" || !UUID_RE.test(sid)) return json(400, { error: "invalid source_id" });
  if (Number(rt.process_last_minute ?? 0) >= MAX_PROCESS_PER_MIN) return json(200, { ok: false, error_code: "too_many_requests", message: "too many processing runs started in the last minute; wait and retry" });
  if (action === "reindex") {
    const { error } = await asCaller.rpc("ai_source_request_reindex", { p_id: sid });   // audited as the admin
    if (error) {
      if (error.code === "P0002") return json(404, { error: "source not found" });
      if (/already processing/.test(error.message ?? "")) return json(200, { ok: false, error_code: "already_processing" });
      console.error("ai-process-source: request_reindex", error.code ?? "");
      return json(500, { error: "reindex request failed" });
    }
  }
  const { data: claim, error: cErr } = await svc.rpc("_ai_source_claim", { p_id: sid, p_actor: actor });
  if (cErr || !claim) { console.error("ai-process-source: claim", cErr?.code ?? ""); return json(500, { error: "claim failed" }); }
  if (!claim.ok) return json(claim.error_code === "not_found" ? 404 : 200, { ok: false, error_code: claim.error_code, status: claim.status ?? null });

  const work = pipeline(svc, claim as Claim, model, key, actor);
  const rtm = (globalThis as any).EdgeRuntime;
  if (rtm && typeof rtm.waitUntil === "function") rtm.waitUntil(work); else await work;
  return json(202, { ok: true, status: "processing", source_id: sid, embedding_model: model });
});
