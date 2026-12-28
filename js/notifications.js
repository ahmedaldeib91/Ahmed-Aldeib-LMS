/* جرس الإشعارات: صندوق إشعارات المتدرب داخل المنصة (جدول user_notifications، قراءة حسابه فقط).
   يظهر بعد تسجيل الدخول في رأس الموقع مع عدّاد غير المقروء؛ يتحدّث عند فتح الصفحة وكل دقيقتين وعند وصول إشعار دفع. */
(function () {
  "use strict";
  const ar = () => (document.documentElement.lang || "ar").slice(0, 2) === "ar";
  const t = (a, e) => (ar() ? a : e);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cloud = () => (window.CLOUD && window.CLOUD.enabled && window.CLOUD.client && window.CLOUD.user ? window.CLOUD : null);
  const SVG = '<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg>';
  let items = [], unread = 0, msgs = [], msgN = 0, loaded = false, open = false, timer = 0, busy = false;

  const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return t("الآن", "now");
    if (s < 3600) return Math.floor(s / 60) + t(" د", " m");
    if (s < 86400) return Math.floor(s / 3600) + t(" س", " h");
    return Math.floor(s / 86400) + t(" يوم", " d");
  };

  function bell() {
    if (!cloud()) return "";
    const l = t("الإشعارات", "Notifications");
    return '<div class="nf-wrap"><button type="button" class="nf-bell" id="nf-bell" aria-label="' + l + '" aria-haspopup="true" aria-expanded="false">' + SVG + '<span class="nf-n" id="nf-n" hidden>0</span></button></div>';
  }

  const fromCompany = (x) => /^aa:c(cert|group):/.test(x.ref || "");
  const isAdm = () => { const c = cloud(); return !!(c && c.isAdmin && c.isAdmin()); };
  const total = () => unread + msgN;
  const MSG_ROUTE = "#/admin/system/engage/contactmsgs";

  function paintBadge() {
    const n = document.getElementById("nf-n"); if (!n) return;
    const k = total();
    n.hidden = !k; n.textContent = k > 9 ? "9+" : String(k);
    const b = document.getElementById("nf-bell"); if (b) b.setAttribute("aria-label", t("الإشعارات", "Notifications") + (k ? " (" + k + " " + t("جديد", "new") + ")" : ""));
  }

  async function load() {
    const c = cloud(); if (!c || busy) return; busy = true;
    try {
      const r = await c.client.from("user_notifications").select("id,title,body,url,ref,created_at,read_at").order("created_at", { ascending: false }).limit(20);
      if (!r.error) { items = r.data || []; loaded = true; }
      const u = await c.client.from("user_notifications").select("id", { count: "exact", head: true }).is("read_at", null);
      if (!u.error && typeof u.count === "number") unread = u.count; else unread = items.filter((x) => !x.read_at).length;
      if (isAdm()) {
        /* استفسارات «تواصل معنا» الجديدة (status = new): تُحذف من العدّاد عند فتحها (تصير read) */
        /* إدارة الإشعارات: إن أوقف المدير نوع «contact» لا تُعرض الاستفسارات في الجرس (الافتراضي مفعّل) */
        const pf = await c.client.from("admin_alert_prefs").select("enabled").eq("key", "contact").maybeSingle();
        if (!pf.error && pf.data && pf.data.enabled === false) { msgs = []; msgN = 0; }
        else {
        const m = await c.client.from("contact_messages").select("id,code,name,topic,created_at", { count: "exact" }).eq("status", "new").order("created_at", { ascending: false }).limit(20);
        if (!m.error) { msgs = m.data || []; msgN = typeof m.count === "number" ? m.count : msgs.length; }
        }
      } else { msgs = []; msgN = 0; }
    } catch (e) {}
    busy = false; paintBadge(); if (open) render();
  }

  function panel() {
    let p = document.getElementById("nf-panel");
    if (!p) { p = document.createElement("div"); p.id = "nf-panel"; p.className = "nf-panel"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", t("الإشعارات", "Notifications")); document.body.appendChild(p); }
    return p;
  }

  function place() {
    const b = document.getElementById("nf-bell"), p = document.getElementById("nf-panel"); if (!b || !p) return;
    const r = b.getBoundingClientRect(), w = Math.min(380, innerWidth - 20);
    p.style.width = w + "px"; p.style.top = Math.round(r.bottom + 8) + "px";
    p.style.left = Math.round(Math.min(Math.max(10, r.right - w), innerWidth - w - 10)) + "px";
    p.style.maxHeight = Math.max(240, innerHeight - r.bottom - 24) + "px";
  }

  function render() {
    const p = panel();
    const mh = msgs.length ? '<div class="nf-sec">' + t("استفسارات التواصل الجديدة", "New contact inquiries") + " (" + msgN + ')</div><ul class="nf-list">' + msgs.map((x) => '<li><button type="button" class="nf-it un nf-msg" data-mid="' + esc(x.id) + '"><span class="nf-dot" aria-hidden="true"></span><span class="nf-tx"><b>' + esc(x.name) + "</b><span>" + esc(x.code) + "</span><small>" + ago(x.created_at) + "</small></span></button></li>").join("") + "</ul>" : "";
    const ul = (a) => '<ul class="nf-list">' + a.map((x) => '<li><button type="button" class="nf-it' + (x.read_at ? "" : " un") + '" data-id="' + esc(x.id) + '" data-url="' + esc(x.url) + '"><span class="nf-dot" aria-hidden="true"></span><span class="nf-tx"><b>' + esc(x.title) + "</b><span>" + esc(x.body) + "</span><small>" + ago(x.created_at) + "</small></span></button></li>").join("") + "</ul>";
    const loading = '<p class="nf-empty" aria-busy="true">' + t("جارٍ التحميل…", "Loading…") + "</p>", none = '<p class="nf-empty">' + t("لا توجد إشعارات بعد.", "No notifications yet.") + "</p>";
    let list;
    if (!loaded) list = mh + loading;
    else if (!isAdm()) list = items.length ? ul(items) : none;
    else {
      /* المدير: ما ترسله منصة الشركة (شهادات ومجموعات) منفصل عمّا تصدره المنصة */
      const co = items.filter(fromCompany), own = items.filter((x) => !fromCompany(x));
      const head = (a, e) => '<h3 class="nf-src">' + t(a, e) + "</h3>";
      list = (co.length ? head("من الشركة", "From the company") + ul(co) : "")
        + (own.length || mh ? head("من منصتي", "From my platform") + mh + (own.length ? ul(own) : "") : "")
        || none;
    }
    p.innerHTML = '<div class="nf-h"><b>' + t("الإشعارات", "Notifications") + '</b><button type="button" class="nf-all" id="nf-all"' + (unread ? "" : " disabled") + ">" + t("تعليم الكل كمقروء", "Mark all as read") + '</button></div><div class="nf-b">' + list + "</div>";
    p.querySelector("#nf-all").onclick = markAll;
    p.querySelectorAll(".nf-it").forEach((b) => { b.onclick = () => (b.dataset.mid ? openMsg(b.dataset.mid) : openItem(b.dataset.id, b.dataset.url)); });
    place();
  }

  async function markRead(ids) {
    const c = cloud(); if (!c || !ids.length) return;
    const now = new Date().toISOString();
    items.forEach((x) => { if (ids.includes(x.id) && !x.read_at) { x.read_at = now; unread = Math.max(0, unread - 1); } });
    paintBadge(); if (open) render();
    try { await c.client.from("user_notifications").update({ read_at: now }).in("id", ids).is("read_at", null); } catch (e) {}
  }
  /* يعلّم استفسارًا كمقروء (status new → read) فينقص العدّاد؛ يُستدعى من الجرس ومن صفحة رسائل التواصل عند فتح الرسالة */
  async function msgRead(id) {
    const c = cloud(); if (!c || !isAdm()) return;
    const had = msgs.some((x) => x.id === id);
    if (had) { msgs = msgs.filter((x) => x.id !== id); msgN = Math.max(0, msgN - 1); paintBadge(); if (open) render(); }
    try { await c.client.from("contact_messages").update({ status: "read", updated_at: new Date().toISOString() }).eq("id", id).eq("status", "new"); } catch (e) {}
    load();
  }
  function openMsg(id) { msgRead(id); close(); location.hash = MSG_ROUTE; }
  const markAll = () => markRead(items.filter((x) => !x.read_at).map((x) => x.id));
  function openItem(id, url) { markRead([id]); close(); if (/^#\/[A-Za-z0-9/_?=&.-]*$/.test(url || "")) location.hash = url; }

  function show() { open = true; const b = document.getElementById("nf-bell"); if (b) b.setAttribute("aria-expanded", "true"); render(); load(); }
  function close() { open = false; const b = document.getElementById("nf-bell"); if (b) b.setAttribute("aria-expanded", "false"); const p = document.getElementById("nf-panel"); if (p) p.remove(); }

  function bind() {
    const b = document.getElementById("nf-bell"); if (!b) return;
    b.onclick = (e) => { e.stopPropagation(); open ? close() : show(); };
    paintBadge(); load();
    clearInterval(timer); timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, 120000);
  }

  /* composedPath يُحسب لحظة النقر، فلا يُغلق الصندوق عندما يُعاد رسم محتواه أثناء النقر (تعليم الكل) */
  document.addEventListener("click", (e) => { if (!open) return; const p = e.composedPath ? e.composedPath() : []; if (!p.some((n) => n && (n.id === "nf-panel" || n.id === "nf-bell"))) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { close(); const b = document.getElementById("nf-bell"); if (b) b.focus(); } });
  window.addEventListener("resize", () => { if (open) place(); });
  window.addEventListener("hashchange", () => { if (open) close(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") load(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "PUSH_RECEIVED") load(); });

  window.NOTIF = { bell, bind, reload: load, msgRead };
})();
