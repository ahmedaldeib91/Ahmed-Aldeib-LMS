/* علامة بريد المتدرب المائية على ملفات PDF للدروس: الهندسة (الموضع) + الختم بـ pdf-lib + تنزيل المتدرب.
   الإعداد لكل ملف في جدول pdf_watermark_configs (يُفعَّل فقط بعد اعتماد المدير؛ بدونه تُطبَّق الافتراضات).
   المكتبتان (pdf-lib للختم وpdf.js للمعاينة) محليتان في js/vendor وتُحمَّلان عند الحاجة فقط. */
(function () {
  "use strict";
  const DEF = { mode: "default", x_pct: 4, y_pct: 8, box_height_pt: 56, gap_pt: 4, margin_pt: 24, font_size: 7.5, color: "#9aa3b2", opacity: 0.7, align: "left", rotation: 0, exclude_cover: true, preview_page: 2 };
  const NUM = ["x_pct", "y_pct", "box_height_pt", "gap_pt", "margin_pt", "font_size", "opacity", "rotation", "preview_page"];
  const loaded = {};
  const script = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.async = true; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error("load " + src)); }; document.head.appendChild(s); }));
  const libPdf = () => (window.PDFLib ? Promise.resolve(window.PDFLib) : script("js/vendor/pdf-lib.min.js?v=1").then(() => window.PDFLib));
  const libJs = () => (window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : script("js/vendor/pdf.min.js?v=1").then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js?v=1"; return window.pdfjsLib; }));

  function norm(row) {
    const c = Object.assign({}, DEF);
    if (row) { Object.keys(DEF).forEach((k) => { if (row[k] != null) c[k] = row[k]; }); NUM.forEach((k) => { c[k] = Number(c[k]); if (!isFinite(c[k])) c[k] = DEF[k]; }); }
    c.exclude_cover = c.exclude_cover !== false; if (!/^#[0-9a-fA-F]{6}$/.test(c.color)) c.color = DEF.color; if (!/^(left|center|right)$/.test(c.align)) c.align = "left";
    return c;
  }
  /* نقطة بداية النص (يسار خط الأساس) بالنقاط من أسفل-يسار الصفحة كما تُرى (vw×vh). الهامش يحصر النص داخل الصفحة. */
  function layout(c, vw, vh, tw) {
    let ax, ay;
    if (c.mode === "custom") { ax = c.x_pct / 100 * vw; ay = c.y_pct / 100 * vh; }
    else { ay = c.box_height_pt + c.gap_pt; ax = c.align === "center" ? vw / 2 : c.align === "right" ? vw - c.margin_pt : c.margin_pt; }
    let x = c.align === "center" ? ax - tw / 2 : c.align === "right" ? ax - tw : ax; const m = c.margin_pt;
    x = vw - 2 * m - tw < 0 ? (vw - tw) / 2 : Math.max(m, Math.min(x, vw - m - tw));
    ay = Math.max(m, Math.min(ay, vh - m - c.font_size));
    return { x, y: ay };
  }
  /* مستطيل النص المحيط (مع الدوران) بالنقاط */
  function bbox(c, x, y, tw) {
    const fs = c.font_size, t = c.rotation * Math.PI / 180, pts = [[0, -0.22 * fs], [tw, -0.22 * fs], [tw, 0.8 * fs], [0, 0.8 * fs]].map(([px, py]) => [x + px * Math.cos(t) - py * Math.sin(t), y + px * Math.sin(t) + py * Math.cos(t)]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  const clean = (s) => String(s || "").replace(/[^\x20-\x7E]/g, "?");
  const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

  async function measurer() {
    const L = await libPdf(), d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica);
    return (t, s) => f.widthOfTextAtSize(clean(t), s);
  }
  /* ختم كل الصفحات (عدا الغلاف إن طُلب). يدعم اتجاه/تدوير الصفحة وCropBox وأحجامًا مختلفة */
  async function stamp(bytes, cfgRow, text) {
    const L = await libPdf(), c = norm(cfgRow), doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true }), font = await doc.embedFont(L.StandardFonts.Helvetica);
    const t = clean(text), tw = font.widthOfTextAtSize(t, c.font_size), [r, g, b] = hex(c.color), pages = doc.getPages();
    pages.forEach((p, i) => {
      if (c.exclude_cover && i === 0 && pages.length > 1) return;
      const cb = p.getCropBox(), W = cb.width, H = cb.height, ang = ((p.getRotation().angle % 360) + 360) % 360, vw = ang % 180 ? H : W, vh = ang % 180 ? W : H;
      const pos = layout(c, vw, vh, tw);
      const m = ang === 90 ? [W - pos.y, pos.x] : ang === 180 ? [W - pos.x, H - pos.y] : ang === 270 ? [pos.y, H - pos.x] : [pos.x, pos.y];
      p.drawText(t, { x: cb.x + m[0], y: cb.y + m[1], size: c.font_size, font, color: L.rgb(r, g, b), opacity: c.opacity, rotate: L.degrees(c.rotation + ang) });
    });
    return doc.save();
  }
  async function configFor(fileId) {
    const C = window.CLOUD;
    try { const { data } = await C.client.from("pdf_watermark_configs").select("*").eq("file_id", fileId).eq("approved", true).maybeSingle(); return data || null; } catch (e) { return null; }
  }
  const isPdf = (name, mime) => mime === "application/pdf" || /\.pdf$/i.test(name || "");
  /* تنزيل المتدرب: إن كانت الحماية والعلامة مفعّلتين يُختم الملف قبل التنزيل. يُرجع true إذا تولّى التنزيل. */
  async function download(f) {
    const C = window.CLOUD; if (!isPdf(f.file_name, f.mime_type) || !C || !C.user) return false;
    let pc = null; try { pc = window.PROT && PROT.config ? await PROT.config() : null; } catch (e) { pc = null; }
    if (pc && (!pc.enabled || !pc.watermark)) return false;
    const email = C.user.email; if (!email) return false;
    const url = await C.fileUrl(f.storage_path, f.file_name), res = await fetch(url); if (!res.ok) throw new Error("fetch " + res.status);
    const out = await stamp(await res.arrayBuffer(), await configFor(f.id), email), blob = new Blob([out], { type: "application/pdf" }), u = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = u; a.rel = "noopener"; a.setAttribute("download", f.file_name); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    return true;
  }
  window.PDFWM = { DEF, norm, layout, bbox, stamp, measurer, download, libPdf, libJs, isPdf };
})();
