/* وحدة PWA (المرحلة 1): تسجيل الـService Worker وإدارة التحديث وحالة التثبيت.
   مستقلة عن بقية المنصة: تكشف window.PWA لاستخدام صفحة التثبيت ولوحة الإدارة لاحقًا. */
(function () {
  "use strict";
  const ok = "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  const S = { supported: ok, registered: false, updateReady: false, error: "", version: "", listeners: [] };
  let reg = null, reloading = false, deferred = null;
  const KEY = "pmlms.pwa.installed";
  const wasInstalled = () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  const isAr = () => (document.documentElement.lang || "ar").slice(0, 2) === "ar";
  const emit = () => S.listeners.forEach((f) => { try { f(PWA.state()); } catch (e) {} });
  const standalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  function banner() {
    if (document.getElementById("pwa-update")) return;
    const d = document.createElement("div");
    d.id = "pwa-update"; d.setAttribute("role", "status");
    d.innerHTML = '<span></span><button type="button" class="pwa-u-go"></button><button type="button" class="pwa-u-x" aria-label="×">×</button>';
    d.firstChild.textContent = isAr() ? "يتوفر إصدار جديد من المنصة." : "A new version of the platform is available.";
    d.querySelector(".pwa-u-go").textContent = isAr() ? "حدّث الآن" : "Update now";
    d.querySelector(".pwa-u-go").onclick = () => PWA.applyUpdate();
    d.querySelector(".pwa-u-x").onclick = () => d.remove();
    document.body.appendChild(d);
  }

  function track(w) {
    if (!w) return;
    w.addEventListener("statechange", () => {
      if (w.state === "installed" && navigator.serviceWorker.controller) { S.updateReady = true; banner(); emit(); }
    });
  }

  function ask(msg) {
    return new Promise((res) => {
      const w = reg && (reg.active || reg.waiting); if (!w) return res(null);
      const ch = new MessageChannel(); ch.port1.onmessage = (e) => res(e.data); w.postMessage(msg, [ch.port2]); setTimeout(() => res(null), 4000);
    });
  }

  const PWA = {
    state: () => ({ supported: S.supported, registered: S.registered, controlled: !!(navigator.serviceWorker && navigator.serviceWorker.controller), updateReady: S.updateReady, standalone: standalone(), installed: standalone() || wasInstalled(), canInstall: !!deferred, error: S.error }),
    canInstall: () => !!deferred,
    install: async () => {
      if (!deferred) return "unavailable";
      const p = deferred; deferred = null; p.prompt();
      let r = "dismissed"; try { const c = await p.userChoice; r = c && c.outcome === "accepted" ? "accepted" : "dismissed"; } catch (e) {}
      if (r === "accepted") { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
      emit(); return r;
    },
    onChange: (f) => { S.listeners.push(f); },
    isStandalone: standalone,
    checkUpdate: async () => { if (reg) { try { await reg.update(); } catch (e) {} } return PWA.state(); },
    applyUpdate: () => { const w = reg && reg.waiting; if (w) w.postMessage({ type: "SKIP_WAITING" }); else location.reload(); },
    cacheStatus: () => ask({ type: "GET_STATUS" }),
    clearCaches: () => ask({ type: "CLEAR_CACHES" })
  };
  window.PWA = PWA;
  /* حدث التثبيت يصل مبكرًا: نلتقطه هنا في كل صفحة ثم تستخدمه صفحة التثبيت */
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener("appinstalled", () => { deferred = null; try { localStorage.setItem(KEY, "1"); } catch (e) {} emit(); });

  /* تنبيه انقطاع الاتصال: لا يخزّن شيئًا، فقط يوضّح للمستخدم أن الدورات والاختبارات تحتاج إنترنت وأن تقدّمه محفوظ على حسابه */
  let offEl = null, offT = 0;
  function offline(on) {
    clearTimeout(offT);
    if (on) {
      if (offEl) return;
      offEl = document.createElement("div"); offEl.id = "pwa-offline"; offEl.setAttribute("role", "status");
      offEl.textContent = isAr() ? "انقطع الاتصال بالإنترنت. الدورات والاختبارات تحتاج اتصالًا، وتقدّمك محفوظ على حسابك." : "You are offline. Courses and exams need a connection; your progress is saved to your account.";
      document.body.appendChild(offEl);
    } else if (offEl) {
      offEl.textContent = isAr() ? "عاد الاتصال بالإنترنت." : "Back online."; offEl.classList.add("ok");
      const el = offEl; offEl = null; offT = setTimeout(() => el.remove(), 2500);
    }
  }
  window.addEventListener("offline", () => offline(true));
  window.addEventListener("online", () => offline(false));
  if (navigator.onLine === false) window.addEventListener("load", () => offline(true));

  if (!ok) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (reloading) return; reloading = true; location.reload(); });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js", { scope: "/" }).then((r) => {
      reg = r; S.registered = true; emit();
      if (r.waiting && navigator.serviceWorker.controller) { S.updateReady = true; banner(); }
      r.addEventListener("updatefound", () => track(r.installing));
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") r.update().catch(() => {}); });
    }).catch((e) => { S.error = String((e && e.message) || e); emit(); });
  });
})();
