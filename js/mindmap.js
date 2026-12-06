/* MM — المعيار الموحّد لرسم الخرائط الذهنية في المنصة (هوية بصرية واحدة لكل الدورات).
   بيانات الخريطة (unit_resources.map):
   { v:1, center:{ar,en,sub_ar,sub_en}, branches:[ { n:"1.3", icon:"gov|shield|risk|issue|change|improve|org|globe|book|target", ar, en, items:[{ar,en}] } ] }
   النصف الأول من الفروع في عمود، والبقية في العمود المقابل، والعنوان في الوسط؛ الخطوط تُرسم بحسب مواضع البطاقات الفعلية. */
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
    const card = (b, i) => {
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 8).map((x) => "<li>" + esc(t2(x)) + "</li>").join("");
      return '<article class="mm-card ' + (i % 2 ? "o" : "y") + '" data-i="' + i + '"><span class="mm-ic">' + (ICONS[b.icon] || ICONS.book) + "</span>" +
        (b.n ? '<span class="mm-n" dir="ltr">' + esc(b.n) + "</span>" : "") + "<h4>" + esc(t2(b)) + "</h4>" + (t1(b) ? '<small class="mm-sub" lang="' + (en ? "ar" : "en") + '">' + esc(t1(b)) + "</small>" : "") + (items ? "<ul>" + items + "</ul>" : "") + "</article>";
    };
    return '<div class="mm" role="group" aria-label="' + esc(t2(c)) + '"><svg class="mm-lines" aria-hidden="true" focusable="false"></svg>' +
      '<span class="mm-dec d1">' + FLOWER + '</span><span class="mm-dec d2">' + FLOWER + '</span><span class="mm-dec d3"></span><span class="mm-dec d4"></span>' +
      '<div class="mm-grid"><div class="mm-col">' + br.slice(0, half).map((b, i) => card(b, i)).join("") + '</div>' +
      '<div class="mm-mid"><div class="mm-title">' + BRAIN + '<small>' + (en ? "Mind map" : "خريطة ذهنية") + "</small><h3>" + esc(t2(c)) + "</h3>" + (t1(c) ? '<span class="mm-ten" lang="' + (en ? "ar" : "en") + '">' + esc(t1(c)) + "</span>" : "") + (pick(c, "sub") ? '<em>' + esc(pick(c, "sub")) + "</em>" : "") + "</div></div>" +
      '<div class="mm-col">' + br.slice(half).map((b, i) => card(b, i + half)).join("") + "</div></div></div>";
  }

  function lines(root) {
    const svg = root.querySelector(".mm-lines"), grid = root.querySelector(".mm-grid"), mid = root.querySelector(".mm-title"); if (!svg || !grid || !mid) return;
    const R = root.getBoundingClientRect(), W = Math.round(R.width), H = Math.round(R.height), rel = (el) => { const r = el.getBoundingClientRect(); return { l: r.left - R.left, r: r.right - R.left, t: r.top - R.top, b: r.bottom - R.top, cx: r.left - R.left + r.width / 2, cy: r.top - R.top + r.height / 2, h: r.height }; };
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("width", W); svg.setAttribute("height", H);
    const m = rel(mid), cards = [].slice.call(root.querySelectorAll(".mm-card")), single = getComputedStyle(grid).gridTemplateColumns.split(" ").length < 3; let d = "", dots = "";
    if (single) {
      const last = rel(cards[cards.length - 1] || mid);
      d = "M" + m.cx + " " + m.b + "V" + last.cy;
    } else {
      const sides = { L: [], R: [] }; cards.forEach((c) => { const r = rel(c); sides[r.cx < m.cx ? "L" : "R"].push(r); });
      ["L", "R"].forEach((s) => sides[s].forEach((c, i, a) => {
        const dir = s === "L" ? 1 : -1, x1 = s === "L" ? c.r : c.l, x2 = s === "L" ? m.l : m.r, y1 = c.cy, y2 = m.t + ((i + 1) / (a.length + 1)) * m.h, gap = Math.abs(x2 - x1), xm = x1 + dir * gap * (0.3 + 0.4 * (a.length > 1 ? i / (a.length - 1) : 0.5)), sg = y2 >= y1 ? 1 : -1, rr = Math.min(14, Math.abs(y2 - y1) / 2, gap / 4);
        d += Math.abs(y2 - y1) < 2 ? "M" + x1 + " " + y1 + "H" + x2 : "M" + x1 + " " + y1 + "H" + (xm - dir * rr) + "Q" + xm + " " + y1 + " " + xm + " " + (y1 + sg * rr) + "V" + (y2 - sg * rr) + "Q" + xm + " " + y2 + " " + (xm + dir * rr) + " " + y2 + "H" + x2;
        dots += '<circle cx="' + x2 + '" cy="' + y2 + '" r="4"/>';
      }));
    }
    svg.innerHTML = '<path d="' + d + '"/>' + dots;
  }

  function render(host, map, lang) {
    if (!host) return;
    if (!map || typeof map !== "object" || !Array.isArray(map.branches) || !map.branches.length) { host.innerHTML = '<p class="db-muted">لا توجد بيانات لهذه الخريطة بعد.</p>'; return; }
    host.innerHTML = html(map, lang ? lang === "en" : isEn());
    const root = host.querySelector(".mm"), go = () => lines(root);
    requestAnimationFrame(go); if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
    if (window.ResizeObserver) { const ro = new ResizeObserver(go); ro.observe(root); } else window.addEventListener("resize", go);
  }
  window.MM = { render, ICONS };
})();
