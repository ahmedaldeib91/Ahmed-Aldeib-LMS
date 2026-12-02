/* سجل التدقيق (إدارة النظام): قراءة فقط. السجل غير قابل للتعديل أو الحذف (الخادم يرفض أي تعديل)،
   لذلك لا توجد هنا أي أزرار تعديل أو حذف. المصدر: admin_audit_list / admin_audit_export / admin_auth_events. */
(function () {
  "use strict";
  let X = null, H = null;
  const A = { tab: "log", f: { q: "", action: "", section: "", actor: "", from: "", to: "" }, rows: [], next: null, total: 0, capped: false, loading: false, err: "", loaded: false, seq: 0,
    au: { ev: [], sources: null, notes: [], loading: false, err: "", loaded: false, more: true } };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);

  /* ---------- أسماء مترجمة للرموز (وإلا يُعرض الرمز كما هو) ---------- */
  const ACT = {
    create: ["إنشاء", "Create"], update: ["تعديل", "Update"], delete: ["حذف", "Delete"],
    role_change: ["تغيير الدور", "Role change"], status_change: ["تغيير حالة الحساب", "Account status change"],
    cert_issue: ["إصدار شهادة", "Certificate issued"], cert_delete: ["حذف شهادة", "Certificate deleted"], cert_revoke: ["إلغاء شهادة", "Certificate revoked"], cert_restore: ["استعادة شهادة", "Certificate restored"],
    sub_cancel: ["إلغاء اشتراك", "Subscription cancelled"], sub_activate: ["تفعيل اشتراك", "Subscription activated"], sub_status: ["تغيير حالة اشتراك", "Subscription status change"],
    login: ["تسجيل دخول", "Login"], logout: ["تسجيل خروج", "Logout"], password_change: ["تغيير كلمة المرور", "Password change"],
    password_reset_request: ["طلب استعادة كلمة المرور", "Password reset request"], password_reset: ["تعيين كلمة مرور بواسطة المدير", "Password set by admin"],
    export: ["تصدير", "Export"], settings_change: ["تغيير الإعدادات", "Settings change"], settings_reset: ["إعادة الإعدادات للافتراضي", "Settings reset"],
    integration_enable: ["تفعيل تكامل", "Integration enabled"], integration_disable: ["إيقاف تكامل", "Integration disabled"], integration_config: ["تعديل إعداد تكامل", "Integration configured"],
    integration_secret_set: ["حفظ مفتاح تكامل", "Integration secret set"], integration_secret_clear: ["حذف مفتاح تكامل", "Integration secret cleared"]
  };
  const SEC = { users: ["المستخدمون", "Users"], courses: ["الدورات", "Courses"], exams: ["الاختبارات", "Exams"], questions: ["بنك الأسئلة", "Questions"], certificates: ["الشهادات", "Certificates"], subscriptions: ["الاشتراكات", "Subscriptions"], settings: ["الإعدادات", "Settings"], integrations: ["التكاملات", "Integrations"], lessons: ["الدروس", "Lessons"], files: ["الملفات", "Files"], system: ["النظام", "System"], auth: ["الدخول والحساب", "Authentication"], groups: ["المجموعات", "Groups"] };
  const ENT = { user: ["مستخدم", "User"], course: ["دورة", "Course"], program_access: ["صلاحية برنامج", "Program access"], unit: ["وحدة", "Unit"], program_course: ["ربط برنامج بوحدة", "Program unit link"], lesson_outline: ["مخطط درس", "Lesson outline"], lesson: ["درس", "Lesson"], lesson_file: ["ملف درس", "Lesson file"], exam: ["اختبار", "Exam"], exam_question: ["سؤال في اختبار", "Exam question"], seb_settings: ["إعدادات SEB", "SEB settings"], question: ["سؤال", "Question"], scenario: ["سيناريو", "Scenario"], certificate: ["شهادة", "Certificate"], certificate_settings: ["إعدادات الشهادة", "Certificate settings"], subscription: ["اشتراك", "Subscription"], group: ["مجموعة", "Group"], group_member: ["عضو مجموعة", "Group member"], audit_logs: ["سجل التدقيق", "Audit log"], settings: ["إعدادات", "Settings"], integration: ["تكامل", "Integration"], dev_version: ["إصدار", "Version"], dev_report: ["تقرير تطوير", "Dev report"] };
  const ROLE = { admin: ["مدير", "Admin"], learner: ["متدرب", "Learner"], system: ["النظام", "System"], service_role: ["خدمة الخادم", "Server service"], authenticated: ["مستخدم", "User"], anon: ["زائر", "Visitor"] };
  const AUK = { login: ["تسجيل دخول", "Login"], logout: ["تسجيل خروج", "Logout"], password_change: ["تغيير كلمة المرور", "Password change"], password_reset_request: ["طلب استعادة كلمة المرور", "Password reset request"], password_recovery_requested: ["طلب استعادة كلمة المرور", "Password recovery requested"], user_signedup: ["إنشاء حساب", "Sign-up"], token_refreshed: ["تجديد الجلسة", "Session refreshed"], user_recovery_requested: ["طلب استعادة", "Recovery requested"] };
  const SRC = { "auth.sessions": ["جلسة قائمة حاليًا", "Live session"], "auth.audit_log_entries": ["سجل Supabase Auth", "Supabase Auth log"], audit_logs: ["حدث مُبلَّغ من الموقع", "Reported by the site"] };
  const L = (m, k) => (m[k] ? b(m[k][0], m[k][1]) : k || "—");
  const actL = (k) => L(ACT, k), secL = (k) => L(SEC, k), entL = (k) => L(ENT, k);

  /* ---------- التحميل (ترقيم بمفتاح id: «تحميل المزيد») ---------- */
  const dayISO = (v, plus) => { if (!v) return null; const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d + (plus ? 1 : 0)).toISOString(); };
  const args = () => ({ p_q: A.f.q.trim() || null, p_action: A.f.action || null, p_section: A.f.section || null, p_actor: A.f.actor || null, p_from: dayISO(A.f.from), p_to: dayISO(A.f.to, true) });
  async function load(more) {
    const my = ++A.seq; A.loading = true; A.err = ""; if (!more) { A.rows = []; A.next = null; } paint();
    try {
      const d = await H.rpcv("admin_audit_list", Object.assign(args(), { p_limit: 50, p_before: more ? A.next : null }));
      if (my !== A.seq) return;
      A.rows = more ? A.rows.concat(d.rows || []) : d.rows || []; A.next = d.next_before || null; A.total = d.total || 0; A.capped = !!d.total_capped; A.loaded = true;
    } catch (e) { if (my !== A.seq) return; A.err = H.err(e); }
    A.loading = false; paint();
  }
  async function loadAuth(more) {
    A.au.loading = true; A.au.err = ""; paintAuth();
    try {
      const last = more && A.au.ev.length ? A.au.ev[A.au.ev.length - 1].at : null;
      const d = await H.rpcv("admin_auth_events", { p_limit: 100, p_before: last });
      const ev = d.events || []; A.au.ev = more ? A.au.ev.concat(ev) : ev; A.au.more = ev.length === 100; A.au.sources = d.sources || null; A.au.notes = d.notes || []; A.au.loaded = true;
    } catch (e) { A.au.err = H.err(e); }
    A.au.loading = false; paintAuth();
  }

  /* ---------- العرض ---------- */
  let root = null;
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
  function view() {
    const tabs = [["log", b("سجل العمليات", "Activity log")], ["auth", b("أحداث الدخول", "Authentication events")]];
    return `<header class="adm-head"><div><h1>${b("سجل التدقيق", "Audit Logs")}</h1><p>${b("سجل دائم لكل ما يُغيَّر في المنصة: من فعل ماذا ومتى ومن أين. لا يمكن تعديل السجل أو حذفه.", "A permanent record of every change: who did what, when and from where. The log cannot be edited or deleted.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-line" data-sy="export">${X.ic("download", 18)} ${b("تصدير", "Export")}</button><button type="button" class="btn btn-line" data-sy="reload">${H.sic("refresh", 18)} ${b("تحديث", "Refresh")}</button></div></header>
      <div class="adm-list"><div class="adm-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="${A.tab === k ? "on" : ""}" aria-selected="${A.tab === k}" data-sytab="${k}">${l}</button>`).join("")}</div>
      <div id="sy-au-log" ${A.tab === "log" ? "" : "hidden"}>${filters()}<div id="sy-au-body"></div></div><div id="sy-au-auth" ${A.tab === "auth" ? "" : "hidden"}></div></div>`;
  }
  function filters() {
    const users = (X.S.users || []).slice().sort((p, q) => String(p.full_name || p.email || "").localeCompare(String(q.full_name || q.email || "")));
    return `<div class="adm-tools sy-tools"><label class="adm-search">${X.ic("search", 18)}<input id="sy-aq" type="search" autocomplete="off" value="${esc(A.f.q)}" placeholder="${b("بحث: بريد، اسم، عنصر، IP…", "Search: email, name, item, IP…")}" aria-label="${b("بحث في السجل", "Search the log")}"></label>
      <select id="sy-aact" aria-label="${b("الإجراء", "Action")}">${opt("", b("كل الإجراءات", "All actions"), A.f.action)}${Object.keys(ACT).map((k) => opt(k, actL(k), A.f.action)).join("")}</select>
      <select id="sy-asec" aria-label="${b("القسم", "Section")}">${opt("", b("كل الأقسام", "All sections"), A.f.section)}${Object.keys(SEC).map((k) => opt(k, secL(k), A.f.section)).join("")}</select>
      <select id="sy-aact2" aria-label="${b("المستخدم المنفّذ", "Actor")}">${opt("", b("كل المستخدمين", "All users"), A.f.actor)}${users.map((u) => opt(u.id, (u.full_name || u.email || u.id) + (u.role === "admin" ? " · " + b("مدير", "admin") : ""), A.f.actor)).join("")}</select>
      <label class="sy-dl">${b("من", "From")}<input id="sy-afrom" type="date" value="${esc(A.f.from)}"></label><label class="sy-dl">${b("إلى", "To")}<input id="sy-ato" type="date" value="${esc(A.f.to)}"></label>
      ${Object.values(A.f).some(Boolean) ? `<button type="button" class="btn btn-line sm" data-sy="clear">${b("مسح التصفية", "Clear filters")}</button>` : ""}</div>`;
  }
  const roleB = (r) => (r ? `<span class="abadge ${r === "admin" ? "is-admin" : ""}">${esc(L(ROLE, r))}</span>` : "");
  const ent = (r) => (r.entity_type ? `<small class="sy-muted">${esc(entL(r.entity_type))}</small> ` : "") + (r.entity_label ? `<span>${esc(r.entity_label)}</span>` : r.entity_id ? `<code dir="ltr">${esc(r.entity_id)}</code>` : "—");
  function paint() {
    const box = root && root.querySelector("#sy-au-body"); if (!box) return;
    if (A.err && !A.rows.length) { box.innerHTML = H.errBox(A.err, "reload"); return; }
    if (!A.rows.length) { box.innerHTML = A.loading || !A.loaded ? H.loading() : `<div class="adm-empty">${X.ic("clipboard", 32)}<h3>${b("لا توجد أحداث مطابقة", "No matching events")}</h3><p>${Object.values(A.f).some(Boolean) ? b("جرّب تغيير البحث أو التصفية.", "Try changing the search or filters.") : b("سيظهر هنا كل تغيير يُجرى في المنصة.", "Every change made on the platform will appear here.")}</p></div>`; return; }
    box.innerHTML = `<div class="adm-tblw"><table class="adm-tbl sy-tbl"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("المنفّذ", "Actor")}</th><th>${b("الإجراء", "Action")}</th><th class="hide-m">${b("القسم", "Section")}</th><th>${b("العنصر", "Item")}</th><th class="hide-m">IP</th></tr></thead>
      <tbody>${A.rows.map((r, i) => `<tr class="sy-row" tabindex="0" data-syrow="${i}" aria-label="${b("عرض التفاصيل", "View details")}"><td class="sy-nowrap"><time datetime="${esc(r.created_at)}">${esc(H.dt(r.created_at))}</time></td><td><b class="sy-who">${esc(r.actor_name || r.actor_email || (r.actor_role === "system" ? b("النظام", "System") : "—"))}</b>${r.actor_email && r.actor_name ? `<small dir="ltr" class="sy-muted">${esc(r.actor_email)}</small>` : ""} ${roleB(r.actor_role)}</td><td><span class="sy-act a-${esc(String(r.action).split("_")[0])}">${esc(actL(r.action))}</span></td><td class="hide-m">${esc(secL(r.section))}</td><td class="sy-ent">${ent(r)}</td><td class="hide-m"><code dir="ltr">${esc(r.ip || "—")}</code></td></tr>`).join("")}</tbody></table></div>
      <div class="adm-pg"><span>${b("عرض", "Showing")} ${N(A.rows.length)} ${b("من", "of")} ${N(A.total)}${A.capped ? "+" : ""}</span><div>${A.err ? `<span class="adm-err">${esc(A.err)}</span>` : ""}${A.next ? `<button type="button" class="btn btn-line sm" data-sy="more" ${A.loading ? "disabled" : ""}>${A.loading ? b("جارٍ التحميل…", "Loading…") : b("تحميل المزيد", "Load more")}</button>` : ""}</div></div>`;
  }
  function paintAuth() {
    const box = root && root.querySelector("#sy-au-auth"); if (!box) return;
    const s = A.au.sources;
    const note = `<div class="sy-note" role="note"><b>${b("ملاحظة مهمة", "Important")}</b><ul><li>${b("محاولات الدخول الفاشلة لا يخزّنها Supabase في قاعدة البيانات، لذلك لا يمكن عرضها هنا (تظهر فقط في لوحة Supabase: Logs ← Auth).", "Failed sign-in attempts are not stored in the database by Supabase, so they cannot be shown here (only in the Supabase dashboard: Logs → Auth).")}</li><li>${b("«جلسة قائمة حاليًا» تعني جلسة ما زالت مفتوحة؛ تُحذف عند الخروج أو انتهاء صلاحيتها، فهي ليست سجلًا كاملًا للدخول.", "“Live session” rows are open sessions; they are removed on logout or expiry, so they are not a full login history.")}</li><li>${b("أحداث «مُبلَّغ من الموقع» يرسلها المتصفح بعد الدخول والخروج وتغيير كلمة المرور (منذ تفعيل هذه الميزة).", "“Reported by the site” events are sent by the browser after login, logout and password changes (since this feature was enabled).")}</li></ul>${s ? `<p class="sy-muted">${b("المصادر", "Sources")}: ${b("جلسات قائمة", "live sessions")} ${N(s.sessions_live || 0)} · ${b("سجل Supabase Auth", "Supabase Auth log")} ${N(s.auth_audit_log_entries || 0)} · ${b("أحداث الموقع", "site events")} ${N(s.client_events || 0)}</p>` : ""}</div>`;
    if (A.au.err && !A.au.ev.length) { box.innerHTML = note + H.errBox(A.au.err, "authreload"); return; }
    if (!A.au.ev.length) { box.innerHTML = note + (A.au.loading || !A.au.loaded ? H.loading() : `<div class="adm-empty sm"><p>${b("لا توجد أحداث دخول بعد.", "No authentication events yet.")}</p></div>`); return; }
    box.innerHTML = note + `<div class="adm-tblw"><table class="adm-tbl sy-tbl"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("الحدث", "Event")}</th><th>${b("المستخدم", "User")}</th><th class="hide-m">${b("المصدر", "Source")}</th><th class="hide-m">IP</th><th class="hide-m">${b("المتصفح", "Browser")}</th></tr></thead>
      <tbody>${A.au.ev.map((e) => `<tr><td class="sy-nowrap">${esc(H.dt(e.at))}</td><td>${esc(L(AUK, e.kind))}${e.extra && e.extra.session_live ? ` <span class="sy-st healthy"><i></i>${b("مفتوحة", "open")}</span>` : ""}</td><td dir="ltr">${esc(e.email || "—")}</td><td class="hide-m">${esc(L(SRC, e.source))}</td><td class="hide-m"><code dir="ltr">${esc(e.ip || "—")}</code></td><td class="hide-m sy-ua" title="${esc(e.user_agent || "")}">${esc(shortUA(e.user_agent))}</td></tr>`).join("")}</tbody></table></div>
      <div class="adm-pg"><span>${N(A.au.ev.length)} ${b("حدث", "events")}</span><div>${A.au.err ? `<span class="adm-err">${esc(A.au.err)}</span>` : ""}${A.au.more ? `<button type="button" class="btn btn-line sm" data-sy="authmore" ${A.au.loading ? "disabled" : ""}>${b("تحميل المزيد", "Load more")}</button>` : ""}</div></div>`;
  }
  const shortUA = (ua) => { const u = String(ua || ""); if (!u) return "—"; const br = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : ""; const os = /Windows/.test(u) ? "Windows" : /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iOS" : /Mac OS/.test(u) ? "macOS" : /Linux/.test(u) ? "Linux" : ""; return [br, os].filter(Boolean).join(" · ") || u.slice(0, 40); };

  /* ---------- نافذة التفاصيل: كل الحقول + فرق القيم القديمة والجديدة ---------- */
  const val = (v) => (v === undefined ? "" : typeof v === "string" ? v : H.json(v));
  function diffHtml(o, n) {
    if (!o && !n) return `<p class="sy-muted">${b("لا توجد قيم مسجّلة.", "No values recorded.")}</p>`;
    const keys = [...new Set([...Object.keys(o || {}), ...Object.keys(n || {})])].sort();
    return `<div class="adm-tblw"><table class="adm-tbl sy-diff"><thead><tr><th>${b("الحقل", "Field")}</th><th>${b("القيمة السابقة", "Old value")}</th><th>${b("القيمة الجديدة", "New value")}</th></tr></thead><tbody>${keys.map((k) => { const a = o ? o[k] : undefined, c = n ? n[k] : undefined, ch = JSON.stringify(a) !== JSON.stringify(c); return `<tr class="${ch ? "ch" : ""}"><th dir="ltr">${esc(k)}</th><td class="${ch && o ? "old" : ""}"><pre class="sy-pre sm">${esc(o ? val(a) : "—")}</pre></td><td class="${ch && n ? "new" : ""}"><pre class="sy-pre sm">${esc(n ? val(c) : "—")}</pre></td></tr>`; }).join("")}</tbody></table></div>`;
  }
  function details(r) {
    const row = (l, v, ltr) => `<div><dt>${l}</dt><dd ${ltr ? 'dir="ltr"' : ""}>${v}</dd></div>`;
    const d = H.wide(X.dialog(`<div class="adm-dlgf"><h3>${esc(actL(r.action))} <small class="sy-muted" dir="ltr">${esc(r.action)}</small></h3><p>${esc(H.dt(r.created_at))}</p>
      <dl class="sy-kv">${row(b("رقم الحدث", "Event ID"), esc(String(r.id)), true)}${row(b("الوقت (UTC)", "Time (UTC)"), esc(r.created_at), true)}${row(b("المنفّذ", "Actor"), esc(r.actor_name || "—"))}${row(b("بريد المنفّذ", "Actor email"), esc(r.actor_email || "—"), true)}${row(b("معرّف المنفّذ", "Actor ID"), `<code>${esc(r.actor_id || "—")}</code>`, true)}${row(b("دور المنفّذ", "Actor role"), esc(L(ROLE, r.actor_role)))}
      ${row(b("القسم", "Section"), esc(secL(r.section)) + ` <small class="sy-muted" dir="ltr">${esc(r.section)}</small>`)}${row(b("نوع العنصر", "Item type"), esc(r.entity_type ? entL(r.entity_type) : "—"))}${row(b("معرّف العنصر", "Item ID"), `<code>${esc(r.entity_id || "—")}</code>`, true)}${row(b("اسم العنصر", "Item label"), esc(r.entity_label || "—"))}
      ${row(b("عنوان IP", "IP address"), `<code>${esc(r.ip || "—")}</code>`, true)}${row(b("المتصفح (User agent)", "User agent"), esc(r.user_agent || "—"), true)}</dl>
      <h4 class="sy-h4">${b("تفاصيل إضافية", "Details")}</h4>${r.details ? `<pre class="sy-pre">${esc(H.json(r.details))}</pre>` : `<p class="sy-muted">—</p>`}
      <h4 class="sy-h4">${b("التغييرات (قبل / بعد)", "Changes (before / after)")}</h4>${diffHtml(r.old_value, r.new_value)}
      <p class="hint">${b("السجل للقراءة فقط ولا يمكن تعديله أو حذفه.", "This record is read-only and cannot be edited or deleted.")}</p>
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-copy>${b("نسخ JSON", "Copy JSON")}</button><button type="button" class="btn btn-gold sm" data-close autofocus>${b("إغلاق", "Close")}</button></div></div>`));
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("[data-copy]").onclick = async () => { try { await navigator.clipboard.writeText(H.json(r)); X.toast(b("تم النسخ.", "Copied.")); } catch (z) { X.toast(b("تعذّر النسخ.", "Copy failed."), true); } };
  }

  /* ---------- التصدير (يُسجَّل التصدير نفسه في السجل على الخادم) ---------- */
  const HEAD = ["id", "created_at", "actor_name", "actor_email", "actor_id", "actor_role", "action", "action_label", "section", "section_label", "entity_type", "entity_id", "entity_label", "ip", "user_agent", "details", "old_value", "new_value"];
  const toRows = (list) => [HEAD, ...list.map((r) => [r.id, r.created_at, r.actor_name || "", r.actor_email || "", r.actor_id || "", r.actor_role || "", r.action, actL(r.action), r.section, secL(r.section), r.entity_type || "", r.entity_id || "", r.entity_label || "", r.ip || "", r.user_agent || "", r.details ? JSON.stringify(r.details) : "", r.old_value ? JSON.stringify(r.old_value) : "", r.new_value ? JSON.stringify(r.new_value) : ""])];
  function exportDlg() {
    const d = X.dialog(`<div class="adm-dlgf"><h3>${b("تصدير سجل التدقيق", "Export the audit log")}</h3><p>${b("يُصدَّر حتى 10,000 حدث مطابق للتصفية الحالية (الأحدث أولًا). عملية التصدير نفسها تُسجَّل في السجل.", "Exports up to 10,000 events matching the current filters (newest first). The export itself is recorded in the log.")}</p>
      <div class="x-expg"><button type="button" class="btn btn-gold" data-f="xlsx">${X.ic("download", 18)} Excel (.xlsx)</button><button type="button" class="btn btn-line" data-f="csv">${X.ic("download", 18)} CSV (UTF-8)</button></div>
      <p class="hint">${b("ملف CSV بترميز UTF-8 مع BOM ليظهر النص العربي سليمًا في Excel.", "The CSV is UTF-8 with a BOM so Arabic text opens correctly in Excel.")}</p><p class="adm-err" role="alert" id="sy-xerr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.addEventListener("click", async (e) => {
      const t = e.target.closest("[data-f]"); if (!t) return; const f = t.dataset.f; d.querySelectorAll("[data-f]").forEach((x) => (x.disabled = true)); t.textContent = b("جارٍ التصدير…", "Exporting…");
      try {
        const list = await H.rpcv("admin_audit_export", Object.assign(args(), { p_limit: 10000 })), rows = toRows(list || []), name = "audit-log-" + H.today();
        if (f === "xlsx") H.xlsx(name + ".xlsx", rows, "Audit log"); else X.downloadCsv(name + ".csv", rows);
        d.close(); X.toast(b("تم التصدير: ", "Exported: ") + N((list || []).length) + b(" حدث.", " events."));
        if (A.tab === "log") load(false);
      } catch (x) { const el = d.querySelector("#sy-xerr"); if (el) el.textContent = H.err(x); d.querySelectorAll("[data-f]").forEach((y) => (y.disabled = false)); t.textContent = f === "xlsx" ? "Excel (.xlsx)" : "CSV (UTF-8)"; }
    });
  }

  /* ---------- الأحداث ---------- */
  let qt = 0;
  function wire(box) {
    root = box;
    if (!A.loaded && !A.loading) load(false); else paint();
    if (A.tab === "auth") { if (!A.au.loaded && !A.au.loading) loadAuth(false); else paintAuth(); }
    box.addEventListener("click", (e) => {
      const tb = e.target.closest("[data-sytab]");
      if (tb) { A.tab = tb.dataset.sytab; box.querySelectorAll("[data-sytab]").forEach((x) => { x.classList.toggle("on", x === tb); x.setAttribute("aria-selected", String(x === tb)); }); box.querySelector("#sy-au-log").hidden = A.tab !== "log"; box.querySelector("#sy-au-auth").hidden = A.tab !== "auth"; if (A.tab === "auth" && !A.au.loaded && !A.au.loading) loadAuth(false); else if (A.tab === "auth") paintAuth(); return; }
      const r = e.target.closest("[data-syrow]"); if (r) { const x = A.rows[+r.dataset.syrow]; if (x) details(x); return; }
      const t = e.target.closest("[data-sy]"); if (!t) return; const a = t.dataset.sy;
      if (a === "more") load(true);
      else if (a === "reload") { if (A.tab === "auth") loadAuth(false); else load(false); }
      else if (a === "authreload") loadAuth(false);
      else if (a === "authmore") loadAuth(true);
      else if (a === "export") exportDlg();
      else if (a === "clear") { A.f = { q: "", action: "", section: "", actor: "", from: "", to: "" }; const lg = box.querySelector("#sy-au-log"); lg.querySelector(".sy-tools").outerHTML = filters(); load(false); }
    });
    box.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("[data-syrow]")) { e.preventDefault(); const x = A.rows[+e.target.dataset.syrow]; if (x) details(x); } });
    box.addEventListener("input", (e) => { if (e.target.id !== "sy-aq") return; A.f.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => load(false), 400); });
    box.addEventListener("change", (e) => {
      const m = { "sy-aact": "action", "sy-asec": "section", "sy-aact2": "actor", "sy-afrom": "from", "sy-ato": "to" }[e.target.id]; if (!m) return;
      A.f[m] = e.target.value;
      if (A.f.from && A.f.to && A.f.from > A.f.to) { X.toast(b("تاريخ البداية بعد تاريخ النهاية.", "The start date is after the end date."), true); return; }
      const tools = box.querySelector(".sy-tools"), had = !!tools.querySelector("[data-sy=clear]"), has = Object.values(A.f).some(Boolean);
      if (had !== has) { tools.outerHTML = filters(); }
      load(false);
    });
  }
  window.AAUDIT = { init(ctx, h) { X = ctx; H = h; }, view, wire, _test: { toRows, actL, secL, diffHtml, A, paint } };
})();
