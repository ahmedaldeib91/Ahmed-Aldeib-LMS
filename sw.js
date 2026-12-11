/* Service Worker — منصة أحمد الديب (PWA، المرحلة 1: الأساس).
   مبادئ الأمان:
   - يُخزَّن فقط ما هو ثابت ومن نفس النطاق (CSS/JS/صور/خطوط/manifest).
   - لا يُخزَّن أي طلب إلى نطاق آخر (Supabase، Google…)، فلا أسئلة اختبار ولا مفاتيح إجابات ولا رموز دخول ولا بيانات مستخدم.
   - لا يُخزَّن أي طلب غير GET، ولا ملفات seb/ ولا أي مسار فيه auth/api/rest/functions.
   - التنقل (فتح الصفحات): الشبكة أولًا، وعند انقطاعها تظهر offline.html.
   - لا skipWaiting تلقائي: التحديث يُطبَّق عندما يوافق المستخدم (رسالة SKIP_WAITING). */
const VERSION = "v1";
const SHELL = "pwa-shell-" + VERSION;
const STATIC = "pwa-static-" + VERSION;
const OFFLINE_URL = "offline.html";
const PRECACHE = [OFFLINE_URL, "manifest.webmanifest", "assets/pwa/icon-192.png", "assets/pwa/icon-512.png"];
const MAX_STATIC = 400;
const BLOCKED = /\/(seb|supabase|auth|rest|functions|storage|realtime|api)(\/|$)|\.seb$/i;
const STATIC_EXT = /\.(?:css|js|png|jpe?g|webp|svg|ico|woff2?|ttf|json|webmanifest)$/i;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, STATIC]);
    for (const k of await caches.keys()) if (k.startsWith("pwa-") && !keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => {
  const d = e.data || {};
  const reply = (m) => { try { e.ports[0] && e.ports[0].postMessage(m); } catch (x) {} };
  if (d.type === "SKIP_WAITING") { self.skipWaiting(); return; }
  if (d.type === "GET_STATUS") {
    e.waitUntil((async () => {
      const out = { version: VERSION, caches: [] };
      for (const k of await caches.keys()) { if (!k.startsWith("pwa-")) continue; const n = (await (await caches.open(k)).keys()).length; out.caches.push({ name: k, entries: n }); }
      reply(out);
    })());
    return;
  }
  if (d.type === "CLEAR_CACHES") {
    e.waitUntil((async () => {
      for (const k of await caches.keys()) if (k.startsWith("pwa-")) await caches.delete(k);
      const c = await caches.open(SHELL); await c.addAll(PRECACHE);
      reply({ ok: true });
    })());
  }
});

async function trim(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_STATIC) for (const k of keys.slice(0, keys.length - MAX_STATIC)) await cache.delete(k);
}

/* عند تخزين نسخة جديدة من نفس الملف (?v= مختلف) تُحذف النسخ القديمة لنفس المسار */
async function dropOldVersions(cache, url) {
  const u = new URL(url);
  for (const k of await cache.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await cache.delete(k); }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            /* نطاقات أخرى: لا نلمسها إطلاقًا */
  if (BLOCKED.test(url.pathname)) return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE_URL, { cacheName: SHELL })) || Response.error()));
    return;
  }
  if (!STATIC_EXT.test(url.pathname) || url.pathname.endsWith("/sw.js")) return;

  e.respondWith((async () => {
    const cache = await caches.open(STATIC);
    const hit = await cache.match(req);
    const versioned = url.searchParams.has("v");
    if (hit && versioned) return hit;                          /* ملف بختم إصدار: لا يتغير */
    const net = fetch(req).then(async (res) => {
      if (res && res.ok && res.type === "basic") { await dropOldVersions(cache, req.url); await cache.put(req, res.clone()); trim(cache); }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }                 /* قديم + تحديث بالخلفية */
    return (await net) || Response.error();
  })());
});

/* ---- الإشعارات (المرحلة 5): نص عام فقط، والنقر يفتح المنصة ---- */
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  const title = String(d.title || "منصة أحمد الديب").slice(0, 80);
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true }); all.forEach((c) => { try { c.postMessage({ type: "PUSH_RECEIVED" }); } catch (x) {} }); })());
  e.waitUntil(self.registration.showNotification(title, { body: String(d.body || "").slice(0, 200), icon: "assets/pwa/icon-192.png", badge: "assets/pwa/icon-192.png", dir: "auto", lang: "ar", data: { url: typeof d.url === "string" && d.url.startsWith("#/") ? d.url : "#/dashboard" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL("/" + ((e.notification.data && e.notification.data.url) || "#/dashboard"), self.location.origin).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) { if (new URL(c.url).origin === self.location.origin) { try { await c.focus(); if ("navigate" in c) await c.navigate(target); return; } catch (x) {} } }
    await self.clients.openWindow(target);
  })());
});
