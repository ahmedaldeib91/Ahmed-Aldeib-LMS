/* الخروج التلقائي للمتدرب بعد ساعة بلا استخدام. المدير مستثنى.
   «الاستخدام»: لمس/نقر/كتابة/تمرير، أو فيديو يعمل، أو اختبار جارٍ. آخر نشاط محفوظ في localStorage
   فيشمل كل التبويبات، ويُحتسب أيضًا الوقت الذي كان فيه المتصفح مغلقًا. */
(function () {
  "use strict";
  const LIMIT = 60 * 60 * 1000, GRACE = 5 * 60 * 1000, KEY = "pmlms.active", OUT = "pmlms.idleOut";
  const C = window.CLOUD;
  if (!C || !C.ready) return;
  let saved = 0, busy = false, tried = 0, had = false;

  /* علامة الدخول الحالي: دخول جديد يبدأ العدّ من جديد */
  const mark = () => (C.user ? C.user.id + "|" + (C.user.last_sign_in_at || "") : "");
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = (m) => { saved = Date.now(); try { localStorage.setItem(KEY, JSON.stringify({ m, t: saved })); } catch (e) {} };
  const expired = () => { const r = read(); return r.m === mark() && Date.now() - r.t >= LIMIT; };

  async function expire() {
    if (busy || Date.now() - tried < 15000) return;
    busy = true; tried = Date.now();
    try {
      let p = null, x = null;
      /* مهلة للطلب نفسه حتى لا يعلّق الفحص */
      const within = (q) => Promise.race([q, new Promise((r) => setTimeout(() => r(null), 10000))]);
      try {
        p = C.profile || (await within(C.loadProfile()));
        if (p && p.role !== "admin") x = await within(C.client.rpc("has_running_exam"));
      } catch (e) {}
      if (p && p.role === "admin") { write(mark()); return; }
      if (!p || !x || x.error) {
        /* تعذّر التحقق: يُعاد المحاولة خلال سماح قصير ثم يخرج، إلا أثناء اختبار ظاهر على الشاشة */
        if (Date.now() - read().t < LIMIT + GRACE || document.body.classList.contains("ex-active")) return;
      } else if (x.data === true) { write(mark()); return; } /* اختبار جارٍ */
      if (!expired()) return; /* نشاط في تبويب آخر */
      try { await window.LMS.logout(true); } catch (e) {}
      /* تُمحى الجلسة من الجهاز حتى لو تعذّر إبلاغ الخادم، وإعادة التحميل تمحوها من الذاكرة */
      try { localStorage.removeItem(C.client.auth.storageKey); } catch (e) {}
      try { localStorage.removeItem(KEY); localStorage.setItem(OUT, String(Date.now())); } catch (e) {}
      leave();
    } catch (e) { /* خطأ شبكة: تُعاد المحاولة في الفحص التالي */ } finally { busy = false; }
  }
  function leave() {
    had = false;
    C.clearContent();
    try { sessionStorage.setItem("idleOut", "1"); } catch (e) {}
    location.hash = "#/login";
    location.reload();
  }

  function check() {
    if (!C.user || !window.LMS) return;
    had = true;
    if (read().m !== mark()) write(mark());
    else if (expired()) expire();
  }
  /* النشاط بعد انقضاء المهلة لا يجددها (العودة بعد ساعة تُخرج المتدرب) */
  function touch() {
    if (!C.user) return;
    const now = Date.now();
    if (now - saved < 15000) return;
    if (expired()) expire(); else write(mark());
  }

  function notice() {
    let f = ""; try { f = sessionStorage.getItem("idleOut") || ""; sessionStorage.removeItem("idleOut"); } catch (e) {}
    if (!f) return;
    const n = document.createElement("div"); n.setAttribute("role", "alert"); n.className = "kick-note";
    n.textContent = document.documentElement.lang === "en"
      ? "You were signed out after one hour of inactivity. Please log in again. ✕"
      : "تم تسجيل خروجك تلقائيًا بعد ساعة بلا استخدام. سجّل الدخول مجددًا. ✕";
    n.onclick = () => n.remove();
    document.body.appendChild(n);
  }

  C.ready.then(() => {
    if (!C.client) return;
    notice();
    had = !!C.user;
    /* خرج تبويب آخر للخمول: يُنظَّف هذا التبويب أيضًا فلا يبقى المحتوى ظاهرًا */
    window.addEventListener("storage", (e) => { if (e.key === OUT && e.newValue && had) leave(); });
    check(); /* قبل ربط الأحداث: من عاد بعد ساعة يخرج قبل أن يُحتسب له نشاط */
    ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart", "lms:active"].forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    setInterval(() => {
      if ([...document.querySelectorAll("video, audio")].some((v) => !v.paused && !v.ended)) touch();
      check();
    }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  });
})();
