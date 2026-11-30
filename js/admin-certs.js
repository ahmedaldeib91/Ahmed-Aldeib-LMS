/* قسم «الشهادات» في لوحة الإدارة: الشهادات الصادرة، إصدار شهادة (فردي/جماعي)، وإعدادات الشهادة لكل دورة. */
(function () {
  "use strict";
  let X = null;
  const M = { tab: "issued", certs: [], settings: {}, loaded: false, loading: false, f: { course: "all", status: "all", q: "" }, page: 1, cand: null, candCourse: "", sel: new Set(), setCourse: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const progs = () => (window.PROGRAMS || []).filter((p) => !p.soon || true);
  const pname = (id) => { const p = (window.PROGRAMS || []).find((x) => x.id === id); return p ? (p.name && p.name.ar) || p.code || id : id; };
  const user = (id) => (X.S.users || []).find((u) => u.id === id) || { id, email: "", full_name: "" };
  const uname = (u) => u.full_name || u.email || u.id;
  const prog = (id) => (window.PROGRAMS || []).find((x) => x.id === id) || { id, name: { ar: id } };
  const hoursOf = (id) => { const p = prog(id); return +p.hours > 0 ? +p.hours : (p.courses || []).reduce((a, c) => { const u = (window.COURSES || []).find((x) => x.id === c); return a + (u ? +u.hours || 0 : 0); }, 0) || null; };
  const fmt = (d) => (d ? new Date(d).toLocaleDateString("ar-u-nu-latn") : "—");

  async function load() {
    if (M.loading) return; M.loading = true;
    try {
      const [c, s] = await Promise.all([X.db.from("certificates").select("*").order("issued_at", { ascending: false }).range(0, 4999), X.db.from("certificate_settings").select("*")]);
      if (c.error) throw c.error; if (s.error) throw s.error;
      M.certs = c.data || []; M.settings = {}; (s.data || []).forEach((r) => (M.settings[r.course_id] = r)); M.loaded = true; M.err = "";
    } catch (e) { M.err = (e && e.message) || String(e); M.loaded = true; }
    M.loading = false; X.draw();
  }
  const filtered = () => M.certs.filter((c) => (M.f.course === "all" || c.course_id === M.f.course) && (M.f.status === "all" || c.status === M.f.status) && (!M.f.q || (c.holder_name + " " + user(c.user_id).email + " " + c.serial).toLowerCase().includes(M.f.q.toLowerCase())));

  /* ---------- عرض ---------- */
  function issuedTab() {
    const list = filtered(), per = 12, pages = Math.max(1, Math.ceil(list.length / per)); if (M.page > pages) M.page = pages; const sl = list.slice((M.page - 1) * per, M.page * per);
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
    return `<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-ct="tab" data-a="issue">${b("إصدار شهادة", "Issue certificate")}</button><button type="button" class="btn btn-line sm" data-ct="export">${b("تصدير CSV", "Export CSV")}</button></div>
      <div class="adm-filters"><input id="ct-q" type="search" placeholder="${b("بحث بالاسم أو البريد أو الرقم…", "Search name, email or serial…")}" value="${esc(M.f.q)}"><select id="ct-c">${opt("all", b("كل الدورات", "All courses"), M.f.course)}${progs().map((p) => opt(p.id, pname(p.id), M.f.course)).join("")}</select><select id="ct-s">${opt("all", b("كل الحالات", "All statuses"), M.f.status)}${opt("valid", b("سارية", "Valid"), M.f.status)}${opt("revoked", b("ملغاة", "Revoked"), M.f.status)}</select></div>
      <p><b>${N(list.length)}</b> ${b("شهادة", "certificates")} · ${b("سارية", "valid")}: <b>${N(list.filter((c) => c.status === "valid").length)}</b></p>
      ${sl.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الرقم", "Serial")}</th><th>${b("الاسم على الشهادة", "Name")}</th><th class="hide-m">${b("البريد", "Email")}</th><th>${b("الدورة", "Course")}</th><th class="hide-m">${b("التاريخ", "Date")}</th><th class="hide-m">${b("المصدر", "Source")}</th><th>${b("الحالة", "Status")}</th><th class="col-a"></th></tr></thead><tbody>${sl.map((c) => `<tr><td dir="ltr"><code>${esc(c.serial)}</code></td><td>${esc(c.holder_name)}</td><td class="hide-m" dir="ltr">${esc(user(c.user_id).email || "")}</td><td>${esc(pname(c.course_id))}</td><td class="hide-m">${fmt(c.issued_at)}</td><td class="hide-m">${c.source === "manual" ? b("يدوي", "Manual") : b("تلقائي", "Auto")}</td><td><span class="abadge ${c.status === "valid" ? "ss-active" : "ss-cancelled"}">${c.status === "valid" ? b("سارية", "Valid") : b("ملغاة", "Revoked")}</span></td>
        <td class="col-a"><button type="button" class="btn btn-line sm" data-ct="view" data-a="${c.id}">${b("عرض", "View")}</button> <button type="button" class="btn btn-line sm" data-ct="${c.status === "valid" ? "revoke" : "restore"}" data-a="${c.id}">${c.status === "valid" ? b("إلغاء", "Revoke") : b("استعادة", "Restore")}</button> <button type="button" class="btn btn-line sm danger" data-ct="del" data-a="${c.id}">${b("حذف", "Delete")}</button></td></tr>`).join("")}</tbody></table></div>
        <div class="adm-pg"><span>${N(list.length)}</span><div><button type="button" class="btn btn-line sm" data-ct="page" data-a="${M.page - 1}" ${M.page <= 1 ? "disabled" : ""}>${b("السابق", "Prev")}</button> <button type="button" class="btn btn-line sm" data-ct="page" data-a="${M.page + 1}" ${M.page >= pages ? "disabled" : ""}>${b("التالي", "Next")}</button></div></div>` : `<div class="adm-empty"><h3>${b("لا شهادات", "No certificates")}</h3><p>${b("تُسجَّل الشهادة تلقائيًا عندما يفتحها متدرب أكمل الدورة، أو أصدرها يدويًا من «إصدار شهادة».", "A certificate is recorded when a learner who completed the course opens it, or issue one manually.")}</p></div>`}`;
  }
  function issueTab() {
    const subs = (X.S.subs || []).filter((s) => s.status === "active"), opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
    const c = M.candCourse || (progs()[0] && progs()[0].id) || "";
    const cand = M.cand;
    return `<div class="dl-grid"><section class="dl-card"><h3>${b("إصدار لمتدرب", "Issue to one learner")}</h3>
      <label for="ci-c">${b("الدورة", "Course")}</label><select id="ci-c">${progs().map((p) => `<option value="${esc(p.id)}" ${c === p.id ? "selected" : ""}>${esc(pname(p.id))}</option>`).join("")}</select>
      <label for="ci-u">${b("المتدرب", "Learner")}</label><select id="ci-u"><option value="">—</option>${(X.S.users || []).filter((u) => u.role !== "admin").map((u) => opt(u.id, uname(u) + (u.email ? " — " + u.email : ""))).join("")}</select>
      <label for="ci-n">${b("الاسم على الشهادة (اتركه فارغًا لاسم الحساب)", "Name on certificate (empty = account name)")}</label><input id="ci-n" maxlength="120"><label for="ci-t">${b("ملاحظة (اختياري)", "Note (optional)")}</label><input id="ci-t" maxlength="300">
      <p id="ci-e" class="adm-err" role="alert"></p><button type="button" class="btn btn-gold sm" data-ct="issue1">${b("إصدار الشهادة", "Issue")}</button></section>
      <section class="dl-card"><h3>${b("إصدار جماعي للمستحقين", "Bulk issue to eligible learners")}</h3><p class="hint">${b("المشتركون بنشاط (بكج كامل) الذين لم تصدر لهم شهادة. يظهر من أكمل الدورة ومن لم يكملها؛ حدّد من تريد.", "Active full-package subscribers without a certificate. Select who to issue to.")}</p>
      <label for="cb-c">${b("الدورة", "Course")}</label><select id="cb-c">${progs().map((p) => `<option value="${esc(p.id)}" ${c === p.id ? "selected" : ""}>${esc(pname(p.id))}</option>`).join("")}</select><button type="button" class="btn btn-line sm" data-ct="cand">${b("عرض المرشّحين", "Show candidates")}</button>
      ${cand ? (cand.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th><input type="checkbox" data-ct="selall"></th><th>${b("المتدرب", "Learner")}</th><th>${b("أكمل الدروس", "Lessons done")}</th><th>${b("اختبارات المجالات", "Domain exams")}</th></tr></thead><tbody>${cand.map((r) => `<tr><td><input type="checkbox" data-ct="sel" data-a="${esc(r.user_id)}" ${M.sel.has(r.user_id) ? "checked" : ""}></td><td>${esc(r.full_name || r.email || r.user_id)}<small dir="ltr" style="display:block">${esc(r.email || "")}</small></td><td>${r.completed ? "✅" : "—"}</td><td>${r.domain_ok ? "✅" : "—"}</td></tr>`).join("")}</tbody></table></div><div class="adm-hbtns"><button type="button" class="btn btn-line sm" data-ct="selcomp">${b("تحديد من أكمل الدورة", "Select completed")}</button><button type="button" class="btn btn-gold sm" data-ct="issueN" ${M.sel.size ? "" : "disabled"}>${b("إصدار للمحدد", "Issue to selected")} (${N(M.sel.size)})</button></div>` : `<p class="hint">${b("لا مرشّحين.", "No candidates.")}</p>`) : ""}</section></div>`;
  }
  const FIELDS = [["title", "عنوان الشهادة", "Title"], ["intro_text", "نص المقدمة ({org} {name})", "Intro text"], ["completion_text", "نص الإتمام ({course})", "Completion text"], ["hours_text", "نص الساعات ({hours})", "Hours text"], ["org_name", "اسم الجهة المانحة", "Issuing organization"], ["signer_name", "اسم الموقّع", "Signer name"], ["signer_title", "صفة الموقّع", "Signer title"], ["footer_text", "نص أسفل الشهادة", "Footer text"]];
  function settingsTab() {
    const cid = M.setCourse || (progs()[0] && progs()[0].id) || "", st = window.CERTV.merge(M.settings[cid]), D = window.CERTV.DEF, chk = (id, l, on) => `<label class="chk"><input id="${id}" type="checkbox" ${on ? "checked" : ""}> ${l}</label>`;
    const sample = { holder_name: "اسم المتدرب", serial: "AD-2026-001000", issued_at: new Date().toISOString(), hours: hoursOf(cid), status: "valid" };
    return `<p class="hint">${b("إعدادات الشهادة لكل دورة. اترك النص فارغًا لاستخدام الافتراضي.", "Per-course certificate settings. Leave a text empty to use the default.")}</p><label for="cs-c">${b("الدورة", "Course")}</label><select id="cs-c">${progs().map((p) => `<option value="${esc(p.id)}" ${cid === p.id ? "selected" : ""}>${esc(pname(p.id))}</option>`).join("")}</select>
      <div class="dl-grid"><form id="cs-f" class="dl-card adm-dlgf" data-course="${esc(cid)}">${chk("cs-en", b("تفعيل الشهادة لهذه الدورة", "Certificates enabled for this course"), st.enabled)}${chk("cs-au", b("إصدار تلقائي عند إتمام المتدرب للدورة (وإلا تُصدَر يدويًا من الإدارة)", "Auto-issue when the learner completes the course (otherwise manual)"), st.auto_issue)}${chk("cs-rd", b("اشتراط اجتياز اختبارات المجالات", "Require passing the domain exams"), st.require_domain_exams)}${chk("cs-sh", b("إظهار عدد الساعات", "Show hours"), st.show_hours)}${chk("cs-ss", b("إظهار رقم الشهادة ورابط التحقق", "Show serial and verification link"), st.show_serial)}
        ${FIELDS.map(([k, ar, en]) => `<label for="cs-${k}">${b(ar, en)}</label>${k === "footer_text" ? `<textarea id="cs-${k}" rows="2" maxlength="400">${esc((M.settings[cid] || {})[k] || "")}</textarea>` : `<input id="cs-${k}" maxlength="200" placeholder="${esc(D[k] || "")}" value="${esc((M.settings[cid] || {})[k] || "")}">`}`).join("")}
        <p id="cs-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="submit" class="btn btn-gold sm">${b("حفظ الإعدادات", "Save settings")}</button></div></form>
        <div class="dl-card"><h3>${b("معاينة", "Preview")}</h3><div class="cert-wrap">${window.CERTV.html(sample, M.settings[cid], prog(cid))}</div></div></div>`;
  }
  function view() {
    if (!M.loaded && !M.loading) setTimeout(load, 0);
    const tabs = [["issued", "الشهادات الصادرة", "Issued"], ["issue", "إصدار شهادة", "Issue"], ["settings", "إعدادات الشهادات", "Settings"]];
    return `<div class="adm-head"><h1>${b("الشهادات", "Certificates")}</h1><p class="adm-sub">${b("إعداد الشهادة لكل دورة، وإصدارها للمشتركين، ومتابعة الصادر وإلغائه. للتحقق العام: #/verify/الرقم", "Set up the certificate per course, issue to subscribers, and manage issued ones. Public check: #/verify/SERIAL")}</p></div>
      <div class="adm-tabs" role="tablist">${tabs.map((t) => `<button type="button" role="tab" class="${M.tab === t[0] ? "on" : ""}" data-ct="tab" data-a="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div>
      <div class="kc-body">${!M.loaded ? `<div class="adm-load"><span class="spin"></span></div>` : M.err ? `<p class="adm-err">${esc(M.err)}</p><p class="hint">${b("إن ظهر خطأ جدول غير موجود فنفّذ ملف supabase/certificates.sql.", "If a table is missing, run supabase/certificates.sql.")}</p>` : M.tab === "issued" ? issuedTab() : M.tab === "issue" ? issueTab() : settingsTab()}</div>`;
  }

  /* ---------- عمليات ---------- */
  async function issueRows(rows) {
    const { error } = await X.db.from("certificates").insert(rows); if (error) throw error; await load();
  }
  const mk = (uid, cid, name, note) => ({ user_id: uid, course_id: cid, holder_name: name || uname(user(uid)), hours: hoursOf(cid), source: "manual", issued_by: X.C.user.id, notes: note || null });
  function preview(c) {
    const d = X.dialog(`<div class="adm-dlgf wide"><div class="no-print">${b("الرقم", "Serial")}: <code dir="ltr">${esc(c.serial)}</code></div><div class="cert-wrap" id="ct-prev">${window.CERTV.html(c, M.settings[c.course_id], prog(c.course_id))}</div><div class="adm-fa"><button type="button" class="btn btn-gold sm" data-p>${b("طباعة / حفظ PDF", "Print / Save PDF")}</button><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`); d.classList.add("wide");
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("[data-p]").onclick = () => { const box = document.createElement("div"); box.id = "adm-print"; box.className = "cert-print"; box.innerHTML = `<div class="wrap cert-page">${window.CERTV.html(c, M.settings[c.course_id], prog(c.course_id))}</div>`; document.body.appendChild(box); const done = () => { box.remove(); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); };
  }
  async function click(e, t) {
    const k = t.dataset.ct, a = t.dataset.a, c = M.certs.find((x) => x.id === a);
    try {
      if (k === "tab") { M.tab = a; X.draw(); }
      else if (k === "page") { M.page = +a; X.draw(); }
      else if (k === "view" && c) preview(c);
      else if (k === "revoke" && c) { const why = window.prompt(b("سبب الإلغاء (اختياري)", "Reason (optional)"), "") ; if (why === null) return; const { error } = await X.db.from("certificates").update({ status: "revoked", revoked_at: new Date().toISOString(), revoke_reason: why || null }).eq("id", a); if (error) throw error; await load(); X.toast(b("أُلغيت الشهادة.", "Revoked.")); }
      else if (k === "restore" && c) { const { error } = await X.db.from("certificates").update({ status: "valid", revoked_at: null, revoke_reason: null }).eq("id", a); if (error) throw error; await load(); X.toast(b("استُعيدت.", "Restored.")); }
      else if (k === "del" && c) { if (!(await X.confirmDlg(b("حذف الشهادة؟", "Delete certificate?"), b("تُحذف السجل نهائيًا وتتوقف عن التحقق. إن أردت إبطالها مع بقاء السجل فاستعمل «إلغاء».", "The record is deleted and no longer verifies. Use Revoke to keep the record."), b("حذف", "Delete"), true))) return; const { error } = await X.db.from("certificates").delete().eq("id", a); if (error) throw error; await load(); X.toast(b("حُذفت.", "Deleted.")); }
      else if (k === "export") { X.downloadCsv("certificates-" + new Date().toISOString().slice(0, 10) + ".csv", [[b("الرقم", "Serial"), b("الاسم", "Name"), b("البريد", "Email"), b("الدورة", "Course"), b("التاريخ", "Date"), b("المصدر", "Source"), b("الحالة", "Status")], ...filtered().map((r) => [r.serial, r.holder_name, user(r.user_id).email || "", pname(r.course_id), fmt(r.issued_at), r.source, r.status])]); }
      else if (k === "issue1") { const cid = document.querySelector("#ci-c").value, uid = document.querySelector("#ci-u").value, er = document.querySelector("#ci-e"); er.textContent = ""; if (!uid) { er.textContent = b("اختر المتدرب.", "Choose a learner."); return; } if (M.certs.some((x) => x.user_id === uid && x.course_id === cid)) { er.textContent = b("لهذا المتدرب شهادة لهذه الدورة بالفعل.", "This learner already has a certificate for this course."); return; } await issueRows([mk(uid, cid, document.querySelector("#ci-n").value.trim(), document.querySelector("#ci-t").value.trim())]); X.toast(b("أُصدرت الشهادة.", "Issued.")); M.tab = "issued"; X.draw(); }
      else if (k === "cand") { const cid = document.querySelector("#cb-c").value; M.candCourse = cid; const { data, error } = await X.db.rpc("admin_certificate_candidates", { p_course: cid }); if (error) throw error; M.cand = data || []; M.sel = new Set(); X.draw(); }
      else if (k === "sel") { t.checked ? M.sel.add(a) : M.sel.delete(a); X.draw(); }
      else if (k === "selall") { (M.cand || []).forEach((r) => (t.checked ? M.sel.add(r.user_id) : M.sel.delete(r.user_id))); X.draw(); }
      else if (k === "selcomp") { (M.cand || []).filter((r) => r.completed).forEach((r) => M.sel.add(r.user_id)); X.draw(); }
      else if (k === "issueN") { if (!(await X.confirmDlg(b("إصدار شهادات جماعي؟", "Bulk issue?"), N(M.sel.size) + b(" شهادة ستُصدر للمحدَّدين.", " certificates will be issued."), b("إصدار", "Issue")))) return; const rows = [...M.sel].map((uid) => mk(uid, M.candCourse)); await issueRows(rows); M.cand = null; M.sel = new Set(); M.tab = "issued"; X.toast(N(rows.length) + b(" شهادة أُصدرت.", " issued.")); X.draw(); }
    } catch (x) { X.toast((x && x.message) || String(x), true); }
  }
  function change(e) {
    const el = e.target;
    if (el.id === "ct-c") { M.f.course = el.value; M.page = 1; X.draw(); return true; } if (el.id === "ct-s") { M.f.status = el.value; M.page = 1; X.draw(); return true; }
    if (el.id === "cs-c") { M.setCourse = el.value; X.draw(); return true; } if (el.id === "ci-c") { M.candCourse = el.value; return true; }
    return false;
  }
  async function submit(e) {
    if (e.target.id !== "cs-f") return false; e.preventDefault(); const f = e.target, g = (id) => (f.querySelector("#" + id).value || "").trim(), ck = (id) => f.querySelector("#" + id).checked, row = { course_id: f.dataset.course, enabled: ck("cs-en"), auto_issue: ck("cs-au"), require_domain_exams: ck("cs-rd"), show_hours: ck("cs-sh"), show_serial: ck("cs-ss"), updated_at: new Date().toISOString() };
    FIELDS.forEach(([k]) => (row[k] = g("cs-" + k) || null));
    const { data, error } = await X.db.from("certificate_settings").upsert(row).select().single(); if (error) { f.querySelector("#cs-e").textContent = error.message; return true; } M.settings[row.course_id] = data; X.toast(b("حُفظت إعدادات الشهادة.", "Certificate settings saved.")); X.draw(); return true;
  }
  function wire(root) {
    const el = root.querySelector(".adm-main") || root;
    el.onclick = (e) => { const t = e.target.closest("[data-ct]"); if (t && t.tagName !== "INPUT" && t.tagName !== "SELECT") click(e, t); };
    el.onchange = (e) => { if (e.target.dataset && (e.target.dataset.ct === "sel" || e.target.dataset.ct === "selall")) return click(e, e.target); change(e); };
    el.oninput = (e) => { if (e.target.id === "ct-q") { M.f.q = e.target.value; M.page = 1; const p = e.target.selectionStart; X.draw(); const i = root.querySelector("#ct-q"); if (i) { i.focus(); i.setSelectionRange(p, p); } } };
    el.onsubmit = submit;
  }
  window.ACERT = { init(ctx) { X = ctx; }, view, wire, count: () => M.certs.length, reset: () => { M.loaded = false; } };
})();
