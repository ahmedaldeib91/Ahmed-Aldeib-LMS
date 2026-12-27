/* الخروج التلقائي للمتدرب بعد ساعة بلا استخدام. المدير مستثنى.
   «الاستخدام»: لمس/نقر/كتابة/تمرير، أو فيديو يعمل، أو اختبار جارٍ. آخر نشاط محفوظ في localStorage
   فيشمل كل التبويبات، ويُحتسب أيضًا الوقت الذي كان فيه المتصفح مغلقًا. */
(function () {
  "use strict";
  const LIMIT = 60 * 60 * 1000, KEY = "pmlms.active";
  const C = window.CLOUD;
  if (!C || !C.ready) return;
  let saved = 0, busy = false;

  /* علامة الدخول الحالي: دخول جديد يبدأ العدّ من جديد */
  const mark = () => (C.user ? C.user.id + "|" + (C.user.last_sign_in_at || "") : "");
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = (m) => { saved = Date.now(); try { localStorage.setItem(KEY, JSON.stringify({ m, t: saved })); } catch (e) {} };
  const expired = () => { const r = read(); return r.m === mark() && Date.now() - r.t >= LIMIT; };

  async function expire() {
    if (busy) return;
    busy = true;
    try {
      const p = C.profile || (await C.loadProfile());
      if (!p || p.role === "admin") { write(mark()); return; } /* دور غير معروف: لا نُخرج أحدًا */
      const x = await C.client.rpc("has_running_exam");
      if ((x && x.data === true) || !expired()) { write(mark()); return; } /* اختبار جارٍ، أو نشاط في تبويب آخر */
      try { localStorage.removeItem(KEY); sessionStorage.setItem("idleOut", "1"); } catch (e) {}
      await window.LMS.logout(true);
      location.hash = "#/login";
      notice();
    } catch (e) { /* خطأ شبكة: تُعاد المحاولة في الفحص التالي */ } finally { busy = false; }
  }

  function check() {
    if (!C.user || !window.LMS) return;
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
    check(); /* قبل ربط الأحداث: من عاد بعد ساعة يخرج قبل أن يُحتسب له نشاط */
    ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart", "lms:active"].forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    setInterval(() => {
      if ([...document.querySelectorAll("video, audio")].some((v) => !v.paused && !v.ended)) touch();
      check();
    }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  });
})();
