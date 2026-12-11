/* الإشعارات (PWA المرحلة 5): اشتراك المتدرب في إشعارات الجهاز من ملفه الشخصي.
   خاملة تمامًا حتى يوضع المفتاح العام VAPID أدناه (فلا يظهر شيء للمتدربين قبل اكتمال الخادم).
   المفتاح العام ليس سرًّا؛ أما الخاص فيبقى في أسرار Supabase فقط. */
(function () {
  "use strict";
  const VAPID_PUBLIC = "BIo9GnNv5ibN7_NV6Ij3OGdIJpqpm70xyXhslHqQiZusAsZ8nyb3RtuTBIjyijo4QgbkZgt9Bm8xPjqltPzyXCE";
  const ADMIN_ONLY = false;
  const ar = () => (document.documentElement.lang || "ar").slice(0, 2) === "ar";
  const t = (a, e) => (ar() ? a : e);
  const cloud = () => window.CLOUD && window.CLOUD.enabled && window.CLOUD.client && window.CLOUD.user ? window.CLOUD : null;
  const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const key = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
  const b64 = (buf) => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const isIosBrowser = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window.PWA && window.PWA.isStandalone());

  async function current() { const reg = await navigator.serviceWorker.ready; return { reg, sub: await reg.pushManager.getSubscription() }; }

  async function state() {
    if (!supported()) return isIosBrowser() ? "ios" : "unsupported";
    if (isIosBrowser()) return "ios";
    if (Notification.permission === "denied") return "denied";
    const { sub } = await current();
    return sub ? "on" : "off";
  }

  async function subscribe() {
    const c = cloud(); if (!c) return "signin";
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm !== "granted") return "denied";
    const { reg, sub: old } = await current();
    const sub = old || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID_PUBLIC) });
    const j = sub.toJSON(), k = j.keys || {};
    const row = { user_id: c.user.id, endpoint: sub.endpoint, p256dh: k.p256dh || b64(sub.getKey("p256dh")), auth: k.auth || b64(sub.getKey("auth")), lang: ar() ? "ar" : "en", user_agent: navigator.userAgent.slice(0, 200) };
    const { error } = await c.client.from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
    if (error) { try { await sub.unsubscribe(); } catch (e) {} return "error"; }
    return "on";
  }

  async function unsubscribe() {
    const { sub } = await current(); if (!sub) return "off";
    const c = cloud(), ep = sub.endpoint;
    try { await sub.unsubscribe(); } catch (e) {}
    if (c) { try { await c.client.from("push_subscriptions").delete().eq("endpoint", ep); } catch (e) {} }
    return "off";
  }

  const MSG = {
    on: () => t("الإشعارات مفعّلة على هذا الجهاز.", "Notifications are on for this device."),
    off: () => t("الإشعارات متوقفة على هذا الجهاز.", "Notifications are off for this device."),
    denied: () => t("الإشعارات محظورة من إعدادات المتصفح. فعّلها من إعدادات الموقع ثم أعد المحاولة.", "Notifications are blocked in browser settings. Allow them in site settings, then try again."),
    ios: () => t("على آيفون وآيباد تعمل الإشعارات بعد تثبيت التطبيق على الشاشة الرئيسية. ثبّته من صفحة «ثبّت التطبيق» ثم افتحه من هناك.", "On iPhone and iPad, notifications work after you add the app to the Home Screen. Install it from the Install page, then open it from there."),
    unsupported: () => t("هذا المتصفح لا يدعم الإشعارات.", "This browser does not support notifications."),
    error: () => t("تعذّر حفظ الاشتراك. حاول لاحقًا.", "Could not save the subscription. Please try again."),
    signin: () => t("سجّل الدخول أولًا.", "Please sign in first.")
  };

  window.PUSH = {
    /* مرحلة تجريبية: الزر للمشرف فقط حتى يُجرَّب الإرسال الفعلي على أجهزة حقيقية؛ يُفتح للمتدربين بوضع ADMIN_ONLY = false */
    enabled: () => !!VAPID_PUBLIC && (!ADMIN_ONLY || !!(window.CLOUD && window.CLOUD.isAdmin && window.CLOUD.isAdmin())),
    state, subscribe, unsubscribe,
    box() {
      return '<section class="db-box push-box" id="push-box"><h3>' + t("الإشعارات", "Notifications") + '</h3><p>' + t("استلم تنبيهات من المنصة على هذا الجهاز (تذكير بانتهاء الاشتراك، إعلانات). الإشعارات عامة ولا تحتوي على درجاتك أو أسئلة الاختبارات.", "Get alerts from the platform on this device (subscription reminders, announcements). Notifications are generic and never contain your scores or exam questions.") + '</p><p class="db-msg" id="push-m" role="status" aria-live="polite"></p><button type="button" class="btn" id="push-b" disabled>…</button></section>';
    },
    async bind(view) {
      const b = view.querySelector("#push-b"), m = view.querySelector("#push-m"); if (!b || !m) return;
      const paint = async (s) => {
        s = s || await state(); m.textContent = MSG[s] ? MSG[s]() : "";
        b.disabled = !(s === "on" || s === "off" || s === "denied");
        b.textContent = s === "on" ? t("إيقاف الإشعارات", "Turn off notifications") : t("تفعيل الإشعارات", "Turn on notifications");
        b.hidden = s === "unsupported" || s === "ios";
        b.dataset.s = s;
      };
      b.onclick = async () => { b.disabled = true; const s = b.dataset.s; const r = s === "on" ? await unsubscribe() : await subscribe(); await paint(r === "on" || r === "off" ? r : null); if (r === "error" || r === "denied") m.textContent = MSG[r](); };
      paint();
    }
  };
})();
