/* مكوّن مسار التنقل (breadcrumbs): شريط كبسولي؛ الصفحات السابقة روابط هادئة (الأولى بأيقونة البداية) والحالية كبسولة كحلية بخط ذهبي.
   items: [{l: النص, href: رابط hash (للعامة), bc: رمز نقر (للإدارة)}] والأخير بلا رابط. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const HOME = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/></svg>';
  function html(items) {
    const n = items.length;
    return '<ol class="bc">' + items.map((x, i) => {
      const last = i === n - 1, cls = last ? "bc-i cur" : "bc-i", txt = (i === 0 && !last ? HOME : "") + "<span>" + esc(x.l) + "</span>";
      const chip = last ? '<li><span class="' + cls + '" aria-current="page">' + txt + "</span></li>" : x.href ? '<li><a class="' + cls + '" href="' + esc(x.href) + '">' + txt + "</a></li>" : '<li><button type="button" class="' + cls + '" data-bc="' + esc(x.bc) + '">' + txt + "</button></li>";
      return chip + (last ? "" : '<li class="bc-s" aria-hidden="true">›</li>');
    }).join("") + "</ol>";
  }
  window.BC = { html };
})();
