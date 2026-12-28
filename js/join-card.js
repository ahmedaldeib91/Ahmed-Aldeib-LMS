/* بطاقة «أنشئ حسابك مجانًا» للزائر غير المسجّل: تظهر بهدوء بعد مدة أو تمرير، مرة واحدة، وتحترم الإغلاق. */
(function () {
  "use strict";
  const KEY = "join_card_until", DAY = 864e5, WAIT = 12000, MIN = 4000;
  const t0 = Date.now();
  let card = null, done = false;
  const ar = () => (document.documentElement.lang || "ar").slice(0, 2) !== "en";
  const b = (a, e) => (ar() ? a : e);
  /* الصفحات التعريفية فقط: لا دروس ولا اختبارات ولا تسجيل دخول */
  const okPage = () => /^(#\/?)?$|^#\/(home|programs?|blog|article|about|glossary|links)\b/.test(location.hash) || !location.hash.startsWith("#/");
  const signedIn = () => {
    if (window.CLOUD && window.CLOUD.user) return true;
    try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch (e) { return false; }
  };
  const snoozed = () => { try { return Date.now() < Number(localStorage.getItem(KEY) || 0); } catch (e) { return false; } };
  const snooze = (days) => { try { localStorage.setItem(KEY, String(Date.now() + days * DAY)); } catch (e) {} };
  const remove = () => { if (!card) return; const c = card; card = null; c.classList.remove("on"); setTimeout(() => c.remove(), 350); };
  const tick = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function show() {
    if (done || card || snoozed() || signedIn() || !okPage() || document.hidden || document.querySelector("dialog[open]")) return;
    if (!window.CLOUD || !window.CLOUD.enabled || Date.now() - t0 < MIN) return;
    done = true;
    card = document.createElement("aside");
    card.className = "join-card no-print";
    card.setAttribute("aria-labelledby", "join-h");
    card.dir = ar() ? "rtl" : "ltr";
    const li = (x) => "<li>" + tick + "<span>" + x + "</span></li>";
    card.innerHTML =
      '<button type="button" class="join-x" aria-label="' + b("إغلاق", "Close") + '">×</button>' +
      '<div class="join-top"><span class="join-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c3.5 2.6 8.5 2.6 12 0v-4.5M22 9v6"/></svg></span>' +
      '<div><span class="join-tag">' + b("مجانًا", "Free") + '</span><h2 id="join-h">' + b("أنشئ حسابك الآن", "Create your account") + "</h2></div></div>" +
      "<ul>" + li(b("لوحة تعلّم خاصة بك", "Your own learning dashboard")) + li(b("متابعة تقدّمك ونتائجك", "Track your progress and results")) + li(b("طلب الاشتراك في البرامج بسهولة", "Request program enrolment easily")) + "</ul>" +
      '<a class="join-go" href="#/register">' + b("إنشاء حساب مجاني", "Create a free account") + "</a>" +
      '<div class="join-foot"><a href="#/login">' + b("لديّ حساب", "I have an account") + '</a><button type="button" class="join-later">' + b("لاحقًا", "Later") + "</button></div>";
    const close = () => { snooze(7); remove(); };
    card.querySelector(".join-x").onclick = close;
    card.querySelector(".join-later").onclick = close;
    card.querySelectorAll("a").forEach((a) => (a.onclick = () => { snooze(1); remove(); }));
    card.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.body.appendChild(card);
    requestAnimationFrame(() => requestAnimationFrame(() => card && card.classList.add("on")));
  }

  setTimeout(show, WAIT);
  addEventListener("scroll", () => { const h = document.documentElement.scrollHeight - innerHeight; if (h > 0 && scrollY / h > 0.4) show(); }, { passive: true });
  addEventListener("hashchange", () => { if (!okPage() || signedIn()) remove(); else if (Date.now() - t0 > WAIT) show(); });
})();
