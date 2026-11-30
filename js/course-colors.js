/* لون مميز لكل دورة يُستخدم في كل ما يخصها: بطاقاتها، صفحتها، دروسها واختباراتها وشهادتها ولوحاتها.
   الاستخدام: أضف data-pid="<معرّف الدورة>" لأي عنصر فيُضبط المتغير --cc تلقائيًا (وكذلك --cct للنص في الوضع الداكن).
   يمكن تخصيص لون دورة بإضافة color إلى عنصرها في PROGRAMS، أو تغيير القاموس DEF أدناه. */
(function () {
  "use strict";
  const DEF = { pmp: "#363d94", capm: "#0f766e", rmp: "#7c2d92", acp: "#b45309", pmicp: "#0e7490", pmocp: "#9f1239" };
  const PALETTE = ["#363d94", "#0f766e", "#7c2d92", "#b45309", "#0e7490", "#9f1239", "#1d4ed8", "#166534"];
  const hash = (id) => { let h = 0; String(id).split("").forEach((c) => (h = (h * 31 + c.charCodeAt(0)) >>> 0)); return PALETTE[h % PALETTE.length]; };
  /* معرّف الدورة (البرنامج) من أي معرّف: دورة أو وحدة داخلها */
  const pid = (x) => { if (!x) return ""; const P = window.PROGRAMS || []; if (P.some((p) => p.id === x)) return x; const f = P.find((p) => (p.courses || []).includes(x)); return f ? f.id : String(x); };
  const of = (x) => { const id = pid(x), p = (window.PROGRAMS || []).find((q) => q.id === id); return (p && p.color) || DEF[id] || hash(id); };
  const set = (el, id) => { if (!el || !id) return; const c = of(id); el.style.setProperty("--cc", c); };
  /* تطبيق على عنصر كامل (مثل #view لصفحات الدورة) أو إزالته */
  function apply(el, id) { if (!el) return; if (!id) { delete el.dataset.pid; el.style.removeProperty("--cc"); return; } el.dataset.pid = pid(id); set(el, id); }
  function paint(root) { if (!root || root.nodeType !== 1) return; if (root.dataset && root.dataset.pid) set(root, root.dataset.pid); root.querySelectorAll("[data-pid]").forEach((e) => set(e, e.dataset.pid)); }
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) paint(n); }))).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => paint(document.body));
  window.COURSE_COLOR = { of, pid, apply, paint, DEF };
})();
