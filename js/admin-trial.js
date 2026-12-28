/* إدارة الاختبار التجريبي (لزوار المنصة): إعداداته وأسئلته واستيرادها من Excel وتجربته ونشره.
   مستقل عن بنك الأسئلة والدورات: جدولا trial_exam وtrial_questions فقط. */
(function () {
  "use strict";
  let X = null, root = null;
  const R = { exam: null, qs: [], loading: false, err: "", tab: "exam", res: null, resErr: "" };
  const L = ["A", "B", "C", "D", "E", "F"];
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const q1 = (sel, el) => (el || root).querySelector(sel);
  const say = (e) => X.toast(String((e && e.message) || e), true);

  async function load() {
    R.loading = true; R.err = ""; paint();
    const [e, q] = await Promise.all([X.db.from("trial_exam").select("*").maybeSingle(), X.db.from("trial_questions").select("*").order("pos").order("created_at")]);
    R.loading = false;
    if (e.error || q.error || !e.data) R.err = String((e.error || q.error || {}).message || b("تعذّر تحميل الاختبار.", "Couldn't load the exam."));
    else { R.exam = e.data; R.qs = q.data || []; }
    paint();
  }

  /* شكل السؤال الذي تفهمه واجهة الاختبار */
  const forRunner = (q, i) => ({ id: q.id || "t" + i, qtype: q.qtype, domain: q.domain || null, stem: q.stem, stem_en: q.stem_en || null, options: q.options, options_en: q.options_en || null, correct: q.correct, explanation: q.explanation || "", points: 1 });

  async function loadResults() {
    R.res = null; R.resErr = ""; paint();
    const r = await X.db.from("trial_results").select("*").order("created_at", { ascending: false }).limit(1000);
    if (r.error) R.resErr = String(r.error.message); else R.res = r.data || [];
    paint();
  }
  const when = (s) => new Date(s).toLocaleString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  /* أضعف مجال في المحاولة، ونسبته */
  function weakest(d) {
    const all = Object.entries(d || {}).filter(([, v]) => v && Number.isFinite(+v.got) && Number.isFinite(+v.max)).map(([k, v]) => ({ k, pct: v.max ? Math.round((v.got / v.max) * 100) : 0 })).sort((a, c) => a.pct - c.pct);
    return all.length && all[0].pct < 100 ? all[0].k + " (" + all[0].pct + "%)" : "";
  }
  const expText = (v) => (v === "ge3" ? b("3 سنوات فأكثر", "3+ years") : v === "lt3" ? b("أقل من 3 سنوات", "Under 3 years") : "");
  const resRow = (x) => [when(x.created_at), x.full_name, x.phone, expText(x.experience), x.total, x.finished_at ? x.correct : "", x.finished_at ? +x.score : "", x.finished_at ? (x.passed ? b("ناجح", "Passed") : b("لم ينجح", "Failed")) : b("لم يُسلِّم", "Not submitted"), x.finished_at ? window.EXAMS.levelOf(+x.score, R.exam || {}) : "", weakest(x.domains)];
  const resHead = () => [b("التاريخ", "Date"), b("الاسم", "Name"), b("الهاتف", "Phone"), b("الخبرة", "Experience"), b("الأسئلة", "Questions"), b("الصحيحة", "Correct"), b("النسبة ٪", "Score %"), b("النتيجة", "Result"), b("مستوى النضج", "Maturity level"), b("أضعف مجال", "Weakest domain")];
  function resultsBody() {
    if (R.resErr) return `<div class="adm-empty"><p class="adm-err">${esc(R.resErr)}</p><button type="button" class="btn btn-line sm" data-tr="res-reload">${b("إعادة المحاولة", "Retry")}</button></div>`;
    if (!R.res) return `<div class="adm-load"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`;
    const done = R.res.filter((x) => x.finished_at), avg = done.length ? Math.round(done.reduce((a, x) => a + +x.score, 0) / done.length) : 0;
    const rows = R.res.map((x) => `<tr>${resRow(x).map((v, i) => `<td><bdi dir="${i === 0 || i === 2 ? "ltr" : "auto"}">${esc(v === "" ? "—" : v)}</bdi></td>`).join("")}<td><button type="button" class="btn btn-line sm" data-tr="res-del" data-id="${x.id}">${b("حذف", "Delete")}</button></td></tr>`).join("");
    return `<section class="sy-card"><h3>${b("من اختبر", "Attempts")} (${R.res.length})</h3><p class="hint">${b("سلّم", "Submitted")}: ${done.length} · ${b("متوسط النسبة", "Average")}: ${avg}٪</p>
      <div class="adm-hbtns"><button type="button" class="btn btn-line sm" data-tr="res-reload">${b("تحديث", "Refresh")}</button>${R.res.length ? `<button type="button" class="btn btn-line sm" data-tr="res-export">${b("تصدير Excel", "Export Excel")}</button>` : ""}</div>
      ${R.res.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr>${resHead().map((h) => `<th>${h}</th>`).join("")}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="adm-empty"><p>${b("لم يختبر أحد بعد.", "No attempts yet.")}</p></div>`}</section>`;
  }
  const tabs = () => `<div class="adm-hbtns">${[["exam", b("الأسئلة والإعدادات", "Exam")], ["results", b("النتائج", "Results")]].map(([k, l]) => `<button type="button" class="btn ${R.tab === k ? "btn-gold" : "btn-line"} sm" data-tr="tab" data-rtab="${k}">${l}</button>`).join("")}</div>`;

  function body() {
    if (R.tab === "results") return tabs() + resultsBody();
    if (R.err) return `<div class="adm-empty"><p class="adm-err">${esc(R.err)}</p><button type="button" class="btn btn-line sm" data-tr="reload">${b("إعادة المحاولة", "Retry")}</button></div>`;
    if (!R.exam) return `<div class="adm-load"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`;
    const e = R.exam;
    const rows = R.qs.map((q, i) => `<tr><td>${i + 1}</td><td><bdi dir="auto">${esc(q.stem.length > 140 ? q.stem.slice(0, 140) + "…" : q.stem)}</bdi></td><td><bdi dir="auto">${esc(q.domain || "—")}</bdi></td><td><bdi dir="ltr">${q.correct.map((k) => L[k]).join(", ")}</bdi></td><td><button type="button" class="btn btn-line sm" data-tr="edit" data-id="${q.id}">${b("تعديل", "Edit")}</button> <button type="button" class="btn btn-line sm" data-tr="del" data-id="${q.id}">${b("حذف", "Delete")}</button></td></tr>`).join("");
    return tabs() + `<section class="sy-card"><h3>${b("الإعدادات", "Settings")} ${e.published ? `<span class="abadge ss-active">${b("منشور للزوار", "Published")}</span>` : `<span class="abadge ss-pending">${b("غير منشور", "Not published")}</span>`}</h3>
        <div class="adm-dlgf"><label for="tr-title">${b("العنوان", "Title")}</label><input id="tr-title" value="${esc(e.title)}">
        <label for="tr-ins">${b("تعليمات تظهر للزائر", "Instructions")}</label><textarea id="tr-ins" rows="3">${esc(e.instructions)}</textarea>
        <label for="tr-dur">${b("المدة بالدقائق (فارغ = بلا مدة)", "Minutes (empty = untimed)")}</label><input id="tr-dur" type="number" min="1" max="600" value="${e.duration_min == null ? "" : e.duration_min}">
        <label for="tr-pass">${b("درجة النجاح ٪", "Pass mark %")}</label><input id="tr-pass" type="number" min="0" max="100" value="${e.pass_pct}">
        <div class="adm-hbtns"><button type="button" class="btn btn-gold sm" data-tr="save">${b("حفظ الإعدادات", "Save")}</button><button type="button" class="btn btn-line sm" data-tr="publish">${e.published ? b("إيقاف النشر", "Unpublish") : b("نشر للزوار", "Publish")}</button></div></div></section>
      <section class="sy-card"><h3>${b("الأسئلة", "Questions")} (${R.qs.length})</h3>
        <div class="adm-hbtns"><button type="button" class="btn btn-gold sm" data-tr="add">${b("إضافة سؤال", "Add question")}</button><button type="button" class="btn btn-line sm" data-tr="import">${b("استيراد من Excel", "Import Excel")}</button><button type="button" class="btn btn-line sm" data-tr="template">${b("تنزيل نموذج Excel", "Excel template")}</button><button type="button" class="btn btn-line sm" data-tr="try">${b("تجربة الاختبار", "Try the exam")}</button></div>
        <input type="file" id="tr-file" accept=".xlsx" hidden>
        ${R.qs.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>#</th><th>${b("السؤال", "Question")}</th><th>${b("المجال", "Domain")}</th><th>${b("الصحيح", "Answer")}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="adm-empty"><p>${b("لا أسئلة بعد. أضف سؤالًا أو استورد ملف Excel.", "No questions yet.")}</p></div>`}</section>`;
  }
  function paint() { const el = root && root.querySelector("#tr-body"); if (el) el.innerHTML = body(); }
  function view() {
    return `<p class="an-note">${b("اختبار مفتوح لزوار المنصة دون تسجيل، مستقل عن الدورات وبنوك الأسئلة. يُحفظ اسم الزائر وهاتفه ونتيجته، وتجدها في «النتائج».", "An open exam for visitors, separate from courses and question banks. Visitor name, phone and score are saved under Results.")}</p><div id="tr-body">${body()}</div>`;
  }

  async function saveSettings(extra) {
    const dur = q1("#tr-dur").value.trim(), row = { title: q1("#tr-title").value.trim() || "الاختبار التجريبي", instructions: q1("#tr-ins").value.trim(), duration_min: dur ? +dur : null, pass_pct: +q1("#tr-pass").value || 0, updated_at: new Date().toISOString(), ...extra };
    const r = await X.db.from("trial_exam").update(row).eq("id", true).select("*").maybeSingle();
    if (r.error || !r.data) return say(r.error || b("تعذّر الحفظ.", "Couldn't save."));
    R.exam = r.data; paint(); X.toast(b("تم الحفظ", "Saved"));
  }

  function editDlg(q) {
    const opts = q ? q.options : ["", "", "", ""], en = (q && q.options_en) || [];
    const d = X.dialog(`<form method="dialog" class="adm-dlgf wide"><h3>${q ? b("تعديل السؤال", "Edit question") : b("سؤال جديد", "New question")}</h3>
      <label for="tq-s">${b("نص السؤال", "Question")}</label><textarea id="tq-s" rows="3" dir="auto">${esc(q ? q.stem : "")}</textarea>
      <label for="tq-se">${b("السؤال بالإنجليزية (اختياري)", "English text (optional)")}</label><textarea id="tq-se" rows="2" dir="ltr">${esc((q && q.stem_en) || "")}</textarea>
      <label for="tq-d">${b("المجال (يظهر في تقرير الأداء)", "Domain")}</label><input id="tq-d" dir="auto" value="${esc((q && q.domain) || "")}">
      <p class="hint">${b("اكتب الخيارات وعلّم الصحيح منها. اترك الخيار فارغًا لتجاهله.", "Fill the options and tick the correct ones.")}</p>
      ${L.map((l, i) => `<div style="display:flex;gap:8px;align-items:center;margin-block:4px"><input type="checkbox" data-c="${i}" ${q && q.correct.includes(i) ? "checked" : ""} aria-label="${l}"><b>${l}</b><input data-o="${i}" dir="auto" style="flex:2" value="${esc(opts[i] || "")}" placeholder="${b("الخيار", "Option")}"><input data-oe="${i}" dir="ltr" style="flex:1" value="${esc(en[i] || "")}" placeholder="English"></div>`).join("")}
      <label for="tq-x">${b("الشرح", "Explanation")}</label><textarea id="tq-x" rows="5" dir="auto">${esc((q && q.explanation) || "")}</textarea>
      <p class="adm-err" id="tq-err"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="button" class="btn btn-gold sm" data-ok>${b("حفظ", "Save")}</button></div></form>`);
    q1("[data-close]", d).onclick = () => d.close();
    q1("[data-ok]", d).onclick = async () => {
      const cells = L.map((_, i) => ({ t: q1(`[data-o="${i}"]`, d).value.trim(), en: q1(`[data-oe="${i}"]`, d).value.trim(), ok: q1(`[data-c="${i}"]`, d).checked })).filter((c) => c.t);
      const made = build(q1("#tq-s", d).value, q1("#tq-d", d).value, cells, q1("#tq-x", d).value, q1("#tq-se", d).value);
      if (made.why) { q1("#tq-err", d).textContent = made.why; return; }
      const r = q ? await X.db.from("trial_questions").update(made.row).eq("id", q.id) : await X.db.from("trial_questions").insert({ ...made.row, pos: nextPos() });
      if (r.error) { q1("#tq-err", d).textContent = r.error.message; return; }
      d.close(); load();
    };
  }
  const nextPos = () => R.qs.reduce((m, q) => Math.max(m, q.pos), 0) + 1;

  /* يبني صف السؤال أو يذكر سبب رفضه */
  function build(stem, domain, cells, explanation, stemEn) {
    stem = String(stem || "").trim();
    if (!stem) return { why: b("نص السؤال مطلوب.", "Question text is required.") };
    if (cells.length < 2) return { why: b("خياران على الأقل.", "At least two options.") };
    const correct = cells.map((c, i) => (c.ok ? i : -1)).filter((i) => i >= 0);
    if (!correct.length) return { why: b("حدّد الإجابة الصحيحة.", "Pick the correct answer.") };
    const en = cells.map((c) => c.en);
    return { row: { qtype: correct.length > 1 ? "mcq_multi" : "mcq_single", domain: String(domain || "").trim() || null, stem, stem_en: String(stemEn || "").trim() || null, options: cells.map((c) => c.t), options_en: en.every(Boolean) ? en : null, correct, explanation: String(explanation || "").trim() || null } };
  }

  const HEAD = ["المجال", "السؤال", "الخيار A", "الخيار B", "الخيار C", "الخيار D", "الخيار E", "الخيار F", "الإجابة الصحيحة (A أو A,C)", "الشرح", "Question (EN)", "A (EN)", "B (EN)", "C (EN)", "D (EN)", "E (EN)", "F (EN)"];
  function parseRows(rows) {
    const good = [], bad = [];
    rows.slice(1).forEach((r, n) => {
      const at = (i) => String(r[i] == null ? "" : r[i]).trim();
      const letters = at(8).toUpperCase().split(/[^A-F]+/).filter(Boolean).join("");
      const cells = L.map((l, i) => ({ t: at(2 + i), en: at(11 + i), ok: letters.includes(l) })).filter((c) => c.t);
      const missing = [...letters].some((l) => !at(2 + L.indexOf(l)));
      const made = missing ? { why: b("حرف الإجابة يشير إلى خيار فارغ.", "The answer points to an empty option.") } : build(at(1), at(0), cells, at(9), at(10));
      if (made.why) bad.push(b("الصف", "Row") + " " + (n + 2) + ": " + made.why); else good.push(made.row);
    });
    return { good, bad };
  }
  async function importFile(file) {
    try {
      const { good, bad } = parseRows(await window.XLSXLITE.read(await file.arrayBuffer(), 1001));
      if (!good.length) return say(bad[0] || b("الملف بلا أسئلة.", "No questions in the file."));
      const msg = b("سيُضاف", "Add") + " " + good.length + " " + b("سؤالًا", "questions") + (bad.length ? " — " + b("وتُرك", "skipped") + " " + bad.length + ": " + bad.slice(0, 5).join(" | ") : "");
      if (!(await X.confirmDlg(b("استيراد الأسئلة؟", "Import questions?"), esc(msg)))) return;
      const base = nextPos(), r = await X.db.from("trial_questions").insert(good.map((row, i) => ({ ...row, pos: base + i })));
      if (r.error) return say(r.error);
      X.toast(b("تم الاستيراد", "Imported")); load();
    } catch (e) { say(e); }
  }

  async function onClick(ev) {
    const t = ev.target.closest("[data-tr]"); if (!t) return;
    const a = t.dataset.tr, q = R.qs.find((x) => x.id === t.dataset.id);
    if (a === "reload") return load();
    if (a === "tab") { R.tab = t.dataset.rtab; if (R.tab === "results") return loadResults(); return paint(); }
    if (a === "res-reload") return loadResults();
    if (a === "res-export") return window.XLSXLITE.download("trial-exam-results.xlsx", window.XLSXLITE.write([resHead(), ...R.res.map(resRow)], { rtl: X.isAr(), sheet: "Results" }));
    if (a === "res-del") {
      if (!(await X.confirmDlg(b("حذف هذه النتيجة؟", "Delete this attempt?"), ""))) return;
      const r = await X.db.from("trial_results").delete().eq("id", t.dataset.id); if (r.error) return say(r.error); return loadResults();
    }
    if (a === "save") return saveSettings();
    if (a === "publish") {
      if (!R.exam.published && !R.qs.length) return say(b("أضف أسئلة قبل النشر.", "Add questions before publishing."));
      if (!R.exam.published && !(await X.confirmDlg(b("نشر الاختبار للزوار؟", "Publish the exam?"), b("سيظهر رابطه في الموقع لكل الزوار.", "Its link will appear to all visitors.")))) return;
      return saveSettings({ published: !R.exam.published });
    }
    if (a === "add") return editDlg(null);
    if (a === "edit" && q) return editDlg(q);
    if (a === "del" && q) {
      if (!(await X.confirmDlg(b("حذف السؤال؟", "Delete question?"), esc(q.stem.slice(0, 120))))) return;
      const r = await X.db.from("trial_questions").delete().eq("id", q.id); if (r.error) return say(r.error); return load();
    }
    if (a === "template") return window.XLSXLITE.download("trial-exam-template.xlsx", window.XLSXLITE.write([HEAD, ["الأشخاص", "مثال: ما أول ما يفعله مدير المشروع؟", "الخيار الأول", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع", "", "", "B", "لأن ...", "", "", "", "", "", "", ""]]));
    if (a === "import") return q1("#tr-file").click();
    if (a === "try") {
      if (!R.qs.length) return say(b("لا أسئلة لتجربتها.", "No questions to try."));
      const e = R.exam;
      return window.EXAMS.tryout({ title: e.title, instructions: e.instructions, duration_min: e.duration_min, pass_pct: e.pass_pct, mode: "exam", tools: { calculator: "basic", whiteboard: true } }, R.qs.map(forRunner));
    }
  }
  function wire(el) {
    const host = el.querySelector("#tr-body"); if (!host) return;
    root = el;
    /* المستمع على العنصر المرسوم حديثًا فقط، فلا يتكرر مع كل إعادة رسم للوحة */
    host.addEventListener("click", onClick);
    host.addEventListener("change", (e) => { if (e.target.id === "tr-file" && e.target.files[0]) { importFile(e.target.files[0]); e.target.value = ""; } });
    if (!R.exam && !R.loading) load();
  }
  window.ATRIAL = { init(ctx) { X = ctx; }, view, wire, parseRows, forRunner };
})();
