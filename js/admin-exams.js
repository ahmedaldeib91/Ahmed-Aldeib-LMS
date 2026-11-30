/* نظام الاختبارات (لوحة المدير): بنك الأسئلة، اختبارات المجالات، الاختبارات الشاملة.
   الكتابة المباشرة للمدير فقط (RLS)، أما التصحيح والمؤقت ونتائج المتدربين فكلها في الخلفية (دوال exam_*). */
(function () {
  "use strict";
  let X = null;
  const E = { course: null, sub: "home", ready: false, bank: [], scen: [], exams: [], eq: [], attempts: {}, f: { q: "", type: "all", domain: "all", diff: "all", status: "active", source: "all" }, sel: new Set(), exam: null, etab: "basic", results: null, page: 1 };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), ic = (...a) => X.ic(...a), N = (n) => X.N(n), $ = (s, r) => X.$(s, r), $$ = (s, r) => X.$$(s, r);
  const lang = (o) => (X.isAr() ? o[0] : o[1]);
  const TYPES = { mcq_single: ["اختيار من متعدد (إجابة واحدة)", "Multiple choice (single)", false], mcq_multi: ["متعدد الاستجابات", "Multiple response", false], graphic: ["مبني على رسم/صورة", "Graphic-based", false], matching: ["ماتشنق (مطابقة عناصر)", "Matching", false], hotspot: ["نقر وتحديد (CBT)", "Point and click (CBT)", true] };
  const DIFF = { easy: ["سهل", "Easy"], medium: ["متوسط", "Medium"], hard: ["صعب", "Hard"] };
  const MODES = { practice: ["تدريب", "Practice"], exam: ["اختبار", "Exam"], cbt: ["CBT", "CBT"] };
  const KINDS = { domain: ["اختبارات المجالات", "Domain exams"], full: ["الاختبارات الشاملة", "Full-length exams"] };
  const EST = { draft: ["مسودة", "Draft", "ss-expired"], published: ["منشور", "Published", "ss-active"], archived: ["مؤرشف", "Archived", "ss-cancelled"] };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "x" + Math.random().toString(36).slice(2));
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  const errT = (e) => { const m = String((e && e.message) || e); return /foreign key|violates/.test(m) && /exam_questions/.test(m) ? b("السؤال مستخدم في اختبار؛ أرشفه بدل حذفه.", "This question is used in an exam; archive it instead of deleting.") : X.serr(e); };

  async function ensure(cid) {
    if (E.course === cid && E.ready) return;
    E.course = cid; E.ready = false; E.exam = null; E.sel = new Set();
    const db = X.db;
    const [q, s, ex, eq] = await Promise.all([db.from("qb_questions").select("*").eq("course_id", cid).order("created_at", { ascending: false }), db.from("qb_scenarios").select("*").eq("course_id", cid), db.from("exams").select("*").eq("course_id", cid).order("created_at", { ascending: false }), db.from("exam_questions").select("*")]);
    E.bank = q.data || []; E.scen = s.data || []; E.exams = ex.data || [];
    const ids = new Set(E.exams.map((e) => e.id)); E.eq = (eq.data || []).filter((r) => ids.has(r.exam_id));
    E.ready = true;
  }
  const repaint = () => { const r = $("#x-root"); if (r) r.innerHTML = render(); };
  const usedBy = (qid) => E.eq.filter((r) => r.question_id === qid).map((r) => E.exams.find((e) => e.id === r.exam_id)).filter(Boolean);
  const examChips = (qid) => { const u = usedBy(qid); if (!u.length) return `<span class="adm-muted">${b("غير مستخدم", "Unused")}</span>`; return `<div class="x-ech">${u.slice(0, 3).map((e) => `<span class="x-ex x-${e.kind === "full" ? "full" : "dom"}" title="${esc(e.title)}">${e.kind === "full" ? b("شامل", "Full") : b("مجال", "Domain")}: ${esc(String(e.title).slice(0, 28))}</span>`).join("")}${u.length > 3 ? `<span class="x-ex more" title="${esc(u.slice(3).map((e) => e.title).join("، "))}">+${N(u.length - 3)}</span>` : ""}</div>`; };
  const qsOf = (examId) => E.eq.filter((r) => r.exam_id === examId).sort((a, c) => a.pos - c.pos);
  const typeLbl = (t) => lang(TYPES[t] || [t, t]);
  const stBadge = (s) => { const e = EST[s] || EST.draft; return `<span class="abadge ${e[2]}"><i></i>${b(e[0], e[1])}</span>`; };

  /* ---------- الصفحة الرئيسية للاختبارات ---------- */
  function render() {
    if (!E.ready) { ensure(E.course).then(repaint); return `<div class="adm-load"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`; }
    if (E.sub === "bank") return bankView();
    if (E.sub === "domain" || E.sub === "full") return E.exam ? examEditor() : examsList(E.sub);
    return home();
  }
  function home() {
    const card = (k, i, t, d, n) => `<button type="button" class="kc-card x-home" data-k="x_open" data-a="${k}"><span class="x-hi">${ic(i, 28)}</span><h3>${t}</h3><p>${d}</p><b>${N(n)}</b></button>`;
    return `<div class="x-homegrid">${card("bank", "layers", b("بنك أسئلة الدورة", "Course question bank"), b("أنشئ الأسئلة واستوردها وصنّفها وأعد استخدامها.", "Create, import, classify and reuse questions."), E.bank.length)}
      ${card("domain", "clipboard", b("اختبارات المجالات", "Domain exams"), b("اختبارات مرتبطة بمجال أو موضوع للتدريب والتقييم.", "Exams tied to a domain or topic."), E.exams.filter((e) => e.kind === "domain").length)}
      ${card("full", "trophy", b("الاختبارات الشاملة", "Full-length exams"), b("محاكاة اختبارات الشهادات المهنية بتوزيع على المجالات.", "Certification-style simulations with a domain blueprint."), E.exams.filter((e) => e.kind === "full").length)}</div>`;
  }

  /* ---------- بنك الأسئلة ---------- */
  function bankFiltered() {
    const f = E.f, q = norm(f.q);
    return E.bank.filter((r) => (f.type === "all" || r.qtype === f.type) && (f.domain === "all" || r.domain === f.domain) && (f.diff === "all" || r.difficulty === f.diff) && (f.status === "all" || r.status === f.status) && (f.source === "all" || r.source === f.source)
      && (!q || norm(r.stem + " " + r.topic + " " + r.subtopic + " " + (r.keywords || []).join(" ")).includes(q)));
  }
  const domains = () => [...new Set(E.bank.map((r) => r.domain).filter(Boolean))].sort();
  function bankView() {
    const all = E.bank, used = new Set(E.eq.map((r) => r.question_id)), by = (k) => all.reduce((m, r) => ((m[r[k] || "—"] = (m[r[k] || "—"] || 0) + 1), m), {});
    const st = (n, l) => `<div class="adm-stat"><div><b>${N(n)}</b><small>${l}</small></div></div>`;
    const chips = (o, lf) => Object.entries(o).map(([k, v]) => `<span class="abadge ss-expired">${esc(lf ? lf(k) : k)}: ${N(v)}</span>`).join(" ");
    const list = bankFiltered(), per = 15, pages = Math.max(1, Math.ceil(list.length / per)); if (E.page > pages) E.page = pages; const slice = list.slice((E.page - 1) * per, E.page * per);
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${l}</option>`, f = E.f;
    return `${back()}<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-k="x_qnew">${ic("plus", 16)} ${b("إضافة سؤال", "Add question")}</button><button type="button" class="btn btn-line sm" data-k="x_import">${ic("upload", 16)} ${b("استيراد أسئلة", "Import questions")}</button><button type="button" class="btn btn-line sm" data-k="x_export">${ic("download", 16)} ${b("تصدير الأسئلة", "Export questions")}</button><button type="button" class="btn btn-line sm" data-k="x_scen">${b("السيناريوهات", "Scenarios")} (${N(E.scen.length)})</button></div>
      <div class="adm-stats kc-stats">${st(all.length, b("إجمالي الأسئلة", "Total"))}${st(all.filter((r) => r.source === "imported").length, b("مستوردة", "Imported"))}${st(all.filter((r) => r.source === "manual").length, b("يدوية", "Manual"))}${st(all.filter((r) => used.has(r.id)).length, b("مستخدمة في اختبارات", "Used in exams"))}${st(all.filter((r) => !used.has(r.id)).length, b("غير مستخدمة", "Unused"))}</div>
      <div class="x-chips"><div><small>${b("حسب النوع", "By type")}</small> ${chips(by("qtype"), typeLbl)}</div><div><small>${b("حسب المجال", "By domain")}</small> ${chips(by("domain"))}</div><div><small>${b("حسب الصعوبة", "By difficulty")}</small> ${chips(by("difficulty"), (k) => (DIFF[k] ? lang(DIFF[k]) : k))}</div></div>
      <div class="adm-list"><div class="adm-tools"><label class="adm-search">${ic("search", 18)}<input id="x-q" type="search" value="${esc(f.q)}" placeholder="${b("ابحث في الأسئلة والموضوع والكلمات", "Search questions, topics, keywords")}"></label>
        <select id="x-ft">${opt("all", b("كل الأنواع", "All types"), f.type)}${Object.keys(TYPES).map((k) => opt(k, typeLbl(k), f.type)).join("")}</select>
        <select id="x-fd">${opt("all", b("كل المجالات", "All domains"), f.domain)}${domains().map((d) => opt(d, esc(d), f.domain)).join("")}</select>
        <select id="x-ff">${opt("all", b("كل الصعوبات", "All difficulties"), f.diff)}${Object.keys(DIFF).map((k) => opt(k, lang(DIFF[k]), f.diff)).join("")}</select>
        <select id="x-fs">${opt("active", b("نشطة", "Active"), f.status)}${opt("archived", b("مؤرشفة", "Archived"), f.status)}${opt("all", b("الكل", "All"), f.status)}</select>
        <select id="x-fo">${opt("all", b("كل المصادر", "All sources"), f.source)}${opt("manual", b("يدوي", "Manual"), f.source)}${opt("imported", b("مستورد", "Imported"), f.source)}</select></div>
        ${E.sel.size ? `<div class="x-bulk">${N(E.sel.size)} ${b("محدد", "selected")}: <button type="button" class="btn btn-line sm" data-k="x_bulk" data-a="toexam">${b("إضافة إلى اختبار", "Add to exam")}</button> <button type="button" class="btn btn-line sm" data-k="x_bulk" data-a="domain">${b("نقل لمجال/تصنيف", "Move to domain/topic")}</button> <button type="button" class="btn btn-line sm" data-k="x_bulk" data-a="archive">${b("أرشفة", "Archive")}</button> <button type="button" class="btn btn-line sm" data-k="x_bulk" data-a="export">${b("تصدير المحدد", "Export selected")}</button> <button type="button" class="btn btn-line sm" data-k="x_bulk" data-a="clear">${b("إلغاء التحديد", "Clear")}</button></div>` : ""}
        ${slice.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th><input type="checkbox" data-k="x_selall" aria-label="all"></th><th>${b("السؤال", "Question")}</th><th class="hide-m">${b("النوع", "Type")}</th><th class="hide-m">${b("المجال / الموضوع", "Domain / topic")}</th><th class="hide-m">${b("الصعوبة", "Difficulty")}</th><th class="hide-m">${b("الدرجة", "Pts")}</th><th>${b("موجود في اختبار", "In exams")}</th><th class="col-a"><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>
          ${slice.map((r) => `<tr><td><input type="checkbox" data-k="x_sel" data-a="${r.id}" ${E.sel.has(r.id) ? "checked" : ""}></td><td><button type="button" class="b-title" data-k="x_qedit" data-a="${r.id}">${esc(r.stem.slice(0, 110))}</button> ${r.status === "archived" ? `<span class="abadge ss-cancelled">${b("مؤرشف", "Archived")}</span>` : ""}${r.source === "imported" ? ` <span class="abadge ss-pending">${b("مستورد", "Imported")}</span>` : ""}</td><td class="hide-m">${typeLbl(r.qtype)}</td><td class="hide-m">${esc(r.domain || "—")}${r.topic ? " / " + esc(r.topic) : ""}</td><td class="hide-m">${lang(DIFF[r.difficulty] || ["", ""])}</td><td class="hide-m">${N(r.points)}</td><td>${examChips(r.id)}</td>
            <td class="col-a"><div class="kebab"><button type="button" class="kb" data-menu="xq-${r.id}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button><ul class="kmenu" role="menu" hidden>
              <li><button type="button" role="menuitem" data-k="x_qedit" data-a="${r.id}">${ic("edit", 16)} ${b("تعديل", "Edit")}</button></li><li><button type="button" role="menuitem" data-k="x_qprev" data-a="${r.id}">${ic("search", 16)} ${b("معاينة", "Preview")}</button></li><li><button type="button" role="menuitem" data-k="x_qdup" data-a="${r.id}">${ic("file", 16)} ${b("نسخ", "Duplicate")}</button></li>
              <li><button type="button" role="menuitem" data-k="x_qused" data-a="${r.id}">${b("الاختبارات المستخدمة", "Used in exams")}</button></li><li><button type="button" role="menuitem" data-k="x_qtoexam" data-a="${r.id}">${b("إضافة إلى اختبار", "Add to exam")}</button></li>
              <li><button type="button" role="menuitem" data-k="${r.status === "archived" ? "x_qrestore" : "x_qarch"}" data-a="${r.id}">${r.status === "archived" ? b("استعادة", "Restore") : b("أرشفة", "Archive")}</button></li><li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-k="x_qdel" data-a="${r.id}">${ic("trash", 16)} ${b("حذف", "Delete")}</button></li></ul></div></td></tr>`).join("")}</tbody></table></div>
        <div class="adm-pg"><span>${N(list.length)} ${b("سؤال", "questions")}</span><div><button type="button" class="btn btn-line sm" data-k="x_page" data-a="${E.page - 1}" ${E.page <= 1 ? "disabled" : ""}>${b("السابق", "Prev")}</button> <button type="button" class="btn btn-line sm" data-k="x_page" data-a="${E.page + 1}" ${E.page >= pages ? "disabled" : ""}>${b("التالي", "Next")}</button></div></div>`
        : `<div class="adm-empty">${ic("layers", 32)}<h3>${E.bank.length ? b("لا أسئلة مطابقة", "No matching questions") : b("بنك الأسئلة فارغ", "The question bank is empty")}</h3><p>${b("أضف سؤالًا أو استورد ملفًا.", "Add a question or import a file.")}</p></div>`}</div>`;
  }
  const back = () => `<button type="button" class="btn btn-line sm" data-k="x_open" data-a="home">${ic("arrow", 16, "flip")} ${b("الاختبارات", "Exams")}</button>`;

  /* ---------- محرر السؤال ---------- */
  function blank() { return { id: null, qtype: "mcq_single", stem: "", options: ["", "", "", ""], correct: [0], explanation: "", reference_note: "", domain: "", topic: "", subtopic: "", difficulty: "medium", points: 1, image_url: "", scenario_id: null, keywords: [], status: "active", source: "manual" }; }
  function questionDlg(row, after) {
    const q = JSON.parse(JSON.stringify(row || blank())); const isNew = !q.id; let regions = q.qtype === "hotspot" ? q.correct : [];
    const d = X.dialog('<form class="adm-dlgf wide" id="qef"></form>'); d.classList.add("wide"); const form = $("#qef", d);
    let tab = "content";
    const paint = () => {
      const mc = ["mcq_single", "mcq_multi", "graphic"].includes(q.qtype), ml = q.qtype === "matching";
      form.innerHTML = `<h3>${isNew ? b("إضافة سؤال", "Add question") : b("تعديل السؤال", "Edit question")}</h3><div class="adm-tabs" role="tablist">${[["content", "المحتوى", "Content"], ["answers", "الإجابات", "Answers"], ["class", "التصنيف", "Classification"], ["extra", "إضافات", "Extras"]].map((t) => `<button type="button" class="${tab === t[0] ? "on" : ""}" data-qt="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div>
        <div class="kc-pane" ${tab === "content" ? "" : "hidden"}><label for="e-ty">${b("نوع السؤال", "Question type")}</label><select id="e-ty">${Object.keys(TYPES).map((k) => `<option value="${k}" ${q.qtype === k ? "selected" : ""}>${typeLbl(k)}</option>`).join("")}</select>
          ${TYPES[q.qtype][2] ? `<p class="hint">${b("هذا النوع يظهر للمتدرب فقط في اختبارات نمط CBT.", "This type is shown to learners only in CBT-mode exams.")}</p>` : ""}
          <label for="e-st">${b("نص السؤال *", "Question text *")}</label><textarea id="e-st" rows="4" maxlength="5000">${esc(q.stem)}</textarea>
          <label for="e-im">${b("صورة أو رسم (رابط https)", "Image or graphic (https link)")}${q.qtype === "hotspot" || q.qtype === "graphic" ? " *" : ""}</label><input id="e-im" type="text" dir="ltr" placeholder="https://…" value="${esc(q.image_url || "")}">
          ${q.image_url ? `<img class="x-qimg" src="${esc(q.image_url)}" alt="">` : ""}
          <label for="e-sc">${b("السيناريو المرتبط (اختياري)", "Linked scenario (optional)")}</label><div class="adm-row"><select id="e-sc"><option value="">—</option>${E.scen.map((s) => `<option value="${s.id}" ${q.scenario_id === s.id ? "selected" : ""}>${esc(s.title)}</option>`).join("")}</select><button type="button" class="btn btn-line sm" data-qt="newscen">${ic("plus", 14)} ${b("سيناريو جديد", "New scenario")}</button></div></div>
        <div class="kc-pane" ${tab === "answers" ? "" : "hidden"}>${mc ? optionsEditor(q) : ml ? matchingEditor(q) : hotspotEditor(q, regions)}
          <label for="e-ex">${b("شرح الإجابة", "Answer explanation")}</label><textarea id="e-ex" rows="3" maxlength="5000">${esc(q.explanation)}</textarea></div>
        <div class="kc-pane" ${tab === "class" ? "" : "hidden"}><div class="adm-2c"><div><label for="e-dm">${b("المجال (Domain)", "Domain")}</label><input id="e-dm" list="x-doms" value="${esc(q.domain)}" maxlength="120"><datalist id="x-doms">${domains().map((x) => `<option value="${esc(x)}">`).join("")}</datalist></div><div><label for="e-tp">${b("الموضوع", "Topic")}</label><input id="e-tp" value="${esc(q.topic)}" maxlength="120"></div></div>
          <div class="adm-2c"><div><label for="e-sb">${b("التصنيف الفرعي", "Subtopic")}</label><input id="e-sb" value="${esc(q.subtopic)}" maxlength="120"></div><div><label for="e-df">${b("مستوى الصعوبة", "Difficulty")}</label><select id="e-df">${Object.keys(DIFF).map((k) => `<option value="${k}" ${q.difficulty === k ? "selected" : ""}>${lang(DIFF[k])}</option>`).join("")}</select></div></div>
          <div class="adm-2c"><div><label for="e-pt">${b("الدرجة الافتراضية", "Default points")}</label><input id="e-pt" type="number" min="0.25" step="0.25" value="${q.points}"></div><div><label for="e-kw">${b("كلمات مفتاحية (بفاصلة)", "Keywords (comma)")}</label><input id="e-kw" value="${esc((q.keywords || []).join(", "))}"></div></div></div>
        <div class="kc-pane" ${tab === "extra" ? "" : "hidden"}><label for="e-rf">${b("مرجع السؤال", "Reference")}</label><input id="e-rf" value="${esc(q.reference_note)}" maxlength="500"><label for="e-sts">${b("الحالة", "Status")}</label><select id="e-sts"><option value="active" ${q.status === "active" ? "selected" : ""}>${b("نشط (قابل للاستخدام)", "Active (usable)")}</option><option value="archived" ${q.status === "archived" ? "selected" : ""}>${b("مؤرشف", "Archived")}</option></select></div>
        <p id="e-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="button" class="btn btn-line sm" data-qt="prev">${b("معاينة", "Preview")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div>`;
      $("[data-close]", d).onclick = () => d.close(); if (q.qtype === "hotspot") wireHotspot(d, regions, (r) => (regions = r), q);
    };
    const readBasic = () => {
      const g = (id) => { const e = $("#" + id, d); return e ? e.value : undefined; };
      if (g("e-ty") !== undefined) q.qtype = g("e-ty"); if (g("e-st") !== undefined) q.stem = g("e-st"); if (g("e-im") !== undefined) q.image_url = g("e-im").trim(); if (g("e-sc") !== undefined) q.scenario_id = g("e-sc") || null;
      if (g("e-ex") !== undefined) q.explanation = g("e-ex"); if (g("e-dm") !== undefined) { q.domain = g("e-dm").trim(); q.topic = g("e-tp").trim(); q.subtopic = g("e-sb").trim(); q.difficulty = g("e-df"); q.points = +g("e-pt") || 1; q.keywords = g("e-kw").split(",").map((x) => x.trim()).filter(Boolean); }
      if (g("e-rf") !== undefined) { q.reference_note = g("e-rf"); q.status = g("e-sts"); }
      if (["mcq_single", "mcq_multi", "graphic"].includes(q.qtype)) { const os = $$(".x-opt", d); if (os.length) { q.options = os.map((o) => o.value); q.correct = os.map((o, i) => ($(`#x-c${i}`, d) && $(`#x-c${i}`, d).checked ? i : -1)).filter((i) => i >= 0); } }
      if (q.qtype === "matching") { const L = $$(".x-ml", d).map((o) => o.value), R = $$(".x-mr", d).map((o) => o.value); if (L.length) { q.options = { left: L, right: R }; q.correct = $$(".x-mm", d).map((s, i) => [i, +s.value]).filter((p) => p[1] >= 0); } }
      if (q.qtype === "hotspot") q.correct = regions;
    };
    paint();
    form.onclick = (e) => {
      const t = e.target.closest("[data-qt],[data-xo]"); if (!t) return; readBasic();
      if (t.dataset.xo) { const [k, i] = t.dataset.xo.split(":"); const o = q.options; if (k === "add") { if (Array.isArray(o)) { o.push(""); } else { o.left = o.left || []; o.right = o.right || []; (i === "L" ? o.left : o.right).push(""); } } else if (k === "del") { if (Array.isArray(o)) { o.splice(+i, 1); q.correct = q.correct.filter((c) => c !== +i).map((c) => (c > +i ? c - 1 : c)); } } else if (k === "up" && +i > 0) { [o[+i - 1], o[+i]] = [o[+i], o[+i - 1]]; q.correct = q.correct.map((c) => (c === +i ? +i - 1 : c === +i - 1 ? +i : c)); } else if (k === "down" && +i < o.length - 1) { [o[+i + 1], o[+i]] = [o[+i], o[+i + 1]]; q.correct = q.correct.map((c) => (c === +i ? +i + 1 : c === +i + 1 ? +i : c)); } paint(); return; }
      const a = t.dataset.qt;
      if (["content", "answers", "class", "extra"].includes(a)) { tab = a; paint(); }
      else if (a === "newscen") scenDlg(null, (s) => { q.scenario_id = s.id; paint(); });
      else if (a === "prev") previewQ(normalizeForSave(q));
    };
    form.onchange = (e) => {
      if (e.target.id === "e-ty") { readBasic(); const t = q.qtype; if (t === "matching" && Array.isArray(q.options)) { q.options = { left: ["", ""], right: ["", ""] }; q.correct = [[0, 0], [1, 1]]; } else if (["mcq_single", "mcq_multi", "graphic"].includes(t) && !Array.isArray(q.options)) { q.options = ["", "", "", ""]; q.correct = [0]; } else if (t === "hotspot") { q.options = []; regions = []; q.correct = []; } if (t === "mcq_single" || t === "graphic") q.correct = (q.correct || []).slice(0, 1); paint(); }
      if (e.target.id === "e-im") { readBasic(); paint(); }
      if (e.target.matches(".x-opt-c") && q.qtype !== "mcq_multi") { $$(".x-opt-c", d).forEach((c) => { if (c !== e.target) c.checked = false; }); }
    };
    form.onsubmit = async (e) => {
      e.preventDefault(); readBasic(); const err = $("#e-err", d); err.textContent = ""; const row2 = normalizeForSave(q); const bad = validateQ(row2); if (bad) { err.textContent = bad; return; }
      const btn = $("[type=submit]", d); btn.disabled = true;
      try {
        const payload = { ...row2, course_id: E.course, updated_at: new Date().toISOString() }; delete payload.id;
        let saved;
        if (isNew) { payload.created_by = X.C.user.id; const { data, error } = await X.db.from("qb_questions").insert(payload).select().single(); if (error) throw error; saved = data; E.bank.unshift(saved); }
        else { const { data, error } = await X.db.from("qb_questions").update(payload).eq("id", q.id).select().single(); if (error) throw error; saved = data; E.bank = E.bank.map((r) => (r.id === saved.id ? saved : r)); }
        d.close(); repaint(); X.toast(b("تم حفظ السؤال.", "Question saved.")); if (after) after(saved);
      } catch (x) { err.textContent = errT(x); btn.disabled = false; }
    };
  }
  function normalizeForSave(q) {
    const o = { ...q }; if (!o.image_url) o.image_url = null; if (o.qtype === "mcq_single" || o.qtype === "graphic") o.correct = (o.correct || []).slice(0, 1);
    if (o.qtype === "hotspot") o.options = []; return o;
  }
  function validateQ(q) {
    if (!q.stem.trim()) return b("نص السؤال مطلوب.", "Question text is required.");
    if (q.image_url && !/^https?:\/\//i.test(q.image_url)) return b("رابط الصورة يجب أن يبدأ بـ https.", "Image link must start with https.");
    if (["mcq_single", "mcq_multi", "graphic"].includes(q.qtype)) { if (q.options.length < 2 || q.options.some((o) => !String(o).trim())) return b("أكمل الخيارات (خياران على الأقل).", "Complete the options (at least two)."); if (!q.correct.length) return b("حدّد الإجابة الصحيحة.", "Mark the correct answer."); if (q.qtype === "mcq_multi" && q.correct.length < 2) return b("متعدد الاستجابات يحتاج إجابتين صحيحتين على الأقل.", "Multiple response needs at least two correct answers."); if (q.qtype === "graphic" && !q.image_url) return b("سؤال الرسم يحتاج صورة.", "A graphic question needs an image."); }
    if (q.qtype === "matching") { if (!q.options.left || q.options.left.length < 2 || q.options.left.some((x) => !x.trim()) || q.options.right.some((x) => !x.trim())) return b("أكمل عناصر المطابقة (عنصران على الأقل).", "Complete the matching items (at least two)."); if (q.correct.length !== q.options.left.length) return b("حدّد المطابقة الصحيحة لكل عنصر.", "Set the correct match for every item."); }
    if (q.qtype === "hotspot") { if (!q.image_url) return b("سؤال النقر يحتاج صورة.", "A point-and-click question needs an image."); if (!q.correct.length) return b("ارسم منطقة إجابة واحدة على الأقل.", "Draw at least one answer region."); }
    return "";
  }
  const optionsEditor = (q) => `<div class="l-list">${q.options.map((o, i) => `<div class="q-opt"><input type="${q.qtype === "mcq_multi" ? "checkbox" : "radio"}" class="x-opt-c" id="x-c${i}" name="xc" ${q.correct.includes(i) ? "checked" : ""} aria-label="${b("صحيح", "Correct")}"><input class="x-opt" type="text" value="${esc(o)}" placeholder="${b("خيار", "Option")} ${N(i + 1)}" maxlength="500"><button type="button" class="btn btn-line sm" data-xo="up:${i}">↑</button><button type="button" class="btn btn-line sm" data-xo="down:${i}">↓</button><button type="button" class="btn btn-line sm" data-xo="del:${i}" aria-label="${b("حذف", "Delete")}">${ic("trash", 14)}</button></div>`).join("")}</div><button type="button" class="btn btn-line sm" data-xo="add:x">${ic("plus", 14)} ${b("إضافة خيار", "Add option")}</button><p class="hint">${q.qtype === "mcq_multi" ? b("حدّد كل الإجابات الصحيحة (إجابتان على الأقل). التصحيح الافتراضي في الاختبارات: كامل أو صفر.", "Mark all correct answers (at least two). Default exam scoring is all-or-nothing.") : b("حدّد الإجابة الصحيحة الوحيدة.", "Mark the single correct answer.")}</p>`;
  function matchingEditor(q) {
    const o = Array.isArray(q.options) ? { left: ["", ""], right: ["", ""] } : q.options; const map = {}; (q.correct || []).forEach((p) => (map[p[0]] = p[1]));
    return `<div class="adm-2c"><div><h4>${b("العناصر (يسار)", "Items")}</h4>${o.left.map((x, i) => `<div class="q-opt"><input class="x-ml" value="${esc(x)}" maxlength="300" placeholder="${b("عنصر", "Item")} ${N(i + 1)}"><select class="x-mm" aria-label="${b("المطابق", "Match")}"><option value="-1">—</option>${o.right.map((r, j) => `<option value="${j}" ${map[i] === j ? "selected" : ""}>${N(j + 1)}. ${esc(r.slice(0, 20))}</option>`).join("")}</select></div>`).join("")}<button type="button" class="btn btn-line sm" data-xo="add:L">${ic("plus", 14)}</button></div>
      <div><h4>${b("الخيارات (يمين)", "Targets")}</h4>${o.right.map((x, i) => `<div class="q-opt"><span>${N(i + 1)}.</span><input class="x-mr" value="${esc(x)}" maxlength="300"></div>`).join("")}<button type="button" class="btn btn-line sm" data-xo="add:R">${ic("plus", 14)}</button></div></div><p class="hint">${b("لكل عنصر في اليسار اختر ما يطابقه من اليمين (للمتدرب: سحب وإفلات أو اختيار من قائمة). التصحيح الافتراضي: كل المطابقات صحيحة أو صفر.", "Pick the matching target for each item. Default scoring: every match correct or zero.")}</p>`;
  }
  const hotspotEditor = (q, regions) => `<p class="hint">${b("أدخل رابط الصورة في تبويب المحتوى، ثم ارسم مناطق الإجابة المقبولة هنا. الإحداثيات محفوظة كنسب من حجم الصورة فلا تتأثر بحجم العرض.", "Enter the image link in Content, then draw accepted answer regions here. Coordinates are stored as fractions of the image so they survive resizing.")}</p>
    ${q.image_url ? `<div class="x-tools"><button type="button" class="btn btn-line sm" data-hs="rect">▭ ${b("مستطيل", "Rectangle")}</button><button type="button" class="btn btn-line sm" data-hs="circle">◯ ${b("دائرة/نقطة", "Circle/point")}</button><button type="button" class="btn btn-line sm" data-hs="poly">⬠ ${b("مضلّع (انقر نقاطًا ثم «إنهاء»)", "Polygon (click points then Finish)")}</button><button type="button" class="btn btn-line sm" data-hs="finish">${b("إنهاء المضلّع", "Finish polygon")}</button><button type="button" class="btn btn-line sm" data-hs="clear">${b("مسح الكل", "Clear all")}</button></div>
    <div class="x-hs" id="x-hs"><img src="${esc(q.image_url)}" alt="" draggable="false"><svg viewBox="0 0 1 1" preserveAspectRatio="none" id="x-hsvg"></svg></div><small id="x-hsn">${N(regions.length)} ${b("منطقة", "regions")}</small>` : `<p class="adm-err">${b("أضف رابط الصورة أولًا.", "Add the image link first.")}</p>`}`;
  function wireHotspot(d, regions, setR, q) {
    const box = $("#x-hs", d); if (!box) return; const svg = $("#x-hsvg", d); let tool = "rect", pts = [], start = null, tmp = null;
    const draw = () => { svg.innerHTML = regions.map((r) => r.type === "rect" ? `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>` : r.type === "circle" ? `<ellipse cx="${r.x}" cy="${r.y}" rx="${r.r}" ry="${r.r}"/>` : `<polygon points="${r.pts.map((p) => p.join(",")).join(" ")}"/>`).join("") + (tmp || "") + pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="0.008" class="pt"/>`).join(""); $("#x-hsn", d).textContent = regions.length + " " + b("منطقة", "regions"); };
    const pos = (e) => { const r = box.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    const rd = (n) => Math.round(n * 10000) / 10000; draw();
    d.querySelectorAll("[data-hs]").forEach((t) => (t.onclick = () => { const k = t.dataset.hs; if (k === "clear") { regions.length = 0; pts = []; draw(); } else if (k === "finish") { if (pts.length >= 3) { regions.push({ type: "poly", pts: pts.map((p) => [rd(p[0]), rd(p[1])]) }); } pts = []; draw(); } else { tool = k; pts = []; } }));
    box.onpointerdown = (e) => { const p = pos(e); if (tool === "poly") { pts.push(p); draw(); return; } start = p; box.setPointerCapture(e.pointerId); };
    box.onpointermove = (e) => { if (!start) return; const p = pos(e); tmp = tool === "rect" ? `<rect class="tmp" x="${Math.min(start[0], p[0])}" y="${Math.min(start[1], p[1])}" width="${Math.abs(p[0] - start[0])}" height="${Math.abs(p[1] - start[1])}"/>` : `<ellipse class="tmp" cx="${start[0]}" cy="${start[1]}" rx="${Math.hypot(p[0] - start[0], p[1] - start[1])}" ry="${Math.hypot(p[0] - start[0], p[1] - start[1])}"/>`; draw(); };
    box.onpointerup = (e) => { if (!start) return; const p = pos(e); if (tool === "rect") { const w = Math.abs(p[0] - start[0]), h = Math.abs(p[1] - start[1]); regions.push({ type: "rect", x: rd(Math.min(start[0], p[0])), y: rd(Math.min(start[1], p[1])), w: rd(Math.max(w, 0.02)), h: rd(Math.max(h, 0.02)) }); } else { const r = Math.hypot(p[0] - start[0], p[1] - start[1]); regions.push({ type: "circle", x: rd(start[0]), y: rd(start[1]), r: rd(Math.max(r, 0.02)) }); } start = null; tmp = null; setR(regions); draw(); };
  }
  function previewQ(q) {
    const opts = Array.isArray(q.options) ? q.options : [];
    X.dialog(`<div class="adm-dlgf wide"><h3>${b("معاينة السؤال", "Question preview")} <small>${typeLbl(q.qtype)}</small></h3>${q.scenario_id ? (() => { const s = E.scen.find((x) => x.id === q.scenario_id); return s ? `<div class="adm-note"><b>${esc(s.title)}</b><div>${X.C.cleanHtml(s.body)}</div></div>` : ""; })() : ""}<p class="x-stem">${esc(q.stem)}</p>${q.image_url ? `<img class="x-qimg" src="${esc(q.image_url)}" alt="">` : ""}
      ${opts.map((o, i) => `<div class="${(q.correct || []).includes(i) ? "kc-ok" : ""}">${(q.correct || []).includes(i) ? "✓" : "○"} ${esc(o)}</div>`).join("")}
      ${q.qtype === "matching" ? q.options.left.map((l, i) => `<div>${esc(l)} ⟷ <b>${esc(q.options.right[(q.correct.find((p) => p[0] === i) || [0, 0])[1]] || "")}</b></div>`).join("") : ""}
      ${q.explanation ? `<p class="hint">${esc(q.explanation)}</p>` : ""}<div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div></div>`).classList.add("wide");
  }
  function scenDlg(s, done) {
    const d = X.dialog(`<form class="adm-dlgf wide" id="scf"><h3>${s ? b("تعديل السيناريو", "Edit scenario") : b("سيناريو جديد", "New scenario")}</h3><label for="s-t">${b("العنوان *", "Title *")}</label><input id="s-t" value="${esc(s ? s.title : "")}" maxlength="200"><label for="s-b">${b("المحتوى (HTML بسيط: فقرات وجداول وقوائم)", "Content (simple HTML: paragraphs, tables, lists)")}</label><textarea id="s-b" rows="8">${esc(s ? s.body : "")}</textarea><label for="s-i">${b("صورة أو مخطط (رابط https)", "Image or diagram (https link)")}</label><input id="s-i" dir="ltr" value="${esc(s ? s.image_url || "" : "")}">
      <p id="s-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`); d.classList.add("wide");
    $("[data-close]", d).onclick = () => d.close();
    $("#scf", d).onsubmit = async (e) => { e.preventDefault(); const t = $("#s-t", d).value.trim(), im = $("#s-i", d).value.trim(); if (!t) { $("#s-err", d).textContent = b("العنوان مطلوب.", "Title required."); return; } if (im && !/^https?:\/\//i.test(im)) { $("#s-err", d).textContent = b("رابط الصورة يجب أن يبدأ بـ https.", "Image link must start with https."); return; }
      const row = { course_id: E.course, title: t, body: X.C.cleanHtml($("#s-b", d).value), image_url: im || null, updated_at: new Date().toISOString() };
      const { data, error } = s ? await X.db.from("qb_scenarios").update(row).eq("id", s.id).select().single() : await X.db.from("qb_scenarios").insert(row).select().single();
      if (error) { $("#s-err", d).textContent = errT(error); return; } E.scen = s ? E.scen.map((x) => (x.id === data.id ? data : x)) : [...E.scen, data]; d.close(); if (done) done(data); repaint(); };
  }
  function scenList() {
    const d = X.dialog(`<div class="adm-dlgf wide"><h3>${b("السيناريوهات", "Scenarios")}</h3><div class="adm-chips"><button type="button" class="btn btn-gold sm" data-sn="new">${ic("plus", 14)} ${b("سيناريو جديد", "New scenario")}</button></div><ul class="adm-mini">${E.scen.map((s) => `<li><b>${esc(s.title)}</b> · ${N(E.bank.filter((q) => q.scenario_id === s.id).length)} ${b("سؤال", "questions")} <button type="button" class="btn btn-line sm" data-sn="edit:${s.id}">${b("تعديل", "Edit")}</button></li>`).join("") || `<li>${b("لا سيناريوهات.", "No scenarios.")}</li>`}</ul><div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div></div>`); d.classList.add("wide");
    d.onclick = (e) => { const t = e.target.closest("[data-sn]"); if (!t) return; const [k, id] = t.dataset.sn.split(":"); d.close(); scenDlg(k === "edit" ? E.scen.find((s) => s.id === id) : null, () => scenList()); };
  }

  /* ---------- الاستيراد ---------- */
  const FORMATS = { aiken: "Aiken", gift: "GIFT", xml: "Moodle XML", csv: "CSV", xhtml: "XHTML" };
  const UNSUPPORTED = ["Embedded answers (Cloze)", "Missing Word", "Blackboard", "ExamView", "WebCT"];
  const strip = (h) => new DOMParser().parseFromString(String(h), "text/html").body.textContent.trim(); /* وثيقة خاملة: لا تُنفَّذ سكربتات ولا تُحمَّل صور من ملف مستورد */
  function parseAiken(t) {
    const out = [], bad = []; let cur = null;
    t.replace(/\r/g, "").split("\n").forEach((raw) => { const l = raw.trim(); if (!l) return; const o = l.match(/^([A-Fa-f])[\.\)]\s*(.+)$/), a = l.match(/^ANSWER\s*:\s*([A-Fa-f])/i);
      if (a && cur) { cur.correct = [a[1].toUpperCase().charCodeAt(0) - 65]; if (cur.options.length >= 2 && cur.correct[0] < cur.options.length) out.push(cur); else bad.push(cur.stem.slice(0, 60)); cur = null; } else if (o && cur) cur.options.push(o[2].trim()); else if (!o) { if (cur) bad.push(cur.stem.slice(0, 60)); cur = mkq(l, [], []); } });
    if (cur) bad.push(cur.stem.slice(0, 60)); return { qs: out, bad };
  }
  const mkq = (stem, options, correct, extra) => ({ qtype: correct.length > 1 ? "mcq_multi" : "mcq_single", stem, options, correct, explanation: "", reference_note: "", domain: "", topic: "", subtopic: "", difficulty: "medium", points: 1, image_url: null, keywords: [], ...extra });
  function parseGift(t) {
    const out = [], bad = [];
    t.replace(/\r/g, "").replace(/\/\/.*$/gm, "").split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x && !/^\$CATEGORY/i.test(x)).forEach((blk) => {
      blk = blk.replace(/^::[^:]*::\s*/, "").replace(/^\[\w+\]\s*/, ""); const m = blk.match(/^([\s\S]*?)\{([\s\S]*)\}\s*([\s\S]*)$/); if (!m) { bad.push(blk.slice(0, 60)); return; }
      const stem = (m[1] + " " + m[3]).replace(/\\([:=~{}#])/g, "$1").trim(), body = m[2].trim();
      if (/^(T|TRUE|F|FALSE)\b/i.test(body)) { const tr = /^(T|TRUE)/i.test(body); out.push(mkq(stem, [b("صح", "True"), b("خطأ", "False")], [tr ? 0 : 1])); return; }
      const parts = body.split(/(?=[=~])/).map((p) => p.trim()).filter(Boolean); if (!parts.some((p) => p[0] === "~")) { bad.push(stem.slice(0, 60)); return; }
      const options = [], correct = []; parts.forEach((p) => { let w = null; let s = p.slice(1).trim(); const wm = s.match(/^%(-?[\d.]+)%\s*/); if (wm) { w = +wm[1]; s = s.slice(wm[0].length); } const fb = s.indexOf("#"); if (fb >= 0) s = s.slice(0, fb); s = s.replace(/\\([:=~{}#])/g, "$1").trim(); options.push(s); if (p[0] === "=" || (w !== null && w > 0)) correct.push(options.length - 1); });
      if (options.length >= 2 && correct.length) out.push(mkq(stem, options, correct)); else bad.push(stem.slice(0, 60));
    });
    return { qs: out, bad };
  }
  function parseXml(t) {
    const out = [], bad = []; const doc = new DOMParser().parseFromString(t, "application/xml"); if (doc.querySelector("parsererror")) return { qs: [], bad: [b("ملف XML غير صالح", "Invalid XML")], fatal: true };
    let cat = ""; [...doc.querySelectorAll("question")].forEach((q) => {
      const ty = q.getAttribute("type"), tx = (sel) => { const e = q.querySelector(sel + " > text"); return e ? strip(e.textContent) : ""; };
      if (ty === "category") { cat = tx("category").split("/").pop(); return; }
      const stem = tx("questiontext"); if (!stem) { bad.push(tx("name")); return; }
      if (ty === "multichoice") { const ans = [...q.querySelectorAll(":scope > answer")], options = ans.map((a) => strip((a.querySelector("text") || {}).textContent || "")), correct = ans.map((a, i) => (+a.getAttribute("fraction") > 0 ? i : -1)).filter((i) => i >= 0); if (options.length >= 2 && correct.length) out.push(mkq(stem, options, correct, { explanation: tx("generalfeedback"), domain: cat })); else bad.push(stem.slice(0, 60)); }
      else if (ty === "truefalse") { const ans = [...q.querySelectorAll(":scope > answer")], tr = ans.find((a) => +a.getAttribute("fraction") > 0); out.push(mkq(stem, [b("صح", "True"), b("خطأ", "False")], [tr && /true/i.test((tr.querySelector("text") || {}).textContent) ? 0 : 1], { explanation: tx("generalfeedback"), domain: cat })); }
      else if (ty === "matching") {
        const subs = [...q.querySelectorAll(":scope > subquestion")], left = [], right = [], pairs = [];
        subs.forEach((sq) => { const l = strip((sq.querySelector(":scope > text") || {}).textContent || ""), r = strip((sq.querySelector(":scope > answer > text") || {}).textContent || ""); if (!r) return; let ri = right.indexOf(r); if (ri < 0) { right.push(r); ri = right.length - 1; } if (l) { left.push(l); pairs.push([left.length - 1, ri]); } });
        if (left.length >= 2 && right.length >= 2) out.push({ qtype: "matching", stem, options: { left, right }, correct: pairs, explanation: tx("generalfeedback"), reference_note: "", domain: cat, topic: "", subtopic: "", difficulty: "medium", points: 1, image_url: null, keywords: [] }); else bad.push(stem.slice(0, 60) + " (matching)");
      }
      else bad.push(stem.slice(0, 60) + " (" + ty + ")");
    }); return { qs: out, bad };
  }
  /* XHTML/HTML: أسئلة في قوائم متداخلة (سؤال ثم قائمة خيارات) أو فقرات «أ. ب. ج.» مع سطر «الإجابة: ب». الإجابة الصحيحة تُستنتج من class/data-correct أو الخط العريض أو علامة ✓ أو سطر الإجابة. */
  function parseXhtml(t) {
    const doc = new DOMParser().parseFromString(t, "text/html"), out = [], bad = [], body = doc.body; if (!body || !body.textContent.trim()) return { qs: [], bad: [b("الملف فارغ", "Empty file")], fatal: true };
    const txt = (el) => (el.textContent || "").replace(/\s+/g, " ").trim(), clean = (x) => x.replace(/^\s*(\d+|[A-Za-z]|[أ-ي])\s*[\.\)\-:]\s*/, "").replace(/\s*[✓✔]\s*$/, "").replace(/\s*\((correct|صحيح|الإجابة الصحيحة)\)\s*$/i, "").trim();
    const flagged = (li) => /(^|\s)(correct|right|answer|true|صحيح)(\s|$)/i.test(li.className || "") || li.getAttribute("data-correct") === "true" || /[✓✔]\s*$/.test(txt(li)) || /\((correct|صحيح|الإجابة الصحيحة)\)\s*$/i.test(txt(li)) || (!!li.querySelector("b, strong") && txt(li.querySelector("b, strong")) === txt(li));
    const letterIdx = (x) => { const m = String(x).trim().match(/^[A-Za-z]|^[أ-ي]/); if (!m) return -1; const c = m[0]; return /[A-Za-z]/.test(c) ? c.toUpperCase().charCodeAt(0) - 65 : "أبجدهوزحطي".indexOf(c); };
    const nodes = [...body.querySelectorAll(".question, [data-question], li")].filter((n) => { const l = [...n.children].find((c) => /^(UL|OL)$/.test(c.tagName)); return l && l.querySelectorAll(":scope > li").length >= 2; });
    const done = new Set();
    nodes.forEach((n) => {
      if ([...done].some((d) => d.contains(n))) return; const list = [...n.children].find((c) => /^(UL|OL)$/.test(c.tagName)), lis = [...list.querySelectorAll(":scope > li")];
      const clone = n.cloneNode(true); const cl = [...clone.children].find((c) => /^(UL|OL)$/.test(c.tagName)); if (cl) cl.remove();
      let ans = ""; const am = clone.textContent.match(/(?:Answer|ANSWER|الإجابة|الاجابة)s*[:：]s*([A-Za-zأ-ي])/); if (am) ans = am[1];
      const stem = clean(txt(clone).replace(/(?:Answer|ANSWER|الإجابة|الاجابة)s*[:：]s*S*/g, "")), options = lis.map((li) => clean(txt(li))), correct = lis.map((li, i) => (flagged(li) ? i : -1)).filter((i) => i >= 0);
      if (!correct.length && ans) { const i = letterIdx(ans); if (i >= 0 && i < options.length) correct.push(i); }
      done.add(n);
      if (stem && options.length >= 2 && options.every(Boolean) && correct.length) out.push(mkq(stem, options, correct)); else bad.push((stem || txt(n)).slice(0, 60));
    });
    if (!out.length && !bad.length) { /* وضع النص: كل فقرة/سطر؛ سؤال ثم خيارات أ. ب. ج. ثم «الإجابة: X» */
      const lines = (new DOMParser().parseFromString(body.innerHTML.replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, "\n"), "text/html").body.textContent).replace(/\r/g, "").split("\n").map((x) => x.trim()).filter(Boolean); let cur = null;
      lines.forEach((l) => { const o = l.match(/^([A-Fa-f])[\.\)]\s*(.+)$/), a = l.match(/^(?:Answer|ANSWER|الإجابة|الاجابة)\s*[:：]\s*([A-Fa-f])/);
        if (a && cur) { cur.correct = [a[1].toUpperCase().charCodeAt(0) - 65]; if (cur.options.length >= 2 && cur.correct[0] < cur.options.length) out.push(cur); else bad.push(cur.stem.slice(0, 60)); cur = null; } else if (o && cur) cur.options.push(o[2].trim()); else if (!o) { if (cur) bad.push(cur.stem.slice(0, 60)); cur = mkq(l.replace(/^\d+\s*[\.\)]\s*/, ""), [], []); } });
      if (cur) bad.push(cur.stem.slice(0, 60));
    }
    return { qs: out, bad };
  }
  function parseCsv(t) {
    const rows = parseRows(t.replace(/^﻿/, "")), out = [], bad = []; if (rows.length < 2) return { qs: [], bad: [b("الملف بلا بيانات", "No data rows")], fatal: true };
    const h = rows[0].map((x) => x.trim().toLowerCase()), ix = (...n) => h.findIndex((x) => n.includes(x)), iq = ix("question", "stem", "q", "السؤال"), ia = ix("answer", "answers", "correct", "الإجابة"); if (iq < 0 || ia < 0) return { qs: [], bad: [b("الأعمدة المطلوبة: question وanswer وoption1…", "Required columns: question, answer, option1…")], fatal: true };
    const io = h.map((x, i) => (/^(option|choice|opt)\s*\d*$/.test(x) ? i : -1)).filter((i) => i >= 0), g = (r, i) => (i >= 0 ? (r[i] || "").trim() : ""), iex = ix("explanation", "why", "الشرح"), idm = ix("domain", "المجال"), itp = ix("topic", "الموضوع"), idf = ix("difficulty", "الصعوبة"), ipt = ix("points", "الدرجة");
    rows.slice(1).forEach((r) => { const options = io.map((i) => g(r, i)).filter(Boolean), correct = g(r, ia).split(/[|;]/).map((x) => x.trim()).filter(Boolean).map((a) => (/^[A-Fa-f]$/.test(a) ? a.toUpperCase().charCodeAt(0) - 65 : (+a || 0) - 1));
      if (g(r, iq) && options.length >= 2 && correct.length && correct.every((c) => c >= 0 && c < options.length)) out.push(mkq(g(r, iq), options, correct, { explanation: g(r, iex), domain: g(r, idm), topic: g(r, itp), difficulty: ["easy", "medium", "hard"].includes(g(r, idf)) ? g(r, idf) : "medium", points: +g(r, ipt) || 1 })); else bad.push(g(r, iq).slice(0, 60) || b("صف فارغ", "empty row")); });
    return { qs: out, bad };
  }
  function parseRows(t) { const rows = []; let row = [], cur = "", q = false; const h = t.split(/\r?\n/)[0] || "", dl = h.includes(";") && !h.includes(",") ? ";" : ","; const push = () => { row.push(cur); cur = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; };
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === dl) { row.push(cur); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; push(); } else cur += c; }
    if (cur || row.length) push(); return rows; }
  const detect = (name, t) => (/\.xml$/i.test(name) || /^\s*<\?xml|<quiz/i.test(t) ? (/<quiz/i.test(t) ? "xml" : "xhtml") : /\.(x?html?)$/i.test(name) || /^\s*<!doctype html|^\s*<html/i.test(t) ? "xhtml" : /\.csv$/i.test(name) ? "csv" : /ANSWER\s*:/i.test(t) ? "aiken" : /\{[\s\S]*?[=~]/.test(t) ? "gift" : "aiken");
  function importDlg() {
    let items = [], rep = null, fmt = "aiken";
    const d = X.dialog('<form class="adm-dlgf wide" id="imf"></form>'); d.classList.add("wide"); const form = $("#imf", d);
    const paint = () => {
      form.innerHTML = `<h3>${b("استيراد أسئلة إلى بنك الدورة", "Import questions into the course bank")}</h3>${rep ? reportHtml() : `
        <div class="adm-2c"><div><label for="i-f">${b("الملف", "File")}</label><input id="i-f" type="file" accept=".txt,.csv,.xml,.gift,.html,.htm,.xhtml,text/plain,text/csv,text/xml,text/html,application/xhtml+xml"></div><div><label for="i-fmt">${b("الصيغة (تُكتشف تلقائيًا)", "Format (auto-detected)")}</label><select id="i-fmt">${Object.entries(FORMATS).map(([k, v]) => `<option value="${k}" ${fmt === k ? "selected" : ""}>${v}</option>`).join("")}</select></div></div>
        <p class="hint">${b("المدعوم فعليًا: Aiken وGIFT (اختيار من متعدد وصح/خطأ) وMoodle XML (multichoice وtruefalse وmatching) وCSV وXHTML (قوائم متداخلة أو فقرات «أ. ب. ج.» مع «الإجابة: X»؛ الصحيح يُستنتج من class أو الخط العريض أو ✓). غير مدعوم حاليًا: ", "Actually supported: Aiken, GIFT (multiple choice and true/false), Moodle XML (multichoice, truefalse, matching), CSV and XHTML (nested lists or A./B./C. paragraphs with 'Answer: X'; correct is inferred from class, bold or ✓). Not supported yet: ")}${UNSUPPORTED.join("، ")}.</p>
        <div id="i-prev">${items.length ? previewHtml() : ""}</div>`}
        <p id="i-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button>${!rep && items.length ? `<button type="submit" class="btn btn-gold sm">${b("استيراد المحدد", "Import selected")}</button>` : ""}</div>`;
      $("[data-close]", d).onclick = () => d.close(); const f = $("#i-f", d); if (f) f.onchange = parse; const s = $("#i-fmt", d); if (s) s.onchange = () => { fmt = s.value; if (lastText) parse(null, true); };
    };
    let lastText = "", lastName = "", rawBad = [];
    const existing = new Set(E.bank.map((r) => norm(r.stem)));
    async function parse(e, reuse) {
      const err = $("#i-err", d); err.textContent = ""; if (!reuse) { const f = e.target.files[0]; if (!f) return; if (f.size > 2 * 1048576) { err.textContent = b("الملف كبير (الحد 2 ميغابايت).", "File too large (2 MB)."); return; } lastText = await f.text(); lastName = f.name; fmt = detect(f.name, lastText); }
      const res = { aiken: parseAiken, gift: parseGift, xml: parseXml, csv: parseCsv, xhtml: parseXhtml }[fmt](lastText); rawBad = res.bad; const seen = new Set();
      items = res.qs.map((q) => { const k = norm(q.stem); const dup = existing.has(k) || seen.has(k); seen.add(k); return { q, on: !dup, dup, exam: "" }; });
      if (res.fatal) err.textContent = res.bad[0]; paint(); if (!items.length && !res.fatal) $("#i-err", d).textContent = b("لم أتعرف على أسئلة صالحة في الملف بهذه الصيغة.", "No valid questions recognised in this format.");
    }
    const examOpts = (cur) => `<option value="">${b("— بنك الأسئلة فقط —", "— Bank only —")}</option>` + ["domain", "full"].map((kd) => { const l = E.exams.filter((x) => x.kind === kd && x.status !== "archived"); return l.length ? `<optgroup label="${kd === "full" ? b("الاختبارات الشاملة", "Full-length exams") : b("اختبارات المجالات", "Domain exams")}">${l.map((x) => `<option value="${esc(x.id)}" ${cur === x.id ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</optgroup>` : ""; }).join("");
    const previewHtml = () => `<div class="adm-2c"><div><label for="i-dm">${b("المجال لكل الأسئلة (اختياري)", "Domain for all (optional)")}</label><input id="i-dm" list="x-doms2"><datalist id="x-doms2">${domains().map((x) => `<option value="${esc(x)}">`).join("")}</datalist></div><div><label for="i-tp">${b("الموضوع (اختياري)", "Topic (optional)")}</label><input id="i-tp"></div></div>
      <label for="i-ex">${b("إضافة كل الأسئلة المحددة إلى اختبار (اختياري، ويمكن تخصيص اختبار لكل سؤال)", "Add all selected questions to an exam (optional; override per question)")}</label><select id="i-ex">${examOpts("")}</select>
      <p><b>${N(items.length)}</b> ${b("سؤال مستخرج", "questions parsed")} · <b>${N(rawBad.length)}</b> ${b("تعذّر تحليله", "could not be parsed")} · <b>${N(items.filter((i) => i.dup).length)}</b> ${b("مكرر", "duplicates")}</p>
      <div class="adm-tblw"><table class="adm-tbl"><thead><tr><th></th><th>${b("السؤال", "Question")}</th><th>${b("النوع", "Type")}</th><th>${b("الخيارات", "Options")}</th><th>${b("نقل إلى اختبار", "Send to exam")}</th><th>${b("ملاحظة", "Note")}</th></tr></thead><tbody>${items.slice(0, 200).map((it, i) => `<tr><td><input type="checkbox" data-imp="${i}" ${it.on ? "checked" : ""}></td><td>${esc(it.q.stem.slice(0, 100))}</td><td>${typeLbl(it.q.qtype)}</td><td>${it.q.qtype === "matching" ? N(it.q.correct.length) + " " + b("أزواج", "pairs") : N(it.q.options.length) + " · ✓ " + it.q.correct.map((c) => String.fromCharCode(65 + c)).join(",")}</td><td><select class="x-imp-ex" data-impx="${i}" aria-label="${b("نقل إلى اختبار", "Send to exam")}">${examOpts(it.exam)}</select></td><td>${it.dup ? `<span class="abadge ss-pending">${b("مكرر", "Duplicate")}</span>` : ""}</td></tr>`).join("")}</tbody></table></div>${rawBad.length ? `<details><summary>${b("أخطاء التحليل", "Parse errors")} (${N(rawBad.length)})</summary><ul class="adm-mini">${rawBad.slice(0, 30).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`;
    const reportHtml = () => `<div class="adm-note"><h4>${b("تقرير الاستيراد", "Import report")}</h4><dl class="adm-dl"><div><dt>${b("تم استيراده", "Imported")}</dt><dd>${N(rep.ok)}</dd></div><div><dt>${b("أُضيف إلى اختبارات", "Added to exams")}</dt><dd>${N(rep.toExam || 0)}</dd></div><div><dt>${b("استُبعد", "Excluded")}</dt><dd>${N(rep.skipped)}</dd></div><div><dt>${b("تعذّر تحليله", "Unparsed")}</dt><dd>${N(rep.bad)}</dd></div><div><dt>${b("فشل الحفظ", "Failed")}</dt><dd>${N(rep.fail)}</dd></div></dl>${rep.errs.length ? `<ul class="adm-mini">${rep.errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`;
    paint();
    form.onchange = (e) => { if (e.target.dataset.imp !== undefined) items[+e.target.dataset.imp].on = e.target.checked; if (e.target.dataset.impx !== undefined) items[+e.target.dataset.impx].exam = e.target.value; };
    form.onsubmit = async (e) => {
      e.preventDefault(); if (rep) return; const pick = items.filter((i) => i.on); if (!pick.length) { $("#i-err", d).textContent = b("لم تحدد أسئلة.", "No questions selected."); return; }
      const dm = $("#i-dm", d).value.trim(), tp = $("#i-tp", d).value.trim(), btn = $("[type=submit]", d); btn.disabled = true;
      const rows = pick.map((i) => ({ ...i.q, domain: dm || i.q.domain || "", topic: tp || i.q.topic || "", course_id: E.course, source: "imported", created_by: X.C.user.id })); let ok = 0, fail = 0, toExam = 0; const errs = [], glob = $("#i-ex", d).value, byExam = {};
      for (let k = 0; k < rows.length; k += 50) { const { data, error } = await X.db.from("qb_questions").insert(rows.slice(k, k + 50)).select(); if (error) { fail += Math.min(50, rows.length - k); errs.push(errT(error)); } else { ok += data.length; E.bank.unshift(...data); data.forEach((q, j) => { const ex = (pick[k + j] && pick[k + j].exam) || glob; if (ex) (byExam[ex] = byExam[ex] || []).push(q.id); }); } }
      for (const exId of Object.keys(byExam)) { const have = new Set(qsOf(exId).map((r) => r.question_id)), start = qsOf(exId).length, er = byExam[exId].filter((id) => !have.has(id)).map((id, i) => ({ exam_id: exId, question_id: id, pos: start + i + 1 })); if (!er.length) continue; const { error } = await X.db.from("exam_questions").insert(er); if (error) errs.push(errT(error)); else { E.eq.push(...er); toExam += er.length; } }
      rep = { ok, skipped: items.length - pick.length, bad: rawBad.length, fail, errs, toExam }; paint(); repaint(); X.toast(N(ok) + b(" سؤال مستورد.", " questions imported."));
    };
  }

  /* ---------- التصدير ---------- */
  const esx = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const gEsc = (s) => String(s).replace(/([~=#{}:])/g, "\\$1");
  function exportQs(rows, fmt) {
    const mcq = rows.filter((r) => ["mcq_single", "mcq_multi", "graphic"].includes(r.qtype)), skipped = rows.filter((r) => !mcq.includes(r)); let text = "", name = "questions-" + E.course, mime = "text/plain", unsupported = [];
    if (fmt === "aiken") { const ok = mcq.filter((r) => r.correct.length === 1 && r.options.length <= 6); unsupported = [...skipped, ...mcq.filter((r) => !ok.includes(r))]; text = ok.map((r) => r.stem.replace(/\n/g, " ") + "\n" + r.options.map((o, i) => String.fromCharCode(65 + i) + ". " + o).join("\n") + "\nANSWER: " + String.fromCharCode(65 + r.correct[0])).join("\n\n"); name += ".txt"; }
    else if (fmt === "gift") { unsupported = skipped; text = mcq.map((r, i) => "::Q" + (i + 1) + ":: " + gEsc(r.stem.replace(/\n/g, " ")) + " {\n" + (r.correct.length === 1 ? r.options.map((o, k) => (k === r.correct[0] ? "=" : "~") + gEsc(o)).join("\n") : r.options.map((o, k) => "~%" + (r.correct.includes(k) ? (100 / r.correct.length).toFixed(5) : "-100") + "%" + gEsc(o)).join("\n")) + "\n}").join("\n\n"); name += ".gift.txt"; }
    else if (fmt === "xml") { unsupported = skipped; text = '<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n' + mcq.map((r) => `<question type="multichoice"><name><text>${esx(r.stem.slice(0, 80))}</text></name><questiontext format="html"><text><![CDATA[${r.stem}]]></text></questiontext><generalfeedback format="html"><text><![CDATA[${r.explanation}]]></text></generalfeedback><defaultgrade>${r.points}</defaultgrade><single>${r.correct.length === 1}</single><shuffleanswers>1</shuffleanswers>${r.options.map((o, k) => `<answer fraction="${r.correct.includes(k) ? (r.correct.length === 1 ? 100 : (100 / r.correct.length).toFixed(5)) : (r.correct.length === 1 ? 0 : -100)}" format="html"><text>${esx(o)}</text></answer>`).join("")}</question>`).join("\n") + "\n</quiz>"; name += ".xml"; mime = "text/xml"; }
    else { const cell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; text = "﻿" + [["type", "question", "options_json", "correct_json", "image_url", "explanation", "domain", "topic", "subtopic", "difficulty", "points", "keywords", "status", "source"], ...rows.map((r) => [r.qtype, r.stem, JSON.stringify(r.options), JSON.stringify(r.correct), r.image_url || "", r.explanation, r.domain, r.topic, r.subtopic, r.difficulty, r.points, (r.keywords || []).join("|"), r.status, r.source])].map((r) => r.map(cell).join(",")).join("\r\n"); name += ".csv"; mime = "text/csv"; }
    const url = URL.createObjectURL(new Blob([text], { type: mime + ";charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { exported: fmt === "csv" ? rows.length : rows.length - unsupported.length, unsupported };
  }
  function exportDlg(preset) {
    const d = X.dialog(`<form class="adm-dlgf" id="exf"><h3>${b("تصدير الأسئلة", "Export questions")}</h3><label for="x-fmt">${b("الصيغة", "Format")}</label><select id="x-fmt"><option value="csv">CSV (${b("كل الأنواع", "all types")})</option><option value="aiken">Aiken</option><option value="gift">GIFT</option><option value="xml">Moodle XML</option></select>
      <label for="x-sc">${b("النطاق", "Scope")}</label><select id="x-sc"><option value="filter">${b("حسب الفلاتر الحالية", "Current filters")} (${N(bankFiltered().length)})</option><option value="all">${b("كل الأسئلة", "All questions")} (${N(E.bank.length)})</option>${E.sel.size ? `<option value="sel" selected>${b("المحدد", "Selected")} (${N(E.sel.size)})</option>` : ""}</select>
      <p class="hint">${b("Aiken وGIFT وMoodle XML تدعم أسئلة الاختيار فقط؛ تُستبعد الأنواع الأخرى (مطابقة، نقر) ويُذكر ذلك في التقرير. CSV يحفظ كل الأنواع بما فيها الإحداثيات (JSON). الصور تُصدَّر كروابط.", "Aiken, GIFT and Moodle XML support choice questions only; other types (matching, point-and-click) are skipped and reported. CSV keeps all types including coordinates (JSON). Images are exported as links.")}</p><div id="x-rep"></div>
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm">${b("تصدير", "Export")}</button></div></form>`); $("[data-close]", d).onclick = () => d.close();
    $("#exf", d).onsubmit = (e) => { e.preventDefault(); const sc = $("#x-sc", d).value, rows = sc === "all" ? E.bank : sc === "sel" ? E.bank.filter((r) => E.sel.has(r.id)) : bankFiltered(); if (!rows.length) { $("#x-rep", d).textContent = b("لا أسئلة للتصدير.", "Nothing to export."); return; } const r = exportQs(rows, $("#x-fmt", d).value);
      $("#x-rep", d).innerHTML = `<div class="adm-note"><b>${N(r.exported)}</b> ${b("سؤال صُدِّر", "exported")}${r.unsupported.length ? ` · <b>${N(r.unsupported.length)}</b> ${b("لم تدعمه الصيغة وتم استبعاده:", "not supported by the format and skipped:")}<ul class="adm-mini">${r.unsupported.slice(0, 8).map((q) => `<li>${esc(q.stem.slice(0, 60))} (${typeLbl(q.qtype)})</li>`).join("")}</ul>` : ""}</div>`; };
  }

  /* ---------- الاختبارات (مجالات / شاملة) ---------- */
  const ecount = (e) => qsOf(e.id).length;
  function examsList(kind) {
    const list = E.exams.filter((e) => e.kind === kind), st = (n, l) => `<div class="adm-stat"><div><b>${N(n)}</b><small>${l}</small></div></div>`;
    return `${back()}<h2 class="kc-h">${lang(KINDS[kind])}</h2><div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-k="x_enew" data-a="${kind}">${ic("plus", 16)} ${b("إنشاء اختبار", "Create exam")}</button></div>
      <div class="adm-stats kc-stats">${st(list.length, b("الإجمالي", "Total"))}${st(list.filter((e) => e.status === "published").length, b("منشورة", "Published"))}${st(list.filter((e) => e.status === "draft").length, b("مسودة", "Draft"))}${st(list.filter((e) => e.status !== "archived" && ecount(e) === 0 && !(e.distribution || []).length).length, b("تحتاج مراجعة (بلا أسئلة)", "Need review (no questions)"))}</div>
      ${list.length ? `<div class="kc-grid">${list.map((e) => `<article class="kc-card"><div class="kc-b"><h3>${esc(e.title)}</h3><p>${esc(e.description || "—")}</p><ul class="kc-meta"><li>${stBadge(e.status)}</li><li>${ic("check", 15)} ${N(ecount(e) || (e.distribution || []).reduce((a, x) => a + (+x.count || 0), 0))} ${b("سؤال", "questions")} · ${lang(MODES[e.mode])}</li><li>${ic("calendar", 15)} ${e.duration_min ? N(e.duration_min) + " " + b("دقيقة", "min") : b("بلا مدة", "No time limit")} · ${b("نجاح", "pass")} ${N(e.pass_pct)}%</li></ul>
        <div class="kc-act"><button type="button" class="btn btn-gold sm" data-k="x_eopen" data-a="${e.id}">${b("إدارة", "Manage")}</button><div class="kebab"><button type="button" class="kb" data-menu="xe-${e.id}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button><ul class="kmenu" role="menu" hidden>
          <li><button type="button" role="menuitem" data-k="x_eprev" data-a="${e.id}">${b("معاينة", "Preview")}</button></li>${e.status === "published" ? `<li><button type="button" role="menuitem" data-k="x_estatus" data-a="${e.id}:draft">${b("إلغاء النشر", "Unpublish")}</button></li>` : e.status === "draft" ? `<li><button type="button" role="menuitem" data-k="x_estatus" data-a="${e.id}:published">${b("نشر", "Publish")}</button></li>` : `<li><button type="button" role="menuitem" data-k="x_estatus" data-a="${e.id}:draft">${b("استعادة", "Restore")}</button></li>`}<li><button type="button" role="menuitem" data-k="x_edup" data-a="${e.id}">${b("نسخ", "Duplicate")}</button></li>${e.status !== "archived" ? `<li><button type="button" role="menuitem" data-k="x_estatus" data-a="${e.id}:archived">${b("أرشفة", "Archive")}</button></li>` : ""}<li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-k="x_edel" data-a="${e.id}">${b("حذف", "Delete")}</button></li></ul></div></div></div></article>`).join("")}</div>` : `<div class="adm-empty">${ic("clipboard", 32)}<h3>${b("لا اختبارات بعد", "No exams yet")}</h3><p>${b("أنشئ أول اختبار.", "Create the first exam.")}</p></div>`}`;
  }
  const ETABS = [["basic", "المعلومات الأساسية", "Basics"], ["questions", "الأسئلة", "Questions"], ["blueprint", "توزيع المجالات", "Domain blueprint"], ["time", "الوقت", "Time"], ["score", "الدرجات والتصحيح", "Scoring"], ["attempts", "المحاولات", "Attempts"], ["protect", "الحماية", "Protection"], ["results", "عرض النتائج", "Result display"], ["publish", "الوصول والنشر", "Access & publish"], ["stats", "نتائج المتدربين", "Learner results"]];
  function examEditor() {
    const e = E.exams.find((x) => x.id === E.exam); if (!e) { E.exam = null; return examsList(E.sub); }
    const dt = (v) => (v ? new Date(v).toISOString().slice(0, 16) : ""), pr = e.protection || {};
    const field = {
      basic: `<label for="xe-t">${b("اسم الاختبار *", "Exam name *")}</label><input id="xe-t" value="${esc(e.title)}" maxlength="200"><label for="xe-d">${b("الوصف", "Description")}</label><textarea id="xe-d" rows="2">${esc(e.description)}</textarea><label for="xe-i">${b("تعليمات الاختبار", "Instructions")}</label><textarea id="xe-i" rows="4">${esc(e.instructions)}</textarea>
        <div class="adm-2c"><div><label for="xe-dm">${b("المجال", "Domain")}</label><input id="xe-dm" value="${esc(e.domain)}"></div><div><label for="xe-lv">${b("المستوى", "Level")}</label><input id="xe-lv" value="${esc(e.level)}"></div></div><label for="xe-c">${b("صورة غلاف (رابط https)", "Cover (https link)")}</label><input id="xe-c" dir="ltr" value="${esc(e.cover_url || "")}">
        <label for="xe-m">${b("نمط الاختبار", "Exam mode")}</label><select id="xe-m">${Object.keys(MODES).map((k) => `<option value="${k}" ${e.mode === k ? "selected" : ""}>${lang(MODES[k])}</option>`).join("")}</select><p class="hint">${b("نمط CBT وحده يعرض أسئلة النقر والتحديد على الصورة. أسئلة الماتشنق (المطابقة) متاحة في كل الأنماط.", "Only CBT mode shows point-and-click questions. Matching questions are available in every mode.")}</p>
        <label for="xe-u">${b("ربط بوحدة (اختياري)", "Link to module (optional)")}</label><select id="xe-u"><option value="">${b("الدورة كلها", "Whole course")}</option>${X.unitsOf(E.course).map((u) => `<option value="${esc(u.course_id)}" ${e.unit_id === u.course_id ? "selected" : ""}>${esc(u.title)}</option>`).join("")}</select>`,
      time: `<label for="xe-du">${b("مدة الاختبار بالدقائق (فارغ = بلا مدة)", "Duration in minutes (empty = untimed)")}</label><input id="xe-du" type="number" min="1" value="${e.duration_min || ""}"><p class="hint">${b("يُحتسب الوقت في الخادم من لحظة بدء المتدرب، وعند انتهائه يُسلَّم الاختبار تلقائيًا بالإجابات المحفوظة. المؤقت في الواجهة للعرض فقط.", "Time is counted on the server from the learner's start; at expiry the exam is submitted automatically with saved answers. The on-screen timer is display-only.")}</p>`,
      score: `<label for="xe-sc">${b("نظام التصحيح للمتعدد والمطابقة", "Scoring for multi-response and matching")}</label><select id="xe-sc"><option value="all_or_nothing" ${e.scoring === "all_or_nothing" ? "selected" : ""}>${b("كامل أو صفر (All-or-Nothing) — الافتراضي", "All-or-nothing — default")}</option><option value="partial" ${e.scoring === "partial" ? "selected" : ""}>${b("تصحيح جزئي (للاختبارات التدريبية)", "Partial credit (for practice exams)")}</option></select>
        <div class="adm-2c"><div><label for="xe-p">${b("درجة النجاح %", "Pass mark %")}</label><input id="xe-p" type="number" min="1" max="100" value="${e.pass_pct}"></div><div><label for="xe-pk">${b("عدد الأسئلة (اختيار عشوائي من القائمة، فارغ = الكل)", "Question count (random pick, empty = all)")}</label><input id="xe-pk" type="number" min="1" value="${e.pick_count || ""}"></div></div>
        ${chk("xe-sq", b("ترتيب الأسئلة عشوائي (مع بقاء أسئلة السيناريو متجاورة)", "Shuffle questions (scenario groups stay together)"), e.shuffle_questions)}${chk("xe-so", b("ترتيب الخيارات عشوائي", "Shuffle options"), e.shuffle_options)}
        <p class="hint">${b("الدرجة الكلية = مجموع درجات الأسئلة (تُعدَّل لكل سؤال في تبويب الأسئلة). متعدد الاستجابات بكامل أو صفر: لا درجة إن نقصت إجابة صحيحة أو زادت خاطئة.", "Total = sum of question points (editable per question in Questions). All-or-nothing multi-response: no credit if a correct answer is missing or a wrong one is added.")}</p>`,
      attempts: `<label for="xe-at">${b("عدد المحاولات (فارغ = غير محدود)", "Attempts allowed (empty = unlimited)")}</label><input id="xe-at" type="number" min="1" value="${e.max_attempts || ""}">${chk("xe-rq", b("اختبار إلزامي", "Required exam"), e.required)}<p class="hint">${b("الاختبار الإلزامي والربط بالشهادة: الحقل محفوظ ولا يؤثر بعد على شروط إكمال الدورة.", "Required flag is stored; it does not affect course completion rules yet.")}</p>`,
      protect: `${chk("xe-pc", b("الحد من نسخ نص الأسئلة وتحديده والنقر الأيمن", "Limit copying, text selection and right-click"), pr.block_copy)}${chk("xe-pl", b("تحذير عند مغادرة الصفحة أو فقدان التركيز (يُسجَّل في المحاولة)", "Warn on leaving the page / losing focus (logged in the attempt)"), pr.warn_leave)}${chk("xe-pw", b("علامة مائية باسم المتدرب وبريده", "Watermark with learner name and email"), pr.watermark)}${chk("xe-ps", b("تحذير قبل البدء بأن المحتوى محمي (الحد من التقاط الشاشة والتنبيه)", "Pre-start notice that content is protected (screen-capture deterrence)"), pr.warn_capture)}
        <p class="hint">${b("لا يمكن لأي موقع منع التقاط الشاشة أو تصوير الجهاز بالكامل؛ هذه ضوابط ردع وتنبيه وعلامات مائية. الحماية الفعلية: الإجابات الصحيحة لا تُرسَل للمتصفح أبدًا، والتصحيح والوقت في الخادم، والجداول لا تُقرأ إلا بصلاحية.", "No website can fully prevent screen capture or photographing a screen; these are deterrents, warnings and watermarks. Real protection: correct answers never reach the browser, grading and timing are server-side, and tables are readable only with permission.")}</p>`,
      results: `${chk("xe-rs", b("إظهار الدرجة والنتيجة للمتدرب بعد التسليم", "Show score and result after submission"), e.show_score)}${chk("xe-ra", b("إظهار الإجابات الصحيحة في المراجعة بعد التسليم", "Show correct answers in post-exam review"), e.show_answers)}${chk("xe-re", b("إظهار شرح الإجابات في المراجعة", "Show explanations in review"), e.show_explanations)}<p class="hint">${b("الإجابات والشرح لا تُعرض أثناء الاختبار أبدًا، ولا تُرسَل للمتصفح إلا بعد التسليم وبحسب هذه الإعدادات.", "Answers and explanations are never shown during the exam, and are sent to the browser only after submission as configured here.")}</p>`,
      publish: `<div class="adm-2c"><div><label for="xe-af">${b("متاح من", "Available from")}</label><input id="xe-af" type="datetime-local" value="${dt(e.available_from)}"></div><div><label for="xe-at2">${b("يُغلق في", "Closes at")}</label><input id="xe-at2" type="datetime-local" value="${dt(e.available_to)}"></div></div><p>${b("الحالة", "Status")}: ${stBadge(e.status)}</p><p class="hint">${b("يشترط الوصول اشتراكًا فعّالًا في الدورة إن كانت مقيّدة.", "Access requires an active subscription when the course is gated.")}</p>`
    };
    const body = E.etab === "questions" ? eqTab(e) : E.etab === "blueprint" ? blueprintTab(e) : E.etab === "stats" ? statsTab(e) : `<form id="xexf" class="adm-dlgf kc-set">${field[E.etab] || ""}<p id="xe-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`;
    return `<button type="button" class="btn btn-line sm" data-k="x_eback">${ic("arrow", 16, "flip")} ${lang(KINDS[e.kind])}</button><div class="kc-wh"><h2>${esc(e.title)} ${stBadge(e.status)}</h2><div class="adm-hbtns"><button type="button" class="btn btn-line sm" data-k="x_eprev" data-a="${e.id}">${ic("search", 16)} ${b("معاينة", "Preview")}</button>${e.status === "published" ? `<button type="button" class="btn btn-line sm" data-k="x_estatus" data-a="${e.id}:draft">${b("إلغاء النشر", "Unpublish")}</button>` : `<button type="button" class="btn btn-gold sm" data-k="x_estatus" data-a="${e.id}:published">${b("نشر", "Publish")}</button>`}</div></div>
      <div class="adm-tabs kc-tabs" role="tablist">${ETABS.filter((t) => t[0] !== "blueprint" || e.kind === "full").map((t) => `<button type="button" role="tab" class="${E.etab === t[0] ? "on" : ""}" data-k="x_etab" data-a="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div><div class="kc-body">${body}</div>`;
  }
  const chk = (id, label, on) => `<label class="chk"><input id="${id}" type="checkbox" ${on ? "checked" : ""}> ${label}</label>`;
  const optText = (o) => (o && typeof o === "object" ? o.text || o.label || o.html || "" : o == null ? "" : o);
  function qDetail(q) {
    const o = q.options, cor = Array.isArray(q.correct) ? q.correct : [];
    let h = "";
    if (q.image_url) h += `<img class="x-qd-img" src="${esc(q.image_url)}" alt="" loading="lazy">`;
    if (q.qtype === "matching" && o && Array.isArray(o.left)) h += `<ul class="x-qd-l">${o.left.map((l, i) => { const p = cor.find((x) => Array.isArray(x) && x[0] === i); return `<li><span>${esc(optText(l))}</span> <b>⇄</b> <span class="ok">${p ? esc(optText((o.right || [])[p[1]])) : "—"}</span></li>`; }).join("")}</ul>${(o.right || []).length > o.left.length ? `<small>${b("خيارات إضافية", "Extra choices")}: ${esc((o.right || []).filter((r, i) => !cor.some((x) => Array.isArray(x) && x[1] === i)).map(optText).join("، "))}</small>` : ""}`;
    else if (Array.isArray(o) && o.length) h += `<ul class="x-qd-l">${o.map((t, i) => `<li class="${cor.includes(i) ? "ok" : ""}"><span class="x-qd-k">${String.fromCharCode(65 + i)}</span> ${esc(String(optText(t)))}${cor.includes(i) ? " ✓" : ""}</li>`).join("")}</ul>`;
    else if (o && Array.isArray(o.regions)) h += `<small>${b("منطقة نقر", "Hotspot")}: ${N(o.regions.length)} ${b("مناطق", "regions")}</small>`;
    if (q.explanation) h += `<p class="x-qd-ex"><b>${b("الشرح", "Explanation")}:</b> ${esc(String(q.explanation).slice(0, 400))}</p>`;
    return h || `<small>${b("لا خيارات", "No options")}</small>`;
  }
  function eqTab(e) {
    const rows = qsOf(e.id).map((r) => ({ r, q: E.bank.find((x) => x.id === r.question_id) })).filter((x) => x.q); const total = rows.reduce((a, x) => a + (+x.r.points || +x.q.points), 0);
    return `<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-k="x_eaddbank">${ic("layers", 16)} ${b("إضافة من بنك الأسئلة", "Add from bank")}</button><button type="button" class="btn btn-line sm" data-k="x_eaddnew">${ic("plus", 16)} ${b("إضافة سؤال جديد", "Add new question")}</button></div>
      <p><b>${N(rows.length)}</b> ${b("سؤال", "questions")} · ${b("الدرجة الكلية", "Total points")}: <b>${N(total)}</b>${e.pick_count ? ` · ${b("يُسحب عشوائيًا", "random pick")} ${N(e.pick_count)}` : ""}</p>
      ${rows.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>#</th><th>${b("السؤال", "Question")}</th><th class="hide-m">${b("النوع", "Type")}</th><th class="hide-m">${b("المجال", "Domain")}</th><th>${b("الدرجة", "Pts")}</th><th class="col-a"></th></tr></thead><tbody>${rows.map((x, i) => `<tr><td>${N(i + 1)}</td><td><details class="x-qd"><summary>${esc(x.q.stem.slice(0, 120))}</summary><div class="x-qd-b">${qDetail(x.q)}</div></details>${x.q.scenario_id ? ` <span class="abadge ss-pending">${b("سيناريو", "Scenario")}</span>` : ""}</td><td class="hide-m">${typeLbl(x.q.qtype)}</td><td class="hide-m">${esc(x.q.domain || "—")}</td><td><input class="x-pts" type="number" min="0.25" step="0.25" value="${x.r.points || x.q.points}" data-k="x_pts" data-a="${x.q.id}" style="width:72px"></td>
        <td class="col-a"><button type="button" class="btn btn-line sm" data-k="x_eqmv" data-a="${x.q.id}:up" ${i ? "" : "disabled"}>↑</button> <button type="button" class="btn btn-line sm" data-k="x_eqmv" data-a="${x.q.id}:down" ${i < rows.length - 1 ? "" : "disabled"}>↓</button> <button type="button" class="btn btn-line sm" data-k="x_qprev" data-a="${x.q.id}">${ic("search", 14)}</button> <button type="button" class="btn btn-line sm" data-k="x_eqrm" data-a="${x.q.id}" title="${b("إزالة من الاختبار فقط", "Remove from exam only")}">${ic("close", 14)}</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="adm-empty">${ic("layers", 32)}<h3>${b("لا أسئلة في الاختبار", "No questions yet")}</h3></div>`}
      <p class="hint">${b("إزالة سؤال من الاختبار لا تحذفه من البنك. تعديل سؤال في البنك لا يغيّر المحاولات السابقة (لكل محاولة نسخة مجمّدة من الأسئلة).", "Removing a question from the exam does not delete it from the bank. Editing a bank question never changes past attempts (each attempt stores a frozen snapshot).")}</p>`;
  }
  function blueprintTab(e) {
    const dist = (e.distribution || []).map((x) => ({ domain: x.domain, count: +x.count })), avail = (d) => E.bank.filter((q) => q.status === "active" && q.domain === d).length, tot = dist.reduce((a, x) => a + x.count, 0);
    return `<p class="hint">${b("إن حدّدت توزيعًا، يُسحب لكل متدرب عدد عشوائي من أسئلة كل مجال من البنك (ويتجاهل قائمة الأسئلة اليدوية). اتركه فارغًا لاستخدام قائمة الأسئلة.", "If you set a blueprint, each learner gets a random number of questions per domain from the bank (the manual list is then ignored). Leave empty to use the question list.")}</p>
      <div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المجال", "Domain")}</th><th>${b("المتاح في البنك", "In bank")}</th><th>${b("عدد الأسئلة", "Questions")}</th><th>${b("النسبة", "Share")}</th></tr></thead><tbody>${domains().map((d) => { const c = (dist.find((x) => x.domain === d) || {}).count || 0; return `<tr><td>${esc(d)}</td><td>${N(avail(d))}</td><td><input type="number" min="0" max="${avail(d)}" value="${c}" class="x-bp" data-d="${esc(d)}" style="width:80px"></td><td>${tot ? N(Math.round((c / tot) * 100)) + "%" : "—"}</td></tr>`; }).join("") || `<tr><td colspan="4">${b("أضف أسئلة بمجالات إلى البنك أولًا.", "Add questions with domains to the bank first.")}</td></tr>`}</tbody></table></div>
      <p>${b("إجمالي أسئلة الاختبار", "Total exam questions")}: <b>${N(tot)}</b></p><div class="adm-fa"><button type="button" class="btn btn-gold sm" data-k="x_bpsave">${b("حفظ التوزيع", "Save blueprint")}</button></div>`;
  }
  function statsTab(e) {
    if (!E.results || E.results.id !== e.id) { X.db.rpc("admin_exam_results", { p_exam: e.id }).then(({ data, error }) => { E.results = error ? { id: e.id, error: errT(error) } : { id: e.id, ...data }; repaint(); }); return `<div class="adm-load"><span class="spin"></span></div>`; }
    const R = E.results; if (R.error) return `<p class="adm-err">${esc(R.error)}</p>`;
    const done = R.attempts.filter((a) => a.status !== "in_progress"), users = new Set(done.map((a) => a.user_id)).size, ps = done.filter((a) => a.passed).length, pcs = done.map((a) => +a.pct || 0), avg = pcs.length ? Math.round(pcs.reduce((a, x) => a + x, 0) / pcs.length) : 0;
    const k = (n, l) => `<div class="adm-k"><b>${n}</b><small>${l}</small></div>`;
    return `<div class="adm-ks kc-ks">${k(N(users), b("متدربون", "Learners"))}${k(N(done.length), b("محاولات", "Attempts"))}${k(N(ps), b("ناجحون", "Passed"))}${k(N(done.length - ps), b("راسبون", "Failed"))}${k(N(avg) + "%", b("متوسط", "Average"))}${k(pcs.length ? N(Math.max(...pcs)) + "% / " + N(Math.min(...pcs)) + "%" : "—", b("أعلى / أقل", "High / low"))}</div>
      <div class="adm-hbtns kc-tb"><button type="button" class="btn btn-line sm" data-k="x_resexp">${ic("download", 16)} ${b("تصدير النتائج CSV", "Export results CSV")}</button></div>
      <h3>${b("المحاولات", "Attempts")}</h3>${R.attempts.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المتدرب", "Learner")}</th><th>${b("الحالة", "Status")}</th><th>${b("الدرجة", "Score")}</th><th>${b("النتيجة", "Result")}</th><th class="hide-m">${b("تنبيهات", "Alerts")}</th><th class="hide-m">${b("التاريخ", "Date")}</th></tr></thead><tbody>${R.attempts.map((a) => `<tr><td>${esc(a.name || a.email || "—")}<br><small dir="ltr">${esc(a.email || "")}</small></td><td>${esc(a.status)}</td><td>${a.pct != null ? N(a.pct) + "% (" + N(a.score) + "/" + N(a.max) + ")" : "—"}</td><td>${a.passed == null ? "—" : a.passed ? `<span class="abadge ss-active">${b("نجح", "Passed")}</span>` : `<span class="abadge ss-cancelled">${b("لم ينجح", "Failed")}</span>`}</td><td class="hide-m">${N(a.events)}</td><td class="hide-m">${X.fmtD(a.submitted_at || a.started_at)}</td></tr>`).join("")}</tbody></table></div>` : `<p>${b("لا محاولات بعد.", "No attempts yet.")}</p>`}
      <div class="kc-two"><section class="adm-note"><h3>${b("الأداء حسب المجال", "Performance by domain")}</h3>${R.domains.map((d) => `<div class="kc-row"><b>${esc(d.domain)}</b><div class="bar-p"><i style="width:${d.pct || 0}%"></i></div><small>${N(d.pct || 0)}%</small></div>`).join("") || "—"}</section>
      <section class="adm-note"><h3>${b("الأسئلة الأكثر خطأً", "Most-missed questions")}</h3>${R.questions.slice(0, 8).map((q) => `<div class="kc-row"><span>${esc((q.stem || "—").slice(0, 70))}</span><small>${N(q.correct_pct)}% ${b("صحيح", "correct")} · n=${N(q.n)}</small></div>`).join("") || "—"}</section></div>`;
  }

  /* ---------- أفعال الاختبارات ---------- */
  async function newExam(kind) {
    const { data, error } = await X.db.from("exams").insert({ course_id: E.course, kind, title: kind === "full" ? b("اختبار شامل جديد", "New full-length exam") : b("اختبار مجال جديد", "New domain exam"), created_by: X.C.user.id, scoring: "all_or_nothing" }).select().single();
    if (error) return X.toast(errT(error), true); E.exams.unshift(data); E.exam = data.id; E.etab = "basic"; repaint();
  }
  async function saveExam(form) {
    const e = E.exams.find((x) => x.id === E.exam), g = (id) => { const el = $("#" + id, form); return el ? el.value : undefined; }, ck = (id) => { const el = $("#" + id, form); return el ? el.checked : undefined; }, row = {}, set = (k, v) => { if (v !== undefined) row[k] = v; };
    set("title", g("xe-t") === undefined ? undefined : g("xe-t").trim()); set("description", g("xe-d")); set("instructions", g("xe-i")); set("domain", g("xe-dm")); set("level", g("xe-lv")); set("cover_url", g("xe-c") === undefined ? undefined : g("xe-c").trim() || null); set("mode", g("xe-m")); set("unit_id", g("xe-u") === undefined ? undefined : g("xe-u") || null);
    set("duration_min", g("xe-du") === undefined ? undefined : +g("xe-du") || null); set("scoring", g("xe-sc")); set("pass_pct", g("xe-p") === undefined ? undefined : Math.min(100, Math.max(1, +g("xe-p") || 70))); set("pick_count", g("xe-pk") === undefined ? undefined : +g("xe-pk") || null); set("shuffle_questions", ck("xe-sq")); set("shuffle_options", ck("xe-so"));
    set("max_attempts", g("xe-at") === undefined ? undefined : +g("xe-at") || null); set("required", ck("xe-rq")); set("show_score", ck("xe-rs")); set("show_answers", ck("xe-ra")); set("show_explanations", ck("xe-re"));
    set("available_from", g("xe-af") === undefined ? undefined : g("xe-af") ? new Date(g("xe-af")).toISOString() : null); set("available_to", g("xe-at2") === undefined ? undefined : g("xe-at2") ? new Date(g("xe-at2")).toISOString() : null);
    if (g("xe-pc") !== undefined || ck("xe-pc") !== undefined) row.protection = { block_copy: ck("xe-pc"), warn_leave: ck("xe-pl"), watermark: ck("xe-pw"), warn_capture: ck("xe-ps") };
    if (row.title !== undefined && !row.title) return b("اسم الاختبار مطلوب.", "Exam name is required.");
    if (row.cover_url && !/^https?:\/\//i.test(row.cover_url)) return b("رابط الغلاف يجب أن يبدأ بـ https.", "Cover link must start with https.");
    if (row.available_from && row.available_to && row.available_to <= row.available_from) return b("تاريخ الإغلاق يجب أن يكون بعد الإتاحة.", "Closing must be after opening.");
    row.updated_at = new Date().toISOString(); const { data, error } = await X.db.from("exams").update(row).eq("id", e.id).select().single(); if (error) return errT(error); E.exams = E.exams.map((x) => (x.id === data.id ? data : x)); X.toast(b("تم حفظ الاختبار.", "Exam saved.")); repaint(); return "";
  }
  async function addToExam(examId, qids) {
    const have = new Set(qsOf(examId).map((r) => r.question_id)), start = qsOf(examId).length, rows = qids.filter((id) => !have.has(id)).map((id, i) => ({ exam_id: examId, question_id: id, pos: start + i + 1 }));
    if (!rows.length) return X.toast(b("الأسئلة موجودة في الاختبار.", "Already in the exam."), true);
    const { error } = await X.db.from("exam_questions").insert(rows); if (error) return X.toast(errT(error), true); E.eq.push(...rows); repaint(); X.toast(N(rows.length) + b(" سؤال أُضيف.", " added."));
  }
  function pickExamDlg(qids) {
    const opts = E.exams.filter((e) => e.status !== "archived");
    const d = X.dialog(`<form class="adm-dlgf" id="pef"><h3>${b("إضافة إلى اختبار", "Add to exam")} (${N(qids.length)})</h3><label for="pe-e">${b("الاختبار", "Exam")}</label><select id="pe-e">${opts.map((e) => `<option value="${e.id}">${esc(e.title)} (${lang(KINDS[e.kind])})</option>`).join("")}<option value="__new_domain">${b("+ اختبار مجال جديد", "+ New domain exam")}</option><option value="__new_full">${b("+ اختبار شامل جديد", "+ New full-length exam")}</option></select><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("إضافة", "Add")}</button></div></form>`); $("[data-close]", d).onclick = () => d.close();
    $("#pef", d).onsubmit = async (e) => { e.preventDefault(); let id = $("#pe-e", d).value; d.close(); if (id.startsWith("__new")) { const kind = id.endsWith("full") ? "full" : "domain"; const { data, error } = await X.db.from("exams").insert({ course_id: E.course, kind, title: b("اختبار جديد", "New exam"), created_by: X.C.user.id }).select().single(); if (error) return X.toast(errT(error), true); E.exams.unshift(data); id = data.id; } await addToExam(id, qids); };
  }
  function bankPicker(examId) {
    const have = new Set(qsOf(examId).map((r) => r.question_id)); let sel = new Set(), f = { q: "", type: "all", domain: "all", diff: "all" };
    const d = X.dialog('<div class="adm-dlgf wide" id="bpk"></div>'); d.classList.add("wide"); const root = $("#bpk", d);
    const list = () => { const q = norm(f.q); return E.bank.filter((r) => r.status === "active" && !have.has(r.id) && (f.type === "all" || r.qtype === f.type) && (f.domain === "all" || r.domain === f.domain) && (f.diff === "all" || r.difficulty === f.diff) && (!q || norm(r.stem + " " + r.topic + " " + (r.keywords || []).join(" ")).includes(q))); };
    const paint = () => { const l = list(); root.innerHTML = `<h3>${b("إضافة من بنك الأسئلة", "Add from question bank")}</h3><div class="adm-tools"><input id="bp-q" type="search" placeholder="${b("بحث", "Search")}" value="${esc(f.q)}"><select id="bp-t"><option value="all">${b("كل الأنواع", "All types")}</option>${Object.keys(TYPES).map((k) => `<option value="${k}" ${f.type === k ? "selected" : ""}>${typeLbl(k)}</option>`).join("")}</select><select id="bp-d"><option value="all">${b("كل المجالات", "All domains")}</option>${domains().map((x) => `<option ${f.domain === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select><select id="bp-f"><option value="all">${b("كل الصعوبات", "All difficulties")}</option>${Object.keys(DIFF).map((k) => `<option value="${k}" ${f.diff === k ? "selected" : ""}>${lang(DIFF[k])}</option>`).join("")}</select></div>
      <p>${N(l.length)} ${b("متاح", "available")} · <button type="button" class="btn btn-line sm" data-bp="all">${b("تحديد الكل", "Select all")}</button> <b>${N(sel.size)}</b> ${b("محدد", "selected")}</p><div class="l-list" style="max-height:46vh;overflow:auto">${l.slice(0, 150).map((r) => `<label class="q-opt"><input type="checkbox" data-bp="one:${r.id}" ${sel.has(r.id) ? "checked" : ""}><span>${esc(r.stem.slice(0, 120))} <small>(${typeLbl(r.qtype)} · ${esc(r.domain || "—")} · ${lang(DIFF[r.difficulty])})</small></span><button type="button" class="btn btn-line sm" data-bp="prev:${r.id}">${ic("search", 14)}</button></label>`).join("") || `<p>${b("لا أسئلة مطابقة.", "No matching questions.")}</p>`}</div>
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="button" class="btn btn-gold sm" data-bp="add" ${sel.size ? "" : "disabled"}>${b("إضافة المحدد", "Add selected")}</button></div>`; $("[data-close]", d).onclick = () => d.close(); };
    paint();
    root.oninput = (e) => { if (e.target.id === "bp-q") { f.q = e.target.value; const pos = e.target.selectionStart; paint(); const i = $("#bp-q", d); i.focus(); i.setSelectionRange(pos, pos); } };
    root.onchange = (e) => { const m = { "bp-t": "type", "bp-d": "domain", "bp-f": "diff" }[e.target.id]; if (m) { f[m] = e.target.value; paint(); } const t = e.target.dataset.bp; if (t && t.startsWith("one:")) { const id = t.slice(4); e.target.checked ? sel.add(id) : sel.delete(id); paint(); } };
    root.onclick = async (e) => { const t = e.target.closest("button[data-bp]"); if (!t) return; const k = t.dataset.bp; if (k === "all") { list().forEach((r) => sel.add(r.id)); paint(); } else if (k.startsWith("prev:")) previewQ(E.bank.find((r) => r.id === k.slice(5))); else if (k === "add") { d.close(); await addToExam(examId, [...sel]); } };
  }
  async function previewExam(id) {
    const e = E.exams.find((x) => x.id === id), qs = qsOf(id).map((r) => ({ ...E.bank.find((q) => q.id === r.question_id), points: r.points || (E.bank.find((q) => q.id === r.question_id) || {}).points })).filter((q) => q.id);
    if (!window.EXAMS) return X.toast("preview unavailable", true);
    window.EXAMS.preview(e, qs.map((q) => ({ ...q, scenario: q.scenario_id ? E.scen.find((s) => s.id === q.scenario_id) || null : null })), X);
  }

  /* ---------- الأحداث ---------- */
  function click(e, t) {
    const k = t.dataset.k, a = t.dataset.a;
    if (k === "x_open") { E.sub = a; E.exam = null; E.f.status = "active"; repaint(); }
    else if (k === "x_qnew") questionDlg(null);
    else if (k === "x_qedit") questionDlg(E.bank.find((r) => r.id === a));
    else if (k === "x_qprev") previewQ(E.bank.find((r) => r.id === a));
    else if (k === "x_qdup") { const r = E.bank.find((x) => x.id === a), p = { ...r }; ["id", "created_at", "updated_at"].forEach((f) => delete p[f]); p.stem = r.stem + b(" (نسخة)", " (copy)"); p.source = "manual"; X.db.from("qb_questions").insert(p).select().single().then(({ data, error }) => { if (error) return X.toast(errT(error), true); E.bank.unshift(data); repaint(); X.toast(b("تم النسخ.", "Duplicated.")); }); }
    else if (k === "x_qarch" || k === "x_qrestore") X.db.from("qb_questions").update({ status: k === "x_qarch" ? "archived" : "active" }).eq("id", a).then(({ error }) => { if (error) return X.toast(errT(error), true); E.bank = E.bank.map((r) => (r.id === a ? { ...r, status: k === "x_qarch" ? "archived" : "active" } : r)); repaint(); });
    else if (k === "x_qdel") { const u = usedBy(a); X.confirmDlg(b("حذف السؤال؟", "Delete question?"), u.length ? b("السؤال مستخدم في اختبارات؛ لن يُسمح بالحذف. أرشفته بدلًا من ذلك.", "The question is used in exams; deletion will be refused. Archive it instead.") : b("سيُحذف السؤال نهائيًا من البنك. نتائج المحاولات السابقة لا تتأثر.", "The question is deleted from the bank. Past attempt results are unaffected."), b("حذف", "Delete"), true).then(async (ok) => { if (!ok) return; const { error } = await X.db.from("qb_questions").delete().eq("id", a); if (error) return X.toast(errT(error), true); E.bank = E.bank.filter((r) => r.id !== a); E.sel.delete(a); repaint(); }); }
    else if (k === "x_qused") { const u = usedBy(a); X.dialog(`<div class="adm-dlgf"><h3>${b("الاختبارات التي تستخدم السؤال", "Exams using this question")}</h3><ul class="adm-mini">${u.map((x) => `<li>${esc(x.title)} (${lang(KINDS[x.kind])})</li>`).join("") || `<li>${b("غير مستخدم.", "Not used.")}</li>`}</ul><div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div></div>`); }
    else if (k === "x_qtoexam") pickExamDlg([a]);
    else if (k === "x_sel") { t.checked ? E.sel.add(a) : E.sel.delete(a); repaint(); }
    else if (k === "x_selall") { t.checked ? bankFiltered().forEach((r) => E.sel.add(r.id)) : E.sel.clear(); repaint(); }
    else if (k === "x_page") { E.page = +a; repaint(); }
    else if (k === "x_import") importDlg(); else if (k === "x_export") exportDlg(); else if (k === "x_scen") scenList();
    else if (k === "x_bulk") { const ids = [...E.sel]; if (a === "clear") { E.sel.clear(); repaint(); } else if (a === "toexam") pickExamDlg(ids); else if (a === "export") exportDlg(); else if (a === "archive") X.db.from("qb_questions").update({ status: "archived" }).in("id", ids).then(({ error }) => { if (error) return X.toast(errT(error), true); E.bank = E.bank.map((r) => (E.sel.has(r.id) ? { ...r, status: "archived" } : r)); E.sel.clear(); repaint(); });
      else if (a === "domain") { const d = X.dialog(`<form class="adm-dlgf" id="mvf"><h3>${b("نقل إلى مجال/موضوع", "Move to domain/topic")}</h3><label for="mv-d">${b("المجال", "Domain")}</label><input id="mv-d" list="x-doms3"><datalist id="x-doms3">${domains().map((x) => `<option value="${esc(x)}">`).join("")}</datalist><label for="mv-t">${b("الموضوع (اختياري)", "Topic (optional)")}</label><input id="mv-t"><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("نقل", "Move")}</button></div></form>`); $("[data-close]", d).onclick = () => d.close(); $("#mvf", d).onsubmit = async (ev) => { ev.preventDefault(); const row = { domain: $("#mv-d", d).value.trim() }; const tp = $("#mv-t", d).value.trim(); if (tp) row.topic = tp; const { error } = await X.db.from("qb_questions").update(row).in("id", ids); if (error) return X.toast(errT(error), true); E.bank = E.bank.map((r) => (E.sel.has(r.id) ? { ...r, ...row } : r)); E.sel.clear(); d.close(); repaint(); }; } }
    else if (k === "x_enew") newExam(a);
    else if (k === "x_eopen") { E.exam = a; E.etab = "basic"; E.results = null; repaint(); }
    else if (k === "x_eback") { E.exam = null; repaint(); }
    else if (k === "x_etab") { E.etab = a; repaint(); }
    else if (k === "x_eprev") previewExam(a);
    else if (k === "x_estatus") { const [id, st] = a.split(":"); const ex = E.exams.find((x) => x.id === id); if (st === "published" && ecount(ex) === 0 && !(ex.distribution || []).length) return X.toast(b("أضف أسئلة قبل النشر.", "Add questions before publishing."), true);
      X.db.from("exams").update({ status: st, updated_at: new Date().toISOString() }).eq("id", id).then(({ error }) => { if (error) return X.toast(errT(error), true); E.exams = E.exams.map((x) => (x.id === id ? { ...x, status: st } : x)); repaint(); X.toast(st === "published" ? b("تم النشر.", "Published.") : b("تم التحديث.", "Updated.")); }); }
    else if (k === "x_edup") { const ex = E.exams.find((x) => x.id === a), p = { ...ex }; ["id", "created_at", "updated_at"].forEach((f) => delete p[f]); p.title = ex.title + b(" (نسخة)", " (copy)"); p.status = "draft"; X.db.from("exams").insert(p).select().single().then(async ({ data, error }) => { if (error) return X.toast(errT(error), true); E.exams.unshift(data); const rows = qsOf(a).map((r) => ({ exam_id: data.id, question_id: r.question_id, pos: r.pos, points: r.points })); if (rows.length) { await X.db.from("exam_questions").insert(rows); E.eq.push(...rows); } repaint(); X.toast(b("تم نسخ الاختبار كمسودة.", "Exam duplicated as a draft.")); }); }
    else if (k === "x_edel") X.confirmDlg(b("حذف الاختبار؟", "Delete exam?"), b("يُحذف الاختبار وقائمة أسئلته فقط. أسئلة البنك ونتائج المتدربين السابقة تبقى محفوظة.", "Only the exam and its question list are deleted. Bank questions and past learner results are kept."), b("حذف", "Delete"), true).then(async (ok) => { if (!ok) return; const { error } = await X.db.from("exams").delete().eq("id", a); if (error) return X.toast(errT(error), true); E.exams = E.exams.filter((x) => x.id !== a); E.eq = E.eq.filter((r) => r.exam_id !== a); repaint(); });
    else if (k === "x_eaddbank") bankPicker(E.exam);
    else if (k === "x_eaddnew") questionDlg(null, (q) => addToExam(E.exam, [q.id]));
    else if (k === "x_eqrm") X.db.from("exam_questions").delete().eq("exam_id", E.exam).eq("question_id", a).then(({ error }) => { if (error) return X.toast(errT(error), true); E.eq = E.eq.filter((r) => !(r.exam_id === E.exam && r.question_id === a)); repaint(); });
    else if (k === "x_eqmv") { const [id, dir] = a.split(":"), rows = qsOf(E.exam), i = rows.findIndex((r) => r.question_id === id), j = dir === "up" ? i - 1 : i + 1; if (i < 0 || j < 0 || j >= rows.length) return true; const A = rows[i], B2 = rows[j], pa = A.pos, pb = B2.pos; A.pos = pb; B2.pos = pa; Promise.all([X.db.from("exam_questions").update({ pos: pb }).eq("exam_id", E.exam).eq("question_id", A.question_id), X.db.from("exam_questions").update({ pos: pa }).eq("exam_id", E.exam).eq("question_id", B2.question_id)]).then(repaint); }
    else if (k === "x_bpsave") { const dist = $$(".x-bp").map((i) => ({ domain: i.dataset.d, count: +i.value || 0 })).filter((x) => x.count > 0); X.db.from("exams").update({ distribution: dist, updated_at: new Date().toISOString() }).eq("id", E.exam).then(({ error }) => { if (error) return X.toast(errT(error), true); E.exams = E.exams.map((x) => (x.id === E.exam ? { ...x, distribution: dist } : x)); repaint(); X.toast(b("تم حفظ التوزيع.", "Blueprint saved.")); }); }
    else if (k === "x_resexp") { const R = E.results; const cell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; const text = "﻿" + [["name", "email", "status", "pct", "score", "max", "passed", "alerts", "submitted_at"], ...R.attempts.map((a) => [a.name, a.email, a.status, a.pct, a.score, a.max, a.passed, a.events, a.submitted_at])].map((r) => r.map(cell).join(",")).join("\r\n"); const u = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), l = document.createElement("a"); l.href = u; l.download = "exam-results.csv"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 1500); }
    else return false;
    return true;
  }
  function change(e) {
    const el = e.target;
    if (el.dataset && el.dataset.k === "x_pts") { const v = +el.value; if (!(v > 0)) return true; X.db.from("exam_questions").update({ points: v }).eq("exam_id", E.exam).eq("question_id", el.dataset.a).then(({ error }) => { if (error) return X.toast(errT(error), true); E.eq = E.eq.map((r) => (r.exam_id === E.exam && r.question_id === el.dataset.a ? { ...r, points: v } : r)); repaint(); }); return true; }
    const m = { "x-ft": "type", "x-fd": "domain", "x-ff": "diff", "x-fs": "status", "x-fo": "source" }[el.id]; if (m) { E.f[m] = el.value; E.page = 1; repaint(); return true; }
    return false;
  }
  function input(e) { if (e.target.id === "x-q") { E.f.q = e.target.value; E.page = 1; const pos = e.target.selectionStart; repaint(); const i = $("#x-q"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return true; } return false; }
  async function submit(e) { if (e.target.id !== "xexf") return false; e.preventDefault(); const msg = await saveExam(e.target); if (msg) { const er = $("#xe-err"); if (er) er.textContent = msg; } return true; }

  window.KEX = { init: (ctx) => { X = ctx; }, render: (cid, sub) => { if (E.course !== cid) { E.ready = false; E.course = cid; E.exam = null; E.sub = sub || "home"; } else if (sub) E.sub = sub; return render(); }, click, change, input, submit, ensureAndPaint: (cid) => { E.course = cid; return ensure(cid).then(repaint); }, reset: () => { E.ready = false; E.course = null; } };
})();
