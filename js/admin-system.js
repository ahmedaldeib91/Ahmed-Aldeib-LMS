/* إدارة النظام (لوحة الإدارة): مجموعة «إدارة النظام» في القائمة الجانبية ومسارات #/admin/system/<page>
   وأدوات مشتركة لصفحاتها (سجل التدقيق، فحص صحة المنصة، تقارير التطوير، وصفحتا الإعدادات والتكاملات قيد التنفيذ).
   الأمان الفعلي في الخادم: كل دوال admin_* وEdge Function «platform-health» تتحقق من is_admin(). */
(function () {
  "use strict";
  let X = null;
  /* [المفتاح، الأيقونة، العنوان بالعربية، بالإنجليزية] */
  const PAGES = [
    ["settings", "gear", "إعدادات المنصة", "Platform Settings"],
    ["health", "pulse", "فحص صحة المنصة", "Platform Health Check"],
    ["audit", "clipboard", "سجل التدقيق", "Audit Logs"],
    ["integrations", "plug", "التكاملات", "Integrations"],
    ["devreports", "branch", "تقارير التطوير", "Development Reports"]
  ];
  const SVG = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
    plug: '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5"/>',
    branch: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 7.2v9.6M18 10.2c0 4-6 3.3-11.2 6.8"/>',
    server: '<rect x="3" y="3.5" width="18" height="7" rx="2"/><rect x="3" y="13.5" width="18" height="7" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  const sic = (n, s) => (SVG[n] ? `<svg class="ic" width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${SVG[n]}</svg>` : X.ic(n, s || 18));
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const isSys = (sec) => /^sys:/.test(sec || "");
  const key = (sec) => String(sec || "").slice(4);
  const pageOf = (sec) => PAGES.find((p) => p[0] === key(sec));
  const label = (sec) => { const p = pageOf(sec); return p ? b(p[2], p[3]) : null; };

  /* ---------- أدوات مشتركة لصفحات إدارة النظام ---------- */
  const H = {
    sic,
    /* تاريخ ووقت بأرقام لاتينية */
    dt: (d) => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? String(d) : x.toLocaleString(X.isAr() ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }); },
    rpcv: async (fn, args) => { const { data, error } = await X.db.rpc(fn, args || {}); if (error) throw error; return data; },
    /* رسالة خطأ مفهومة؛ لا تكشف تفاصيل حساسة */
    err: (e) => {
      const m = String((e && e.message) || e || ""), l = m.toLowerCase();
      if (l.includes("forbidden") || l.includes("42501") || (e && e.code === "42501")) return b("هذا الإجراء متاح للمدير فقط.", "Only admins can do this.");
      if (l.includes("failed to fetch") || l.includes("networkerror") || l.includes("load failed")) return b("تعذّر الاتصال بالخادم. تحقق من الاتصال وأعد المحاولة.", "Could not reach the server. Check your connection and try again.");
      if (l.includes("jwt") || l.includes("not authenticated") || l.includes("session expired")) return b("انتهت الجلسة. سجّل الدخول مجددًا.", "Your session expired. Please log in again.");
      if (l.includes("rate limit")) return b("تم تجاوز الحد المؤقت للطلبات. أعد المحاولة بعد قليل.", "Temporary limit reached. Try again shortly.");
      if (l.includes("could not find the function") || l.includes("pgrst202")) return b("دالة الخادم غير موجودة (لم تُطبَّق الترقية بعد).", "Server function not found (migration not applied).");
      return m || b("حدث خطأ غير متوقع.", "Unexpected error.");
    },
    /* استدعاء Edge Function بجلسة المدير الحالية (نفس طريقة admin-create-user) */
    edge: async (fn, body) => {
      const cfg = window.SUPABASE_CFG || {};
      const { data: sd } = await X.db.auth.getSession(); const tok = sd && sd.session && sd.session.access_token;
      if (!tok) { const e = new Error("session expired"); e.http = 401; throw e; }
      let res;
      try { res = await fetch(cfg.url + "/functions/v1/" + fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(body || {}) }); }
      catch (z) { const e = new Error("Failed to fetch"); e.http = 0; throw e; }
      let j = null; try { j = await res.json(); } catch (z) { /* ignore */ }
      if (!res.ok) { const e = new Error(res.status === 401 ? "session expired" : res.status === 403 ? "forbidden" : res.status === 503 ? b("الدالة غير مهيّأة على الخادم (503).", "Function not configured on the server (503).") : (j && j.error) || "HTTP " + res.status); e.http = res.status; throw e; }
      return j;
    },
    /* تنزيل نص كملف (JSON مثلًا) */
    download: (name, text, mime) => { const url = URL.createObjectURL(new Blob([text], { type: mime || "application/json;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); },
    /* Excel عبر js/xlsx-lite.js (تُقص الخلايا الطويلة لحد Excel) */
    xlsx: (name, rows, sheet) => { const cut = rows.map((r) => r.map((v) => (typeof v === "string" && v.length > 32000 ? v.slice(0, 32000) + "…" : v))); window.XLSXLITE.download(name, window.XLSXLITE.write(cut, { rtl: X.isAr(), sheet })); },
    /* طباعة/PDF عبر حاوية #adm-print (نفس نمط بقية تقارير الإدارة) */
    print: (docTitle, html) => { const box = document.createElement("div"); box.id = "adm-print"; box.innerHTML = html; document.body.appendChild(box); const t = document.title; document.title = docTitle; const done = () => { box.remove(); document.title = t; window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); },
    today: () => new Date().toISOString().slice(0, 10),
    loading: (txt) => `<div class="adm-load" aria-busy="true"><span class="spin"></span> ${txt || b("جارٍ التحميل…", "Loading…")}</div>`,
    errBox: (msg, retry) => `<div class="sy-errbox" role="alert"><b>${b("تعذّر التحميل", "Could not load")}</b><p>${esc(msg)}</p>${retry ? `<button type="button" class="btn btn-line sm" data-sy="${esc(retry)}">${sic("refresh", 15)} ${b("إعادة المحاولة", "Retry")}</button>` : ""}</div>`,
    json: (v) => { try { return JSON.stringify(v, null, 2); } catch (z) { return String(v); } },
    wide: (d) => { d.classList.add("sy-wide"); return d; }
  };

  /* ---------- القائمة الجانبية: مجموعة قابلة للطي ---------- */
  const GKEY = "adm.sysgrp.v1";
  function navHtml(cur) {
    let saved = "1"; try { saved = localStorage.getItem(GKEY) || "1"; } catch (z) {}
    const open = isSys(cur) || saved !== "0";
    return `<details class="adm-navgrp" ${open ? "open" : ""}><summary>${sic("server", 18)}<span>${b("إدارة النظام", "System Administration")}</span><i class="sy-chev">${sic("down", 16)}</i></summary><nav aria-label="${b("إدارة النظام", "System Administration")}">${PAGES.map((p) => { const k = "sys:" + p[0], on = cur === k; return `<button type="button" class="adm-nav adm-snav ${on ? "on" : ""}" data-sec="${k}" ${on ? 'aria-current="page"' : ""}>${sic(p[1], 18)}<span>${b(p[2], p[3])}</span></button>`; }).join("")}</nav></details>`;
  }

  /* ---------- الصفحات قيد التنفيذ (لا تتظاهر بالعمل) ---------- */
  function soon(k) {
    const p = PAGES.find((x) => x[0] === k);
    const what = k === "settings"
      ? b("هوية المنصة والألوان والخطوط، إعدادات التسجيل والإشعارات والأمان والخصوصية ووضع الصيانة، مع سجل تغييرات واستعادة القيم السابقة.", "Branding, colors and fonts, registration, notifications, security, privacy and maintenance mode, with a change history and restore.")
      : b("ربط الخدمات الخارجية (البريد عبر Brevo وغيرها): التفعيل والإيقاف، حفظ المفاتيح بأمان في الخادم دون عرضها، واختبار الاتصال وسجل الأحداث.", "Connect external services (Brevo email and others): enable/disable, store keys securely on the server without ever showing them, connection tests and an event log.");
    return `<header class="adm-head"><div><h1>${b(p[2], p[3])}</h1><p>${b("جزء من «إدارة النظام».", "Part of System Administration.")}</p></div></header>
      <section class="sy-card sy-soon"><span class="sy-soon-i">${sic(p[1], 30)}</span><h2>${b("قيد التنفيذ في المرحلة التالية", "Coming in next phase")}</h2><p>${what}</p><p class="sy-muted">${b("لا توجد إعدادات قابلة للتعديل في هذه الصفحة بعد، ولا يُحفظ منها شيء.", "Nothing on this page can be edited or saved yet.")}</p></section>`;
  }

  /* ---------- التوجيه ---------- */
  const MODS = { audit: () => window.AAUDIT, health: () => window.AHEALTH, devreports: () => window.ADEVR };
  function view(sec) {
    const k = key(sec), m = MODS[k] && MODS[k]();
    /* نقطة ربط المرحلة 3: js/admin-integrations.js يعرّف window.AdminIntegrations.mount(el) */
    if (k === "integrations" && window.AdminIntegrations && typeof window.AdminIntegrations.mount === "function") return `<div id="sy-root"><div id="sy-integrations"></div></div>`;
    if (k === "settings" || k === "integrations") return `<div id="sy-root">${soon(k)}</div>`;
    if (!m) return `<div id="sy-root"><div class="adm-empty"><h3>${b("الصفحة غير متاحة", "Page unavailable")}</h3><p>${b("ملف الصفحة لم يُحمَّل؛ حدّث الصفحة.", "The page script did not load; refresh the page.")}</p></div></div>`;
    return `<div id="sy-root">${m.view()}</div>`;
  }
  function wire(root, sec) {
    const g = root.querySelector(".adm-navgrp"); if (g) g.addEventListener("toggle", () => { try { localStorage.setItem(GKEY, g.open ? "1" : "0"); } catch (z) {} });
    if (!isSys(sec)) return;
    const k = key(sec), m = MODS[k] && MODS[k](), box = root.querySelector("#sy-root");
    if (k === "integrations") { const el = root.querySelector("#sy-integrations"); if (el && window.AdminIntegrations) { try { window.AdminIntegrations.mount(el); } catch (e) { el.innerHTML = soon(k); if (window.console) console.warn("AdminIntegrations.mount failed", e); } } return; }
    if (m && box) m.wire(box);
  }
  /* مزامنة عنوان الصفحة مع القسم دون إعادة تحميل اللوحة (replaceState لا يطلق hashchange) */
  function syncHash(sec) {
    const h = location.hash; if (!/^#\/admin(\/|$|\?)/.test(h)) return;
    const want = isSys(sec) ? "#/admin/system/" + key(sec) : "#/admin";
    if ((isSys(sec) || /^#\/admin\/system\//.test(h)) && h !== want) { try { history.replaceState(history.state, "", want); } catch (z) {} }
  }
  function fromHash() { const m = location.hash.match(/^#\/admin\/system\/([a-z]+)/); return m && PAGES.some((p) => p[0] === m[1]) ? "sys:" + m[1] : m ? "sys:health" : null; }

  window.ASYS = {
    init(ctx) { X = ctx; ["AAUDIT", "AHEALTH", "ADEVR"].forEach((n) => { if (window[n]) window[n].init(ctx, H); }); },
    navHtml, view, wire, label, isSys, syncHash, fromHash, H
  };
})();
