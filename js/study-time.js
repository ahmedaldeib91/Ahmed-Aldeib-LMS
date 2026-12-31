/* وقت التعلّم: نبضة كل 30 ثانية من صفحة الدرس ما دام المتدرب يستخدمها أو الفيديو يعمل.
   الخادم (study_ping) هو من يحسب الثواني، ولا يسجّل وقت المدير. */
(function () {
  "use strict";
  const BEAT = 30000, IDLE = 3 * 60 * 1000, VIDEO = 45000;
  const C = window.CLOUD;
  if (!C || !C.ready) return;
  let input = 0, video = 0, since = 0, course = "";

  const lesson = () => { const m = location.hash.match(/^#\/lesson\/([^/]+)\//); return m ? decodeURIComponent(m[1]) : ""; };
  const used = () => Date.now() - video < VIDEO || (!document.hidden && Date.now() - input < IDLE);

  ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart"].forEach((e) => window.addEventListener(e, () => { input = Date.now(); }, { passive: true, capture: true }));
  window.addEventListener("lms:active", () => { video = Date.now(); });

  /* تُحتسب الثلاثون ثانية بعد قضائها لا عند فتح الصفحة */
  setInterval(() => {
    const id = lesson();
    if (!id || !C.user || !C.client || (C.hasAccess && !C.hasAccess(id))) { course = ""; return; }
    if (id !== course) { course = id; since = Date.now(); input = input || since; }
    if (Date.now() - since < BEAT - 1000 || !used()) return;
    since = Date.now();
    C.client.rpc("study_ping", { p_course: id }).then(() => {}, () => {});
  }, 5000);
  window.addEventListener("hashchange", () => { input = Date.now(); });
})();
