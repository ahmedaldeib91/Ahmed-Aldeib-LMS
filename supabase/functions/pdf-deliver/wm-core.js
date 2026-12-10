/* PDFWMCore — محرك العلامة المائية الواحد (هندسة الموضع + الختم بـ pdf-lib). مصدر واحد يُستخدم في المتصفح (معاينة الإدارة)
   وفي خدمة التسليم المركزية (Edge Function pdf-deliver) لكل مصادر التخزين. لا اعتماد على DOM. النسخة المنسوخة في
   supabase/functions/pdf-deliver/wm-core.js تُولَّد بالأمر: node scripts/sync-wm-core.js (والاختبار يتحقق من التطابق). */
(function (g) {
  "use strict";
  const DEF = { mode: "default", x_pct: 4, y_pct: 8, box_height_pt: 56, gap_pt: 4, margin_pt: 24, font_size: 7.5, color: "#9aa3b2", opacity: 0.7, align: "left", rotation: 0, exclude_cover: true, exclude_pages: "", preview_page: 2 };
  const NUM = ["x_pct", "y_pct", "box_height_pt", "gap_pt", "margin_pt", "font_size", "opacity", "rotation", "preview_page"];
  function norm(row) {
    const c = Object.assign({}, DEF);
    if (row) { Object.keys(DEF).forEach((k) => { if (row[k] != null) c[k] = row[k]; }); NUM.forEach((k) => { c[k] = Number(c[k]); if (!isFinite(c[k])) c[k] = DEF[k]; }); }
    c.exclude_cover = c.exclude_cover !== false; c.exclude_pages = String(c.exclude_pages == null ? "" : c.exclude_pages).replace(/[^0-9,\-]/g, "").slice(0, 200); if (!/^#[0-9a-fA-F]{6}$/.test(c.color)) c.color = DEF.color; if (!/^(left|center|right)$/.test(c.align)) c.align = "left";
    return c;
  }
  /* «5,8-10» ← مجموعة أرقام الصفحات (تبدأ من 1) المستثناة من الختم؛ الصيغة الخاطئة تُتجاهل */
  function parsePages(str) {
    const set = new Set();
    String(str || "").split(",").forEach((t) => { const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(t.trim()); if (!m) return; let a = +m[1], z = m[2] ? +m[2] : a; if (a > z) [a, z] = [z, a]; for (let i = Math.max(1, a); i <= Math.min(z, a + 5000); i++) set.add(i); });
    return set;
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

  /* ختم كل الصفحات (عدا الغلاف إن طُلب). يدعم اتجاه/تدوير الصفحة وCropBox وأحجامًا مختلفة */
  async function stamp(L, bytes, cfgRow, text) {
    const c = norm(cfgRow), doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true }), font = await doc.embedFont(L.StandardFonts.Helvetica);
    const skip = parsePages(c.exclude_pages), t = clean(text), tw = font.widthOfTextAtSize(t, c.font_size), [r, g, b] = hex(c.color), pages = doc.getPages();
    pages.forEach((p, i) => {
      if (c.exclude_cover && i === 0 && pages.length > 1) return;
      if (skip.has(i + 1)) return;
      const cb = p.getCropBox(), W = cb.width, H = cb.height, ang = ((p.getRotation().angle % 360) + 360) % 360, vw = ang % 180 ? H : W, vh = ang % 180 ? W : H;
      const pos = layout(c, vw, vh, tw);
      const m = ang === 90 ? [W - pos.y, pos.x] : ang === 180 ? [W - pos.x, H - pos.y] : ang === 270 ? [pos.y, H - pos.x] : [pos.x, pos.y];
      p.drawText(t, { x: cb.x + m[0], y: cb.y + m[1], size: c.font_size, font, color: L.rgb(r, g, b), opacity: c.opacity, rotate: L.degrees(c.rotation + ang) });
    });
    return doc.save();
  }
  g.PDFWMCore = { DEF, norm, parsePages, layout, bbox, clean, stamp };
})(typeof globalThis !== "undefined" ? globalThis : window);
