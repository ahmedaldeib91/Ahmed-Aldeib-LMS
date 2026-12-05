// Local unit tests for supabase/functions/ai-process-source/lib.ts + the same unpdf/fflate calls index.ts makes.
// Run (Node >= 22.6): in a scratch folder `npm i fflate@0.8.2 unpdf@1.4.0`, copy this file next to node_modules with the import
// path adjusted, then `node --experimental-strip-types --no-warnings ai_process_source_lib.test.ts`. Last run 2026-12-02: 36 passed; 2026-12-03 (50 MiB / 5000-chunk caps): 36 passed.
import * as L from "../functions/ai-process-source/lib.ts";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { extractText, getDocumentProxy } from "unpdf";

let pass = 0, fail = 0;
const t = (name: string, cond: boolean, info = "") => { if (cond) { pass++; console.log("PASS", name, info); } else { fail++; console.log("FAIL", name, info); } };
const throwsCode = (fn: () => unknown, code: string) => { try { fn(); return false; } catch (e) { return e instanceof L.KbError && e.code === code; } };

// ---------- minimal PDF writer (Helvetica, one text block per page)
function makePdf(pages: string[]): Uint8Array {
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds: number[] = [];
  const pagesId = objs.length + 1 + pages.length * 2;
  for (const txt of pages) {
    const lines = txt.split("\n");
    const ops = lines.map((l, i) => `BT /F1 12 Tf 50 ${750 - i * 16} Td (${l.replace(/[()\\]/g, "\\$&")}) Tj ET`).join("\n");
    const content = add(`<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
    pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  const pagesObj = add(`<< /Type /Pages /Kids [${pageIds.map((i) => i + " 0 R").join(" ")}] /Count ${pageIds.length} >>`);
  if (pagesObj !== pagesId) throw new Error("pages id mismatch");
  const catalog = add(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);
  let out = "%PDF-1.4\n"; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
async function pdfPages(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes);
  const r = await extractText(pdf, { mergePages: false });
  return { total: pdf.numPages, texts: Array.isArray(r.text) ? r.text : [String(r.text)] };
}
// ---------- minimal DOCX
function makeDocx(paras: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const body = paras.map((p) => `<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r><w:r><w:tab/><w:t>x</w:t></w:r></w:p>`).join("");
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:p/></w:body></w:document>`;
  return zipSync({
    "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "word/document.xml": strToU8(doc),
  });
}

const PDF = "application/pdf", DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// ---------- sniff / magic bytes
const pdfBytes = makePdf(["Project scope management defines what is included.\nThe WBS decomposes deliverables.", "Risk register lists identified risks (owner, response)."]);
t("sniff pdf ok", L.sniff(pdfBytes, PDF) === "pdf");
t("sniff pdf declared but txt bytes -> type_mismatch", throwsCode(() => L.sniff(new TextEncoder().encode("hello"), PDF), "type_mismatch"));
t("sniff docx declared but pdf bytes -> type_mismatch", throwsCode(() => L.sniff(pdfBytes, DOCX), "type_mismatch"));
t("sniff txt with NUL -> type_mismatch", throwsCode(() => L.sniff(new Uint8Array([104, 0, 105]), "text/plain"), "type_mismatch"));
t("sniff empty -> empty_file", throwsCode(() => L.sniff(new Uint8Array(), "text/plain"), "empty_file"));
t("sniff unsupported mime", throwsCode(() => L.sniff(pdfBytes, "image/png"), "unsupported_type"));
t("sniff > 10 MiB -> file_too_large", throwsCode(() => L.sniff(new Uint8Array(L.MAX_FILE_BYTES + 1).fill(65), "text/plain"), "file_too_large"));

// ---------- utf-8
t("decodeUtf8 strips BOM + Arabic", L.decodeUtf8(new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("إدارة")])) === "إدارة");
t("decodeUtf8 invalid -> bad_encoding", throwsCode(() => L.decodeUtf8(new Uint8Array([0xff, 0xfe, 0x41])), "bad_encoding"));

// ---------- docx
const docx = makeDocx(["إدارة نطاق المشروع & التخطيط", "Second <paragraph> about risks"]);
t("sniff docx ok", L.sniff(docx, DOCX) === "docx");
const files = unzipSync(docx, { filter: (f) => f.name === "word/document.xml" && f.originalSize <= 40 * 1024 * 1024 });
const dtext = L.docxXmlToText(new TextDecoder().decode(files["word/document.xml"]));
t("docx paragraphs + entities + tab", dtext.includes("إدارة نطاق المشروع & التخطيط\tx") && dtext.includes("Second <paragraph> about risks"), JSON.stringify(dtext.slice(0, 80)));

// ---------- pdf (unpdf, same calls as index.ts)
const pp = await pdfPages(pdfBytes);
t("pdf per-page text", pp.total === 2 && pp.texts.length === 2 && /scope management/.test(pp.texts[0]) && /Risk register/.test(pp.texts[1]), JSON.stringify(pp.texts.map((x) => x.slice(0, 40))));
const empty = await pdfPages(makePdf([""]));
const emptyNorm = empty.texts.map(L.normalize).join("");
t("scanned-like PDF yields no text (-> no_text_extracted in pipeline)", emptyNorm.replace(/\s/g, "").length < 20, JSON.stringify(emptyNorm));
let bad = false; try { await getDocumentProxy(new TextEncoder().encode("%PDF-1.4 garbage")); } catch { bad = true; }
t("damaged PDF rejected by parser (-> bad_document)", bad);

// ---------- normalize
const pres = "ﻻﺍﻟﻤﺸﺮﻭﻊ"; // presentation forms
const n1 = L.normalize("  مـــشروع​  test\r\n\r\n\r\n\r\nline2\t\tx " + pres);
t("normalize tatweel/zero-width/whitespace", n1.startsWith("مشروع test\n\nline2 x"), JSON.stringify(n1));
t("normalize NFKC presentation forms -> base letters", !/[ﭐ-﷿ﹰ-﻿]/.test(n1), JSON.stringify(n1.slice(-12)));

// ---------- chunking
const para = (i: number) => `Paragraph ${i}. ` + "Project risk management identifies, analyzes and responds to risks. ".repeat(6);
const pages: L.Page[] = [{ page: 1, text: [1, 2, 3, 4].map(para).join("\n\n") }, { page: 2, text: [5, 6, 7].map(para).join("\n\n") }];
const ch = L.chunkPages(pages);
t("chunks produced", ch.length >= 3, "n=" + ch.length);
t("chunk sizes <= 1200+150+2", ch.every((c) => c.content.length <= 1352), JSON.stringify(ch.map((c) => c.content.length)));
t("chunk ordinals contiguous", ch.every((c, i) => c.ordinal === i));
t("chunk page metadata kept (1 then 2)", ch[0].page === 1 && ch[ch.length - 1].page === 2, JSON.stringify(ch.map((c) => c.page)));
t("chunks overlap (next starts with tail of previous)", ch.slice(1).every((c, i) => { const prevTail = ch[i].content.slice(-60); return c.content.includes(prevTail.slice(-30)); }));
const longAr = ("إدارة المخاطر هي عملية منهجية لتحديد المخاطر وتحليلها والاستجابة لها؟ ").repeat(60);
const ca = L.chunkPages([{ page: null, text: longAr }]);
t("long Arabic paragraph split on sentence boundaries", ca.length >= 3 && ca.every((c) => c.content.length <= 1352), "n=" + ca.length);
const noSpace = "x".repeat(5000);
const cn = L.chunkPages([{ page: null, text: noSpace }]);
t("text without spaces hard-split", cn.length >= 4 && cn.every((c) => c.content.length <= 1352), "n=" + cn.length);
t("QA small text -> 1 chunk", L.chunkPages([{ page: null, text: "السؤال: ما هو WBS؟\nالإجابة: تجزئة هرمية للنطاق." }]).length === 1);
t("empty pages -> 0 chunks", L.chunkPages([{ page: 1, text: "" }, { page: 2, text: "  " }]).length === 0);
const big = L.chunkPages([{ page: null, text: Array.from({ length: 12000 }, (_, i) => para(i)).join("\n\n") }]);
t("cap check input: very long text exceeds MAX_CHUNKS (pipeline -> too_many_chunks)", big.length > L.MAX_CHUNKS, "n=" + big.length);

// ---------- vectors / hash / errors / scrub
const v = L.l2normalize([3, 4]);
t("l2normalize", Math.abs(v[0] - 0.6) < 1e-6 && Math.abs(v[1] - 0.8) < 1e-6);
t("l2normalize zero -> bad_embedding", throwsCode(() => L.l2normalize([0, 0]), "bad_embedding"));
const h1 = await L.sha256Hex("abc");
t("sha256", h1 === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
t("embedErrorCode 404 -> model_not_found", L.embedErrorCode(404, "") === "model_not_found");
t("embedErrorCode 400 unsupported -> model_not_found", L.embedErrorCode(400, "INVALID_ARGUMENT models/gemini-x is not supported for embedContent") === "model_not_found");
t("embedErrorCode 400 key -> auth_failed", L.embedErrorCode(400, "INVALID_ARGUMENT API key not valid") === "auth_failed");
t("embedErrorCode 429 quota", L.embedErrorCode(429, "RESOURCE_EXHAUSTED quota") === "quota_exceeded");
t("embedErrorCode 503", L.embedErrorCode(503, "") === "upstream_unavailable");
t("retryable 429/500 not 400", L.retryable(429) && L.retryable(500) && !L.retryable(400));
const key = "AI" + "zaSyA1234567890abcdefghijklmnopqrstu"; // fake, assembled so secret scanners do not flag it
t("scrub masks key and AIza tokens", !L.scrub(`bad key ${key} and key=${key}`, key).includes("AIza"), L.scrub(`bad key ${key}`, key));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
