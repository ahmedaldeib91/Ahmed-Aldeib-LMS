/* Google Analytics (GA4) — يُحمَّل فقط عند تفعيل المدير له من «إعدادات المنصة ← إحصائيات الزوار».
   المعرّف والتفعيل يأتيان من RPC عامة (public_analytics_config). لا يعمل مع Do-Not-Track، ولا يرسل صفحات الإدارة. */
(function () {
  "use strict";
  const cfg = window.SUPABASE_CFG || {};
  if (!cfg.url || !cfg.anonKey || !window.fetch) return;
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
  const page = () => (location.hash || "#/").replace(/^#/, "") || "/";
  let id = "";
  function send() { const p = page(); if (/^\/admin/.test(p)) return; window.gtag("event", "page_view", { page_path: p, page_location: location.origin + location.pathname + "#" + p, page_title: document.title }); }
  fetch(cfg.url + "/rest/v1/rpc/public_analytics_config", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + cfg.anonKey }, body: "{}" })
    .then((r) => (r.ok ? r.json() : null)).then((c) => {
      if (!c || c.enabled !== true || !/^G-[A-Z0-9]{4,20}$/.test(c.measurement_id || "")) return;
      id = c.measurement_id;
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id); document.head.appendChild(s);
      window.gtag("js", new Date()); window.gtag("config", id, { anonymize_ip: c.anonymize_ip !== false, send_page_view: false });
      send(); window.addEventListener("hashchange", send);
    }).catch(() => {});
})();
