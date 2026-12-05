// Unit tests for phase 2b of supabase/functions/ai-process-source/lib.ts: SSRF guard, safe fetch (mocked network),
// HTML -> text, charset decoding, incremental SHA-256, streaming chunker / batch cursor, DOCX single-entry extraction with
// zip-bomb cap, multi-page PDF batching. Run like ai_process_source_lib.test.ts (scratch folder with fflate@0.8.2 +
// unpdf@1.4.0, import path adjusted): node --experimental-strip-types --no-warnings ai_knowledge_links_lib.test.ts
import * as L from "../functions/ai-process-source/lib.ts";
import * as fflate from "fflate";
import { getDocumentProxy } from "unpdf";
import { createHash, randomBytes } from "node:crypto";

let pass = 0, fail = 0;
const t = (name: string, cond: boolean, info = "") => { if (cond) { pass++; console.log("PASS", name, info); } else { fail++; console.log("FAIL", name, info); } };
const code = (fn: () => unknown) => { try { fn(); return "ok"; } catch (e) { return e instanceof L.KbError ? e.code : "other:" + (e as Error).message; } };
const acode = async (fn: () => Promise<unknown>) => { try { await fn(); return "ok"; } catch (e) { return e instanceof L.KbError ? e.code : "other:" + (e as Error).message; } };

// ---------------------------------------------------------------- IP ranges
const priv4 = ["0.0.0.0", "10.1.2.3", "100.64.0.1", "100.127.255.254", "127.0.0.1", "127.255.255.255", "169.254.169.254", "172.16.0.1", "172.31.255.1",
  "192.0.0.1", "192.0.2.5", "192.168.1.1", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1", "239.1.1.1", "240.0.0.1", "255.255.255.255"];
t("IPv4 private/reserved ranges all blocked", priv4.every(L.isPrivateIPv4), priv4.filter((x) => !L.isPrivateIPv4(x)).join(","));
const pub4 = ["8.8.8.8", "1.1.1.1", "100.63.255.255", "100.128.0.1", "172.15.0.1", "172.32.0.1", "192.169.0.1", "151.101.1.1"];
t("IPv4 public addresses allowed", pub4.every((x) => !L.isPrivateIPv4(x)), pub4.filter(L.isPrivateIPv4).join(","));
const priv6 = ["::", "::1", "[::1]", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "::ffff:169.254.169.254", "::127.0.0.1", "64:ff9b::a00:1", "100::1",
  "2001:db8::1", "2001::1", "2002:7f00:1::", "fc00::1", "fd00:ec2::254", "fe80::1%eth0", "fec0::1", "ff02::1", "not-an-ip"];
t("IPv6 local/mapped/ULA/link-local/multicast/NAT64/6to4 blocked", priv6.every(L.isPrivateIPv6), priv6.filter((x) => !L.isPrivateIPv6(x)).join(","));
const pub6 = ["2606:4700:4700::1111", "2a00:1450:4001:80b::200e", "::ffff:8.8.8.8"];
t("IPv6 public addresses allowed", pub6.every((x) => !L.isPrivateIPv6(x)), pub6.filter(L.isPrivateIPv6).join(","));
t("parseIPv6 expands :: and embedded v4", JSON.stringify(L.parseIPv6("::ffff:1.2.3.4")) === JSON.stringify([0, 0, 0, 0, 0, 0xffff, 0x102, 0x304]) && L.parseIPv6("1:2:3:4:5:6:7:8:9") === null && L.parseIPv6("1::2::3") === null);

// ---------------------------------------------------------------- checkUrl (scheme, credentials, ports, encodings, names)
const blocked: [string, string][] = [
  ["http://127.0.0.1/", "blocked_address"], ["http://2130706433/", "blocked_address"], ["http://0x7f.0.0.1/", "blocked_address"], ["http://0x7f000001/", "blocked_address"],
  ["http://0177.0.0.1/", "blocked_address"], ["http://017700000001/", "blocked_address"], ["http://127.1/", "blocked_address"], ["http://[::1]/", "blocked_address"],
  ["http://[::ffff:127.0.0.1]/", "blocked_address"], ["http://[::ffff:a9fe:a9fe]/", "blocked_address"], ["http://169.254.169.254/latest/meta-data/", "blocked_address"],
  ["http://localhost/", "blocked_address"], ["http://foo.localhost/", "blocked_address"], ["http://metadata.google.internal/", "blocked_address"], ["http://printer.local/", "blocked_address"],
  ["http://intranet/", "blocked_address"], ["http://example.com:8080/", "blocked_address"], ["http://example.org:22/", "blocked_address"],
  ["http://user:pass@good.com/", "invalid_url"], ["http://good.com@127.0.0.1/", "invalid_url"], ["https://a@b.com/", "invalid_url"],
  ["ftp://good.com/x", "invalid_url"], ["file:///etc/passwd", "invalid_url"], ["javascript:alert(1)", "invalid_url"], ["data:text/html,hi", "invalid_url"],
  ["gopher://good.com/", "invalid_url"], ["http://good.com/a b", "invalid_url"], ["http://good.com/\u0000", "invalid_url"], ["https://x.com/" + "a".repeat(2100), "invalid_url"], ["", "invalid_url"],
];
for (const [u, c] of blocked) t("checkUrl rejects " + u.slice(0, 50), code(() => L.checkUrl(u)) === c, code(() => L.checkUrl(u)));
t("checkUrl accepts normal https with port 443 / http 80", code(() => L.checkUrl("https://www.pmi.org:443/learning?x=1#frag")) === "ok" && code(() => L.checkUrl("http://pmi.org:80/")) === "ok");
t("checkUrl drops the fragment", L.checkUrl("https://pmi.org/a#b").href === "https://pmi.org/a");
t("allow-list: subdomain ok, other site refused", code(() => L.checkUrl("https://learn.pmi.org/x", ["pmi.org"])) === "ok" && code(() => L.checkUrl("https://evilpmi.org/x", ["pmi.org"])) === "domain_not_allowed");
t("allow-list empty = any public site", L.hostAllowed("anything.com", []) && !L.hostAllowed("pmi.org.evil.com", ["pmi.org"]));

// ---------------------------------------------------------------- guardHost (DNS) incl. rebinding-style answers
const dns = (map: Record<string, string[]>) => async (h: string) => { if (!(h in map)) throw new Error("NXDOMAIN"); return map[h]; };
const R = dns({ "good.com": ["93.184.216.34"], "evil.com": ["10.0.0.5"], "mixed.com": ["93.184.216.34", "127.0.0.1"], "v6.com": ["2606:4700::1", "fd00::1"],
  "meta.com": ["169.254.169.254"], "empty.com": [], "redir.com": ["93.184.216.35"], "cdn.com": ["151.101.1.1"] });
t("guardHost public ok", await acode(() => L.guardHost(new URL("https://good.com/"), R)) === "ok");
t("guardHost name -> private IP blocked", await acode(() => L.guardHost(new URL("https://evil.com/"), R)) === "blocked_address");
t("guardHost mixed public+private records blocked (rebinding style)", await acode(() => L.guardHost(new URL("https://mixed.com/"), R)) === "blocked_address");
t("guardHost AAAA ULA blocked", await acode(() => L.guardHost(new URL("https://v6.com/"), R)) === "blocked_address");
t("guardHost metadata IP blocked", await acode(() => L.guardHost(new URL("https://meta.com/"), R)) === "blocked_address");
t("guardHost NXDOMAIN / no records -> dns_failed", await acode(() => L.guardHost(new URL("https://nope.com/"), R)) === "dns_failed" && await acode(() => L.guardHost(new URL("https://empty.com/"), R)) === "dns_failed");

// ---------------------------------------------------------------- safeFetch with a mocked network
type Route = { status?: number; headers?: Record<string, string>; body?: Uint8Array | string; delay?: number; chunks?: number };
const calls: { url: string; init: RequestInit }[] = [];
const net = (routes: Record<string, Route>) => async (url: string, init: RequestInit) => {
  calls.push({ url, init });
  const r = routes[url]; if (!r) throw new TypeError("connect failed");
  if (r.delay) await new Promise((res, rej) => { const tm = setTimeout(res, r.delay); (init.signal as AbortSignal)?.addEventListener("abort", () => { clearTimeout(tm); const e = new Error("aborted"); e.name = "AbortError"; rej(e); }); });
  const b = typeof r.body === "string" ? new TextEncoder().encode(r.body) : r.body ?? new Uint8Array();
  const n = r.chunks ?? 1, step = Math.ceil(b.length / n) || 1;
  const stream = new ReadableStream({ start(c) { for (let o = 0; o < b.length; o += step) c.enqueue(b.subarray(o, o + step)); c.close(); } });
  return new Response(r.status === 204 ? null : stream, { status: r.status ?? 200, headers: r.headers ?? { "content-type": "text/html; charset=utf-8" } });
};
const html = `<html><head><title>إدارة المخاطر | Risk</title><style>.x{}</style><script>alert("x")</script></head><body><nav>Home | Login</nav><header>Site header</header>
<main><h1>Risk Management</h1><p>إدارة المخاطر عملية منهجية لتحديد المخاطر وتحليلها والاستجابة لها خلال دورة حياة المشروع.</p><ul><li>Identify risks</li><li>Analyze risks</li></ul>
<p>The risk register records each risk, its owner and the planned response. ${"More text about responses. ".repeat(10)}</p></main><footer>© 2026 footer links</footer></body></html>`;
const routes: Record<string, Route> = {
  "https://good.com/page": { body: html },
  "https://good.com/r1": { status: 302, headers: { location: "/page" } },
  "https://good.com/toevil": { status: 301, headers: { location: "https://evil.com/x" } },
  "https://good.com/toip": { status: 307, headers: { location: "http://169.254.169.254/latest" } },
  "https://good.com/tocreds": { status: 302, headers: { location: "https://user:pw@good.com/page" } },
  "https://good.com/toport": { status: 302, headers: { location: "https://good.com:8443/page" } },
  "https://good.com/loop1": { status: 302, headers: { location: "/loop2" } }, "https://good.com/loop2": { status: 302, headers: { location: "/loop3" } },
  "https://good.com/loop3": { status: 302, headers: { location: "/loop4" } }, "https://good.com/loop4": { status: 302, headers: { location: "/page" } },
  "https://good.com/big": { body: new Uint8Array(L.URL_MAX_BYTES + 10).fill(65), headers: { "content-type": "text/plain" }, chunks: 20 },
  "https://good.com/bigcl": { body: "x", headers: { "content-type": "text/plain", "content-length": String(L.URL_MAX_BYTES + 1) } },
  "https://good.com/img": { body: "PNG", headers: { "content-type": "image/png" } },
  "https://good.com/notype": { body: "hello", headers: {} },
  "https://good.com/fakepdf": { body: "<html>", headers: { "content-type": "application/pdf" } },
  "https://good.com/404": { status: 404, body: "nf" }, "https://good.com/403": { status: 403, body: "no" },
  "https://good.com/slow": { body: "x", delay: 3000 },
  "https://good.com/md": { body: "# Title\n\nSome **markdown** text about scope.", headers: { "content-type": "text/markdown; charset=utf-8" } },
};
const F = net(routes);
const sf = (u: string, extra: Partial<Parameters<typeof L.safeFetch>[1]> = {}) => L.safeFetch(u, { resolve: R, fetch: F, timeoutMs: 1000, ...extra });
const ok1 = await sf("https://good.com/r1");
t("safeFetch follows a same-site redirect and reports final URL + status", ok1.finalUrl === "https://good.com/page" && ok1.status === 200 && ok1.type === "html" && ok1.hops === 1);
const lastCall = calls[calls.length - 1].init;
const hdr = new Headers(lastCall.headers as HeadersInit);
t("fixed User-Agent, no cookie / authorization headers, manual redirects, credentials omitted",
  hdr.get("user-agent") === L.FETCH_UA && !hdr.has("cookie") && !hdr.has("authorization") && lastCall.redirect === "manual" && lastCall.credentials === "omit");
t("redirect to a host resolving private -> blocked", await acode(() => sf("https://good.com/toevil")) === "blocked_address");
t("redirect to metadata IP -> blocked", await acode(() => sf("https://good.com/toip")) === "blocked_address");
t("redirect with credentials -> invalid_url", await acode(() => sf("https://good.com/tocreds")) === "invalid_url");
t("redirect to non-standard port -> blocked", await acode(() => sf("https://good.com/toport")) === "blocked_address");
t("more than 3 redirects -> too_many_redirects", await acode(() => sf("https://good.com/loop1")) === "too_many_redirects");
t("redirect to a domain outside the allow-list -> domain_not_allowed", await acode(() => sf("https://good.com/toevil", { allow: ["good.com"] })) === "domain_not_allowed");
t("body > 5 MB while streaming -> too_large", await acode(() => sf("https://good.com/big")) === "too_large");
t("Content-Length > 5 MB -> too_large", await acode(() => sf("https://good.com/bigcl")) === "too_large");
t("image -> unsupported_type", await acode(() => sf("https://good.com/img")) === "unsupported_type");
t("missing content-type -> unsupported_type", await acode(() => sf("https://good.com/notype")) === "unsupported_type");
t("fake PDF -> unsupported_type", await acode(() => sf("https://good.com/fakepdf")) === "unsupported_type");
t("HTTP 404 -> http_error", await acode(() => sf("https://good.com/404")) === "http_error");
t("HTTP 403 -> http_error (login-protected)", await acode(() => sf("https://good.com/403")) === "http_error");
t("slow site -> timeout", await acode(() => sf("https://good.com/slow")) === "timeout");
t("connection error -> fetch_failed", await acode(() => sf("https://cdn.com/x")) === "fetch_failed");
t("private literal never reaches the network", await acode(() => sf("http://10.0.0.1/")) === "blocked_address" && !calls.some((c) => c.url.includes("10.0.0.1")));
const md = await sf("https://good.com/md");
t("markdown accepted as md", md.type === "md" && new TextDecoder().decode(md.bytes).startsWith("# Title"));

// ---------------------------------------------------------------- HTML -> text
const h = L.htmlToText(html);
t("html title kept", h.title === "إدارة المخاطر | Risk", h.title);
t("html main content kept (Arabic + English, headings, list items)", h.text.includes("Risk Management") && h.text.includes("إدارة المخاطر عملية منهجية") && h.text.includes("- Identify risks") && h.text.includes("risk register"));
t("html boilerplate removed (script/style/nav/header/footer)", !/alert|\.x\{|Home \| Login|Site header|footer links/.test(h.text), JSON.stringify(h.text.slice(0, 80)));
const h2 = L.htmlToText(`<body><div hidden>SECRET-HIDDEN</div><!-- comment SECRET --><p>Tom &amp; Jerry &#1575;&#x644; &nbsp;ok &lt;b&gt;</p><template>T</template><noscript>NS</noscript></body>`);
t("hidden/comment/template/noscript dropped, entities decoded", !/SECRET|NS\b|\bT\b/.test(h2.text) && h2.text.includes("Tom & Jerry ال") && h2.text.includes("<b>"), JSON.stringify(h2.text));
const h3 = L.htmlToText("<html><body><div id=app></div><script src=app.js></script></body></html>");
t("JS-only page yields no text (-> no_text_extracted)", h3.text.replace(/\s/g, "").length < 20);
const cp1256 = new Uint8Array([0xc7, 0xe1, 0xe3, 0xd4, 0xd1, 0xe6, 0xda]);   // "المشروع" in windows-1256
t("charset windows-1256 from Content-Type", L.decodeBody(cp1256, "text/html; charset=windows-1256", true) === "المشروع", L.decodeBody(cp1256, "text/html; charset=windows-1256", true));
t("charset from <meta>", L.decodeBody(new Uint8Array([...new TextEncoder().encode('<meta charset="windows-1256">'), ...cp1256]), "text/html", true).endsWith("المشروع"));
t("unknown charset falls back to UTF-8", L.decodeBody(new TextEncoder().encode("نص"), "text/plain; charset=x-bogus", false) === "نص");

// ---------------------------------------------------------------- SHA-256 streaming
const sh = (s: string) => createHash("sha256").update(s).digest("hex");
t("sha256 empty + abc", new L.Sha256().hex() === sh("") && new L.Sha256().update("abc").hex() === sh("abc"));
let shaOk = true;
for (let i = 0; i < 40; i++) {
  const s = randomBytes(1 + Math.floor(Math.random() * 3000)).toString("base64") + " إدارة " + "x".repeat(i * 13);
  let st: L.ShaState | null = null; let o = 0;
  while (o < s.length) { const n = 1 + Math.floor(Math.random() * 200); const x = new L.Sha256(st); x.update(s.slice(o, o + n)); st = JSON.parse(JSON.stringify(x.state())); o += n; }
  if (new L.Sha256(st).hex() !== sh(s)) { shaOk = false; break; }
}
t("sha256 with JSON-serialized state across random splits == node crypto (40 cases, Arabic)", shaOk);
t("sha256 boundary lengths 55/56/63/64/65", [55, 56, 63, 64, 65, 119, 120].every((n) => new L.Sha256().update("a".repeat(n)).hex() === sh("a".repeat(n))));

// ---------------------------------------------------------------- chunker streaming == one pass (batch cursor)
const para = (i: number) => `Paragraph ${i}. ` + "إدارة المخاطر تحدد وتحلل وتستجيب للمخاطر. Project risk management. ".repeat(3 + (i % 5));
const pages: L.Page[] = Array.from({ length: 37 }, (_, i) => ({ page: i + 1, text: i % 9 === 4 ? "" : Array.from({ length: 1 + (i % 4) }, (_, k) => para(i * 10 + k)).join("\n\n") }));
const once = L.chunkPages(pages);
let same = true;
for (let trial = 0; trial < 25 && same; trial++) {
  let state: L.ChunkerState | null = null, p = 0; const got: L.Chunk[] = [];
  while (p < pages.length) {
    const n = 1 + Math.floor(Math.random() * 7);
    const c = new L.Chunker({}, state); got.push(...c.push(pages.slice(p, p + n))); p += n;
    state = JSON.parse(JSON.stringify(c.state()));
    if (p >= pages.length) got.push(...new L.Chunker({}, state).finish());
  }
  same = JSON.stringify(got) === JSON.stringify(once);
}
t("streaming chunker over random page batches (cursor JSON round-trip) == single pass (25 trials)", same, "chunks=" + once.length);
t("ordinals contiguous across batches", once.every((c, i) => c.ordinal === i));
t("nextPagesPerBatch adapts within 3..25", L.nextPagesPerBatch(10, 10, 60000) === 3 && L.nextPagesPerBatch(10, 10, 100) === 25 && L.nextPagesPerBatch(10, 10, 6000) === 10 && L.nextPagesPerBatch(0, 0, 0) === 10);
const est = L.estimateFromChars(900000);
t("estimate: 900k chars -> 1000 chunks, ~330k tokens", est.est_chunks === 1000 && est.est_tokens > 300000 && est.est_tokens < 400000, JSON.stringify(est));

// ---------------------------------------------------------------- DOCX: single entry, media never inflated, zip bomb capped
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const docXml = (paras: string[]) => `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${paras.map((p) => `<w:p><w:r><w:t>${esc(p)}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`;
const media = randomBytes(3 * 1024 * 1024);
const docx = fflate.zipSync({ "[Content_Types].xml": fflate.strToU8("<Types/>"), "word/media/image1.png": [media, { level: 0 }], "word/document.xml": fflate.strToU8(docXml(["إدارة النطاق", "Scope & WBS"])) });
const x1 = L.docxDocumentXml(docx, fflate);
t("docx: word/document.xml extracted next to 3 MB of media", L.docxXmlToText(x1).includes("إدارة النطاق") && L.docxXmlToText(x1).includes("Scope & WBS"));
// streamed zip (data descriptors, sizes unknown in local headers) as written by streaming zip tools
const streamed: Uint8Array[] = []; const zz = new fflate.Zip((err: unknown, d: Uint8Array) => { if (!err) streamed.push(d); });
const e1 = new fflate.ZipDeflate("word/media/a.bin", { level: 1 }); zz.add(e1); e1.push(randomBytes(500000), true);
const e2 = new fflate.ZipDeflate("word/document.xml", { level: 6 }); zz.add(e2); e2.push(fflate.strToU8(docXml(["Streamed docx paragraph"])), true); zz.end();
const sz = new Uint8Array(streamed.reduce((a, b) => a + b.length, 0)); { let o = 0; for (const b of streamed) { sz.set(b, o); o += b.length; } }
t("docx: streamed zip with data descriptors works", code(() => L.docxDocumentXml(sz, fflate)) === "ok" && L.docxXmlToText(L.docxDocumentXml(sz, fflate)).includes("Streamed docx paragraph"));
const bombXml = new Uint8Array(60 * 1024 * 1024).fill(0x20);   // 60 MB of spaces -> compresses to ~60 KB
const bomb = fflate.zipSync({ "word/document.xml": [bombXml, { level: 9 }] });
t("docx zip bomb: tiny file, 60 MB xml -> too_large (cap 40 MiB)", bomb.length < 1024 * 1024 && code(() => L.docxDocumentXml(bomb, fflate)) === "too_large", "zip=" + bomb.length);
// lying header: streamed entry (no size in local header) of 50 MB, cap 1 MiB -> aborted while inflating
const lying: Uint8Array[] = []; const zl = new fflate.Zip((err: unknown, d: Uint8Array) => { if (!err) lying.push(d); });
const e3 = new fflate.ZipDeflate("word/document.xml", { level: 9 }); zl.add(e3); e3.push(new Uint8Array(50 * 1024 * 1024).fill(0x41), true); zl.end();
const ly = new Uint8Array(lying.reduce((a, b) => a + b.length, 0)); { let o = 0; for (const b of lying) { ly.set(b, o); o += b.length; } }
const mem0 = process.memoryUsage().rss;
t("docx bomb without size in header is stopped while inflating", code(() => L.docxDocumentXml(ly, fflate, 1024 * 1024)) === "too_large", "rss+" + Math.round((process.memoryUsage().rss - mem0) / 1048576) + "MB");
t("docx without document.xml -> bad_document", code(() => L.docxDocumentXml(fflate.zipSync({ "a.txt": fflate.strToU8("x") }), fflate)) === "bad_document");
t("docx damaged zip -> bad_document", code(() => L.docxDocumentXml(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]), fflate)) === "bad_document");

// ---------------------------------------------------------------- multi-page PDF: page batches == whole document
function makePdf(pages: string[]): Uint8Array {
  const objs: string[] = []; const add = (s: string) => { objs.push(s); return objs.length; };
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"); const pageIds: number[] = [];
  const pagesId = objs.length + 1 + pages.length * 2;
  for (const txt of pages) {
    const ops = txt.split("\n").map((l, i) => `BT /F1 10 Tf 40 ${770 - i * 13} Td (${l.replace(/[()\\]/g, "\\$&")}) Tj ET`).join("\n");
    const content = add(`<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
    pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  const pagesObj = add(`<< /Type /Pages /Kids [${pageIds.map((i) => i + " 0 R").join(" ")}] /Count ${pageIds.length} >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);
  let out = "%PDF-1.4\n"; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
const NP = 120;
const pdfPagesTxt = Array.from({ length: NP }, (_, i) => Array.from({ length: 40 }, (_, k) => `Page ${i + 1} line ${k + 1}: scope schedule cost quality resources risk procurement stakeholders.`).join("\n"));
const pdfBytes = makePdf(pdfPagesTxt);
const tp = Date.now();
const doc = await getDocumentProxy(pdfBytes.slice());   // pdf.js detaches the buffer it is given
const allPages: L.Page[] = []; for (let p = 1; p <= doc.numPages; p++) allPages.push({ page: p, text: L.normalize(await L.pdfPageText(doc, p)) });
const refHash = createHash("sha256").update(allPages.map((p) => p.text).join("\n\n")).digest("hex");
const refChunks = L.chunkPages(allPages);
// batched: fresh document object per batch (like separate invocations), cursor JSON round-trip
let cur: any = { page_next: 1, ppb: 10, chunker: null, sha: null, first: true };
const got: L.Chunk[] = []; let batches = 0;
while (cur.page_next <= NP) {
  const d = await getDocumentProxy(pdfBytes.slice());
  const ch = new L.Chunker({}, cur.chunker), sha = new L.Sha256(cur.sha);
  const from = cur.page_next, to = Math.min(NP, from + cur.ppb - 1); const t0 = Date.now();
  for (let p = from; p <= to; p++) { const tx = L.normalize(await L.pdfPageText(d, p)); sha.update(cur.first ? tx : "\n\n" + tx); cur.first = false; got.push(...ch.push([{ page: p, text: tx }])); }
  if (to >= NP) got.push(...ch.finish());
  await d.destroy(); batches++;
  cur = JSON.parse(JSON.stringify({ ...cur, page_next: to + 1, ppb: L.nextPagesPerBatch(cur.ppb, to - from + 1, Date.now() - t0), chunker: ch.state(), sha: sha.state() }));
  if (to >= NP) cur.hash = new L.Sha256(cur.sha).hex();
}
t(`multi-page PDF (${NP} pages, ${pdfBytes.length} bytes) processed in ${batches} page batches`, batches > 1 && doc.numPages === NP);
t("PDF batched hash == sha256(all pages joined) (approval reset logic unchanged)", cur.hash === refHash);
t("PDF batched chunks == single pass chunks (no gap / no duplicate)", JSON.stringify(got) === JSON.stringify(refChunks), `chunks=${refChunks.length} ${Date.now() - tp}ms`);
t("PDF chunk page numbers are real pages", got.every((c) => c.page! >= 1 && c.page! <= NP) && got[got.length - 1].page === NP);

// ---------------------------------------------------------------- size limits
t("sniff: exactly 50 MiB ok, 50 MiB + 1 -> file_too_large", code(() => L.sniff(new Uint8Array(L.MAX_FILE_BYTES).fill(65), "text/plain")) === "ok" && code(() => L.sniff(new Uint8Array(L.MAX_FILE_BYTES + 1).fill(65), "text/plain")) === "file_too_large");
t("caps: 5000 chunks / 1500 pages", L.MAX_CHUNKS === 5000 && L.MAX_PAGES === 1500);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
