/* فحص صحة المنصة (تبويب «الخدمات والتكاملات» في إدارة النظام ← فحص المنصة): فحوص حقيقية على الخادم عبر Edge Function «platform-health»
   + أرقام admin_health_stats() + قياسات من المتصفح (زمن رحلة RPC، توقيت تحميل الصفحة، أخطاء الصفحة).
   قاعدة صارمة: لا تُعرض أي خدمة «سليمة» دون نتيجة فحص فعلية؛ ما لم يُفحص أو تعذّر فحصه = «غير معروف». */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const CHECKS = ["database", "auth", "storage", "email", "api", "site", "performance"];
  const TABS = [
    ["database", "قاعدة البيانات", "Database", ["database"]],
    ["auth", "المصادقة", "Authentication", ["auth"]],
    ["storage", "التخزين", "Storage", ["storage"]],
    ["email", "البريد", "Email", ["email"]],
    ["api", "الواجهات والتكاملات", "API & Integrations", ["api", "site"]],
    ["performance", "الأداء", "Performance", ["database", "auth", "api", "site", "performance"]]
  ];
  const NAME = { database: ["قاعدة البيانات", "Database"], auth: ["المصادقة", "Authentication"], storage: ["التخزين", "Storage"], email: ["البريد (Brevo)", "Email (Brevo)"], api: ["واجهة REST والدوال", "REST API & functions"], site: ["الموقع العام", "Public website"], performance: ["الأداء (الخادم)", "Performance (server)"] };
  const ST = { healthy: ["سليم", "Healthy"], warning: ["تحذير", "Warning"], critical: ["حرج", "Critical"], unknown: ["غير معروف", "Unknown"] };
  const RANK = { healthy: 0, unknown: 1, warning: 2, critical: 3 };
  const R = { tab: "database", res: {}, running: new Set(), runErr: "", lastAt: null, stats: null, statsErr: "", statsLoading: false, client: null };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const stL = (s) => b(...(ST[s] || ST.unknown));
  const badge = (s) => `<span class="sy-st ${ST[s] ? s : "unknown"}"><i></i>${esc(stL(s))}</span>`;
  const worst = (a) => a.reduce((w, s) => (RANK[s] > RANK[w] ? s : w), "healthy");
  const ms = (v) => (v == null ? "—" : (v < 10 ? Number(v).toFixed(1) : N(Math.round(v))) + " ms");
  const bytes = (n) => { n = Number(n); if (!isFinite(n)) return "—"; const u = ["B", "KB", "MB", "GB"]; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return (i ? n.toFixed(1) : n) + " " + u[i]; };

  /* ---------- قياسات المتصفح ---------- */
  async function clientMeasure() {
    const out = { at: new Date().toISOString(), rtt: [], rttErr: "" };
    for (let i = 0; i < 3; i++) { /* أخف استدعاء ممكن: is_admin() */
      const t0 = performance.now();
      try { const { error } = await X.db.rpc("is_admin"); if (error) throw error; out.rtt.push(Math.round(performance.now() - t0)); }
      catch (e) { out.rttErr = H.err(e); break; }
    }
    try {
      const nav = performance.getEntriesByType("navigation")[0];
      if (nav) out.nav = { ttfb: Math.round(nav.responseStart - nav.requestStart), dom: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), type: nav.type };
      const res = performance.getEntriesByType("resource");
      out.res = { n: res.length, kb: Math.round(res.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024), slow: res.filter((r) => r.duration > 1500).length };
    } catch (z) { /* غير مدعوم */ }
    /* أخطاء هذه الصفحة منذ تحميلها (من js/errlog.js): العدد وآخر 3 رسائل فقط، دون أي بيانات شخصية */
    const since = performance.timeOrigin || 0, errs = (window.ERRLOG ? window.ERRLOG.get() : []).filter((e) => e.t >= since);
    out.errs = { n: errs.length, last: errs.slice(-3).map((e) => ({ k: e.k, m: String(e.m || "").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").slice(0, 160), t: e.t })), available: !!window.ERRLOG };
    return out;
  }
  const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  /* تصنيف قياسات المتصفح (حدود عتبة واضحة؛ بلا قياس = غير معروف) */
  function clientStatus(c) {
    if (!c) return "unknown";
    const m = median(c.rtt), a = [];
    a.push(m == null ? "unknown" : m > 3000 ? "critical" : m > 1000 ? "warning" : "healthy");
    if (c.nav && c.nav.load > 0) a.push(c.nav.load > 8000 ? "warning" : "healthy");
    a.push(c.errs && c.errs.n > 0 ? "warning" : "healthy");
    return worst(a);
  }

  /* ---------- التشغيل ---------- */
  async function runChecks(list, sendTest) {
    const want = [...new Set(list)]; want.forEach((c) => R.running.add(c)); R.runErr = ""; paint();
    try {
      const j = await H.edge("platform-health", sendTest ? { checks: want, send_test: true } : { checks: want });
      const got = new Set();
      (j && j.results || []).forEach((r) => { if (CHECKS.includes(r.name)) { R.res[r.name] = Object.assign({}, r, { at: j.at || new Date().toISOString() }); got.add(r.name); } });
      want.filter((c) => !got.has(c)).forEach((c) => (R.res[c] = { name: c, status: "unknown", latency_ms: null, details: {}, error: b("لم يُرجع الخادم نتيجة لهذا الفحص.", "The server returned no result for this check."), at: new Date().toISOString() }));
      R.lastAt = (j && j.at) || new Date().toISOString();
      if (sendTest) { const st = R.res.email && R.res.email.details && R.res.email.details.send_test; X.toast(st && st.ok ? b("أُرسلت رسالة الاختبار.", "Test email sent.") : b("تعذّر إرسال رسالة الاختبار؛ راجع التفاصيل.", "The test email failed; see details."), !(st && st.ok)); }
    } catch (e) {
      /* فشل الفحص نفسه: النتيجة «غير معروف» مع السبب، وليست «سليم» أبدًا */
      const msg = H.err(e); R.runErr = msg;
      want.forEach((c) => (R.res[c] = { name: c, status: "unknown", latency_ms: null, details: {}, error: b("تعذّر تنفيذ الفحص: ", "The check could not run: ") + msg, at: new Date().toISOString() }));
    }
    want.forEach((c) => R.running.delete(c)); paint();
  }
  async function loadStats() {
    R.statsLoading = true; R.statsErr = ""; paint();
    try { R.stats = await H.rpcv("admin_health_stats"); } catch (e) { R.statsErr = H.err(e); }
    R.statsLoading = false; paint();
  }
  async function runClient() { R.client = await clientMeasure(); paint(); }

  /* ---------- العرض ---------- */
  function overall() {
    const ran = CHECKS.filter((c) => R.res[c]), sts = ran.map((c) => R.res[c].status);
    const cnt = { healthy: 0, warning: 0, critical: 0, unknown: 0 }; sts.forEach((s) => (cnt[ST[s] ? s : "unknown"]++));
    const notRun = CHECKS.length - ran.length; cnt.unknown += notRun;
    return { st: ran.length ? worst(sts.concat(notRun ? ["unknown"] : [])) : "unknown", cnt, notRun, ran: ran.length };
  }
  /* o.embedded: مضمَّن كتبويب داخل صفحة «فحص المنصة» (العنوان الرئيسي من الصفحة الحاضنة فلا يتكرر) */
  function view(o) {
    const emb = !!(o && o.embedded);
    return `<header class="adm-head${emb ? " sy-emb" : ""}"><div>${emb ? "" : `<h1>${b("فحص صحة المنصة", "Platform Health Check")}</h1>`}<p>${b("فحوص فعلية على الخادم لقاعدة البيانات والمصادقة والتخزين والبريد والواجهات، مع أرقام تشغيلية وقياسات من متصفحك. ما لم يُفحص يظهر «غير معروف» ولا يُعدّ سليمًا.", "Real server-side probes of the database, auth, storage, email and APIs, plus operational figures and measurements from your browser. Anything not checked shows as “Unknown”, never as healthy.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-gold" data-sy="runall">${H.sic("pulse", 18)} ${b("فحص شامل", "Full check")}</button><button type="button" class="btn btn-line" data-sy="export">${X.ic("download", 18)} ${b("تصدير التقرير", "Export report")}</button></div></header>
      <div id="sy-h-sum"></div><p class="adm-err" id="sy-h-err" role="alert"></p>
      <div class="adm-list"><div class="adm-tabs" role="tablist">${TABS.map(([k, ar, en]) => `<button type="button" role="tab" class="${R.tab === k ? "on" : ""}" aria-selected="${R.tab === k}" data-sytab="${k}">${b(ar, en)}</button>`).join("")}</div><div id="sy-h-tab" class="sy-pad"></div></div>
      <h2 class="dl-h2">${b("أرقام التشغيل", "Operational figures")}</h2><div id="sy-h-stats"></div>`;
  }
  function summary() {
    const o = overall(), busy = R.running.size > 0;
    const card = (cls, icon, big, small) => `<div class="adm-stat sy-${cls}"><span class="si">${icon}</span><div><b>${big}</b><small>${small}</small></div></div>`;
    return `<div class="adm-stats sy-sum">${card(o.st, H.sic("pulse", 18), busy ? `<span class="spin sm"></span>` : badge(o.st), b("الحالة العامة (الأسوأ بين الفحوص)", "Overall (worst of checks)"))}${card("healthy", X.ic("check", 18), N(o.cnt.healthy), b("سليم", "Healthy"))}${card("warning", X.ic("flag", 18), N(o.cnt.warning), b("تحذير", "Warning"))}${card("critical", X.ic("ban", 18), N(o.cnt.critical), b("حرج", "Critical"))}${card("unknown", H.sic("clock", 18), N(o.cnt.unknown), b("غير معروف", "Unknown") + (o.notRun ? " · " + b("لم يُفحص: ", "not run: ") + N(o.notRun) : ""))}</div>
      <p class="sy-muted">${b("آخر فحص", "Last check")}: ${R.lastAt ? esc(H.dt(R.lastAt)) : b("لم يُجرَ فحص بعد في هذه الجلسة", "No check run yet in this session")}</p>`;
  }
  /* عرض تفاصيل فحص كجدول مفتاح/قيمة مقروء */
  const DL = { probe_ms: ["زمن الاستعلام داخل القاعدة", "In-database probe"], db_size_bytes: ["حجم قاعدة البيانات", "Database size"], server_version: ["إصدار PostgreSQL", "PostgreSQL version"], connections: ["الاتصالات المفتوحة", "Open connections"], max_connections: ["الحد الأقصى للاتصالات", "Max connections"], connections_pct: ["نسبة الاتصالات", "Connections used"],
    health_status: ["حالة /auth/v1/health", "/auth/v1/health status"], settings_status: ["حالة /auth/v1/settings", "/auth/v1/settings status"], email_provider_enabled: ["الدخول بالبريد مفعّل", "Email sign-in enabled"], signup_disabled: ["التسجيل العام مغلق", "Public sign-up disabled"], mailer_autoconfirm: ["تأكيد البريد تلقائي (بدون رسالة)", "Email auto-confirm"], phone_autoconfirm: ["تأكيد الهاتف تلقائي", "Phone auto-confirm"], sms_provider: ["مزوّد الرسائل القصيرة", "SMS provider"], external_providers_enabled: ["مزوّدو الدخول الخارجيون", "External providers"], captcha: ["التحقق (CAPTCHA)", "CAPTCHA"], notes: ["ملاحظات", "Notes"],
    list_ms: ["زمن قراءة الحاويات", "Bucket list time"], buckets: ["الحاويات", "Buckets"], lesson_files_exists: ["حاوية lesson-files موجودة", "lesson-files bucket exists"], lesson_files_private: ["حاوية lesson-files خاصة", "lesson-files is private"], upload_ms: ["زمن الرفع", "Upload time"], sign_ms: ["زمن الرابط الموقّع", "Signed URL time"], download_ms: ["زمن التنزيل", "Download time"], roundtrip_ok: ["اختبار رفع/تنزيل/حذف", "Upload/download/delete test"], roundtrip_error: ["خطأ الاختبار", "Test error"], cleanup_ok: ["حذف الملف المؤقت", "Temp file removed"], leftover_object: ["ملف مؤقت متبقٍ", "Leftover object"],
    key_source: ["مصدر مفتاح Brevo", "Brevo key source"], effective_sender: ["عنوان المُرسِل الفعلي", "Effective sender"], sender_source: ["مصدر عنوان المُرسِل", "Sender source"], plan: ["الخطة والرصيد", "Plan & credits"], relay_enabled: ["SMTP relay", "SMTP relay"], sender_registered: ["المُرسِل مسجّل في Brevo", "Sender registered"], sender_active: ["المُرسِل مفعّل", "Sender active"], domains: ["النطاقات", "Domains"], sender_domain: ["نطاق المُرسِل", "Sender domain"], sender_domain_authenticated: ["النطاق موثّق (DKIM)", "Domain authenticated"], send_test: ["رسالة الاختبار", "Test email"],
    rest_status: ["حالة REST API", "REST API status"], rest_ms: ["زمن REST API", "REST API time"], functions_status: ["حالة Edge Functions", "Edge Functions status"], functions_ms: ["زمن Edge Functions", "Edge Functions time"], functions_reachable: ["الدوال متاحة", "Functions reachable"], url: ["الرابط", "URL"], http_status: ["حالة HTTP", "HTTP status"], final_url: ["الرابط النهائي", "Final URL"],
    latencies: ["أزمنة الفحوص", "Check latencies"], max_ms: ["أبطأ فحص", "Slowest check"], avg_ms: ["المتوسط", "Average"], warn_over_ms: ["حد التحذير", "Warning threshold"] };
  const fmtVal = (k, v) => {
    if (v === null || v === undefined || v === "") return `<span class="sy-muted">—</span>`;
    if (typeof v === "boolean") return v ? b("نعم", "Yes") : b("لا", "No");
    if (/_bytes$/.test(k)) return esc(bytes(v));
    if (/(_ms$|^max_ms$|^avg_ms$)/.test(k) && typeof v === "number") return esc(ms(v));
    if (k === "connections_pct") return esc(v + "%");
    if (Array.isArray(v) && v.every((x) => typeof x !== "object")) return v.length ? esc(v.join("، ")) : `<span class="sy-muted">—</span>`;
    if (typeof v === "object") return `<pre class="sy-pre sm">${esc(H.json(v))}</pre>`;
    return `<span dir="auto">${esc(String(v))}</span>`;
  };
  function checkCard(c) {
    const r = R.res[c], busy = R.running.has(c);
    const head = `<header class="sy-ch"><h3>${esc(b(...NAME[c]))}</h3>${busy ? `<span class="sy-st unknown"><span class="spin sm"></span>${b("جارٍ الفحص…", "Checking…")}</span>` : r ? badge(r.status) : `<span class="sy-st unknown"><i></i>${b("لم يُفحص", "Not checked")}</span>`}</header>`;
    if (!r) return `<section class="sy-card">${head}<p class="sy-muted">${b("لا توجد نتيجة بعد. اضغط «إعادة فحص» أو «فحص شامل».", "No result yet. Press “Re-check” or “Full check”.")}</p></section>`;
    const d = r.details || {}, keys = Object.keys(d).filter((k) => !(k === "notes" && Array.isArray(d.notes) && !d.notes.length));
    return `<section class="sy-card">${head}<div class="sy-meta"><span>${b("زمن الاستجابة", "Latency")}: <b dir="ltr">${esc(ms(r.latency_ms))}</b></span><span>${b("وقت الفحص", "Checked at")}: ${esc(H.dt(r.at))}</span></div>
      ${r.error ? `<div class="sy-errbox"><b>${b("الخطأ", "Error")}</b><p dir="auto">${esc(r.error)}</p><p class="sy-muted">${esc(hint(c, r))}</p></div>` : ""}
      ${keys.length ? `<dl class="sy-kv">${keys.map((k) => `<div><dt>${esc(DL[k] ? b(...DL[k]) : k)}</dt><dd>${fmtVal(k, d[k])}</dd></div>`).join("")}</dl>` : ""}</section>`;
  }
  const hint = (c, r) => {
    const e = String(r.error || "").toLowerCase();
    if (/could not run|تعذّر تنفيذ/.test(e)) return b("لم يصل الفحص للخادم أو رفضه؛ تحقق من الاتصال ومن نشر Edge Function «platform-health».", "The check did not reach the server or was rejected; check the connection and that the platform-health function is deployed.");
    if (c === "email" && /api key|401/.test(e)) return b("أضف مفتاح Brevo من صفحة «التكاملات» (المرحلة التالية) أو كسرّ BREVO_API_KEY في Supabase.", "Add the Brevo key from Integrations (next phase) or as the BREVO_API_KEY secret in Supabase.");
    if (c === "storage") return b("راجع حاوية lesson-files في Supabase ← Storage (يجب أن تكون موجودة وخاصة).", "Check the lesson-files bucket in Supabase → Storage (it must exist and be private).");
    if (c === "database") return b("راجع حالة المشروع في لوحة Supabase (قد يكون متوقفًا أو مزدحمًا).", "Check the project status in the Supabase dashboard (it may be paused or overloaded).");
    return b("راجع التفاصيل أعلاه؛ وإن تكرّر أرسل التقرير المُصدَّر للمطوّر.", "See the details above; if it repeats, send the exported report to the developer.");
  };
  function clientCard() {
    const c = R.client;
    if (!c) return `<section class="sy-card"><header class="sy-ch"><h3>${b("قياسات من متصفحك", "Measured in your browser")}</h3><span class="sy-st unknown"><i></i>${b("لم يُقس", "Not measured")}</span></header><button type="button" class="btn btn-line sm" data-sy="client">${b("قياس الآن", "Measure now")}</button></section>`;
    const m = median(c.rtt);
    return `<section class="sy-card"><header class="sy-ch"><h3>${b("قياسات من متصفحك", "Measured in your browser")}</h3>${badge(clientStatus(c))}</header>
      <dl class="sy-kv"><div><dt>${b("زمن رحلة RPC (الوسيط من 3)", "RPC round trip (median of 3)")}</dt><dd>${m == null ? `<span class="adm-err">${esc(c.rttErr || "—")}</span>` : esc(ms(m)) + ` <small class="sy-muted">(${esc(c.rtt.join(" / "))} ms)</small>`}</dd></div>
      <div><dt>${b("أول بايت (TTFB)", "Time to first byte")}</dt><dd>${c.nav ? esc(ms(c.nav.ttfb)) : "—"}</dd></div><div><dt>${b("اكتمال DOM", "DOM ready")}</dt><dd>${c.nav ? esc(ms(c.nav.dom)) : "—"}</dd></div><div><dt>${b("اكتمال تحميل الصفحة", "Page fully loaded")}</dt><dd>${c.nav && c.nav.load > 0 ? esc(ms(c.nav.load)) : "—"}</dd></div>
      <div><dt>${b("ملفات محمّلة", "Resources loaded")}</dt><dd>${c.res ? esc(N(c.res.n) + " · " + N(c.res.kb) + " KB" + (c.res.slow ? " · " + b("بطيئة: ", "slow: ") + N(c.res.slow) : "")) : "—"}</dd></div>
      <div><dt>${b("أخطاء الصفحة منذ التحميل", "Page errors since load")}</dt><dd>${c.errs.available ? esc(N(c.errs.n)) : b("غير متاح", "Unavailable")}${c.errs.last.length ? `<ul class="sy-errs">${c.errs.last.map((e) => `<li><code>${esc(e.k)}</code> <span dir="auto">${esc(e.m)}</span></li>`).join("")}</ul>` : ""}</dd></div></dl>
      <div class="sy-meta"><span>${b("وقت القياس", "Measured at")}: ${esc(H.dt(c.at))}</span><button type="button" class="btn btn-line sm" data-sy="client">${H.sic("refresh", 15)} ${b("إعادة القياس", "Measure again")}</button></div></section>`;
  }
  function integrationsCard() {
    const s = R.stats; if (!s || !Array.isArray(s.integrations)) return "";
    const ist = (x) => (x.last_status && ST[x.last_status] ? x.last_status : "unknown");
    return `<section class="sy-card"><header class="sy-ch"><h3>${b("التكاملات المسجّلة", "Registered integrations")}</h3></header>${s.integrations.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("التكامل", "Integration")}</th><th>${b("مفعّل", "Enabled")}</th><th>${b("آخر حالة", "Last status")}</th><th>${b("آخر فحص", "Last check")}</th></tr></thead><tbody>${s.integrations.map((x) => `<tr><td><code dir="ltr">${esc(x.key)}</code></td><td>${x.enabled ? b("نعم", "Yes") : b("لا", "No")}</td><td>${badge(ist(x))}</td><td>${x.last_check_at ? esc(H.dt(x.last_check_at)) : "—"}</td></tr>`).join("")}</tbody></table></div><p class="hint">${b("«آخر حالة» من آخر فحص سُجّل على الخادم، وليست فحصًا جديدًا.", "“Last status” is from the last recorded server check, not a new check.")}</p>` : `<p class="sy-muted">${b("لا توجد تكاملات مسجّلة.", "No integrations registered.")}</p>`}</section>`;
  }
  function tabBody() {
    const t = TABS.find((x) => x[0] === R.tab), names = t[3], busy = names.some((c) => R.running.has(c));
    const own = R.tab === "performance" ? ["performance"] : R.tab === "api" ? ["api", "site"] : [R.tab];
    const btns = `<div class="adm-hbtns sy-tabbar"><button type="button" class="btn btn-line sm" data-sy="recheck" ${busy ? "disabled" : ""}>${H.sic("refresh", 15)} ${busy ? b("جارٍ الفحص…", "Checking…") : b("إعادة فحص", "Re-check")}</button>${R.tab === "email" ? `<button type="button" class="btn btn-line sm" data-sy="sendtest" ${busy ? "disabled" : ""}>${X.ic("mail", 15)} ${b("إرسال رسالة اختبار", "Send test email")}</button>` : ""}</div>`;
    let extra = "";
    if (R.tab === "api") extra = integrationsCard();
    if (R.tab === "performance") extra = clientCard() + `<p class="hint">${b("إعادة فحص الأداء تشغّل فحوص قاعدة البيانات والمصادقة والواجهات والموقع معًا لقياس أزمنتها.", "Re-checking performance runs the database, auth, API and website checks together to measure their latencies.")}</p>`;
    if (R.tab === "email") extra = emailStats();
    if (R.tab === "database") extra = dbStats();
    return btns + `<div class="sy-grid2">${own.map(checkCard).join("")}${extra}</div>`;
  }
  function emailStats() {
    const s = R.stats && R.stats.email; if (!s) return "";
    return `<section class="sy-card"><header class="sy-ch"><h3>${b("طابور البريد (قاعدة البيانات)", "Email queue (database)")}</h3>${badge(s.failed_24h > 0 || (s.oldest_queued_at && Date.now() - new Date(s.oldest_queued_at) > 36e5) ? "warning" : "healthy")}</header>
      <dl class="sy-kv"><div><dt>${b("في الانتظار", "Queued")}</dt><dd>${N(s.queued)}</dd></div><div><dt>${b("قيد الإرسال", "Sending")}</dt><dd>${N(s.sending)}</dd></div><div><dt>${b("فشل (الكل)", "Failed (all)")}</dt><dd>${N(s.failed)}</dd></div><div><dt>${b("فشل آخر 24 ساعة", "Failed, last 24 h")}</dt><dd>${N(s.failed_24h)}</dd></div><div><dt>${b("أُرسل آخر 24 ساعة", "Sent, last 24 h")}</dt><dd>${N(s.sent_24h)}</dd></div><div><dt>${b("أقدم رسالة في الانتظار", "Oldest queued")}</dt><dd>${s.oldest_queued_at ? esc(H.dt(s.oldest_queued_at)) : "—"}</dd></div></dl></section>`;
  }
  function dbStats() {
    const s = R.stats; if (!s) return "";
    return `<section class="sy-card"><header class="sy-ch"><h3>${b("حجم البيانات", "Data volume")}</h3></header><dl class="sy-kv"><div><dt>${b("حجم قاعدة البيانات", "Database size")}</dt><dd>${esc(bytes(s.db_size_bytes))}</dd></div><div><dt>${b("ملفات دروس يتيمة (بانتظار الحذف)", "Orphan lesson files (pending cleanup)")}</dt><dd>${N(s.lesson_files_orphans || 0)}</dd></div></dl></section>`;
  }
  const RL = { learners: ["المتدربون", "Learners"], admins: ["المديرون", "Admins"], suspended: ["حسابات موقوفة", "Suspended"], courses: ["الدورات (البرامج)", "Programs"], units: ["الوحدات", "Units"], lessons: ["الدروس", "Lessons"], lesson_files: ["ملفات الدروس", "Lesson files"], questions: ["الأسئلة", "Questions"], exams: ["الاختبارات", "Exams"], exam_attempts: ["محاولات الاختبار", "Exam attempts"], certificates_valid: ["شهادات سارية", "Valid certificates"], subscriptions_active: ["اشتراكات فعّالة", "Active subscriptions"], audit_logs: ["أحداث سجل التدقيق", "Audit log events"] };
  function statsHtml() {
    if (R.statsErr && !R.stats) return H.errBox(R.statsErr, "stats");
    if (!R.stats) return H.loading();
    const s = R.stats, k = (n, l) => `<div class="adm-stat"><div><b>${n}</b><small>${l}</small></div></div>`;
    return `<div class="adm-stats">${k(esc(bytes(s.db_size_bytes)), b("حجم قاعدة البيانات", "Database size"))}${k(N(s.audit_24h || 0), b("أحداث التدقيق (24 ساعة)", "Audit events (24 h)"))}${k(N(s.logins_24h || 0), b("تسجيلات دخول مُبلَّغة (24 ساعة)", "Reported logins (24 h)"))}${k(N(s.sessions_live || 0), b("جلسات مفتوحة الآن", "Live sessions"))}${k(N((s.email && s.email.queued) || 0), b("رسائل بريد في الانتظار", "Emails queued"))}${k(N(s.lesson_files_orphans || 0), b("ملفات يتيمة", "Orphan files"))}</div>
      <p class="sy-note sm">${b("محاولات الدخول الفاشلة غير متاحة: Supabase Auth لا يخزّنها في قاعدة البيانات (لوحة Supabase: Logs ← Auth).", "Failed sign-ins are not available: Supabase Auth does not store them in the database (Supabase dashboard: Logs → Auth).")}</p>
      <div class="adm-list"><div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الجدول", "Table")}</th><th>${b("العدد", "Count")}</th></tr></thead><tbody>${Object.keys(s.rows || {}).map((x) => `<tr><td>${esc(RL[x] ? b(...RL[x]) : x)}</td><td>${N(s.rows[x])}</td></tr>`).join("")}</tbody></table></div></div>
      <p class="sy-muted">${b("وقت القراءة", "Read at")}: ${esc(H.dt(s.at))} · <button type="button" class="btn btn-line sm" data-sy="stats" ${R.statsLoading ? "disabled" : ""}>${H.sic("refresh", 15)} ${b("تحديث الأرقام", "Refresh figures")}</button></p>`;
  }
  function paint() {
    if (!root || !root.isConnected) return;
    const s = root.querySelector("#sy-h-sum"), t = root.querySelector("#sy-h-tab"), st = root.querySelector("#sy-h-stats"), er = root.querySelector("#sy-h-err"), all = root.querySelector("[data-sy=runall]");
    if (s) s.innerHTML = summary(); if (t) t.innerHTML = tabBody(); if (st) st.innerHTML = statsHtml(); if (er) er.textContent = R.runErr ? b("تعذّر تنفيذ الفحص: ", "The check could not run: ") + R.runErr : "";
    if (all) { all.disabled = R.running.size > 0; }
  }

  /* ---------- تصدير التقرير ---------- */
  const report = () => ({ generated_at: new Date().toISOString(), site: location.origin, overall: overall().st, last_check_at: R.lastAt, checks: CHECKS.map((c) => R.res[c] || { name: c, status: "unknown", latency_ms: null, details: {}, error: "not run" }), stats: R.stats, client: R.client });
  function exportDlg() {
    const d = X.dialog(`<div class="adm-dlgf"><h3>${b("تصدير تقرير الصحة", "Export health report")}</h3><p>${b("يتضمن نتائج آخر فحص لكل خدمة (ما لم يُفحص يظهر unknown)، وأرقام التشغيل، وقياسات المتصفح. لا يتضمن أي مفاتيح أو أسرار.", "Includes the latest result per service (anything not checked is “unknown”), operational figures and browser measurements. No keys or secrets are included.")}</p>
      <div class="x-expg"><button type="button" class="btn btn-gold" data-f="json">${X.ic("download", 18)} JSON</button><button type="button" class="btn btn-line" data-f="csv">${X.ic("download", 18)} CSV</button><button type="button" class="btn btn-line" data-f="pdf">${X.ic("printer", 18)} ${b("طباعة / PDF", "Print / PDF")}</button></div><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.addEventListener("click", (e) => {
      const t = e.target.closest("[data-f]"); if (!t) return; const f = t.dataset.f, rep = report(), name = "platform-health-" + H.today(); d.close();
      if (f === "json") H.download(name + ".json", H.json(rep));
      else if (f === "csv") X.downloadCsv(name + ".csv", [["check", "check_label", "status", "status_label", "latency_ms", "checked_at", "error", "details"], ...rep.checks.map((r) => [r.name, b(...NAME[r.name]), r.status, stL(r.status), r.latency_ms == null ? "" : r.latency_ms, r.at || "", r.error || "", JSON.stringify(r.details || {})])]);
      else H.print(name, `<h1>${b("تقرير صحة المنصة", "Platform health report")}</h1><p>${esc(H.dt(rep.generated_at))} · ${esc(location.host)} · ${b("الحالة العامة", "Overall")}: ${esc(stL(rep.overall))}</p>
        <table><thead><tr><th>${b("الخدمة", "Service")}</th><th>${b("الحالة", "Status")}</th><th>${b("زمن الاستجابة", "Latency")}</th><th>${b("وقت الفحص", "Checked at")}</th><th>${b("الخطأ", "Error")}</th></tr></thead><tbody>${rep.checks.map((r) => `<tr><td>${esc(b(...NAME[r.name]))}</td><td>${esc(stL(r.status))}</td><td>${esc(ms(r.latency_ms))}</td><td>${r.at ? esc(H.dt(r.at)) : "—"}</td><td>${esc(r.error || "")}</td></tr>`).join("")}</tbody></table>
        ${rep.stats ? `<h2>${b("أرقام التشغيل", "Operational figures")}</h2><table><tbody><tr><td>${b("حجم قاعدة البيانات", "Database size")}</td><td>${esc(bytes(rep.stats.db_size_bytes))}</td></tr><tr><td>${b("أحداث التدقيق (24 ساعة)", "Audit events (24 h)")}</td><td>${N(rep.stats.audit_24h || 0)}</td></tr><tr><td>${b("رسائل بريد في الانتظار", "Emails queued")}</td><td>${N((rep.stats.email && rep.stats.email.queued) || 0)}</td></tr>${Object.keys(rep.stats.rows || {}).map((x) => `<tr><td>${esc(RL[x] ? b(...RL[x]) : x)}</td><td>${N(rep.stats.rows[x])}</td></tr>`).join("")}</tbody></table>` : ""}
        ${rep.client ? `<h2>${b("قياسات المتصفح", "Browser measurements")}</h2><p>${b("زمن رحلة RPC", "RPC round trip")}: ${esc(ms(median(rep.client.rtt)))} · ${b("أخطاء الصفحة", "Page errors")}: ${N(rep.client.errs.n)}</p>` : ""}`);
    });
  }

  /* ---------- الأحداث ---------- */
  function wire(box) {
    root = box; paint();
    if (!R.stats && !R.statsLoading) loadStats();
    if (!R.client) runClient();
    box.addEventListener("click", async (e) => {
      const tb = e.target.closest("[data-sytab]");
      if (tb) { R.tab = tb.dataset.sytab; box.querySelectorAll("[data-sytab]").forEach((x) => { x.classList.toggle("on", x === tb); x.setAttribute("aria-selected", String(x === tb)); }); paint(); return; }
      const t = e.target.closest("[data-sy]"); if (!t) return; const a = t.dataset.sy;
      if (a === "runall") { runChecks(CHECKS); runClient(); loadStats(); }
      else if (a === "recheck") { const tab = TABS.find((x) => x[0] === R.tab); runChecks(tab[3]); if (R.tab === "performance") runClient(); if (R.tab === "email" || R.tab === "api" || R.tab === "database") loadStats(); }
      else if (a === "sendtest") {
        const snd = R.res.email && R.res.email.details && R.res.email.details.effective_sender;
        if (!(await X.confirmDlg(b("إرسال رسالة اختبار؟", "Send a test email?"), b("ستُرسَل رسالة اختبار واحدة عبر Brevo إلى عنوان المُرسِل نفسه", "One test email will be sent through Brevo to the sender address itself") + (snd ? ` (<span dir="ltr">${esc(snd)}</span>)` : "") + b("، ولن تُرسل لأي شخص آخر. تستهلك رصيد رسالة واحدة.", ", never to anyone else. It uses one email credit."), b("إرسال", "Send")))) return;
        runChecks(["email"], true);
      }
      else if (a === "client") runClient();
      else if (a === "stats") loadStats();
      else if (a === "export") exportDlg();
    });
  }
  window.AHEALTH = { init(ctx, h) { X = ctx; H = h; }, view, wire, _test: { R, overall, clientStatus, report, paint } };
})();
