/* MM — المعيار الموحّد لرسم الخرائط الذهنية في المنصة (هوية بصرية واحدة لكل الدورات).
   بيانات الخريطة (unit_resources.map):
   { v:1, center:{ar,en,sub_ar,sub_en}, branches:[ { n:"1.3", icon:"gov|shield|risk|issue|change|improve|org|globe|book|target", ar, en, items:[{ar,en}] } ] }
   الفروع في عمودين حول العنوان، وكل فرع تتفرّع منه التفريعات للخارج كالشجرة (عمق غير محدود، فتح بالنقر). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = (p) => '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + p + "</svg>";
  const ICONS = {
    gov: S('<path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-6 10 6z"/>'),
    shield: S('<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5L16 9.5"/>'),
    risk: S('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>'),
    issue: S('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    change: S('<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>'),
    improve: S('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    org: S('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c3 .2 5 2.3 5 5.8"/>'),
    globe: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
    book: S('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>')
  };
  const BRAIN = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false"><circle cx="44" cy="40" r="14" fill="var(--mm-y)"/><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="30" cy="30" r="5" fill="currentColor"/><circle cx="12" cy="14" r="4"/><circle cx="50" cy="12" r="4"/><circle cx="10" cy="46" r="4"/><circle cx="52" cy="46" r="4"/><path d="M16 17l10 9M46 15l-11 11M14 43l12-9M48 43L34 34"/></g></svg>';
  const FLOWER = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="currentColor"><ellipse cx="20" cy="8" rx="3" ry="8"/><ellipse cx="20" cy="32" rx="3" ry="8"/><ellipse cx="8" cy="20" rx="8" ry="3"/><ellipse cx="32" cy="20" rx="8" ry="3"/><ellipse cx="11.5" cy="11.5" rx="3" ry="8" transform="rotate(-45 11.5 11.5)"/><ellipse cx="28.5" cy="28.5" rx="3" ry="8" transform="rotate(-45 28.5 28.5)"/><ellipse cx="28.5" cy="11.5" rx="3" ry="8" transform="rotate(45 28.5 11.5)"/><ellipse cx="11.5" cy="28.5" rx="3" ry="8" transform="rotate(45 11.5 28.5)"/></g></svg>';
  const isEn = () => { const v = document.getElementById("view"); return !!v && String(v.getAttribute("lang") || document.documentElement.lang || "ar").toLowerCase().indexOf("en") === 0; };

  function html(map, en) {
    const c = map.center || {}, br = Array.isArray(map.branches) ? map.branches.slice(0, 12) : [], half = Math.ceil(br.length / 2);
    const pick = (o, k) => (en ? o[k + "_en"] || o.en || o[k + "_ar"] || o.ar : o[k + "_ar"] || o.ar || o.en) || "";
    const t2 = (o) => (en ? o.en || o.ar : o.ar || o.en) || "", t1 = (o) => (en ? o.ar : o.en) || "";
    const trap = (s) => /^(فخاخ|Exam traps)/i.test(s);
    /* شجرة تتفرّع للخارج: عقدة لها items زر (كبسولة) يفتح فرعها، وورقة نص فقط؛ العمق غير محدود */
    const tree = (items, k) => '<ul class="mm-tr' + (k ? " mm-k\" hidden" : "\"") + ">" + items.slice(0, 40).map((x) => { const kids = Array.isArray(x.items) && x.items.length, tx = esc(t2(x)), tp = trap(t2(x)) ? " trap" : "";
      return kids ? '<li class="mm-nd has' + tp + '"><button type="button" class="mm-t" aria-expanded="false"><span class="mm-lb" dir="auto">' + tx + '</span><i class="mm-ch" aria-hidden="true"></i></button>' + tree(x.items, true) + "</li>" : '<li class="mm-nd' + tp + '"><span class="mm-lf" dir="auto">' + tx + "</span></li>"; }).join("") + "</ul>";
    const branch = (b, i) => {
      const items = Array.isArray(b.items) ? b.items : [], n = items.length;
      return '<section class="mm-br ' + (i % 2 ? "o" : "y") + '"><div class="mm-box"><span class="mm-ic">' + (ICONS[b.icon] || ICONS.book) + "</span>" +
        (b.n ? '<span class="mm-n" dir="ltr">' + esc(b.n) + "</span>" : "") + '<button type="button" class="mm-hd" aria-expanded="false"><h4 dir="auto">' + esc(t2(b)) + "</h4>" + (t1(b) ? '<small class="mm-sub" lang="' + (en ? "ar" : "en") + '" dir="auto">' + esc(t1(b)) + "</small>" : "") + (n ? '<span class="mm-more">' + (en ? n + (n > 1 ? " topics" : " topic") + " — click to expand" : n + " محاور — انقر لعرض التفريعات") + '<i class="mm-ch" aria-hidden="true"></i></span>' : "") + "</button></div>" + (n ? '<div class="mm-bd" hidden>' + tree(items, false) + "</div>" : "") + "</section>";
    };
    /* النصف الأول من الفروع يبدأ من جهة القراءة (يمين في العربية)، والفروع تنمو للخارج بعيدًا عن العنوان */
    const col = (arr, off, side, o) => '<div class="mm-col ' + side + " c" + o + '">' + arr.map((b, j) => branch(b, j + off)).join("") + "</div>";
    const A = col(br.slice(0, half), 0, en ? "L" : "R", 1), B = col(br.slice(half), half, en ? "R" : "L", 2);
    const mid = '<div class="mm-mid"><div class="mm-title">' + BRAIN + '<small>' + (en ? "Mind map" : "خريطة ذهنية") + "</small><h3>" + esc(t2(c)) + "</h3>" + (t1(c) ? '<span class="mm-ten" lang="' + (en ? "ar" : "en") + '">' + esc(t1(c)) + "</span>" : "") + (pick(c, "sub") ? '<em>' + esc(pick(c, "sub")) + "</em>" : "") + "</div></div>";
    return '<div class="mm-bar"><button type="button" class="btn sm" data-mm="full" aria-pressed="false">' + (en ? "⛶ Full screen" : "⛶ ملء الشاشة") + '</button><button type="button" class="btn alt sm" data-mm="open">' + (en ? "Expand all" : "توسيع الكل") + '</button><button type="button" class="btn alt sm" data-mm="close">' + (en ? "Collapse all" : "طيّ الكل") + '</button><span>' + (en ? "Click any branch to grow its sub-branches outward." : "انقر على أي فرع لتتفرّع منه الفروع للخارج.") + '</span></div><div class="mm" role="group" aria-label="' + esc(t2(c)) + '"><div class="mm-in"><svg class="mm-lines" aria-hidden="true" focusable="false"></svg>' +
      '<span class="mm-dec d1">' + FLOWER + '</span><span class="mm-dec d2">' + FLOWER + '</span><span class="mm-dec d3"></span><span class="mm-dec d4"></span>' +
      '<div class="mm-grid">' + (en ? A + mid + B : B + mid + A) + "</div></div></div>";
  }

  function lines(root) {
    const svg = root.querySelector(".mm-lines"), grid = root.querySelector(".mm-grid"), mid = root.querySelector(".mm-title"); if (!svg || !grid || !mid) return;
    if (getComputedStyle(grid).gridTemplateColumns.split(" ").length < 3) { svg.innerHTML = ""; return; }
    const R = root.getBoundingClientRect(), W = Math.round(R.width), H = Math.round(R.height), rel = (el) => { const r = el.getBoundingClientRect(); return { l: r.left - R.left, r: r.right - R.left, cy: r.top - R.top + r.height / 2 }; };
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("width", W); svg.setAttribute("height", H);
    const m = rel(mid); let d = "", dots = "";
    /* من العنوان إلى صناديق الفروع: جذع رأسي لكل جانب وخط أفقي قصير لكل صندوق (بلا تقاطع) */
    ["L", "R"].forEach((s2) => { const a2 = [].slice.call(root.querySelectorAll(".mm-col." + s2 + " .mm-box")).map(rel); if (!a2.length) return;
      const edge = s2 === "L" ? Math.max.apply(null, a2.map((c) => c.r)) : Math.min.apply(null, a2.map((c) => c.l)), tx = s2 === "L" ? m.l : m.r, trunk = (edge + tx) / 2, ys = a2.map((c) => c.cy).concat([m.cy]), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      d += "M" + trunk + " " + y0 + "V" + y1 + "M" + tx + " " + m.cy + "H" + trunk;
      a2.forEach((c) => { const x = s2 === "L" ? c.r : c.l; d += "M" + x + " " + c.cy + "H" + trunk; dots += '<circle cx="' + x + '" cy="' + c.cy + '" r="4"/>'; });
      dots += '<circle cx="' + tx + '" cy="' + m.cy + '" r="5"/>'; });
    svg.innerHTML = '<path d="' + d + '"/>' + dots;
  }

  function render(host, map, lang) {
    if (!host) return;
    if (!map || typeof map !== "object" || !Array.isArray(map.branches) || !map.branches.length) { host.innerHTML = '<p class="db-muted">لا توجد بيانات لهذه الخريطة بعد.</p>'; return; }
    host.innerHTML = html(map, lang ? lang === "en" : isEn());
    if (window.PROT && PROT.attachWm) PROT.attachWm(host);
    const root = host.querySelector(".mm-in"), sc = host.querySelector(".mm"), go = () => lines(root), redraw = () => requestAnimationFrame(go);
    /* توسيط العنوان أفقيًا في إطار العرض (الشجرة قد تتسع أكثر من الشاشة) */
    const center = () => { const t = root.querySelector(".mm-title"); if (!t || sc.scrollWidth <= sc.clientWidth) return; const a = t.getBoundingClientRect(), b = sc.getBoundingClientRect(); sc.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2); };
    const setOpen = (btn, on) => { btn.setAttribute("aria-expanded", on ? "true" : "false"); const body = btn.classList.contains("mm-hd") ? btn.closest(".mm-br").querySelector(":scope>.mm-bd") : btn.nextElementSibling; if (body) body.hidden = !on; return body; };
    /* ملء الشاشة: واجهة المتصفح، وإن لم تتوفر (آيفون) تبقى الطبقة الثابتة فوق الصفحة */
    const en = lang ? lang === "en" : isEn();
    const full = (on) => {
      host.classList.toggle("mm-full", on);
      const fb = host.querySelector('[data-mm="full"]'); if (fb) { fb.setAttribute("aria-pressed", String(on)); fb.textContent = on ? (en ? "✕ Exit full screen" : "✕ إنهاء ملء الشاشة") : en ? "⛶ Full screen" : "⛶ ملء الشاشة"; }
      if (on && host.requestFullscreen) host.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement === host) document.exitFullscreen().catch(() => {});
      redraw(); requestAnimationFrame(center);
    };
    host.onfullscreenchange = () => { if (document.fullscreenElement !== host && host.classList.contains("mm-full")) full(false); };
    host.onkeydown = (e) => { if (e.key === "Escape" && host.classList.contains("mm-full")) full(false); };
    host.onclick = (e) => {
      if (e.target.closest('[data-mm="full"]')) return full(!host.classList.contains("mm-full"));
      const all = e.target.closest("[data-mm]"); if (all) { const on = all.dataset.mm === "open"; host.querySelectorAll(".mm-hd,.mm-t").forEach((b) => setOpen(b, on)); if (!on) sc.scrollLeft = 0; redraw(); requestAnimationFrame(center); return; }
      const b = e.target.closest(".mm-hd,.mm-t"); if (!b || !host.contains(b)) return; const on1 = b.getAttribute("aria-expanded") !== "true", bd = setOpen(b, on1); redraw(); if (on1 && bd && bd.scrollIntoView) requestAnimationFrame(() => bd.scrollIntoView({ block: "nearest", inline: "nearest" }));
    };
    requestAnimationFrame(go); if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
    if (window.ResizeObserver) { const ro = new ResizeObserver(go); ro.observe(root); } else window.addEventListener("resize", go);
  }

  /* تصدير PDF (زر المدير في العارض): نفس شجرة الموقع بكل فروعها مفتوحة، في صفحة واحدة بمقاس الشجرة نفسها.
     تُنسخ أنماط سطح المكتب دون شروط @media، لأن الطباعة كانت تُقيّمها على عرض الورقة فتنقلب الخريطة إلى تخطيط الجوال. */
  function mapCss() {
    let out = "";
    const walk = (rules) => [].forEach.call(rules, (r) => {
      if (r.media) { if (/min-width:\s*901px/.test(r.media.mediaText)) walk(r.cssRules); }
      else if (r.selectorText && r.selectorText.indexOf(".mm") >= 0) out += r.cssText;
    });
    [].forEach.call(document.styleSheets, (sh) => { try { walk(sh.cssRules); } catch (e) { /* أوراق خارجية */ } });
    return out;
  }
  const PCSS = ":root{--bg:#f7f9fc;--card:#fff;--text:#14213d;--line:#d8e0ec;--muted:#5b6b82;--blue:#1f7bff}"
    + "*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}html,body{margin:0;padding:0;background:var(--bg);color:var(--text);font-family:Inter,'IBM Plex Sans Arabic','Segoe UI',Tahoma,sans-serif;line-height:1.6}h3,h4{color:var(--text)}"
    + "#pg{position:relative;overflow:hidden;direction:ltr}#h{position:absolute;left:0;top:0;width:max-content;transform-origin:0 0}"
    + ".mm{overflow:visible;border:0;border-radius:0;width:max-content}.mm-in{width:max-content;padding:50px 60px}"
    + ".mm-more{display:none}.mm-nd{padding-top:2px;padding-bottom:2px}.mm-col{gap:36px}.mm-t,.mm-lf{max-width:300px}";

  function pdf(map, lang) {
    if (!map || !Array.isArray(map.branches)) return;
    const en = lang ? lang === "en" : isEn(), w = window.open("", "_blank"); if (!w) { alert(en ? "Allow pop-ups to export the PDF." : "اسمح بالنوافذ المنبثقة لتصدير PDF."); return; }
    const fonts = [].slice.call(document.querySelectorAll('link[rel=stylesheet][href*="fonts.googleapis"]')).map((l) => '<link rel="stylesheet" href="' + esc(l.href) + '">').join("");
    const c = map.center || {}, title = esc((en ? c.en || c.ar : c.ar || c.en) || "Mind map") + " — " + (en ? "Mind map" : "خريطة ذهنية");
    const d = w.document, css = mapCss();
    d.open();
    d.write('<!doctype html><html lang="' + (en ? "en" : "ar") + '" dir="' + (en ? "ltr" : "rtl") + '"><head><meta charset="utf-8"><title>' + title + "</title>" + fonts + "<style>" + css + PCSS + '</style></head><body><div id="pg"><div id="h" dir="' + (en ? "ltr" : "rtl") + '">' + html(map, en) + "</div></div></body></html>");
    d.close();
    const h = d.getElementById("h"), bar = h.querySelector(".mm-bar"); if (bar) bar.remove();
    h.querySelectorAll(".mm-bd,.mm-k").forEach((x) => { x.hidden = false; });
    h.querySelectorAll(".mm-hd,.mm-t").forEach((x) => x.setAttribute("aria-expanded", "true"));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ready = () => (d.fonts && d.fonts.ready ? Promise.race([d.fonts.ready, wait(4000)]) : Promise.resolve());
    const size = () => {
      const root = h.querySelector(".mm-in"); lines(root);
      const W = root.offsetWidth, H = root.offsetHeight, z = Math.min(1, 18000 / Math.max(W, H)), pw = Math.ceil(W * z), ph = Math.ceil(H * z), pg = d.getElementById("pg");
      h.style.transform = "scale(" + z + ")"; pg.style.width = pw + "px"; pg.style.height = ph + "px";
      let st = d.getElementById("sz"); if (!st) { st = d.createElement("style"); st.id = "sz"; d.head.appendChild(st); }
      st.textContent = "@page{size:" + pw + "px " + (ph + 4) + "px;margin:0}";
    };
    /* القياس الأول يستدعي تحميل الخطوط، ثم يُعاد بعد وصولها */
    wait(500).then(ready).then(() => { if (!w.closed) size(); return wait(600); }).then(ready).then(() => { if (w.closed) return; size(); setTimeout(() => { w.focus(); w.print(); }, 300); });
  }
  window.MM = { render, pdf, ICONS };
})();
