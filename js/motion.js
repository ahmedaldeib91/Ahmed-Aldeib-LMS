/* تلاشٍ خفيف عند الانتقال بين الصفحات (شفافية فقط حتى لا تتأثر العناصر الثابتة داخل الصفحة). */
(function () {
  "use strict";
  const v = document.getElementById("view");
  if (!v) return;
  v.addEventListener("animationend", (e) => { if (e.target === v) v.classList.remove("pg-in"); });
  window.addEventListener("hashchange", () => { v.classList.remove("pg-in"); void v.offsetWidth; v.classList.add("pg-in"); });
})();
