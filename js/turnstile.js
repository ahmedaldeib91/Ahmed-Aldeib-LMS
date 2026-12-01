/* Cloudflare Turnstile (CAPTCHA) لنماذج الدخول/التسجيل/الاستعادة.
   يُحمَّل سكربت Cloudflare عند الحاجة فقط (أول نموذج يطلبه)، ويُرسم الـwidget صراحةً (render=explicit).
   الرمز (token) صالح لمحاولة واحدة: أعد الضبط reset() بعد كل محاولة.
   الإخفاق «مفتوح» (fail-open): إن حُجب السكربت أو تعذّر الـwidget يُرجع getToken() القيمة null ويكمل النموذج؛
   فإن كانت حماية CAPTCHA مفعّلة في Supabase يرفض الخادم الطلب وتظهر رسالة واضحة (TS.msg)، وإن كانت معطّلة يعمل كل شيء كما كان.
   مفتاح الموقع عام (site key)؛ المفتاح السري يوضع فقط في إعدادات Supabase Auth ولا يدخل المستودع. */
(function () {
  "use strict";
  const SITEKEY = "0x4AAAAAAGbmO3kpqYFrpI9x";
  const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const LOAD_MS = 10000, WAIT_MS = 20000;
  let loadP = null;
  const live = new Set();

  function load() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (loadP) return loadP;
    loadP = new Promise((res) => {
      const s = document.createElement("script");
      s.src = SRC; s.async = true; s.referrerPolicy = "strict-origin-when-cross-origin";
      const done = (ok) => { clearTimeout(t); if (!ok) { s.remove(); loadP = null; } res(ok ? window.turnstile || null : null); };
      const t = setTimeout(() => done(!!window.turnstile), LOAD_MS);
      s.onload = () => done(true);
      s.onerror = () => done(false);
      document.head.appendChild(s);
    });
    return loadP;
  }

  const lang = () => (window.HOME && window.HOME.lang ? window.HOME.lang() : document.documentElement.lang) === "en" ? "en" : "ar";
  const theme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

  /* يزيل الـwidgets التي خرجت حاويتها من الصفحة (تغيّر المسار أو استبدال النموذج) */
  function sweep() { live.forEach((h) => { if (!h.el.isConnected) h.remove(); }); }

  /* mount(el[, {lang}]) -> { getToken(): Promise<string|null>, reset(), remove() } */
  function mount(el, opts) {
    sweep();
    const o = opts || {};
    const h = { el, id: null, token: null, state: "loading", waiters: [] };
    const settle = () => { const w = h.waiters.splice(0); w.forEach((f) => f()); };
    const setState = (st, tok) => { h.state = st; h.token = tok || null; settle(); };
    if (!el) { h.state = "unavailable"; }
    else { el.classList.add("ts-box"); el.setAttribute("data-ts", "loading"); }
    h.getToken = () => {
      if (h.token) return Promise.resolve(h.token);
      if (h.state === "unavailable" || h.state === "error" || h.state === "removed") return Promise.resolve(null);
      return new Promise((res) => {
        const t = setTimeout(() => { const i = h.waiters.indexOf(fin); if (i >= 0) h.waiters.splice(i, 1); res(h.token); }, WAIT_MS);
        const fin = () => { if (h.token || h.state !== "loading") { clearTimeout(t); res(h.token); } else h.waiters.push(fin); };
        h.waiters.push(fin);
      });
    };
    h.reset = () => {
      h.token = null;
      if (h.id != null && window.turnstile) { try { window.turnstile.reset(h.id); h.state = "loading"; } catch (e) { /* ignore */ } }
    };
    h.remove = () => {
      live.delete(h);
      if (h.id != null && window.turnstile) { try { window.turnstile.remove(h.id); } catch (e) { /* ignore */ } }
      h.id = null; setState("removed");
    };
    if (!el) return h;
    live.add(h);
    load().then((ts) => {
      if (h.state === "removed" || !el.isConnected) return;
      if (!ts) { el.setAttribute("data-ts", "off"); setState("unavailable"); return; }
      try {
        h.id = ts.render(el, {
          sitekey: SITEKEY,
          theme: theme(),
          language: o.lang || lang(),
          size: el.clientWidth && el.clientWidth < 300 ? "compact" : "flexible",
          appearance: "always",
          "response-field": false,
          callback: (tok) => { el.setAttribute("data-ts", "ok"); setState("ok", tok); },
          "expired-callback": () => { el.setAttribute("data-ts", "loading"); setState("loading"); },
          "timeout-callback": () => { h.reset(); },
          "error-callback": () => { el.setAttribute("data-ts", "error"); setState("error"); return true; },
        });
      } catch (e) { el.setAttribute("data-ts", "off"); setState("unavailable"); }
    });
    return h;
  }

  /* أخطاء Supabase المتعلقة بالتحقق الأمني (مثل: captcha verification process failed / no captcha_token found) */
  const isCaptchaError = (e) => /captcha/i.test(String((e && e.message) || e || ""));
  const msg = () => (lang() === "en" ? "Security check failed, please try again." : "تعذّر التحقق الأمني، أعد المحاولة.");

  window.TS = { mount, sweep, isCaptchaError, msg, load };
})();
