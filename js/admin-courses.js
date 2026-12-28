/* إدارة الدورات التدريبية (لوحة المدير): قائمة الدورات، المنشئ، منشئ المنهج، المحرر، الاختبارات، المتدربون، التقارير، الإعدادات.
   كل الكتابة عبر دوال admin_* في Supabase (تتحقق من is_admin() وتعمل بشكل ذرّي)، وهذه الواجهة تعرضها فقط. */
(function () {
  "use strict";
  let X = null;
  const K = { courses: [], units: [], outline: [], links: [], f: { q: "", st: "all", cat: "all", cfrom: "", ufrom: "", sort: "custom" }, wc: null, wtab: "overview", ftab: "basic", B: null, issues: null, bound: false, drag: null };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), ic = (...a) => X.ic(...a), N = (n) => X.N(n), $ = (s, r) => X.$(s, r), $$ = (s, r) => X.$$(s, r);
  const fmtD = (d) => X.fmtD(d);
  const CATS = { core: ["إدارة المشاريع", "Project Management"], risk: ["إدارة المخاطر", "Risk"], agile: ["الإدارة الرشيقة", "Agile"], construction: ["الإنشاءات", "Construction"], pmo: ["مكاتب المشاريع", "PMO"] };
  const LEVELS = { entry: ["تمهيدي", "Foundation"], pro: ["احترافي", "Professional"], spec: ["تخصصي", "Specialist"] };
  const TYPES = { self_paced: ["مسجّلة (ذاتية)", "Self-paced"], live: ["مباشرة", "Live"], blended: ["مختلطة", "Blended"] };
  const LTYPES = { text: ["نص", "Text", "file"], video: ["فيديو", "Video", "play"], file: ["ملف", "File", "download"], link: ["رابط", "Link", "globe"], mixed: ["مختلط", "Mixed", "layers"] };
  const ISSUE = { title: ["عنوان الدورة مطلوب", "Course title is required"], short_description: ["الوصف المختصر مطلوب", "Short description is required"], no_lessons: ["لا توجد دروس منشورة", "No published lessons"], empty_lesson_content: ["دروس إلزامية بلا محتوى", "Required lessons have no content"], price_missing: ["حدّد السعر أو اجعل الدورة مجانية", "Set a price or make the course free"] };
  const lang = (o) => (X.isAr() ? o[0] : o[1]);
  const L = (m, k) => (m[k] ? lang(m[k]) : k);
  const toISO = (d) => (d ? new Date(d + "T00:00:00").toISOString() : "");
  const ymd = (d) => { if (!d) return ""; const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };

  /* ---------- البيانات ---------- */
  async function load() {
    const db = X.db;
    const [c, u, o, p] = await Promise.all([db.from("courses").select("*"), db.from("course_units").select("*").order("sort"), db.from("lesson_outline").select("*").order("sort"), db.from("program_courses").select("program_id,course_id,sort").order("sort")]);
    K.courses = c.data || []; K.units = u.data || []; K.outline = o.data || []; K.links = p.data || [];
    const [qb, qc] = await Promise.all([db.from("qb_questions").select("course_id,status"), db.from("quiz_content").select("course_id")]);
    K.bankCounts = {}; (qb.data || []).forEach((r) => { if (r.status !== "archived") K.bankCounts[r.course_id] = (K.bankCounts[r.course_id] || 0) + 1; });
    K.unitQ = {}; (qc.data || []).forEach((r) => (K.unitQ[r.course_id] = (K.unitQ[r.course_id] || 0) + 1));
    /* عدّاد «أسئلة»: مجموع أسئلة اختبارات الوحدات (المجالات) والاختبارات الشاملة (السؤال الموجود في اختبارين يُحسب في كلٍّ منهما)؛ يُستثنى «اختبر أخطاءك» */
    const count = {}; /* محليّ ثم يُسند دفعة واحدة: تحميلان متزامنان كانا يجمعان في العدّاد نفسه */
    try {
      const ex = (await db.from("exams").select("id,course_id,kind").neq("kind", "mistakes")).data || [], owner = {}; ex.forEach((e) => (owner[e.id] = e.course_id));
      for (let from = 0; ; from += 1000) { const r = await db.from("exam_questions").select("exam_id,question_id").order("exam_id").order("pos").order("question_id").range(from, from + 999); const rows = r.data || []; rows.forEach((x) => { const cid = owner[x.exam_id]; if (!cid) return; count[cid] = (count[cid] || 0) + 1; }); if (rows.length < 1000) break; }
      K.examQ = count;
    } catch (z) { K.examQ = {}; }
  }
  const course = (id) => K.courses.find((c) => c.id === id);
  const unitIds = (cid) => K.links.filter((l) => l.program_id === cid).sort((a, c) => a.sort - c.sort).map((l) => l.course_id);
  const unitsOf = (cid) => unitIds(cid).map((id) => K.units.find((u) => u.course_id === id)).filter(Boolean);
  const lessonsOf = (cid) => { const ids = new Set(unitIds(cid)); return K.outline.filter((o) => ids.has(o.course_id)); };
  const leavesOf = (cid) => { const out = []; unitIds(cid).forEach((uid) => { const rows = K.outline.filter((o) => o.course_id === uid).sort((a, d) => a.sort - d.sort); rows.forEach((o, i) => { if (!(o.lvl === 0 && rows[i + 1] && rows[i + 1].lvl === 1)) out.push(o); }); }); return out; };
  const subsOf = (cid) => X.S.subs.filter((s) => s.program_id === cid && s.status !== "cancelled");
  const title = (c) => (X.isAr() ? c.title_ar : c.title_en || c.title_ar) || "—";
  const eff = (c) => {
    if (c.status === "archived") return "archived";
    if (c.status === "published") return "published";
    const n = lessonsOf(c.id).length;
    if (n > 0 && c.title_ar && c.short_ar) return "ready";
    return n > 0 || c.short_ar || c.long_ar ? "in_progress" : "draft";
  };
  const STL = { draft: ["مسودة", "Draft", "ss-expired"], in_progress: ["قيد الإعداد", "In progress", "ss-pending"], ready: ["جاهزة للنشر", "Ready to publish", "ss-pending"], published: ["منشورة", "Published", "ss-active"], archived: ["مؤرشفة", "Archived", "ss-cancelled"] };
  const stBadge = (s) => `<span class="abadge ${STL[s][2]}"><i></i>${b(STL[s][0], STL[s][1])}</span>`;
  const completeness = (c) => { const k = [c.title_ar, c.short_ar, c.long_ar, c.instructor, c.cover_url, lessonsOf(c.id).length]; return Math.round((k.filter(Boolean).length / k.length) * 100); };
  const CCOLOR = { core: "#1d4ed8", risk: "#b91c1c", agile: "#7c3aed", construction: "#b45309", pmo: "#0f766e" };
  const statsOf = (cid) => {
    const c = course(cid), us = unitsOf(cid), ls = lessonsOf(cid), mins = ls.reduce((a, l) => a + (+l.mins || 0), 0);
    const hours = Math.max(c && +c.hours > 0 ? Math.round(+c.hours) : Math.round(mins / 60), mins > 0 || (c && +c.hours > 0) ? 1 : 0);
    return { units: us.length, lessons: ls.length, files: ls.filter((l) => l.lesson_type === "file").length, questions: (K.examQ || {})[cid] || 0, hours, learners: learnersOf(cid) };
  };
  const learnersOf = (cid) => new Set(subsOf(cid).map((s) => s.user_id)).size;
  const adapter = () => K.courses.map((c) => ({ id: c.id, code: c.code || c.title_ar, name: { ar: c.title_ar, en: c.title_en || c.title_ar }, courses: unitIds(c.id), status: c.status }));
  const errText = (e) => {
    const m = String((e && e.message) || e);
    if (m.includes("publish blocked")) return b("لا يمكن النشر: ", "Cannot publish: ") + m.split("publish blocked:")[1].split(",").map((x) => (ISSUE[x.trim()] ? lang(ISSUE[x.trim()]) : x)).join(b("، ", ", "));
    if (m.includes("has subscriptions")) return b("للدورة اشتراكات؛ أرشفها بدل حذفها.", "This course has subscriptions; archive it instead of deleting.");
    if (m.includes("has learner data")) return b("للدورة تقدّم متدربين؛ أرشفها بدل حذفها.", "This course has learner data; archive it instead of deleting.");
    return X.serr(e);
  };

  async function reorderCourses(from, to, after) {
    K.f.sort = "custom"; const ids = visible().map((c) => c.id).filter((x) => x !== from), at = ids.indexOf(to) + (after ? 1 : 0); ids.splice(at, 0, from);
    try { await X.rpc("admin_reorder_courses", { p_ids: ids }); ids.forEach((id, i) => { const c = course(id); if (c) c.meta = { ...(c.meta || {}), order: i }; }); const g = $("#k-grid"); if (g) g.innerHTML = gridHtml(visible()); X.toast(b("تم حفظ ترتيب الدورات.", "Course order saved.")); }
    catch (x) { X.toast(errText(x), true); X.draw(); }
  }

  /* ---------- قائمة الدورات ---------- */
  function visible() {
    const f = K.f, q = f.q.trim().toLowerCase();
    const r = K.courses.filter((c) => {
      if (f.st !== "all" && eff(c) !== f.st) return false;
      if (f.cat !== "all" && c.category !== f.cat) return false;
      if (f.cfrom && new Date(c.created_at) < new Date(toISO(f.cfrom))) return false;
      if (f.ufrom && new Date(c.updated_at) < new Date(toISO(f.ufrom))) return false;
      return !q || (c.title_ar + " " + c.title_en + " " + c.instructor + " " + c.code).toLowerCase().includes(q);
    });
    const ord = (c) => (c.meta && c.meta.order != null && Number.isFinite(+c.meta.order) ? +c.meta.order : 1e6);
    const cmp = { custom: (a, c) => ord(a) - ord(c) || String(a.created_at).localeCompare(String(c.created_at)), new: (a, c) => String(c.created_at).localeCompare(String(a.created_at)), name: (a, c) => title(a).localeCompare(title(c)), learners: (a, c) => learnersOf(c.id) - learnersOf(a.id), upd: (a, c) => String(c.updated_at).localeCompare(String(a.updated_at)) }[f.sort];
    return r.sort(cmp);
  }
  function listView() {
    const all = K.courses, cnt = { draft: 0, in_progress: 0, ready: 0, published: 0, archived: 0 }; all.forEach((c) => cnt[eff(c)]++);
    const learners = new Set(X.S.subs.filter((s) => s.status !== "cancelled").map((s) => s.user_id)).size;
    const st = (n, l, i) => `<div class="adm-stat"><span class="si">${ic(i, 18)}</span><div><b>${N(n)}</b><small>${l}</small></div></div>`;
    const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`;
    const f = K.f, list = visible();
    return `<header class="adm-head"><div><h1>${b("إدارة الدورات التدريبية", "Course Management")}</h1><p>${b("مركز التحكم بكل دورة: بياناتها ومنهجها ودروسها واختباراتها ومتدربوها وتقاريرها. كل برنامج هو دورة واحدة.", "Control center for every course: details, curriculum, lessons, quizzes, learners and reports. Each program is one course.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-gold" data-k="create">${ic("plus", 18)} ${b("إنشاء دورة جديدة", "Create course")}</button></div></header>
      <div class="adm-stats kc-stats">${st(all.length, b("إجمالي الدورات", "Total courses"), "book")}${st(cnt.published, b("منشورة", "Published"), "check")}${st(cnt.draft + cnt.in_progress + cnt.ready, b("مسودات", "Drafts"), "edit")}${st(cnt.archived, b("مؤرشفة", "Archived"), "ban")}${st(cnt.draft + cnt.in_progress, b("تحتاج استكمالًا", "Need completion"), "clipboard")}${st(learners, b("متدربون مسجلون", "Enrolled learners"), "users")}</div>
      <div class="adm-list"><div class="adm-tools"><label class="adm-search">${ic("search", 18)}<input id="k-q" type="search" autocomplete="off" value="${esc(f.q)}" placeholder="${b("ابحث باسم الدورة أو المدرب", "Search course or instructor")}"></label>
        <select id="k-st" aria-label="${b("الحالة", "Status")}">${opt("all", b("كل الحالات", "All statuses"), f.st)}${Object.keys(STL).map((k) => opt(k, b(STL[k][0], STL[k][1]), f.st)).join("")}</select>
        <select id="k-cat" aria-label="${b("التصنيف", "Category")}">${opt("all", b("كل التصنيفات", "All categories"), f.cat)}${Object.keys(CATS).map((k) => opt(k, L(CATS, k).toString().length ? lang(CATS[k]) : k, f.cat)).join("")}</select>
        <label class="adm-date"><span>${b("أُنشئت منذ", "Created from")}</span><input id="k-cfrom" type="date" value="${esc(f.cfrom)}"></label>
        <label class="adm-date"><span>${b("حُدّثت منذ", "Updated from")}</span><input id="k-ufrom" type="date" value="${esc(f.ufrom)}"></label>
        <select id="k-sort" aria-label="${b("الترتيب", "Sort")}">${opt("custom", b("ترتيبي (اسحب البطاقات)", "My order (drag cards)"), f.sort)}${opt("new", b("الأحدث", "Newest"), f.sort)}${opt("upd", b("آخر تحديث", "Recently updated"), f.sort)}${opt("name", b("الاسم", "Name"), f.sort)}${opt("learners", b("عدد المتدربين", "Learners"), f.sort)}</select></div>
        <div id="k-grid">${gridHtml(list)}</div></div>`;
  }
  const gridHtml = (list) => (list.length ? `<div class="kc-grid kc2-grid">${list.map(card).join("")}</div>` : `<div class="adm-empty">${ic("book", 32)}<h3>${K.courses.length ? b("لا توجد دورات مطابقة", "No matching courses") : b("لا توجد دورات بعد", "No courses yet")}</h3><p>${b("أنشئ دورة جديدة أو غيّر التصفية.", "Create a course or change the filters.")}</p></div>`);
  function card(c) {
    const s = eff(c), st = statsOf(c.id), p = completeness(c), id = esc(c.id), col = (window.COURSE_COLOR ? window.COURSE_COLOR.of(c.id) : CCOLOR[c.category] || "#1d4ed8");
    const cover = c.cover_url ? `style="background-image:linear-gradient(180deg,rgba(5,11,26,.05),rgba(5,11,26,.65)),url('${esc(c.cover_url)}')"` : "";
    const tile = (n, l, i) => `<li><span class="kc2-ic">${ic(i, 16)}</span><b>${N(n)}</b><small>${l}</small></li>`;
    return `<article class="kc2" style="--cc:${col}" draggable="true" data-kcdrag="${id}" title="${b("اسحب لإعادة الترتيب", "Drag to reorder")}"><button type="button" class="kc2-top ${c.cover_url || c.badge ? "" : "kc2-nocover"}" ${cover} data-k="open" data-a="${id}" aria-label="${b("فتح", "Open")}">${c.cover_url || c.badge ? "" : `<span class="kc2-glyph">${ic("book", 44)}</span>`}${c.badge ? `<img class="kc2-badge" src="${esc(c.badge)}" alt="" loading="lazy">` : ""}<span class="kc-st">${stBadge(s)}</span><span class="kc2-lv">${c.level in LEVELS ? lang(LEVELS[c.level]) : ""}</span></button>
      <div class="kc2-b"><small class="kc2-cat">${esc(c.category in CATS ? lang(CATS[c.category]) : c.category)}${c.code ? " · " + esc(c.code) : ""}</small><h3>${esc(title(c))}</h3><p>${esc(c.short_ar || "—")}</p>
        <ul class="kc2-stats">${tile(st.units, b("وحدات دراسية", "Modules"), "layers")}${tile(st.lessons, b("دروس", "Lessons"), "play")}${tile(st.files, b("ملفات", "Files"), "file")}${tile(st.questions, b("أسئلة", "Questions"), "check")}${tile(st.hours, b("ساعة تدريبية", "Hours"), "calendar")}${tile(st.learners, b("متدرب", "Learners"), "users")}</ul>
        <div class="kc2-prog"><div class="kc-bar" title="${b("اكتمال الإعداد", "Setup completeness")}"><i style="width:${p}%"></i></div><span>${N(p)}% ${b("اكتمال الإعداد", "setup")}</span></div>
        <small class="kc-dates">${ic("user", 13)} ${esc(c.instructor || "—")} · ${b("حُدّثت", "Updated")} ${fmtD(c.updated_at)}</small>
        <div class="kc-act"><button type="button" class="btn btn-gold sm" data-k="open" data-a="${id}">${b("إدارة الدورة", "Manage")}</button>
          <div class="kebab"><button type="button" class="kb" data-menu="kc-${id}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button><ul class="kmenu" role="menu" hidden>
            <li><button type="button" role="menuitem" data-k="settings" data-a="${id}">${ic("edit", 16)} ${b("إعدادات الدورة", "Course settings")}</button></li>
            <li><button type="button" role="menuitem" data-k="preview" data-a="${id}">${ic("search", 16)} ${b("معاينة", "Preview")}</button></li>
            ${c.status === "published" ? `<li><button type="button" role="menuitem" data-k="unpublish" data-a="${id}">${ic("ban", 16)} ${b("إلغاء النشر", "Unpublish")}</button></li>` : c.status === "draft" ? `<li><button type="button" role="menuitem" data-k="publish" data-a="${id}">${ic("check", 16)} ${b("نشر", "Publish")}</button></li>` : ""}
            <li><button type="button" role="menuitem" data-k="duplicate" data-a="${id}">${ic("file", 16)} ${b("نسخ الدورة", "Duplicate")}</button></li>
            ${c.status === "archived" ? `<li><button type="button" role="menuitem" data-k="restore" data-a="${id}">${ic("check", 16)} ${b("استعادة", "Restore")}</button></li>` : `<li><button type="button" role="menuitem" data-k="archive" data-a="${id}">${ic("ban", 16)} ${b("أرشفة", "Archive")}</button></li>`}
            <li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-k="delete" data-a="${id}">${ic("trash", 16)} ${b("حذف", "Delete")}</button></li></ul></div></div></div></article>`;
  }

  /* ---------- نموذج بيانات الدورة (إنشاء + إعدادات) ---------- */
  const fv = (c, k, d = "") => esc(c && c[k] != null ? c[k] : d);
  const mv = (c, k, d = "") => esc(c && c.meta && c.meta[k] != null ? (Array.isArray(c.meta[k]) ? c.meta[k].join("\n") : c.meta[k]) : d);
  const sel = (id, map, cur) => `<select id="${id}">${Object.keys(map).map((k) => `<option value="${k}" ${cur === k ? "selected" : ""}>${lang(map[k])}</option>`).join("")}</select>`;
  const chk = (id, label, on) => `<label class="chk"><input id="${id}" type="checkbox" ${on ? "checked" : ""}> ${label}</label>`;
  function formPane(c, tab) {
    const aud = (c && c.meta && c.meta.audience) || {};
    if (tab === "basic") return `<label for="f-t">${b("اسم الدورة (عربي) *", "Course name (Arabic) *")}</label><input id="f-t" type="text" maxlength="200" value="${fv(c, "title_ar")}">
      <label for="f-te">${b("العنوان بالإنجليزية", "English title")}</label><input id="f-te" type="text" dir="ltr" maxlength="200" value="${fv(c, "title_en")}">
      <div class="adm-2c"><div><label for="f-code">${b("الرمز (اختياري)", "Code (optional)")}</label><input id="f-code" type="text" dir="ltr" maxlength="40" value="${fv(c, "code")}"></div><div><label for="f-ins">${b("المدرب", "Instructor")}</label><input id="f-ins" type="text" maxlength="200" value="${fv(c, "instructor")}"></div></div>
      <label for="f-s">${b("وصف مختصر *", "Short description *")}</label><textarea id="f-s" rows="2" maxlength="600">${fv(c, "short_ar")}</textarea>
      <label for="f-se">${b("وصف مختصر بالإنجليزية", "Short description (English)")}</label><textarea id="f-se" rows="2" dir="ltr" maxlength="600">${fv(c, "short_en")}</textarea>
      <label for="f-l">${b("وصف تفصيلي", "Detailed description")}</label><textarea id="f-l" rows="4" maxlength="20000">${fv(c, "long_ar")}</textarea>
      <label for="f-cv">${b("صورة الغلاف (رابط https)", "Cover image (https link)")}</label><input id="f-cv" type="text" dir="ltr" placeholder="https://…" value="${fv(c, "cover_url")}">
      <label for="f-bd">${b("شارة الدورة (رابط https أو مسار assets/…)", "Course badge (https link or assets/… path)")}</label><input id="f-bd" type="text" dir="ltr" placeholder="assets/badges/…" value="${fv(c, "badge")}">
      <div class="adm-2c"><div><label for="f-cat">${b("التصنيف", "Category")}</label>${sel("f-cat", CATS, c ? c.category : "core")}</div><div><label for="f-lv">${b("المستوى", "Level")}</label>${sel("f-lv", LEVELS, c ? c.level : "entry")}</div></div>
      <div class="adm-2c"><div><label for="f-lg">${b("اللغة", "Language")}</label><select id="f-lg">${[["ar", "العربية", "Arabic"], ["en", "English", "English"], ["both", "الاثنتان", "Both"]].map((x) => `<option value="${x[0]}" ${(c ? c.language : "ar") === x[0] ? "selected" : ""}>${b(x[1], x[2])}</option>`).join("")}</select></div><div><label for="f-ty">${b("نوع الدورة", "Course type")}</label>${sel("f-ty", TYPES, c ? c.course_type : "self_paced")}</div></div>
      <div class="adm-2c"><div><label for="f-h">${b("الساعات التدريبية", "Training hours")}</label><input id="f-h" type="number" min="0" max="5000" step="0.5" value="${fv(c, "hours", 0)}"></div><div><label for="f-d">${b("المدة (نص حر)", "Duration (text)")}</label><input id="f-d" type="text" maxlength="100" value="${fv(c, "duration_text")}"></div></div>`;
    if (tab === "details") return `<label for="f-kw">${b("الكلمات المفتاحية (مفصولة بفاصلة)", "Keywords (comma separated)")}</label><input id="f-kw" type="text" value="${mv(c, "keywords").replace(/\n/g, ", ")}">
      <label for="f-ob">${b("أهداف الدورة (سطر لكل هدف)", "Objectives (one per line)")}</label><textarea id="f-ob" rows="3">${mv(c, "objectives")}</textarea>
      <label for="f-aa">${b("الفئة المستهدفة (عربي)", "Audience (Arabic)")}</label><input id="f-aa" type="text" value="${esc(aud.ar || "")}">
      <label for="f-ae">${b("الفئة المستهدفة (إنجليزي)", "Audience (English)")}</label><input id="f-ae" type="text" dir="ltr" value="${esc(aud.en || "")}">
      <label for="f-pr">${b("المتطلبات السابقة", "Prerequisites")}</label><textarea id="f-pr" rows="2">${mv(c, "prerequisites")}</textarea>
      <label for="f-sk">${b("المهارات (سطر لكل مهارة)", "Skills (one per line)")}</label><textarea id="f-sk" rows="3">${mv(c, "skills")}</textarea>
      <label for="f-oc">${b("مخرجات التعلم (سطر لكل مخرج)", "Learning outcomes (one per line)")}</label><textarea id="f-oc" rows="3">${mv(c, "outcomes")}</textarea>`;
    if (tab === "reg") return `${chk("f-soon", b("«قريبًا»: تظهر للزوار بزر «أبدِ اهتمامك» ولا يُتاح منهجها", "“Coming soon”: shown with a “Register interest” button; curriculum not opened"), c && c.coming_soon)}
      ${chk("f-reg", b("التسجيل مفتوح", "Registration open"), !c || c.reg_open)}${chk("f-late", b("السماح بالتسجيل بعد بداية الدورة", "Allow enrollment after the start date"), !c || c.allow_late)}
      <div class="adm-2c"><div><label for="f-st">${b("تاريخ البداية", "Start date")}</label><input id="f-st" type="date" value="${ymd(c && c.starts_at)}"></div><div><label for="f-en">${b("تاريخ النهاية", "End date")}</label><input id="f-en" type="date" value="${ymd(c && c.ends_at)}"></div></div>
      <div class="adm-2c"><div><label for="f-ad">${b("مدة الوصول (أيام)", "Access period (days)")}</label><input id="f-ad" type="number" min="1" value="${fv(c, "access_days")}"></div><div><label for="f-mx">${b("الحد الأقصى للمتدربين", "Max learners")}</label><input id="f-mx" type="number" min="1" value="${fv(c, "max_students")}"></div></div>
      <label for="f-rc">${b("شروط التسجيل (نص)", "Enrollment conditions (text)")}</label><textarea id="f-rc" rows="2">${mv(c, "reg_conditions")}</textarea>
      <p class="hint">${b("يُطبَّق الحد الأقصى وإغلاق التسجيل على التسجيل اليدوي من لوحة الاشتراكات. الاشتراكات تُدار من قسم «الاشتراكات».", "The max-learners limit and closed registration apply to manual enrollment in Subscriptions.")}</p>`;
    return `${chk("f-free", b("الدورة مجانية (لا تتطلب اشتراكًا)", "Free course (no subscription required)"), c && c.is_free)}
      <div class="adm-2c"><div><label for="f-pc">${b("السعر", "Price")}</label><input id="f-pc" type="number" min="0" step="0.01" value="${fv(c, "price")}"></div><div><label for="f-cu">${b("العملة", "Currency")}</label><input id="f-cu" type="text" dir="ltr" maxlength="3" value="${fv(c, "currency", "USD")}"></div></div>
      <div hidden>${chk("f-cert", b("تمنح شهادة إتمام من المنصة (ليست شهادة PMI)", "Issues a platform completion certificate (not a PMI certificate)"), !c || c.certificate_enabled)}</div>
      <p class="hint">${b("لا توجد بوابة دفع: السعر معلومة تُعرض، وتفعيل الوصول يتم بإضافة اشتراك من قسم «الاشتراكات».", "There is no payment gateway: price is informational; access is granted by adding a subscription.")}</p>`;
  }
  const FORM_TABS = [["basic", "المعلومات الأساسية", "Basics"], ["details", "التفاصيل", "Details"], ["reg", "التسجيل", "Registration"], ["price", "السعر والشهادة", "Price & certificate"]];
  function readForm(root, base) {
    const v = (id) => { const e = $("#" + id, root); return e ? e.value : undefined; }, ck = (id) => { const e = $("#" + id, root); return e ? e.checked : undefined; };
    const lines = (id) => (v(id) || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const o = {}; const set = (k, x) => { if (x !== undefined) o[k] = x; };
    set("title_ar", v("f-t")); set("title_en", v("f-te")); set("code", v("f-code")); set("instructor", v("f-ins")); set("short_ar", v("f-s")); set("short_en", v("f-se")); set("long_ar", v("f-l"));
    set("cover_url", v("f-cv")); set("badge", v("f-bd")); set("category", v("f-cat")); set("level", v("f-lv")); set("language", v("f-lg")); set("course_type", v("f-ty")); set("hours", v("f-h") === undefined ? undefined : +v("f-h") || 0); set("duration_text", v("f-d"));
    set("coming_soon", ck("f-soon")); set("reg_open", ck("f-reg")); set("allow_late", ck("f-late")); set("starts_at", v("f-st") === undefined ? undefined : toISO(v("f-st"))); set("ends_at", v("f-en") === undefined ? undefined : toISO(v("f-en")));
    set("access_days", v("f-ad")); set("max_students", v("f-mx")); set("is_free", ck("f-free")); set("price", v("f-pc")); set("currency", v("f-cu")); set("certificate_enabled", ck("f-cert"));
    const meta = {};
    if (v("f-kw") !== undefined) { meta.keywords = (v("f-kw") || "").split(",").map((x) => x.trim()).filter(Boolean); meta.objectives = lines("f-ob"); meta.audience = { ar: v("f-aa") || "", en: v("f-ae") || "" }; meta.prerequisites = v("f-pr") || ""; meta.skills = lines("f-sk"); meta.outcomes = lines("f-oc"); }
    if (v("f-rc") !== undefined) meta.reg_conditions = v("f-rc");
    if (Object.keys(meta).length) o.meta = meta;
    return o;
  }
  function createDlg() {
    const d = X.dialog(`<form class="adm-dlgf wide" id="kcf"><h3>${b("إنشاء دورة جديدة", "Create a course")}</h3><div class="adm-tabs" role="tablist">${FORM_TABS.map((t, i) => `<button type="button" role="tab" class="${i ? "" : "on"}" data-ft="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div>
      ${FORM_TABS.map((t, i) => `<div class="kc-pane" data-pane="${t[0]}" ${i ? "hidden" : ""}>${formPane(null, t[0])}</div>`).join("")}
      <p id="kc-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("إنشاء الدورة", "Create course")}</button></div></form>`);
    d.classList.add("wide"); $("[data-close]", d).onclick = () => d.close();
    $$("[data-ft]", d).forEach((t) => (t.onclick = () => { $$("[data-ft]", d).forEach((x) => x.classList.toggle("on", x === t)); $$(".kc-pane", d).forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.ft)); }));
    $("#kcf", d).onsubmit = async (e) => {
      e.preventDefault(); const err = $("#kc-err", d); err.textContent = ""; const f = readForm(d);
      if (!(f.title_ar || "").trim() || !(f.short_ar || "").trim()) { err.textContent = b("اسم الدورة والوصف المختصر مطلوبان.", "Course name and short description are required."); return; }
      const btn = $("[type=submit]", d); btn.disabled = true;
      try { const id = await X.rpcv("admin_create_course", { p: f }); d.close(); await X.reload(); K.wc = id; K.wtab = "overview"; X.draw(); X.toast(b("تم إنشاء الدورة كمسودة.", "Course created as a draft.")); }
      catch (x) { err.textContent = errText(x); btn.disabled = false; }
    };
  }

  /* ---------- مساحة عمل الدورة ---------- */
  const CTABS = ["lessons", "files", "acts"]; /* تبويبات المحتوى على مستوى الدورة: تعرض كل الوحدات بنوع واحد */
  const WTABS = [["overview", "نظرة عامة", "Overview", "layers"], ["plan", "خطة الدراسة", "Study plan", "calendar"], ["lessons", "الدروس", "Lessons", "book"], ["files", "الملفات", "Files", "book"], ["acts", "الأنشطة", "Activities", "layers"], ["quizzes", "الاختبارات", "Quizzes", "check"], ["students", "المتدربون", "Learners", "users"], ["groups", "المجموعات التدريبية", "Training groups", "layers"], ["certs", "الشهادات", "Certificates", "award"], ["reports", "التقارير", "Reports", "chart"], ["settings", "إعدادات الدورة", "Settings", "shield"]];
  function workspaceView() {
    const c = course(K.wc); if (!c) { K.wc = null; return listView(); }
    const s = eff(c);
    const st = statsOf(c.id), col = (window.COURSE_COLOR ? window.COURSE_COLOR.of(c.id) : CCOLOR[c.category] || "#1d4ed8"), cv = c.cover_url ? `style="--cc:${col};background-image:linear-gradient(100deg,rgba(5,11,26,.88),rgba(5,11,26,.55)),url('${esc(c.cover_url)}')"` : `style="--cc:${col}"`;
    const chip = (t) => (t ? `<span class="kc-chip">${t}</span>` : "");
    return `<div class="kc-backrow"><button type="button" class="btn btn-line sm" data-k="back">${ic("arrow", 16, "flip")} ${b("كل الدورات", "All courses")}</button></div><section class="kc-hero" ${cv}><div class="kc-hero-in">${c.badge ? `<img class="kc-hero-badge" src="${esc(c.badge)}" alt="">` : ""}<div class="kc-hero-t">
      <div class="kc-hero-en"><bdi dir="ltr">${X.isAr() && c.title_en ? esc(c.title_en) : ""}</bdi>${c.code ? `<span class="kc-hero-code" dir="ltr">${esc(c.code)}</span>` : ""}</div><h1>${esc(title(c))}</h1>
      <div class="kc-chips">${stBadge(s)}${chip(c.level in LEVELS ? lang(LEVELS[c.level]) : "")}${chip(lang(TYPES[c.course_type] || ["", ""]))}${chip(c.instructor ? ic("user", 13) + " " + esc(c.instructor) : "")}${chip(st.hours ? ic("calendar", 13) + " " + N(st.hours) + " " + b("ساعة", "h") : "")}${chip(ic("users", 13) + " " + N(st.learners) + " " + b("متدرب", "learners"))}</div></div>
      <div class="adm-hbtns kc-hero-b"><button type="button" class="btn btn-line" data-k="preview" data-a="${esc(c.id)}">${ic("search", 18)} ${b("معاينة", "Preview")}</button>
        ${c.status === "published" ? `<button type="button" class="btn btn-line" data-k="unpublish" data-a="${esc(c.id)}">${b("إلغاء النشر", "Unpublish")}</button>` : c.status === "archived" ? `<button type="button" class="btn btn-gold" data-k="restore" data-a="${esc(c.id)}">${b("استعادة", "Restore")}</button>` : `<button type="button" class="btn btn-gold" data-k="publish" data-a="${esc(c.id)}">${ic("check", 18)} ${b("نشر الدورة", "Publish")}</button>`}</div></div></section>
      <div class="adm-tabs kc-tabs" role="tablist">${WTABS.map((t) => `<button type="button" role="tab" class="${K.wtab === t[0] ? "on" : ""}" aria-selected="${K.wtab === t[0]}" data-k="wtab" data-a="${t[0]}">${ic(t[3], 15)} ${b(t[1], t[2])}</button>`).join("")}</div>
      <div class="kc-body" id="k-body">${tabBody(c)}</div>`;
  }
  const tabBody = (c) => ({ overview: overviewTab, plan: (c) => (window.KSP ? window.KSP.tab(c.id) : ""), lessons: curriculumTab, files: curriculumTab, acts: curriculumTab, quizzes: quizzesTab, activities: (c) => (window.KRES ? window.KRES.tab(c.id) : ""), students: studentsTab, groups: groupsTab, certs: (c) => (window.ACERT ? window.ACERT.view(c.id) : ""), reports: reportsTab, settings: settingsTab }[K.wtab](c));

  function overviewTab(c) {
    const us = unitsOf(c.id), ls = lessonsOf(c.id), pub = ls.filter((l) => l.status === "published" && !l.hidden), subs = subsOf(c.id);
    setTimeout(loadIssues, 0);
    const st = statsOf(c.id), col = (window.COURSE_COLOR ? window.COURSE_COLOR.of(c.id) : CCOLOR[c.category] || "#1d4ed8"), p = completeness(c);
    const tile = (n, l, i) => `<div class="kc-tile"><span class="kc-tile-i">${ic(i, 20)}</span><b>${N(n)}</b><small>${l}</small></div>`;
    return `<div class="kc-ov" style="--cc:${col}"><div class="kc-tiles">${tile(st.units, b("وحدات دراسية", "Modules"), "layers")}${tile(st.lessons, b("دروس", "Lessons"), "play")}${tile(st.files, b("ملفات", "Files"), "file")}${tile(st.questions, b("أسئلة", "Questions"), "check")}${tile(st.hours, b("ساعات تدريبية", "Training hours"), "calendar")}${tile(st.learners, b("متدربون", "Learners"), "users")}${tile(subs.filter((x) => x.status === "active").length, b("اشتراكات فعّالة", "Active subs"), "shield")}</div>
      <div class="kc-two"><section class="kc-card"><h3>${b("جاهزية النشر", "Publish readiness")}</h3><div class="kc-ring"><div class="kc-bar"><i style="width:${p}%"></i></div><span>${N(p)}% ${b("اكتمال الإعداد", "setup")}</span></div><div id="k-issues" aria-live="polite">${b("جارٍ الفحص…", "Checking…")}</div>
        <p class="hint">${b("الحفظ لا ينشر الدورة تلقائيًا؛ النشر قرار منفصل.", "Saving never publishes automatically; publishing is a separate action.")}</p></section>
      <section class="kc-card"><h3>${b("ملخص", "Summary")}</h3><dl class="adm-dl"><div><dt>${b("الحالة", "Status")}</dt><dd>${stBadge(eff(c))}</dd></div><div><dt>${b("التصنيف", "Category")}</dt><dd>${c.category in CATS ? lang(CATS[c.category]) : esc(c.category)}</dd></div><div><dt>${b("المستوى", "Level")}</dt><dd>${c.level in LEVELS ? lang(LEVELS[c.level]) : esc(c.level)}</dd></div><div><dt>${b("النوع", "Type")}</dt><dd>${lang(TYPES[c.course_type] || ["", ""])}</dd></div><div><dt>${b("السعر", "Price")}</dt><dd>${c.is_free ? b("مجانية", "Free") : c.price ? esc(c.price + " " + c.currency) : "—"}</dd></div><div><dt>${b("أُنشئت", "Created")}</dt><dd>${fmtD(c.created_at)}</dd></div><div><dt>${b("آخر تحديث", "Updated")}</dt><dd>${fmtD(c.updated_at)}</dd></div></dl></section></div>
      ${c.short_ar ? `<section class="kc-card"><h3>${b("وصف الدورة", "Description")}</h3><p class="kc-desc">${esc(c.short_ar)}</p></section>` : ""}</div>`;
  }
  async function loadIssues() {
    const box = $("#k-issues"); if (!box || !K.wc) return;
    try {
      const { data, error } = await X.db.rpc("course_publish_issues", { p_id: K.wc }); if (error) throw error;
      box.innerHTML = data.length ? `<ul class="kc-issues">${data.map((x) => `<li class="bad">${ic("close", 14)} ${ISSUE[x] ? lang(ISSUE[x]) : esc(x)}</li>`).join("")}</ul>` : `<p class="kc-ok">${ic("check", 16)} ${b("لا نواقص: الدورة جاهزة للنشر.", "No issues: the course is ready to publish.")}</p>`;
    } catch (x) { box.textContent = errText(x); }
  }

  /* ---------- الاختبارات ---------- */
  function unitQuizzesTab(c) {
    const us = unitsOf(c.id);
    if (!K.qcount) { loadQcount(); }
    return `<section class="adm-list"><div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الوحدة", "Module")}</th><th>${b("الأسئلة", "Questions")}</th><th class="hide-m">${b("درجة النجاح", "Pass mark")}</th><th class="hide-m">${b("ترتيب عشوائي", "Shuffle")}</th><th class="col-a"><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>
      ${us.map((u) => `<tr><td><b>${esc(u.title)}</b></td><td>${K.qcount ? N(K.qcount[u.course_id] || 0) : "…"}</td><td class="hide-m">${u.pass_score ? N(u.pass_score) + "%" : b("الافتراضي", "Default")}</td><td class="hide-m">${u.shuffle ? b("نعم", "Yes") : b("لا", "No")}</td>
        <td class="col-a"><button type="button" class="btn btn-line sm" data-k="qset" data-a="${esc(u.course_id)}">${b("إعدادات", "Settings")}</button> <button type="button" class="btn btn-line sm" data-k="ures" data-a="${esc(u.course_id)}">${b("مصادر التعلّم", "Resources")}</button> <button type="button" class="btn btn-gold sm" data-k="quiz" data-a="${esc(u.course_id)}">${b("إدارة الأسئلة", "Manage questions")}</button></td></tr>`).join("") || `<tr><td colspan="5">${b("أضف وحدات من تبويب المحتوى التدريبي أولًا.", "Add modules from the Training content tab first.")}</td></tr>`}</tbody></table></div></section>
      <p class="hint">${b("الاختبار النهائي لكل وحدة، وكل ما يخص الأسئلة والاختبارات هنا فقط (وليس في تبويب المحتوى التدريبي). درجة النجاح والترتيب العشوائي من زر «إعدادات». الاستيراد يدعم Aiken وCSV. بنك أسئلة مستقل وعدد المحاولات والمؤقّت غير مفعّلة بعد.", "One final quiz per module; everything about questions and quizzes lives here only (not in the Training content tab). Pass mark and shuffle are under “Settings”. Import supports Aiken and CSV. A shared question bank, attempt limits and timers are not available yet.")}</p>`;
  }
  function quizzesTab(c) {
    const sub = K.qsub || "home"; if (sub === "seb") setTimeout(() => { const h = $("#seb-course"); if (h && window.ASEB) window.ASEB.mountCourse(h, c.id); }, 0);
    const chip = (k, ar, en) => `<button type="button" class="btn ${sub === k ? "btn-gold" : "btn-line"} sm" data-k="qsub" data-a="${k}">${b(ar, en)}</button>`;
    return `<div class="adm-hbtns kc-tb">${chip("home", "نظرة عامة", "Overview")}${chip("bank", "بنك الأسئلة", "Question bank")}${chip("domain", "اختبارات الوحدات", "Unit exams")}${chip("full", "الاختبارات الشاملة", "Full-length exams")}${chip("mist", "اختبر أخطاءك", "Test your mistakes")}${chip("seb", "متصفح آمن SEB", "Secure browser (SEB)")}</div>` + (sub === "seb" ? `<div id="seb-course"></div>` : `<div id="x-root">${window.KEX.render(c.id, sub === "units" ? "home" : sub)}</div>`);
  }
  async function loadQcount() {
    const { data } = await X.db.from("quiz_content").select("course_id"); K.qcount = {}; (data || []).forEach((r) => (K.qcount[r.course_id] = (K.qcount[r.course_id] || 0) + 1));
    if (K.wtab === "quizzes") { const body = $("#k-body"); if (body) body.innerHTML = tabBody(course(K.wc)); }
  }
  function parseAiken(text) {
    const out = []; let cur = null;
    text.replace(/\r/g, "").split("\n").forEach((raw) => {
      const line = raw.trim(); if (!line) return;
      const opt = line.match(/^([A-Fa-f])[\.\)]\s*(.+)$/), ans = line.match(/^ANSWER\s*:\s*([A-Fa-f])/i);
      if (ans && cur) { cur.answer = ans[1].toUpperCase().charCodeAt(0) - 65; if (cur.options.length >= 2 && cur.answer < cur.options.length) out.push(cur); cur = null; }
      else if (opt && cur) cur.options.push(opt[2].trim());
      else if (!opt) cur = { q: line, options: [], answer: 0, why: "" };
    });
    return out;
  }
  function parseCsvRows(text) {
    const rows = []; let row = [], cur = "", q = false; const d = (text.split(/\r?\n/)[0] || "").includes(";") && !(text.split(/\r?\n/)[0] || "").includes(",") ? ";" : ",";
    const push = () => { row.push(cur); cur = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === d) { row.push(cur); cur = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; push(); } else cur += ch; }
    if (cur || row.length) push(); return rows;
  }
  function parseQuizCsv(text) {
    const rows = parseCsvRows(text.replace(/^﻿/, "")), out = [];
    if (rows.length < 2) return out;
    const head = rows[0].map((h) => h.trim().toLowerCase()), iq = head.findIndex((h) => ["question", "q", "السؤال"].includes(h)), ia = head.findIndex((h) => ["answer", "correct", "الإجابة"].includes(h)), iw = head.findIndex((h) => ["explanation", "why", "الشرح"].includes(h));
    const io = head.map((h, i) => (/^(option|choice|opt|الخيار)\s*\d*$/.test(h) || /^[a-f]$/.test(h) ? i : -1)).filter((i) => i >= 0);
    if (iq < 0 || ia < 0 || io.length < 2) return out;
    rows.slice(1).forEach((r) => {
      const options = io.map((i) => (r[i] || "").trim()).filter(Boolean); let a = (r[ia] || "").trim();
      const ai = /^[A-Fa-f]$/.test(a) ? a.toUpperCase().charCodeAt(0) - 65 : (+a || 0) - 1;
      if ((r[iq] || "").trim() && options.length >= 2 && ai >= 0 && ai < options.length) out.push({ q: r[iq].trim(), options, answer: ai, why: iw >= 0 ? (r[iw] || "").trim() : "" });
    });
    return out;
  }
  async function quizDlg(uid) {
    const u = K.units.find((x) => x.course_id === uid); if (!u) return;
    const { data, error } = await X.db.from("quiz_content").select("q_idx,q,options,answer,why").eq("course_id", uid).order("q_idx");
    if (error) return X.toast(errText(error), true);
    let Q = (data || []).map((r) => ({ q: r.q, options: [...r.options], answer: r.answer, why: r.why || "" }));
    const d = X.dialog('<form class="adm-dlgf wide" id="quizf"></form>'); d.classList.add("wide"); const form = $("#quizf", d);
    const sync = () => $$(".q-row", d).forEach((r) => { const i = +r.dataset.i; Q[i] = { q: $(".q-q", r).value, options: $$(".q-o", r).map((x) => x.value), answer: +(($("input[type=radio]:checked", r) || {}).value || 0), why: $(".q-w", r).value }; });
    const paint = () => {
      form.innerHTML = `<h3>${b("أسئلة الاختبار: ", "Quiz: ")}${esc(u.title)}</h3><p>${b("الأسئلة للمشتركين فقط. حدّد الإجابة الصحيحة بالدائرة.", "Questions are subscriber-only. Mark the correct answer with the radio button.")}</p>
        <div class="l-list">${Q.map((x, i) => `<div class="q-row" data-i="${i}"><div class="l-top"><b>${N(i + 1)}</b><input class="q-q" type="text" maxlength="400" placeholder="${b("نص السؤال", "Question")}" value="${esc(x.q)}"><button type="button" class="btn btn-line sm" data-qm="up" data-i="${i}" ${i ? "" : "disabled"}>↑</button><button type="button" class="btn btn-line sm" data-qm="down" data-i="${i}" ${i < Q.length - 1 ? "" : "disabled"}>↓</button><button type="button" class="btn btn-line sm" data-qm="del" data-i="${i}" aria-label="${b("حذف", "Delete")}">${ic("trash", 16)}</button></div>
          ${x.options.map((o, k) => `<label class="q-opt"><input type="radio" name="ans${i}" value="${k}" ${x.answer === k ? "checked" : ""}><input class="q-o" type="text" maxlength="300" value="${esc(o)}" placeholder="${b("خيار", "Option")} ${N(k + 1)}"></label>`).join("")}
          <input class="q-w" type="text" maxlength="500" placeholder="${b("شرح الإجابة (اختياري)", "Explanation (optional)")}" value="${esc(x.why)}"></div>`).join("")}</div>
        <div class="adm-chips"><button type="button" class="btn btn-line sm" data-qm="add">${ic("plus", 16)} ${b("إضافة سؤال", "Add question")}</button><label class="btn btn-line sm kc-file">${ic("upload", 16)} ${b("استيراد Aiken / CSV", "Import Aiken / CSV")}<input id="q-file" type="file" accept=".txt,.csv,text/plain,text/csv" hidden></label><button type="button" class="btn btn-line sm" data-qm="prev">${ic("search", 16)} ${b("معاينة", "Preview")}</button></div>
        <p id="q-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ الأسئلة", "Save quiz")}</button></div>`;
      $("[data-close]", d).onclick = () => d.close();
      $("#q-file", d).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; sync(); const t = await f.text(); const got = /\.csv$/i.test(f.name) ? parseQuizCsv(t) : parseAiken(t); if (!got.length) { $("#q-err", d).textContent = b("لم أتعرف على أي سؤال في الملف. تأكد من صيغة Aiken أو أعمدة CSV (question, option1..., answer).", "No questions recognised. Check the Aiken format or CSV columns (question, option1..., answer)."); return; } Q.push(...got); paint(); X.toast(N(got.length) + b(" سؤال مستورد (لم يُحفظ بعد).", " questions imported (not saved yet).")); };
    };
    paint();
    form.onclick = (e) => {
      const t = e.target.closest("[data-qm]"); if (!t) return; sync(); const i = +t.dataset.i, k = t.dataset.qm;
      if (k === "add") Q.push({ q: "", options: ["", "", "", ""], answer: 0, why: "" }); else if (k === "del") Q.splice(i, 1);
      else if (k === "up" && i > 0) [Q[i - 1], Q[i]] = [Q[i], Q[i - 1]]; else if (k === "down" && i < Q.length - 1) [Q[i + 1], Q[i]] = [Q[i], Q[i + 1]];
      else if (k === "prev") { quizPreview(u.title, Q); return; }
      paint();
    };
    form.onsubmit = async (e) => {
      e.preventDefault(); sync(); const err = $("#q-err", d); err.textContent = "";
      if (Q.some((x) => !x.q.trim() || x.options.some((o) => !o.trim()))) { err.textContent = b("أكمل نص كل سؤال وخياراته.", "Complete every question and its options."); return; }
      const btn = $("[type=submit]", d); btn.disabled = true;
      try { await X.rpc("admin_save_quiz", { p_course: uid, p_quiz: Q.map((x) => ({ q: x.q.trim(), options: x.options.map((o) => o.trim()), answer: x.answer, why: x.why.trim() })) }); d.close(); K.qcount = null; X.toast(b("تم حفظ الأسئلة.", "Quiz saved.")); if (K.wtab === "quizzes") X.draw(); }
      catch (x) { err.textContent = errText(x); btn.disabled = false; }
    };
  }
  function quizSettingsDlg(uid) {
    const u = K.units.find((x) => x.course_id === uid); if (!u) return;
    const d = X.dialog(`<form class="adm-dlgf" id="qsf"><h3>${b("إعدادات الاختبار: ", "Quiz settings: ")}${esc(u.title)}</h3>
      <label for="qs-p">${b("درجة النجاح % (فارغ = الافتراضي 70)", "Pass mark % (empty = default 70)")}</label><input id="qs-p" type="number" min="1" max="100" placeholder="70" value="${esc(u.pass_score || "")}">
      ${chk("qs-s", b("ترتيب الأسئلة عشوائي لكل متدرب", "Shuffle questions for each learner"), u.shuffle)}
      <p id="qs-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#qsf", d).onsubmit = async (e) => {
      e.preventDefault(); const v = $("#qs-p", d).value;
      try { await X.rpc("admin_set_quiz_settings", { p_unit: uid, p_pass: v ? Math.min(100, Math.max(1, +v)) : null, p_shuffle: $("#qs-s", d).checked }); d.close(); await X.reload(); X.draw(); X.toast(b("تم حفظ إعدادات الاختبار.", "Quiz settings saved.")); }
      catch (x) { $("#qs-err", d).textContent = errText(x); }
    };
  }
  function quizPreview(name, Q) {
    X.dialog(`<div class="adm-dlgf wide"><h3>${b("معاينة الاختبار: ", "Quiz preview: ")}${esc(name)}</h3><p>${N(Q.length)} ${b("سؤال", "questions")}</p>${Q.map((q, i) => `<fieldset class="q" style="border:1px solid var(--line);margin:10px 0;padding:12px;border-radius:12px"><h4>${N(i + 1)}. ${esc(q.q)}</h4>${q.options.map((o, k) => `<div class="${k === q.answer ? "kc-ok" : ""}">${k === q.answer ? "✓" : "○"} ${esc(o)}</div>`).join("")}${q.why ? `<small>${esc(q.why)}</small>` : ""}</fieldset>`).join("") || "<p>—</p>"}<div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div></div>`).classList.add("wide");
  }

  /* ---------- المتدربون ---------- */
  function progressOf(uid, cid) {
    const us = unitsOf(cid), ids = new Set(us.map((u) => u.course_id)), ls = leavesOf(cid).filter((l) => l.status === "published" && !l.hidden);
    const done = X.S.lessons.filter((r) => r.user_id === uid && ids.has(r.course_id)), key = new Set(done.map((r) => r.course_id + ":" + r.lesson_idx));
    const nDone = ls.filter((l) => key.has(l.course_id + ":" + l.lesson_idx)).length, reqLeft = ls.filter((l) => l.required && !key.has(l.course_id + ":" + l.lesson_idx)).length;
    const qs = X.S.quizzes.filter((r) => r.user_id === uid && ids.has(r.course_id)), qNeeded = us.filter((u) => (K.qcount || {})[u.course_id] > 0 || true).length;
    const last = [...done.map((r) => r.completed_at), ...qs.map((r) => r.updated_at)].filter(Boolean).sort().pop();
    const total = ls.length + us.length, got = nDone + qs.filter((r) => r.passed).length;
    return { pct: total ? Math.round((got / total) * 100) : 0, lessons: nDone, totalLessons: ls.length, complete: ls.length > 0 && reqLeft === 0 && qs.filter((r) => r.passed).length >= us.length, last, qs, qNeeded };
  }
  const groupsTab = (c) => (window.KGRP ? window.KGRP.render(c.id) : "");
  const stuRowsAll = (c) => X.S.subs.filter((s) => s.program_id === c.id).sort((a, d) => String(d.created_at).localeCompare(String(a.created_at))).map((s) => { const u = X.userOf(s.user_id), p = progressOf(s.user_id, c.id); return { s, u, p, e: X.eff(s), g: (window.KGRP && window.KGRP.groupsOf(c.id, s.user_id)) || [] }; });
  function stuBody(c) {
    const q = (K.sq || "").trim().toLowerCase(), qd = q.replace(/\D/g, "");
    const rows = stuRowsAll(c).filter((r) => { if (K.sg && K.sg !== "all" && !(K.sg === "none" ? !r.g.length : r.g.includes(K.sg))) return false; if (K.ss && K.ss !== "all" && r.e !== K.ss) return false; if (!q) return true; const ph = String(r.u.phone || ""); return [X.uname(r.u), X.courseNo(r.u.id, c.id), r.u.email || "", ph, r.g.join(" ")].join(" ").toLowerCase().includes(q) || (qd.length >= 3 && ph.replace(/\D/g, "").includes(qd)); });
    if (!rows.length) return `<tr><td colspan="10" class="adm-muted" style="text-align:center;padding:18px">${b("لا نتائج مطابقة للبحث.", "No matching learners.")}</td></tr>`;
    return rows.map((r) => `<tr><td class="adm-code">${window.tnBadge(c.id, X.courseNo(r.u.id, c.id))}</td><td><button type="button" class="adm-ucell" data-k="sreport" data-a="${esc(r.s.id)}" title="${b("عرض تقرير المتدرب", "Open learner report")}"><span class="av" data-av="${esc(r.u.id || "")}" aria-hidden="true">${esc(X.initials(r.u))}</span><span><b>${esc(X.uname(r.u))}</b></span></button></td><td class="hide-m"><small dir="ltr">${esc(r.u.email || "")}</small></td><td class="hide-m"><span dir="ltr" class="adm-phone">${r.u.phone ? esc(r.u.phone) : "—"}</span></td><td class="hide-m">${r.g.length ? esc(r.g.join("، ")) : "—"}</td><td>${X.subBadge(r.e)}</td><td class="hide-m">${r.s.expires_at ? fmtD(r.s.expires_at) : "—"}</td>
          <td><div class="bar-p"><i style="width:${r.p.pct}%"></i></div><small>${N(r.p.pct)}% · ${N(r.p.lessons)}/${N(r.p.totalLessons)}</small></td><td class="hide-m">${fmtD(r.p.last)}</td><td>${r.p.complete ? `<span class="abadge ss-active"><i></i>${b("مكتمل", "Completed")}</span>` : r.p.pct ? `<span class="abadge ss-pending"><i></i>${b("قيد التقدم", "In progress")}</span>` : `<span class="abadge ss-expired"><i></i>${b("لم يبدأ", "Not started")}</span>`}</td></tr>`).join("");
  }
  const stuFilters = (c) => {
    const gs = [...new Set(stuRowsAll(c).flatMap((r) => r.g))].sort(), opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
    const SS = { active: b("نشط", "Active"), pending: b("معلّق", "Pending"), expired: b("منتهٍ", "Expired"), cancelled: b("ملغى", "Cancelled") };
    return `<select id="st-g" aria-label="${b("المجموعة التدريبية", "Training group")}">${opt("all", b("كل المجموعات", "All groups"), K.sg || "all")}${opt("none", b("بلا مجموعة", "No group"), K.sg || "all")}${gs.map((g) => opt(g, g, K.sg || "all")).join("")}</select><select id="st-s" aria-label="${b("حالة الاشتراك", "Subscription status")}">${opt("all", b("كل حالات الاشتراك", "All statuses"), K.ss || "all")}${Object.keys(SS).map((k) => opt(k, SS[k], K.ss || "all")).join("")}</select>`;
  };
  function studentsTab(c) {
    const n = X.S.subs.filter((s) => s.program_id === c.id).length;
    if (window.KGRP) window.KGRP.load(c.id).then(() => { const t = $("#st-body"); if (t && K.wc === c.id) { t.innerHTML = stuBody(c); const fl = $("#st-fl"); if (fl) fl.innerHTML = stuFilters(c); } });
    return `<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-k="addsub">${ic("userplus", 16)} ${b("إضافة متدرب", "Add learner")}</button><button type="button" class="btn btn-line sm" data-k="exportsub">${ic("download", 16)} ${b("تصدير", "Export")}</button><button type="button" class="btn btn-line sm" data-k="printsub">${ic("printer", 16)} ${b("طباعة", "Print")}</button></div>
      ${n ? `<div class="adm-tools"><label class="adm-search">${ic("search", 18)}<input id="st-q" type="search" autocomplete="off" value="${esc(K.sq || "")}" placeholder="${b("ابحث بالاسم أو البريد أو الهاتف أو المجموعة", "Search by name, email, phone or group")}" aria-label="${b("بحث", "Search")}"></label><span id="st-fl" class="adm-fl">${stuFilters(c)}</span></div>` : ""}
      <section class="adm-list">${n ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("رقم المتدرب", "Trainee no.")}</th><th>${b("المتدرب", "Learner")}</th><th class="hide-m">${b("البريد", "Email")}</th><th class="hide-m">${b("رقم الهاتف", "Phone")}</th><th class="hide-m">${b("المجموعة التدريبية", "Training group")}</th><th>${b("الاشتراك", "Subscription")}</th><th class="hide-m">${b("الانتهاء", "Expiry")}</th><th>${b("التقدم", "Progress")}</th><th class="hide-m">${b("آخر نشاط", "Last activity")}</th><th>${b("الإكمال", "Completion")}</th></tr></thead><tbody id="st-body">
        ${stuBody(c)}</tbody></table></div>`
      : `<div class="adm-empty">${ic("users", 32)}<h3>${b("لا يوجد متدربون في هذه الدورة", "No learners in this course")}</h3><p>${b("أضف متدربًا ليظهر هنا، ويُنشأ الاشتراك في قسم الاشتراكات.", "Add a learner; the subscription is created in Subscriptions.")}</p></div>`}</section>`;
  }
  function studentRows(c) {
    return X.S.subs.filter((s) => s.program_id === c.id).map((s) => { const u = X.userOf(s.user_id), p = progressOf(s.user_id, c.id); return [X.uname(u), u.email || "", u.phone || "", ((window.KGRP && window.KGRP.groupsOf(c.id, s.user_id)) || []).join(" | "), X.eff(s), s.starts_at ? String(s.starts_at).slice(0, 10) : "", s.expires_at ? String(s.expires_at).slice(0, 10) : "", p.pct, p.lessons, p.totalLessons, p.last ? String(p.last).slice(0, 10) : "", p.complete ? "yes" : "no", X.courseNo(s.user_id, c.id)]; });
  }

  /* ---------- تقرير متدرب في الدورة: خريطة الإكمال والاختبارات ونقاط الضعف (للمدير) ---------- */
  const DIFF = { easy: ["سهل", "Easy"], medium: ["متوسط", "Medium"], hard: ["صعب", "Hard"] };
  const domName = (d) => (!d || d.indexOf("الافتراضي") === 0 ? "" : d);
  /* يحسب من الصفوف وحدها (دون واجهة) حتى يمكن تجربته */
  function analyse(units, attempts) {
    const dom = new Map(), dif = new Map(), add = (m, k, got, max) => { const o = m.get(k) || { name: k, got: 0, max: 0, n: 0 }; o.got += got; o.max += max; o.n++; m.set(k, o); };
    attempts.forEach((a) => (a.q || []).forEach((q) => { const max = +q.max || 1, got = q.got != null ? +q.got : q.ok ? max : 0; if (domName(q.domain)) add(dom, q.domain, got, max); if (q.difficulty) add(dif, q.difficulty, got, max); }));
    const list = (m) => [...m.values()].map((o) => ({ ...o, pct: o.max ? Math.round((o.got / o.max) * 100) : 0 })).sort((a, c) => a.pct - c.pct);
    const domains = list(dom), weak = domains.filter((d) => d.pct < 70);
    const unread = units.filter((u) => u.total && u.done < u.total).sort((a, c) => a.done / a.total - c.done / c.total);
    const failed = units.filter((u) => u.quiz && !u.quiz.passed);
    const untested = units.filter((u) => u.total && u.done === u.total && !u.quiz);
    return { domains, weak, levels: list(dif), unread, failed, untested };
  }
  function reportData(c, uid, attempts) {
    const ids = new Set(unitIds(c.id)), key = new Set(X.S.lessons.filter((r) => r.user_id === uid).map((r) => r.course_id + ":" + r.lesson_idx));
    const vis = leavesOf(c.id).filter((l) => l.status === "published" && !l.hidden);
    const units = unitsOf(c.id).map((u) => {
      const ls = vis.filter((l) => l.course_id === u.course_id).map((l) => ({ title: l.title, done: key.has(l.course_id + ":" + l.lesson_idx) }));
      return { id: u.course_id, title: u.title_ar || u.title || u.course_id, lessons: ls, total: ls.length, done: ls.filter((l) => l.done).length, quiz: X.S.quizzes.find((r) => r.user_id === uid && r.course_id === u.course_id) || null };
    });
    const mine = (attempts || []).filter((a) => ids.has(a.course_id) || a.course_id === c.id);
    return { units, attempts: mine, ...analyse(units, mine) };
  }
  function reportHtml(c, s, u, d, note) {
    const p = progressOf(u.id, c.id), k = (n, l) => `<div class="adm-k"><b>${n}</b><small>${l}</small></div>`;
    const bar = (v) => `<div class="bar-p"><i style="width:${v}%"></i></div>`, li = (a) => `<ul class="rep-ul">${a.map((x) => `<li>${x}</li>`).join("")}</ul>`;
    const names = (a) => a.slice(0, 4).map((x) => esc(x.title)).join("، ") + (a.length > 4 ? " …" : "");
    const idle = p.last ? Math.floor((Date.now() - new Date(p.last).getTime()) / DAY) : null;
    const tips = [];
    if (d.weak.length) tips.push(b("ركّز على المجالات الأضعف في الاختبارات: ", "Focus on the weakest exam domains: ") + d.weak.slice(0, 3).map((x) => `<b>${esc(x.name)}</b> (${N(x.pct)}%)`).join("، "));
    if (d.failed.length) tips.push(b("راجع ثم أعد اختبار: ", "Review, then retake the quiz of: ") + names(d.failed));
    if (d.unread.length) tips.push(b("أكمل دروس: ", "Finish the lessons of: ") + names(d.unread));
    if (d.untested.length) tips.push(b("أجرِ اختبار الوحدات المكتملة: ", "Take the quiz of finished units: ") + names(d.untested));
    if (idle == null) tips.push(b("لم يبدأ الدراسة بعد؛ تواصل معه لبدء أول درس.", "Has not started yet; reach out about the first lesson."));
    else if (idle >= 14) tips.push(b("متوقف منذ " + N(idle) + " يومًا؛ يحتاج متابعة.", "Inactive for " + N(idle) + " days; needs a follow-up."));
    const lv = d.levels.map((x) => esc(b(...(DIFF[x.name] || [x.name, x.name]))) + " " + N(x.pct) + "%").join(" · ");
    return `<h3>${b("تقرير المتدرب: ", "Learner report: ")}${esc(X.uname(u))} ${window.tnBadge(c.id, X.courseNo(u.id, c.id))}</h3><p class="adm-muted" dir="auto">${esc(title(c))} · ${esc(u.email || "")}</p>
      <div class="adm-ks kc-ks">${k(N(p.pct) + "%", b("التقدم", "Progress"))}${k(N(p.lessons) + "/" + N(p.totalLessons), b("دروس مكتملة", "Lessons done"))}${k(N(d.units.filter((x) => x.quiz && x.quiz.passed).length) + "/" + N(d.units.length), b("اختبارات وحدات ناجحة", "Unit quizzes passed"))}${k(p.last ? fmtD(p.last) : "—", b("آخر نشاط", "Last activity"))}</div>
      <h4>${b("ما يحتاج أن يركّز عليه", "What to focus on")}</h4>${tips.length ? li(tips) : `<p class="kc-ok">✓ ${b("لا توجد نقاط ضعف ظاهرة.", "No visible weak points.")}</p>`}
      <h4>${b("الأداء حسب المجال", "Performance by domain")}</h4>${note ? `<p class="adm-err">${esc(note)}</p>` : d.domains.length ? d.domains.map((x) => `<div class="rep-row${x.pct < 70 ? " weak" : ""}"><span dir="auto">${esc(x.name)}</span>${bar(x.pct)}<small>${N(x.pct)}% · ${N(x.n)} ${b("سؤال", "questions")}</small></div>`).join("") : `<p class="adm-muted">${b("لا توجد إجابات اختبارات مصنّفة بمجالات بعد.", "No domain-tagged exam answers yet.")}</p>`}${lv ? `<p class="adm-muted">${b("حسب الصعوبة: ", "By difficulty: ")}${lv}</p>` : ""}
      <h4>${b("خريطة الإكمال", "Completion map")}</h4>${d.units.map((x) => `<details class="rep-u"${x.done && x.done < x.total ? " open" : ""}><summary><span dir="auto">${esc(x.title)}</span><small>${N(x.done)}/${N(x.total)} · ${x.quiz ? b("الاختبار ", "Quiz ") + N(x.quiz.best_score) + "%" + (x.quiz.passed ? " ✓" : " ✗") : b("لم يُختبر", "No quiz yet")}</small></summary>${bar(x.total ? Math.round((x.done / x.total) * 100) : 0)}<ul class="rep-ls">${x.lessons.map((l) => `<li class="${l.done ? "done" : ""}" dir="auto">${l.done ? "✓" : "○"} ${esc(l.title)}</li>`).join("")}</ul></details>`).join("") || `<p class="adm-muted">—</p>`}
      <h4>${b("محاولات الاختبارات", "Exam attempts")}</h4>${d.attempts.length ? `<div class="adm-tblw"><table class="adm-tbl rep-t"><thead><tr><th>${b("الاختبار", "Exam")}</th><th>${b("التاريخ", "Date")}</th><th>${b("النتيجة", "Score")}</th></tr></thead><tbody>${d.attempts.map((a) => `<tr><td dir="auto">${esc(a.title || "—")}</td><td>${fmtD(a.at)}</td><td>${a.pct == null ? "—" : N(Math.round(a.pct)) + "%"}${a.passed ? " ✓" : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="adm-muted">${b("لا محاولات بعد.", "No attempts yet.")}</p>`}`;
  }
  async function learnerReport(c, sid) {
    const s = X.S.subs.find((x) => String(x.id) === String(sid)); if (!s) return;
    const u = X.userOf(s.user_id), dlg = X.dialog(`<div class="adm-dlgf wide rep-dlg"><div class="adm-load"><span class="spin"></span></div></div>`); dlg.classList.add("wide");
    let rows = [], note = "";
    try { rows = (await X.rpcv("admin_learner_exam_detail", { p_user: u.id })) || []; } catch (x) { note = b("تعذّر تحميل تفاصيل الاختبارات.", "Could not load exam details."); }
    const root = $(".rep-dlg", dlg), html = reportHtml(c, s, u, reportData(c, u.id, rows), note);
    root.innerHTML = html + `<div class="adm-fa"><button type="button" class="btn btn-line sm" data-r="print">${ic("printer", 16)} ${b("طباعة", "Print")}</button><button type="button" class="btn btn-line sm" data-r="sub">${b("فتح الاشتراك", "Open subscription")}</button><button type="button" class="btn btn-gold sm" data-r="close">${b("إغلاق", "Close")}</button></div>`;
    root.onclick = (e) => {
      const t = e.target.closest("[data-r]"); if (!t) return;
      if (t.dataset.r === "close") return dlg.close();
      if (t.dataset.r === "sub") { dlg.close(); X.S.section = "subs"; X.S.ssel = s.id; X.S.stab = "overview"; return X.draw(); }
      const box = document.createElement("div"); box.id = "adm-print"; box.innerHTML = html.replace(/<details class="rep-u"( open)?>/g, '<details class="rep-u" open>');
      document.body.appendChild(box); dlg.close(); document.documentElement.classList.add("adm-printing");
      const done = () => { box.remove(); document.documentElement.classList.remove("adm-printing"); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print();
    };
  }

  /* ---------- التقارير ---------- */
  const DAY = 864e5, RSTL = { active: ["نشط", "Active", "ok"], pending: ["معلّق", "Pending", "warn"], expired: ["منتهٍ", "Expired", "bad"], cancelled: ["ملغى", "Cancelled", "bad"] };
  const RPLAN = { monthly: ["شهري", "Monthly"], quarterly: ["ربع سنوي", "Quarterly"], semi: ["نصف سنوي", "6 months"], yearly: ["سنوي", "Yearly"], lifetime: ["بلا انتهاء", "No expiry"], custom: ["مخصص", "Custom"], manual: ["يدوي", "Manual"] };
  const RFILT = [["all", "الكل", "All"], ["stale", "متعثّرون", "Inactive"], ["expiring", "ينتهي قريبًا", "Expiring"], ["notstarted", "لم يبدؤوا", "Not started"], ["inprog", "قيد الدراسة", "In progress"], ["done", "أكملوا", "Completed"]];
  const waLink = (ph) => { const d = String(ph || "").replace(/\D/g, ""); return d.length >= 7 ? `<a class="rp-wa" href="https://wa.me/${d}" target="_blank" rel="noopener noreferrer" title="${esc(b("مراسلة عبر واتساب", "WhatsApp"))}" aria-label="${esc(b("واتساب", "WhatsApp"))}">${ic("wa", 15)}</a>` : ""; };
  /* صف لكل متدرب في هذه الدورة مع مؤشرات المتابعة (من بيانات حقيقية محمّلة في لوحة المدير) */
  function repRows(c) {
    const now = Date.now(), byU = new Map();
    X.S.subs.filter((s) => s.program_id === c.id && s.status !== "cancelled").forEach((s) => { const o = byU.get(s.user_id); if (!o || String(s.created_at) > String(o.created_at)) byU.set(s.user_id, s); });
    return [...byU.values()].map((s) => {
      const u = X.userOf(s.user_id), p = progressOf(s.user_id, c.id), e = X.eff(s), active = e === "active";
      const exp = s.expires_at ? new Date(s.expires_at).getTime() : null, dl = exp == null ? null : Math.ceil((exp - now) / DAY);
      const lt = p.last ? new Date(p.last).getTime() : null, idle = lt ? Math.floor((now - lt) / DAY) : null, since = s.starts_at || s.created_at ? Math.floor((now - new Date(s.starts_at || s.created_at).getTime()) / DAY) : 0;
      const qavg = p.qs.length ? Math.round(p.qs.reduce((a, r) => a + (+r.best_score || 0), 0) / p.qs.length) : null;
      const notStarted = p.pct === 0, stale = active && !p.complete && (idle != null ? idle >= 14 : since >= 7), expiring = active && dl != null && dl >= 0 && dl <= 14;
      return { s, u, p, e, active, dl, idle, qavg, notStarted, stale, expiring, g: (window.KGRP && window.KGRP.groupsOf(c.id, s.user_id)) || [] };
    });
  }
  const repKeep = (r, f) => f === "all" || (f === "stale" && r.stale) || (f === "expiring" && r.expiring) || (f === "notstarted" && r.notStarted) || (f === "done" && r.p.complete) || (f === "inprog" && !r.p.complete && !r.notStarted);
  const repSort = (rows, key) => [...rows].sort((a, d) => key === "progress" ? a.p.pct - d.p.pct : key === "expiry" ? (a.dl == null ? 1e9 : a.dl) - (d.dl == null ? 1e9 : d.dl) : key === "name" ? X.uname(a.u).localeCompare(X.uname(d.u)) : (d.idle == null ? 1e9 : d.idle) - (a.idle == null ? 1e9 : a.idle));
  const idleTxt = (r) => (r.idle == null ? b("لم يبدأ بعد", "Not started") : r.idle === 0 ? b("اليوم", "Today") : b("قبل " + N(r.idle) + " يومًا", N(r.idle) + " d ago"));
  const leftTxt = (r) => (r.dl == null ? b("بلا انتهاء", "No expiry") : r.dl < 0 ? `<span class="kc-bad">${b("انتهى منذ " + N(-r.dl) + " يومًا", "Ended " + N(-r.dl) + " d ago")}</span>` : r.dl <= 14 ? `<span class="kc-warn">${b("متبقٍ " + N(r.dl) + " يومًا", N(r.dl) + " d left")}</span>` : b("متبقٍ " + N(r.dl) + " يومًا", N(r.dl) + " d left"));
  function repTable(c) {
    const rows = repSort(repRows(c).filter((r) => repKeep(r, K.rf || "all")), K.rs || "idle");
    if (!rows.length) return `<tr><td colspan="7" class="adm-muted" style="text-align:center;padding:18px">${b("لا متدربين في هذا العرض.", "No learners in this view.")}</td></tr>`;
    return rows.map((r) => { const st = RSTL[r.e] || [r.e, r.e, ""]; return `<tr><td><button type="button" class="adm-ucell" data-k="opensub" data-a="${esc(r.s.id)}"><span class="av" data-av="${esc(r.u.id || "")}" aria-hidden="true">${esc(X.initials(r.u))}</span><span><b>${esc(X.uname(r.u))}</b>${r.g.length ? `<small>${esc(r.g.join("، "))}</small>` : ""}</span></button></td>
      <td><div class="bar-p ${r.p.complete ? "ok" : ""}"><i style="width:${r.p.pct}%"></i></div><small>${N(r.p.pct)}٪ · ${N(r.p.lessons)}/${N(r.p.totalLessons)} ${b("درس", "lessons")}</small></td>
      <td>${r.qavg == null ? "—" : N(r.qavg) + "٪"}<small>${N(r.p.qs.filter((q) => q.passed).length)} ${b("اجتاز", "passed")}</small></td>
      <td class="${r.stale ? "kc-warn" : ""}">${idleTxt(r)}</td><td>${leftTxt(r)}</td><td><span class="rp-st ${st[2]}">${b(st[0], st[1])}</span></td><td class="rp-act">${waLink(r.u.phone)}</td></tr>`; }).join("");
  }
  const repChips = (rows) => RFILT.map(([k, a, e]) => { const n = rows.filter((r) => repKeep(r, k)).length; return `<button type="button" class="${(K.rf || "all") === k ? "on" : ""}" data-k="rpf" data-a="${k}">${b(a, e)} <small>${N(n)}</small></button>`; }).join("");
  const repList = (rows, sub) => (rows.length ? `<ul class="rp-list">${rows.slice(0, 6).map((r) => `<li><button type="button" class="adm-ucell" data-k="opensub" data-a="${esc(r.s.id)}"><b>${esc(X.uname(r.u))}</b><small>${sub(r)}</small></button>${waLink(r.u.phone)}</li>`).join("")}</ul>${rows.length > 6 ? `<small class="adm-muted">${b("و" + N(rows.length - 6) + " آخرين — راجع جدول المتدربين أدناه", "and " + N(rows.length - 6) + " more — see the table below")}</small>` : ""}` : `<p class="kc-ok">✓ ${b("لا أحد هنا", "None")}</p>`);
  function reportsTab(c) {
    const subs = X.S.subs.filter((s) => s.program_id === c.id), rows = repRows(c), act = rows.filter((r) => r.active), n = rows.length, now = Date.now();
    const done = rows.filter((r) => r.p.complete).length, avg = n ? Math.round(rows.reduce((a, r) => a + r.p.pct, 0) / n) : 0;
    const stale = rows.filter((r) => r.stale), expiring = rows.filter((r) => r.expiring), expired = rows.filter((r) => r.e === "expired"), nots = act.filter((r) => r.notStarted);
    const qv = rows.filter((r) => r.qavg != null), qavgAll = qv.length ? Math.round(qv.reduce((a, r) => a + r.qavg, 0) / qv.length) : null;
    const us = unitsOf(c.id), ids = new Set(us.map((u) => u.course_id)), uset = new Set(rows.map((r) => r.s.user_id));
    const qrs = X.S.quizzes.filter((r) => ids.has(r.course_id) && uset.has(r.user_id)), passN = qrs.filter((r) => r.passed).length;
    const newMonth = subs.filter((s) => now - new Date(s.created_at).getTime() < 30 * DAY && s.status !== "cancelled").length;
    const bar = (v, t) => `<div class="bar-p"><i style="width:${t ? Math.round((v / t) * 100) : 0}%"></i></div>`;
    const k = (v, l, i, cls, tip) => `<div class="adm-k ${cls || ""}" ${tip ? `title="${esc(tip)}"` : ""}><span>${ic(i, 18)}</span><b>${v}</b><small>${l}</small></div>`;
    /* توزيع التقدم */
    const bands = [[0, 0, "0٪", b("لم يبدؤوا", "Not started")], [1, 25, "1–25٪", ""], [26, 50, "26–50٪", ""], [51, 75, "51–75٪", ""], [76, 99, "76–99٪", ""], [100, 100, "100٪", b("أكملوا", "Completed")]].map(([lo, hi, lab, nm]) => ({ lab, nm, v: rows.filter((r) => r.p.pct >= lo && r.p.pct <= hi).length }));
    const bmax = Math.max(1, ...bands.map((x) => x.v));
    /* نشاط آخر 8 أسابيع: دروس مكتملة لكل أسبوع */
    const wk = Array.from({ length: 8 }, (_, i) => { const end = now - (7 - i) * 7 * DAY, start = end - 7 * DAY; return { lab: new Date(end).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" }), v: X.S.lessons.filter((r) => ids.has(r.course_id) && uset.has(r.user_id) && r.completed_at && new Date(r.completed_at).getTime() > start && new Date(r.completed_at).getTime() <= end).length }; });
    const wmax = Math.max(1, ...wk.map((x) => x.v));
    /* الاشتراكات: الخطط وتسجيلات آخر 6 أشهر */
    const plans = {}; subs.filter((s) => s.status !== "cancelled").forEach((s) => { const p = s.plan || "manual"; plans[p] = (plans[p] || 0) + 1; });
    const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); return { lab: key, v: subs.filter((s) => s.status !== "cancelled" && String(s.created_at).slice(0, 7) === key).length }; });
    const mmax = Math.max(1, ...months.map((x) => x.v));
    const lc = leavesOf(c.id).filter((l) => l.status === "published" && !l.hidden).map((l) => ({ l, n: new Set(X.S.lessons.filter((r) => r.course_id === l.course_id && r.lesson_idx === l.lesson_idx && uset.has(r.user_id)).map((r) => r.user_id)).size })).sort((a, d) => d.n - a.n);
    const unitRows = us.map((u) => { const lsU = leavesOf(c.id).filter((l) => l.course_id === u.course_id && l.status === "published" && !l.hidden); const fin = rows.filter((r) => lsU.length && lsU.every((l) => X.S.lessons.some((x) => x.user_id === r.s.user_id && x.course_id === l.course_id && x.lesson_idx === l.lesson_idx))).length; const q = X.S.quizzes.filter((x) => x.course_id === u.course_id && uset.has(x.user_id)), qp = q.filter((x) => x.passed).length; return { u, fin, q: q.length, qp, qa: q.length ? Math.round(q.reduce((a, x) => a + (+x.best_score || 0), 0) / q.length) : null }; });
    setTimeout(() => repFeedback(c.id), 0);
    return `<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-line sm" data-k="exportsub">${ic("download", 16)} ${b("تصدير المتدربين CSV", "Export learners CSV")}</button><button type="button" class="btn btn-line sm" data-k="printsub">${ic("printer", 16)} ${b("طباعة", "Print")}</button></div>
      <div class="rp-ks">${k(N(n), b("مسجّلون", "Enrolled"), "users")}${k(N(act.length), b("اشتراك نشط", "Active"), "check", "ok")}${k(N(newMonth), b("تسجيلات آخر 30 يومًا", "New in 30 days"), "userplus")}${k(N(expiring.length), b("ينتهي خلال 14 يومًا", "Expiring in 14 days"), "clock", expiring.length ? "warn" : "")}${k(N(expired.length), b("اشتراك منتهٍ", "Expired"), "ban", expired.length ? "bad" : "")}${k(n ? N(Math.round((done / n) * 100)) + "٪" : "—", b("معدل الإكمال", "Completion rate"), "trophy", "", b("نسبة من أكملوا كل الدروس الإلزامية واجتازوا اختبارات الوحدات", "Learners who finished required lessons and passed unit quizzes"))}${k(N(avg) + "٪", b("متوسط التقدم", "Avg progress"), "chart")}${k(N(stale.length), b("متعثّرون", "Inactive"), "alert", stale.length ? "warn" : "", b("نشطون بلا أي نشاط منذ 14 يومًا (أو لم يبدؤوا بعد مرور 7 أيام)", "Active but no activity for 14 days, or not started after 7 days"))}${k(qavgAll == null ? "—" : N(qavgAll) + "٪", b("متوسط درجات الاختبارات", "Avg quiz score"), "clipboard")}</div>
      <h3 class="rp-h">${ic("flag", 18)} ${b("تحتاج متابعة الآن", "Needs follow-up now")}</h3>
      <div class="rp-three"><section class="adm-note"><h4>${b("متعثّرون", "Inactive")} <span class="rp-n">${N(stale.length)}</span></h4>${repList(stale, (r) => idleTxt(r) + " · " + N(r.p.pct) + "٪")}</section>
        <section class="adm-note"><h4>${b("ينتهي اشتراكهم قريبًا", "Expiring soon")} <span class="rp-n">${N(expiring.length)}</span></h4>${repList(expiring.sort((a, d) => a.dl - d.dl), (r) => leftTxt(r).replace(/<[^>]+>/g, "") + " · " + N(r.p.pct) + "٪")}</section>
        <section class="adm-note"><h4>${b("نشطون لم يبدؤوا", "Active, not started")} <span class="rp-n">${N(nots.length)}</span></h4>${repList(nots, (r) => leftTxt(r).replace(/<[^>]+>/g, ""))}</section></div>
      <div class="kc-two"><section class="adm-note"><h3>${b("توزيع التقدّم", "Progress distribution")}</h3>${bands.map((x) => `<div class="rp-bar"><b>${x.lab}</b><div class="bar-p"><i style="width:${Math.round((x.v / bmax) * 100)}%"></i></div><small>${N(x.v)}${x.nm ? " · " + x.nm : ""}</small></div>`).join("")}</section>
        <section class="adm-note"><h3>${b("النشاط الأسبوعي", "Weekly activity")} <small class="adm-muted">${b("دروس مكتملة لكل أسبوع", "lessons completed per week")}</small></h3><div class="rp-cols">${wk.map((x) => `<div class="rp-col" title="${N(x.v)}"><i style="height:${Math.round((x.v / wmax) * 100)}%"></i><b>${N(x.v)}</b><small>${x.lab}</small></div>`).join("")}</div></section></div>
      <section class="adm-note"><h3>${b("المتدربون", "Learners")}</h3><div class="adm-tabs rp-chips" id="rp-chips" role="group">${repChips(rows)}</div>
        <div class="b-tools"><label class="rp-sort">${b("الترتيب", "Sort")} <select id="rp-sort"><option value="idle" ${(K.rs || "idle") === "idle" ? "selected" : ""}>${b("الأقدم نشاطًا أولًا", "Least recent activity first")}</option><option value="progress" ${K.rs === "progress" ? "selected" : ""}>${b("الأقل تقدمًا أولًا", "Lowest progress first")}</option><option value="expiry" ${K.rs === "expiry" ? "selected" : ""}>${b("الأقرب انتهاءً أولًا", "Nearest expiry first")}</option><option value="name" ${K.rs === "name" ? "selected" : ""}>${b("الاسم", "Name")}</option></select></label></div>
        <div class="an-tw"><table class="an-tb rp-tb"><thead><tr><th>${b("المتدرب", "Learner")}</th><th>${b("التقدّم", "Progress")}</th><th>${b("الاختبارات", "Quizzes")}</th><th>${b("آخر نشاط", "Last activity")}</th><th>${b("الاشتراك", "Subscription")}</th><th>${b("الحالة", "Status")}</th><th></th></tr></thead><tbody id="rp-body">${repTable(c)}</tbody></table></div></section>
      <section class="adm-note"><h3>${b("الوحدات والاختبارات", "Modules and quizzes")}</h3>${unitRows.length ? `<div class="an-tw"><table class="an-tb"><thead><tr><th>${b("الوحدة", "Module")}</th><th>${b("أكملوا الدروس", "Finished lessons")}</th><th>${b("اجتازوا الاختبار", "Passed quiz")}</th><th>${b("متوسط الدرجة", "Avg score")}</th></tr></thead><tbody>${unitRows.map((x) => `<tr><td><b>${esc(x.u.title)}</b></td><td>${bar(x.fin, n)}<small>${N(x.fin)}/${N(n)}</small></td><td>${x.q ? bar(x.qp, x.q) + `<small>${N(x.qp)}/${N(x.q)} · ${N(Math.round((x.qp / x.q) * 100))}٪</small>` : "—"}</td><td>${x.qa == null ? "—" : N(x.qa) + "٪"}</td></tr>`).join("")}</tbody></table></div>` : "—"}
        <p class="rp-sum">${b("إجمالي نتائج الاختبارات", "All quiz results")}: <b>${N(qrs.length)}</b> · ${b("معدل النجاح", "pass rate")}: <b>${qrs.length ? N(Math.round((passN / qrs.length) * 100)) + "٪" : "—"}</b></p></section>
      <section class="adm-note"><h3>${b("الدروس: الأكثر والأقل إكمالًا", "Lessons: most and least completed")}</h3><div class="kc-two"><div><h4>${b("الأكثر إكمالًا", "Most completed")}</h4>${lc.slice(0, 5).map((x) => `<div class="kc-row"><b>${esc(x.l.title)}</b>${bar(x.n, n)}<small>${N(x.n)}/${N(n)}</small></div>`).join("") || "—"}</div><div><h4>${b("الأقل إكمالًا (قد تحتاج مراجعة)", "Least completed (may need review)")}</h4>${[...lc].reverse().slice(0, 5).map((x) => `<div class="kc-row"><b>${esc(x.l.title)}</b>${bar(x.n, n)}<small>${N(x.n)}/${N(n)}</small></div>`).join("") || "—"}</div></div></section>
      <div class="kc-two"><section class="adm-note"><h3>${b("الاشتراكات", "Subscriptions")}</h3><div class="rp-cols sm">${months.map((x) => `<div class="rp-col" title="${N(x.v)}"><i style="height:${Math.round((x.v / mmax) * 100)}%"></i><b>${N(x.v)}</b><small>${x.lab.slice(2)}</small></div>`).join("")}</div>
        <dl class="adm-dl">${Object.entries(plans).map(([p, v]) => `<div><dt>${esc(RPLAN[p] ? b(RPLAN[p][0], RPLAN[p][1]) : p)}</dt><dd>${N(v)}</dd></div>`).join("") || "<div><dt>—</dt></div>"}</dl></section>
        <section class="adm-note" id="rp-fb"><h3>${b("رأي المتدربين", "Learner feedback")}</h3><p class="adm-muted">${b("جارٍ التحميل…", "Loading…")}</p></section></div>
      <p class="hint">${b("الأرقام من بيانات حقيقية لمتدربي هذه الدورة. لا تتوفر بعد مشاهدات الفيديو أو الحضور. «آخر نشاط» هو آخر درس مكتمل أو اختبار.", "Figures come from real learner data. Video views and attendance are not tracked yet. “Last activity” is the latest completed lesson or quiz.")}</p>`;
  }
  /* رأي المتدربين (تقييمات وتوصيات هذه الدورة): تحميل لاحق لا يؤخر رسم التقرير */
  async function repFeedback(cid) {
    const el = $("#rp-fb"); if (!el) return;
    try {
      if (!K.repFb) { const [r, f] = await Promise.all([X.db.rpc("admin_course_reviews"), X.db.rpc("admin_course_feedback")]); if (r.error || f.error) throw r.error || f.error; K.repFb = { r: r.data || [], f: f.data || [] }; }
      const r = K.repFb.r.filter((x) => x.program_id === cid), f = K.repFb.f.filter((x) => x.program_id === cid), avg = r.length ? Math.round((r.reduce((a, x) => a + (+x.rating || 0), 0) / r.length) * 10) / 10 : null, newF = f.filter((x) => x.status === "new").length;
      const el2 = $("#rp-fb"); if (!el2) return;
      el2.innerHTML = `<h3>${b("رأي المتدربين", "Learner feedback")}</h3><dl class="adm-dl"><div><dt>${b("متوسط التقييم", "Average rating")}</dt><dd>${avg == null ? "—" : "★ " + N(avg) + " / 5"}</dd></div><div><dt>${b("عدد التقييمات", "Ratings")}</dt><dd>${N(r.length)}</dd></div><div><dt>${b("تقييمات بانتظار الموافقة", "Awaiting approval")}</dt><dd>${N(r.filter((x) => x.comment && !x.visible).length)}</dd></div><div><dt>${b("التوصيات الواردة", "Recommendations")}</dt><dd>${N(f.length)}</dd></div><div><dt>${b("توصيات جديدة", "New recommendations")}</dt><dd>${newF ? `<span class="kc-warn">${N(newF)}</span>` : N(0)}</dd></div></dl><small class="adm-muted">${b("للمراجعة والرد: إدارة النظام ← إدارة التواصل والتفاعل.", "To review and reply: System Administration → Communication & Engagement.")}</small>`;
    } catch (e) { const el3 = $("#rp-fb"); if (el3) el3.innerHTML = `<h3>${b("رأي المتدربين", "Learner feedback")}</h3><p class="adm-muted">${b("تعذّر تحميل التقييمات الآن.", "Could not load feedback now.")}</p>`; }
  }

  /* ---------- الإعدادات ---------- */
  function settingsTab(c) {
    const st = statsOf(c.id), s = eff(c), link = location.origin + "/#/program/" + c.id;
    const INTRO = { basic: ["الاسم والوصف والمدرب ومعلومات الدورة التي تظهر للزوار.", "Name, description and instructor shown to visitors."], details: ["الأهداف والفئة المستهدفة والمهارات والمخرجات.", "Objectives, audience, skills and outcomes."], reg: ["متى تُفتح الدورة ومن يمكنه التسجيل فيها وبأي حدود.", "When the course opens, who can enroll and the limits."], price: ["السعر والشهادة. الدفع يتم خارج المنصة؛ الوصول بإضافة اشتراك.", "Price and certificate. Payment happens outside the platform; access is granted by adding a subscription."] };
    const checks = [[c.title_ar, b("اسم الدورة", "Name")], [c.short_ar, b("وصف مختصر", "Short description")], [c.long_ar, b("وصف تفصيلي", "Detailed description")], [c.instructor, b("المدرب", "Instructor")], [c.cover_url, b("صورة الغلاف", "Cover image")], [c.badge, b("شارة الدورة", "Badge")], [st.lessons, b("دروس", "Lessons")]];
    return `<div class="kc-setgrid"><form id="kset" class="adm-dlgf kc-set"><div class="adm-tabs" role="tablist">${FORM_TABS.map((t) => `<button type="button" role="tab" class="${K.ftab === t[0] ? "on" : ""}" data-ft="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div>
      ${FORM_TABS.map((t) => `<div class="kc-pane" data-pane="${t[0]}" ${K.ftab === t[0] ? "" : "hidden"}><p class="kc-intro">${b(INTRO[t[0]][0], INTRO[t[0]][1])}</p>${formPane(c, t[0])}</div>`).join("")}
      <p id="ks-err" class="adm-err" role="alert"></p>
      <div class="kc-savebar" id="kset-bar"><span class="kc-dirty">● ${b("تعديلات غير محفوظة", "Unsaved changes")}</span><span class="kc-clean">✓ ${b("لا تعديلات", "No changes")}</span><span class="kc-sp"></span><button type="button" class="btn btn-line sm" data-k="setdiscard">${b("تجاهل التعديلات", "Discard")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ الإعدادات", "Save settings")}</button></div></form>
      <aside class="kc-side"><section class="adm-note"><div id="kset-cover" class="kc-cvprev" ${c.cover_url ? `style="background-image:url('${esc(c.cover_url)}')"` : ""}>${c.cover_url ? "" : ic("book", 36)}</div><h3>${esc(title(c))}</h3><p>${stBadge(s)}</p>
        <dl class="adm-dl"><div><dt>${b("وحدات / دروس", "Modules / lessons")}</dt><dd>${N(st.units)} / ${N(st.lessons)}</dd></div><div><dt>${b("ملفات", "Files")}</dt><dd>${N(st.files)}</dd></div><div><dt>${b("أسئلة", "Questions")}</dt><dd>${N(st.questions)}</dd></div><div><dt>${b("ساعات", "Hours")}</dt><dd>${N(st.hours)}</dd></div><div><dt>${b("متدربون", "Learners")}</dt><dd>${N(st.learners)}</dd></div></dl></section>
        <section class="adm-note"><h3>${b("اكتمال الإعداد", "Setup checklist")}</h3><ul class="kc-check">${checks.map((x) => `<li class="${x[0] ? "ok" : ""}">${x[0] ? "✓" : "○"} ${x[1]}</li>`).join("")}</ul></section>
        ${c.status === "published" ? `<section class="adm-note"><h3>${b("رابط الدورة العام", "Public link")}</h3><input type="text" readonly dir="ltr" value="${esc(link)}" class="kc-link"><button type="button" class="btn btn-line sm" data-k="copylink" data-a="${esc(link)}">${b("نسخ الرابط", "Copy link")}</button></section>` : ""}
        <section class="adm-ctl"><section class="danger"><h3>${b("منطقة الخطر", "Danger zone")}</h3><p>${b("الأرشفة تحفظ المتدربين والاشتراكات والنتائج وتمنع التسجيل الجديد. الحذف مسموح فقط لدورة بلا اشتراكات ولا تقدّم متدربين.", "Archiving keeps learners, subscriptions and results and stops new enrollment. Deleting is allowed only for a course with no subscriptions or learner data.")}</p>
          <button type="button" class="btn btn-line sm" data-k="${c.status === "archived" ? "restore" : "archive"}" data-a="${esc(c.id)}">${c.status === "archived" ? b("استعادة الدورة", "Restore course") : b("أرشفة الدورة", "Archive course")}</button> <button type="button" class="btn btn-danger sm" data-k="delete" data-a="${esc(c.id)}">${ic("trash", 16)} ${b("حذف الدورة", "Delete course")}</button></section></section></aside></div>`;
  }

  /* ---------- إجراءات الدورة ---------- */
  async function act(kind, id) {
    const c = course(id); if (!c && kind !== "create") return;
    try {
      if (kind === "publish") { await X.rpc("admin_set_course_status", { p_id: id, p_status: "published" }); await X.reload(); X.draw(); return X.toast(b("تم نشر الدورة.", "Course published.")); }
      if (kind === "unpublish") { if (!(await X.confirmDlg(b("إلغاء النشر؟", "Unpublish?"), b("ستختفي الدورة من الموقع العام، ويبقى المتدربون والاشتراكات كما هي.", "The course disappears from the public site; learners and subscriptions are kept."), b("إلغاء النشر", "Unpublish"), true))) return; await X.rpc("admin_set_course_status", { p_id: id, p_status: "draft" }); await X.reload(); X.draw(); return X.toast(b("أُلغي النشر.", "Unpublished.")); }
      if (kind === "archive") { if (!(await X.confirmDlg(b("أرشفة الدورة؟", "Archive course?"), b("تُحفظ كل سجلات المتدربين والنتائج والاشتراكات، ويُمنع التسجيل الجديد، ويمكن استعادتها.", "All learner records, results and subscriptions are preserved; new enrollment stops; it can be restored."), b("أرشفة", "Archive"), true))) return; await X.rpc("admin_set_course_status", { p_id: id, p_status: "archived" }); await X.reload(); X.draw(); return X.toast(b("تمت الأرشفة.", "Archived.")); }
      if (kind === "restore") { await X.rpc("admin_set_course_status", { p_id: id, p_status: "draft" }); await X.reload(); X.draw(); return X.toast(b("تمت الاستعادة كمسودة.", "Restored as a draft.")); }
      if (kind === "duplicate") { if (!(await X.confirmDlg(b("نسخ الدورة؟", "Duplicate course?"), b("تُنشأ دورة جديدة مسودة بنفس المنهج والاختبارات، دون المتدربين أو النتائج أو الاشتراكات.", "A new draft course is created with the same curriculum and quizzes, without learners, results or subscriptions."), b("نسخ", "Duplicate")))) return; const nid = await X.rpcv("admin_duplicate_course", { p_id: id }); await X.reload(); K.wc = nid; K.wtab = "overview"; X.draw(); return X.toast(b("تم النسخ كمسودة.", "Duplicated as a draft.")); }
      if (kind === "delete") { if (!(await X.confirmDlg(b("حذف الدورة نهائيًا؟", "Delete course permanently?"), esc(title(c)) + b(" — لا يمكن التراجع. إن كان لها اشتراكات أو تقدّم متدربين فلن يُسمح بالحذف.", " — cannot be undone. Not allowed if it has subscriptions or learner data."), b("حذف نهائي", "Delete permanently"), true))) return; await X.rpc("admin_delete_course", { p_id: id }); purgeOrphans(); K.wc = null; await X.reload(); X.draw(); return X.toast(b("تم حذف الدورة.", "Course deleted.")); }
    } catch (x) { X.toast(errText(x), true); }
  }

  /* ---------- منشئ المنهج ---------- */
  const uidk = () => "k" + Math.random().toString(36).slice(2, 9);
  const snap = () => JSON.stringify(K.B.modules.map((m) => ({ ...m, open: undefined })));
  async function openBuilder(cid) {
    const ids = unitIds(cid);
    const [lc, qc, lfc] = ids.length ? await Promise.all([X.db.from("lesson_content").select("course_id,lesson_idx,html,video_url,link_url,notes").in("course_id", ids), X.db.from("quiz_content").select("course_id").in("course_id", ids), X.db.from("lesson_files").select("unit,lesson_idx").in("unit", ids)]) : [{ data: [] }, { data: [] }, { data: [] }];
    const nf = {}; (lfc.data || []).forEach((r) => { const k = r.unit + "|" + r.lesson_idx; nf[k] = (nf[k] || 0) + 1; });
    purgeOrphans();
    K.qcount = K.qcount || {}; ids.forEach((id) => (K.qcount[id] = 0)); (qc.data || []).forEach((r) => (K.qcount[r.course_id] = (K.qcount[r.course_id] || 0) + 1));
    K.B = { cid, removed: [], ver: (course(cid) || {}).cur_ver || 0, undo: [], redo: [], dirty: false, saving: false, state: "saved", savedAt: null, log: [], timer: null, again: false,
      modules: unitsOf(cid).map((u) => ({ key: uidk(), id: u.course_id, title: u.title, description: u.summary || "", hidden: !!u.hidden, available_from: u.available_from ? ymd(u.available_from) : "", pass_score: u.pass_score || "", shuffle: !!u.shuffle, open: true,
        lessons: K.outline.filter((o) => o.course_id === u.course_id).sort((a, d) => a.sort - d.sort).map((o) => { const r = (lc.data || []).find((x) => x.course_id === o.course_id && x.lesson_idx === o.lesson_idx) || {}; return { key: uidk(), ref: { u: o.course_id, i: o.lesson_idx }, title: o.title, mins: o.mins, secs: o.secs || 0, sk: o.secs ? `${o.course_id}|${o.lesson_idx}|${o.secs}|${r.video_url || ""}` : "", type: o.lesson_type, lvl: o.lvl || 0, pages: o.pages || "", status: o.status, hidden: o.hidden, required: o.required, description: o.description || "", objectives: o.objectives || "", available_from: o.available_from ? ymd(o.available_from) : "", html: r.html || "", video_url: r.video_url || "", link_url: r.link_url || "", notes: r.notes || "", nfiles: nf[o.course_id + "|" + o.lesson_idx] || 0, htmlDirty: false }; }) })) };
  }
  const B = () => K.B;
  /* لا ترقيم تلقائي: العنوان يُعرض ويُحفظ كما كتبه المدير حرفيًا */
  /* مستويان: قسم (0) وفصل فرعي (1)؛ أول درس في الوحدة دائمًا مستوى 0 */
  const normalize = () => B().modules.forEach((m) => m.lessons.forEach((l, i) => { l.lvl = i === 0 ? 0 : l.lvl === 1 ? 1 : 0; }));
  const hasKids = (m, li) => m.lessons[li].lvl === 0 && !!m.lessons[li + 1] && m.lessons[li + 1].lvl === 1;
  function mut(label, fn) {
    const bb = B(); bb.undo.push(snap()); if (bb.undo.length > 50) bb.undo.shift(); bb.redo = [];
    fn(); normalize(); bb.dirty = true; bb.log.unshift({ t: new Date(), label }); bb.log.length = Math.min(bb.log.length, 100); paintB(); schedule();
  }
  function restore(json) { const open = new Map(B().modules.map((m) => [m.key, m.open])); B().modules = JSON.parse(json).map((m) => ({ ...m, open: open.has(m.key) ? open.get(m.key) : true })); }
  function undo() { const bb = B(); if (!bb || !bb.undo.length) return; bb.redo.push(snap()); restore(bb.undo.pop()); bb.dirty = true; bb.log.unshift({ t: new Date(), label: b("تراجع", "Undo") }); paintB(); schedule(); }
  function redo() { const bb = B(); if (!bb || !bb.redo.length) return; bb.undo.push(snap()); restore(bb.redo.pop()); bb.dirty = true; bb.log.unshift({ t: new Date(), label: b("إعادة", "Redo") }); paintB(); schedule(); }
  function schedule() { const bb = B(); setState("dirty"); clearTimeout(bb.timer); bb.timer = setTimeout(saveNow, 2500); }
  function setState(s) { const bb = B(); if (!bb) return; bb.state = s; const el = $("#k-save"); if (el) el.innerHTML = saveLabel(); }
  const saveLabel = () => { const bb = B(), m = { saved: [b("تم الحفظ", "Saved"), "kc-ok"], saving: [b("جارٍ الحفظ…", "Saving…"), ""], dirty: [b("توجد تعديلات غير محفوظة", "Unsaved changes"), "kc-warn"], error: [b("فشل الحفظ", "Save failed"), "kc-bad"] }[bb.state]; return `<span class="${m[1]}">${m[0]}</span>${bb.savedAt && bb.state === "saved" ? ` <small>${b("آخر حفظ", "last saved")} ${bb.savedAt.toLocaleTimeString()}</small>` : ""}`; };
  function payload() {
    return B().modules.map((m, mi) => ({ id: m.id || null, title: m.title, description: m.description, hidden: m.hidden, available_from: m.available_from ? toISO(m.available_from) : "",
      lessons: m.lessons.map((l, li) => ({ ref: l.ref || null, title: l.title, lvl: l.lvl || 0, pages: l.type === "file" && l.pages ? +l.pages : null, mins: String(l.video_url || "").trim() ? +l.mins || 0 : 0, type: l.type, status: l.status, hidden: l.hidden, required: l.required, description: l.description, objectives: l.objectives, available_from: l.available_from ? toISO(l.available_from) : "", video_url: l.video_url, link_url: l.link_url, notes: l.notes, ...(l.htmlDirty || !l.ref ? { html: l.html } : {}) })) }));
  }
  /* ثواني المدة تُحفظ بعد المنهج (مرجع الدرس معروف وتصفير تغيير الرابط قد تم)؛ sk = آخر ما وصل إلى الخادم */
  async function saveSecs(bb) {
    const due = bb.modules.flatMap((m) => m.lessons).filter((l) => l.ref && l.video_url && DUR.secsOf(l))
      .map((l) => ({ l, k: `${l.ref.u}|${l.ref.i}|${l.secs}|${l.video_url}` })).filter((x) => x.l.sk !== x.k);
    if (!due.length) return;
    await X.rpcv("admin_set_lesson_secs", { p_items: due.map((x) => ({ u: x.l.ref.u, i: x.l.ref.i, secs: x.l.secs })) });
    due.forEach((x) => (x.l.sk = x.k));
  }
  async function saveNow() {
    const bb = B(); if (!bb || !bb.dirty) return;
    if (bb.saving) { bb.again = true; return; }
    if (!navigator.onLine) { setState("error"); return; }
    if (bb.modules.some((m) => !m.title.trim() || m.lessons.some((l) => !l.title.trim()))) { setState("dirty"); return; }
    bb.saving = true; setState("saving"); const sent = snap(), keys = bb.modules.map((m) => ({ key: m.key, ls: m.lessons.map((l) => l.key) })), sentRemoved = [...bb.removed];
    try {
      const resp = await X.rpcv("admin_save_curriculum", { p_course: bb.cid, p_modules: payload(), p_removed: sentRemoved, p_ver: bb.ver });
      bb.ver = resp.ver; bb.removed = bb.removed.filter((id) => !sentRemoved.includes(id));
      const same = snap() === sent, map = {};
      keys.forEach((k, i) => { const m = bb.modules.find((x) => x.key === k.key); map[k.key] = { id: resp.modules[i].id, ls: {} }; if (m) m.id = resp.modules[i].id; k.ls.forEach((lk, j) => { map[k.key].ls[lk] = resp.modules[i].lessons[j]; const l = m && m.lessons.find((x) => x.key === lk); if (l) { l.ref = resp.modules[i].lessons[j]; if (same) l.htmlDirty = false; } }); });
      const patch = (json) => JSON.stringify(JSON.parse(json).map((m) => { const e = map[m.key]; if (!e) return m; return { ...m, id: m.id || e.id, lessons: m.lessons.map((l) => ({ ...l, ref: l.ref || e.ls[l.key] || null })) }; }));
      bb.undo = bb.undo.map(patch); bb.redo = bb.redo.map(patch);
      if (same) bb.dirty = false; else bb.again = true;
      bb.savedAt = new Date(); setState(bb.dirty ? "dirty" : "saved");
      purgeOrphans();
      try { await saveSecs(bb); } catch (x) { X.toast(b("حُفظ المنهج، وتعذّر حفظ ثواني المدة: ", "Curriculum saved, but the seconds were not: ") + errText(x), true); }
      await X.reloadQuiet();
    } catch (x) {
      setState("error");
      if (String((x && x.message) || x).includes("conflict")) { bb.dirty = false; X.confirmDlg(b("تغيّر المنهج من مكان آخر", "The curriculum was changed elsewhere"), b("عُدّلت هذه الدورة من جلسة أخرى بعد فتحك لها. لحماية عملهم لم يُحفظ تعديلك. أعد التحميل لرؤية آخر نسخة (تُفقد تعديلاتك غير المحفوظة).", "This course was changed from another session after you opened it. To protect their work, your last change was not saved. Reload to see the latest version (unsaved edits are lost)."), b("إعادة التحميل", "Reload"), true).then(async (ok) => { if (ok) { K.B = null; await X.reload(); X.draw(); } }); }
      else X.toast(errText(x), true);
    }
    bb.saving = false; if (bb.again) { bb.again = false; clearTimeout(bb.timer); bb.timer = setTimeout(saveNow, 600); }
  }
  const modTotal = (m) => DUR.total(m.lessons.map((l, i) => ({ ...l, group: hasKids(m, i) })), b("دقيقة", "min"));
  const lessonRow = (l, mi, li, nM) => {
    const grp = hasKids(B().modules[mi], li), sec = grp || (l.lvl !== 1 && isSectionTitle(l.title)), t = LTYPES[l.type] || LTYPES.text, flags = [sec ? `<span class="abadge ss-active">${b("قسم", "Section")}</span>` : "", l.lvl === 1 ? `<span class="abadge ss-pending">${b("فصل", "Chapter")}</span>` : "", l.status === "draft" ? `<span class="abadge ss-expired">${b("مسودة", "Draft")}</span>` : "", l.hidden ? `<span class="abadge ss-cancelled">${b("مخفي", "Hidden")}</span>` : "", !l.required ? `<span class="abadge ss-pending">${b("اختياري", "Optional")}</span>` : ""].join("");
    return `<li class="b-lesson ${l.lvl === 1 ? "b-sub" : ""} ${sec ? "b-grp" : ""}" data-kdrop="l:${mi}:${li}"><span class="b-grip" draggable="true" data-kdrag="l:${mi}:${li}" title="${b("اسحب لإعادة الترتيب", "Drag to reorder")}">⠿</span><span class="b-ic" title="${lang(t)}">${ic(t[2], 16)}</span>
      <button type="button" class="b-title" data-k="ledit" data-a="${mi}:${li}">${esc(l.title || b("(بدون عنوان)", "(untitled)"))}</button>${flags}<small>${l.type === "file" ? (l.pages ? N(l.pages) + " " + b("صفحة", "pages") : b("ملف", "file")) : DUR.text(l, b("د", "min"))}${l.nfiles ? " · 📎 " + N(l.nfiles) : ""}${l.html || l.video_url || l.link_url || l.nfiles ? "" : " · " + b("بلا محتوى", "no content")}</small>
      <div class="kebab"><button type="button" class="kb" data-menu="bl-${mi}-${li}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 16)}</button><ul class="kmenu" role="menu" hidden>
        <li><button type="button" role="menuitem" data-k="ledit" data-a="${mi}:${li}">${ic("edit", 16)} ${b("تعديل الدرس", "Edit lesson")}</button></li><li><button type="button" role="menuitem" data-k="lprev" data-a="${mi}:${li}">${ic("search", 16)} ${b("معاينة", "Preview")}</button></li>
        <li><button type="button" role="menuitem" data-k="ldup" data-a="${mi}:${li}">${ic("file", 16)} ${b("نسخ", "Duplicate")}</button></li><li><button type="button" role="menuitem" data-k="lpub" data-a="${mi}:${li}">${l.status === "published" ? b("تحويل لمسودة", "Set as draft") : b("نشر الدرس", "Publish lesson")}</button></li>
        <li><button type="button" role="menuitem" data-k="lhide" data-a="${mi}:${li}">${l.hidden ? b("إظهار", "Show") : b("إخفاء", "Hide")}</button></li>
        <li><button type="button" role="menuitem" data-k="lup" data-a="${mi}:${li}" ${li || mi ? "" : "disabled"}>↑ ${b("أعلى", "Move up")}</button></li><li><button type="button" role="menuitem" data-k="ldown" data-a="${mi}:${li}">↓ ${b("أسفل", "Move down")}</button></li>
        <li class="sep"></li>${l.lvl === 0 ? `<li><button type="button" role="menuitem" data-k="ladds" data-a="${mi}:${li}">${ic("plus", 16)} ${b("إضافة فصل تحت هذا القسم", "Add chapter under this section")}</button></li>` : ""}${l.lvl === 0 && li > 0 && !grp ? `<li><button type="button" role="menuitem" data-k="lind" data-a="${mi}:${li}">⇥ ${b("جعله فصلًا فرعيًا", "Make it a chapter")}</button></li>` : ""}${l.lvl === 1 ? `<li><button type="button" role="menuitem" data-k="lout" data-a="${mi}:${li}">⇤ ${b("رفعه إلى قسم", "Promote to section")}</button></li>` : ""}<li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-k="ldel" data-a="${mi}:${li}">${ic("trash", 16)} ${b("حذف", "Delete")}</button></li></ul></div></li>`;
  };
  /* محتوى الوحدة: ثلاث بطاقات يُتنقّل بينها (الدروس / الملفات / الأنشطة). الفهارس mi/li الأصلية محفوظة فلا يتأثر الترتيب والسحب */
  const MS = {};
  /* وحدات أُخفيت أنشطتها: courses.meta.acts_hidden (للعرض فقط؛ لا تُحذف بطاقات ولا خرائط) */
  const actsHidden = () => { const c = B() && course(B().cid); return (c && c.meta && c.meta.acts_hidden) || []; };
  const actsBtn = (m) => m.id ? `<button type="button" class="btn btn-line sm b-add" data-k="actsvis" data-a="${esc(m.id)}">${actsHidden().includes(m.id) ? b("إظهار أنشطة هذه الوحدة", "Show this unit's activities") : b("إخفاء أنشطة هذه الوحدة", "Hide this unit's activities")}</button>` : "";
  const actsNote = () => { const l = K.wtab === "acts" ? B().modules.filter((m) => actsHidden().includes(m.id)) : []; return l.length ? `<p class="hint">${b("وحدات أنشطتها مخفية: ", "Units with hidden activities: ")}${l.map((m) => `<b>${esc(m.title)}</b> <button type="button" class="btn btn-line sm" data-k="actsvis" data-a="${esc(m.id)}">${b("إظهار", "Show")}</button>`).join(" ")}</p>` : ""; };
  async function toggleActs(id) {
    const c = course(B().cid); if (!c) return;
    const set = new Set(actsHidden()), hide = !set.has(id); if (hide) set.add(id); else set.delete(id);
    try {
      await X.rpcv("admin_update_course", { p_id: c.id, p: { meta: { acts_hidden: [...set] } } });
      c.meta = { ...(c.meta || {}), acts_hidden: [...set] }; const pg = (window.PROGRAMS || []).find((p) => p.id === c.id); if (pg) pg.meta = { ...(pg.meta || {}), acts_hidden: [...set] };
      paintB(); X.toast(hide ? b("أُخفيت أنشطة الوحدة.", "Unit activities hidden.") : b("ظهرت أنشطة الوحدة.", "Unit activities shown."));
    } catch (x) { X.toast(errText(x), true); }
  }
  const modBody = (m, mi, nM) => {
    const intro = window.isIntroUnit && window.isIntroUnit(m.title), flat = CTABS.includes(K.wtab), sub0 = flat ? K.wtab : MS[m.key] || "lessons", sub = intro && (sub0 === "acts" || sub0 === "exams") ? "lessons" : sub0, isF = (l) => l.type === "file", ls = m.lessons.map((l, li) => [l, li]), les = ls.filter(([l]) => !isF(l)), fil = ls.filter(([l]) => isF(l));
    const tabs = [["lessons", "الدروس", "Lessons", les.length], ["files", "الملفات", "Files", fil.length], ["acts", "الأنشطة", "Activities", ""], ["exams", "الاختبارات", "Exams", ""]].filter((t) => !(intro && (t[0] === "acts" || t[0] === "exams")));
    const list = (arr, empty) => `<ul class="b-lessons">${arr.map(([l, li]) => lessonRow(l, mi, li, nM)).join("") || `<li class="b-empty">${empty}</li>`}</ul>`;
    const panel = sub === "files" ? `<div class="mc-card">${list(fil, b("لا ملفات بعد — أضف درسًا من نوع «ملف» (PDF أو غيره).", "No files yet — add a lesson of type “File”."))}<button type="button" class="btn btn-line sm b-add" data-k="ladd" data-a="${mi}:file">${ic("plus", 14)} ${b("إضافة ملف", "Add file")}</button></div>`
      : sub === "exams" ? `<div class="mc-card"><div class="kx-mod" data-kx-unit="${esc(m.id)}">${window.KRES && m.id ? window.KRES.exPanel() : ""}</div></div>`
      : sub === "acts" ? `<div class="mc-card">${actsBtn(m)}<div class="ka-mod" data-ka-unit="${esc(m.id)}" data-ka-title="${esc(m.title)}">${window.KRES ? window.KRES.panel(m.id) : ""}</div></div>`
      : `<div class="mc-card">${modTotal(m) ? `<p class="hint">${b("إجمالي مدة دروس الوحدة: ", "Unit lessons total: ")}<b>${modTotal(m)}</b></p>` : ""}${list(les, b("لا دروس بعد — أضف أول درس أو اسحب درسًا إلى هنا.", "No lessons yet — add one or drop a lesson here."))}<button type="button" class="btn btn-line sm b-add" data-k="ladd" data-a="${mi}">${ic("plus", 14)} ${b("إضافة درس", "Add lesson")}</button></div>`;
    if (flat && intro && (K.wtab === "acts" || K.wtab === "exams")) return `<div class="mc-card"><p class="b-empty">${b("وحدة المقدمة لا تحتوي أنشطة أو اختبارات.", "The introduction unit has no activities or exams.")}</p>${K.wtab === "acts" ? actsBtn(m) : ""}</div>`;
    if (flat) return panel;
    return `<div class="mc-tabs" role="tablist">${tabs.map((t) => `<button type="button" role="tab" class="${sub === t[0] ? "on" : ""}" aria-selected="${sub === t[0]}" data-k="msub" data-a="${mi}:${t[0]}">${b(t[1], t[2])}${t[3] !== "" ? " <small>" + N(t[3]) + "</small>" : ""}</button>`).join("")}</div>${panel}`;
  };
  function builderHtml() {
    const bb = B(); if (!bb) return `<div class="adm-load"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`;
    return `<div class="b-tools"><button type="button" class="btn btn-gold sm" data-k="madd">${ic("plus", 16)} ${b("إضافة وحدة", "Add module")}</button><button type="button" class="btn btn-line sm" data-k="undo" ${bb.undo.length ? "" : "disabled"} title="Ctrl+Z">↶ ${b("تراجع", "Undo")}</button><button type="button" class="btn btn-line sm" data-k="redo" ${bb.redo.length ? "" : "disabled"} title="Ctrl+Shift+Z">↷ ${b("إعادة", "Redo")}</button>
      <button type="button" class="btn btn-line sm" data-k="expand">${b("توسيع/طي الكل", "Expand/collapse all")}</button><button type="button" class="btn btn-line sm" data-k="log">${b("سجل التعديلات", "History")}</button><button type="button" class="btn btn-line sm" data-k="savenow">${b("حفظ الآن", "Save now")}</button>${K.wtab === "lessons" ? `<button type="button" class="btn btn-line sm" data-k="durs">${ic("loop", 16)} ${b("تحديث مدد الدروس", "Update lesson durations")}</button>` : ""}<span id="k-save" class="b-state" aria-live="polite">${saveLabel()}</span></div>
      <p class="hint">${b("يُحفظ تلقائيًا بعد كل تعديل. تغيير ترتيب الدروس أو نقلها بين الوحدات يحافظ على تقدّم المتدربين. حذف درس يحذف نصه، فتأكد قبل الحذف.", "Changes autosave. Reordering or moving lessons keeps learner progress. Deleting a lesson deletes its content, so confirm first.")}</p>
      ${actsNote()}<div class="b-mods" data-kdrop="root">${bb.modules.map((m, mi) => K.wtab === "acts" && actsHidden().includes(m.id) ? "" : `<details class="b-mod ${m.hidden ? "is-hidden" : ""}" ${m.open ? "open" : ""} data-kdrop="m:${mi}" data-mk="${m.key}"><summary><span class="b-grip" draggable="true" data-kdrag="m:${mi}" title="${b("اسحب لإعادة ترتيب الوحدة", "Drag to reorder module")}">⠿</span><b>${esc(m.title || b("(بدون عنوان)", "(untitled)"))}</b>${m.hidden ? `<span class="abadge ss-cancelled">${b("مخفية", "Hidden")}</span>` : ""}<small>${N(m.lessons.length)} ${b("دروس", "lessons")}${modTotal(m) ? " · " + modTotal(m) : ""}</small>
          <span class="b-macts"><button type="button" class="btn btn-line sm" data-k="medit" data-a="${mi}">${ic("edit", 14)} ${b("تعديل", "Edit")}</button><button type="button" class="btn btn-line sm" data-k="mup" data-a="${mi}" ${mi ? "" : "disabled"}>↑</button><button type="button" class="btn btn-line sm" data-k="mdown" data-a="${mi}" ${mi < bb.modules.length - 1 ? "" : "disabled"}>↓</button><button type="button" class="btn btn-line sm" data-k="mdup" data-a="${mi}">${ic("file", 14)}</button><button type="button" class="btn btn-line sm" data-k="mdel" data-a="${mi}">${ic("trash", 14)}</button></span></summary>
          ${modBody(m, mi, bb.modules.length)}</details>`).join("") || `<div class="adm-empty">${ic("book", 32)}<h3>${b("المنهج فارغ", "Empty curriculum")}</h3><p>${b("ابدأ بإضافة وحدة.", "Start by adding a module.")}</p></div>`}</div>`;
  }
  const paintB = () => { const el = $("#k-b"); if (el) { const y = window.scrollY; el.innerHTML = builderHtml(); window.scrollTo(0, y); } };
  function curriculumTab(c) {
    if (!K.B || K.B.cid !== c.id) { K.B = null; openBuilder(c.id).then(() => paintB()); }
    if (K.wtab !== "files") return `<div id="k-b">${builderHtml()}</div>`;
    /* قسم ضبط علامة PDF لملفات هذه الدورة (خارج k-b فلا يُعاد رسمه مع المنهج) */
    setTimeout(() => { const h = $("#k-pw"); if (h && window.APDFWM) window.APDFWM.mount(h, unitIds(c.id)); const g = $("#k-dl"); if (g && window.APDFWM) window.APDFWM.mountDelivery(g, unitIds(c.id)); }, 0);
    return `<div id="k-b">${builderHtml()}</div><div id="k-pw"></div><div id="k-dl"></div>`;
  }
  const pos = (a) => a.split(":").map(Number);
  function moveLesson(from, to) { /* to: [mi, li] insert index */
    const bb = B(), l = bb.modules[from[0]].lessons.splice(from[1], 1)[0]; let ti = to[1]; if (from[0] === to[0] && from[1] < ti) ti--;
    bb.modules[to[0]].lessons.splice(Math.max(0, ti), 0, l);
  }
  /* ---------- ملفات الدرس (جدول lesson_files + حاوية lesson-files الخاصة) ----------
     مستقلة عن حفظ المنهج: كل رفع/حذف/ترتيب يُحفظ فورًا. مفتاح الدرس (ref) مطلوب، فالدرس الجديد يُحفظ أولًا. */
  const FB = () => C().FILE_BUCKET;
  /* اسم آمن لمفتاح التخزين (ASCII فقط لأن مفاتيح Supabase Storage لا تقبل الحروف العربية)؛ الاسم العربي الأصلي يُحفظ في file_name */
  const keyName = (name) => { const e = C().fileExt(name), base = String(name).replace(/\.[^.]*$/, "").normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "file"; return base + (e ? "." + e : ""); };
  /* اسم العرض: يحذف مسارات ومحارف تحكم، ويُبقي الحروف العربية */
  const showName = (name) => String(name || "").split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f<>:"|?*]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) || "file";
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === "x" ? r : (r & 3) | 8).toString(16); }));
  async function purgeOrphans() {
    try {
      const { data } = await X.db.from("lesson_files_orphans").select("storage_path").limit(200);
      const paths = (data || []).map((r) => r.storage_path); if (!paths.length) return;
      const { error } = await X.db.storage.from(FB()).remove(paths);
      if (!error) await X.db.from("lesson_files_orphans").delete().in("storage_path", paths);
    } catch (x) { /* يُعاد المحاولة لاحقًا */ }
  }
  /* أهداف الربط: كل درس محفوظ في أي وحدة (دروس «ملف» أولًا داخل كل وحدة) */
  const fileTargets = (l) => B().modules.map((m) => {
    const ls = m.lessons.filter((x) => x.ref && x.title).sort((a, c) => (c.type === "file") - (a.type === "file"));
    return ls.length ? `<optgroup label="${esc(m.title)}">${ls.map((x) => `<option value="${esc(x.ref.u)}|${x.ref.i}" ${x === l ? "selected" : ""}>${x.type === "file" ? "📄 " : ""}${esc(x.title)}${x === l ? b(" (هذا الدرس)", " (this lesson)") : ""}</option>`).join("")}</optgroup>` : "";
  }).join("");
  function filesPane(l) {
    if (!l.ref) return `<div class="lf-drop is-off" aria-disabled="true">${ic("file", 28)}<b>${b("إرفاق ملفات", "Attach files")}</b><p class="hint">${b("اكتب عنوان الملف في تبويب «المحتوى» ثم اضغط «حفظ الدرس»؛ سيُعاد فتح هذه النافذة تلقائيًا هنا لإرفاق الملف.", "Enter the file title in the “Content” tab and press “Save lesson”; this window reopens here automatically so you can attach the file.")}</p></div>`;
    return `<div class="lf-ext"><label for="lf-to">${b("ربط الملف بالوحدة / الدرس", "Attach to unit / lesson")}</label><select id="lf-to">${fileTargets(l)}</select><p class="hint">${b("يُرفع الملف أو يُربط بالمكان المختار هنا. يمكن إرفاق أكثر من ملف بالوحدة الواحدة.", "Uploads and links go to the place chosen here. A unit can have more than one file.")}</p></div>
      <div class="lf-drop" tabindex="0" role="button" aria-describedby="lf-help">${ic("file", 28)}<b>${b("إرفاق ملفات", "Attach files")}</b><span>${b("اسحب الملفات وأفلتها هنا أو اضغط للاختيار", "Drag & drop files here or click to choose")}</span><input type="file" id="lf-in" multiple hidden accept="${Object.keys(C().FILE_TYPES).map((e) => "." + e).join(",")}"></div>
      <p class="hint" id="lf-help">${b("المسموح: PDF، Word، PowerPoint، Excel، CSV، TXT، ZIP، PNG، JPG، WEBP — حتى 100 ميجابايت للملف. تُحفظ الملفات فورًا ويراها المشتركون فقط.", "Allowed: PDF, Word, PowerPoint, Excel, CSV, TXT, ZIP, PNG, JPG, WEBP — up to 100 MB each. Files save immediately and only subscribers can see them.")}</p>
      <div class="lf-ext"><label for="lf-gd">${b("أو اربط ملفًا من Google Drive", "Or link a file from Google Drive")}</label><div class="yt-fld"><input id="lf-gd" type="url" dir="ltr" autocomplete="off" placeholder="https://drive.google.com/file/d/…/view"><button type="button" class="btn btn-line sm" id="lf-gdb">${b("ربط", "Link")}</button></div><p class="hint" id="lf-gdm" role="status">${b("يُعالَج بنفس محرك العلامة المائية. شارك الملف مع حساب خدمة المنصة (للقراءة فقط) أولًا.", "Processed by the same watermark engine. Share the file (read-only) with the platform service account first.")}</p></div>
      <ul class="lf-up" id="lf-up" aria-live="polite"></ul><ul class="lf-items lf-admin" id="lf-list"><li class="hint">${b("جارٍ التحميل…", "Loading…")}</li></ul>`;
  }
  function wireFiles(d, l) {
    const drop = $(".lf-drop:not(.is-off)", d); if (!drop) return;
    const inp = $("#lf-in", d), list = $("#lf-list", d), up = $("#lf-up", d); let rows = [];
    const sel = $("#lf-to", d);
    const target = () => { const [u, i] = sel.value.split("|"); return { u, i: +i }; };
    const isHere = (r) => r.u === l.ref.u && r.i === l.ref.i;
    const lessonAt = (r) => B().modules.flatMap((m) => m.lessons).find((x) => x.ref && x.ref.u === r.u && x.ref.i === r.i);
    const placeName = (r) => { const m = B().modules.find((x) => x.lessons.some((y) => y === lessonAt(r))), t = lessonAt(r); return m && t ? m.title + " ← " + t.title : ""; };
    const bumpOther = (r) => { const t = lessonAt(r); if (t) t.nfiles = (t.nfiles || 0) + 1; paintB(); };
    /* مفاتيح الدروس قد تتغير أثناء حفظ المنهج: لا نربط بمكان آخر قبل اكتمال الحفظ */
    const stale = (r) => { if (isHere(r) || !(B().dirty || B().saving)) return false; X.toast(b("انتظر حتى يكتمل حفظ المنهج ثم أعد المحاولة.", "Wait for the curriculum to finish saving, then try again."), true); return true; };
    const nextOrder = async (r) => {
      if (isHere(r)) return rows.length ? Math.max(...rows.map((x) => x.sort_order)) + 1 : 0;
      const { data, error } = await X.db.from("lesson_files").select("sort_order").eq("unit", r.u).eq("lesson_idx", r.i).order("sort_order", { ascending: false }).limit(1);
      if (error) throw error;
      return data && data.length ? data[0].sort_order + 1 : 0;
    };
    const syncCount = () => { l.nfiles = rows.length; const t = $('[data-lt="files"]', d); if (t) t.textContent = b("الملفات", "Files") + (rows.length ? ` (${N(rows.length)})` : ""); paintB(); };
    const paint = () => {
      list.innerHTML = rows.length ? rows.map((f, i) => `<li class="lf-item" data-rid="${esc(f.id)}" data-rgroup="lf:${esc(l.ref.u)}:${l.ref.i}">${window.REORD ? window.REORD.grip() : ""}<span class="lf-ic lf-${C().fileKind(f.file_name, f.mime_type)}" aria-hidden="true">${esc(C().fileTag(f.file_name, f.mime_type))}</span><span class="lf-meta"><b dir="auto">${esc(f.file_name)}</b><small>${esc(C().fileTag(f.file_name, f.mime_type))} · <span dir="ltr">${esc(C().fmtSize(f.size_bytes, X.isAr()))}</span></small></span>
        <span class="lf-acts"><button type="button" class="btn btn-line sm" data-lf="up" data-i="${i}" ${i ? "" : "disabled"} aria-label="${b("أعلى", "Move up")}">↑</button><button type="button" class="btn btn-line sm" data-lf="down" data-i="${i}" ${i < rows.length - 1 ? "" : "disabled"} aria-label="${b("أسفل", "Move down")}">↓</button><button type="button" class="btn btn-line sm" data-lf="ren" data-i="${i}" aria-label="${b("إعادة تسمية", "Rename")}">${ic("edit", 14)}</button><button type="button" class="btn btn-line sm" data-lf="dl" data-i="${i}" aria-label="${b("تنزيل", "Download")}">⬇</button><button type="button" class="btn btn-line sm" data-lf="mv" data-i="${i}" title="${b("نقل إلى الوحدة المختارة أعلاه", "Move to the unit chosen above")}">${b("نقل", "Move")}</button><button type="button" class="btn btn-line sm lf-del" data-lf="del" data-i="${i}" aria-label="${b("حذف", "Delete")}">${ic("trash", 14)}</button></span></li>`).join("")
        : `<li class="hint">${b("لا توجد ملفات مرفقة بهذا الدرس.", "No files attached to this lesson.")}</li>`;
    };
    const load = async () => {
      const { data, error } = await X.db.from("lesson_files").select("id,file_name,mime_type,size_bytes,storage_path,sort_order,source").eq("unit", l.ref.u).eq("lesson_idx", l.ref.i).order("sort_order").order("created_at");
      if (error) { list.innerHTML = `<li class="adm-err">${esc(errText(error))}</li>`; return; }
      rows = data || []; paint(); syncCount();
    };
    /* رفع بـ XHR لإظهار نسبة التقدم (مكتبة supabase-js لا توفرها) */
    const putObject = (path, file, mime, onp) => new Promise(async (res, rej) => {
      const { data: s } = await X.db.auth.getSession(), tok = s && s.session && s.session.access_token, cfg = window.SUPABASE_CFG || {};
      if (!tok) return rej(new Error(b("انتهت الجلسة، سجّل الدخول من جديد.", "Session expired, sign in again.")));
      const x = new XMLHttpRequest(); x.open("POST", cfg.url.replace(/\/$/, "") + "/storage/v1/object/" + FB() + "/" + path.split("/").map(encodeURIComponent).join("/"));
      x.setRequestHeader("Authorization", "Bearer " + tok); x.setRequestHeader("apikey", cfg.anonKey); x.setRequestHeader("Content-Type", mime); x.setRequestHeader("x-upsert", "false"); x.setRequestHeader("cache-control", "max-age=3600");
      x.upload.onprogress = (e) => e.lengthComputable && onp(Math.round((e.loaded / e.total) * 100));
      x.onload = () => { if (x.status >= 200 && x.status < 300) res(); else { let m = x.statusText; try { const j = JSON.parse(x.responseText); m = j.message || j.error || m; } catch (z) {} rej(new Error(m || "upload failed")); } };
      x.onerror = () => rej(new Error(b("انقطع الاتصال أثناء الرفع.", "Connection lost during upload."))); x.send(file);
    });
    const uploadAll = async (files) => {
      const ref = target(); if (stale(ref)) return;
      for (const file of [...files]) {
        const ext = C().fileExt(file.name), mime = C().FILE_TYPES[ext], name = showName(file.name);
        const li = document.createElement("li"); li.className = "lf-uprow"; li.innerHTML = `<span dir="auto">${esc(name)}</span><progress max="100" value="0"></progress><small></small>`; up.appendChild(li);
        const msg = (t, bad) => { li.querySelector("small").textContent = t; li.classList.toggle("bad", !!bad); };
        if (!mime) { msg(b("نوع غير مسموح", "File type not allowed"), true); continue; }
        if (file.size > C().FILE_MAX) { msg(b("أكبر من 100 ميجابايت", "Larger than 100 MB"), true); continue; }
        if (!file.size) { msg(b("ملف فارغ", "Empty file"), true); continue; }
        const path = ref.u + "/" + ref.i + "/" + uuid() + "-" + keyName(name), pg = li.querySelector("progress");
        try {
          await putObject(path, file, mime, (p) => { pg.value = p; msg(N(p) + "%"); });
          const so = await nextOrder(ref);
          const { data, error } = await X.db.from("lesson_files").insert({ unit: ref.u, lesson_idx: ref.i, storage_path: path, file_name: name, mime_type: mime, size_bytes: file.size, sort_order: so }).select("id,file_name,mime_type,size_bytes,storage_path,sort_order").single();
          if (error) { await X.db.storage.from(FB()).remove([path]); throw error; }
          if (isHere(ref)) { rows.push(data); paint(); syncCount(); msg(b("تم الرفع ✓", "Uploaded ✓")); setTimeout(() => li.remove(), 2500); }
          else { bumpOther(ref); msg(b("تم الرفع إلى: ", "Uploaded to: ") + placeName(ref) + " ✓"); setTimeout(() => li.remove(), 6000); }
        } catch (x) { msg(errText(x), true); }
      }
    };
    /* إفلات ملف خارج المنطقة لا يجب أن يفتحه المتصفح ويغادر الصفحة */
    d.addEventListener("dragover", (e) => e.preventDefault()); d.addEventListener("drop", (e) => e.preventDefault());
    drop.onclick = (e) => { if (e.target !== inp) inp.click(); };
    drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } };
    inp.onchange = () => { if (inp.files.length) uploadAll(inp.files); inp.value = ""; };
    drop.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); drop.classList.remove("over"); if (e.dataTransfer && e.dataTransfer.files.length) uploadAll(e.dataTransfer.files); };
    const reorder = async (i, j) => {
      const a = rows[i]; rows[i] = rows[j]; rows[j] = a; paint();
      const res = await Promise.all(rows.map((r, k) => (r.sort_order === k ? null : X.db.from("lesson_files").update({ sort_order: k }).eq("id", r.id))).filter(Boolean));
      rows.forEach((r, k) => (r.sort_order = k)); if (res.some((r) => r && r.error)) { X.toast(b("تعذّر حفظ الترتيب.", "Could not save the order."), true); load(); }
    };
    if (window.REORD) window.REORD.on("lf", async (ids) => {
      rows = ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
      const res = await Promise.all(rows.map((r, k) => (r.sort_order === k ? null : X.db.from("lesson_files").update({ sort_order: k }).eq("id", r.id))).filter(Boolean));
      rows.forEach((r, k) => (r.sort_order = k)); if (res.some((r) => r && r.error)) { X.toast(b("تعذّر حفظ الترتيب.", "Could not save the order."), true); load(); } else paint();
    });
    { const gi = $("#lf-gd", d), gb = $("#lf-gdb", d), gm = $("#lf-gdm", d);
      const gid = (u) => { const m = String(u || "").match(/^https:\/\/(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([A-Za-z0-9_-]{10,100})/); return m ? m[1] : null; };
      gb.onclick = async () => {
        const id = gid(gi.value.trim()); gm.className = "hint";
        if (!id) { gm.textContent = b("رابط Drive غير صالح. الصق رابط الملف (drive.google.com/file/d/…).", "Invalid Drive link. Paste the file link (drive.google.com/file/d/…)."); gm.className = "hint adm-err"; return; }
        const ref = target(); if (stale(ref)) return;
        gb.disabled = true; gm.textContent = b("جارٍ التحقق من الملف…", "Checking the file…");
        try {
          const { data: s0 } = await X.db.auth.getSession(), tok = s0 && s0.session && s0.session.access_token, cfg = window.SUPABASE_CFG || {};
          const res = await fetch(cfg.url + "/functions/v1/pdf-deliver", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify({ action: "probe", source: "gdrive", ref: id }) });
          const j = await res.json().catch(() => ({}));
          if (!res.ok || !j.ok) { const M = { drive_not_configured: b("لم يُضبط حساب خدمة Google Drive على الخادم بعد (السر GDRIVE_SERVICE_ACCOUNT_JSON).", "The Google Drive service account is not configured on the server yet (secret GDRIVE_SERVICE_ACCOUNT_JSON)."), drive_access_denied: b("الملف غير مشارك مع حساب الخدمة.", "The file is not shared with the service account."), file_not_found: b("الملف غير موجود.", "File not found."), unsupported_drive_type: b("ملفات Google Docs/Sheets غير مدعومة؛ صدّرها PDF أولًا.", "Google Docs/Sheets are not supported; export to PDF first."), drive_auth_failed: b("فشل تفويض Google Drive.", "Google Drive authorization failed.") }; throw new Error(M[j.code] || b("تعذّر التحقق من الملف.", "Could not verify the file.")); }
          const mime = j.mime === "application/pdf" || /\.pdf$/i.test(j.name) ? "application/pdf" : C().FILE_TYPES[C().fileExt(j.name)];
          if (!mime) throw new Error(b("نوع الملف غير مسموح.", "File type not allowed."));
          if (!j.size || j.size > C().FILE_MAX) throw new Error(b("حجم الملف غير مسموح (حتى 100 ميجابايت).", "File size not allowed (up to 100 MB)."));
          const { error } = await X.db.rpc("admin_lesson_file_link_external", { p_unit: ref.u, p_idx: ref.i, p_source: "gdrive", p_ref: id, p_name: showName(j.name), p_mime: mime, p_size: j.size });
          if (error) throw error;
          gi.value = ""; gm.textContent = b("تم ربط الملف ✓", "File linked ✓");
          if (isHere(ref)) await load(); else { bumpOther(ref); gm.textContent = b("تم ربط الملف بـ: ", "File linked to: ") + placeName(ref) + " ✓"; }
        } catch (x) { gm.textContent = errText(x); gm.className = "hint adm-err"; }
        gb.disabled = false;
      };
    }
    list.onclick = async (e) => {
      const t = e.target.closest("[data-lf]"); if (!t) return; const i = +t.dataset.i, f = rows[i]; if (!f) return; const k = t.dataset.lf;
      if (k === "up" && i > 0) return reorder(i, i - 1);
      if (k === "down" && i < rows.length - 1) return reorder(i, i + 1);
      if (k === "dl" && f.source && f.source !== "supabase") { try { await C().deliverFile(f); } catch (x) { X.toast(errText(x), true); } return; }
      if (k === "dl") { try { const a = document.createElement("a"); a.href = await C().fileUrl(f.storage_path, f.file_name); a.rel = "noopener"; a.setAttribute("download", f.file_name); document.body.appendChild(a); a.click(); a.remove(); } catch (x) { X.toast(errText(x), true); } return; }
      if (k === "ren") {
        const v = prompt(b("الاسم الذي يظهر للمتدرب:", "Name shown to learners:"), f.file_name); if (v == null) return;
        let n = showName(v); const e0 = C().fileExt(f.file_name); if (e0 && C().fileExt(n) !== e0) n = (n + "." + e0).slice(0, 200);
        const { error } = await X.db.from("lesson_files").update({ file_name: n }).eq("id", f.id); if (error) return X.toast(errText(error), true);
        f.file_name = n; paint(); return;
      }
      if (k === "mv") {
        const ref = target();
        if (isHere(ref)) return X.toast(b("اختر أولًا وحدة أو درسًا آخر من القائمة أعلاه.", "First choose another unit or lesson from the list above."), true);
        if (stale(ref)) return;
        if (!(await X.confirmDlg(b("نقل الملف؟", "Move file?"), esc(f.file_name) + " → " + esc(placeName(ref)), b("نقل", "Move")))) return;
        try {
          const so = await nextOrder(ref);
          const { error } = await X.db.from("lesson_files").update({ unit: ref.u, lesson_idx: ref.i, sort_order: so }).eq("id", f.id); if (error) throw error;
          rows.splice(rows.indexOf(f), 1); paint(); syncCount(); bumpOther(ref); X.toast(b("تم نقل الملف.", "File moved."));
        } catch (x) { X.toast(errText(x), true); }
        return;
      }
      if (k === "del") {
        if (!(await X.confirmDlg(b("حذف الملف؟", "Delete file?"), esc(f.file_name) + b(" — يُحذف نهائيًا من المنصة ولن يظهر للمتدربين. لا يمكن التراجع.", " — it is permanently removed and learners will no longer see it. This cannot be undone."), b("حذف", "Delete"), true))) return;
        const { error } = await X.db.from("lesson_files").delete().eq("id", f.id); if (error) return X.toast(errText(error), true);
        rows.splice(i, 1); paint(); syncCount(); await purgeOrphans(); X.toast(b("تم حذف الملف.", "File deleted."));
      }
    };
    load();
  }
  function lessonDlg(mi, li, tab) {
    const m = B().modules[mi], l = m.lessons[li]; const isNew = !!l._new;
    const d = X.dialog(`<form class="adm-dlgf wide" id="lf"><h3>${b("تعديل الدرس", "Edit lesson")}</h3><div class="adm-tabs" role="tablist"><button type="button" class="on" data-lt="main">${b("المحتوى", "Content")}</button><button type="button" data-lt="settings">${b("الإعدادات", "Settings")}</button><button type="button" data-lt="media">${b("فيديو ورابط", "Video & link")}</button><button type="button" data-lt="files">${b("الملفات", "Files")}${l.nfiles ? ` (${N(l.nfiles)})` : ""}</button></div>
      <div class="kc-pane" data-lp="main"><label for="l-t">${b("عنوان الدرس *", "Lesson title *")}</label><input id="l-t" type="text" maxlength="200" value="${esc(l.title)}"><label for="l-te">${b("العنوان بالإنجليزية (اختياري)", "English title (optional)")}</label><input id="l-te" type="text" maxlength="250" dir="ltr" value="${esc(window.TT.get(l.title))}"><div class="rte-bar" role="toolbar">${[["bold", "B"], ["italic", "I"], ["underline", "U"], ["h2", "H2"], ["h3", "H3"], ["insertUnorderedList", "•"], ["insertOrderedList", "1."], ["blockquote", "❝"], ["createLink", "🔗"], ["image", "🖼"], ["table", "▦"], ["removeFormat", "Tx"], ["dir", "⇄"], ["source", "&lt;/&gt;"]].map((x) => `<button type="button" class="btn btn-line sm" data-rc="${x[0]}">${x[1]}</button>`).join("")}</div>
        <div id="l-rte" class="rte" contenteditable="true" dir="auto" role="textbox" aria-multiline="true">${C().cleanHtml(l.html)}</div><textarea id="l-src" class="rte-src" rows="10" dir="ltr" hidden></textarea></div>
      <div class="kc-pane" data-lp="settings" hidden><div class="adm-2c"><div><label for="l-ty">${b("نوع الدرس", "Lesson type")}</label><select id="l-ty">${Object.keys(LTYPES).map((k) => `<option value="${k}" ${l.type === k ? "selected" : ""}>${lang(LTYPES[k])}</option>`).join("")}</select></div><div id="l-minsw" ${l.type === "file" ? "hidden" : ""}><label for="l-m">${b("المدة (دقائق) — للدروس التي لها فيديو", "Duration (min), video lessons only")}</label><input id="l-m" type="number" min="0" max="600" value="${l.mins}"><button type="button" class="btn btn-line sm" id="l-md" style="margin-top:6px">${ic("loop", 15)} ${b("جلب المدة من الفيديو", "Get duration from video")}</button><p id="l-mm" class="hint" role="status"></p></div><div id="l-pagesw" ${l.type === "file" ? "" : "hidden"}><label for="l-pg">${b("عدد الصفحات", "Number of pages")}</label><input id="l-pg" type="number" min="1" max="100000" value="${esc(l.pages || "")}"></div></div>
        <label for="l-lv">${b("موضع الدرس في الهيكل", "Position in the outline")}</label><select id="l-lv"><option value="0" ${l.lvl === 1 ? "" : "selected"}>${b("قسم / درس رئيسي", "Section / main lesson")}</option><option value="1" ${l.lvl === 1 ? "selected" : ""}>${b("فصل فرعي تحت القسم السابق", "Chapter under the previous section")}</option></select>
        ${chk("l-pub", b("منشور", "Published"), l.status === "published")}${chk("l-hid", b("مخفي عن المتدربين", "Hidden from learners"), l.hidden)}${chk("l-req", b("درس إلزامي لإكمال الدورة", "Required to complete the course"), l.required)}
        <label for="l-av">${b("تاريخ الإتاحة (اختياري)", "Available from (optional)")}</label><input id="l-av" type="date" value="${esc(l.available_from)}"><p class="hint">${b("تاريخ الإتاحة محفوظ للمرجع ولا يُطبَّق على المتدربين بعد.", "The availability date is stored for reference; it is not enforced for learners yet.")}</p>
        <label for="l-ds">${b("وصف مختصر", "Short description")}</label><input id="l-ds" type="text" maxlength="1000" value="${esc(l.description)}"><label for="l-ob">${b("أهداف الدرس", "Lesson objectives")}</label><textarea id="l-ob" rows="2" maxlength="2000">${esc(l.objectives)}</textarea><label for="l-nt">${b("ملاحظات المدرب (لا تظهر للمتدربين)", "Instructor notes (not shown to learners)")}</label><textarea id="l-nt" rows="2" maxlength="5000">${esc(l.notes)}</textarea></div>
      <div class="kc-pane" data-lp="media" hidden><label for="l-v">${b("رابط فيديو الدرس (يوتيوب)", "Lesson video URL (YouTube)")}</label><div class="yt-fld"><input id="l-v" type="url" dir="ltr" autocomplete="off" placeholder="https://www.youtube.com/watch?v=…" value="${esc(ytShow(l.video_url))}"><button type="button" class="btn btn-line sm" id="l-vx" ${l.video_url ? "" : "hidden"}>${b("إزالة الفيديو", "Remove video")}</button></div><p id="l-vm" class="hint" role="status"></p><div id="l-vp" class="yt-prev"></div><label for="l-u">${b("رابط خارجي أو ملف (PDF/Word/…)", "External link or file (PDF/Word/…)")}</label><input id="l-u" type="text" dir="ltr" placeholder="https://…" value="${esc(l.link_url)}">
        <p class="hint">${b("الصق رابط الفيديو كاملًا (watch أو youtu.be أو Shorts أو Live)؛ يُحوَّل تلقائيًا إلى مشغّل داخل الدرس. لإرفاق ملفات (PDF، Word، PowerPoint، Excel، صور…) يُنزّلها المتدرب، استخدم تبويب «الملفات».", "Paste the full video link (watch, youtu.be, Shorts or Live); it is converted to an in-lesson player automatically. To attach downloadable files (PDF, Word, PowerPoint, Excel, images…), use the “Files” tab.")}</p></div>
      <div class="kc-pane" data-lp="files" hidden>${filesPane(l)}</div>
      <p id="l-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="button" class="btn btn-line sm" data-lt-prev>${b("معاينة", "Preview")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ الدرس", "Save lesson")}</button></div></form>`);
    d.classList.add("wide"); const rte = $("#l-rte", d), src = $("#l-src", d); let srcMode = false; wireFiles(d, l);
    { const vi = $("#l-v", d), vm = $("#l-vm", d), vp = $("#l-vp", d), vx = $("#l-vx", d); let tm;
      const upd = () => { vp.innerHTML = ""; vm.className = "hint"; const t = vi.value.trim(); vx.hidden = !t; if (!t) { vm.textContent = ""; return; } const r = YTU.parse(t); if (!r.ok) { vm.textContent = r.error; vm.className = "hint adm-err"; return; } vm.textContent = b("رابط صحيح — معاينة المشغّل أدناه. تحقق أن الفيديو يعمل قبل الحفظ.", "Valid link — player preview below. Check the video plays before saving."); vp.innerHTML = YTU.html(t); YTU.mount(vp); };
      vi.oninput = () => { clearTimeout(tm); tm = setTimeout(upd, 350); }; vi.onchange = upd;
      vx.onclick = () => { vi.value = ""; upd(); vi.focus(); }; upd(); }
    $("[data-close]", d).onclick = () => { if (isNew && !l.title) { B().modules[mi].lessons.splice(li, 1); } d.close(); paintB(); };
    /* إغلاق النافذة بـEsc أو الخلفية يترك درسًا جديدًا بلا عنوان: يُزال كما يفعل زر «إلغاء» */
    d.addEventListener("close", () => { const ls = B() && B().modules[mi] && B().modules[mi].lessons, i = ls ? ls.indexOf(l) : -1; if (i > -1 && l._new && !l.title) { ls.splice(i, 1); paintB(); } });
    if (tab) { const tb = $(`[data-lt="${tab}"]`, d); if (tb) tb.click(); }
    $$("[data-lt]", d).forEach((t) => (t.onclick = () => { $$("[data-lt]", d).forEach((x) => x.classList.toggle("on", x === t)); $$("[data-lp]", d).forEach((p) => (p.hidden = p.dataset.lp !== t.dataset.lt)); }));
    $("#l-ty", d).onchange = () => { const f = $("#l-ty", d).value === "file"; $("#l-minsw", d).hidden = f; $("#l-pagesw", d).hidden = !f; };
    const html = () => C().cleanHtml(srcMode ? src.value : rte.innerHTML);
    let got = null; /* آخر مدة قُرئت في هذه النافذة */
    $("#l-md", d).onclick = async () => {
      const bt = $("#l-md", d), out = $("#l-mm", d), u = $("#l-v", d).value.trim(); out.className = "hint";
      if (!u) { out.textContent = b("أضف رابط الفيديو في تبويب «فيديو ورابط» أولًا.", "Add the video link in the “Video & link” tab first."); return; }
      bt.disabled = true; out.textContent = b("جارٍ قراءة المدة…", "Reading the duration…");
      const s = await YTU.duration(u); bt.disabled = false;
      if (!s) { out.className = "hint adm-err"; out.textContent = b("تعذّرت قراءة المدة. تحقق من الرابط أو اكتبها يدويًا.", "Could not read the duration. Check the link or type it in."); return; }
      $("#l-m", d).value = toMins(s); got = { url: YTU.parse(u).embedUrl, secs: s };
      out.textContent = b("مدة الفيديو ", "Video length ") + DUR.words(s, b("د", "min")) + b(" — اضغط «حفظ الدرس».", " — press “Save lesson”.");
    };
    $(".rte-bar", d).onclick = (e) => {
      const t = e.target.closest("[data-rc]"); if (!t) return; const k = t.dataset.rc; if (k === "source") { srcMode = !srcMode; if (srcMode) { src.value = rte.innerHTML; src.hidden = false; rte.hidden = true; } else { rte.innerHTML = C().cleanHtml(src.value); src.hidden = true; rte.hidden = false; } return; }
      if (srcMode) return; rte.focus();
      if (k === "h2" || k === "h3") document.execCommand("formatBlock", false, k); else if (k === "blockquote") document.execCommand("formatBlock", false, "blockquote");
      else if (k === "createLink") { const u = prompt("https://"); if (u && /^https?:\/\//i.test(u)) document.execCommand("createLink", false, u); }
      else if (k === "image") { const u = prompt("https://… (image URL)"); if (u && /^https?:\/\//i.test(u)) document.execCommand("insertImage", false, u); }
      else if (k === "table") document.execCommand("insertHTML", false, "<table><thead><tr><th>&nbsp;</th><th>&nbsp;</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p></p>");
      else if (k === "dir") { rte.dir = rte.dir === "rtl" ? "ltr" : "rtl"; }
      else document.execCommand(k, false, null);
    };
    const read = () => ({ title: $("#l-t", d).value.trim(), mins: $("#l-ty", d).value === "file" ? 0 : Math.min(600, Math.max(0, +$("#l-m", d).value || 0)), pages: $("#l-ty", d).value === "file" ? +$("#l-pg", d).value || "" : "", type: $("#l-ty", d).value, lvl: +$("#l-lv", d).value, status: $("#l-pub", d).checked ? "published" : "draft", hidden: $("#l-hid", d).checked, required: $("#l-req", d).checked, available_from: $("#l-av", d).value, description: $("#l-ds", d).value, objectives: $("#l-ob", d).value, notes: $("#l-nt", d).value, video_url: $("#l-v", d).value.trim(), link_url: $("#l-u", d).value.trim(), html: html() });
    $("[data-lt-prev]", d).onclick = () => lessonPreview(read());
    $("#lf", d).onsubmit = (e) => {
      e.preventDefault(); const v = read(), err = $("#l-err", d); err.textContent = "";
      if (!v.title) { err.textContent = b("عنوان الدرس مطلوب.", "A lesson title is required."); return; }
      const saveEn = () => window.TT.save(v.title, $("#l-te", d).value).catch(() => X.toast(b("تعذّر حفظ العنوان الإنجليزي.", "Could not save the English title."), true));
      if (v.video_url) { const yp = YTU.parse(v.video_url); if (!yp.ok) { err.textContent = yp.error; $("#l-v", d).focus(); return; } v.video_url = yp.embedUrl; }
      if ((v.link_url && !/^https?:\/\//i.test(v.link_url))) { err.textContent = b("الروابط يجب أن تبدأ بـ http أو https.", "Links must start with http or https."); return; }
      /* الثواني تتبع الفيديو: تُؤخذ مما قُرئ لهذا الرابط، وتسقط إن تغيّر الرابط */
      if (got && got.url === v.video_url && toMins(got.secs) === v.mins) v.secs = got.secs; else if (v.video_url !== l.video_url) v.secs = 0;
      saveEn(); delete l._new; mut(isNew ? b("إضافة درس: ", "Add lesson: ") + v.title : b("تعديل درس: ", "Edit lesson: ") + v.title, () => { const was = l.html; Object.assign(l, v); l.htmlDirty = l.htmlDirty || v.html !== was; }); d.close();
      /* ملف جديد: بعد أول حفظ يحصل الدرس على معرّفه، فنعيد فتحه على تبويب «الملفات» ليرفع المدير الملف فورًا */
      if (isNew && v.type === "file") { let n = 0; const t = setInterval(() => { const ls = B() && B().modules[mi] && B().modules[mi].lessons, i = ls ? ls.indexOf(l) : -1; if (i < 0 || ++n > 40) { clearInterval(t); return; } if (l.ref) { clearInterval(t); lessonDlg(mi, i, "files"); } }, 250); }
    };
  }
  const C = () => X.C;
  const toMins = (s) => Math.min(600, Math.max(1, Math.round(s / 60)));
  /* زمن الدورة الكامل: مجموع مدد ما يظهر للمتدرب (بلا ملفات، وعنوان القسم إن كانت له مدة مقيسة)، كما تحسبه بطاقة المتدرب */
  const courseSecs = () => B().modules.filter((m) => !m.hidden).reduce((t, m) => t + m.lessons.reduce((a, l, li) => a + (l.type === "file" || l.status !== "published" || l.hidden || !String(l.video_url || "").trim() || (hasKids(m, li) && !DUR.secsOf(l)) ? 0 : DUR.lenOf(l)), 0), 0);
  /* «الساعات التدريبية» المحفوظة في بطاقة الدورة قد تكون معتمدة عمدًا: لا تتغير إلا بموافقة */
  async function offerHours(bb) {
    const c = course(bb.cid), sec = courseSecs(), next = Math.round(sec / 36) / 100, cur = +(c && c.hours) || 0;
    if (!c || !sec || Math.abs(next - cur) < 0.01) return false;
    const unit = b("د", "min"), was = cur ? DUR.hm(cur * 3600, unit) : b("غير محددة", "not set");
    const ok = await X.confirmDlg(b("تحديث زمن الدورة في بطاقتها؟", "Update the course duration on its card?"), `${b("الساعات التدريبية المسجلة: ", "Recorded training hours: ")}<b>${was}</b><br>${b("مجموع مدد دروس الفيديو: ", "Total of the video lessons: ")}<b>${DUR.hm(sec, unit)}</b>`, b("تحديث", "Update"));
    if (!ok || B() !== bb) return true;
    try {
      await X.rpcv("admin_update_course", { p_id: c.id, p: { hours: next } });
      c.hours = next; const pg = (window.PROGRAMS || []).find((p) => p.id === c.id); if (pg) pg.hours = next;
      paintB(); X.toast(b("حُدّث زمن الدورة إلى ", "Course duration updated to ") + DUR.hm(sec, unit));
    } catch (x) { X.toast(errText(x), true); }
    return true;
  }
  /* يقرأ مدة كل درس فيه فيديو يوتيوب ويعرض الفروق قبل تطبيقها؛ التطبيق قابل للتراجع */
  async function syncDurations(btn) {
    const bb = B(), list = bb.modules.flatMap((m) => m.lessons).filter((l) => l.type !== "file" && l.video_url && YTU.parse(l.video_url).ok);
    if (!list.length) { X.toast(b("لا توجد دروس فيها فيديو يوتيوب.", "No lessons with a YouTube video."), true); return; }
    btn.disabled = true;
    const changes = [], failed = [];
    for (let i = 0; i < list.length; i++) {
      if (btn.isConnected) btn.textContent = b("جارٍ القراءة ", "Reading ") + N(i + 1) + " / " + N(list.length);
      const l = list[i], s = await YTU.duration(l.video_url);
      if (B() !== bb) return; /* انتقل المدير إلى دورة أخرى */
      if (!s) failed.push(l.title); else if (toMins(s) !== +l.mins || s !== DUR.secsOf(l)) changes.push({ key: l.key, url: l.video_url, title: l.title, from: DUR.text(l, b("د", "min")) || "0", to: toMins(s), secs: s });
    }
    paintB();
    const bad = failed.length ? `<p class="hint">${b("تعذّرت قراءة: ", "Could not read: ")}${failed.map(esc).join("، ")}</p>` : "";
    if (!changes.length) { if (!failed.length && (await offerHours(bb))) return; X.toast(failed.length ? b("لا تغيير؛ تعذّرت قراءة ", "No changes; could not read ") + N(failed.length) + b(" من الفيديوهات.", " videos.") : b("كل المدد مطابقة للفيديوهات.", "All durations already match the videos."), !!failed.length); return; }
    const ok = await X.confirmDlg(b("تحديث مدد الدروس؟", "Update lesson durations?"), `<ul>${changes.map((c) => `<li>${esc(c.title)}: ${esc(c.from)} ← <b>${DUR.words(c.secs, b("د", "min"))}</b></li>`).join("")}</ul>${bad}`, b("تحديث", "Update"));
    if (!ok || B() !== bb) return;
    mut(b("تحديث مدد الدروس", "Update lesson durations"), () => { const all = B().modules.flatMap((m) => m.lessons); changes.forEach((c) => { const l = all.find((x) => x.key === c.key && x.video_url === c.url); if (l) { l.mins = c.to; l.secs = c.secs; } }); });
    X.toast(b("حُدّثت مدة ", "Updated ") + N(changes.length) + b(" دروس.", " lessons."));
    await offerHours(bb);
  }
  const ytShow = (u) => { const r = u && window.YTU ? YTU.parse(u) : null; return r && r.ok ? r.watchUrl : u || ""; };
  function lessonPreview(v) {
    const d = X.dialog(`<div class="adm-dlgf wide"><h3>${esc(v.title || "")}</h3><div class="article">${v.video_url ? C().videoEmbed(v.video_url) : ""}${C().cleanHtml(v.html || "")}${v.link_url ? `<p><a class="btn alt" href="${esc(v.link_url)}" target="_blank" rel="noopener noreferrer">${b("رابط مرتبط ↗", "Linked resource ↗")}</a></p>` : ""}</div><div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div></div>`); d.classList.add("wide"); if (window.YTU) YTU.mount(d);
  }
  function moduleDlg(mi) {
    const m = B().modules[mi]; const isNew = !!m._new;
    const d = X.dialog(`<form class="adm-dlgf" id="mf"><h3>${b("الوحدة", "Module")}</h3><label for="m-t">${b("العنوان *", "Title *")}</label><input id="m-t" type="text" maxlength="200" value="${esc(m.title)}"><label for="m-te">${b("العنوان بالإنجليزية (اختياري)", "English title (optional)")}</label><input id="m-te" type="text" maxlength="250" dir="ltr" value="${esc(window.TT.get(m.title))}"><label for="m-d">${b("الوصف", "Description")}</label><textarea id="m-d" rows="3" maxlength="600">${esc(m.description)}</textarea>
      ${chk("m-h", b("مخفية عن المتدربين", "Hidden from learners"), m.hidden)}<label for="m-av">${b("تاريخ الإتاحة (اختياري، للمرجع)", "Available from (optional, reference)")}</label><input id="m-av" type="date" value="${esc(m.available_from)}">
      <p id="m-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    $("[data-close]", d).onclick = () => { if (isNew && !m.title) B().modules.splice(mi, 1); d.close(); paintB(); };
    $("#mf", d).onsubmit = (e) => { e.preventDefault(); const t = $("#m-t", d).value.trim(); if (!t) { $("#m-err", d).textContent = b("العنوان مطلوب.", "Title is required."); return; }
      window.TT.save(t, $("#m-te", d).value).catch(() => X.toast(b("تعذّر حفظ العنوان الإنجليزي.", "Could not save the English title."), true));
      delete m._new; mut(b("تعديل وحدة: ", "Edit module: ") + t, () => { Object.assign(m, { title: t, description: $("#m-d", d).value, hidden: $("#m-h", d).checked, available_from: $("#m-av", d).value }); }); d.close(); };
  }
  /* المعاينة تقرأ من القاعدة لحظة فتحها وتعرض ما يراه المتدرب فقط: وحدات غير مخفية ودروس منشورة غير مخفية */
  async function previewDlg(cid) {
    const c = course(cid);
    if (K.B && K.B.dirty) await saveNow();
    await window.CLOUD.loadTitles().catch(() => {});
    const ids = unitIds(cid), none = { data: [] };
    const [u, o] = ids.length ? await Promise.all([X.db.from("course_units").select("*").in("course_id", ids), X.db.from("lesson_outline").select("*").in("course_id", ids).order("sort")]) : [none, none];
    if (u.error || o.error) return X.toast(b("تعذّر تحميل المعاينة.", "Could not load the preview."), true);
    const all = o.data || [], shown = all.filter((x) => x.status === "published" && !x.hidden);
    const mods = ids.map((id) => (u.data || []).find((x) => x.course_id === id)).filter((x) => x && !x.hidden).map((x) => ({ u: x, ls: shown.filter((l) => l.course_id === x.course_id) }));
    const hidden = all.length - mods.reduce((n, m) => n + m.ls.length, 0);
    const d = X.dialog('<div class="adm-dlgf wide kc-prev"></div>'); d.classList.add("wide"); const root = $(".kc-prev", d); let cur = null;
    const dur = (l) => (l.lesson_type === "file" ? (l.pages ? N(l.pages) + " " + b("صفحة", "pages") : b("ملف", "file")) : DUR.text(l, b("دقيقة", "min")));
    const isDrive = (l, r) => l.lesson_type === "file" && /^https:\/\/drive\.google\.com\/file\/d\/[\w-]{10,}/.test(r.link_url || "");
    const paint = (body) => {
      root.innerHTML = `<h3>${b("معاينة الدورة كما تظهر للمتدرب: ", "Learner preview: ")}${esc(title(c))}</h3>${hidden ? `<p class="hint">${b("لا تظهر هنا الدروس المسودة أو المخفية، وعددها: ", "Draft or hidden lessons are not shown: ")}${N(hidden)}</p>` : ""}<div class="kc-pv"><aside>${mods.map((m, mi) => `<h4>${esc(window.TT(m.u.title))}</h4><ul class="syl">${m.ls.map((l, li) => { const grp = l.lvl !== 1 && (m.ls[li + 1] || {}).lvl === 1; return `<li class="${l.lvl === 1 ? "sub" : grp || isSectionTitle(l.title) ? "grp" : ""}"><a href="#" data-pv="${mi}:${li}" ${cur === mi + ":" + li ? 'aria-current="page"' : ""}><span class="t">${esc(window.TT(l.title))}</span><small>${grp ? "" : dur(l)}</small></a></li>`; }).join("")}</ul>`).join("") || "—"}</aside>
        <article class="article">${body}</article></div><div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div>`;
      if (window.YTU) YTU.mount(d);
    };
    const open = async (key) => {
      cur = key; const [mi, li] = pos(key), l = mods[mi].ls[li];
      paint(`<p class="hint">${b("جارٍ التحميل…", "Loading…")}</p>`);
      const [r, files] = await Promise.all([X.db.from("lesson_content").select("html,video_url,link_url").eq("course_id", l.course_id).eq("lesson_idx", l.lesson_idx), window.CLOUD.lessonFiles(l.course_id, l.lesson_idx).catch(() => [])]);
      if (cur !== key) return;
      const v = (r.data && r.data[0]) || {}, link = v.link_url && /^https?:\/\//.test(v.link_url) ? v.link_url : "";
      paint(`<div class="crumbs">${dur(l)}</div><h2>${esc(window.TT(l.title))}</h2>${v.video_url ? C().videoEmbed(v.video_url) : ""}${C().cleanHtml(v.html || "")}${isDrive(l, v) ? `<p class="hint">📄 ${esc(l.title)}.pdf — ${b("يقرأه المتدرب وينزّله داخل صفحة الدرس.", "Learners read and download it inside the lesson page.")}</p>` : link ? `<p><a class="btn alt" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${b("رابط مرتبط بالدرس ↗", "Linked resource ↗")}</a></p>` : ""}${files.length ? `<h3>${b("ملفات الدرس", "Lesson files")} (${N(files.length)})</h3><ul>${files.map((x) => `<li>${esc(x.file_name)}</li>`).join("")}</ul>` : ""}`);
    };
    root.onclick = (e) => { const a = e.target.closest("[data-pv]"); if (!a) return; e.preventDefault(); open(a.dataset.pv); };
    const first = mods.findIndex((m) => m.ls.length);
    if (first >= 0) await open(first + ":0"); else paint(`<p class="hint">${b("لا يوجد درس منشور بعد.", "No published lessons yet.")}</p>`);
  }

  /* ---------- الأحداث ---------- */
  function click(e) {
    const t = e.target.closest("[data-k]"); if (!t) return false;
    const k = t.dataset.k, a = t.dataset.a; X.closeMenus();
    if (k.startsWith("x_") && window.KEX) return window.KEX.click(e, t);
    if (k.startsWith("g_") && window.KGRP) return window.KGRP.click(e, t);
    if (k === "setdiscard") X.draw();
    else if (k === "copylink") { try { navigator.clipboard.writeText(a); X.toast(b("تم نسخ الرابط.", "Link copied.")); } catch (z) { X.toast(b("تعذّر النسخ.", "Copy failed."), true); } }
    else if (k === "qsub") { K.qsub = a; X.draw(); }
    else if (k === "create") createDlg();
    else if (k === "open") { K.wc = a; K.wtab = "overview"; K.B = null; X.draw(); }
    else if (k === "settings") { K.wc = a; K.wtab = "settings"; K.ftab = "basic"; X.draw(); }
    else if (k === "back") { if (K.B && K.B.dirty) { saveNow(); } K.wc = null; K.B = null; X.draw(); }
    else if (k === "kx_new" || k === "kx_open") { (async () => { if (K.B && K.B.dirty) await saveNow(); const m = k === "kx_new" ? (K.B && K.B.modules.find((x) => x.id === a)) : null, ok = window.KEX && (await window.KEX.forUnit(K.wc, k === "kx_new" ? a : null, m ? m.title : "", k === "kx_open" ? a : null)); if (ok) { K.wtab = "quizzes"; K.qsub = "domain"; X.draw(); } })(); }
    else if (k === "wtab") { if (K.B && K.B.dirty) saveNow(); K.wtab = a; X.draw(); }
    else if (k === "preview") previewDlg(a);
    else if (["publish", "unpublish", "archive", "restore", "duplicate", "delete"].includes(k)) act(k, a);
    else if (k === "quiz") quizDlg(a);
    else if (k === "qset") quizSettingsDlg(a);
    else if (k === "ures") { const uu = K.units.find((x) => x.course_id === a); if (window.KRES && uu) window.KRES.open(a, uu.title); }
    else if (k === "addsub") { X.S.presetProgram = K.wc; X.subDlg(null); }
    else if (k === "rpf") { K.rf = a; const c = course(K.wc), ch = $("#rp-chips"), bd = $("#rp-body"); if (ch) ch.innerHTML = repChips(repRows(c)); if (bd) bd.innerHTML = repTable(c); }
    else if (k === "sreport") learnerReport(course(K.wc), a);
    else if (k === "opensub") { X.S.section = "subs"; X.S.ssel = a; X.S.stab = "overview"; X.draw(); }
    else if (k === "exportsub") { const c = course(K.wc); (window.KGRP ? window.KGRP.load(c.id) : Promise.resolve()).then(() => X.downloadCsv("learners-" + c.id + ".csv", [["trainee_no", "name", "email", "phone", "training_group", "subscription", "start", "expiry", "progress_pct", "lessons_done", "lessons_total", "last_activity", "completed"], ...studentRows(c).map((r) => [r[12], ...r.slice(0, 12)])])); }
    else if (k === "printsub") { const c = course(K.wc); (window.KGRP ? window.KGRP.load(c.id) : Promise.resolve()).then(() => printStudents(c)); }
    else if (k === "madd") mut(b("إضافة وحدة", "Add module"), () => { B().modules.push({ key: uidk(), id: null, title: "", description: "", hidden: false, available_from: "", pass_score: "", shuffle: false, open: true, lessons: [], _new: true }); }), moduleDlg(B().modules.length - 1);
    else if (k === "medit") moduleDlg(+a);
    else if (k === "mup" || k === "mdown") { const i = +a, j = k === "mup" ? i - 1 : i + 1; if (j >= 0 && j < B().modules.length) mut(b("نقل وحدة", "Move module"), () => { const mm = B().modules; [mm[i], mm[j]] = [mm[j], mm[i]]; }); }
    else if (k === "mdup") mut(b("نسخ وحدة", "Duplicate module"), () => { const m = B().modules[+a], cp = JSON.parse(JSON.stringify(m)); cp.key = uidk(); cp.id = null; cp.title += b(" (نسخة)", " (copy)"); cp.lessons.forEach((l) => { l.key = uidk(); l.ref = null; l.htmlDirty = true; l.nfiles = 0; }); B().modules.splice(+a + 1, 0, cp); });
    else if (k === "mdel") { const m = B().modules[+a]; X.confirmDlg(b("حذف الوحدة؟", "Delete module?"), esc(m.title) + b(` — تُحذف دروسها (${m.lessons.length}) من هذه الدورة. بيانات تقدّم المتدربين محفوظة.`, ` — its ${m.lessons.length} lessons are removed from this course. Learner progress data is kept.`), b("حذف", "Delete"), true).then((ok) => ok && mut(b("حذف وحدة", "Delete module"), () => { const [mm] = B().modules.splice(+a, 1); if (mm && mm.id) B().removed.push(mm.id); })); }
    else if (k === "actsvis") toggleActs(a);
    else if (k === "msub") { const [mi, sb] = a.split(":"), m = B().modules[+mi]; if (m) { MS[m.key] = sb; m.open = true; paintB(); } }
    else if (k === "ladd") { const [ms, ty] = String(a).split(":"), mi = +ms; mut(b("إضافة درس", "Add lesson"), () => { B().modules[mi].lessons.push({ key: uidk(), ref: null, title: "", mins: 0, type: ty === "file" ? "file" : "text", status: "draft", hidden: false, required: true, description: "", objectives: "", available_from: "", html: "", video_url: "", link_url: "", notes: "", htmlDirty: true, _new: true }); }); lessonDlg(mi, B().modules[mi].lessons.length - 1); }
    else if (k === "ledit") { const [mi, li] = pos(a); lessonDlg(mi, li); }
    else if (k === "lprev") { const [mi, li] = pos(a), l = B().modules[mi].lessons[li]; lessonPreview(l); }
    else if (k === "ldup") { const [mi, li] = pos(a); mut(b("نسخ درس", "Duplicate lesson"), () => { const cp = JSON.parse(JSON.stringify(B().modules[mi].lessons[li])); cp.key = uidk(); cp.ref = null; cp.htmlDirty = true; cp.nfiles = 0; cp.title += b(" (نسخة)", " (copy)"); B().modules[mi].lessons.splice(li + 1, 0, cp); }); }
    else if (k === "ladds") { const [mi, li] = pos(a); let at = li + 1; const ls = B().modules[mi].lessons; while (ls[at] && ls[at].lvl === 1) at++; mut(b("إضافة فصل", "Add chapter"), () => { ls.splice(at, 0, { key: uidk(), ref: null, title: "", mins: 0, type: "text", lvl: 1, status: "draft", hidden: false, required: true, description: "", objectives: "", available_from: "", html: "", video_url: "", link_url: "", notes: "", htmlDirty: true, _new: true }); }); lessonDlg(mi, at); }
    else if (k === "lind" || k === "lout") { const [mi, li] = pos(a); mut(k === "lind" ? b("تحويل إلى فصل فرعي", "Make chapter") : b("رفع إلى قسم", "Promote to section"), () => { B().modules[mi].lessons[li].lvl = k === "lind" ? 1 : 0; }); }
    else if (k === "lpub") { const [mi, li] = pos(a); mut(b("نشر/مسودة درس", "Toggle lesson publish"), () => { const l = B().modules[mi].lessons[li]; l.status = l.status === "published" ? "draft" : "published"; }); }
    else if (k === "lhide") { const [mi, li] = pos(a); mut(b("إخفاء/إظهار درس", "Toggle lesson visibility"), () => { const l = B().modules[mi].lessons[li]; l.hidden = !l.hidden; }); }
    else if (k === "lup" || k === "ldown") { const [mi, li] = pos(a), ms = B().modules; let to; if (k === "lup") to = li > 0 ? [mi, li - 1] : mi > 0 ? [mi - 1, ms[mi - 1].lessons.length] : null; else to = li < ms[mi].lessons.length - 1 ? [mi, li + 2] : mi < ms.length - 1 ? [mi + 1, 0] : null; if (to) mut(b("نقل درس", "Move lesson"), () => moveLesson([mi, li], to)); }
    else if (k === "ldel") { const [mi, li] = pos(a), l = B().modules[mi].lessons[li]; X.confirmDlg(b("حذف الدرس؟", "Delete lesson?"), esc(l.title) + b(" — يُحذف نصه من المنصة. يمكنك التراجع (Ctrl+Z) قبل إغلاق الصفحة.", " — its text is removed. You can undo (Ctrl+Z) before leaving the page."), b("حذف", "Delete"), true).then((ok) => ok && mut(b("حذف درس: ", "Delete lesson: ") + l.title, () => { l.htmlDirty = true; B().modules[mi].lessons.splice(li, 1); })); }
    else if (k === "durs") syncDurations(t);
    else if (k === "undo") undo(); else if (k === "redo") redo();
    else if (k === "expand") { const open = B().modules.some((m) => !m.open); B().modules.forEach((m) => (m.open = open)); paintB(); }
    else if (k === "log") { const bb = B(); X.dialog(`<div class="adm-dlgf"><h3>${b("سجل التعديلات (هذه الجلسة)", "Edit history (this session)")}</h3><ul class="adm-tl">${bb.log.map((x) => `<li><span class="dot">${ic("edit", 14)}</span><div><b>${esc(x.label)}</b></div><time>${x.t.toLocaleTimeString()}</time></li>`).join("") || `<li>${b("لا تعديلات بعد.", "No edits yet.")}</li>`}</ul><div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">${b("إغلاق", "Close")}</button></form></div></div>`); }
    else if (k === "savenow") { clearTimeout(B().timer); saveNow(); }
    else return false;
    return true;
  }
  function printStudents(c) {
    const rows = studentRows(c); if (!rows.length) return X.toast(b("لا يوجد متدربون للطباعة.", "No learners to print."), true);
    const box = document.createElement("div"); box.id = "adm-print";
    box.innerHTML = `<h1>${esc(title(c))} — ${b("قائمة المتدربين", "Learners")}</h1><p>${fmtD(new Date())} · ${N(rows.length)}</p><table><thead><tr><th>#</th><th>${b("رقم المتدرب", "Trainee no.")}</th><th>${b("الاسم", "Name")}</th><th>${b("البريد", "Email")}</th><th>${b("الهاتف", "Phone")}</th><th>${b("المجموعة", "Group")}</th><th>${b("الاشتراك", "Subscription")}</th><th>${b("الانتهاء", "Expiry")}</th><th>${b("التقدم", "Progress")}</th><th>${b("آخر نشاط", "Last activity")}</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${N(i + 1)}</td><td dir="ltr">${esc(r[12])}</td><td>${esc(r[0])}</td><td dir="ltr">${esc(r[1])}</td><td dir="ltr">${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td><td>${esc(r[6])}</td><td>${N(r[7])}%</td><td>${esc(r[10])}</td></tr>`).join("")}</tbody></table>`;
    document.body.appendChild(box); const done = () => { box.remove(); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print();
  }
  function settingsTouched(e) {
    const t = e.target; if (!t.closest || !t.closest("#kset")) return;
    const bar = $("#kset-bar"); if (bar) bar.classList.add("dirty");
    if (t.id === "f-cv") { const p = $("#kset-cover"); let u = ""; try { const x = new URL(t.value.trim()); if (/^https?:$/.test(x.protocol)) u = x.href; } catch (z) {} if (p) { p.style.backgroundImage = u ? 'url("' + u.replace(/"/g, "%22") + '")' : ""; } }
    if (t.id === "f-s") { let n = $("#f-s-n"); if (!n) { n = document.createElement("small"); n.id = "f-s-n"; t.after(n); } n.textContent = t.value.length + " / 600"; }
  }
  function input(e) {
    settingsTouched(e);
    if (window.KEX && window.KEX.input(e)) return true;
    if (window.KGRP && window.KGRP.input(e)) return true;
    if (e.target.id === "st-q") { K.sq = e.target.value; const t = $("#st-body"); if (t) t.innerHTML = stuBody(course(K.wc)); return true; }
    if (e.target.id === "k-q") { K.f.q = e.target.value; const g = $("#k-grid"); if (g) g.innerHTML = gridHtml(visible()); return true; }
    return false;
  }
  function change(e) {
    settingsTouched(e);
    if (window.KEX && window.KEX.change(e)) return true;
    if (e.target.id === "rp-sort") { K.rs = e.target.value; const bd = $("#rp-body"); if (bd) bd.innerHTML = repTable(course(K.wc)); return true; }
    if (e.target.id === "st-g" || e.target.id === "st-s") { K[e.target.id === "st-g" ? "sg" : "ss"] = e.target.value; const t = $("#st-body"); if (t) t.innerHTML = stuBody(course(K.wc)); return true; }
    const m = { "k-st": "st", "k-cat": "cat", "k-cfrom": "cfrom", "k-ufrom": "ufrom", "k-sort": "sort" }[e.target.id];
    if (m) { K.f[m] = e.target.value; const g = $("#k-grid"); if (g) g.innerHTML = gridHtml(visible()); return true; }
    return false;
  }
  function submit(e) {
    if (e.target.id === "xexf" && window.KEX) { window.KEX.submit(e); return true; }
    if (e.target.id !== "kset") return false; e.preventDefault();
    const c = course(K.wc), err = $("#ks-err"); err.textContent = ""; const f = readForm(e.target);
    if (!(f.title_ar || "").trim()) { err.textContent = b("اسم الدورة مطلوب.", "Course name is required."); return true; }
    X.rpc("admin_update_course", { p_id: c.id, p: f }).then(async () => { await X.reload(); X.draw(); X.toast(b("تم حفظ الإعدادات.", "Settings saved.")); }).catch((x) => (err.textContent = errText(x)));
    return true;
  }
  function tabClick(e) { const t = e.target.closest("[data-ft]"); if (!t || !t.closest("#kset")) return false; K.ftab = t.dataset.ft; $$("#kset [data-ft]").forEach((x) => x.classList.toggle("on", x === t)); $$("#kset .kc-pane").forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.ft)); return true; }

  /* السحب والإفلات: يُحفظ الترتيب الجديد في قاعدة البيانات عبر الحفظ التلقائي */
  function bind(view) {
    if (K.bound) return; K.bound = true;
    view.addEventListener("dragstart", (e) => { const g = e.target.closest("[data-kdrag]"); if (!g || !K.B) return; K.drag = g.dataset.kdrag; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", K.drag); } catch (x) {} g.closest(".b-lesson,.b-mod")?.classList.add("dragging"); });
    view.addEventListener("dragstart", (e) => { const g = e.target.closest("[data-kcdrag]"); if (!g || K.B) return; if (K.f.q.trim() || K.f.st !== "all" || K.f.cat !== "all") { e.preventDefault(); X.toast(b("أزل البحث والتصفية أولًا لإعادة الترتيب.", "Clear search and filters to reorder."), true); return; } K.cdrag = g.dataset.kcdrag; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", K.cdrag); } catch (x) {} g.classList.add("dragging"); });
    view.addEventListener("dragover", (e) => { if (!K.cdrag) return; const t = e.target.closest("[data-kcdrag]"); if (!t || t.dataset.kcdrag === K.cdrag) return; e.preventDefault(); $$(".drop-before,.drop-after").forEach((x) => x.classList.remove("drop-before", "drop-after")); const r = t.getBoundingClientRect(), rtl = getComputedStyle(t).direction === "rtl", after = rtl ? e.clientX < r.left + r.width / 2 : e.clientX > r.left + r.width / 2; t.classList.add(after ? "drop-after" : "drop-before"); });
    view.addEventListener("drop", async (e) => { if (!K.cdrag) return; const t = e.target.closest("[data-kcdrag]"); if (!t) return; e.preventDefault(); const from = K.cdrag, to = t.dataset.kcdrag, after = t.classList.contains("drop-after"); K.cdrag = null; $$(".dragging,.drop-before,.drop-after").forEach((x) => x.classList.remove("dragging", "drop-before", "drop-after")); if (from === to) return; await reorderCourses(from, to, after); });
    view.addEventListener("dragend", () => { K.cdrag = null; $$(".dragging,.drop-before,.drop-after").forEach((x) => x.classList.remove("dragging", "drop-before", "drop-after")); });
    view.addEventListener("dragend", () => { K.drag = null; $$(".dragging,.drop-before,.drop-after,.drop-in").forEach((x) => x.classList.remove("dragging", "drop-before", "drop-after", "drop-in")); });
    view.addEventListener("dragover", (e) => {
      if (!K.drag) return; const t = e.target.closest("[data-kdrop]"); if (!t) return; const [kind] = K.drag.split(":"), tk = t.dataset.kdrop.split(":")[0];
      if (!((kind === "l" && (tk === "l" || tk === "m")) || (kind === "m" && tk === "m"))) return;
      e.preventDefault(); $$(".drop-before,.drop-after,.drop-in").forEach((x) => x.classList.remove("drop-before", "drop-after", "drop-in"));
      if (tk === "m" && kind === "l") t.classList.add("drop-in"); else { const r = t.getBoundingClientRect(); t.classList.add(e.clientY < r.top + r.height / 2 ? "drop-before" : "drop-after"); }
    });
    view.addEventListener("drop", (e) => {
      if (!K.drag) return; const t = e.target.closest("[data-kdrop]"); if (!t) return; e.preventDefault();
      const f = K.drag.split(":"), tg = t.dataset.kdrop.split(":"), r = t.getBoundingClientRect(), after = e.clientY >= r.top + r.height / 2; K.drag = null;
      if (f[0] === "m" && tg[0] === "m") { const from = +f[1]; let to = +tg[1] + (after ? 1 : 0); if (from === to || from + 1 === to) return; mut(b("إعادة ترتيب الوحدات", "Reorder modules"), () => { const mm = B().modules, x = mm.splice(from, 1)[0]; if (from < to) to--; mm.splice(to, 0, x); }); }
      else if (f[0] === "l" && tg[0] === "l") mut(b("نقل/ترتيب درس", "Move/reorder lesson"), () => moveLesson([+f[1], +f[2]], [+tg[1], +tg[2] + (after ? 1 : 0)]));
      else if (f[0] === "l" && tg[0] === "m") mut(b("نقل درس إلى وحدة", "Move lesson to module"), () => moveLesson([+f[1], +f[2]], [+tg[1], B().modules[+tg[1]].lessons.length]));
    });
    view.addEventListener("toggle", (e) => { const d = e.target; if (d.matches && d.matches(".b-mod") && K.B) { const m = K.B.modules.find((x) => x.key === d.dataset.mk); if (m) m.open = d.open; } }, true);
    document.addEventListener("keydown", (e) => {
      if (!K.wc || !CTABS.includes(K.wtab) || !K.B || document.querySelector("dialog[open]")) return;
      const el = document.activeElement; if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
      if (mod && key === "z" && !e.shiftKey) { e.preventDefault(); undo(); } else if (mod && ((key === "z" && e.shiftKey) || key === "y")) { e.preventDefault(); redo(); }
    });
    window.addEventListener("beforeunload", (e) => { if (K.B && K.B.dirty) { e.preventDefault(); e.returnValue = ""; } });
    window.addEventListener("online", () => { if (K.B && K.B.dirty) saveNow(); });
  }

  function checkEnroll(pid) {
    const c = course(pid); if (!c) return "";
    if (c.status === "archived") return b("الدورة مؤرشفة ولا تقبل تسجيلًا جديدًا.", "This course is archived and does not accept new enrollment.");
    if (!c.reg_open) return b("التسجيل مغلق لهذه الدورة (غيّره من إعدادات الدورة).", "Registration is closed for this course (change it in course settings).");
    if (c.max_students && new Set(subsOf(pid).map((s) => s.user_id)).size >= c.max_students) return b("بلغت الدورة الحد الأقصى للمتدربين.", "The course reached its maximum number of learners.");
    if (!c.allow_late && c.starts_at && new Date(c.starts_at) < new Date()) return b("التسجيل بعد بداية الدورة غير مسموح.", "Enrollment after the start date is not allowed.");
    return "";
  }

  window.KADM = {
    init(ctx, view) { X = ctx; X.unitsOf = unitsOf; if (window.KEX) window.KEX.init(X); if (window.KRES) window.KRES.init(X); if (window.KGRP) window.KGRP.init(X); if (window.KSP) window.KSP.init(X); bind(view); },
    load, list: adapter, titleOf: (id) => { const c = course(id); return c ? title(c) : id; }, courseOf: course, checkEnroll,
    view: () => (K.wc ? workspaceView() : listView()), count: () => K.courses.length,
    crumbs: () => { if (!K.wc) return []; const c = course(K.wc), a = [{ l: c ? title(c) : K.wc, go: "k:ws" }]; if (K.wtab !== "overview") { const t = WTABS.find((x) => x[0] === K.wtab); a.push({ l: t ? b(t[1], t[2]) : K.wtab, go: "k:tab" }); } if (K.wtab === "quizzes" && window.KEX) a.push(...window.KEX.crumbs()); return a; },
    go: (code) => { if (code === "k:ws") { if (K.B && K.B.dirty) saveNow(); K.wtab = "overview"; } else if (code === "k:tab") { if (window.KEX) window.KEX.goto("home", null); } else if (code === "x:sub") { if (window.KEX) window.KEX.goto(window.KEX.getSub(), null); } X.draw(); },
    click, input, change, submit, tabClick, active: () => K.wc, resetWorkspace: () => { K.wc = null; K.B = null; }
  };
})();
