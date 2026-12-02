// Pure helpers of ai-process-source (no Deno / network APIs): file sniffing, text decoding, DOCX XML parsing,
// normalization, chunking, token estimation, vector normalization, hashing and provider error mapping.
// Kept separate so it can be unit-tested with Node (`node --experimental-strip-types`).

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_CHUNKS = 600;
export const MAX_PAGES = 500;
export const EMBED_DIMS = 768;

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
  if (bytes.length > MAX_FILE_BYTES) throw new KbError("file_too_large", "file larger than 10 MiB");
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
export function chunkPages(pages: Page[], opts: { target?: number; max?: number; overlap?: number } = {}): Chunk[] {
  const target = opts.target ?? 1000, max = opts.max ?? 1200, overlap = opts.overlap ?? 150;
  const units: { page: number | null; text: string }[] = [];
  for (const pg of pages) {
    const paras = String(pg.text ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    for (const p of paras) for (const piece of splitLong(p, max)) units.push({ page: pg.page, text: piece });
  }
  const chunks: Chunk[] = [];
  let cur = "", curPage: number | null = null, carry = "";
  const flush = () => {
    const body = cur.trim();
    if (!body) return;
    const content = (carry ? carry + "\n" : "") + body;
    chunks.push({ ordinal: chunks.length, page: curPage, content, token_estimate: estimateTokens(content) });
    carry = tail(body, overlap);
    cur = ""; curPage = null;
  };
  for (const u of units) {
    if (cur && cur.length + 2 + u.text.length > target) flush();
    if (!cur) curPage = u.page;
    cur = cur ? cur + "\n\n" + u.text : u.text;
    if (cur.length >= max) flush();
  }
  flush();
  return chunks.filter((c) => c.content.replace(/\s/g, "").length >= 3).map((c, i) => ({ ...c, ordinal: i }));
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
