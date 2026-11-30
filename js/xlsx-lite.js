/* قراءة وكتابة ملفات Excel (.xlsx) بلا مكتبات خارجية: الملف حزمة ZIP من ملفات XML.
   الكتابة: ZIP بدون ضغط (STORE) مع CRC32. القراءة: DecompressionStream("deflate-raw") + DOMParser.
   يُستخدم لاستيراد/تصدير المستخدمين والاشتراكات في لوحة المدير. */
(function () {
  "use strict";
  const enc = new TextEncoder(), dec = new TextDecoder("utf-8");
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const xe = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const colName = (i) => { let s = ""; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

  function zip(files) { /* files: [{name, data(Uint8Array)}] */
    const parts = [], central = []; let off = 0; const u16 = (n) => [n & 255, (n >> 8) & 255], u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    files.forEach((f) => {
      const name = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const lh = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 33, 0, ...u32(crc), ...u32(sz), ...u32(sz), ...u16(name.length), 0, 0]); /* علم 0x0800 = UTF-8 */
      parts.push(lh, name, f.data);
      central.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 33, 0, ...u32(crc), ...u32(sz), ...u32(sz), ...u16(name.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), name);
      off += lh.length + name.length + sz;
    });
    const cs = central.reduce((a, p) => a + p.length, 0);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), 0, 0]);
    return new Blob([...parts, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  /* rows: مصفوفة صفوف؛ الصف الأول رأس الجدول. rtl لاتجاه الورقة من اليمين. */
  function write(rows, opts) {
    opts = opts || {}; const sheet = xe((opts.sheet || "Sheet1").slice(0, 31));
    const widths = []; rows.forEach((r) => r.forEach((v, i) => { widths[i] = Math.min(60, Math.max(widths[i] || 8, String(v == null ? "" : v).length + 2)); }));
    const sd = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = colName(ci) + (ri + 1); if (v == null || v === "") return ""; const st = ri === 0 ? ' s="1"' : ""; if (typeof v === "number" && isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`; /* نصوص كاملة: تمنع تفسير الصيغ */ return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(v)}</t></is></c>`; }).join("")}</row>`).join("");
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${opts.rtl ? ' rightToLeft="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${sd}</sheetData></worksheet>`;
    const files = [
      ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheet}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1457D6"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`],
      ["xl/worksheets/sheet1.xml", sheetXml]
    ].map(([name, xml]) => ({ name, data: enc.encode(xml) }));
    return zip(files);
  }

  async function inflate(u8) { const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
  async function unzip(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf); let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("not a zip"); const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = {};
    if (n > 200) throw new Error("zip too large");
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const method = v.getUint16(p + 10, true), csz = v.getUint32(p + 20, true), usz = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (!/^(xl\/(workbook|sharedStrings)\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/worksheets\/[^/]+\.xml)$/.test(name)) continue;
      if (usz > 12 * 1024 * 1024) throw new Error("part too large");
      const ln = v.getUint16(lo + 26, true), le = v.getUint16(lo + 28, true), data = u8.subarray(lo + 30 + ln + le, lo + 30 + ln + le + csz);
      out[name] = method === 0 ? data : method === 8 ? await inflate(data) : null;
    }
    return out;
  }
  const xml = (u8) => new DOMParser().parseFromString(dec.decode(u8), "application/xml");
  const colIdx = (ref) => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const ch of m ? m[1] : "A") n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

  /* يعيد صفوف الورقة الأولى كمصفوفة نصوص (الأرقام كنص أيضًا). الحد الأقصى للصفوف والأعمدة لحماية المتصفح. */
  async function read(buf, maxRows) {
    const f = await unzip(buf); maxRows = maxRows || 5000;
    let sst = []; if (f["xl/sharedStrings.xml"]) sst = [...xml(f["xl/sharedStrings.xml"]).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent).join(""));
    let path = "xl/worksheets/sheet1.xml";
    if (f["xl/workbook.xml"] && f["xl/_rels/workbook.xml.rels"]) { const sh = xml(f["xl/workbook.xml"]).getElementsByTagName("sheet")[0], rid = sh && (sh.getAttribute("r:id") || sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")); const rel = [...xml(f["xl/_rels/workbook.xml.rels"]).getElementsByTagName("Relationship")].find((r) => r.getAttribute("Id") === rid); if (rel) { const t = rel.getAttribute("Target").replace(/^\//, ""); path = t.startsWith("xl/") ? t : "xl/" + t; } }
    if (!f[path]) { const alt = Object.keys(f).find((k) => /^xl\/worksheets\//.test(k)); if (!alt) throw new Error("no sheet"); path = alt; }
    const rows = []; const rs = xml(f[path]).getElementsByTagName("row");
    for (let i = 0; i < rs.length && rows.length < maxRows; i++) {
      const r = []; const cs = rs[i].getElementsByTagName("c");
      for (let j = 0; j < cs.length; j++) {
        const c = cs[j], ci = c.getAttribute("r") ? colIdx(c.getAttribute("r")) : j, t = c.getAttribute("t"); if (ci > 60) continue; let val = "";
        if (t === "s") val = sst[+((c.getElementsByTagName("v")[0] || {}).textContent)] || ""; else if (t === "inlineStr") val = [...c.getElementsByTagName("t")].map((x) => x.textContent).join(""); else { const vv = c.getElementsByTagName("v")[0]; val = vv ? vv.textContent : ""; if (t === "b") val = val === "1" ? "TRUE" : "FALSE"; }
        while (r.length < ci) r.push(""); r[ci] = String(val);
      }
      if (r.some((x) => String(x).trim() !== "")) rows.push(r);
    }
    return rows;
  }
  const download = (name, blob) => { const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); };
  window.XLSXLITE = { write, read, download };
})();
