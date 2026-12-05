// Pure helpers of ai-process-source (no Deno / network APIs): file sniffing, text decoding, DOCX XML parsing,
// normalization, chunking, token estimation, vector normalization, hashing and provider error mapping.
// Kept separate so it can be unit-tested with Node (`node --experimental-strip-types`).

export const MAX_FILE_BYTES = 50 * 1024 * 1024;      // 50 MiB = bucket ai-knowledge file_size_limit (Free plan global cap: 50 MB)
export const MAX_CHUNKS = 5000;                       // hard caps (admin settings can only lower them)
export const MAX_PAGES = 1500;
export const EMBED_DIMS = 768;
export const DOCX_XML_CAP = 40 * 1024 * 1024;         // max uncompressed size of word/document.xml (zip-bomb guard)

export class KbError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

export type Kind = "pdf" | "docx" | "txt" | "md";
export const MIME_KIND: Record<string, Kind> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
};

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);

// Magic-byte check against the declared type. Returns the verified kind or throws type_mismatch / empty_file.
export function sniff(bytes: Uint8Array, mime: string): Kind {
  const kind = MIME_KIND[mime];
  if (!kind) throw new KbError("unsupported_type", "unsupported file type (allowed: pdf, docx, txt, md)");
  if (!bytes.length) throw new KbError("empty_file", "the file is empty");
  if (bytes.length > MAX_FILE_BYTES) throw new KbError("file_too_large", "file larger than 50 MiB");
  if (kind === "pdf") {
    const head = bytes.subarray(0, Math.min(bytes.length, 1024));
    for (let i = 0; i + 4 < head.length; i++) if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d], i)) return "pdf"; // %PDF-
    throw new KbError("type_mismatch", "the file is not a valid PDF");
  }
  if (kind === "docx") {
    if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "docx";                                    // PK\3\4 (zip)
    throw new KbError("type_mismatch", "the file is not a valid DOCX (zip) document");
  }
  const probe = bytes.subarray(0, Math.min(bytes.length, 65536));
  if (probe.includes(0)) throw new KbError("type_mismatch", "binary content in a text file");
  return kind;
}

export function decodeUtf8(bytes: Uint8Array): string {
  try {
    let s = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    return s;
  } catch {
    throw new KbError("bad_encoding", "the text file is not valid UTF-8");
  }
}

const XML_ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function xmlUnescape(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return XML_ENT[e] ?? "";
  });
}

// word/document.xml -> plain text: one paragraph per <w:p>, tabs and line breaks kept, tables become paragraphs.
export function docxXmlToText(xml: string): string {
  const body = xml.replace(/<w:(?:instrText|delText)\b[^>]*>[\s\S]*?<\/w:(?:instrText|delText)>/g, "");
  const out: string[] = [];
  const paraRe = /<w:p[\s>][\s\S]*?<\/w:p>|<w:p\/>/g;
  let m: RegExpExecArray | null;
  while ((m = paraRe.exec(body))) {
    const p = m[0];
    let t = "";
    const tokRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\b[^>]*\/>|<w:cr\/>/g;
    let k: RegExpExecArray | null;
    while ((k = tokRe.exec(p))) {
      if (k[1] !== undefined) t += xmlUnescape(k[1]);
      else if (k[0].startsWith("<w:tab")) t += "\t";
      else t += "\n";
    }
    out.push(t);
  }
  return out.join("\n\n");
}

// Unicode NFKC (also turns Arabic presentation forms from PDFs into base letters), drops tatweel, zero-width and
// control characters, unifies line endings and collapses blank space. Diacritics are kept (the DB lexical index
// ignores them through _ai_norm).
export function normalize(s: string): string {
  return String(s ?? "")
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/[ـ​-‏‪-‮⁦-⁩﻿­]/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/[ \t ]+/g, " ")
    .split("\n").map((l) => l.trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Rough token estimate (no tokenizer for embeddings is available): ~3.5 characters per token, never below 1.
export const estimateTokens = (s: string) => Math.max(1, Math.ceil(String(s).length / 3.5));

export type Page = { page: number | null; text: string };
export type Chunk = { ordinal: number; page: number | null; content: string; token_estimate: number };

function splitLong(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  // sentence boundaries: Latin and Arabic punctuation, followed by space
  const sentences = text.split(/(?<=[.!?؟۔؛;:])\s+/);
  for (const s of sentences) {
    if (s.length <= max) { parts.push(s); continue; }
    let rest = s;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(" ", max);
      if (cut < max * 0.5) cut = max;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
  }
  return parts.filter(Boolean);
}

function tail(text: string, n: number): string {
  if (n <= 0 || text.length <= n) return n > 0 ? text : "";
  let t = text.slice(text.length - n);
  const sp = t.indexOf(" ");
  if (sp > 0 && sp < n * 0.5) t = t.slice(sp + 1);
  return t.trim();
}

// Paragraph/sentence aware chunking. Each chunk starts with ~`overlap` characters of the previous one (same page
// sequence), keeps the page number where its new text begins, and is at most `max + overlap + 2` characters.
// Streaming: a Chunker can be fed page ranges batch by batch (its state is JSON-serializable and stored in the job
// cursor between Edge invocations); the result is identical to feeding all pages at once (see chunkPages).
export type ChunkerState = { cur: string; curPage: number | null; carry: string; n: number };
export class Chunker {
  target: number; max: number; overlap: number; st: ChunkerState;
  constructor(opts: { target?: number; max?: number; overlap?: number } = {}, state?: ChunkerState | null) {
    this.target = opts.target ?? 1000; this.max = opts.max ?? 1200; this.overlap = opts.overlap ?? 150;
    this.st = state ? { ...state } : { cur: "", curPage: null, carry: "", n: 0 };
  }
  private flush(out: Chunk[]) {
    const st = this.st, body = st.cur.trim();
    if (body) {
      const content = (st.carry ? st.carry + "\n" : "") + body;
      if (content.replace(/\s/g, "").length >= 3) out.push({ ordinal: st.n++, page: st.curPage, content, token_estimate: estimateTokens(content) });
      st.carry = tail(body, this.overlap);
    }
    st.cur = ""; st.curPage = null;
  }
  push(pages: Page[]): Chunk[] {
    const out: Chunk[] = [], st = this.st;
    for (const pg of pages) {
      const paras = String(pg.text ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      for (const p of paras) for (const piece of splitLong(p, this.max)) {
        if (st.cur && st.cur.length + 2 + piece.length > this.target) this.flush(out);
        if (!st.cur) st.curPage = pg.page;
        st.cur = st.cur ? st.cur + "\n\n" + piece : piece;
        if (st.cur.length >= this.max) this.flush(out);
      }
    }
    return out;
  }
  finish(): Chunk[] { const out: Chunk[] = []; this.flush(out); return out; }
  state(): ChunkerState { return { ...this.st }; }
}

export function chunkPages(pages: Page[], opts: { target?: number; max?: number; overlap?: number } = {}): Chunk[] {
  const c = new Chunker(opts);
  return [...c.push(pages), ...c.finish()];
}

export function l2normalize(v: number[]): number[] {
  let s = 0;
  for (const x of v) s += x * x;
  const n = Math.sqrt(s);
  if (!Number.isFinite(n) || n === 0) throw new KbError("bad_embedding", "the provider returned an empty embedding");
  return v.map((x) => Math.round((x / n) * 1e6) / 1e6);
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Masks anything credential-like before it can reach a log, the DB or the response (same rules as ai-test-connection).
export function scrub(s: string, key?: string): string {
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

// Maps a failed embedContent/batchEmbedContents HTTP response to a stable error code.
export function embedErrorCode(status: number, upstream: string): string {
  const u = upstream || "";
  if (status === 401 || status === 403 || (status === 400 && /API_KEY_INVALID|API key not valid/i.test(u))) return "auth_failed";
  if (status === 404 || (status === 400 && /not found|is not supported|not supported for|embedContent|unsupported model/i.test(u))) return "model_not_found";
  if (status === 429) return /quota|RESOURCE_EXHAUSTED/i.test(u) ? "quota_exceeded" : "rate_limited";
  if (status >= 500) return "upstream_unavailable";
  return "bad_request";
}

export const retryable = (status: number) => status === 429 || status === 408 || status >= 500;

// ================================================================ phase 2b: resumable batches, links, large files
// Error codes added in this phase (shown to the admin): blocked_address, too_large, unsupported_type, timeout,
// http_error, no_text_extracted, invalid_url, dns_failed, too_many_redirects, domain_not_allowed, fetch_failed,
// daily_budget_exceeded, source_budget_exceeded, content_changed, model_changed.

// ---------------------------------------------------------------- incremental SHA-256 (state survives between invocations)
// WebCrypto has no incremental digest; the content hash of a PDF processed in page batches must still equal
// sha256(all normalized pages joined by "\n\n"), so a small pure-JS SHA-256 with a JSON-serializable state is used.
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export type ShaState = { h: number[]; buf: string; len: number };
export class Sha256 {
  h: Uint32Array; buf: Uint8Array; len: number; w = new Uint32Array(64);
  constructor(st?: ShaState | null) {
    this.h = new Uint32Array(st ? st.h : [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    this.buf = st && st.buf ? Uint8Array.from((st.buf.match(/../g) ?? []).map((x) => parseInt(x, 16))) : new Uint8Array(0);
    this.len = st ? st.len : 0;
  }
  private block(b: Uint8Array, o: number) {
    const w = this.w, h = this.h;
    for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (hh + S1 + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (S0 + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  update(data: Uint8Array | string): this {
    const d = typeof data === "string" ? new TextEncoder().encode(data) : data;
    this.len += d.length;
    let all = d;
    if (this.buf.length) { all = new Uint8Array(this.buf.length + d.length); all.set(this.buf); all.set(d, this.buf.length); }
    let o = 0;
    for (; o + 64 <= all.length; o += 64) this.block(all, o);
    this.buf = all.slice(o);
    return this;
  }
  state(): ShaState { return { h: Array.from(this.h), buf: Array.from(this.buf).map((x) => x.toString(16).padStart(2, "0")).join(""), len: this.len }; }
  hex(): string {
    const c = new Sha256(this.state());
    const bits = c.len * 8, padLen = ((c.buf.length + 9 + 63) >> 6) << 6;
    const p = new Uint8Array(padLen); p.set(c.buf); p[c.buf.length] = 0x80;
    const hi = Math.floor(bits / 0x100000000), lo = bits >>> 0;
    p[padLen - 8] = hi >>> 24; p[padLen - 7] = (hi >>> 16) & 255; p[padLen - 6] = (hi >>> 8) & 255; p[padLen - 5] = hi & 255;
    p[padLen - 4] = lo >>> 24; p[padLen - 3] = (lo >>> 16) & 255; p[padLen - 2] = (lo >>> 8) & 255; p[padLen - 1] = lo & 255;
    for (let o = 0; o < padLen; o += 64) c.block(p, o);
    return Array.from(c.h).map((x) => x.toString(16).padStart(8, "0")).join("");
  }
}

// ---------------------------------------------------------------- batching
// Pages per PDF batch, adapted to the measured extraction time (target ~6 s of extraction per invocation, 3..25 pages).
export function nextPagesPerBatch(prev: number, pagesDone: number, extractMs: number, targetMs = 6000): number {
  if (!pagesDone || !Number.isFinite(extractMs) || extractMs <= 0) return Math.min(25, Math.max(3, prev || 10));
  const perPage = extractMs / pagesDone;
  return Math.min(25, Math.max(3, Math.floor(targetMs / perPage)));
}
// Rough estimate before processing (shown in the confirmation dialog for big files).
export function estimateFromChars(chars: number) {
  const est_chunks = Math.max(1, Math.ceil(chars / 900));
  return { est_chars: Math.round(chars), est_chunks, est_tokens: Math.ceil(est_chunks * 1150 / 3.5) };
}

// ---------------------------------------------------------------- DOCX: only word/document.xml, streamed, zip-bomb capped
// `fflate` is injected (npm:fflate in Deno, the npm package in the Node tests). Other entries (media) are never inflated.
// The xml entry is inflated chunk by chunk and aborted as soon as it exceeds `cap` bytes, whatever its header claims.
export function docxDocumentXml(bytes: Uint8Array, fflate: any, cap = DOCX_XML_CAP): string {
  const parts: Uint8Array[] = []; let total = 0, found = false, bomb = false, err: unknown = null, done = false;
  try {
    const uz = new fflate.Unzip((file: any) => {
      if (file.name !== "word/document.xml" || found) return;          // never started -> never inflated
      found = true;
      if (typeof file.originalSize === "number" && file.originalSize > cap) { bomb = true; return; }
      file.ondata = (e: unknown, chunk: Uint8Array, final: boolean) => {
        if (e) { err = e; return; }
        if (bomb) return;
        total += chunk.length;
        if (total > cap) { bomb = true; parts.length = 0; try { file.terminate(); } catch { /* ignore */ } return; }
        parts.push(chunk);
        if (final) done = true;
      };
      file.start();
    });
    uz.register(fflate.UnzipInflate);
    const STEP = 1 << 20;   // 1 MiB slices so a bomb is stopped early
    for (let o = 0; o < bytes.length && !bomb; o += STEP) uz.push(bytes.subarray(o, Math.min(bytes.length, o + STEP)), o + STEP >= bytes.length);
  } catch {
    if (!bomb) throw new KbError("bad_document", "the DOCX file could not be opened (damaged zip)");
  }
  if (bomb) throw new KbError("too_large", `word/document.xml is larger than ${Math.round(cap / 1048576)} MiB uncompressed (possible zip bomb)`);
  if (err) throw new KbError("bad_document", "the DOCX file could not be opened (damaged zip)");
  if (!found || !done) throw new KbError("bad_document", "word/document.xml is missing in the DOCX file");
  const out = new Uint8Array(total); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return new TextDecoder("utf-8").decode(out);
}

// ---------------------------------------------------------------- HTML -> clean text
const NAMED_ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™", middot: "·", bull: "•", shy: "", zwnj: "", zwj: "" };
export function htmlUnescape(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z]{2,8});/g, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
    }
    return NAMED_ENT[e.toLowerCase()] ?? m;
  });
}
const DROP_TAGS = "script|style|noscript|template|svg|math|iframe|object|embed|canvas|head|video|audio|picture";
const BOILER_TAGS = "nav|footer|header|aside|form|menu|dialog|button|select|textarea";
function stripBlocks(h: string, tags: string): string {
  const re = new RegExp(`<(${tags})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>`, "gi");
  for (let i = 0; i < 6; i++) { const n = h.replace(re, " "); if (n === h) break; h = n; }   // repeated: nested blocks
  return h.replace(new RegExp(`<\\/?(${tags})\\b[^>]*>`, "gi"), " ");                       // unclosed leftovers
}
function tagsToText(h: string): string {
  return h
    .replace(/<h[1-6]\b[^>]*>/gi, "\n\n").replace(/<\/h[1-6]\s*>/gi, "\n\n")
    .replace(/<li\b[^>]*>/gi, "\n- ").replace(/<br\b[^>]*>/gi, "\n").replace(/<hr\b[^>]*>/gi, "\n\n")
    .replace(/<\/(td|th)\s*>/gi, "\t")
    .replace(/<\/?(p|div|section|article|main|tr|table|thead|tbody|ul|ol|dl|dt|dd|blockquote|pre|figure|figcaption|address|details|summary|caption|body|html)\b[^>]*>/gi, "\n\n")
    .replace(/<[^>]*>/g, "");
}
// Page title + readable text (headings, paragraphs and list items kept; scripts, styles, navigation, headers, footers,
// forms, comments and hidden elements dropped). JavaScript is NEVER executed; no headless browser.
export function htmlToText(html: string): { title: string; text: string } {
  let h = String(html ?? "").slice(0, 8 * 1024 * 1024);
  const tm = h.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  const title = tm ? normalize(htmlUnescape(tm[1].replace(/<[^>]*>/g, ""))).replace(/\s+/g, " ").slice(0, 200) : "";
  h = h.replace(/<!--[\s\S]*?-->/g, " ").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, " ").replace(/<!doctype[^>]*>/gi, " ");
  h = stripBlocks(h, DROP_TAGS);
  for (let i = 0; i < 3; i++) h = h.replace(/<([a-z][a-z0-9]*)\b[^>]*?\s(?:hidden|aria-hidden\s*=\s*["']?true["']?)[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const bm = h.match(/<body\b[^>]*>([\s\S]*)<\/body\s*>/i);
  let pick = stripBlocks(bm ? bm[1] : h, BOILER_TAGS);
  const mm = pick.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i) || pick.match(/<article\b[^>]*>([\s\S]*?)<\/article\s*>/i);
  if (mm && normalize(htmlUnescape(tagsToText(mm[1]))).replace(/\s/g, "").length >= 200) pick = mm[1];
  const text = normalize(htmlUnescape(tagsToText(pick)));
  return { title, text };
}

// Decodes a fetched body: charset from Content-Type, else <meta charset> (HTML), else UTF-8 (invalid bytes -> U+FFFD).
export function decodeBody(bytes: Uint8Array, contentType: string, isHtml: boolean): string {
  let cs = (/charset\s*=\s*["']?([A-Za-z0-9_.:-]{1,40})/i.exec(contentType || "") || [])[1] || "";
  if (!cs && isHtml) {
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
    cs = (/<meta[^>]+charset\s*=\s*["']?([A-Za-z0-9_.:-]{1,40})/i.exec(head) || [])[1] || "";
  }
  let dec: TextDecoder;
  try { dec = new TextDecoder(cs || "utf-8"); } catch { dec = new TextDecoder("utf-8"); }
  let s = dec.decode(bytes);
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return s;
}

// ---------------------------------------------------------------- SSRF guard
function v4parts(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((x) => x <= 255) ? p : null;
}
export function isPrivateIPv4(ip: string): boolean {
  const p = v4parts(ip); if (!p) return true;                       // unparsable -> treated as unsafe
  const [a, b, c] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) || a >= 224;                 // 224/4 multicast, 240/4 reserved, broadcast
}
// Expands an IPv6 literal (optionally with an embedded dotted IPv4 / zone id) to 8 16-bit groups; null if invalid.
export function parseIPv6(ip: string): number[] | null {
  let s = ip.replace(/^\[|\]$/g, "").toLowerCase();
  const zone = s.indexOf("%"); if (zone >= 0) s = s.slice(0, zone);
  if (!/^[0-9a-f:.]+$/.test(s) || s.split("::").length > 2) return null;
  if (s.includes(".")) {
    const lc = s.lastIndexOf(":"); const v4 = v4parts(s.slice(lc + 1)); if (!v4) return null;
    s = s.slice(0, lc + 1) + ((v4[0] << 8) | v4[1]).toString(16) + ":" + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const dbl = s.includes("::");
  const [l, r] = dbl ? s.split("::") : [s, ""];
  const left = l ? l.split(":") : [], right = r ? r.split(":") : [];
  const fill = 8 - left.length - right.length;
  if (dbl ? fill < 1 : fill !== 0) return null;
  const groups = [...left, ...Array(dbl ? fill : 0).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}
export function isPrivateIPv6(ip: string): boolean {
  const g = parseIPv6(ip); if (!g) return true;
  const v4 = () => `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  if (g.slice(0, 6).every((x) => x === 0)) return true;                                   // ::, ::1, ::a.b.c.d (v4-compatible)
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPrivateIPv4(v4());  // ::ffff:a.b.c.d mapped
  if (g[0] === 0x64 && g[1] === 0xff9b) return true;                                       // NAT64 64:ff9b::/96 and /48
  if (g[0] === 0x100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true;               // discard 100::/64
  if (g[0] === 0x2001 && g[1] < 0x200) return true;                                        // 2001::/23 (Teredo, benchmarking, ORCHID…)
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true;                                      // documentation
  if (g[0] === 0x2002) return true;                                                        // 6to4 (embeds any IPv4)
  if ((g[0] & 0xfe00) === 0xfc00) return true;                                             // ULA fc00::/7 (incl. fd00:ec2::254)
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true;               // link-local, site-local
  if ((g[0] & 0xff00) === 0xff00) return true;                                             // multicast
  return false;
}
export function isPrivateIp(addr: string): boolean { return addr.includes(":") ? isPrivateIPv6(addr) : isPrivateIPv4(addr); }

const BAD_HOST_SUFFIX = /(^|\.)(localhost|local|internal|intranet|corp|lan|home|home\.arpa|localdomain|test|invalid|example|onion)$/i;
export function hostAllowed(host: string, allow: string[]): boolean {
  if (!allow || !allow.length) return true;
  const h = host.toLowerCase().replace(/\.$/, "");
  return allow.some((d) => { const x = String(d).toLowerCase().replace(/^\*?\./, "").replace(/\.$/, ""); return !!x && (h === x || h.endsWith("." + x)); });
}

// Validates a URL for the fetcher: http/https, ports 80/443 only, no credentials, sane host, <= 2048 chars.
// IP literals in any encoding (decimal 2130706433, hex 0x7f.1, octal 0177.0.0.1, IPv6, IPv4-mapped IPv6) are normalized
// by the WHATWG URL parser first and then checked against the private ranges.
export function checkUrl(raw: string, allow: string[] = []): URL {
  const s = String(raw ?? "").trim();
  if (!s || s.length > 2048 || /[\u0000- \u007f]/.test(s)) throw new KbError("invalid_url", "invalid URL (spaces, control characters or longer than 2048)");
  let u: URL;
  try { u = new URL(s); } catch { throw new KbError("invalid_url", "invalid URL"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new KbError("invalid_url", "only http:// and https:// links are allowed");
  if (u.username || u.password || /^[a-z]+:\/\/[^/?#]*@/i.test(s)) throw new KbError("invalid_url", "links with a user name or password are not allowed");
  if (u.port && u.port !== "80" && u.port !== "443") throw new KbError("blocked_address", "only the standard ports 80 and 443 are allowed");
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new KbError("invalid_url", "the link has no host");
  if (host.startsWith("[")) { if (isPrivateIPv6(host)) throw new KbError("blocked_address", "private, local or reserved address"); }
  else if (/^[0-9.]+$/.test(host)) { if (isPrivateIPv4(host)) throw new KbError("blocked_address", "private, local or reserved address"); }
  else {
    if (!host.includes(".") || BAD_HOST_SUFFIX.test(host)) throw new KbError("blocked_address", "local or internal host names are not allowed");
    if (!/^[a-z0-9.-]+$/.test(host) || host.length > 253) throw new KbError("invalid_url", "invalid host name");
  }
  if (!hostAllowed(host, allow)) throw new KbError("domain_not_allowed", "this site is not in the allowed domain list (AI Settings)");
  u.hash = "";
  return u;
}

export type Resolver = (host: string) => Promise<string[]>;    // all A + AAAA addresses
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;
export const URL_MAX_BYTES = 5 * 1024 * 1024;
export const URL_TYPES: Record<string, "html" | "text" | "md" | "pdf"> = {
  "text/html": "html", "application/xhtml+xml": "html", "text/plain": "text", "text/markdown": "md", "text/x-markdown": "md", "application/pdf": "pdf",
};
export const FETCH_UA = "AhmedAldeibLMS-KnowledgeFetcher/1.0 (+https://ahmedaldeib.ly; admin-requested page import)";
export type FetchResult = { finalUrl: string; status: number; contentType: string; type: "html" | "text" | "md" | "pdf"; bytes: Uint8Array; hops: number };

// Resolves a host and refuses when ANY of its addresses is private (a rebinding-style mix of public + private records
// is refused). IP literals skip DNS.
export async function guardHost(u: URL, resolve: Resolver): Promise<string[]> {
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (u.hostname.startsWith("[") || /^[0-9.]+$/.test(host)) { if (isPrivateIp(host)) throw new KbError("blocked_address", "private, local or reserved address"); return [host]; }
  let addrs: string[];
  try { addrs = await resolve(host); } catch { throw new KbError("dns_failed", "the host name could not be resolved"); }
  if (!addrs.length) throw new KbError("dns_failed", "the host name could not be resolved");
  if (addrs.some(isPrivateIp)) throw new KbError("blocked_address", "the host name resolves to a private, local or reserved address");
  return addrs;
}

const cancelBody = async (r: Response) => { try { await r.body?.cancel(); } catch { /* ignore */ } };
// GET with: manual redirects (max 3, every hop re-validated + re-resolved), overall timeout, size cap while streaming,
// content-type allow-list, fixed User-Agent, no cookies / credentials / auth headers.
export async function safeFetch(raw: string, o: { resolve: Resolver; fetch: FetchLike; allow?: string[]; timeoutMs?: number; maxBytes?: number; maxRedirects?: number }): Promise<FetchResult> {
  const allow = o.allow ?? [], maxBytes = o.maxBytes ?? URL_MAX_BYTES, maxRedirects = o.maxRedirects ?? 3;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 10000);
  const tooLarge = () => new KbError("too_large", `the page is larger than ${Math.round(maxBytes / 1048576)} MB`);
  try {
    let u = checkUrl(raw, allow);
    for (let hop = 0; ; hop++) {
      await guardHost(u, o.resolve);
      if (ctl.signal.aborted) throw new KbError("timeout", "the site did not answer within 10 seconds");
      let res: Response;
      try {
        res = await o.fetch(u.href, { method: "GET", redirect: "manual", credentials: "omit", signal: ctl.signal,
          headers: { "User-Agent": FETCH_UA, "Accept": "text/html,application/xhtml+xml,text/plain,text/markdown,application/pdf;q=0.9", "Accept-Language": "ar,en;q=0.8" } });
      } catch (e) {
        if (ctl.signal.aborted || (e as Error)?.name === "AbortError") throw new KbError("timeout", "the site did not answer within 10 seconds");
        throw new KbError("fetch_failed", "the site could not be reached");
      }
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        await cancelBody(res);
        if (hop >= maxRedirects) throw new KbError("too_many_redirects", `more than ${maxRedirects} redirects`);
        let next: URL;
        try { next = new URL(res.headers.get("location")!, u); } catch { throw new KbError("invalid_url", "invalid redirect target"); }
        u = checkUrl(next.href, allow);
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        await cancelBody(res);
        throw new KbError("http_error", `the site answered HTTP ${res.status}` + (res.status === 401 || res.status === 403 ? " (login-protected pages are not supported)" : ""));
      }
      const base = (res.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
      const type = URL_TYPES[base];
      if (!type) { await cancelBody(res); throw new KbError("unsupported_type", `unsupported content type "${base.slice(0, 60) || "none"}" (HTML, plain text, Markdown or PDF only)`); }
      if (Number(res.headers.get("content-length") || "0") > maxBytes) { await cancelBody(res); throw tooLarge(); }
      const parts: Uint8Array[] = []; let total = 0;
      if (res.body) {
        const rd = res.body.getReader();
        try {
          for (;;) {
            const { done, value } = await rd.read();
            if (done) break;
            total += value.length;
            if (total > maxBytes) { try { await rd.cancel(); } catch { /* ignore */ } throw tooLarge(); }
            parts.push(value);
          }
        } catch (e) {
          if (e instanceof KbError) throw e;
          if (ctl.signal.aborted) throw new KbError("timeout", "the site did not answer within 10 seconds");
          throw new KbError("fetch_failed", "the download was interrupted");
        }
      }
      const bytes = new Uint8Array(total); let off = 0; for (const p of parts) { bytes.set(p, off); off += p.length; }
      if (type === "pdf" && !(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) throw new KbError("unsupported_type", "the link claims PDF but the content is not a PDF");
      return { finalUrl: u.href, status: res.status, contentType: base, type, bytes, hops: hop };
    }
  } finally { clearTimeout(timer); }
}

// Plain text of one PDF page (same rule as unpdf's extractText: item strings + line breaks on hasEOL).
export async function pdfPageText(pdf: any, n: number): Promise<string> {
  const page = await pdf.getPage(n);
  try {
    const tc = await page.getTextContent();
    return (tc.items as any[]).filter((it) => it && it.str != null).map((it) => it.str + (it.hasEOL ? "\n" : "")).join("");
  } finally { try { page.cleanup(); } catch { /* ignore */ } }
}
