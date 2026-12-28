/* تبويب «الشهادات» داخل كل دورة في لوحة الإدارة: الشهادات الصادرة، إصدار شهادة (فردي/جماعي)، وإعدادات تصميم الشهادة لكل دورة (ألوان ونصوص وشعار وختم وتواقيع). */
(function () {
  "use strict";
  let X = null;
  const M = { course: "", inbox: [], inboxErr: "", how: "company", tab: "inbox", elig: null, eligLoading: false, eligCourse: "all", certs: [], settings: {}, loaded: false, loading: false, f: { course: "all", status: "all", q: "", src: "all", from: "", to: "", sort: "new", group: false }, page: 1, cand: null, candCourse: "", sel: new Set(), setCourse: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const progs = () => window.PROGRAMS || [];
  const pname = (id) => { const p = progs().find((x) => x.id === id); return p ? (p.name && p.name.ar) || p.code || id : id; };
  const user = (id) => (X.S.users || []).find((u) => u.id === id) || { id, email: "", full_name: "" };
  const uname = (u) => u.full_name || u.email || u.id;
  const prog = (id) => progs().find((x) => x.id === id) || { id, name: { ar: id } };
  const hoursOf = (id) => { const p = prog(id); return +p.hours > 0 ? +p.hours : (p.courses || []).reduce((a, c) => { const u = (window.COURSES || []).find((x) => x.id === c); return a + (u ? +u.hours || 0 : 0); }, 0) || null; };
  const fmt = (d) => (d ? new Date(d).toLocaleDateString("ar-u-nu-latn") : "—");
  const cno = (c) => c.serial || (c.cert_no != null ? String(c.cert_no).padStart(3, "0") : "—");

  const dlv = (c) => (c.pdf_sent_at || c.delivery === "pdf" ? "pdf" : c.source === "auto" ? "auto" : "manual");
  const dlvLabel = (c) => { if (/\/external-/.test(c.pdf_path || "")) return b("ملف الشركة", "Company file") + (c.pdf_sent_at ? " · " + b("أُرسل", "sent") + " " + fmt(c.pdf_sent_at) : ""); const k = dlv(c); return k === "pdf" ? (c.pdf_sent_at ? b("PDF جاهز مُرسل", "Ready PDF sent") + " · " + fmt(c.pdf_sent_at) : b("PDF — لم يُرسل بعد", "PDF — not sent yet")) : k === "auto" ? b("من المنصة تلقائيًا", "Platform, automatic") : b("من المنصة (بقرار المدير)", "Platform (admin decision)"); };
  async function loadElig() {
    if (M.eligLoading) return; M.eligLoading = true; M.eligErr = "";
    try {
      const rows = [], cid = M.course;
      for (const p of [prog(cid)]) {
        const st = M.settings[p.id] || {}; if (st.enabled === false) continue;
        const { data, error } = await X.db.rpc("admin_certificate_candidates", { p_course: p.id }); if (error) throw error;
        (data || []).forEach((r) => { if (r.completed && (!st.require_domain_exams || r.domain_ok)) rows.push(Object.assign({ course_id: p.id }, r)); });
      }
      M.elig = cid === M.course ? rows : null;
    } catch (e) { M.eligErr = (e && e.message) || String(e); M.elig = []; }
    M.eligLoading = false; X.draw();
  }
  async function load() {
    if (M.loading) return; M.loading = true;
    try {
      const [c, s, k] = await Promise.all([X.db.from("certificates").select("*").order("issued_at", { ascending: false }).range(0, 4999), X.db.from("certificate_settings").select("*"), X.db.from("company_certificates").select("*").order("received_at", { ascending: false }).range(0, 4999)]);
      if (c.error) throw c.error; if (s.error) throw s.error;
      M.inbox = k.data || []; M.inboxErr = k.error ? k.error.message : "";
      M.certs = c.data || []; M.settings = {}; (s.data || []).forEach((r) => (M.settings[r.course_id] = r)); M.loaded = true; M.err = "";
    } catch (e) { M.err = (e && e.message) || String(e); M.loaded = true; }
    M.loading = false; X.draw();
  }
  const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
  const filtered = () => {
    const q = (M.f.q || "").trim().toLowerCase();
    const l = M.certs.filter((c) => c.course_id === M.course && (M.f.status === "all" || c.status === M.f.status) && (M.f.src === "all" || dlv(c) === M.f.src) && (!M.f.from || day(c.issued_at) >= M.f.from) && (!M.f.to || day(c.issued_at) <= M.f.to) && (!q || (c.holder_name + " " + user(c.user_id).email + " " + c.serial + " " + cno(c) + " " + pname(c.course_id)).toLowerCase().includes(q)));
    const by = { new: (a, c) => new Date(c.issued_at) - new Date(a.issued_at), old: (a, c) => new Date(a.issued_at) - new Date(c.issued_at), no: (a, c) => String(cno(a)).localeCompare(String(cno(c)), "en", { numeric: true }), name: (a, c) => String(a.holder_name || "").localeCompare(String(c.holder_name || ""), "en") }[M.f.sort] || (() => 0);
    return l.sort((a, c) => (M.f.group ? pname(a.course_id).localeCompare(pname(c.course_id), "ar") : 0) || by(a, c));
  };
  const vlink = (c) => location.href.split("#")[0] + "#/verify/" + encodeURIComponent(c.serial);

  /* ---------- الواردة من الشركة ----------
     رقم الشهادة وتاريخها من الشركة؛ المدير يختار حساب المتدرب ثم: إرسال مباشر، أو تصل بعد إكمال كل الدروس. */
  const INST = { received: ["جديدة", "New", "ss-pending"], waiting: ["تنتظر إكمال الدروس", "Waiting for lessons", "ss-pending"], sent: ["أُرسلت", "Sent", "ss-active"] };
  const learners = (cur) => (X.S.users || []).filter((u) => u.role !== "admin").map((u) => `<option value="${esc(u.id)}" ${cur === u.id ? "selected" : ""}>${esc(uname(u) + (u.email ? " — " + u.email : ""))}</option>`).join("");
  function inboxTab() {
    if (M.inboxErr) return `<p class="adm-err">${esc(M.inboxErr)}</p>`;
    const rows = M.inbox.filter((r) => r.course_id === M.course);
    if (!rows.length) return `<div class="adm-empty"><h3>${b("لم تصل شهادات بعد", "No certificates yet")}</h3><p>${b("كل شهادة ترسلها الشركة لهذه الدورة تظهر هنا ويصلك بها إشعار.", "Certificates the company sends for this course appear here.")}</p></div>`;
    return `<p class="hint">${b("اختر لكل شهادة: «إرسال الآن» تظهر للمتدرب وتصل بريده فورًا، أو «بعد إكمال الدروس» تصله تلقائيًا عند آخر درس.", "Send now, or deliver automatically once all lessons are complete.")}</p><div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("رقم الشهادة", "Certificate no.")}</th><th>${b("المتدرب كما أرسلته الشركة", "Trainee (company)")}</th><th class="hide-m">${b("تاريخ الإصدار", "Issued")}</th><th>${b("حساب المتدرب", "Account")}</th><th>${b("الحالة", "Status")}</th><th class="col-a"></th></tr></thead><tbody>${rows.map((r) => { const st = INST[r.status] || INST.received, done = r.status === "sent"; return `<tr data-kc="${esc(r.id)}"><td dir="ltr"><b>${esc(r.cert_no)}</b></td><td>${esc(r.trainee_name)}<small dir="ltr" style="display:block">${esc(r.trainee_ref)}</small></td><td class="hide-m">${fmt(r.issued_on)}</td><td>${done ? esc(uname(user(r.user_id))) : `<select class="kc-u" aria-label="${b("حساب المتدرب", "Account")}"><option value="">${b("— اختر الحساب —", "— choose —")}</option>${learners(r.user_id)}</select>`}</td><td><span class="abadge ${st[2]}">${b(st[0], st[1])}</span></td><td class="col-a"><button type="button" class="btn btn-line sm" data-ct="kcview" data-a="${esc(r.id)}">${b("عرض الملف", "View file")}</button>${done ? "" : ` <button type="button" class="btn btn-gold sm" data-ct="kcnow" data-a="${esc(r.id)}">${b("إرسال الآن", "Send now")}</button>${r.status === "waiting" ? "" : ` <button type="button" class="btn btn-line sm" data-ct="kcwait" data-a="${esc(r.id)}">${b("بعد إكمال الدروس", "After lessons")}</button>`} <button type="button" class="btn btn-line sm danger" data-ct="kcdel" data-a="${esc(r.id)}">${b("حذف", "Delete")}</button>`}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  async function companyAct(k, t) {
    const r = M.inbox.find((x) => x.id === t.dataset.a); if (!r) return;
    if (k === "kcview") return openStored({ pdf_path: r.pdf_path, serial: r.cert_no }, false);
    if (k === "kcdel") {
      if (!(await X.confirmDlg(b("حذف الشهادة الواردة؟", "Delete?"), esc(r.trainee_name + " — " + r.cert_no), b("حذف", "Delete"), true))) return;
      const d = await X.db.from("company_certificates").delete().eq("id", r.id); if (d.error) throw d.error;
      await X.db.storage.from("cert-pdfs").remove([r.pdf_path]); await load(); return X.toast(b("حُذفت.", "Deleted."));
    }
    const uid = t.closest("tr").querySelector(".kc-u").value, now = k === "kcnow";
    if (!uid) return X.toast(b("اختر حساب المتدرب أولًا.", "Choose the account first."), true);
    if (!(await X.confirmDlg(now ? b("إرسال الشهادة الآن؟", "Send now?") : b("إرسالها بعد إكمال الدروس؟", "Send after lessons?"), esc((user(uid).email || uname(user(uid))) + " — " + r.cert_no), now ? b("إرسال", "Send") : b("تأكيد", "Confirm")))) return;
    t.disabled = true;
    const q = await X.db.rpc("admin_release_company_certificate", { p_id: r.id, p_user: uid, p_mode: now ? "now" : "after_lessons", p_received_at: r.received_at }); if (q.error) { t.disabled = false; throw q.error; }
    let msg = b("ستصله تلقائيًا عند إكمال كل الدروس.", "It will be delivered when all lessons are done."), bad = false;
    if (q.data.status === "sent") {
      try { await emailPdf({ id: q.data.certificate_id, course_id: r.course_id }); msg = b("وصلت الشهادة إلى المتدرب وأُرسلت إلى بريده.", "Delivered and emailed."); }
      catch (er) { msg = b("ظهرت في حساب المتدرب لكن تعذّر البريد: ", "Delivered, but the email failed: ") + ((er && er.message) || er); bad = true; }
    }
    await load(); X.toast(msg, bad);
  }

  /* ---------- الشهادات الصادرة ---------- */
  function issuedTab() {
    const list = filtered(), per = 12, pages = Math.max(1, Math.ceil(list.length / per)); if (M.page > pages) M.page = pages; const sl = list.slice((M.page - 1) * per, M.page * per);
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
    return `<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-line sm" data-ct="export">${X.ic("download", 16)} ${b("تصدير CSV", "Export CSV")}</button></div>
      <div class="ct-tools"><label class="adm-search">${X.ic("search", 18)}<input id="ct-q" type="search" placeholder="${b("بحث بالاسم أو البريد أو رقم الشهادة أو الدورة…", "Search name, email, number or course…")}" value="${esc(M.f.q)}"></label><select id="ct-s" aria-label="${b("الحالة", "Status")}">${opt("all", b("كل الحالات", "All statuses"), M.f.status)}${opt("valid", b("سارية", "Valid"), M.f.status)}${opt("revoked", b("ملغاة", "Revoked"), M.f.status)}</select><select id="ct-src" aria-label="${b("المصدر", "Source")}">${opt("all", b("كل طرق التسليم", "All delivery"), M.f.src)}${opt("auto", b("من المنصة تلقائيًا", "Platform, automatic"), M.f.src)}${opt("manual", b("من المنصة (بقرار المدير)", "Platform (admin)"), M.f.src)}${opt("pdf", b("PDF جاهز مُرسل", "Ready PDF"), M.f.src)}</select><select id="ct-o" aria-label="${b("الترتيب", "Sort")}">${opt("new", b("الأحدث أولًا", "Newest first"), M.f.sort)}${opt("old", b("الأقدم أولًا", "Oldest first"), M.f.sort)}${opt("no", b("حسب الرقم", "By number"), M.f.sort)}${opt("name", b("حسب الاسم", "By name"), M.f.sort)}</select></div>
      <div class="ct-tools"><label class="ct-dt">${b("من تاريخ", "From")} <input id="ct-f" type="date" value="${esc(M.f.from)}"></label><label class="ct-dt">${b("إلى تاريخ", "To")} <input id="ct-t" type="date" value="${esc(M.f.to)}"></label><button type="button" class="btn btn-line sm" data-ct="clearf">${b("مسح التصفية", "Clear filters")}</button></div>
      <p><b>${N(list.length)}</b> ${b("شهادة", "certificates")} · ${b("سارية", "valid")}: <b>${N(list.filter((c) => c.status === "valid").length)}</b> · ${b("ملغاة", "revoked")}: <b>${N(list.filter((c) => c.status !== "valid").length)}</b> · ${b("من المنصة", "platform")}: <b>${N(list.filter((c) => dlv(c) !== "pdf").length)}</b> · ${b("PDF مُرسل", "PDF sent")}: <b>${N(list.filter((c) => dlv(c) === "pdf").length)}</b></p>
      ${sl.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الرقم", "No.")}</th><th>${b("الاسم على الشهادة", "Name")}</th><th class="hide-m">${b("البريد", "Email")}</th><th>${b("الدورة", "Course")}</th><th class="hide-m">${b("تاريخ الإصدار", "Issue date")}</th><th class="hide-m">${b("الساعات", "Hours")}</th><th class="hide-m">${b("طريقة التسليم", "Delivery")}</th><th>${b("الحالة", "Status")}</th><th class="col-a"></th></tr></thead><tbody>${sl.map((c, i) => (M.f.group && (i === 0 || sl[i - 1].course_id !== c.course_id) ? `<tr class="ct-gh"><td colspan="9"><b>${esc(pname(c.course_id))}</b> · ${N(list.filter((x) => x.course_id === c.course_id).length)}</td></tr>` : "") + `<tr><td dir="ltr"><b>${esc(cno(c))}</b></td><td>${esc(c.holder_name)}</td><td class="hide-m" dir="ltr">${esc(user(c.user_id).email || "")}</td><td><span class="ct-tag" style="border-inline-start:6px solid ${esc(window.CERTV.colorOf(c.course_id, M.settings[c.course_id]))}">${esc(pname(c.course_id))}</span></td><td class="hide-m">${fmt(c.issued_at)}</td><td class="hide-m">${c.hours ? N(c.hours) : "—"}</td><td class="hide-m"><span class="ct-dl ${dlv(c)}">${dlvLabel(c)}</span></td><td><span class="abadge ${c.status === "valid" ? "ss-active" : "ss-cancelled"}">${c.status === "valid" ? b("سارية", "Valid") : b("ملغاة", "Revoked")}</span></td>
        <td class="col-a"><button type="button" class="btn btn-line sm" data-ct="view" data-a="${c.id}">${b("عرض", "View")}</button> <button type="button" class="btn btn-line sm" data-ct="copy" data-a="${c.id}">${b("نسخ رابط التحقق", "Copy verify link")}</button> ${c.status === "valid" ? `<button type="button" class="btn btn-line sm" data-ct="pdfdl" data-a="${c.id}">${b("تنزيل PDF", "Download PDF")}</button> <button type="button" class="btn btn-gold sm" data-ct="pdfsend" data-a="${c.id}">${c.pdf_sent_at ? b("إعادة إرسال PDF", "Resend PDF") : b("إرسال PDF للمتدرب", "Send PDF to learner")}</button>${c.pdf_sent_at ? `<small class="hint" style="display:block">${b("أُرسلت", "Sent")}: ${fmt(c.pdf_sent_at)}</small>` : ""}` : ""} <button type="button" class="btn btn-line sm" data-ct="edit" data-a="${c.id}">${b("تعديل التفاصيل", "Edit details")}</button> <button type="button" class="btn btn-line sm" data-ct="${c.status === "valid" ? "revoke" : "restore"}" data-a="${c.id}">${c.status === "valid" ? b("إلغاء", "Revoke") : b("استعادة", "Restore")}</button> <button type="button" class="btn btn-line sm danger" data-ct="del" data-a="${c.id}">${b("حذف", "Delete")}</button></td></tr>`).join("")}</tbody></table></div>
        <div class="adm-pg"><span>${N(list.length)}</span><div><button type="button" class="btn btn-line sm" data-ct="page" data-a="${M.page - 1}" ${M.page <= 1 ? "disabled" : ""}>${b("السابق", "Prev")}</button> <button type="button" class="btn btn-line sm" data-ct="page" data-a="${M.page + 1}" ${M.page >= pages ? "disabled" : ""}>${b("التالي", "Next")}</button></div></div>` : `<div class="adm-empty"><h3>${b("لا شهادات", "No certificates")}</h3><p>${b("تُسجَّل الشهادة تلقائيًا عندما يفتحها متدرب أكمل الدورة، أو أصدرها يدويًا من «إصدار شهادة».", "A certificate is recorded when a learner who completed the course opens it, or issue one manually.")}</p></div>`}`;
  }

  /* ---------- المستحقون للشهادة ---------- */
  function eligTab() {
    if (M.elig === null) { setTimeout(loadElig, 0); return `<div class="adm-load"><span class="spin"></span></div>`; }
    if (M.eligErr) return `<p class="adm-err">${esc(M.eligErr)}</p>`;
    const rows = M.elig.filter((r) => r.course_id === M.course);
    return `<p class="hint">${b("متدربون أكملوا الدورة (وبكج كامل فعّال) ولم تصدر لهم شهادة بعد. لا تُصدر الشهادة تلقائيًا: قرّر لكل متدرب إن كنت تصدرها من المنصة (تظهر في لوحته مع إشعار) أم ترسلها له PDF جاهزًا بالبريد.", "Learners who completed the course and have no certificate yet. Nothing is issued automatically: choose per learner to issue from the platform or send a ready PDF by email.")}</p>
      <div class="ct-tools"><button type="button" class="btn btn-line sm" data-ct="eligrefresh">${b("تحديث القائمة", "Refresh")}</button></div>
      ${rows.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المتدرب", "Learner")}</th><th>${b("الدورة", "Course")}</th><th>${b("الاسم على الشهادة (بالإنجليزية)", "Name on certificate (English)")}</th><th class="col-a"></th></tr></thead><tbody>${rows.map((r) => `<tr data-eu="${esc(r.user_id)}" data-ec="${esc(r.course_id)}"><td>${esc(r.full_name || r.email || r.user_id)}<small dir="ltr" style="display:block">${esc(r.email || "")}</small></td><td><span class="ct-tag" style="border-inline-start:6px solid ${esc(window.CERTV.colorOf(r.course_id, M.settings[r.course_id]))}">${esc(pname(r.course_id))}</span></td><td><input type="text" class="ce-name" maxlength="120" dir="ltr" value="${esc(r.full_name || "")}" aria-label="${b("الاسم على الشهادة", "Name on certificate")}"></td><td class="col-a"><button type="button" class="btn btn-gold sm" data-ct="eligissue" data-a="${esc(r.user_id)}">${b("إصدار من المنصة", "Issue on platform")}</button> <button type="button" class="btn btn-line sm" data-ct="eligpdf" data-a="${esc(r.user_id)}">${b("إرسال PDF جاهز", "Send ready PDF")}</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="adm-empty"><h3>${b("لا مستحقين حاليًا", "No eligible learners")}</h3><p>${b("سيظهر هنا كل متدرب يكمل دورته ولم تصدر له شهادة.", "Learners who finish a course will appear here.")}</p></div>`}`;
  }

  /* ---------- شهادة من الشركة (ملف PDF أو صورة) ----------
     تُحفظ في حاوية cert-pdfs باسم <user_id>/external-<serial>.pdf؛ البادئة external- تميّزها فلا يُولَّد فوقها تصميم المنصة. الصورة تُحوَّل إلى PDF في المتصفح. */
  const isExt = (c) => /\/external-[^/]*\.pdf$/i.test((c && c.pdf_path) || "");
  const MAXB = 3 * 1024 * 1024;
  const loadPdfLib = () => (window.PDFLib ? Promise.resolve(window.PDFLib) : new Promise((ok, no) => { const s = document.createElement("script"); s.src = "js/vendor/pdf-lib.min.js?v=1"; s.onload = () => ok(window.PDFLib); s.onerror = () => no(new Error("pdf-lib")); document.head.appendChild(s); }));
  async function fileToPdf(file) {
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...head) === "%PDF-") {
      if (file.size > MAXB) throw new Error(b("ملف PDF أكبر من 3 ميغابايت؛ صغّره ثم أعد الرفع.", "The PDF is larger than 3 MB."));
      if (file.size < 1000) throw new Error(b("ملف PDF تالف أو فارغ.", "The PDF looks empty."));
      return new Uint8Array(await file.arrayBuffer());
    }
    if (!/^image\//.test(file.type)) throw new Error(b("اختر ملف PDF أو صورة (JPG أو PNG).", "Choose a PDF or an image."));
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(b("تعذّر قراءة الصورة؛ احفظها JPG أو PNG.", "Could not read the image."))); i.src = url; });
      const k = Math.min(1, 2480 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement("canvas");
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      const P = await loadPdfLib(), sc = 842 / Math.max(cv.width, cv.height);
      for (const q of [0.92, 0.82, 0.7, 0.55]) {
        const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", q)), doc = await P.PDFDocument.create(), jpg = await doc.embedJpg(await blob.arrayBuffer());
        doc.addPage([cv.width * sc, cv.height * sc]).drawImage(jpg, { x: 0, y: 0, width: cv.width * sc, height: cv.height * sc });
        const out = await doc.save(); if (out.length <= MAXB) return out;
      }
      throw new Error(b("الصورة كبيرة جدًا.", "The image is too large."));
    } finally { URL.revokeObjectURL(url); }
  }
  const emailPdf = (c) => window.ASYS.H.edge("certificate-send", { certificate_id: c.id, course_title: pname(c.course_id) });
  async function storedUrl(c, download) { const r = await X.db.storage.from("cert-pdfs").createSignedUrl(c.pdf_path, 120, download ? { download: "Certificate-" + c.serial + ".pdf" } : undefined); if (r.error || !r.data) throw r.error || new Error("x"); return r.data.signedUrl; }
  async function openStored(c, download) { const a = document.createElement("a"); a.href = await storedUrl(c, download); if (!download) a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); }
  async function uploadExternal(btn) {
    const v = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ""; }, err = document.getElementById("cx-e"); err.textContent = "";
    const cid = v("cx-c"), uid = v("cx-u"), file = document.getElementById("cx-f").files[0], mail = document.getElementById("cx-m").checked;
    if (!uid) { err.textContent = b("اختر المتدرب.", "Choose the learner."); return; }
    if (!file) { err.textContent = b("اختر ملف الشهادة.", "Choose the certificate file."); return; }
    const name = v("cx-n"), serial = v("cx-s"), date = v("cx-d");
    if (!name || !serial || !date) { err.textContent = b("اكتب الاسم ورقم الشهادة وتاريخ الإصدار كما وردت من الشركة.", "Enter the name, number and issue date as printed."); return; }
    const u = user(uid), label = btn.textContent; btn.disabled = true;
    try {
      btn.textContent = b("جارٍ تجهيز الملف…", "Preparing…"); const bytes = await fileToPdf(file);
      const q = await X.db.from("certificates").select("*").eq("user_id", uid).eq("course_id", cid).maybeSingle(); if (q.error) throw q.error;
      let c = q.data;
      if (c && c.status !== "valid") throw new Error(b("لهذا المتدرب شهادة ملغاة في هذه الدورة؛ استعدها أولًا من «الشهادات الصادرة».", "This learner has a revoked certificate for the course; restore it first."));
      /* رقم الشهادة فريد: لا يُسجَّل رقم الشركة لمتدربين */
      const d = await X.db.from("certificates").select("id,user_id,course_id").ilike("serial", serial.replace(/[\\%_]/g, "\\$&")); if (d.error) throw d.error;
      if ((d.data || []).some((x) => !c || x.id !== c.id)) throw new Error(b("رقم الشهادة هذا مسجّل لشهادة أخرى.", "This certificate number is already used."));
      const who = (u.email || uname(u)) + " — " + pname(cid) + " — " + serial;
      if (!(await X.confirmDlg(c ? b("استبدال ملف الشهادة؟", "Replace the certificate file?") : b("رفع شهادة الشركة؟", "Upload the company certificate?"), esc(who) + (c ? b(" لديه شهادة بالفعل؛ سيحل هذا الملف وبياناته محلها.", " already has a certificate; this file and details replace it.") : b(" — يظهر الملف في حسابه", " — the file appears in their account")) + (mail ? b(" ويُرسل إلى بريده.", " and is emailed to them.") : "."), c ? b("استبدال", "Replace") : b("رفع", "Upload")))) { btn.disabled = false; btn.textContent = label; return; }
      if (!c) {
        const row = mk(uid, cid, name, "", date); row.delivery = "pdf"; row.serial = serial;
        const ins = await X.db.from("certificates").insert(row).select().single(); if (ins.error) throw ins.error; c = ins.data;
      }
      btn.textContent = b("جارٍ الرفع…", "Uploading…");
      const path = c.user_id + "/external-" + serial.replace(/[^A-Za-z0-9._-]/g, "_") + ".pdf";
      const up = await X.db.storage.from("cert-pdfs").upload(path, new Blob([bytes], { type: "application/pdf" }), { upsert: true, contentType: "application/pdf" }); if (up.error) throw up.error;
      const u2 = await X.db.from("certificates").update({ pdf_path: path, delivery: "pdf", pdf_sent_at: null, serial, holder_name: name, issued_at: new Date(date + "T12:00:00").toISOString() }).eq("id", c.id); if (u2.error) throw u2.error;
      let msg = b("رُفعت الشهادة وتظهر الآن في حساب المتدرب.", "Uploaded; it now appears in the learner's account."), bad = false;
      if (mail) { btn.textContent = b("جارٍ الإرسال…", "Sending…"); try { const j = await emailPdf({ ...c, pdf_path: path }); msg = b("رُفعت الشهادة وأُرسلت إلى ", "Uploaded and sent to ") + (j && j.to ? j.to : ""); } catch (er) { msg = b("رُفعت الشهادة لكن تعذّر إرسال البريد: ", "Uploaded, but the email failed: ") + ((er && er.message) || er); bad = true; } }
      X.toast(msg, bad); await load();
    } catch (er) { const t = document.getElementById("cx-e"); if (t) t.textContent = (er && er.message) || String(er); btn.disabled = false; btn.textContent = label; }
  }

  /* ---------- إصدار ---------- */
  function issueTab() {
    const c = M.course, cand = M.cand, today = new Date().toISOString().slice(0, 10);
    const how = M.how || "platform";
    const pick = (k, n, t, d) => `<button type="button" role="radio" aria-checked="${how === k}" class="ct-how ${how === k ? "on" : ""}" data-ct="how" data-a="${k}"><b>${n}</b><span><strong>${t}</strong><small>${d}</small></span></button>`;
    const bar = ""; /* الإصدار من المنصة متوقف */
    const hidden = `<div class="ct-hows" role="radiogroup">${pick("platform", "1", b("إصدار من المنصة", "Issue from the platform"), b("المنصة تنشئ الشهادة بتصميمك ورقمها", "The platform creates it with your design and number"))}${pick("company", "2", b("شهادة من الشركة", "Issued by the company"), b("الشركة تصدرها وترسلها إليك، وأنت ترسلها للمتدرب", "The company sends it to you; you send it to the learner"))}</div>`;
    if (how === "company") return bar + `<div class="ct-grid two">      <section class="ct-card" style="grid-column:1/-1"><h3>${b("رفع شهادة من الشركة (PDF أو صورة)", "Upload a company certificate (PDF or image)")}</h3><p class="hint">${b("للشهادة التي تصلك جاهزة من الشركة: تُرفع لحساب المتدرب ويُنزّلها من لوحته، ولا يظهر له تصميم المنصة. إن كانت له شهادة في الدورة استُبدل ملفها. الحد 3 ميغابايت.", "For a certificate you received from the company: it goes to the learner's account. Limit 3 MB.")}</p>
      <input type="hidden" id="cx-c" value="${esc(c)}">
      <label for="cx-u">${b("المتدرب", "Learner")}</label><select id="cx-u"><option value="">—</option>${(X.S.users || []).filter((u) => u.role !== "admin").map((u) => `<option value="${esc(u.id)}">${esc(uname(u) + (u.email ? " — " + u.email : ""))}</option>`).join("")}</select>
      <label for="cx-f">${b("ملف الشهادة (PDF أو صورة)", "Certificate file")}</label><input id="cx-f" type="file" accept="application/pdf,image/jpeg,image/png,image/webp">
      <label for="cx-n">${b("اسم المتدرب كما في شهادة الشركة", "Name as printed by the company")}</label><input id="cx-n" type="text" maxlength="120" dir="auto" required>
      <label for="cx-s">${b("رقم الشهادة كما في شهادة الشركة", "Company certificate number")}</label><input id="cx-s" type="text" maxlength="60" dir="ltr" required>
      <label for="cx-d">${b("تاريخ الإصدار كما في شهادة الشركة", "Issue date as printed")}</label><input id="cx-d" type="date" required>
      <label class="ct-chk"><input id="cx-m" type="checkbox" checked> <span>${b("أرسلها أيضًا إلى بريد المتدرب مع إشعار", "Also email it to the learner with a notification")}</span></label>
      <p id="cx-e" class="adm-err" role="alert"></p><button type="button" class="btn btn-gold sm" data-ct="extup">${b("رفع الشهادة", "Upload")}</button></section></div>`;
    return bar + `<div class="ct-grid two"><section class="ct-card"><h3>${b("إصدار لمتدرب", "Issue to one learner")}</h3><p class="hint">${b("الشهادة بالإنجليزية؛ اكتب الاسم بالحروف اللاتينية كما يجب أن يظهر عليها.", "The certificate is in English; type the name in Latin letters as it should appear.")}</p>
      <input type="hidden" id="ci-c" value="${esc(c)}">
      <label for="ci-u">${b("المتدرب", "Learner")}</label><select id="ci-u"><option value="">—</option>${(X.S.users || []).filter((u) => u.role !== "admin").map((u) => `<option value="${esc(u.id)}">${esc(uname(u) + (u.email ? " — " + u.email : ""))}</option>`).join("")}</select>
      <label for="ci-n">${b("الاسم على الشهادة (اتركه فارغًا لاسم الحساب)", "Name on certificate (empty = account name)")}</label><input id="ci-n" type="text" maxlength="120" dir="ltr" placeholder="ABDULLAH MOHAMED ALI">
      <label for="ci-d">${b("تاريخ الإصدار", "Issue date")}</label><input id="ci-d" type="date" value="${today}"><p class="hint">${b("رقم الشهادة تلقائي بالصيغة AD-رمز الدورة-001 ويتسلسل لكل دورة (مثل AD-PMP-001 ثم AD-PMP-002).", "The certificate number is automatic: AD-COURSECODE-001, sequential per course.")}</p>
      <label for="ci-t">${b("ملاحظة داخلية (اختياري)", "Internal note (optional)")}</label><input id="ci-t" type="text" maxlength="300">
      <p id="ci-e" class="adm-err" role="alert"></p><button type="button" class="btn btn-gold sm" data-ct="issue1">${b("إصدار الشهادة", "Issue")}</button></section>
      <section class="ct-card"><h3>${b("إصدار جماعي للمستحقين", "Bulk issue to eligible learners")}</h3><p class="hint">${b("المشتركون بنشاط (بكج كامل) الذين لم تصدر لهم شهادة. يظهر من أكمل الدورة ومن لم يكملها؛ حدّد من تريد.", "Active full-package subscribers without a certificate. Select who to issue to.")}</p>
      <input type="hidden" id="cb-c" value="${esc(c)}"><p><button type="button" class="btn btn-line sm" data-ct="cand">${b("عرض المرشّحين", "Show candidates")}</button></p>
      ${cand ? (cand.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th><input type="checkbox" data-ct="selall" aria-label="${b("تحديد الكل", "Select all")}"></th><th>${b("المتدرب", "Learner")}</th><th>${b("أكمل الدروس", "Lessons done")}</th><th>${b("اختبارات المجالات", "Domain exams")}</th></tr></thead><tbody>${cand.map((r) => `<tr><td><input type="checkbox" data-ct="sel" data-a="${esc(r.user_id)}" ${M.sel.has(r.user_id) ? "checked" : ""}></td><td>${esc(r.full_name || r.email || r.user_id)}<small dir="ltr" style="display:block">${esc(r.email || "")}</small></td><td>${r.completed ? "✅" : "—"}</td><td>${r.domain_ok ? "✅" : "—"}</td></tr>`).join("")}</tbody></table></div><div class="adm-hbtns"><button type="button" class="btn btn-line sm" data-ct="selcomp">${b("تحديد من أكمل الدورة", "Select completed")}</button><button type="button" class="btn btn-gold sm" data-ct="issueN" ${M.sel.size ? "" : "disabled"}>${b("إصدار للمحدد", "Issue to selected")} (${N(M.sel.size)})</button></div>` : `<p class="hint">${b("لا مرشّحين.", "No candidates.")}</p>`) : ""}</section>
      <section class="ct-card ct-prev" style="grid-column:1/-1"><h3>${b("معاينة الشهادة", "Certificate preview")}</h3><p class="hint">${b("نموذج «إصدار لمتدرب» كما سيظهر؛ يتحدّث مع اختيار الدورة والمتدرب والاسم والتاريخ.", "How the single-issue certificate will look; it follows the course, learner, name and date.")}</p><div class="cert-wrap" id="ci-prev" style="max-width:760px;margin-inline:auto"></div></section>
</div>`;
  }

  /* ---------- الإعدادات والتصميم ---------- */
  const imgField = (id, label, val, def) => `<label for="${id}">${label}</label><div class="ct-img">${(val || def) && (val || def) !== "none" ? `<img src="${esc(val || def)}" alt="">` : ""}<input id="${id}" type="text" dir="ltr" placeholder="${esc(def)}" value="${esc(val || "")}"></div>`;
  const colorField = (id, label, val, def) => `<label for="${id}">${label}</label><div class="ct-color"><input type="color" data-cc="${id}" value="${esc(/^#[0-9a-f]{6}$/i.test(val || def) ? val || def : def)}"><input id="${id}" type="text" dir="ltr" maxlength="9" placeholder="${esc(def)}" value="${esc(val || "")}"></div>`;
  const fontSel = (key, cur) => { const F = window.CERTV.FONTS, def = window.CERTV.FDEF[key]; return `<select id="cs-font-${key}" class="ct-font" aria-label="${b("نوع الخط", "Font")}"><option value="">${esc(b("الخط الافتراضي", "Default font"))} (${esc(def)})</option>${F.map((f) => `<option value="${esc(f[0])}" style="font-family:'${esc(f[0])}'" ${cur === f[0] ? "selected" : ""}>${esc(f[0])}</option>`).join("")}</select>`; };
  function settingsTab() {
    window.CERTV.loadFonts(window.CERTV.FONTS.map((f) => f[0]));
    const cid = M.course, raw = M.settings[cid] || {}, st = window.CERTV.merge(raw), D = window.CERTV.DEF, p = prog(cid), defBorder = window.CERTV.colorOf(cid, null), defCourse = window.CERTV.defCourseLabel(p);
    const chk = (id, l, on) => `<label class="ct-chk"><input id="${id}" type="checkbox" ${on ? "checked" : ""}> <span>${l}</span></label>`, fnt = (raw.fonts || {}), tx = (id, l, v, def, area, fk) => `<label for="${id}">${l}</label><div class="${fk ? "ct-fx" : ""}">${area ? `<textarea id="${id}" rows="3" maxlength="400" dir="ltr" placeholder="${esc(def)}">${esc(v || "")}</textarea>` : `<input id="${id}" type="text" dir="ltr" maxlength="200" placeholder="${esc(def)}" value="${esc(v || "")}">`}${fk ? fontSel(fk, fnt[fk]) : ""}</div>`;
    const sample = { holder_name: "Abdullah Mohamed Ali", serial: "AD-" + String(p.code || cid).replace(/[®™s]/g, "").toUpperCase() + "-001", cert_no: 1, issued_at: new Date().toISOString(), hours: hoursOf(cid), status: "valid" };
    return `
      <div class="ct-grid two"><form id="cs-f" class="ct-card" data-course="${esc(cid)}">
        <h3>${b("القواعد", "Rules")}</h3>${chk("cs-en", b("تفعيل الشهادة لهذه الدورة", "Certificates enabled for this course"), st.enabled)}${chk("cs-au", b("إصدار تلقائي عند إتمام المتدرب للدورة (وإلا تُصدَر يدويًا من الإدارة)", "Auto-issue when the learner completes (otherwise manual)"), st.auto_issue)}${chk("cs-rd", b("اشتراط اجتياز اختبارات المجالات", "Require passing the domain exams"), st.require_domain_exams)}${chk("cs-ss", b("إظهار رقم التحقق ورابطه أسفل الشهادة", "Show the verification code and link"), st.show_serial)}
        <h3 style="margin-top:16px">${b("الألوان", "Colors")}</h3><div class="ct-2c"><div>${colorField("cs-border_color", b("لون الإطار الخارجي لهذه الدورة", "Outer border (this course)"), raw.border_color, defBorder)}</div><div>${colorField("cs-frame_color", b("لون الإطار الداخلي", "Inner frame"), raw.frame_color, D.frame_color)}</div></div>
        <div class="ct-2c"><div>${colorField("cs-name_color", b("لون اسم المتدرب", "Name color"), raw.name_color, D.name_color)}</div><div><label>${b("ألوان جاهزة للإطار الخارجي", "Quick border colors")}</label><div class="ct-sw">${["#363d94", "#0f766e", "#7c2d92", "#b45309", "#0e7490", "#9f1239", "#1d4ed8", "#166534", "#111827"].map((c) => `<button type="button" data-sw="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div></div></div>
        <h3 style="margin-top:16px">${b("النصوص (بالإنجليزية)", "Texts")}</h3><p class="hint">${b("المتغيرات: {hours} الساعات، {course} اسم الدورة. اترك الحقل فارغًا لاستخدام الافتراضي.", "Placeholders: {hours}, {course}. Leave empty for the default.")}</p>
        ${tx("cs-title", b("عنوان الشهادة", "Title"), raw.title, D.title, false, "title")}${tx("cs-intro_text", b("نص المقدمة", "Intro"), raw.intro_text, D.intro_text, false, "intro")}${tx("cs-body_text", b("نص الإتمام", "Body text"), raw.body_text, D.body_text, true, "body")}${tx("cs-course_label", b("اسم الدورة كما يظهر على الشهادة", "Course name on the certificate"), raw.course_label, defCourse, false, "course")}
        <label>${b("خط اسم المتدرب", "Learner name font")}</label>${fontSel("name", fnt.name)}<div class="ct-2c"><div><label>${b("خط التاريخ", "Date font")}</label>${fontSel("on", fnt.on)}</div><div><label>${b("خط رقم الشهادة", "Certificate number font")}</label>${fontSel("no", fnt.no)}</div></div>
        <h3 style="margin-top:16px">${b("الشعار والختم والتواقيع", "Logo, stamp and signatures")}</h3><p class="hint">${b("روابط صور (مسار داخل الموقع مثل assets/cert/logo.webp أو رابط https). اكتب none لإخفاء صورة.", "Image paths or https links. Type none to hide an image.")}</p>
        ${imgField("cs-logo_url", b("الشعار (أعلى اليسار)", "Logo (top left)"), raw.logo_url, D.logo_url)}${imgField("cs-stamp_url", b("الختم (الوسط)", "Stamp (center)"), raw.stamp_url, D.stamp_url)}
        <div class="ct-1c"><div>${tx("cs-sig1_name", b("اسم الموقّع الأول (يسار)", "Left signer name"), raw.sig1_name, D.sig1_name, false, "sg1n")}${tx("cs-sig1_title", b("صفته", "Title"), raw.sig1_title, D.sig1_title, false, "sg1t")}${imgField("cs-sig1_img", b("توقيعه", "Signature"), raw.sig1_img, D.sig1_img)}</div><div>${tx("cs-sig2_name", b("اسم الموقّع الثاني (يمين)", "Right signer name"), raw.sig2_name, D.sig2_name, false, "sg2n")}${tx("cs-sig2_title", b("صفته", "Title"), raw.sig2_title, D.sig2_title, false, "sg2t")}${imgField("cs-sig2_img", b("توقيعه", "Signature"), raw.sig2_img, D.sig2_img)}</div></div>
        <p id="cs-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-ct="resetset">${b("استعادة الافتراضي لهذه الدورة", "Reset to default")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ الإعدادات", "Save settings")}</button></div></form>
        <div class="ct-card ct-prev"><h3>${b("معاينة حية", "Live preview")}</h3><p class="hint">${b("تتحدّث المعاينة بعد الحفظ. الشكل أفقي A4 مثل النموذج المعتمد.", "The preview updates after saving. A4 landscape like the approved sample.")}</p><div class="cert-wrap">${window.CERTV.html(sample, raw, p)}</div></div></div>`;
  }
  const FIELDS = ["title", "intro_text", "body_text", "course_label", "logo_url", "stamp_url", "sig1_name", "sig1_title", "sig1_img", "sig2_name", "sig2_title", "sig2_img", "border_color", "frame_color", "name_color"];

  function view(cid) {
    if (M.course !== cid) { M.course = M.setCourse = M.candCourse = cid; M.tab = "inbox"; M.elig = M.cand = null; M.sel = new Set(); M.page = 1; M.f = { course: "all", status: "all", q: "", src: "all", from: "", to: "", sort: "new", group: false }; }
    if (!M.loaded && !M.loading) setTimeout(load, 0);
    const fresh = M.inbox.filter((r) => r.course_id === M.course && r.status === "received").length;
    const tabs = [["inbox", "الواردة من الشركة" + (fresh ? " (" + N(fresh) + ")" : ""), "From company" + (fresh ? " (" + N(fresh) + ")" : "")], ["issued", "المرسلة للمتدربين", "Delivered"], ["issue", "رفع يدوي", "Manual upload"]];
    return `<div id="k-cert"><p class="hint">${b("شهادات هذه الدورة تصدرها الشركة برقمها، وأنت تتحكم بوصولها للمتدرب.", "The company issues these certificates; you control delivery.")}</p>
      <div class="adm-tabs" role="tablist">${tabs.map((t) => `<button type="button" role="tab" class="${M.tab === t[0] ? "on" : ""}" data-ct="tab" data-a="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div>
      <div class="kc-body">${!M.loaded ? `<div class="adm-load"><span class="spin"></span></div>` : M.err ? `<p class="adm-err">${esc(M.err)}</p><p class="hint">${b("إن ظهر خطأ جدول غير موجود فنفّذ ملف supabase/certificates.sql.", "If a table is missing, run supabase/certificates.sql.")}</p>` : M.tab === "inbox" ? inboxTab() : M.tab === "issued" ? issuedTab() : issueTab()}</div></div>`;
  }

  /* ---------- عمليات ---------- */
  async function issueRows(rows) { const { error } = await X.db.from("certificates").insert(rows); if (error) throw error; await load(); }
  const mk = (uid, cid, name, note, date) => { const r = { user_id: uid, course_id: cid, holder_name: name || uname(user(uid)), hours: hoursOf(cid), source: "manual", delivery: "platform", issued_by: X.C.user.id, notes: note || null }; if (date) r.issued_at = new Date(date + "T12:00:00").toISOString(); return r; };
  function preview(c) {
    const d = X.dialog(`<div class="adm-dlgf wide"><div class="no-print">${b("رقم التحقق", "Verification code")}: <code dir="ltr">${esc(c.serial)}</code></div><div class="cert-wrap" id="ct-prev">${window.CERTV.html(c, M.settings[c.course_id], prog(c.course_id))}</div><div class="adm-fa"><button type="button" class="btn btn-gold sm" data-p>${b("طباعة / حفظ PDF", "Print / Save PDF")}</button><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`); d.classList.add("wide");
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("[data-p]").onclick = () => { const box = document.createElement("div"); box.id = "adm-print"; box.className = "cert-print"; box.innerHTML = `<div class="cert-page">${window.CERTV.html(c, M.settings[c.course_id], prog(c.course_id))}</div>`; document.body.appendChild(box); const done = () => { box.remove(); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); };
  }
  const recOf = (c) => ({ holder_name: c.holder_name, serial: c.serial, cert_no: c.cert_no, issued_at: c.issued_at, hours: c.hours, status: c.status });
  const savePdf = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  async function makePdf(c) { return window.CERTPDF.pdfBytes(recOf(c), M.settings[c.course_id], prog(c.course_id)); }
  async function sendPdf(c, btn) {
    const u = user(c.user_id); if (!u.email) { X.toast(b("لا يوجد بريد لهذا المتدرب.", "This learner has no email."), true); return; }
    if (!(await X.confirmDlg(b("إرسال الشهادة PDF؟", "Send the PDF certificate?"), b("يُنشأ ملف PDF بالبيانات الحالية للشهادة ويُرسل إلى بريد المتدرب ", "A PDF is generated from the current details and emailed to ") + u.email + b("، ويظهر له زر تنزيل في لوحته وإشعار.", ", and a download button plus a notification appear in their dashboard."), b("إرسال", "Send")))) return;
    const label = btn.textContent; btn.disabled = true;
    try { const j = await deliverPdf(c, (t) => (btn.textContent = t)); X.toast(b("أُرسلت الشهادة إلى ", "Sent to ") + (j && j.to ? j.to : "")); await load(); }
    catch (er) { X.toast((er && er.message) || String(er), true); btn.disabled = false; btn.textContent = label; }
  }
  async function deliverPdf(c, step) {
    /* ملف الشركة يُرسل كما هو؛ لا يُولَّد فوقه تصميم المنصة */
    if (isExt(c)) { step(b("جارٍ الإرسال…", "Sending…")); return emailPdf(c); }
    step(b("جارٍ إنشاء الملف…", "Generating…")); const bytes = await makePdf(c);
    const path = c.user_id + "/" + String(c.serial).replace(/[^A-Za-z0-9._-]/g, "_") + ".pdf";
    step(b("جارٍ الرفع…", "Uploading…")); const up = await X.db.storage.from("cert-pdfs").upload(path, new Blob([bytes], { type: "application/pdf" }), { upsert: true, contentType: "application/pdf" }); if (up.error) throw up.error;
    const u2 = await X.db.from("certificates").update({ pdf_path: path }).eq("id", c.id); if (u2.error) throw u2.error;
    step(b("جارٍ الإرسال…", "Sending…")); return window.ASYS.H.edge("certificate-send", { certificate_id: c.id, course_title: pname(c.course_id) });
  }
  async function eligAct(t, mode) {
    const tr = t.closest("tr"), uid = tr.dataset.eu, cid = tr.dataset.ec, name = tr.querySelector(".ce-name").value.trim(), r = (M.elig || []).find((x) => x.user_id === uid && x.course_id === cid); if (!r) return;
    if (!name) { X.toast(b("اكتب الاسم على الشهادة.", "Enter the name on the certificate."), true); return; }
    const pdf = mode === "pdf";
    if (!(await X.confirmDlg(pdf ? b("إرسال الشهادة PDF؟", "Send the PDF certificate?") : b("إصدار الشهادة من المنصة؟", "Issue on the platform?"), (pdf ? b("تُسجَّل الشهادة ويُرسل ملف PDF جاهز إلى بريد ", "The certificate is recorded and a ready PDF is emailed to ") : b("تُصدر الشهادة وتظهر في لوحة ", "The certificate is issued and appears in the dashboard of ")) + (r.email || name) + (pdf ? "" : b("، ويصله إشعار وبريد تلقائيان بإصدارها.", ", with an automatic notification and email.")), pdf ? b("إرسال", "Send") : b("إصدار", "Issue")))) return;
    const all = tr.querySelectorAll("button"); all.forEach((x) => (x.disabled = true)); const label = t.textContent;
    try {
      const row = mk(uid, cid, name, "", ""); row.delivery = pdf ? "pdf" : "platform";
      const ins = await X.db.from("certificates").insert(row).select().single(); if (ins.error) throw ins.error;
      M.certs.unshift(ins.data); M.elig = M.elig.filter((x) => !(x.user_id === uid && x.course_id === cid));
      if (pdf) { try { const j = await deliverPdf(ins.data, (s) => (t.textContent = s)); X.toast(b("أُرسلت الشهادة إلى ", "Sent to ") + (j && j.to ? j.to : "")); } catch (er) { X.toast(b("سُجّلت الشهادة لكن تعذّر إرسال الـPDF: ", "Recorded, but the PDF could not be sent: ") + ((er && er.message) || er) + b(" — أعد المحاولة من «الشهادات الصادرة».", " — retry from Issued."), true); } }
      else X.toast(b("أُصدرت الشهادة من المنصة.", "Issued on the platform."));
      await load(); X.draw();
    } catch (er) { X.toast((er && er.message) || String(er), true); all.forEach((x) => (x.disabled = false)); t.textContent = label; }
  }
  function editDlg(c) {
    const d = X.dialog(`<form class="adm-dlgf" id="ce-f"><h3>${b("تعديل تفاصيل الشهادة", "Edit certificate details")}</h3><p><b dir="ltr">${esc(cno(c))}</b> · ${esc(pname(c.course_id))} · <span dir="ltr">${esc(user(c.user_id).email || "")}</span></p>
      <label for="ce-n">${b("الاسم على الشهادة", "Name on certificate")}</label><input id="ce-n" type="text" maxlength="120" dir="ltr" required value="${esc(c.holder_name)}">
      <label for="ce-d">${b("تاريخ الإصدار", "Issue date")}</label><input id="ce-d" type="date" required value="${esc(day(c.issued_at))}">
      <label for="ce-h">${b("عدد الساعات", "Hours")}</label><input id="ce-h" type="number" min="0" max="1000" step="0.5" value="${c.hours != null ? esc(c.hours) : ""}">
      <label for="ce-t">${b("ملاحظة داخلية", "Internal note")}</label><input id="ce-t" type="text" maxlength="300" value="${esc(c.notes || "")}">
      <p class="hint">${b("رقم الشهادة ورمز التحقق ثابتان ولا يُعدَّلان حتى لا ينكسر رابط التحقق.", "The number and verification code are fixed so the verify link keeps working.")}</p>
      <p id="ce-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("#ce-f").onsubmit = async (ev) => {
      ev.preventDefault(); const er = d.querySelector("#ce-e"), name = d.querySelector("#ce-n").value.trim(), dt = d.querySelector("#ce-d").value, hv = d.querySelector("#ce-h").value, note = d.querySelector("#ce-t").value.trim();
      if (!name || !dt) { er.textContent = b("الاسم والتاريخ مطلوبان.", "Name and date are required."); return; }
      const row = { holder_name: name.slice(0, 120), issued_at: new Date(dt + "T12:00:00").toISOString(), hours: hv === "" ? null : +hv, notes: note || null };
      if (row.hours != null && !(row.hours >= 0)) { er.textContent = b("عدد ساعات غير صالح.", "Invalid hours."); return; }
      const { error } = await X.db.from("certificates").update(row).eq("id", c.id); if (error) { er.textContent = error.message; return; }
      d.close(); await load(); X.toast(b("حُفظت تفاصيل الشهادة.", "Certificate details saved."));
    };
  }
  async function click(e, t) {
    const k = t.dataset.ct, a = t.dataset.a, c = M.certs.find((x) => x.id === a), $ = (s) => document.querySelector(s);
    try {
      if (/^kc(view|now|wait|del)$/.test(k)) await companyAct(k, t);
      else if (k === "how") { M.how = a; X.draw(); }
      else if (k === "tab") { M.tab = a; X.draw(); }
      else if (k === "page") { M.page = +a; X.draw(); }
      else if (k === "eligrefresh") { M.elig = null; X.draw(); }
      else if (k === "eligissue") await eligAct(t, "platform");
      else if (k === "eligpdf") await eligAct(t, "pdf");
      else if (k === "course") { M.f.course = a; M.page = 1; X.draw(); }
      else if (k === "clearf") { M.f = { course: "all", status: "all", q: "", src: "all", from: "", to: "", sort: "new", group: false }; M.page = 1; X.draw(); }
      else if (k === "copy" && c) { try { await navigator.clipboard.writeText(vlink(c)); X.toast(b("نُسخ رابط التحقق.", "Verify link copied.")); } catch (er) { window.prompt(b("رابط التحقق", "Verify link"), vlink(c)); } }
      else if (k === "extup") await uploadExternal(t);
      else if (k === "view" && c) { if (isExt(c)) await openStored(c, false); else preview(c); }
      else if (k === "edit" && c) editDlg(c);
      else if (k === "pdfdl" && c && isExt(c)) await openStored(c, true);
      else if (k === "pdfdl" && c) { t.disabled = true; try { savePdf(new Blob([await makePdf(c)], { type: "application/pdf" }), "Certificate-" + c.serial + ".pdf"); } finally { t.disabled = false; } }
      else if (k === "pdfsend" && c) await sendPdf(c, t);
      else if (k === "name" && c) { const v = window.prompt(b("الاسم على الشهادة", "Name on certificate"), c.holder_name); if (v === null || !v.trim()) return; const { error } = await X.db.from("certificates").update({ holder_name: v.trim().slice(0, 120) }).eq("id", a); if (error) throw error; await load(); X.toast(b("حُدّث الاسم.", "Name updated.")); }
      else if (k === "revoke" && c) { const why = window.prompt(b("سبب الإلغاء (اختياري)", "Reason (optional)"), ""); if (why === null) return; const { error } = await X.db.from("certificates").update({ status: "revoked", revoked_at: new Date().toISOString(), revoke_reason: why || null }).eq("id", a); if (error) throw error; await load(); X.toast(b("أُلغيت الشهادة.", "Revoked.")); }
      else if (k === "restore" && c) { const { error } = await X.db.from("certificates").update({ status: "valid", revoked_at: null, revoke_reason: null }).eq("id", a); if (error) throw error; await load(); X.toast(b("استُعيدت.", "Restored.")); }
      else if (k === "del" && c) { if (!(await X.confirmDlg(b("حذف الشهادة؟", "Delete certificate?"), b("يُحذف السجل نهائيًا ويتوقف التحقق منها. لإبطالها مع بقاء السجل استعمل «إلغاء».", "The record is deleted and no longer verifies. Use Revoke to keep the record."), b("حذف", "Delete"), true))) return; const { error } = await X.db.from("certificates").delete().eq("id", a); if (error) throw error; await load(); X.toast(b("حُذفت.", "Deleted.")); }
      else if (k === "export") { X.downloadCsv("certificates-" + new Date().toISOString().slice(0, 10) + ".csv", [[b("الرقم", "No."), b("رمز التحقق", "Code"), b("الاسم", "Name"), b("البريد", "Email"), b("الدورة", "Course"), b("تاريخ الإصدار", "Issue date"), b("الساعات", "Hours"), b("طريقة التسليم", "Delivery"), b("الحالة", "Status"), b("رابط التحقق", "Verify link")], ...filtered().map((r) => [cno(r), r.serial, r.holder_name, user(r.user_id).email || "", pname(r.course_id), fmt(r.issued_at), r.hours || "", dlvLabel(r), r.status, vlink(r)])]); }
      else if (k === "issue1") { const cid = $("#ci-c").value, uid = $("#ci-u").value, er = $("#ci-e"); er.textContent = ""; if (!uid) { er.textContent = b("اختر المتدرب.", "Choose a learner."); return; } if (M.certs.some((x) => x.user_id === uid && x.course_id === cid)) { er.textContent = b("لهذا المتدرب شهادة لهذه الدورة بالفعل.", "This learner already has a certificate for this course."); return; } await issueRows([mk(uid, cid, $("#ci-n").value.trim(), $("#ci-t").value.trim(), $("#ci-d").value)]); X.toast(b("أُصدرت الشهادة.", "Issued.")); M.tab = "issued"; X.draw(); }
      else if (k === "cand") { const cid = $("#cb-c").value; M.candCourse = cid; const { data, error } = await X.db.rpc("admin_certificate_candidates", { p_course: cid }); if (error) throw error; M.cand = data || []; M.sel = new Set(); X.draw(); }
      else if (k === "sel") { t.checked ? M.sel.add(a) : M.sel.delete(a); X.draw(); }
      else if (k === "selall") { (M.cand || []).forEach((r) => (t.checked ? M.sel.add(r.user_id) : M.sel.delete(r.user_id))); X.draw(); }
      else if (k === "selcomp") { (M.cand || []).filter((r) => r.completed).forEach((r) => M.sel.add(r.user_id)); X.draw(); }
      else if (k === "issueN") { if (!(await X.confirmDlg(b("إصدار شهادات جماعي؟", "Bulk issue?"), N(M.sel.size) + b(" شهادة ستُصدر للمحدَّدين.", " certificates will be issued."), b("إصدار", "Issue")))) return; const rows = [...M.sel].map((uid) => mk(uid, M.candCourse)); await issueRows(rows); M.cand = null; M.sel = new Set(); M.tab = "issued"; X.toast(N(rows.length) + b(" شهادة أُصدرت.", " issued.")); X.draw(); }
      else if (k === "resetset") { const cid = M.course; if (!(await X.confirmDlg(b("استعادة الافتراضي؟", "Reset to default?"), b("تُمسح تخصيصات شهادة هذه الدورة (ألوان ونصوص وصور) وتعود للتصميم الافتراضي. الشهادات الصادرة لا تُحذف.", "This course's customizations are cleared; issued certificates are kept."), b("استعادة", "Reset")))) return; const { error } = await X.db.from("certificate_settings").delete().eq("course_id", cid); if (error) throw error; delete M.settings[cid]; X.toast(b("استُعيد الافتراضي.", "Reset.")); X.draw(); }
    } catch (x) { X.toast((x && x.message) || String(x), true); }
  }
  function change(e) {
    const el = e.target;
    if (el.id === "ce-course") { M.eligCourse = el.value; X.draw(); return true; } if (el.id === "ct-c") { M.f.course = el.value; M.page = 1; X.draw(); return true; } if (el.id === "ct-s") { M.f.status = el.value; M.page = 1; X.draw(); return true; }
    if (el.id === "ct-src") { M.f.src = el.value; M.page = 1; X.draw(); return true; } if (el.id === "ct-o") { M.f.sort = el.value; M.page = 1; X.draw(); return true; }
    if (el.id === "ct-f") { M.f.from = el.value; M.page = 1; X.draw(); return true; } if (el.id === "ct-t") { M.f.to = el.value; M.page = 1; X.draw(); return true; } if (el.id === "ct-g") { M.f.group = el.checked; M.page = 1; X.draw(); return true; }
    if (el.id === "cs-c") { M.setCourse = el.value; X.draw(); return true; } if (el.id === "ci-c") { M.candCourse = el.value; return true; }
    if (el.dataset && el.dataset.cc) { const t = document.getElementById(el.dataset.cc); if (t) t.value = el.value; return true; }
    return false;
  }
  async function submit(e) {
    if (e.target.id !== "cs-f") return false; e.preventDefault(); const f = e.target, g = (id) => (f.querySelector("#" + id).value || "").trim(), ck = (id) => f.querySelector("#" + id).checked;
    const row = { course_id: f.dataset.course, enabled: ck("cs-en"), auto_issue: ck("cs-au"), require_domain_exams: ck("cs-rd"), show_serial: ck("cs-ss"), updated_at: new Date().toISOString() };
    FIELDS.forEach((k) => (row[k] = g("cs-" + k) || null));
    row.fonts = {}; Object.keys(window.CERTV.FDEF).forEach((k) => { const el = f.querySelector("#cs-font-" + k), v = el ? el.value : ""; if (v) row.fonts[k] = v; }); if (!Object.keys(row.fonts).length) row.fonts = null;
    for (const k of ["border_color", "frame_color", "name_color"]) if (row[k] && !/^#[0-9a-f]{3,8}$/i.test(row[k])) { f.querySelector("#cs-e").textContent = b("لون غير صالح (مثل #363d94).", "Invalid color (e.g. #363d94)."); return true; }
    const { data, error } = await X.db.from("certificate_settings").upsert(row).select().single(); if (error) { f.querySelector("#cs-e").textContent = error.message; return true; } M.settings[row.course_id] = data; X.toast(b("حُفظت إعدادات الشهادة.", "Certificate settings saved.")); X.draw(); return true;
  }
  /* معاينة حية لشهادة «إصدار لمتدرب»: التصميم المحفوظ للدورة، والرقم هو التالي المتوقع (يحدده الخادم عند الإصدار) */
  function paintIssuePreview() {
    const box = document.getElementById("ci-prev"); if (!box || !window.CERTV) return;
    const v = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ""; }, cid = v("ci-c"), p = prog(cid), uid = v("ci-u"), d = v("ci-d");
    const no = M.certs.filter((c) => c.course_id === cid).reduce((m, c) => Math.max(m, +c.cert_no || 0), 0) + 1, code = String(p.code || cid).replace(/[®™\s]/g, "").toUpperCase();
    window.CERTV.loadFonts(window.CERTV.FONTS.map((f) => f[0]));
    box.innerHTML = window.CERTV.html({ holder_name: v("ci-n") || (uid ? uname(user(uid)) : "Trainee Name"), serial: "AD-" + code + "-" + String(no).padStart(3, "0"), cert_no: no, issued_at: (d ? new Date(d + "T12:00:00") : new Date()).toISOString(), hours: hoursOf(cid), status: "valid" }, M.settings[cid], p);
  }
  function wire(root) {
    const el = root.querySelector("#k-cert"); if (!el) return;
    paintIssuePreview();
    el.onclick = (e) => { const sw = e.target.closest("[data-sw]"); if (sw) { const t = document.getElementById("cs-border_color"); if (t) { t.value = sw.dataset.sw; const p = el.querySelector('[data-cc="cs-border_color"]'); if (p) p.value = sw.dataset.sw; } return; } const t = e.target.closest("[data-ct]"); if (t && t.tagName !== "INPUT" && t.tagName !== "SELECT") click(e, t); };
    el.onchange = (e) => { if (/^ci-[cund]$/.test(e.target.id)) paintIssuePreview(); if (e.target.dataset && (e.target.dataset.ct === "sel" || e.target.dataset.ct === "selall")) return click(e, e.target); change(e); };
    el.oninput = (e) => { if (e.target.id === "ci-n") paintIssuePreview(); if (e.target.id === "ct-q") { M.f.q = e.target.value; M.page = 1; const p = e.target.selectionStart; X.draw(); const i = root.querySelector("#ct-q"); if (i) { i.focus(); i.setSelectionRange(p, p); } } };
    el.onsubmit = submit;
  }
  window.ACERT = { init(ctx) { X = ctx; }, view, wire, reset: () => { M.loaded = false; } };
})();
