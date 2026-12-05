// ai-process-source: knowledge-base worker for ADMINS (AI Assistant Management, phase 2 + 2b).
//
// Request: POST, JSON body <= 4 KB, headers Authorization: Bearer <admin access token>, apikey: <publishable key>
//   { "action": "process",  "source_id": "<uuid>" }   claim (or RESUME from the saved cursor) + run the first batch
//   { "action": "reindex",  "source_id": "<uuid>" }   ai_source_request_reindex (caller's JWT, audited) then process;
//                                                     for a LINK source this re-fetches the page ("Refresh link")
//   { "action": "continue", "source_id": "<uuid>", "hop"?: n }   run the next batch of a running job (self-chained or UI)
//   { "action": "estimate", "source_id": "<uuid>" }   pages / chunks / embedding tokens BEFORE processing (big files)
//   { "action": "search", "assistant_id": "<uuid>", "query": "...", "limit"?: 1..20 }   admin retrieval test
//   { "action": "cleanup" }                           deletes storage objects of deleted/replaced uploads and snapshots
// Responses:
//   process/reindex/continue: 202 { ok:true, status:"processing", source_id, embedding_model, resumed? } (the UI polls)
//                    200 { ok:false, error_code, message? }  provider_disabled | no_embedding_model | key_missing |
//                        too_many_requests | already_processing | not_claimable | busy | not_processing | daily_budget_exceeded
//   estimate:        200 { ok:true, pages, est_chars, est_chunks, est_tokens, size_bytes, exact, budget{...} } | { ok:false, error_code }
//   search:          200 { ok:true, results[], eligible_chunks, other_model_chunks, course_id, embedding_model, latency_ms{...} }
//   cleanup:         200 { ok:true, deleted, skipped, failed }
//   400 invalid input · 401 no/invalid session · 403 not admin · 404 not found · 405 method · 413 too large · 503 not configured
//
// RESUMABLE BATCHES (files up to 50 MiB, PDFs up to 1500 pages, up to 5000 chunks). One invocation = one batch under a DB
// lease (_ai_job_lease, one batch at a time per source): PDF = a page range (10 pages to start, adapted to the measured
// extraction time, 3..25); other kinds = the next 300 chunks of the (deterministically re-chunked) text. Each batch embeds
// its chunks (Gemini batchEmbedContents, 50 per call), stages them (idempotent upsert) and advances the job cursor with a
// compare-and-set on seq (_ai_job_advance): chunker state + incremental SHA-256 state + page/ordinal position. The final
// batch calls _ai_source_finish, which swaps staging -> ai_knowledge_chunks in ONE transaction, so a partial index is never
// retrievable. After a batch the function re-invokes itself ("continue") with the SAME admin bearer token it received
// (re-verified on every hop: verify_jwt + getUser + is_admin; the service key never leaves the function). If the chain
// breaks (token expired, worker killed) the admin UI calls "continue" for jobs idle > 45 s; a run idle > 10 min becomes
// stale and "Retry" resumes it from the cursor. Transient provider errors release the lease and retry after 20 s
// (max 6 attempts per batch); every other failure goes to _ai_source_fail (transient codes keep the cursor).
//
// LINK sources: SSRF-guarded fetch (lib.ts safeFetch): http/https, ports 80/443, no credentials, DNS resolved and EVERY
// address checked against private/loopback/link-local/metadata/multicast/CGNAT/IPv6-local ranges before each hop (max 3
// redirects, each re-validated), 10 s timeout, 5 MB cap, content types html/plain/markdown/pdf, fixed User-Agent, no cookies
// or auth headers, optional admin domain allow-list. Deno's fetch cannot pin the connection to the checked IP, so a DNS
// answer that changes between the check and the connect (rebinding with TTL 0) is a residual risk (documented).
// HTML is converted to text WITHOUT executing JavaScript. The extracted text (or the PDF) is stored as a snapshot object.
// Fetched content is untrusted data: it only ever reaches the chat model inside the existing source delimiters.
//
// Security: verify_jwt=true + in-code admin check with the caller's JWT. Gemini key from Vault, else env GEMINI_API_KEY,
// sent only in x-goog-api-key; never logged/returned/stored. No document, page or query text is logged.
// Budgets: per admin per rolling 24 h embedding tokens and per-source token/page/chunk caps (ai_kb_settings).

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import * as fflate from "npm:fflate@0.8.2";
import { getDocumentProxy } from "npm:unpdf@1.4.0";
import * as L from "./lib.ts";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MAX_BODY = 4 * 1024;
const EMBED_BATCH = 50;            // Gemini batchEmbedContents accepts up to 100 requests per call
const STAGE_BATCH = 100;
const FLAT_PER_BATCH = 300;        // chunks embedded per invocation for non-PDF sources
const CALL_TIMEOUT_MS = 30000;
const BATCH_BUDGET_MS = 95000;     // stay well below the 150 s wall clock of the Free plan
const LEASE_SECS = 420;
const MAX_HOPS = 800;
const RETRY_DELAY_MS = 20000;
const MAX_PROCESS_PER_MIN = 10;
const MAX_EMBEDS_PER_MIN = 20;
const TRANSIENT = new Set(["rate_limited", "quota_exceeded", "upstream_unavailable", "timeout", "network_error"]);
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
const bg = (p: Promise<unknown>) => { const rtm = (globalThis as any).EdgeRuntime; if (rtm && typeof rtm.waitUntil === "function") rtm.waitUntil(p); else p.catch(() => {}); };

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
  for (let attempt = 0; attempt < 4; attempt++) {
    if (Date.now() > deadline) throw new L.KbError("timeout", "the batch ran out of time; it will be retried");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CALL_TIMEOUT_MS);
    let res: Response | null = null, j: any = null;
    try {
      res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body, signal: ctl.signal });
      try { j = await res.json(); } catch { /* non-JSON */ }
    } catch (e) {
      lastCode = (e as Error)?.name === "AbortError" ? "timeout" : "network_error";
      lastMsg = lastCode === "timeout" ? `no answer within ${CALL_TIMEOUT_MS / 1000}s` : "could not reach the provider";
    } finally { clearTimeout(timer); }
    if (res && res.ok) {
      const embs = Array.isArray(j?.embeddings) ? j.embeddings : [];
      if (embs.length !== texts.length) throw new L.KbError("bad_embedding", "the provider returned an unexpected number of embeddings");
      return embs.map((e: any) => {
        const v = Array.isArray(e?.values) ? e.values.map(Number) : [];
        if (v.length !== L.EMBED_DIMS) throw new L.KbError("bad_dimensions", `embedding model "${model}" returned ${v.length} dimensions instead of ${L.EMBED_DIMS}; choose another embedding model in AI Settings`);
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

// ---------------------------------------------------------------- DNS for the SSRF guard
async function resolveAll(host: string): Promise<string[]> {
  const out: string[] = []; let unsupported = false;
  for (const t of ["A", "AAAA"] as const) {
    try { out.push(...(await Deno.resolveDns(host, t)) as string[]); }
    catch (e) { const n = (e as Error)?.name ?? ""; if (n !== "NotFound") unsupported = unsupported || !/NotFound/i.test(String((e as Error)?.message ?? "")); }
  }
  if (out.length || !unsupported) return out;
  // Fallback when the runtime has no resolver: DNS-over-HTTPS (fixed public resolver; answers are still range-checked).
  for (const t of ["A", "AAAA"]) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${t}`, { headers: { accept: "application/dns-json" }, signal: ctl.signal });
      const j = await r.json();
      for (const a of (j?.Answer ?? [])) if ((a.type === 1 || a.type === 28) && typeof a.data === "string") out.push(a.data);
    } catch { /* ignore */ } finally { clearTimeout(tm); }
  }
  return out;
}

// ---------------------------------------------------------------- content
type Lease = {
  ok: boolean; code?: string; lease: string; claim_token: string; seq: number; cursor: any; job_id: string; est_tokens: number | null; tokens_used: number;
  id: string; kind: string; title: string; course_id: string; assistant_id: string | null; storage_bucket: string | null; storage_path: string | null;
  mime: string | null; size_bytes: number | null; body: string | null; question: string | null; answer: string | null; url: string | null;
};
async function download(svc: SupabaseClient, bucket: string, path: string): Promise<Uint8Array> {
  const { data, error } = await svc.storage.from(bucket).download(path);
  if (error || !data) throw new L.KbError("file_missing", "the file could not be read from storage (deleted or moved?)");
  if (data.size > L.MAX_FILE_BYTES) throw new L.KbError("file_too_large", "file larger than 50 MiB");
  return new Uint8Array(await data.arrayBuffer());
}
const isPdf = (s: { kind: string; mime: string | null }) => s.kind !== "text" && s.kind !== "qa" && s.mime === "application/pdf";
// Whole normalized text of a non-PDF source (text, Q&A, txt/md/docx file, or the text snapshot of a link).
async function flatText(svc: SupabaseClient, s: Lease): Promise<string> {
  if (s.kind === "text") return L.normalize(s.body ?? "");
  if (s.kind === "qa") return L.normalize(`السؤال: ${s.question ?? ""}\nالإجابة: ${s.answer ?? ""}`);
  if (!s.storage_bucket || !s.storage_path || !s.mime) throw new L.KbError("file_missing", "the source has no file");
  const bytes = await download(svc, s.storage_bucket, s.storage_path);
  const kind = L.sniff(bytes, s.mime);
  if (kind === "txt" || kind === "md") return L.normalize(L.decodeUtf8(bytes));
  if (kind === "docx") return L.normalize(L.docxXmlToText(L.docxDocumentXml(bytes, fflate)));
  throw new L.KbError("unsupported_type", "unexpected type");
}
async function openPdf(svc: SupabaseClient, s: Lease): Promise<any> {
  if (!s.storage_bucket || !s.storage_path) throw new L.KbError("file_missing", "the source has no file");
  const bytes = await download(svc, s.storage_bucket, s.storage_path);
  L.sniff(bytes, "application/pdf");
  try { return await getDocumentProxy(bytes); } catch { throw new L.KbError("bad_document", "the PDF could not be opened (damaged or password-protected)"); }
}

// ---------------------------------------------------------------- one batch
type Ctx = { svc: SupabaseClient; model: string; key: string; actor: string; rt: any; url: string; anon: string; auth: string; apikey: string };
type Outcome = "more" | "done" | "retry" | "stop";

async function stageAll(ctx: Ctx, s: Lease, rows: unknown[]) {
  for (let i = 0; i < rows.length; i += STAGE_BATCH) {
    const { error } = await ctx.svc.rpc("_ai_source_stage_chunks", { p_id: s.id, p_token: s.claim_token, p_chunks: rows.slice(i, i + STAGE_BATCH) });
    if (error) throw new L.KbError(/claim lost/.test(error.message ?? "") ? "claim_lost" : /too many chunks/.test(error.message ?? "") ? "too_many_chunks" : "store_failed", "the chunks could not be stored");
  }
}
async function embedChunks(ctx: Ctx, s: Lease, chunks: L.Chunk[], deadline: number, acc: { tokens: number; calls: number }) {
  const rows: unknown[] = [];
  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const part = chunks.slice(i, i + EMBED_BATCH);
    const vecs = await embed(ctx.model, ctx.key, part.map((x) => x.content), "RETRIEVAL_DOCUMENT", s.title, deadline);
    acc.calls++; acc.tokens += part.reduce((a, x) => a + x.token_estimate, 0);
    part.forEach((x, k) => rows.push({ ordinal: x.ordinal, page: x.page, content: x.content, token_estimate: x.token_estimate, embedding: vecs[k] }));
  }
  await stageAll(ctx, s, rows);
}
function checkBudgets(ctx: Ctx, s: Lease, batchTokens: number) {
  const cfg = ctx.rt.cfg ?? {};
  if (Number(s.tokens_used ?? 0) + batchTokens > Number(cfg.max_tokens_per_source ?? 2000000)) {
    throw new L.KbError("source_budget_exceeded", `this source needs more than ${cfg.max_tokens_per_source} embedding tokens (per-source budget in AI Settings); split it`);
  }
  if (Number(ctx.rt.embed_tokens_24h ?? 0) + batchTokens > Number(cfg.daily_embed_tokens_per_admin ?? 3000000)) {
    throw new L.KbError("daily_budget_exceeded", `your daily embedding budget (${cfg.daily_embed_tokens_per_admin} tokens / 24 h) is used up; retry later — progress is kept`);
  }
}
async function advance(ctx: Ctx, s: Lease, cursor: unknown, progress: Record<string, unknown>) {
  const { error } = await ctx.svc.rpc("_ai_job_advance", { p_id: s.id, p_lease: s.lease, p_seq: s.seq, p_cursor: cursor, p_progress: progress });
  if (error) throw new L.KbError(/claim lost/.test(error.message ?? "") ? "claim_lost" : "store_failed", "the progress could not be saved");
}
async function finish(ctx: Ctx, s: Lease, total: number, pages: number | null, hash: string, chars: number) {
  const { error } = await ctx.svc.rpc("_ai_source_finish", { p_id: s.id, p_lease: s.lease, p_seq: s.seq, p_total: total, p_page_count: pages,
    p_content_hash: hash, p_embedding_model: ctx.model, p_char_count: chars });
  if (error) {
    const m = error.message ?? "";
    throw new L.KbError(/claim lost/.test(m) ? "claim_lost" : /not found/.test(m) ? "source_deleted" : "store_failed", "the index could not be saved");
  }
}

async function runBatch(ctx: Ctx, s: Lease): Promise<Outcome> {
  const t0 = Date.now(), deadline = t0 + BATCH_BUDGET_MS, cfg = ctx.rt.cfg ?? {};
  const maxPages = Math.min(L.MAX_PAGES, Number(cfg.max_pages ?? L.MAX_PAGES)), maxChunks = Math.min(L.MAX_CHUNKS, Number(cfg.max_chunks ?? L.MAX_CHUNKS));
  const acc = { tokens: 0, calls: 0 }; let ok = false, code: string | null = null, outcome: Outcome = "stop";
  try {
    let cur = s.cursor;
    if (cur && cur.model && cur.model !== ctx.model) throw new L.KbError("model_changed", "the embedding model changed during processing; the source starts over on retry");
    // ---- link: fetch phase (always first in a run)
    if (s.kind === "url" && (!cur || cur.mode === "fetch")) {
      const allow: string[] = Array.isArray(cfg.url_allowed_domains) ? cfg.url_allowed_domains : [];
      const r = await L.safeFetch(s.url ?? "", { resolve: resolveAll, fetch: (u, i) => fetch(u, i), allow, timeoutMs: 10000, maxBytes: L.URL_MAX_BYTES, maxRedirects: 3 });
      let blob: Blob, ext: string, mime: string, pageTitle = "";
      if (r.type === "pdf") { blob = new Blob([r.bytes], { type: "application/pdf" }); ext = "pdf"; mime = "application/pdf"; }
      else {
        let text: string;
        if (r.type === "html") { const h = L.htmlToText(L.decodeBody(r.bytes, r.contentType, true)); pageTitle = h.title; text = (h.title ? h.title + "\n\n" : "") + h.text; }
        else text = L.normalize(L.decodeBody(r.bytes, r.contentType, false));
        if (text.replace(/\s/g, "").length < 20) {
          throw new L.KbError("no_text_extracted", "the page has no readable text in its HTML (pages built by JavaScript, login-protected pages and video pages such as YouTube are not supported)");
        }
        ext = r.type === "md" ? "md" : "txt"; mime = r.type === "md" ? "text/markdown" : "text/plain";
        blob = new Blob([new TextEncoder().encode(text)], { type: mime });
      }
      const rnd = Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const path = `${s.course_id}/${s.id}/url-${rnd}.${ext}`;
      const up = await ctx.svc.storage.from("ai-knowledge").upload(path, blob, { contentType: mime, upsert: false });
      if (up.error) throw new L.KbError("store_failed", "the fetched page could not be stored");
      const { error } = await ctx.svc.rpc("_ai_source_set_fetch", { p_id: s.id, p_lease: s.lease, p: { path, mime, final_url: r.finalUrl, http_status: r.status, page_title: pageTitle } });
      if (error) { await ctx.svc.storage.from("ai-knowledge").remove([path]); throw new L.KbError(/claim lost/.test(error.message ?? "") ? "claim_lost" : "store_failed", "the fetch result could not be saved"); }
      await advance(ctx, s, { v: 1, mode: "fetched", model: ctx.model, next_ordinal: 0 }, { phase: "fetch" });
      ok = true; return outcome = "more";
    }
    if (cur && cur.fp && (cur.fp.path !== (s.storage_path ?? null) || cur.fp.size !== (s.size_bytes ?? null))) {
      throw new L.KbError("content_changed", "the file changed during processing; the source starts over on retry");
    }
    const fp = { path: s.storage_path ?? null, size: s.size_bytes ?? null };
    const fresh = !cur || cur.mode === "fetched";

    if (isPdf(s)) {
      // ---- PDF: page-range batch
      const pdf = await openPdf(ctx.svc, s);
      try {
        const total = Number(pdf?.numPages ?? 0);
        if (total > maxPages) throw new L.KbError("too_many_pages", `the PDF has ${total} pages; the limit is ${maxPages} — split it`);
        const c = fresh ? { v: 1, mode: "pdf", model: ctx.model, fp, total, page_next: 1, ppb: 10, chunker: null, sha: null, first: true, chars: 0, chars_ns: 0, next_ordinal: 0 } : { ...cur };
        const chunker = new L.Chunker({}, c.chunker), sha = new L.Sha256(c.sha);
        const from = c.page_next, to = Math.min(total, from + c.ppb - 1);
        const te = Date.now(); const emitted: L.Chunk[] = [];
        for (let p = from; p <= to; p++) {
          let raw: string;
          try { raw = await L.pdfPageText(pdf, p); } catch { throw new L.KbError("bad_document", "text could not be read from the PDF"); }
          const t = L.normalize(raw);
          c.chars += (c.first ? 0 : 2) + t.length; c.chars_ns += t.replace(/\s/g, "").length;
          sha.update(c.first ? t : "\n\n" + t); c.first = false;
          emitted.push(...chunker.push([{ page: p, text: t }]));
        }
        const extractMs = Date.now() - te;
        const last = to >= total;
        if (last) {
          if (c.chars_ns < 20) throw new L.KbError("no_text_extracted", "no text could be extracted: the PDF is probably scanned images; OCR is not supported - upload a text PDF/DOCX or paste the text");
          emitted.push(...chunker.finish());
        }
        const n = chunker.state().n;
        if (n > maxChunks) throw new L.KbError("too_many_chunks", `the text produces more than ${maxChunks} chunks — split the file`);
        const batchTokens = emitted.reduce((a, x) => a + x.token_estimate, 0);
        checkBudgets(ctx, s, batchTokens);
        if (emitted.length) await embedChunks(ctx, s, emitted, deadline, acc);
        if (last) { await finish(ctx, s, n, total, sha.hex(), c.chars); ok = true; return outcome = "done"; }
        const next = { ...c, page_next: to + 1, ppb: L.nextPagesPerBatch(c.ppb, to - from + 1, extractMs), chunker: chunker.state(), sha: sha.state(), next_ordinal: n };
        await advance(ctx, s, next, { pages_done: to, pages_total: total, chunks_done: n, phase: "embed", tokens: acc.tokens });
        ok = true; return outcome = "more";
      } finally { try { await pdf.destroy(); } catch { /* ignore */ } }
    }

    // ---- everything else: deterministic re-chunk, embed the next slice
    const full = await flatText(ctx.svc, s);
    if (full.replace(/\s/g, "").length < 20) throw new L.KbError("no_text_extracted", "the source contains no usable text");
    const hash = await L.sha256Hex(full);
    const chunks = L.chunkPages([{ page: null, text: full }]);
    if (!chunks.length) throw new L.KbError("no_text_extracted", "the source contains no usable text");
    if (chunks.length > maxChunks) throw new L.KbError("too_many_chunks", `the text produces ${chunks.length} chunks; the limit is ${maxChunks} - split the file`);
    const c = fresh ? { v: 1, mode: "flat", model: ctx.model, fp, hash, total: chunks.length, next_ordinal: 0, chars: full.length } : { ...cur };
    if (c.hash !== hash || c.total !== chunks.length) throw new L.KbError("content_changed", "the content changed during processing; the source starts over on retry");
    if (fresh && chunks.length > FLAT_PER_BATCH) await ctx.svc.rpc("_ai_job_set_estimate", { p_id: s.id, p: { est_chunks: chunks.length, est_tokens: chunks.reduce((a, x) => a + x.token_estimate, 0) } });
    const slice = chunks.slice(c.next_ordinal, c.next_ordinal + FLAT_PER_BATCH);
    checkBudgets(ctx, s, slice.reduce((a, x) => a + x.token_estimate, 0));
    await embedChunks(ctx, s, slice, deadline, acc);
    const nextOrd = c.next_ordinal + slice.length;
    if (nextOrd >= chunks.length) { await finish(ctx, s, chunks.length, null, hash, full.length); ok = true; return outcome = "done"; }
    await advance(ctx, s, { ...c, next_ordinal: nextOrd }, { chunks_done: nextOrd, phase: "embed", tokens: acc.tokens });
    ok = true; return outcome = "more";
  } catch (e) {
    const ke = e instanceof L.KbError ? e : new L.KbError("processing_failed", "unexpected processing error");
    code = ke.code;
    if (!(e instanceof L.KbError)) console.error("ai-process-source: unexpected", (e as Error)?.name ?? "error");
    if (TRANSIENT.has(ke.code)) {
      // back-off: keep the cursor, release the lease, retry the same batch later (the lease counts attempts)
      await ctx.svc.rpc("_ai_job_release", { p_id: s.id, p_lease: s.lease, p_note: `${ke.code}: retrying` });
      return outcome = "retry";
    }
    if (ke.code !== "claim_lost" && ke.code !== "source_deleted") {
      const { error } = await ctx.svc.rpc("_ai_source_fail", { p_id: s.id, p_token: s.claim_token, p_code: ke.code, p_message: L.scrub(ke.message, ctx.key) });
      if (error) console.error("ai-process-source: fail rpc", error.code ?? "");
    }
    return outcome = "stop";
  } finally {
    if (acc.calls > 0 || (code && ["auth_failed", "model_not_found", "quota_exceeded", "rate_limited", "bad_dimensions", "upstream_unavailable", "timeout"].includes(code))) {
      const { error } = await ctx.svc.rpc("_ai_log_usage", {
        p: { provider: "google", model: ctx.model, kind: "embed", ok, input_tokens: acc.tokens || null, tokens_estimated: true, latency_ms: Math.min(600000, Date.now() - t0),
             error_code: code, course_id: s.course_id, assistant_id: s.assistant_id, user_id: ctx.actor },
      });
      if (error) console.error("ai-process-source: log_usage", error.code ?? "");
    }
    console.log(`ai-process-source: source ${s.id} seq=${s.seq} outcome=${outcome} code=${code ?? "-"} calls=${acc.calls} ${Date.now() - t0}ms`);
  }
}

// Self-invocation with the caller's own bearer token (re-verified by verify_jwt + admin check on every hop).
async function chain(ctx: Ctx, sid: string, hop: number, delayMs: number) {
  if (hop > MAX_HOPS) return;
  if (delayMs) await sleep(delayMs);
  try {
    const r = await fetch(`${ctx.url}/functions/v1/ai-process-source`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: ctx.auth, apikey: ctx.apikey },
      body: JSON.stringify({ action: "continue", source_id: sid, hop }),
    });
    await r.body?.cancel();
  } catch { /* the admin UI continues idle jobs */ }
}
async function work(ctx: Ctx, s: Lease, hop: number) {
  const o = await runBatch(ctx, s);
  if (o === "more") await chain(ctx, s.id, hop + 1, 0);
  else if (o === "retry") await chain(ctx, s.id, hop + 1, RETRY_DELAY_MS);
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

  // ---- 1. caller must be a signed-in admin (checked with the caller's own JWT, on every hop of a chain too)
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
  const allowed: Record<string, string[]> = {
    process: ["action", "source_id"], reindex: ["action", "source_id"], continue: ["action", "source_id", "hop"], estimate: ["action", "source_id"],
    search: ["action", "assistant_id", "query", "limit"], cleanup: ["action"],
  };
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

  const sid = p.source_id;
  if (action !== "search" && (typeof sid !== "string" || !UUID_RE.test(sid))) return json(400, { error: "invalid source_id" });
  const { data: rt, error: rtErr } = await svc.rpc("_ai_kb_runtime", { p_actor: actor });
  if (rtErr || !rt) { console.error("ai-process-source: runtime", rtErr?.code ?? ""); return json(503, { error: "provider config unavailable" }); }
  const cfg = rt.cfg ?? {};

  // ---- estimate (no provider call): pages / chunks / tokens before a big file is processed
  if (action === "estimate") {
    const { data: s, error } = await asCaller.rpc("ai_source_get", { p_id: sid });
    if (error) return error.code === "P0002" ? json(404, { error: "source not found" }) : json(500, { error: "source read failed" });
    const budget = { daily_limit: cfg.daily_embed_tokens_per_admin, used_24h: rt.embed_tokens_24h, remaining: Math.max(0, Number(cfg.daily_embed_tokens_per_admin) - Number(rt.embed_tokens_24h)),
      max_tokens_per_source: cfg.max_tokens_per_source, max_pages: cfg.max_pages, max_chunks: cfg.max_chunks };
    if (!["file", "lesson_file"].includes(s.kind) || !s.storage_path) return json(200, { ok: false, error_code: "not_estimable", budget });
    try {
      const lease = { ...s, claim_token: "", lease: "", seq: 0, cursor: null } as unknown as Lease;
      let pages: number | null = null, est: { est_chars: number; est_chunks: number; est_tokens: number }, exact = false;
      if (isPdf(s)) {
        const pdf = await openPdf(svc, lease);
        try {
          pages = Number(pdf.numPages);
          const k = Math.min(pages, 6), picks = [...new Set(Array.from({ length: k }, (_, i) => 1 + Math.floor(i * (pages! - 1) / Math.max(1, k - 1))))];
          let chars = 0; for (const pg of picks) chars += L.normalize(await L.pdfPageText(pdf, pg)).length;
          est = L.estimateFromChars(picks.length ? chars / picks.length * pages : 0);
        } finally { try { await pdf.destroy(); } catch { /* ignore */ } }
      } else {
        const full = await flatText(svc, lease);
        const ch = L.chunkPages([{ page: null, text: full }]);
        est = { est_chars: full.length, est_chunks: ch.length, est_tokens: ch.reduce((a, x) => a + x.token_estimate, 0) }; exact = true;
      }
      await svc.rpc("_ai_job_set_estimate", { p_id: sid, p: { est_pages: pages, est_chunks: est.est_chunks, est_tokens: est.est_tokens } });
      return json(200, { ok: true, pages, ...est, exact, size_bytes: s.size_bytes, budget });
    } catch (e) {
      const ke = e instanceof L.KbError ? e : new L.KbError("processing_failed", "the file could not be analysed");
      return json(200, { ok: false, error_code: ke.code, message: L.scrub(ke.message), budget });
    }
  }

  // ---- provider + key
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
    let vec: number[];
    try { vec = (await embed(model, key, [L.normalize(q)], "RETRIEVAL_QUERY", null, t0 + 40000))[0]; }
    catch (e) {
      const ke = e instanceof L.KbError ? e : new L.KbError("embedding_failed", "query embedding failed");
      await svc.rpc("_ai_log_usage", { p: { provider: "google", model, kind: "embed", ok: false, tokens_estimated: true, latency_ms: Date.now() - t0, error_code: ke.code, assistant_id: aid, user_id: actor } });
      return json(200, { ok: false, error_code: ke.code, message: L.scrub(ke.message), embedding_model: model });
    }
    const tEmbed = Date.now() - t0;
    await svc.rpc("_ai_log_usage", { p: { provider: "google", model, kind: "embed", ok: true, input_tokens: L.estimateTokens(q), tokens_estimated: true, latency_ms: tEmbed, assistant_id: aid, user_id: actor } });
    const t1 = Date.now();
    const { data: r, error } = await svc.rpc("_ai_retrieve", { p_assistant_id: aid, p_query_embedding: "[" + vec.join(",") + "]", p_query_text: q, p_limit: lim, p_embedding_model: model });
    if (error) {
      if (error.code === "P0002") return json(404, { error: "assistant not found" });
      console.error("ai-process-source: retrieve", error.code ?? "");
      return json(500, { error: "retrieval failed" });
    }
    return json(200, { ok: true, embedding_model: model, searched: "approved_and_indexed_only", ...r, latency_ms: { embed: tEmbed, retrieve: Date.now() - t1, total: Date.now() - t0 } });
  }

  const ctx: Ctx = { svc, model, key, actor, rt, url, anon, auth: `Bearer ${m[1]}`, apikey: req.headers.get("apikey") || anon };

  // ---- continue: next batch of a running job
  if (action === "continue") {
    const hop = p.hop === undefined ? 0 : Number(p.hop);
    if (!Number.isInteger(hop) || hop < 0 || hop > MAX_HOPS + 1) return json(400, { error: "invalid hop" });
    const { data: ls, error } = await svc.rpc("_ai_job_lease", { p_id: sid, p_secs: LEASE_SECS });
    if (error || !ls) { console.error("ai-process-source: lease", error?.code ?? ""); return json(500, { error: "lease failed" }); }
    if (!ls.ok) return json(ls.code === "not_found" ? 404 : 200, { ok: false, error_code: ls.code, status: ls.status ?? null });
    bg(work(ctx, ls as Lease, hop));
    return json(202, { ok: true, status: "processing", source_id: sid, embedding_model: model });
  }

  // ---- process / reindex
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
  // pre-check of the estimate (when one was computed): refuse early instead of failing half-way
  const est = Number(claim.est_tokens ?? 0);
  if (est && !claim.resumed) {
    const why = est > Number(cfg.max_tokens_per_source) ? ["source_budget_exceeded", `estimated ${est} embedding tokens exceed the per-source budget (${cfg.max_tokens_per_source})`]
      : est > Number(cfg.daily_embed_tokens_per_admin) - Number(rt.embed_tokens_24h) ? ["daily_budget_exceeded", `estimated ${est} embedding tokens exceed your remaining daily budget`] : null;
    if (why) {
      await svc.rpc("_ai_source_fail", { p_id: sid, p_token: claim.claim_token, p_code: why[0], p_message: why[1] });
      return json(200, { ok: false, error_code: why[0], message: why[1] });
    }
  }
  const { data: ls, error: lErr } = await svc.rpc("_ai_job_lease", { p_id: sid, p_secs: LEASE_SECS });
  if (lErr || !ls || !ls.ok) { console.error("ai-process-source: first lease", lErr?.code ?? ls?.code ?? ""); return json(200, { ok: false, error_code: ls?.code ?? "busy" }); }
  bg(work(ctx, ls as Lease, 0));
  return json(202, { ok: true, status: "processing", source_id: sid, embedding_model: model, resumed: !!claim.resumed });
});
