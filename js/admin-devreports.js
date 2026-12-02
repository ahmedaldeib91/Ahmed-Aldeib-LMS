/* تقارير التطوير (تبويب «التقارير والنسخ» في إدارة النظام ← تقارير التطوير): الإصدارات والتقارير في قاعدة البيانات (dev_versions / dev_reports)
   عبر admin_dev_list / admin_dev_save_version / admin_dev_delete_version / admin_dev_save_report / admin_dev_delete_report.
   لا تُختلق أرقام إصدارات. الاستيراد من js/devlog.js يدوي فقط (زر + تأكيد) ويُعلَّم بـ source='imported' وشارة «مستورد». */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const D = { loaded: false, loading: false, err: "", versions: [], reports: [], tab: "changelog", f: { q: "", version: "", section: "", kind: "" } };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const KIND = { feature: ["ميزة جديدة", "Feature"], improvement: ["تحسين", "Improvement"], bugfix: ["إصلاح خطأ", "Bug fix"], security: ["تحديث أمني", "Security update"], pending: ["مهمة معلّقة", "Pending task"] };
  const KTAB = { feature: ["الميزات", "Features"], improvement: ["التحسينات", "Improvements"], bugfix: ["إصلاح الأخطاء", "Bug Fixes"], security: ["التحديثات الأمنية", "Security Updates"], pending: ["المهام المعلّقة", "Pending Tasks"] };
  const VST = { current: ["الإصدار الحالي", "Current"], released: ["صادر", "Released"], planned: ["مخطّط", "Planned"] };
  const PRI = { low: ["منخفضة", "Low"], medium: ["متوسطة", "Medium"], high: ["عالية", "High"], critical: ["حرجة", "Critical"] };
  const PST = { open: ["مفتوحة", "Open"], in_progress: ["قيد التنفيذ", "In progress"], blocked: ["متوقفة", "Blocked"], done: ["منجزة", "Done"] };
  const SECTIONS = ["admin", "users", "subscriptions", "courses", "lessons", "files", "exams", "questions", "certificates", "groups", "settings", "integrations", "system", "auth", "security", "email", "ui", "seb", "dashboard", "home"];
  const L = (m, k) => (m[k] ? b(m[k][0], m[k][1]) : k || "—");
  const fd = (d) => (d ? X.fmtD(d) : "—");

  async function load() {
    D.loading = true; D.err = ""; paint();
    try { const d = await H.rpcv("admin_dev_list", {}); D.versions = d.versions || []; D.reports = d.reports || []; D.loaded = true; }
    catch (e) { D.err = H.err(e); }
    D.loading = false; paint();
  }

  /* ---------- العرض ---------- */
  /* o.embedded: مضمَّن كتبويب «التقارير والنسخ» داخل صفحة «تقارير التطوير» (العنوان الرئيسي من الصفحة الحاضنة) */
  function view(o) {
    const emb = !!(o && o.embedded);
    return `<header class="adm-head${emb ? " sy-emb" : ""}"><div>${emb ? "" : `<h1>${b("تقارير التطوير", "Development Reports")}</h1>`}<p>${b("الإصدارات وما تغيّر في كل منها: الميزات والتحسينات والإصلاحات والتحديثات الأمنية والمهام المعلّقة.", "Versions and what changed in each: features, improvements, fixes, security updates and pending tasks.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-gold" data-sy="newrep">${X.ic("plus", 18)} ${b("تقرير جديد", "New report")}</button><button type="button" class="btn btn-line" data-sy="newver">${X.ic("plus", 18)} ${b("إصدار جديد", "New version")}</button><button type="button" class="btn btn-line" data-sy="import">${X.ic("upload", 18)} ${b("استيراد من سجل التطوير الحالي (devlog.js)", "Import from current devlog (devlog.js)")}</button></div></header>
      <div id="sy-d-body"></div>`;
  }
  const kindB = (k) => `<span class="sy-kind k-${esc(k)}">${esc(L(KIND, k))}</span>`;
  const vstB = (s) => `<span class="sy-st ${s === "current" ? "healthy" : s === "released" ? "info" : "unknown"}"><i></i>${esc(L(VST, s))}</span>`;
  function curCard() {
    const v = D.versions.find((x) => x.status === "current");
    if (!v) return `<section class="sy-card sy-curempty"><div><h3>${b("لا يوجد إصدار حالي", "No current version")}</h3><p class="sy-muted">${D.versions.length ? b("اختر أحد الإصدارات المسجّلة ليكون الإصدار الحالي.", "Pick one of the recorded versions as the current one.") : b("لم يُسجَّل أي إصدار بعد. أنشئ إصدارًا (برقم حقيقي) ثم اجعله الحالي.", "No version recorded yet. Create one (with a real number) and make it current.")}</p></div><button type="button" class="btn btn-gold sm" data-sy="setcur">${b("تعيين الإصدار الحالي", "Set current version")}</button></section>`;
    const n = D.reports.filter((r) => r.version === v.version).length;
    return `<section class="sy-card sy-cur"><div><small>${b("الإصدار الحالي", "Current version")}</small><h3 dir="ltr">${esc(v.version)}</h3><p>${esc(v.title || "")}</p><p class="sy-curm">${b("تاريخ الإصدار", "Released")}: ${fd(v.released_on)} · ${N(n)} ${b("تقرير", "reports")}</p></div><div class="adm-hbtns"><button type="button" class="btn btn-line sm" data-sy="editver" data-v="${esc(v.version)}">${X.ic("edit", 15)} ${b("تعديل", "Edit")}</button><button type="button" class="btn btn-line sm" data-sy="setcur">${b("تغيير", "Change")}</button></div></section>`;
  }
  function versionsHtml() {
    if (!D.versions.length) return `<div class="adm-empty sm"><p>${b("لا توجد إصدارات مسجّلة.", "No versions recorded.")}</p></div>`;
    return `<ul class="sy-vlist">${D.versions.map((v) => { const n = D.reports.filter((r) => r.version === v.version).length; return `<li><div><b dir="ltr">${esc(v.version)}</b> ${vstB(v.status)}${v.source === "imported" ? ` <span class="sy-imp">${b("مستورد", "Imported")}</span>` : ""}<small class="sy-muted">${fd(v.released_on)} · ${N(n)} ${b("تقرير", "reports")}${v.title ? " · " + esc(v.title) : ""}</small></div><div class="adm-qa"><button type="button" class="btn btn-line sm" data-sy="editver" data-v="${esc(v.version)}" title="${b("تعديل", "Edit")}" aria-label="${b("تعديل", "Edit")}">${X.ic("edit", 15)}</button><button type="button" class="btn btn-line sm danger" data-sy="delver" data-v="${esc(v.version)}" title="${b("حذف", "Delete")}" aria-label="${b("حذف", "Delete")}">${X.ic("trash", 15)}</button></div></li>`; }).join("")}</ul>`;
  }
  function filtered() {
    const q = D.f.q.trim().toLowerCase();
    return D.reports.filter((r) => (D.tab === "changelog" ? !D.f.kind || r.kind === D.f.kind : r.kind === D.tab)
      && (!D.f.version || (D.f.version === "_none" ? !r.version : r.version === D.f.version))
      && (!D.f.section || r.section === D.f.section)
      && (!q || [r.title, r.title_en, r.body, r.body_en, r.section, r.version, ...Object.values(r.details || {})].join(" ").toLowerCase().includes(q)));
  }
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
  function toolsHtml() {
    const secs = [...new Set(D.reports.map((r) => r.section).filter(Boolean))].sort();
    return `<div class="adm-tools sy-tools"><label class="adm-search">${X.ic("search", 18)}<input id="sy-dq" type="search" autocomplete="off" value="${esc(D.f.q)}" placeholder="${b("بحث في التقارير…", "Search reports…")}" aria-label="${b("بحث", "Search")}"></label>
      <select id="sy-dver" aria-label="${b("الإصدار", "Version")}">${opt("", b("كل الإصدارات", "All versions"), D.f.version)}${opt("_none", b("بدون إصدار", "No version"), D.f.version)}${D.versions.map((v) => opt(v.version, v.version, D.f.version)).join("")}</select>
      <select id="sy-dsec" aria-label="${b("القسم", "Section")}">${opt("", b("كل الأقسام", "All sections"), D.f.section)}${secs.map((s) => opt(s, s, D.f.section)).join("")}</select>
      ${D.tab === "changelog" ? `<select id="sy-dkind" aria-label="${b("النوع", "Kind")}">${opt("", b("كل الأنواع", "All kinds"), D.f.kind)}${Object.keys(KIND).map((k) => opt(k, L(KIND, k), D.f.kind)).join("")}</select>` : ""}</div>`;
  }
  function detailsHtml(r) {
    const d = r.details || {}, row = (l, v) => (v ? `<div><dt>${l}</dt><dd dir="auto">${esc(v)}</dd></div>` : "");
    if (r.kind === "bugfix") return `<dl class="sy-kv sm">${row(b("المشكلة", "Problem"), d.problem)}${row(b("المنطقة المتأثرة", "Affected area"), d.affected_area)}${row(b("السبب", "Cause"), d.cause)}${row(b("الإصلاح", "Fix"), d.fix)}${d.fixed_on ? row(b("تاريخ الإصلاح", "Fixed on"), fd(d.fixed_on)) : ""}</dl>`;
    if (r.kind === "pending") return `<dl class="sy-kv sm">${row(b("الأولوية", "Priority"), d.priority && L(PRI, d.priority))}${row(b("الحالة", "Status"), d.status && L(PST, d.status))}${d.added_on ? row(b("تاريخ الإضافة", "Added on"), fd(d.added_on)) : ""}</dl>`;
    return `<dl class="sy-kv sm">${row(b("الأثر", "Impact"), d.impact)}${row(b("المنطقة", "Area"), d.area)}${row(b("ملاحظات", "Notes"), d.notes)}</dl>`;
  }
  function repCard(r) {
    const body = String(r.body || ""), short = body.length > 600 ? body.slice(0, 600) + "…" : body;
    return `<article class="sy-rep"><header><div class="sy-repb">${kindB(r.kind)}${r.version ? `<span class="abadge" dir="ltr">${esc(r.version)}</span>` : ""}${r.section ? `<span class="abadge">${esc(r.section)}</span>` : ""}<span class="abadge ${r.status === "published" ? "is-ok" : ""}">${r.status === "published" ? b("منشور", "Published") : b("مسودة", "Draft")}</span><span class="abadge">${r.is_public ? b("عام", "Public") : b("داخلي", "Internal")}</span>${r.source === "imported" ? `<span class="sy-imp">${b("مستورد", "Imported")}</span>` : ""}</div>
      <div class="adm-qa"><button type="button" class="btn btn-line sm" data-sy="editrep" data-r="${esc(r.id)}" title="${b("تعديل", "Edit")}" aria-label="${b("تعديل", "Edit")}">${X.ic("edit", 15)}</button><button type="button" class="btn btn-line sm danger" data-sy="delrep" data-r="${esc(r.id)}" title="${b("حذف", "Delete")}" aria-label="${b("حذف", "Delete")}">${X.ic("trash", 15)}</button></div></header>
      <h4 dir="auto">${esc(r.title)}</h4>${r.release_date ? `<small class="sy-muted">${fd(r.release_date)}</small>` : ""}${short ? `<p class="sy-body" dir="auto">${esc(short)}</p>` : ""}${detailsHtml(r)}</article>`;
  }
  function listHtml() {
    const list = filtered();
    if (!list.length) return `<div class="adm-empty sm">${X.ic("file", 28)}<p>${D.reports.length ? b("لا توجد تقارير مطابقة.", "No matching reports.") : b("لا توجد تقارير بعد. أضف تقريرًا أو استورد سجل التطوير الحالي.", "No reports yet. Add one or import the current devlog.")}</p></div>`;
    if (D.tab !== "changelog") return `<div class="sy-reps">${list.map(repCard).join("")}</div>`;
    /* سجل التغييرات: مجمّع حسب الإصدار ثم النوع */
    const order = D.versions.map((v) => v.version), groups = [...new Set(list.map((r) => r.version || ""))].sort((a, c) => (a === "" ? 1 : c === "" ? -1 : order.indexOf(a) - order.indexOf(c)));
    return groups.map((g) => { const items = list.filter((r) => (r.version || "") === g), v = D.versions.find((x) => x.version === g); return `<section class="sy-clg"><h3>${g ? `<span dir="ltr">${esc(g)}</span> ${vstB(v ? v.status : "planned")} <small class="sy-muted">${v ? fd(v.released_on) : ""}</small>` : b("بدون إصدار", "No version")}</h3>${Object.keys(KIND).filter((k) => items.some((r) => r.kind === k)).map((k) => `<h4 class="sy-h4">${esc(L(KTAB, k))} (${N(items.filter((r) => r.kind === k).length)})</h4><div class="sy-reps">${items.filter((r) => r.kind === k).map(repCard).join("")}</div>`).join("")}</section>`; }).join("");
  }
  function paint() {
    const box = root && root.isConnected && root.querySelector("#sy-d-body"); if (!box) return;
    if (D.err && !D.loaded) { box.innerHTML = H.errBox(D.err, "reload"); return; }
    if (!D.loaded) { box.innerHTML = H.loading(); return; }
    const tabs = [["changelog", b("سجل التغييرات", "Changelog")], ...Object.keys(KTAB).map((k) => [k, L(KTAB, k) + " (" + N(D.reports.filter((r) => r.kind === k).length) + ")"])];
    box.innerHTML = `<div class="sy-grid2 sy-top">${curCard()}<section class="sy-card"><header class="sy-ch"><h3>${b("سجل الإصدارات", "Version history")}</h3></header>${versionsHtml()}</section></div>
      <div class="adm-list"><div class="adm-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="${D.tab === k ? "on" : ""}" aria-selected="${D.tab === k}" data-sytab="${k}">${l}</button>`).join("")}</div>${toolsHtml()}<div id="sy-d-list" class="sy-pad">${listHtml()}</div></div>`;
  }
  const repaintList = () => { const l = root && root.querySelector("#sy-d-list"); if (l) l.innerHTML = listHtml(); };

  /* ---------- النماذج ---------- */
  const errOf = (e) => { const m = String((e && e.message) || e); if (/version has reports/i.test(m)) return b("لهذا الإصدار تقارير؛ انقلها أو احذفها أولًا.", "This version has reports; move or delete them first."); if (/dev_versions_version_check|check constraint/i.test(m)) return b("قيمة غير صالحة (رقم الإصدار: أحرف وأرقام و . _ - فقط).", "Invalid value (version: letters, digits, . _ - only)."); if (/section_check/i.test(m)) return b("القسم: أحرف إنجليزية صغيرة وأرقام و - _ فقط.", "Section: lowercase letters, digits, - and _ only."); return H.err(e); };
  function versionDlg(v) {
    const ed = !!v;
    const d = X.dialog(`<form class="adm-dlgf" id="sy-vf"><h3>${ed ? b("تعديل إصدار", "Edit version") : b("إصدار جديد", "New version")}</h3>
      <label for="sy-vv">${b("رقم الإصدار", "Version number")}</label><input id="sy-vv" type="text" dir="ltr" required maxlength="40" pattern="[0-9A-Za-z][0-9A-Za-z._\\-]{0,39}" placeholder="1.4.0" value="${esc(ed ? v.version : "")}" ${ed ? "readonly" : ""}>${ed ? `<p class="hint">${b("رقم الإصدار لا يتغيّر بعد إنشائه.", "The version number can't be changed after creation.")}</p>` : ""}
      <label for="sy-vd">${b("تاريخ الإصدار", "Release date")}</label><input id="sy-vd" type="date" value="${esc(ed && v.released_on ? v.released_on : "")}">
      <label for="sy-vs">${b("الحالة", "Status")}</label><select id="sy-vs">${Object.keys(VST).map((k) => opt(k, L(VST, k), ed ? v.status : "planned")).join("")}</select>
      <label for="sy-vt">${b("العنوان", "Title")}</label><input id="sy-vt" type="text" maxlength="200" value="${esc(ed ? v.title || "" : "")}">
      <label for="sy-vte">${b("العنوان بالإنجليزية (اختياري)", "English title (optional)")}</label><input id="sy-vte" type="text" dir="ltr" maxlength="200" value="${esc(ed ? v.title_en || "" : "")}">
      <label for="sy-vm">${b("الملخص", "Summary")}</label><textarea id="sy-vm" rows="3" maxlength="4000">${esc(ed ? v.summary || "" : "")}</textarea>
      <label for="sy-vme">${b("الملخص بالإنجليزية (اختياري)", "English summary (optional)")}</label><textarea id="sy-vme" rows="2" dir="ltr" maxlength="4000">${esc(ed ? v.summary_en || "" : "")}</textarea>
      <label for="sy-vn">${b("ملاحظات داخلية", "Internal notes")}</label><textarea id="sy-vn" rows="2" maxlength="8000">${esc(ed ? v.notes || "" : "")}</textarea>
      <p class="hint">${b("جعله «الإصدار الحالي» يحوّل الإصدار الحالي السابق إلى «صادر» تلقائيًا.", "Making it “Current” turns the previous current version into “Released”.")}</p>
      <p class="adm-err" role="alert" id="sy-vErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("#sy-vf").onsubmit = async (e) => {
      e.preventDefault(); const q = (id) => d.querySelector(id).value.trim(), btn = d.querySelector("[type=submit]"), er = d.querySelector("#sy-vErr"); er.textContent = ""; btn.disabled = true;
      const p = { version: q("#sy-vv"), released_on: q("#sy-vd") || null, status: q("#sy-vs"), title: q("#sy-vt") || null, title_en: q("#sy-vte") || null, summary: q("#sy-vm") || null, summary_en: q("#sy-vme") || null, notes: q("#sy-vn") || null };
      try { await H.rpcv("admin_dev_save_version", { p }); d.close(); X.toast(b("تم حفظ الإصدار.", "Version saved.")); load(); } catch (x) { er.textContent = errOf(x); btn.disabled = false; }
    };
  }
  function setCurrentDlg() {
    if (!D.versions.length) return versionDlg(null);
    const cur = (D.versions.find((v) => v.status === "current") || {}).version || "";
    const d = X.dialog(`<form class="adm-dlgf" id="sy-cf"><h3>${b("تعيين الإصدار الحالي", "Set current version")}</h3><p>${b("يُحوَّل الإصدار الحالي السابق (إن وُجد) إلى «صادر».", "The previous current version (if any) becomes “Released”.")}</p>
      <label for="sy-cv">${b("الإصدار", "Version")}</label><select id="sy-cv">${D.versions.map((v) => opt(v.version, v.version + (v.title ? " — " + v.title : ""), cur)).join("")}</select>
      <p class="adm-err" role="alert" id="sy-cErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-new>${b("إصدار جديد", "New version")}</button><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("تعيين", "Set")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close(); d.querySelector("[data-new]").onclick = () => { d.close(); versionDlg(null); };
    d.querySelector("#sy-cf").onsubmit = async (e) => { e.preventDefault(); const er = d.querySelector("#sy-cErr"); try { await H.rpcv("admin_dev_save_version", { p: { version: d.querySelector("#sy-cv").value, status: "current" } }); d.close(); X.toast(b("تم تعيين الإصدار الحالي.", "Current version set.")); load(); } catch (x) { er.textContent = errOf(x); } };
  }
  const KF = { bugfix: [["problem", "المشكلة", "Problem", "ta"], ["affected_area", "المنطقة المتأثرة", "Affected area", "in"], ["cause", "السبب", "Cause", "ta"], ["fix", "الإصلاح", "Fix", "ta"], ["fixed_on", "تاريخ الإصلاح", "Fixed on", "date"]],
    pending: [["priority", "الأولوية", "Priority", "pri"], ["status", "الحالة", "Status", "pst"], ["added_on", "تاريخ الإضافة", "Added on", "date"]],
    other: [["impact", "الأثر", "Impact", "in"], ["area", "المنطقة", "Area", "in"], ["notes", "ملاحظات", "Notes", "ta"], ["ref", "مرجع (commit/رابط)", "Reference (commit/link)", "in"]] };
  const kfOf = (k) => KF[k] || KF.other;
  function kindFields(kind, det) {
    return kfOf(kind).map(([k, ar, en, t]) => { const v = (det || {})[k] || "", id = "sy-rd-" + k;
      const inp = t === "ta" ? `<textarea id="${id}" rows="2" maxlength="4000">${esc(v)}</textarea>` : t === "date" ? `<input id="${id}" type="date" value="${esc(v)}">` : t === "pri" ? `<select id="${id}">${opt("", "—", v)}${Object.keys(PRI).map((x) => opt(x, L(PRI, x), v)).join("")}</select>` : t === "pst" ? `<select id="${id}">${opt("", "—", v)}${Object.keys(PST).map((x) => opt(x, L(PST, x), v)).join("")}</select>` : `<input id="${id}" type="text" maxlength="4000" value="${esc(v)}">`;
      return `<label for="${id}">${b(ar, en)}</label>${inp}`; }).join("");
  }
  function reportDlg(r) {
    const ed = !!r, k0 = ed ? r.kind : D.tab !== "changelog" ? D.tab : "feature";
    const d = H.wide(X.dialog(`<form class="adm-dlgf" id="sy-rf"><h3>${ed ? b("تعديل تقرير", "Edit report") : b("تقرير جديد", "New report")}${ed && r.source === "imported" ? ` <span class="sy-imp">${b("مستورد", "Imported")}</span>` : ""}</h3>
      <div class="adm-2c"><div><label for="sy-rk">${b("التصنيف", "Kind")}</label><select id="sy-rk">${Object.keys(KIND).map((k) => opt(k, L(KIND, k), k0)).join("")}</select></div><div><label for="sy-rv">${b("الإصدار", "Version")}</label><select id="sy-rv">${opt("", b("بدون إصدار", "No version"), ed ? r.version || "" : "")}${D.versions.map((v) => opt(v.version, v.version, ed ? r.version || "" : "")).join("")}</select></div></div>
      <label for="sy-rt">${b("العنوان", "Title")}</label><input id="sy-rt" type="text" required maxlength="300" value="${esc(ed ? r.title : "")}">
      <label for="sy-rte">${b("العنوان بالإنجليزية (اختياري)", "English title (optional)")}</label><input id="sy-rte" type="text" dir="ltr" maxlength="300" value="${esc(ed ? r.title_en || "" : "")}">
      <div class="adm-2c"><div><label for="sy-rs">${b("القسم (اختياري)", "Section (optional)")}</label><input id="sy-rs" type="text" dir="ltr" maxlength="40" list="sy-rsl" pattern="[a-z][a-z0-9_\\-]{0,39}" placeholder="exams" value="${esc(ed ? r.section || "" : "")}"><datalist id="sy-rsl">${SECTIONS.map((s) => `<option value="${s}">`).join("")}</datalist></div><div><label for="sy-rdate">${b("تاريخ الإصدار", "Release date")}</label><input id="sy-rdate" type="date" value="${esc(ed && r.release_date ? r.release_date : "")}"></div></div>
      <label for="sy-rb">${b("الوصف", "Description")}</label><textarea id="sy-rb" rows="4" maxlength="20000">${esc(ed ? r.body || "" : "")}</textarea>
      <label for="sy-rbe">${b("الوصف بالإنجليزية (اختياري)", "English description (optional)")}</label><textarea id="sy-rbe" rows="2" dir="ltr" maxlength="20000">${esc(ed ? r.body_en || "" : "")}</textarea>
      <fieldset class="sy-fs"><legend>${b("تفاصيل حسب التصنيف", "Kind-specific details")}</legend><div id="sy-rkf">${kindFields(k0, ed ? r.details : null)}</div></fieldset>
      <div class="adm-2c"><div><label for="sy-rst">${b("الحالة", "Status")}</label><select id="sy-rst">${opt("draft", b("مسودة", "Draft"), ed ? r.status : "draft")}${opt("published", b("منشور", "Published"), ed ? r.status : "draft")}</select></div><div><label for="sy-rp">${b("الظهور", "Visibility")}</label><select id="sy-rp">${opt("0", b("داخلي (للإدارة فقط)", "Internal (admins only)"), ed && r.is_public ? "1" : "0")}${opt("1", b("عام (قابل للنشر للزوار)", "Public (publishable)"), ed && r.is_public ? "1" : "0")}</select></div></div>
      <p class="adm-err" role="alert" id="sy-rErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`));
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("#sy-rk").onchange = (e) => { d.querySelector("#sy-rkf").innerHTML = kindFields(e.target.value, ed && r.kind === e.target.value ? r.details : null); };
    d.querySelector("#sy-rf").onsubmit = async (e) => {
      e.preventDefault(); const q = (id) => d.querySelector(id).value.trim(), btn = d.querySelector("[type=submit]"), er = d.querySelector("#sy-rErr"); er.textContent = "";
      const kind = q("#sy-rk"), det = {}; kfOf(kind).forEach(([k]) => { const v = q("#sy-rd-" + k); if (v) det[k] = v; });
      /* يُحفظ رمز الاستيراد (ref) للتقارير المستوردة حتى لا يُستورد البند مرة أخرى */
      if (ed && r.details && r.details.ref && kfOf(kind).some((f) => f[0] === "ref") && !det.ref) det.ref = r.details.ref;
      const p = { kind, version: q("#sy-rv") || null, title: q("#sy-rt"), title_en: q("#sy-rte") || null, section: q("#sy-rs") || null, release_date: q("#sy-rdate") || null, body: q("#sy-rb") || null, body_en: q("#sy-rbe") || null, details: det, status: q("#sy-rst"), is_public: q("#sy-rp") === "1" };
      if (ed) p.id = r.id;
      if (!p.title) { er.textContent = b("العنوان مطلوب.", "Title is required."); return; }
      btn.disabled = true;
      try { await H.rpcv("admin_dev_save_report", { p }); d.close(); X.toast(b("تم حفظ التقرير.", "Report saved.")); load(); } catch (x) { er.textContent = errOf(x); btn.disabled = false; }
    };
  }

  /* ---------- الاستيراد من js/devlog.js (يدوي، غير مكرر) ---------- */
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); };
  const relKey = (date, title) => "devlog:" + fnv(String(date || "") + "|" + String(title || "").trim());
  const nextKey = (t) => "devlog:" + fnv("next|" + String(t || "").trim());
  /* تصنيف متحفّظ من العنوان فقط: أمني أو إصلاح إن كان واضحًا، وإلا «تحسين» */
  const inferKind = (title) => { const t = String(title || ""); if (/أمان|أمني|ثغر|تحصين|\bsecurity\b|\bharden|\bvulnerab|\bxss\b|\bcsrf\b/i.test(t)) return "security"; if (/إصلاح|خطأ|عطل|\bfix(es|ed)?\b|\bbug/i.test(t)) return "bugfix"; return "improvement"; };
  function existingKeys() {
    const s = new Set();
    D.reports.filter((r) => r.source === "imported").forEach((r) => { if (r.details && /^devlog:/.test(r.details.ref || "")) s.add(r.details.ref.split(" ")[0]); s.add(nextKey(r.title)); s.add(relKey(r.release_date, r.title)); /* المفتاحان معًا: يبقى غير مكرر حتى لو غُيّر التصنيف بعد الاستيراد */ });
    return s;
  }
  function importPlan() {
    const L2 = window.DEVLOG || {}, have = existingKeys(), out = [];
    (L2.releases || []).forEach((r, i) => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date || "") ? r.date : null, title = String(r.title || "").trim().slice(0, 300); if (!title) return;
      const key = relKey(date, title); if (have.has(key)) return;
      const kind = inferKind(title), body = ((r.changes || []).map((c) => "- " + c).join("\n") + (r.files && r.files.length ? "\n\n" + b("الملفات: ", "Files: ") + r.files.join("، ") : "")).slice(0, 20000);
      const commit = /^[0-9a-f]{6,40}$/i.test(String(r.commit || "")) ? " commit:" + r.commit : "";
      out.push({ key, p: { kind, title, body: body || null, release_date: date, status: "published", is_public: false, sort: i, source: "imported", version: null, details: kind === "bugfix" ? (date ? { fixed_on: date } : {}) : { ref: key + commit } } });
    });
    (L2.next || []).forEach((t, i) => { const title = String(t || "").trim(); if (!title) return; const key = nextKey(title.slice(0, 300)); if (have.has(key)) return; out.push({ key, p: { kind: "pending", title: title.slice(0, 300), body: title.length > 300 ? title : null, status: "draft", is_public: false, sort: i, source: "imported", version: null, details: { status: "open" } } }); });
    return out;
  }
  async function importDlg() {
    if (!window.DEVLOG) return X.toast(b("ملف سجل التطوير (devlog.js) غير محمّل.", "The devlog file (devlog.js) is not loaded."), true);
    if (!D.loaded) return X.toast(b("انتظر اكتمال تحميل التقارير.", "Wait for reports to finish loading."), true);
    const plan = importPlan(), rel = plan.filter((x) => x.p.kind !== "pending").length, pen = plan.length - rel;
    if (!plan.length) return X.toast(b("لا يوجد جديد للاستيراد: كل بنود السجل مستوردة مسبقًا.", "Nothing new to import: every devlog item was already imported."));
    const ok = await X.confirmDlg(b("استيراد من سجل التطوير الحالي؟", "Import from the current devlog?"),
      b(`سيُنشأ ${N(rel)} تقريرًا من «سجل الإصدارات» و${N(pen)} مهمة معلّقة من «الخطوات القادمة» في js/devlog.js. كل سجل يُعلَّم بشارة «مستورد» (source = imported) ويكون داخليًا وبدون رقم إصدار (لا تُختلق أرقام إصدارات). التصنيف تلقائي ومتحفّظ: «تحسين» ما لم يذكر العنوان صراحة إصلاحًا أو أمانًا، ويمكنك تعديله لاحقًا. البنود المستوردة سابقًا تُتخطّى، ولا يُعدَّل ملف devlog.js.`,
        `This creates ${N(rel)} reports from the devlog release log and ${N(pen)} pending tasks from “next steps” in js/devlog.js. Every record gets an “Imported” badge (source = imported), is internal and has no version number (none are invented). The kind is inferred conservatively: “improvement” unless the title clearly says fix or security; you can edit it later. Items imported before are skipped; devlog.js is not modified.`), b("استيراد", "Import"));
    if (!ok) return;
    let n = 0, fail = 0, lastErr = ""; X.toast(b("جارٍ الاستيراد…", "Importing…"));
    for (const it of plan) { try { await H.rpcv("admin_dev_save_report", { p: it.p }); n++; } catch (e) { fail++; lastErr = errOf(e); } }
    await load();
    X.toast(b(`تم استيراد ${N(n)} سجل`, `Imported ${N(n)} records`) + (fail ? b(` · فشل ${N(fail)}: `, ` · ${N(fail)} failed: `) + lastErr : "."), fail > 0);
  }

  /* ---------- الأحداث ---------- */
  let qt = 0;
  function wire(box) {
    root = box; if (!D.loaded && !D.loading) load(); else paint();
    box.addEventListener("click", async (e) => {
      const tb = e.target.closest("[data-sytab]"); if (tb) { D.tab = tb.dataset.sytab; if (D.tab !== "changelog") D.f.kind = ""; paint(); return; }
      const t = e.target.closest("[data-sy]"); if (!t) return; const a = t.dataset.sy;
      const rep = t.dataset.r ? D.reports.find((x) => x.id === t.dataset.r) : null, ver = t.dataset.v ? D.versions.find((x) => x.version === t.dataset.v) : null;
      if (a === "reload") load();
      else if (a === "newrep") reportDlg(null);
      else if (a === "newver") versionDlg(null);
      else if (a === "setcur") setCurrentDlg();
      else if (a === "import") importDlg();
      else if (a === "editrep" && rep) reportDlg(rep);
      else if (a === "editver" && ver) versionDlg(ver);
      else if (a === "delrep" && rep) { if (!(await X.confirmDlg(b("حذف التقرير؟", "Delete report?"), esc(rep.title) + b(" — يُحذف نهائيًا (يبقى أثر الحذف في سجل التدقيق).", " — deleted permanently (the deletion stays in the audit log)."), b("حذف", "Delete"), true))) return; try { await H.rpcv("admin_dev_delete_report", { p_id: rep.id }); X.toast(b("تم حذف التقرير.", "Report deleted.")); load(); } catch (x) { X.toast(errOf(x), true); } }
      else if (a === "delver" && ver) { if (!(await X.confirmDlg(b("حذف الإصدار؟", "Delete version?"), `<span dir="ltr">${esc(ver.version)}</span> ` + b("— لا يمكن حذف إصدار له تقارير.", "— a version with reports can't be deleted."), b("حذف", "Delete"), true))) return; try { await H.rpcv("admin_dev_delete_version", { p_version: ver.version }); X.toast(b("تم حذف الإصدار.", "Version deleted.")); load(); } catch (x) { X.toast(errOf(x), true); } }
    });
    box.addEventListener("input", (e) => { if (e.target.id !== "sy-dq") return; D.f.q = e.target.value; clearTimeout(qt); qt = setTimeout(repaintList, 200); });
    box.addEventListener("change", (e) => { const m = { "sy-dver": "version", "sy-dsec": "section", "sy-dkind": "kind" }[e.target.id]; if (!m) return; D.f[m] = e.target.value; repaintList(); });
  }
  window.ADEVR = { init(ctx, h) { X = ctx; H = h; }, view, wire, _test: { D, importPlan, inferKind, relKey, paint } };
})();
