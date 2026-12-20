/* إدارة النظام (لوحة الإدارة): مجموعة «إدارة النظام» في القائمة الجانبية ومسارات #/admin/system/<page>[/<tab>]
   وأدوات مشتركة لصفحاتها: فحص المنصة (الخدمات والتكاملات + فحص البيانات)، سجل التدقيق، التكاملات،
   اختبارات آمنة SEB، تقارير التطوير (سجل الإصدارات + التقارير والنسخ)، وصفحة الإعدادات قيد التنفيذ.
   الأمان الفعلي في الخادم: كل دوال admin_* وEdge Function «platform-health» تتحقق من is_admin(). */
(function () {
  "use strict";
  let X = null;
  /* [المفتاح، الأيقونة، العنوان بالعربية، بالإنجليزية] */
  const PAGES = [
    ["settings", "gear", "إعدادات المنصة", "Platform Settings"],
    ["health", "pulse", "فحص المنصة", "Platform Check"],
    ["audit", "clipboard", "سجل التدقيق", "Audit Logs"],
    ["security", "shield", "الحماية والمراقبة الأمنية", "Content Protection & Security"],
    ["integrations", "plug", "التكاملات", "Integrations"],
    ["seb", "lock", "اختبارات آمنة SEB", "Safe Exam Browser"],
    ["engage", "chat", "إدارة التواصل والتفاعل", "Communication & Engagement"],
    ["devcheck", "server", "فحص الأجهزة الحقيقية", "Real-device checks"],
    ["supabase", "db", "Supabase", "Supabase"],
    ["devreports", "branch", "تقارير التطوير", "Development Reports"]
  ];
  /* صفحات بتبويبات داخلية: كل تبويب يعرض وحدة قائمة بلا إعادة كتابة لمنطقها (انظر PANES).
     head = [عنوان الصفحة عربي، إنجليزي، وصفها عربي، إنجليزي]، items = [[معرّف التبويب، عربي، إنجليزي]] والأول افتراضي */
  const TABS = {
    health: { head: ["فحص المنصة", "Platform Check", "فحص الخدمات والتكاملات (قاعدة البيانات والمصادقة والتخزين والبريد والواجهات) وفحص سلامة بيانات المنصة وواجهتها، في مكان واحد.", "Check the services and integrations (database, auth, storage, email, APIs) and the integrity of the platform's data and UI, in one place."], items: [["services", "الخدمات والتكاملات", "Services & integrations"], ["data", "فحص البيانات", "Data check"]] },
    engage: { head: ["إدارة التواصل والتفاعل", "Communication & Engagement", "كل ما يخص تواصلك مع المتدربين وتفاعلهم معك: الإشعارات والإعلانات، تقييمات الدورات، التوصيات والتغذية الراجعة، ورسائل صفحة «تواصل معنا».", "Everything about your communication with learners and their engagement: notifications and announcements, course reviews, recommendations and feedback, and Contact page messages."], items: [["announce", "الإشعارات والإعلانات", "Notifications & announcements"], ["reviews", "تقييمات الدورات", "Course reviews"], ["feedback", "التغذية الراجعة", "Feedback"], ["contactmsgs", "رسائل التواصل", "Contact messages"], ["alerts", "إدارة الإشعارات", "Notification management"]] },
    devreports: { head: ["تقارير التطوير", "Development Reports", "سجل إصدارات الموقع (ما تغيّر وأين وصل العمل)، والتقارير والنسخ المسجّلة في قاعدة البيانات.", "The site's release log (what changed and where the work stands) and the reports and versions recorded in the database."], items: [["releases", "سجل الإصدارات", "Release log"], ["reports", "التقارير والنسخ", "Reports & versions"]] }
  };
  /* أقسام كانت في القائمة الرئيسية ونُقلت إلى هنا (seb / diag / devlog): [الصفحة الجديدة، التبويب]. تُحوَّل تلقائيًا (انظر redirect) */
  const LEGACY = { seb: ["seb"], diag: ["health", "data"], devlog: ["devreports", "releases"], announce: ["engage", "announce"], reviews: ["engage", "reviews"], feedback: ["engage", "feedback"], contactmsgs: ["engage", "contactmsgs"] };
  const TAB = {}; /* الصفحة ← التبويب الحالي؛ يبقى عبر إعادة رسم اللوحة (X.draw) */
  const tabOf = (k) => { const t = TABS[k]; return t ? (t.items.some((i) => i[0] === TAB[k]) ? TAB[k] : t.items[0][0]) : ""; };
  const SVG = {
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h7M8.5 14h4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    db: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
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
  /* شارة عدّاد اختيارية بجانب عنصر القائمة (كانت لتقرير التطوير في القائمة الرئيسية): عدد إصدارات سجل التطوير */
  const COUNT = { devreports: () => (window.DEVLOG && window.DEVLOG.releases ? window.DEVLOG.releases.length : 0) };
  /* صفحات تُعرض كقسم رئيسي في القائمة (خارج مجموعة «إدارة النظام») مع بقائها هنا تقنيًا */
  const MAIN = ["engage"];
  const isMain = (sec) => isSys(sec) && MAIN.includes(key(sec));
  function mainNav(cur) {
    return MAIN.map((k) => { const p = PAGES.find((x) => x[0] === k), on = cur === "sys:" + k; return p ? `<button type="button" class="adm-nav ${on ? "on" : ""}" data-sec="sys:${k}" ${on ? 'aria-current="page"' : ""}>${sic(p[1], 18)}<span>${b(p[2], p[3])}</span></button>` : ""; }).join("");
  }
  function navHtml(cur) {
    let saved = "1"; try { saved = localStorage.getItem(GKEY) || "1"; } catch (z) {}
    const open = (isSys(cur) && !isMain(cur)) || saved !== "0";
    return `<details class="adm-navgrp sy-grp" ${open ? "open" : ""}><summary>${sic("server", 18)}<span>${b("إدارة النظام", "System Administration")}</span><i class="sy-chev">${sic("down", 16)}</i></summary><nav aria-label="${b("إدارة النظام", "System Administration")}">${PAGES.filter((p) => !MAIN.includes(p[0])).map((p) => { const k = "sys:" + p[0], on = cur === k, n = COUNT[p[0]] ? COUNT[p[0]]() : 0; return `<button type="button" class="adm-nav adm-snav ${on ? "on" : ""}" data-sec="${k}" title="${esc(b(p[2], p[3]))}" ${on ? 'aria-current="page"' : ""}>${sic(p[1], 18)}<span>${b(p[2], p[3])}</span>${n ? `<em>${X.N(n)}</em>` : ""}</button>`; }).join("")}</nav></details>`;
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
  const MODS = { audit: () => window.AAUDIT, security: () => window.ASECMON, seb: () => window.ASEB, supabase: () => window.ASUPA, announce: () => window.ANNOUNCE, reviews: () => window.AREVIEWS, feedback: () => window.AFEEDBACK, contactmsgs: () => window.ACONTACT, devcheck: () => window.ADEVCHECK };
  /* محتوى كل تبويب في الصفحات المركّبة: وحدة موجودة تُعرض مضمَّنة (view({embedded:true})) وتُربط على حاوية التبويب،
     أو html جاهز بلا ربط (سجل الإصدارات يُرسم من admin.js ويعالج زر PDF هناك) */
  const PANES = {
    "health/services": { m: () => window.AHEALTH },
    "health/data": { m: () => window.ADIAG },
    "engage/announce": { m: () => window.ANNOUNCE },
    "engage/reviews": { m: () => window.AREVIEWS },
    "engage/feedback": { m: () => window.AFEEDBACK },
    "engage/contactmsgs": { m: () => window.ACONTACT },
    "engage/alerts": { m: () => window.AALERTS },
    "devreports/releases": { html: () => (X.devlogView ? X.devlogView(true) : "") },
    "devreports/reports": { m: () => window.ADEVR }
  };
  const unavailable = () => `<div class="adm-empty"><h3>${b("الصفحة غير متاحة", "Page unavailable")}</h3><p>${b("ملف الصفحة لم يُحمَّل؛ حدّث الصفحة.", "The page script did not load; refresh the page.")}</p></div>`;
  const paneOf = (k) => PANES[k + "/" + tabOf(k)];
  function paneHtml(k) {
    const p = paneOf(k); if (!p) return unavailable();
    if (p.html) return p.html();
    const m = p.m(); return m ? m.view({ embedded: true }) : unavailable();
  }
  /* صفحة بتبويبات: عنوان الصفحة + شريط تبويبات (نفس مكوّن adm-tabs) + حاوية التبويب الحالي */
  function tabbed(k) {
    const T = TABS[k], cur = tabOf(k);
    return `<header class="adm-head"><div><h1>${b(T.head[0], T.head[1])}</h1><p>${b(T.head[2], T.head[3])}</p></div></header>
      <div class="adm-tabs sy-pgtabs" role="tablist" aria-label="${esc(b(T.head[0], T.head[1]))}">${T.items.map(([id, ar, en]) => `<button type="button" role="tab" id="sy-pgt-${id}" class="${id === cur ? "on" : ""}" aria-selected="${id === cur}" aria-controls="sy-pane" data-sypg="${id}">${b(ar, en)}</button>`).join("")}</div>
      <div id="sy-pane" role="tabpanel" aria-labelledby="sy-pgt-${cur}">${paneHtml(k)}</div>`;
  }
  function view(sec) {
    const k = key(sec);
    /* نقطة ربط المرحلة 3: js/admin-integrations.js يعرّف window.AdminIntegrations.mount(el) */
    if (k === "integrations" && window.AdminIntegrations && typeof window.AdminIntegrations.mount === "function") return `<div id="sy-root"><div id="sy-integrations"></div></div>`;
    /* المرحلة 4: js/admin-settings.js يعرّف window.AdminSettings.mount(el, ctx) */
    if (k === "settings" && window.AdminSettings && typeof window.AdminSettings.mount === "function") return `<div id="sy-root"><div id="sy-settings"></div></div>`;
    if (k === "settings" || k === "integrations") return `<div id="sy-root">${soon(k)}</div>`;
    if (TABS[k]) return `<div id="sy-root">${tabbed(k)}</div>`;
    const m = MODS[k] && MODS[k]();
    if (!m) return `<div id="sy-root">${unavailable()}</div>`;
    return `<div id="sy-root">${m.view()}</div>`;
  }
  function wire(root, sec) {
    const g = root.querySelector(".adm-navgrp"); if (g) g.addEventListener("toggle", () => { try { localStorage.setItem(GKEY, g.open ? "1" : "0"); } catch (z) {} });
    /* على الجوال تُعرض القائمة شريطًا أفقيًا قابلًا للتمرير ويعود تمريره للبداية مع كل رسم: أظهِر العنصر النشط (لا يحرّك الصفحة عموديًا) */
    const on = root.querySelector(".adm-snav.on"), nv = on && on.parentElement;
    if (nv && nv.scrollWidth > nv.clientWidth + 1) { const nr = nv.getBoundingClientRect(), r = on.getBoundingClientRect(); if (r.left < nr.left || r.right > nr.right) nv.scrollLeft += r.left + r.width / 2 - (nr.left + nr.width / 2); }
    /* مغادرة صفحة الإعدادات: إنهاء المعاينة وإزالة مستمعاتها (المسودة تبقى في الذاكرة) */
    if (window.AdminSettings && window.AdminSettings.unmount && !(isSys(sec) && key(sec) === "settings")) window.AdminSettings.unmount();
    if (!isSys(sec)) return;
    const k = key(sec), box = root.querySelector("#sy-root");
    if (k === "settings") { const el = root.querySelector("#sy-settings"); if (el && window.AdminSettings) { try { window.AdminSettings.mount(el, X); } catch (e) { el.innerHTML = soon(k); if (window.console) console.warn("AdminSettings.mount failed", e); } } return; }
    if (k === "integrations") { const el = root.querySelector("#sy-integrations"); if (el && window.AdminIntegrations) { try { window.AdminIntegrations.mount(el); } catch (e) { el.innerHTML = soon(k); if (window.console) console.warn("AdminIntegrations.mount failed", e); } } return; }
    if (!box) return;
    if (TABS[k]) {
      /* تبديل التبويب: إعادة رسم اللوحة كبقية أقسامها فيُبنى الربط من جديد بلا تراكم مستمعات؛ التبويب محفوظ في TAB والعنوان */
      box.addEventListener("click", (e) => {
        const t = e.target.closest("[data-sypg]"); if (!t || t.dataset.sypg === tabOf(k)) return;
        TAB[k] = t.dataset.sypg; X.draw();
        const nb = document.getElementById("sy-pgt-" + t.dataset.sypg); if (nb) nb.focus();
      });
      const p = paneOf(k), m = p && p.m && p.m(), pane = box.querySelector("#sy-pane");
      if (m && pane) m.wire(pane);
      return;
    }
    const m = MODS[k] && MODS[k]();
    if (m) m.wire(box);
  }
  /* قسم قديم (seb / diag / devlog) ← مفتاح صفحته الجديدة في إدارة النظام مع ضبط التبويب؛ أي قيمة أخرى تعود كما هي */
  function redirect(sec) { const l = LEGACY[sec]; if (!l) return sec; if (l[1]) TAB[l[0]] = l[1]; return "sys:" + l[0]; }
  /* مزامنة عنوان الصفحة مع القسم دون إعادة تحميل اللوحة (replaceState لا يطلق hashchange) */
  function syncHash(sec) {
    const h = location.hash; if (!/^#\/admin(\/|$|\?)/.test(h)) return;
    const k = isSys(sec) ? key(sec) : "", want = k ? "#/admin/system/" + k + (TABS[k] ? "/" + tabOf(k) : "") : "#/admin";
    if ((isSys(sec) || /^#\/admin\/system\//.test(h)) && h !== want) { try { history.replaceState(history.state, "", want); } catch (z) {} }
  }
  /* #/admin/system/<page>[/<tab>]؛ تُقبل أيضًا الروابط/الأسماء القديمة (#/admin/seb و #/admin/diag و #/admin/devlog). صفحة مجهولة ← الأولى الفعلية (فحص المنصة) */
  function fromHash() {
    const h = location.hash; let m = h.match(/^#\/admin\/system\/([a-z]+)(?:\/([a-z]+))?/), page, tab;
    if (m) { page = m[1]; tab = m[2]; } else if ((m = h.match(/^#\/admin\/(seb|diag|devlog)(?:[/?]|$)/))) { page = m[1]; } else return null;
    if (LEGACY[page] && !PAGES.some((p) => p[0] === page)) { tab = LEGACY[page][1] || tab; page = LEGACY[page][0]; }
    if (!PAGES.some((p) => p[0] === page)) return "sys:health";
    if (TABS[page]) { if (tab && TABS[page].items.some((i) => i[0] === tab)) TAB[page] = tab; else delete TAB[page]; }
    return "sys:" + page;
  }

  window.ASYS = {
    init(ctx) { X = ctx; ["AAUDIT", "AHEALTH", "ADEVR", "ASECMON", "APDFWM", "ASUPA", "ANNOUNCE", "AREVIEWS", "AFEEDBACK", "ACONTACT", "AALERTS", "ASUBREQ", "ADEVCHECK"].forEach((n) => { if (window[n]) window[n].init(ctx, H); }); },
    navHtml, mainNav, isMain, view, wire, label, isSys, syncHash, fromHash, redirect, H
  };
})();
