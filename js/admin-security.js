/* إدارة النظام ← الحماية والمراقبة الأمنية: تقرير أحداث الحماية (قراءة فقط) وإعدادات الحماية.
   المصدر: admin_security_summary / admin_security_events / content_protection_config / admin_content_protection_save (كلها تتحقق من is_admin()).
   لا تُعرض نصوص منسوخة (لا تُسجَّل أصلًا) ولا بيانات حساسة؛ التصدير CSV من نفس الدالة. */
(function () {
  "use strict";
  let X = null, H = null;
  const S = { tab: "report", range: "30d", from: "", to: "", q: "", type: "", course: "", sum: null, rows: [], next: null, total: 0, loading: false, more: false, err: "", cfg: null, cfgErr: "", saving: false, seq: 0, root: null };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => Number(n || 0).toLocaleString("en-US");
  const TYPES = { copy_attempt: ["محاولة نسخ", "Copy attempt"], select_attempt: ["محاولة تحديد نص", "Text selection attempt"], contextmenu_attempt: ["نقر يمين", "Right-click attempt"], screen_capture: ["رصد التقاط شاشة", "Screen capture detected"], print_attempt: ["محاولة طباعة", "Print attempt"], repeated_violation: ["مخالفات متكررة", "Repeated violations"] };
  const tl = (t) => (TYPES[t] ? b(TYPES[t][0], TYPES[t][1]) : esc(t));
  const RANGES = [["today", "اليوم", "Today"], ["7d", "7 أيام", "7 days"], ["30d", "30 يومًا", "30 days"], ["3m", "3 أشهر", "3 months"], ["year", "هذه السنة", "This year"], ["custom", "نطاق مخصص", "Custom"]];
  const tzn = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; } };
  function args() {
    const t = new Date(), d0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()), end = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1); let from = d0, to = end;
    if (S.range === "7d") from = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - 6);
    else if (S.range === "30d") from = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - 29);
    else if (S.range === "3m") from = new Date(d0.getFullYear(), d0.getMonth() - 3, d0.getDate() + 1);
    else if (S.range === "year") from = new Date(d0.getFullYear(), 0, 1);
    else if (S.range === "custom") {
      if (!S.from || !S.to) return null; const f = S.from.split("-").map(Number), z = S.to.split("-").map(Number);
      from = new Date(f[0], f[1] - 1, f[2]); to = new Date(z[0], z[1] - 1, z[2] + 1); if (!(from < to)) return null;
    }
    const a = { from: from.toISOString(), to: to.toISOString(), tz: tzn() };
    if (S.type) a.type = S.type; if (S.course) a.course = S.course; return a;
  }
  const filtArgs = () => { const a = args(); if (a && S.q.trim()) a.q = S.q.trim(); return a; };

  /* ---------- التحميل ---------- */
  async function loadReport(more) {
    const a = filtArgs(); if (!a) { S.err = b("اختر تاريخي البداية والنهاية (البداية قبل النهاية).", "Pick a start and end date (start before end)."); paint(); return; }
    const my = ++S.seq; S.loading = !more; S.more = !!more; S.err = ""; paintBusy();
    try {
      if (!more) {
        const sa = args(); const [sum, ev] = await Promise.all([H.rpcv("admin_security_summary", { p: sa }), H.rpcv("admin_security_events", { p: Object.assign({ limit: 50 }, a) })]);
        if (my !== S.seq) return; S.sum = sum; S.rows = ev.rows || []; S.next = ev.next; S.total = ev.total || 0;
      } else {
        const ev = await H.rpcv("admin_security_events", { p: Object.assign({ limit: 50, before_id: S.next }, a) });
        if (my !== S.seq) return; S.rows = S.rows.concat(ev.rows || []); S.next = ev.next; S.total = ev.total || S.total;
      }
    } catch (e) { if (my !== S.seq) return; S.err = H.err(e); }
    S.loading = false; S.more = false; paint();
  }
  async function loadCfg() { try { S.cfg = await H.rpcv("content_protection_config"); S.cfgErr = ""; } catch (e) { S.cfgErr = H.err(e); } paint(); }

  /* ---------- الرسم ---------- */
  const card = (l, v, sub) => `<div class="adm-stat"><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  function bars(rows, key, lblFn, valKey) {
    const max = Math.max(1, ...rows.map((r) => r[valKey || "n"]));
    return `<ul class="sc-bars">${rows.map((r) => `<li><span class="sc-l">${lblFn(r)}</span><span class="sc-b"><i style="width:${Math.max(3, r[valKey || "n"] / max * 100).toFixed(1)}%"></i></span><b>${N(r[valKey || "n"])}</b></li>`).join("")}</ul>`;
  }
  function byDay(rows) {
    if (!rows.length) return "";
    const max = Math.max(1, ...rows.map((r) => r.n)), w = 100 / rows.length;
    return `<div class="sc-days" dir="ltr" role="img" aria-label="${b("الأحداث حسب اليوم", "Events by day")}">${rows.map((r) => `<span class="sc-d" title="${esc(r.day + ": " + r.n)}" style="height:${Math.max(4, r.n / max * 100)}%;width:${Math.min(w, 8)}%"></span>`).join("")}</div>`;
  }
  const metaTxt = (m) => (m && typeof m === "object" ? Object.keys(m).map((k) => k + "=" + m[k]).join(" · ") : "");
  function reportHtml() {
    const chips = RANGES.map((r) => `<button type="button" class="aim-chip ${S.range === r[0] ? "on" : ""}" aria-pressed="${S.range === r[0]}" data-sc="range" data-r="${r[0]}">${b(r[1], r[2])}</button>`).join("") +
      `<span class="aim-custom" ${S.range === "custom" ? "" : "hidden"}><label>${b("من", "From")} <input type="date" id="sc-from" value="${esc(S.from)}"></label><label>${b("إلى", "To")} <input type="date" id="sc-to" value="${esc(S.to)}"></label><button type="button" class="btn btn-line sm" data-sc="apply">${b("تطبيق", "Apply")}</button></span>`;
    const opts = Object.keys(TYPES).map((k) => `<option value="${k}" ${S.type === k ? "selected" : ""}>${tl(k).replace(/<[^>]*>/g, "")}</option>`).join("");
    const f = `<div class="sc-filters"><input type="search" id="sc-q" value="${esc(S.q)}" placeholder="${b("بحث بالاسم أو البريد…", "Search name or email…")}" aria-label="${b("بحث", "Search")}"><select id="sc-type" aria-label="${b("نوع الحدث", "Event type")}"><option value="">${b("كل الأنواع", "All types")}</option>${opts}</select>
      <input type="text" id="sc-course" value="${esc(S.course)}" placeholder="${b("رمز الوحدة (مثل capm-pm101)", "Unit ID (e.g. capm-pm101)")}" aria-label="${b("الوحدة", "Unit")}" dir="ltr"><button type="button" class="btn btn-line sm" data-sc="filter">${b("تصفية", "Filter")}</button><button type="button" class="btn btn-line sm" data-sc="export" ${S.total ? "" : "disabled"}>${b("تصدير CSV", "Export CSV")}</button></div>`;
    let body = "";
    if (S.err) body = `<div class="adm-empty sm" role="alert"><p>${esc(S.err)}</p><button type="button" class="btn btn-line sm" data-sc="reload">${b("إعادة المحاولة", "Retry")}</button></div>`;
    else if (S.loading && !S.sum) body = `<p class="sy-muted" aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p>`;
    else if (S.sum) {
      const m = S.sum, top = (m.by_type || [])[0];
      body = `<div class="adm-stats">${card(b("إجمالي الأحداث", "Total events"), N(m.total))}${card(b("متدربون مرصودون", "Trainees involved"), N(m.trainees))}${card(b("مخالفات متكررة", "Repeated violations"), N(m.repeated))}${card(b("الأكثر تكرارًا", "Most frequent"), top ? tl(top.type) : "—", top ? N(top.n) : "")}</div>
      ${m.total ? `<div class="sy-grid2"><section class="sy-card"><div class="sy-ch"><h3>${b("حسب النوع", "By type")}</h3></div>${bars(m.by_type || [], "type", (r) => tl(r.type))}</section>
      <section class="sy-card"><div class="sy-ch"><h3>${b("حسب اليوم", "By day")}</h3></div>${byDay(m.by_day || [])}</section>
      <section class="sy-card"><div class="sy-ch"><h3>${b("أكثر المتدربين مخالفة", "Top trainees")}</h3></div>${(m.top_users || []).length ? `<ul class="sc-bars">${m.top_users.map((u) => `<li><span class="sc-l"><a href="#" data-sc="user" data-q="${esc(u.email || u.name || "")}">${esc(u.name || u.email || "—")}</a></span><span class="sc-b"><i style="width:${Math.max(3, u.n / m.top_users[0].n * 100).toFixed(1)}%"></i></span><b>${N(u.n)}</b></li>`).join("")}</ul>` : ""}</section>
      <section class="sy-card"><div class="sy-ch"><h3>${b("أكثر الوحدات", "Top units")}</h3></div>${(m.top_courses || []).length ? bars(m.top_courses, "course_id", (r) => `<a href="#" data-sc="course" data-c="${esc(r.course_id)}">${esc(r.title || r.course_id)}</a>`) : `<p class="sy-muted">${b("لا بيانات.", "No data.")}</p>`}</section></div>` : `<div class="adm-empty sm"><p>${b("لا توجد أحداث أمنية في هذه الفترة. هذا ما نريده.", "No security events in this period.")}</p></div>`}
      <section class="sy-card"><div class="sy-ch"><h3>${b("سجل الأحداث", "Event log")} <small>(${N(S.total)})</small></h3></div>${S.rows.length ? `<div class="ov-tw"><table class="ov-tbl sc-tbl"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("المتدرب", "Trainee")}</th><th>${b("الحدث", "Event")}</th><th>${b("الوحدة / الدرس", "Unit / lesson")}</th><th>${b("تفاصيل", "Details")}</th></tr></thead><tbody>${S.rows.map((r) => `<tr><td dir="ltr">${esc(H.dt(r.created_at))}</td><td><b>${esc(r.name || "—")}</b><small dir="ltr">${esc(r.email || "")}</small></td><td>${tl(r.event_type)}</td><td>${r.course_id ? esc(r.course_title || r.course_id) + (r.lesson_idx != null ? `<small>${esc(r.lesson_title || b("درس ", "Lesson ") + r.lesson_idx)}</small>` : "") : "—"}</td><td dir="ltr"><small>${esc(metaTxt(r.meta))}</small></td></tr>`).join("")}</tbody></table></div>
        ${S.next ? `<p style="text-align:center;margin:12px 0 0"><button type="button" class="btn btn-line sm" data-sc="more" ${S.more ? "disabled" : ""}>${b("تحميل المزيد", "Load more")}</button></p>` : ""}` : `<p class="sy-muted">${b("لا نتائج مطابقة.", "No matching events.")}</p>`}</section>`;
    }
    return `<div class="ov-filter" role="group">${chips}</div>${f}<div id="sc-body">${body}</div>`;
  }
  const tg = (id, label, on, hint) => `<label class="sc-tg"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span></label>`;
  function settingsHtml() {
    if (S.cfgErr) return `<div class="adm-empty sm" role="alert"><p>${esc(S.cfgErr)}</p><button type="button" class="btn btn-line sm" data-sc="cfgreload">${b("إعادة المحاولة", "Retry")}</button></div>`;
    const c = S.cfg; if (!c) return `<p class="sy-muted" aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p>`;
    const ev = c.log_events || {};
    return `<form id="sc-form" class="sy-card sc-form" autocomplete="off"><div class="sy-ch"><h3>${b("إعدادات حماية المحتوى", "Content protection settings")}</h3></div>
      <p class="sy-muted">${b("تُطبَّق على دروس المتدربين فقط (لا تشمل المديرين ولا الاختبارات). التغيير يسري خلال دقائق على الأجهزة المفتوحة.", "Applies to trainee lessons only (not admins or exams). Changes reach open devices within minutes.")}</p>
      ${tg("sc-enabled", b("تفعيل حماية المحتوى (مفتاح عام)", "Enable content protection (master switch)"), c.enabled)}
      ${tg("sc-copy", b("حماية النسخ والتحديد والقائمة السياقية والطباعة", "Copy, selection, context-menu and print protection"), c.copy_protection)}
      ${tg("sc-wm", b("العلامة المائية الديناميكية", "Dynamic watermark"), c.watermark, b("الاسم + معرّف الحساب المختصر + اسم المنصة + التاريخ والوقت.", "Name + short account ID + platform name + date/time."))}
      ${tg("sc-cap", b("رصد التقاط الشاشة المدعوم", "Supported screen-capture detection"), c.capture_detection, b("مفتاح PrintScreen واختصارات ماك فقط؛ لا يمكن رصد كل اللقطات.", "PrintScreen key and Mac shortcuts only; not all captures can be detected."))}
      ${tg("sc-blur", b("تعتيم المحتوى عند مغادرة النافذة", "Blur content when the window loses focus"), c.blur_on_leave, b("قد يزعج التنقل بين النوافذ؛ معطّل افتراضيًا.", "May annoy window switching; off by default."))}
      ${tg("sc-log", b("تسجيل الأحداث الأمنية", "Security event logging"), c.logging)}
      ${tg("sc-adm", b("تطبيق الحماية على حسابات المديرين (للاختبار)", "Apply protection to admin accounts (for testing)"), c.apply_to_admins, b("افتراضيًا المديرون مستثنون من الحماية والتسجيل. فعّله لتجرّب التحذير وتراه في التقرير، ثم أطفئه.", "By default admins are exempt from protection and logging. Turn it on to try the warning and see it in the report, then turn it off."))}
      <fieldset class="sc-ev"><legend>${b("الأحداث المراقبة", "Monitored events")}</legend>${[["copy", "محاولات النسخ", "Copy attempts"], ["select", "تحديد النص", "Text selection"], ["contextmenu", "النقر يمين", "Right-click"], ["capture", "التقاط الشاشة", "Screen capture"], ["print", "الطباعة", "Print"]].map((e) => tg("sc-ev-" + e[0], b(e[1], e[2]), ev[e[0]] !== false)).join("")}</fieldset>
      <div class="sc-row"><label for="sc-secs">${b("مدة ظهور التنبيه (ثوانٍ، 2–60)", "Warning duration (seconds, 2–60)")}</label><input type="number" id="sc-secs" min="2" max="60" step="1" value="${esc(c.warn_seconds)}"></div>
      <div class="sc-row"><label for="sc-tar">${b("عنوان التنبيه (عربي)", "Warning title (Arabic)")}</label><input type="text" id="sc-tar" maxlength="120" value="${esc(c.title_ar)}"></div>
      <div class="sc-row"><label for="sc-ten">${b("عنوان التنبيه (إنجليزي)", "Warning title (English)")}</label><input type="text" id="sc-ten" maxlength="120" value="${esc(c.title_en)}" dir="ltr"></div>
      <div class="sc-row"><label for="sc-mar">${b("نص التنبيه (عربي)", "Warning message (Arabic)")}</label><textarea id="sc-mar" rows="3" maxlength="500">${esc(c.message_ar)}</textarea></div>
      <div class="sc-row"><label for="sc-men">${b("نص التنبيه (إنجليزي)", "Warning message (English)")}</label><textarea id="sc-men" rows="3" maxlength="500" dir="ltr">${esc(c.message_en)}</textarea></div>
      <p id="sc-msg" class="sy-muted" role="status"></p><div class="sc-actions"><button type="submit" class="btn" ${S.saving ? "disabled" : ""}>${b("حفظ الإعدادات", "Save settings")}</button></div></form>`;
  }
  function view() {
    const tabs = [["report", "تقرير الأحداث", "Events report"], ["settings", "الإعدادات", "Settings"], ["delivery", "تسليم الملفات", "File delivery"]].map((t) => `<button type="button" role="tab" class="${S.tab === t[0] ? "on" : ""}" aria-selected="${S.tab === t[0]}" data-sc="tab" data-t="${t[0]}">${b(t[1], t[2])}</button>`).join("");
    return `<div class="sc" id="sc-root"><header class="adm-head"><div><h1>${b("الحماية والمراقبة الأمنية", "Content protection & security monitoring")}</h1><p>${b("تقرير محاولات النسخ والتقاط المحتوى وإعدادات الحماية. الحماية رادعة وتوثّق المحاولات ولا تمنع كل أشكال التصوير.", "Report of copy and capture attempts and the protection settings. Protection deters and documents attempts; it cannot stop every form of capture.")}</p></div></header>
      <div class="adm-tabs" role="tablist">${tabs}</div><div id="sc-pane">${S.tab === "report" ? reportHtml() : S.tab === "settings" ? settingsHtml() : '<div id="pw-host"></div>'}</div></div>`;
  }
  function paint() { const p = S.root && S.root.isConnected ? S.root.querySelector("#sc-pane") : null; if (!p) return; if (S.tab === "delivery") { p.innerHTML = '<div id="pw-host"></div>'; if (window.APDFWM) window.APDFWM.mountDelivery(p.querySelector("#pw-host")); return; } const fq = document.activeElement && document.activeElement.id; p.innerHTML = S.tab === "report" ? reportHtml() : settingsHtml(); if (fq && p.querySelector("#" + fq)) { const el = p.querySelector("#" + fq); if (el && el.tagName === "INPUT" && el.type === "search") { el.focus(); const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) { /* ignore */ } } } }
  function paintBusy() { const bd = S.root && S.root.querySelector("#sc-body"); if (bd && !S.more) bd.setAttribute("aria-busy", "true"); }

  /* ---------- الحفظ والتصدير ---------- */
  async function save(root) {
    const g = (id) => root.querySelector("#" + id), msg = g("sc-msg"); if (!g("sc-form") || S.saving) return;
    const p = { enabled: g("sc-enabled").checked, copy_protection: g("sc-copy").checked, watermark: g("sc-wm").checked, capture_detection: g("sc-cap").checked, blur_on_leave: g("sc-blur").checked, logging: g("sc-log").checked, apply_to_admins: g("sc-adm").checked,
      log_events: { copy: g("sc-ev-copy").checked, select: g("sc-ev-select").checked, contextmenu: g("sc-ev-contextmenu").checked, capture: g("sc-ev-capture").checked, print: g("sc-ev-print").checked },
      warn_seconds: parseInt(g("sc-secs").value, 10), title_ar: g("sc-tar").value.trim(), title_en: g("sc-ten").value.trim(), message_ar: g("sc-mar").value.trim(), message_en: g("sc-men").value.trim() };
    if (!(p.warn_seconds >= 2 && p.warn_seconds <= 60)) { msg.textContent = b("مدة التنبيه بين 2 و60 ثانية.", "Warning duration must be 2–60 seconds."); return; }
    if (!p.title_ar || !p.title_en || !p.message_ar || !p.message_en) { msg.textContent = b("العناوين والنصوص مطلوبة بالعربية والإنجليزية.", "Titles and messages are required in both languages."); return; }
    S.saving = true; msg.textContent = b("جارٍ الحفظ…", "Saving…");
    try { S.cfg = await H.rpcv("admin_content_protection_save", { p }); S.saving = false; paint(); const m2 = S.root.querySelector("#sc-msg"); if (m2) m2.textContent = b("تم الحفظ.", "Saved."); if (X.toast) X.toast(b("تم حفظ إعدادات الحماية.", "Protection settings saved.")); }
    catch (e) { S.saving = false; paint(); const m2 = S.root.querySelector("#sc-msg"); if (m2) m2.textContent = H.err(e); }
  }
  async function exportCsv() {
    const a = filtArgs(); if (!a) return;
    try {
      const d = await H.rpcv("admin_security_events", { p: Object.assign({ limit: 5000, export: true }, a) });
      const rows = [[b("الوقت", "Time"), b("المتدرب", "Trainee"), b("البريد", "Email"), b("الحدث", "Event"), b("الوحدة", "Unit"), b("الدرس", "Lesson"), b("تفاصيل", "Details")]]
        .concat((d.rows || []).map((r) => [r.created_at, r.name || "", r.email || "", (TYPES[r.event_type] ? TYPES[r.event_type][X.isAr() ? 0 : 1] : r.event_type), r.course_title || r.course_id || "", r.lesson_title || (r.lesson_idx == null ? "" : r.lesson_idx), metaTxt(r.meta)]));
      X.downloadCsv("security-events-" + new Date().toISOString().slice(0, 10) + ".csv", rows);
      if (X.toast) X.toast(b("تم تصدير " + N((d.rows || []).length) + " حدثًا.", "Exported " + N((d.rows || []).length) + " events."));
    } catch (e) { if (X.toast) X.toast(H.err(e)); }
  }

  function wire(box) {
    S.root = box.querySelector("#sc-root"); if (!S.root) return;
    S.root.addEventListener("click", (e) => {
      const t = e.target.closest("[data-sc]"); if (!t || !S.root.contains(t)) return; const a = t.dataset.sc; if (t.tagName === "A") e.preventDefault();
      if (a === "tab") { S.tab = t.dataset.t; S.root.querySelectorAll("[role=tab]").forEach((x) => { const on = x.dataset.t === S.tab; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); }); paint(); if (S.tab === "settings" && !S.cfg) loadCfg(); else if (S.tab === "report" && !S.sum && !S.loading) loadReport(false); }
      else if (a === "range") { S.range = t.dataset.r; paint(); if (S.range !== "custom") loadReport(false); }
      else if (a === "apply") { S.from = (S.root.querySelector("#sc-from") || {}).value || ""; S.to = (S.root.querySelector("#sc-to") || {}).value || ""; loadReport(false); }
      else if (a === "filter") { S.q = S.root.querySelector("#sc-q").value; S.type = S.root.querySelector("#sc-type").value; S.course = S.root.querySelector("#sc-course").value.trim(); loadReport(false); }
      else if (a === "more") loadReport(true); else if (a === "reload") loadReport(false); else if (a === "cfgreload") loadCfg(); else if (a === "export") exportCsv();
      else if (a === "user") { S.q = t.dataset.q; loadReport(false); } else if (a === "course") { S.course = t.dataset.c; loadReport(false); }
    });
    S.root.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest(".sc-filters") && e.target.tagName === "INPUT") { e.preventDefault(); const f = S.root.querySelector('[data-sc="filter"]'); if (f) f.click(); } });
    S.root.addEventListener("submit", (e) => { e.preventDefault(); save(S.root); });
    if (S.tab === "delivery") { if (window.APDFWM) window.APDFWM.mountDelivery(S.root.querySelector("#pw-host")); } else if (S.tab === "settings") { if (!S.cfg) loadCfg(); } else if (!S.sum) loadReport(false);
  }
  window.ASECMON = { init(ctx, h) { X = ctx; H = h; }, view, wire, _test: { args, TYPES } };
})();
