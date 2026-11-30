/* مكوّن مسار التنقل (breadcrumbs) بأسهم: شرائح رمادية للصفحات السابقة وشريحة زرقاء مسهّمة للصفحة الحالية.
   items: [{l: النص, href: رابط hash (للعامة), bc: رمز نقر (للإدارة)}] والأخير بلا رابط. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function html(items) {
    const n = items.length;
    return '<ol class="bc">' + items.map((x, i) => {
      const last = i === n - 1, cls = last ? "bc-i cur" : "bc-i", txt = esc(x.l);
      const chip = last ? '<li><span class="' + cls + '" aria-current="page">' + txt + "</span></li>" : x.href ? '<li><a class="' + cls + '" href="' + esc(x.href) + '">' + txt + "</a></li>" : '<li><button type="button" class="' + cls + '" data-bc="' + esc(x.bc) + '">' + txt + "</button></li>";
      return chip + (i >= n - 2 ? "" : '<li class="bc-s" aria-hidden="true">›</li>');
    }).join("") + "</ol>";
  }
  window.BC = { html };
})();
