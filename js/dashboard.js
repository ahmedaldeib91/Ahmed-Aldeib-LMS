/* لوحة المتدرب: دوراتي والتقدم، اختباراتي ونتائجي، شهاداتي وإحصاءاتي، الملف الشخصي والاشتراكات.
   كل البيانات من حساب المتدرب نفسه (سياسات RLS + دوال الخادم)؛ لا شيء مصطنع. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const HM = (h) => { const m = Math.round((+h || 0) * 60), H = Math.floor(m / 60), r = m % 60; return [H ? N(H) + " ساعة" : "", r || !H ? N(r) + " دقيقة" : ""].filter(Boolean).join(" و"); };
  const ic = (n, s) => (window.ic ? window.ic(n, s) : "");
  const C = () => window.CLOUD, L = () => window.LMS;
  const fmt = (d) => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? "—" : x.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }); };
  const TABS = [["courses", "دوراتي", "book"], ["profile", "الملف والاشتراكات", "user"], ["links", "روابط تهمك 🔗", "globe"]];
  const SUBST = { active: ["فعّال", "ss-active"], pending: ["قيد الانتظار", "ss-pending"], expired: ["منتهٍ", "ss-expired"], cancelled: ["ملغى", "ss-cancelled"] };
  let tab = "courses";

  const unitsOf = (p) => (p ? p.courses.map((id) => L().course(id)).filter(Boolean) : []);
  const leaves = (u) => u.lessons.filter((l) => !l.group);
  const progOf = (units) => {
    let total = 0, done = 0;
    units.forEach((u) => { const d = L().doneSet(u.id), lf = leaves(u); total += lf.length + (u.quiz.length ? 1 : 0); done += lf.filter((l) => d.has(l.idx)).length + (u.quiz.length && L().S.quiz[u.id] && L().S.quiz[u.id].passed ? 1 : 0); });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  };
  const nextOf = (units) => {
    for (const u of units) { const d = L().doneSet(u.id), l = leaves(u).find((x) => !d.has(x.idx)); if (l) return { href: "#/lesson/" + u.id + "/" + l.idx, label: L().doneSet(u.id).size || units.indexOf(u) ? "تابع من حيث توقفت" : "ابدأ التعلم", title: u.title + " · " + l.title }; }
    return null;
  };
  const subState = (s) => { if (s.status === "active" && s.expires_at && new Date(s.expires_at) < new Date()) return "expired"; return s.status; };
  const daysLeft = (s) => { if (!s.expires_at) return null; const a = new Date(s.expires_at), z = new Date(); return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(z.getFullYear(), z.getMonth(), z.getDate())) / 864e5); }; /* فرق أيام التقويم */

  async function fetchData(D) {
    const c = C(); D.subs = []; D.ctr = []; D.exams = []; D.attempts = []; D.attemptsLoaded = false; D.err = ""; D.groups = {};
    if (!c || !c.enabled || !c.user) { D.loaded = true; return; }
    try {
      const { data, error } = await c.client.from("subscriptions").select("id,program_id,plan,status,scope,starts_at,expires_at,created_at").eq("user_id", c.user.id).order("created_at", { ascending: false });
      if (error) throw error; D.subs = data || [];
      /* جروبات المتابعة: الروابط في القاعدة فقط (المستودع عام)، ولا يعيدها الخادم إلا للمشترك */
      try { const g = await c.client.from("program_groups").select("program_id,url"); (g.data || []).forEach((r) => (D.groups[r.program_id] = r.url)); } catch (e4) { /* غير متاحة */ }
      { const t = await c.client.from("course_trainees").select("program_id,trainee_no").eq("user_id", c.user.id); D.ctr = t.data || []; }
      const ids = [...new Set(D.subs.filter((s) => subState(s) === "active").map((s) => s.program_id))];
      /* المساعد الذكي: الإتاحة يقرّرها الخادم فقط (مشترك بالدورة كاملة أو الاختبارات فقط + مساعد مفعّل بتعليمات منشورة) */
      D.ai = {};
      await Promise.all(ids.map(async (pid) => { try { const { data: st, error: se } = await c.client.rpc("ai_course_assistant_status", { p_course: pid }); if (!se && st && st.available) D.ai[pid] = st; } catch (e3) { /* غير متاح */ } }));
      await Promise.all(ids.map(async (pid) => { const { data: ex } = await c.client.rpc("exams_for_course", { p_course: pid }); (ex || []).forEach((e) => D.exams.push({ ...e, program_id: pid })); try { const { data: at } = await c.client.rpc("my_exam_attempts", { p_course: pid }); (at || []).forEach((x) => D.attempts.push({ ...x, program_id: pid })); } catch (e2) {} }));
    } catch (e) { D.err = "تعذّر تحميل بياناتك الآن. حدّث الصفحة وحاول مجددًا."; }
    try { const cr = await c.client.from("certificates").select("course_id,serial,status,pdf_path").eq("user_id", c.user.id); D.certs = cr.data || []; } catch (e) { D.certs = []; }
    D.loaded = true; D.attemptsLoaded = true;
  }

  /* محتوى الدورة على بطاقتها: الدروس والمدة من الكتالوج الظاهر للمتدرب (مجموع مدد الدروس دون الملفات وعناوين الأقسام)،
     وباقي الأعداد من course_card_stats. ما لا نعرفه لا نعرضه. */
  const durText = (sec, en) => { const m = Math.round(sec / 60), h = Math.floor(m / 60), r = m % 60; return en ? (h ? N(h) + " h" + (r ? " " + N(r) + " min" : "") : N(m) + " min") : [h ? N(h) + " ساعة" : "", r || !h ? N(r) + " دقيقة" : ""].filter(Boolean).join(" و"); };
  function courseStats(p, o) {
    if (!p) return "";
    const ls = unitsOf(p).flatMap(leaves), x = p.cardStats || {};
    /* المدة تشمل أيضًا فيديو عنوان القسم (group) إن كانت له مدة مقيسة */
    const sec = unitsOf(p).flatMap((u) => u.lessons).filter((l) => l.type !== "file" && (!l.group || (window.DUR && window.DUR.secsOf(l)))).reduce((a, l) => a + (window.DUR ? window.DUR.lenOf(l) : (+l.mins || 0) * 60), 0);
    let items = [["play", "درس", ls.length], ["clipboard", "سؤال", x.questions], ["layers", "بطاقة تعلّم", x.flashcards], ["file", "ملف", x.files], ["compass", "خريطة ذهنية", x.mindmaps], ["calendar", "مدة الدورة", sec, durText]];
    const EN = { "درس": "Lessons", "سؤال": "Questions", "بطاقة تعلّم": "Flashcards", "ملف": "Files", "خريطة ذهنية": "Mind maps", "مدة الدورة": "Duration" };
    if (o.examsOnly) items = items.filter((i) => i[1] === "سؤال");
    items = items.filter((i) => i[2] != null && ((o.zeros && i[0] !== "calendar") || i[2] > 0)); /* المدة صفر لا تُعرض */
    if (!items.length) return "";
    return '<ul class="dc-cst" aria-label="' + (o.en ? "Course content" : "محتوى الدورة") + '">' + items.map((i) => "<li>" + ic(i[0], 18) + "<b>" + (i[3] ? i[3](i[2], o.en) : N(i[2])) + "</b><small>" + (o.en ? EN[i[1]] : i[1]) + "</small></li>").join("") + "</ul>";
  }

  /* ---------- الأقسام ---------- */
  function otherPrograms(D) {
    const mine = new Set(D.subs.filter((s) => subState(s) === "active").map((s) => s.program_id)), list = window.PROGRAMS.filter((p) => !mine.has(p.id));
    if (!list.length) return "";
    const wa = (window.SITE_CFG && window.SITE_CFG.social && window.SITE_CFG.social.whatsapp) || "";
    return `<h3 class="db-h">دورات أخرى تقدّمها المنصة</h3><p class="db-muted">استعرض برامجنا التدريبية، وتواصل معنا للاشتراك في أي منها.</p><div class="db-grid">${list.map((p) => `<article class="db-card db-promo"><div class="db-card-top" ${p.cover ? `style="background-image:linear-gradient(180deg,rgba(5,11,26,.1),rgba(5,11,26,.7)),url('${esc(p.cover)}')"` : ""}>${p.badge ? `<img class="db-badge" src="${esc(p.badge)}" alt="" loading="lazy">` : `<span class="db-glyph">${ic("book", 34)}</span>`}<span class="db-code">${esc(p.code)}</span>${p.soon ? `<span class="db-soon">قريبًا</span>` : ""}</div>
      <div class="db-card-b"><h3>${esc(p.name.ar)}</h3><p class="db-desc">${esc(p.desc && p.desc.ar ? p.desc.ar : "")}</p>${courseStats(p, { zeros: false }) || `<ul class="db-mini">${p.hours ? `<li>${ic("calendar", 15)} ${HM(p.hours)}</li>` : ""}${p.courses.length ? `<li>${ic("layers", 15)} ${N(p.courses.length)} وحدات</li>` : ""}</ul>`}
        <div class="db-act"><a class="btn alt" href="#/program/${esc(p.id)}">التفاصيل</a>${wa ? `<a class="btn amber" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${p.soon ? "أبدِ اهتمامك" : "اشترك الآن"}</a>` : ""}</div></div></article>`).join("")}</div>`;
  }
  function coursesTab(D) {
    return ownCourses(D) + otherPrograms(D);
  }
  /* لون مميز لكل دورة (نفس لون إطار شهادتها) حتى لا تختلط الدورات على من اشترك في أكثر من دورة */
  const colorOf = (pid) => (window.COURSE_COLOR ? window.COURSE_COLOR.of(pid) : "#1457d6");
  const pkgOf = (s) => (s.scope === "exams" ? { ex: true, label: "📝 اختبارات فقط", sub: "اختبارات المجالات والاختبارات الشاملة واختبر أخطاءك، دون الدروس." } : { ex: false, label: "📚 دورة كاملة", sub: "الدروس + الاختبارات + الشهادة." });
  /* اختبارات دورة واحدة: اختبر أخطاءك، اختبارات المجالات، والاختبارات الشاملة (تُفتح بعد اجتياز كل المجالات) */
  function courseExams(D, pid) {
    const es = D.exams.filter((e) => e.program_id === pid), dom = es.filter((e) => e.kind === "domain"), full = es.filter((e) => e.kind === "full"), mis = es.filter((e) => e.kind === "mistakes");
    if (!es.length) return '<p class="db-muted">لا توجد اختبارات منشورة في هذه الدورة حاليًا.</p>';
    const dp = (es[0] || {}).domain_passed || 0, dt = (es[0] || {}).domain_total || dom.length, lockedFull = full.some((e) => e.locked);
    const att = (D.attempts || []).filter((a) => a.program_id === pid);
    const tabs = [["domain", "اختبارات المجالات", dom.length], ["full", "الاختبارات الشاملة", full.length], ["mist", "اختبر أخطاءك", mis.reduce((n, e) => n + (e.question_count || 0), 0)], ["res", "النتائج", att.length]];
    let cur = D.exTab || "domain"; if (!tabs.some((t) => t[0] === cur)) cur = "domain";
    const bar = '<div class="dc-xtabs" role="tablist" aria-label="أقسام الاختبارات">' + tabs.map((t) => '<button type="button" role="tab" aria-selected="' + (t[0] === cur) + '" class="dc-xtab ' + (t[0] === cur ? "on" : "") + '" data-xt="' + t[0] + '">' + t[1] + ' <small>' + N(t[2]) + '</small></button>').join("") + "</div>";
    const list = (arr, empty) => (arr.length ? '<div class="db-rows">' + arr.map(examCard).join("") + "</div>" : '<div class="db-empty sm"><p>' + empty + "</p></div>");
    let body = "";
    if (cur === "domain") body = '<p class="db-muted dc-xnote">اجتزت <b>' + N(dp) + "</b> من <b>" + N(dt) + "</b> من اختبارات المجالات.</p>" + (dom.length ? '<div class="db-rows">' + groupedCards(D, dom) + "</div>" : list(dom, "لا توجد اختبارات مجالات في هذه الدورة بعد."));
    else if (cur === "full") body = (lockedFull ? '<div class="db-lockbox">🔒 تُفتح الاختبارات الشاملة بعد اجتياز <b>كل اختبارات المجالات</b> بدرجة النجاح (أنجزت ' + N(dp) + " من " + N(dt) + ').<div class="bar-p"><i style="width:' + (dt ? Math.round((dp / dt) * 100) : 0) + '%"></i></div></div>' : "") + list(full, "لا توجد اختبارات شاملة في هذه الدورة بعد.");
    else if (cur === "mist") body = '<p class="db-muted dc-xnote">كل الأسئلة التي أخطأت فيها في اختبارات هذه الدورة تُجمع هنا. أجب عنها صحيحًا لتخرج من القائمة.</p>' + list(mis, "لا أخطاء للمراجعة الآن. ستظهر هنا الأسئلة التي تخطئ فيها.");
    else body = resultsHtml(D, pid, es, att);
    return bar + '<div class="dc-xbody">' + body + "</div>";
  }
  /* النتائج: بطاقة مفصولة لكل اختبار فيها أفضل نتيجة وجدول محاولاته (التاريخ والدرجة والنسبة والحالة والمراجعة) */
  function resultsHtml(D, pid, es, att) {
    if (!D.attemptsLoaded) return '<p class="db-muted" aria-busy="true">جارٍ تحميل نتائجك…</p>';
    if (!es.length) return '<div class="db-empty sm"><p>لا توجد اختبارات في هذه الدورة بعد.</p></div>';
    const kind = { full: "شامل", domain: "مجال", mistakes: "أخطائي" }, by = new Map();
    att.forEach((a) => { if (!by.has(a.exam_id)) by.set(a.exam_id, []); by.get(a.exam_id).push(a); });
    const dt = (d) => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? "—" : x.toLocaleString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
    const dur = (a) => { if (!a.started_at || !a.submitted_at) return "—"; const m = Math.max(1, Math.round((new Date(a.submitted_at) - new Date(a.started_at)) / 60000)); return N(m) + " د"; };
    const order = { domain: 0, full: 1, mistakes: 2 }, rank = (e) => (order[e.kind] == null ? 3 : order[e.kind]);
    const ids = es.slice().sort((a, b) => rank(a) - rank(b)).map((e) => e.id); [...by.keys()].forEach((k) => { if (!ids.includes(k)) ids.push(k); });
    return '<div class="dc-xlist">' + ids.map((id) => {
      const arr = by.get(id) || [], e = es.find((x) => x.id === id);
      if (!arr.length) return '<article class="db-ex dc-resx"><div class="db-ex-h"><span class="db-pill ' + (e.kind === "mistakes" ? "mist" : "") + '">' + (kind[e.kind] || esc(e.kind)) + '</span><small class="db-muted">لم يختبر بعد</small></div><h4>' + esc(e.title) + '</h4><ul class="db-mini"><li>' + N(e.question_count) + ' سؤال</li><li>النجاح ' + N(+e.pass_pct || 70) + '٪</li></ul><p class="db-muted">الحالة: <b>لم يختبر بعد</b> — لا توجد تسليمات.</p></article>';
      const first = arr[0], best = Math.max(...arr.map((a) => +a.pct || 0)), pass = +(first.pass_pct != null ? first.pass_pct : (e && e.pass_pct) || 70), ok = best >= pass;
      const rows = arr.map((a, i) => '<tr><td data-l="المحاولة">' + N(arr.length - i) + '</td><td data-l="التسليم">' + dt(a.submitted_at || a.started_at) + '</td><td data-l="الدرجة">' + N(Math.round(+a.score || 0)) + " / " + N(Math.round(+a.max_score || 0)) + '</td><td data-l="النسبة"><b>' + N(Math.round(+a.pct || 0)) + '٪</b></td><td data-l="الإجابات">' + N(a.answered || 0) + " / " + N(a.q_count || 0) + '</td><td data-l="المدة">' + dur(a) + '</td><td data-l="الحالة"><span class="dc-res ' + (a.passed ? "ok" : "no") + '">' + (a.status === "expired" ? "انتهى الوقت · " : "") + (a.passed ? "ناجح" : "لم ينجح") + '</span></td><td>' + (a.can_review ? '<a class="btn alt sm" href="#/exam/' + esc(id) + "/review/" + esc(a.id) + '">مراجعة</a>' : '<small class="db-muted">—</small>') + "</td></tr>").join("");
      return '<article class="db-ex dc-resx"><div class="db-ex-h"><span class="db-pill ' + (first.kind === "mistakes" ? "mist" : "") + '">' + (kind[first.kind] || esc(first.kind)) + '</span><small class="' + (ok ? "db-okc" : "db-warn") + '">' + (ok ? "✓ ناجح" : "لم ينجح") + '</small></div><h4>' + esc(first.exam_title || (e && e.title) || "") + '</h4>'
        + '<ul class="db-mini"><li>أفضل نتيجة <b>' + N(Math.round(best)) + '٪</b></li><li>النجاح ' + N(pass) + '٪</li><li>' + N(arr.length) + ' تسليم</li></ul><div class="dc-rtw"><table class="dc-rt"><thead><tr><th>المحاولة</th><th>التسليم</th><th>الدرجة</th><th>النسبة</th><th>الإجابات</th><th>المدة</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div></article>";
    }).join("") + "</div>";
  }
  /* سياق دورة واحدة لكل البطاقات والصفحات الفرعية */
  function ctx(D, pid) {
    const subs = D.subs.filter((x) => subState(x) === "active"), s = subs.find((x) => x.program_id === pid); if (!s) return null;
    const p = window.PROGRAMS.find((x) => x.id === pid), units = unitsOf(p), pr = progOf(units), nx = nextOf(units), dl = daysLeft(s), pk = pkgOf(s), color = colorOf(pid);
    const cmap = {}; (D.certs || []).forEach((x) => (cmap[x.course_id] = x));
    const es = D.exams.filter((e) => e.program_id === pid), dom = es.filter((e) => e.kind === "domain"), full = es.filter((e) => e.kind === "full"), mis = es.filter((e) => e.kind === "mistakes");
    const attempts = es.reduce((a2, e) => a2 + (+e.attempts_used || 0), 0), eb = es.filter((e) => e.best_pct != null).map((e) => +e.best_pct), eavg = eb.length ? Math.round(eb.reduce((a2, x) => a2 + x, 0) / eb.length) : null;
    const lessonsDone = units.reduce((a2, u) => a2 + leaves(u).filter((l) => L().doneSet(u.id).has(l.idx)).length, 0), lessonsAll = units.reduce((a2, u) => a2 + leaves(u).length, 0), mins = units.reduce((a2, u) => a2 + leaves(u).filter((l) => L().doneSet(u.id).has(l.idx)).reduce((m, l) => m + (+l.mins || 0), 0), 0);
    const dp = (es[0] || {}).domain_passed || 0, dt = (es[0] || {}).domain_total || dom.length, lockedFull = full.some((x) => x.locked);
    const exReq = [...dom, ...full], exDone = exReq.filter((e) => e.best_pct != null && +e.best_pct >= (+e.pass_pct || 70)).length, exTot = exReq.length, exReady = exTot > 0 && exDone === exTot;
    return { exDone, exTot, exReady, ready: pk.ex ? exReady : !pk.ex && pr.total > 0 && pr.done === pr.total, s, p, pid, units, pr, nx, dl, pk, color, cmap, es, dom, full, mis, attempts, eavg, lessonsDone, lessonsAll, mins, dp, dt, lockedFull, done: !pk.ex && pr.total > 0 && pr.done === pr.total, name: p ? p.name.ar : pid, cert: cmap[pid], hasCert: !!(cmap[pid] && cmap[pid].status === "valid") };
  }
  const AI_IMG = '<img src="assets/ai-assistant.webp" alt="" width="40" height="40" decoding="async">';
  const AI_SVG = '<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
  /* بطاقة المساعد الذكي: أيقونة متدرجة + سطر وصف + نقطتان + زر دعوة (التنسيق في css/ai-chat.css). النص من الخادم يُهرَّب، واللغة من #view */
  const AI_DECO = '<svg class="aic-deco" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
  const AI_TICK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';
  const aiCard = (c, ai) => {
    const v = document.getElementById("view"), en = !!v && String(v.getAttribute("lang") || "ar").toLowerCase().indexOf("en") === 0, b2 = (ar, e) => (en ? e : ar);
    return `<a class="dc-card dc-sum aic-card" href="#/dashboard/c/${esc(c.pid)}/ai">${AI_DECO}<h4 class="dc-ct"><span class="aic-cardav">${AI_IMG}</span> ${b2("المساعد الذكي", "AI Assistant")}<small class="aic-pill">AI</small></h4>
      <p class="aic-cardp"><b>${esc(ai.name || b2("مساعد الدورة", "Course assistant"))}</b> — ${b2("اسأل عن أي مفهوم في مادة هذه الدورة، والإجابات مدعومة بمصادرها.", "Ask about any concept in this course's material; every answer comes with its sources.")}</p>
      <ul class="aic-cardm"><li>${AI_TICK}${b2("إجابات من مادة الدورة", "Answers from the course")}</li><li>${AI_TICK}${b2("ذكر المصادر", "Cited sources")}</li></ul>
      <div class="dc-go">${b2("افتح المساعد", "Open the assistant")} <span aria-hidden="true">${en ? "→" : "←"}</span></div></a>`;
  };
  const stat = (n, l, i) => `<div class="db-stat"><span>${ic(i, 20)}</span><b>${n}</b><small>${l}</small></div>`;
  const lessonHref = (c) => { if (c.nx && !c.done) return c.nx.href; const u = c.units.find((x) => leaves(x).length); return u ? "#/lesson/" + u.id + "/" + leaves(u)[0].idx : "#/dashboard/c/" + c.pid; };
  /* أيقونات البطاقات (رسوم أصلية) بإطار أيقونة المساعد الذكي نفسه */
  const ART = {
    guide: '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="25" fill="#E8F1FF" stroke="#0B1B3A" stroke-width="2"/><circle cx="32" cy="32" r="18" fill="#fff" stroke="#9DBDF2" stroke-width="2"/><path d="M42 22l-6 14-14 6 6-14z" fill="#1F7BFF" stroke="#0B1B3A" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="32" r="3.5" fill="#D5A64A"/></svg>',
    plan: '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false"><path d="M8 16l15-6 18 6 15-6v38l-15 6-18-6-15 6z" fill="#E8F1FF" stroke="#0B1B3A" stroke-width="2" stroke-linejoin="round"/><path d="M23 10v38M41 16v38" stroke="#9DBDF2" stroke-width="2"/><path d="M15 45c4-9 12-3 17-11s9-6 13-9" fill="none" stroke="#1F7BFF" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 6"/><circle cx="15" cy="45" r="4" fill="#16A34A"/><path d="M46 11c5 0 9 4 9 9 0 6-9 15-9 15s-9-9-9-15c0-5 4-9 9-9z" fill="#D5A64A" stroke="#0B1B3A" stroke-width="2"/><circle cx="46" cy="20" r="3.5" fill="#fff"/></svg>',
    content: '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false"><path d="M6 17c9-4 18-3 26 3v34c-8-6-17-7-26-3z" fill="#fff" stroke="#0B1B3A" stroke-width="2" stroke-linejoin="round"/><path d="M58 17c-9-4-18-3-26 3v34c8-6 17-7 26-3z" fill="#E8F1FF" stroke="#0B1B3A" stroke-width="2" stroke-linejoin="round"/><path d="M12 25c5-1 10 0 14 2M12 32c5-1 10 0 14 2M12 39c5-1 10 0 14 2" stroke="#9DBDF2" stroke-width="2.5" stroke-linecap="round" fill="none"/><circle cx="45" cy="33" r="10" fill="#1F7BFF"/><path d="M42 28l9 5-9 5z" fill="#fff"/><path d="M28 8h8v16l-4-4-4 4z" fill="#D5A64A"/></svg>',
    results: '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false"><rect x="11" y="9" width="42" height="50" rx="6" fill="#fff" stroke="#0B1B3A" stroke-width="2"/><rect x="23" y="5" width="18" height="10" rx="4" fill="#D5A64A" stroke="#0B1B3A" stroke-width="2"/><path d="M18 47h28" stroke="#0B1B3A" stroke-width="2" stroke-linecap="round"/><rect x="20" y="35" width="6" height="12" rx="1.5" fill="#9DBDF2"/><rect x="29" y="28" width="6" height="19" rx="1.5" fill="#1F7BFF"/><rect x="38" y="21" width="6" height="26" rx="1.5" fill="#0B1B3A"/><circle cx="49" cy="49" r="10" fill="#16A34A" stroke="#fff" stroke-width="2"/><path d="M44 49l4 4 6-7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cert: '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false"><rect x="6" y="11" width="52" height="38" rx="5" fill="#FFF8E8" stroke="#0B1B3A" stroke-width="2"/><rect x="11" y="16" width="42" height="28" rx="2" fill="none" stroke="#D5A64A" stroke-width="1.6"/><path d="M19 24h26M22 30h20" stroke="#0B1B3A" stroke-width="2.6" stroke-linecap="round"/><path d="M17 37h14" stroke="#9DBDF2" stroke-width="2.4" stroke-linecap="round"/><path d="M40 45l-4 15 8-4 8 4-4-15z" fill="#1F7BFF"/><circle cx="44" cy="42" r="10" fill="#D5A64A" stroke="#fff" stroke-width="2"/><path d="M44 36l1.8 3.7 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" fill="#fff"/></svg>'
  };
  /* تفاصيل البطاقة: سطر رئيسي ثم نقاط بعلامة صح */
  const det = (lead, ticks, extra) => `<p class="dc-lead">${lead}</p>${extra || ""}<ul class="dc-ticks">${ticks.filter(Boolean).map((t) => `<li>${AI_TICK}${t}</li>`).join("")}</ul>`;
  const sumCard = (c, sec, title, body, foot) => `<a class="dc-card dc-sum" href="#/dashboard/c/${esc(c.pid)}/${sec}"><h4 class="dc-ct"><span class="dc-art">${ART[sec]}</span> ${title}</h4>${body}<div class="dc-go">${foot} <span aria-hidden="true">${"←"}</span></div></a>`;
  /* «دوراتي»: كل دورة في صف أفقي بأرقام محتواها؛ النقر يفتح صفحة الدورة المستقلة (#/dashboard/c/<id>) */
  function ownCourses(D) {
    const subs = D.subs.filter((s) => subState(s) === "active");
    if (!subs.length) return `<div class="db-empty">${ic("book", 40)}<h3>${C() && C().user ? "لا توجد دورات فعّالة بعد" : "سجّل الدخول لعرض دوراتك"}</h3><p>${C() && C().user ? "بعد تفعيل اشتراكك في أحد البرامج ستظهر دورته هنا مع تقدمك." : "ستظهر دوراتك واشتراكاتك بعد تسجيل الدخول."}</p><a class="btn amber" href="#/programs">تصفّح البرامج</a></div>`;
    const rows = subs.map((s) => {
      const p = window.PROGRAMS.find((x) => x.id === s.program_id), pk = pkgOf(s), dl = daysLeft(s);
      return `<li><a class="dc-row" href="#/dashboard/c/${esc(s.program_id)}" style="--cc:${colorOf(s.program_id)}"><div class="dc-row-h">${p && p.badge ? `<img class="dc-badge" src="${esc(p.badge)}" alt="" loading="lazy">` : ""}<div><span class="dc-code">${esc(p ? p.code : s.program_id)}</span><b>${esc(p ? p.name.ar : s.program_id)}</b><p><span class="dc-pk ${pk.ex ? "ex" : ""}">${pk.label}</span><small>${s.expires_at ? (dl > 0 ? "متبقٍ " + N(dl) + " يوم" : "ينتهي اليوم") : "اشتراك مفتوح"}</small></p></div></div>${courseStats(p, { zeros: true, examsOnly: pk.ex })}<span class="dc-row-go">افتح الدورة <span aria-hidden="true">←</span></span></a></li>`;
    }).join("");
    return `<h3 class="db-h">اشتراكاتي <small class="db-sub">${N(subs.length)} ${subs.length > 1 ? "دورات — اختر الدورة لفتح محتواها" : "دورة"}</small></h3><ul class="dc-list">${rows}</ul>`;
  }
  /* بطاقة جروب واتساب لمتابعة متدربي الدورة (الأيقونة assets/groups/<الدورة>.webp) */
  const ICONS_WA = ["pmp", "capm", "rmp", "acp", "pmicp", "pmocp"];
  function groupCard(c, url) {
    if (!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]/.test(url || "")) return "";
    const code = String(c.p ? c.p.code : c.pid).replace(/[®™]/g, "");
    return `<div class="wa-grp">${ICONS_WA.includes(c.pid) ? `<img src="assets/groups/${c.pid}.webp" alt="" width="84" height="84" loading="lazy">` : ""}<div><h3>مجموعة متابعة متدربي <bdi dir="ltr">${esc(code)}</bdi></h3><p>انضم إلى مجموعة الواتساب للمتابعة والأسئلة والتنبيهات.</p><p class="wa-note">⚠️ تنبيه: المجموعة خاصة بمشتركي الدورة، لا تشارك رابطها مع أي أحد.</p></div><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">انضم إلى المجموعة</a></div>`;
  }
  /* صفحة دورة واحدة: رأسها وأرقامها وبطاقات أقسامها والتقييم */
  function coursePage(D, pid) {
    const c = ctx(D, pid);
    if (!c) return `<div class="wrap" style="padding-block:32px"><div class="db-empty"><h3>هذه الدورة غير متاحة في اشتراكاتك</h3><a class="btn" href="#/dashboard">لوحتي</a></div></div>`;
    const pk = c.pk;
    const cards = [];
    cards.push(sumCard(c, "guide", "كيف تستخدم الدورة", det("<b>ابدأ من هنا</b>: أين تبدأ وكيف تدرس", ["طريقك خطوة بخطوة", pk.ex ? "كيف تتدرّب على كل وحدة" : "كيف تدرس كل وحدة", "جلسة اليوم"]), "ابدأ من هنا"));
    cards.push(sumCard(c, "plan", "خطة الدراسة", det("<b>خارطتك</b> من أول درس حتى الشهادة", ["الوحدات واختباراتها بالترتيب", "ثم الاختبارات الشاملة", "تقترح عليك خطوتك التالية"]), "افتح خطتك"));
    cards.push(sumCard(c, "content", "المحتوى التدريبي", pk.ex ? det("<b>اختبارات دورتك</b> في مكان واحد", ["اختبارات الوحدات", "الاختبارات الشاملة", "اختبر أخطاءك"]) : det(`<b>${N(c.pr.pct)}٪</b> · أكملت ${N(c.lessonsDone)} من ${N(c.lessonsAll)} درسًا`, [`${N(c.units.length)} وحدات`, "دروس وملفات", "بطاقات وخرائط ذهنية", "اختبارات الوحدات"], `<div class="bar-p"><i style="width:${c.pr.pct}%"></i></div>${c.nx && !c.done ? `<p class="dc-next">التالي: ${esc(c.nx.title)}</p>` : c.done ? '<p class="dc-next">✓ أكملت الدورة</p>' : ""}`), pk.ex ? "افتح الاختبارات" : c.done ? "مراجعة المحتوى" : c.lessonsDone ? "متابعة التعلّم" : "ابدأ التعلّم"));
    cards.push(sumCard(c, "results", "نتائج اختباراتي", det(`<b>${N(c.attempts)}</b> محاولة${c.eavg == null ? "" : " · متوسط <b>" + N(c.eavg) + "٪</b>"}`, ["سجلّ كل اختباراتك", "بحث وتصفية", "مراجعة كل محاولة"]), "عرض نتائجي"));
    /* المساعد الذكي: بعد «نتائجي» وقبل الشهادة، ويظهر فقط إن أكّد الخادم الإتاحة */
    const ai = D.ai && D.ai[c.pid];
    if (ai) cards.push(aiCard(c, ai));
    /* الشهادة آخر البطاقات */
    const certLead = c.hasCert ? `<b>🎓 شهادتك جاهزة</b> <small dir="ltr">${esc(c.cert.serial)}</small>` : c.cert ? '<b class="db-warn">هذه الشهادة ملغاة</b>' : c.ready ? "<b>🎓 يمكنك الحصول على شهادتك الآن</b>" : pk.ex ? `تُمنح عند اجتياز كل الاختبارات (<b>${N(c.exDone)}</b> من <b>${N(c.exTot)}</b>)` : `تُمنح عند إتمام كل الدروس · تقدمك <b>${N(c.pr.pct)}٪</b>`;
    cards.push(sumCard(c, "cert", "شهادتي", det(certLead, ["تنزيل وطباعة", "رقم للتحقق من صحتها"]), "عرض شهادتي"));
    return `<div class="wrap dc-subpage" style="--cc:${c.color}"><div class="dc-subtop"><a class="btn alt sm dc-back" href="#/dashboard">→ كل دوراتي</a></div>
      <section class="dc-ws" data-pid="${esc(c.pid)}" style="--cc:${c.color}" aria-label="${esc(c.name)}">${wsHeader(c, "")}
        ${courseStats(c.p, { zeros: true, examsOnly: pk.ex })}
        ${c.dl != null && c.dl <= 14 && c.dl >= 0 ? `<p class="db-warn" style="margin:12px 0 0">⏳ ${c.dl ? "ينتهي اشتراكك خلال " + N(c.dl) + " يومًا" : "ينتهي اشتراكك اليوم"}</p>` : ""}
        ${groupCard(c, (D.groups || {})[c.pid])}
        <div class="dc-stack dc-stack3">${cards.join("")}</div>${C() && C().user && window.REVIEWS ? window.REVIEWS.box(c.pid) : ""}</section></div>`;
  }
  function wsHeader(c, secTitle) {
    return `<header class="dc-wh">${c.p && c.p.badge ? `<img class="dc-badge" src="${esc(c.p.badge)}" alt="">` : ""}<div><small>${esc(c.p ? c.p.code : "")}${secTitle ? " · " + esc(c.name) : ""}</small><h2>${esc(secTitle || c.name)}</h2><p class="dc-pkgsub"><b>${c.pk.label.replace(/^[^ ]+ /, "")}:</b> ${c.pk.sub} ${c.s.expires_at ? (c.dl > 0 ? "· متبقٍ " + N(c.dl) + " يوم" : "· ينتهي اليوم") : "· اشتراك مفتوح"}</p></div><span class="dc-pkgb">${c.pk.label}</span></header>`;
  }
  /* حالة المتدرب في الدورة لصفحة «كيف تستخدم الدورة» */
  const guideState = (D, c) => ({
    pid: c.pid, base: "#/dashboard/c/" + esc(c.pid), ex: c.pk.ex, ai: !!(D.ai && D.ai[c.pid]), attempts: c.attempts, ready: !!c.ready, cert: c.hasCert,
    nx: c.nx && !c.done ? { href: c.nx.href, title: c.nx.title } : null, les: { done: c.lessonsDone, total: c.lessonsAll },
    units: c.units.filter((u) => leaves(u).length).map((u) => { const d = L().doneSet(u.id), lf = leaves(u), nl = lf.find((l) => !d.has(l.idx)); return { title: u.title, done: lf.filter((l) => d.has(l.idx)).length, total: lf.length, href: "#/lesson/" + u.id + "/" + (nl || lf[0]).idx }; }),
    ue: { done: c.dp, total: c.dt }, full: { done: c.full.filter((e) => e.best_pct != null && +e.best_pct >= (+e.pass_pct || 70)).length, total: c.full.length, locked: c.lockedFull }
  });
  /* الصفحات الفرعية المفصولة: محتوى الدورة / اختباراتها / الشهادة */
  function subPage(D, sub) {
    const c = ctx(D, sub.pid), back = `<a class="btn alt sm dc-back" href="#/dashboard/c/${esc(sub.pid)}">→ العودة إلى الدورة</a>`;
    if (!c) return `<div class="wrap" style="padding-block:32px"><div class="db-empty"><h3>هذه الدورة غير متاحة في اشتراكاتك</h3><a class="btn" href="#/dashboard">لوحتي</a></div></div>`;

    let title = "", body = "";
    if (sub.sec === "guide") {
      title = "كيف تستخدم الدورة";
      body = window.GUIDE ? window.GUIDE.html(guideState(D, c)) : "";
    } else if (sub.sec === "content") {
      title = "المحتوى التدريبي";
      body = `<div class="tc-host" data-tc-pid="${esc(c.pid)}"></div>`;
    } else if (false) {
      title = "محتوى الدورة";
      const tiles = stat(N(c.pr.pct) + "٪", "التقدم", "chart") + stat(N(c.lessonsDone) + "/" + N(c.lessonsAll), "دروس مكتملة", "play") + stat(N(c.units.length), "وحدات", "layers") + stat(N(Math.round((c.mins / 60) * 10) / 10), "ساعة تعلّم", "calendar");
      const fi = c.units.findIndex((u) => leaves(u).some((l) => !L().doneSet(u.id).has(l.idx))), unitsHtml = c.units.map((u, i) => {
        const d = L().doneSet(u.id), lf = leaves(u), dn = lf.filter((l) => d.has(l.idx)).length, pc = lf.length ? Math.round((dn / lf.length) * 100) : 0, nl = lf.find((l) => !d.has(l.idx)), open = i === fi;
        return `<details class="dc-uc" ${open ? "open" : ""}><summary><div class="dc-ut"><b>${esc(window.TT(u.title))}</b><small>${N(dn)} / ${N(lf.length)} درسًا · ${N(pc)}٪</small><div class="bar-p"><i style="width:${pc}%"></i></div></div><a class="btn ${pc === 100 ? "alt" : ""}" href="${nl ? "#/lesson/" + esc(u.id) + "/" + nl.idx : "#/course/" + esc(u.id)}">${pc === 100 ? "مراجعة" : dn ? "تابع" : "ابدأ"}</a></summary>
          <ol class="dc-ls">${lf.map((l) => `<li class="${d.has(l.idx) ? "ok" : ""}"><span class="dc-ck">${d.has(l.idx) ? "✓" : ""}</span><a href="#/lesson/${esc(u.id)}/${l.idx}">${esc(window.TT(l.title))}</a>${l.mins ? `<small>${window.DUR ? DUR.text(l, "دقيقة") : N(l.mins) + " د"}</small>` : ""}</li>`).join("")}</ol></details>`;
      }).join("");
      body = `<div class="db-stats">${tiles}</div><div class="dc-card dc-flat"><div class="db-act">${c.nx && !c.done ? `<a class="btn" href="${esc(c.nx.href)}">${c.nx.label}</a><small class="db-muted">${esc(window.TT(c.nx.title))}</small>` : c.done ? `<a class="btn alt" href="#/course/${esc(c.units[0] ? c.units[0].id : c.pid)}">مراجعة الدروس</a><button type="button" class="btn alt" data-restart="${esc(c.pid)}">↻ ابدأ من جديد</button>` : ""}</div></div><div class="dc-uwrap">${unitsHtml || '<p class="db-muted">لا وحدات بعد.</p>'}</div>`;
    } else if (sub.sec === "plan") {
      title = "خطة الدراسة";
      body = `<div class="sp-host" data-sp-pid="${esc(c.pid)}"></div>`;
    } else if (sub.sec === "activities" && !c.pk.ex) {
      title = "الأنشطة";
      body = `<div class="ac-host" data-ac-pid="${esc(c.pid)}"></div>`;
    } else if (sub.sec === "results") {
      title = "نتائج اختباراتي";
      body = `<div class="mr-host" data-mr-pid="${esc(c.pid)}"></div>`;
    } else if (sub.sec === "ai") {
      title = "المساعد الذكي";
      body = D.ai && D.ai[c.pid] ? `<div class="dc-card dc-flat ai-host" data-ai-pid="${esc(c.pid)}"></div>` : `<div class="dc-card dc-flat"><div class="db-empty sm"><p>المساعد الذكي غير متاح لهذه الدورة حاليًا.</p></div></div>`;
    } else if (sub.sec === "exams") {
      title = "اختبارات الدورة ونتائجي";
      const tiles = stat(N(c.dom.length), "اختبارات المجالات", "check") + stat(N(c.full.length), "اختبارات شاملة", "trophy") + stat(N(c.dp) + "/" + N(c.dt), "المجالات المجتازة", "award") + stat(c.eavg == null ? "—" : N(c.eavg) + "٪", "متوسط النتائج", "chart") + stat(N(c.attempts), "محاولة", "clipboard");
      body = `<div class="db-stats">${tiles}</div><div class="dc-card dc-flat">${courseExams(D, c.pid)}</div>`;
    } else {
      title = "شهادتي";
      const tiles = (c.pk.ex ? "" : stat(N(c.lessonsDone), "درس مكتمل", "play") + stat(N(Math.round((c.mins / 60) * 10) / 10), "ساعة تعلّم", "calendar")) + stat(c.eavg == null ? "—" : N(c.eavg) + "٪", "متوسط الاختبارات", "chart") + stat(N(c.attempts), "محاولة اختبار", "clipboard") + stat(N(c.hasCert ? 1 : 0), "شهادة", "award");
      const certBox = c.hasCert ? `<div class="dc-bigcert"><span>🎓</span><div><h4>شهادة إتمام الدورة جاهزة</h4><p dir="ltr">${esc(c.cert.serial)}</p></div><a class="btn" href="#/certificate/${esc(c.pid)}">عرض الشهادة وطباعتها</a></div>` : c.cert ? '<p class="db-warn">هذه الشهادة ملغاة. تواصل مع الإدارة.</p>' : c.pk.ex && !c.exReady ? `<div class="dc-bigcert dc-wait"><span>🎓</span><div><h4>الشهادة غير متاحة بعد</h4><p>تُمنح الشهادة عند اجتياز كل اختبارات المجالات والاختبارات الشاملة. اجتزت ${N(c.exDone)} من ${N(c.exTot)}.</p><div class="bar-p"><i style="width:${c.exTot ? Math.round((c.exDone / c.exTot) * 100) : 0}%"></i></div></div><a class="btn alt" href="#/dashboard/c/${esc(c.pid)}/exams">إلى الاختبارات</a></div>` : c.ready ? `<div class="dc-bigcert"><span>🎓</span><div><h4>${c.pk.ex ? "اجتزت كل الاختبارات" : "أتممتَ الدورة"}</h4><p>يمكنك الحصول على شهادة الإتمام الآن.</p></div><a class="btn" href="#/certificate/${esc(c.pid)}">احصل على شهادة الدورة</a></div>` : `<div class="dc-bigcert dc-wait"><span>🎓</span><div><h4>الشهادة غير متاحة بعد</h4><p>تُمنح الشهادة عند إتمام كل دروس الدورة. تقدمك الآن ${N(c.pr.pct)}٪.</p><div class="bar-p"><i style="width:${c.pr.pct}%"></i></div></div><a class="btn alt" href="#/dashboard/c/${esc(c.pid)}/content">متابعة التعلّم</a></div>`;
      body = `<div class="db-stats">${tiles}</div><div class="dc-card dc-flat">${certBox}</div>`;
    }
    return `<div class="wrap dc-subpage" data-pid="${esc(c.pid)}" style="--cc:${c.color}"><div class="dc-subtop">${back}</div>${wsHeader(c, title)}<div class="dc-subbody">${body}</div></div>`;
  }

  /* اختباراتي: بطاقة لكل دورة؛ وعند فتحها تُقسَّم إلى اختبارات المجالات والاختبارات الشاملة (تُفتح بعد النجاح في كل اختبارات المجالات) */
  const examCard = (e) => {
    const kind = { full: "شامل", domain: "مجال", mistakes: "أخطائي" };
    const used = +e.attempts_used || 0, max = e.max_attempts, left = max ? Math.max(0, max - used) : null, best = e.best_pct, pass = +e.pass_pct || 70, now = Date.now();
    const closed = e.available_to && new Date(e.available_to) < now, notYet = e.available_from && new Date(e.available_from) > now;
    const act = e.locked ? `<span class="btn alt db-locked" aria-disabled="true">🔒 مقفل</span>` : e.in_progress ? `<a class="btn amber" href="#/exam/${esc(e.id)}">متابعة المحاولة</a>` : closed ? `<span class="db-warn">أُغلق</span>` : notYet ? `<span class="db-warn">يفتح ${fmt(e.available_from)}</span>` : left === 0 ? `<a class="btn alt" href="#/exam/${esc(e.id)}">عرض النتيجة</a>` : `<a class="btn" href="#/exam/${esc(e.id)}">${e.kind === "mistakes" ? "أعد الإجابة عن أخطائك" : used ? "محاولة جديدة" : "ابدأ الاختبار"}</a>`;
    return `<article class="db-ex ${e.kind === "mistakes" ? "db-mist" : ""} ${e.locked ? "db-lock" : ""}"><div class="db-ex-h"><span class="db-pill ${e.kind === "mistakes" ? "mist" : ""}">${kind[e.kind] || esc(e.kind)}</span>${best != null && best >= pass ? `<small class="db-okc">✓ ناجح</small>` : ""}</div><h4>${esc(e.title)}${e.kind === "mistakes" ? ` (${N(e.question_count)})` : ""}</h4>${e.kind === "mistakes" ? `<p class="db-muted">كل الأسئلة التي أخطأت فيها في اختبارات هذه الدورة. أجب عنها صحيحًا لتخرج من القائمة.</p>` : ""}
      <ul class="db-mini"><li>${N(e.question_count)} سؤال</li>${e.duration_min ? `<li>${N(e.duration_min)} دقيقة</li>` : e.seconds_per_question ? `<li>${N(e.seconds_per_question)} ث لكل سؤال</li>` : ""}<li>النجاح ${N(pass)}٪</li><li>المحاولات ${N(used)}${max ? "/" + N(max) : ""}</li></ul>
      ${best != null ? `<div class="db-best"><div class="bar-p ${best >= pass ? "ok" : ""}"><i style="width:${Math.min(100, best)}%"></i></div><span>أفضل نتيجة <b>${N(Math.round(best))}٪</b></span></div>` : `<p class="db-muted">لم تحاول بعد.</p>`}
      <div class="db-act">${act}${e.last_attempt && !e.locked ? `<a class="btn alt" href="#/exam/${esc(e.id)}">مراجعة آخر محاولة</a>` : ""}</div></article>`;
  };
  /* اختبارات المجالات: ما يحمل اسم مجموعة (config.group) يُجمع في مجلد واحد قابل للفتح، في موضع أول اختبار منه */
  function groupedCards(D, arr) {
    const seen = new Set();
    return arr.map((e) => {
      if (!e.group) return examCard(e);
      if (seen.has(e.group)) return "";
      seen.add(e.group);
      const l = arr.filter((x) => x.group === e.group), ok = l.filter((x) => x.best_pct != null && +x.best_pct >= (+x.pass_pct || 70)).length, open = D.exGroups && D.exGroups.has(e.group);
      return `<details class="db-exg" data-exg="${esc(e.group)}"${open ? " open" : ""}><summary><b>${esc(e.group)}</b><small>${N(l.length)} ${l.length > 10 ? "اختبارًا" : "اختبارات"} · اجتزت ${N(ok)} من ${N(l.length)}</small></summary><div class="db-rows">${l.map(examCard).join("")}</div></details>`;
    }).join("");
  }
  function examsTab(D) {
    const ids = [...new Set(D.exams.map((e) => e.program_id))], progs = ids.map((id) => window.PROGRAMS.find((p) => p.id === id) || { id, code: id, name: { ar: id } });
    if (!progs.length) return `<h3 class="db-h">اختبارات دوراتي</h3><div class="db-empty sm"><p>لا توجد اختبارات منشورة في دوراتك الفعّالة حاليًا.</p></div>`;
    const open = D.exCourse && progs.find((p) => p.id === D.exCourse);
    if (open) {
      const es = D.exams.filter((e) => e.program_id === open.id), dom = es.filter((e) => e.kind === "domain"), full = es.filter((e) => e.kind === "full"), mis = es.filter((e) => e.kind === "mistakes");
      const dp = (es[0] || {}).domain_passed || 0, dt = (es[0] || {}).domain_total || dom.length, lockedFull = full.some((e) => e.locked);
      return `<button type="button" class="btn alt sm db-exback" data-exback="1">→ كل الدورات</button>
        <div data-pid="${esc(open.id)}"><div class="db-exhead" style="--cc:${colorOf(open.id)}">${open.badge ? `<img class="db-badge sm" src="${esc(open.badge)}" alt="">` : ""}<div><h3 class="db-h" style="margin:0">${esc(open.name.ar)}</h3><p class="db-muted" style="margin:2px 0 0">${esc(open.code || "")}</p></div></div>
        ${mis.length ? `<h3 class="db-h">اختبر أخطاءك</h3><div class="db-rows">${mis.map(examCard).join("")}</div>` : ""}
        <h3 class="db-h">اختبارات المجالات <small class="db-sub">اجتزت ${N(dp)} من ${N(dt)}</small></h3>${dom.length ? `<div class="db-rows">${groupedCards(D, dom)}</div>` : `<div class="db-empty sm"><p>لا توجد اختبارات مجالات في هذه الدورة بعد.</p></div>`}
        <h3 class="db-h">الاختبارات الشاملة${lockedFull ? ` <small class="db-sub">🔒 مقفلة` : ""}${lockedFull ? "</small>" : ""}</h3>${lockedFull ? `<div class="db-lockbox">🔒 تُفتح الاختبارات الشاملة بعد اجتياز <b>كل اختبارات المجالات</b> بدرجة النجاح (أنجزت ${N(dp)} من ${N(dt)}).<div class="bar-p"><i style="width:${dt ? Math.round((dp / dt) * 100) : 0}%"></i></div></div>` : ""}${full.length ? `<div class="db-rows">${full.map(examCard).join("")}</div>` : `<div class="db-empty sm"><p>لا توجد اختبارات شاملة في هذه الدورة بعد.</p></div>`}</div>`;
    }
    return `<h3 class="db-h">اختبارات دوراتي</h3><div class="db-grid">${progs.map((p) => {
      const es = D.exams.filter((e) => e.program_id === p.id), dom = es.filter((e) => e.kind === "domain"), full = es.filter((e) => e.kind === "full"), mis = es.filter((e) => e.kind === "mistakes");
      const dp = (es[0] || {}).domain_passed || 0, dt = (es[0] || {}).domain_total || dom.length, attempts = es.reduce((a, e) => a + (+e.attempts_used || 0), 0), unlocked = full.length && !full.some((e) => e.locked);
      return `<article class="db-card db-excard" data-pid="${esc(p.id)}" style="--cc:${colorOf(p.id)}"><div class="db-card-top" ${p.cover ? `style="background-image:linear-gradient(180deg,rgba(5,11,26,.1),rgba(5,11,26,.7)),url('${esc(p.cover)}')"` : ""}>${p.badge ? `<img class="db-badge" src="${esc(p.badge)}" alt="" loading="lazy">` : `<span class="db-glyph">${ic("check", 34)}</span>`}<span class="db-code">${esc(p.code || "")}</span></div>
        <div class="db-card-b"><h3>${esc(p.name.ar)}</h3><ul class="db-mini"><li>${N(dom.length)} اختبار مجال</li><li>${N(full.length)} اختبار شامل</li><li>${N(attempts)} محاولة</li></ul>
          <div class="db-prog"><div class="bar-p"><i style="width:${dt ? Math.round((dp / dt) * 100) : 0}%"></i></div><span>اختبارات المجالات المجتازة: <b>${N(dp)}/${N(dt)}</b></span></div>
          ${full.length ? `<p class="db-muted">${unlocked ? "✓ الاختبارات الشاملة مفتوحة" : "🔒 الاختبارات الشاملة تُفتح بعد اجتياز اختبارات المجالات"}</p>` : ""}${mis.length ? `<p class="db-warn">↻ لديك ${N(mis[0].question_count)} سؤالًا للمراجعة في «اختبر أخطاءك»</p>` : ""}
          <button type="button" class="btn" data-exc="${esc(p.id)}">فتح اختبارات الدورة</button></div></article>`; }).join("")}</div>`;
  }

  function certsTab(D) {
    const S = L().S, all = window.COURSES, lessonsDone = all.reduce((a, u) => a + leaves(u).filter((l) => L().doneSet(u.id).has(l.idx)).length, 0);
    const mins = all.reduce((a, u) => a + leaves(u).filter((l) => L().doneSet(u.id).has(l.idx)).reduce((m, l) => m + (+l.mins || 0), 0), 0);
    const progs = window.PROGRAMS.filter((p) => unitsOf(p).length), cmap = {}, comp0 = (D.certs || []).forEach((x) => (cmap[x.course_id] = x)), comp = progs.filter((p) => (cmap[p.id] ? cmap[p.id].status === "valid" : L().progComplete(p)));
    const eb = D.exams.filter((e) => e.best_pct != null).map((e) => +e.best_pct), eavg = eb.length ? Math.round(eb.reduce((a, x) => a + x, 0) / eb.length) : null, att = D.exams.reduce((a, e) => a + (+e.attempts_used || 0), 0);
    const st = (n, l, i) => `<div class="db-stat"><span>${ic(i, 20)}</span><b>${n}</b><small>${l}</small></div>`;
    const todo = progs.filter((p) => !comp.includes(p) && unitsOf(p).some((u) => L().doneSet(u.id).size));
    return `<div class="db-stats">${st(N(lessonsDone), "درس مكتمل", "play")}${st(N(Math.round((mins / 60) * 10) / 10), "ساعة تعلّم", "calendar")}${st(N(comp.length), "شهادة", "award")}${st(eavg == null ? "—" : N(eavg) + "٪", "متوسط اختبارات المحاكاة", "chart")}${st(N(att), "محاولة اختبار", "clipboard")}</div>
      <h3 class="db-h">شهاداتي</h3>${comp.length ? `<div class="db-grid">${comp.map((p) => `<article class="db-cert"><span class="db-cert-i">${ic("award", 30)}</span><h4>${esc(p.name.ar)}</h4><p class="db-muted">${HM(L().progHours(p))} مدة التعلّم</p>${cmap[p.id] ? `<small class="db-muted" dir="ltr">${esc(cmap[p.id].serial)}</small>` : ""}<a class="btn amber" href="#/certificate/${esc(p.id)}">عرض الشهادة</a>${cmap[p.id] && cmap[p.id].pdf_path && cmap[p.id].status === "valid" ? `<button type="button" class="btn btn-line" data-certpdf="${esc(cmap[p.id].pdf_path)}">تنزيل PDF</button>` : ""}</article>`).join("")}</div>` : `<div class="db-empty sm"><p>تُمنح شهادة واحدة لكل دورة عند إتمام كل دروسها، وستظهر هنا.</p></div>`}
      ${todo.length ? `<h3 class="db-h">قيد الإنجاز</h3><ul class="db-todo">${todo.map((p) => { const pr = progOf(unitsOf(p)), nx = nextOf(unitsOf(p)); return `<li><a href="${esc(nx ? nx.href : "#/program/" + p.id)}"><span>${esc(p.name.ar)}</span><div class="bar-p"><i style="width:${pr.pct}%"></i></div><small>${N(pr.pct)}٪</small></a></li>`; }).join("")}</ul>` : ""}`;
  }

  function profileTab(D, o) {
    const c = C(), u = c && c.user, pr = (c && c.profile) || {}, name = L().S.name || pr.full_name || "";
    const rows = D.subs.map((s) => { const p = window.PROGRAMS.find((x) => x.id === s.program_id), st = subState(s), m = SUBST[st] || [st, "ss-pending"], tn = pr.role === "admin" ? { trainee_no: "ADMIN" } : (D.ctr || []).find((x) => x.program_id === s.program_id), reg = (tn && window.courseNo(p ? p.code : s.program_id, tn.trainee_no)) || "—"; return `<tr><td>${window.tnBadge(s.program_id, reg === "—" ? "" : reg)}</td><td>${esc(p ? p.name.ar : s.program_id)}${s.scope === "exams" ? ` <small class="db-tag">اختبارات فقط</small>` : ""}</td><td>${esc(s.plan || "—")}</td><td><span class="abadge ${m[1]}"><i></i>${m[0]}</span></td><td>${fmt(s.starts_at)}</td><td>${s.expires_at ? fmt(s.expires_at) : "مفتوح"}</td></tr>`; }).join("");
    return `${u && window.AVATAR ? window.AVATAR.box() : ""}<div class="db-two"><section class="db-box"><h3>بياناتي</h3>
        <form id="db-pf">${pr.member_code ? `<label for="db-mc">رقم المستخدم</label><input id="db-mc" type="text" dir="ltr" readonly value="${esc(window.userNo(pr))}">` : ""}<label for="db-nm">الاسم (كما يظهر على الشهادة)</label><input id="db-nm" type="text" maxlength="80" required dir="ltr" lang="en" value="${esc(name)}"><small class="muted name-note">يُكتب الاسم بالإنجليزية مطابقًا لجواز السفر تمامًا.</small>
        <label for="db-ph">رقم الهاتف</label><input id="db-ph" type="tel" dir="ltr" maxlength="25" placeholder="+218…" value="${esc(pr.phone || "")}">
        <div class="db-2c"><div><label for="db-co">الدولة</label><select id="db-co">${window.countryOptions(pr.country || "", true)}</select></div><div><label for="db-ci">المدينة</label><input id="db-ci" type="text" maxlength="60" value="${esc(pr.city || "")}"></div></div>
        <label for="db-em">البريد الإلكتروني</label><input id="db-em" type="email" dir="ltr" value="${esc((u && u.email) || pr.email || "")}" readonly>
        ${u ? `<p class="db-muted">عضو منذ ${fmt(u.created_at)}</p>` : `<p class="db-muted">أنت تتصفح بدون حساب؛ التقدم محفوظ على جهازك فقط.</p>`}
        <p class="db-msg" id="db-pm" role="status"></p><button class="btn" type="submit">حفظ البيانات</button></form></section>
      ${u ? `<section class="db-box"><h3>تغيير كلمة المرور</h3><form id="db-pw"><label for="db-p1">كلمة المرور الجديدة</label><input id="db-p1" type="password" minlength="10" autocomplete="new-password" required><label for="db-p2">تأكيد كلمة المرور</label><input id="db-p2" type="password" minlength="10" autocomplete="new-password" required><p class="db-msg" id="db-wm" role="status"></p><button class="btn alt" type="submit">تحديث كلمة المرور</button></form></section>` : ""}</div>
      ${u && window.PUSH && window.PUSH.enabled() ? window.PUSH.box() : ""}
      <section class="db-box"><h3>اشتراكاتي</h3>${rows ? `<div class="db-tw"><table class="db-t"><thead><tr><th>رقم المتدرب</th><th>البرنامج</th><th>الخطة</th><th>الحالة</th><th>البداية</th><th>الانتهاء</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="db-muted">لا توجد اشتراكات مسجلة على حسابك.</p>`}
        <p class="db-muted">لتجديد اشتراك أو تفعيل برنامج جديد، تواصل معنا عبر واتساب من صفحة البرنامج.</p></section>
`;
  }

  /* ---------- التركيب ---------- */
  let CACHE = null;
  function mount(view, o) {
    const S = L().S, c = C(), uid = c && c.user ? c.user.id : "", fresh = CACHE && CACHE.uid === uid && Date.now() - CACHE.t < 25000, D = fresh ? CACHE.D : { subs: [], exams: [], loaded: false, err: "" }, sub = o && o.sub;
    if (sub) { if (D.selCourse !== sub.pid) D.exTab = null; D.selCourse = sub.pid; }
    const nv = window.NAV.seq;
    const name = S.name || (c && c.profile && c.profile.full_name) || "";
    /* «روابط تهمك» للمشترك في أي دورة (وللمدير للمعاينة) */
    const linksOk = () => D.subs.some((s) => subState(s) === "active") || !!(c && c.isAdmin && c.isAdmin());
    const draw = () => {
      if (D.loaded && tab === "links" && !linksOk()) tab = "courses";
      if (sub) {
        view.innerHTML = '<div class="db db-sub">' + (D.loaded ? (sub.sec ? subPage(D, sub) : coursePage(D, sub.pid)) : '<div class="wrap"><p class="db-muted" aria-busy="true" style="padding:40px 0">جارٍ التحميل…</p></div>') + "</div>"; bind();
        const tch = view.querySelector(".tc-host"); if (tch && window.TCONT) window.TCONT.mount(tch, tch.dataset.tcPid);
        /* زر المساعد الذكي العائم داخل «المحتوى التدريبي»: ثابت أثناء التمرير، يفتح لوحة محادثة (الإتاحة يقرّرها الخادم؛ لا يظهر إلا إن أكّد توفره للدورة) */
        if (tch && window.AICHAT && D.ai && D.ai[tch.dataset.tcPid]) {
          const pid = tch.dataset.tcPid, st = D.ai[pid], nm = String(st.name || "المساعد الذكي"), root = view.querySelector(".db") || view;
          const fab = document.createElement("button"); fab.type = "button"; fab.className = "ai-fab"; fab.setAttribute("aria-haspopup", "dialog"); fab.setAttribute("aria-expanded", "false");
          fab.innerHTML = '<img src="assets/ai-assistant.webp" alt="" width="40" height="40" decoding="async"><span>' + esc(nm) + "</span>";
          const pop = document.createElement("div"); pop.className = "ai-pop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", nm);
          pop.innerHTML = '<button type="button" class="ai-pop-x" aria-label="إغلاق">×</button><div class="ai-pop-b"></div>';
          root.appendChild(pop); root.appendChild(fab); let mounted = false;
          const set = (on) => { pop.hidden = !on; fab.setAttribute("aria-expanded", String(on)); fab.classList.toggle("on", on);
            if (on) { if (!mounted) { mounted = true; window.AICHAT.mount(pop.querySelector(".ai-pop-b"), { pid, status: st }); } const ta = pop.querySelector("textarea"); if (ta) setTimeout(() => ta.focus(), 50); } else fab.focus(); };
          fab.onclick = () => set(pop.hidden); pop.querySelector(".ai-pop-x").onclick = () => set(false);
          pop.addEventListener("keydown", (ev) => { if (ev.key === "Escape") set(false); });
        }
        if (window.GUIDE) window.GUIDE.bind(view);
        const sph = view.querySelector(".sp-host"); if (sph && window.STUDYPLAN) window.STUDYPLAN.mount(sph, sph.dataset.spPid);
        const mrh = view.querySelector(".mr-host"); if (mrh && window.MYRES) window.MYRES.mount(mrh, mrh.dataset.mrPid);
        const ach = view.querySelector(".ac-host"); if (ach && window.ACT) window.ACT.mount(ach, ach.dataset.acPid);
        const host = view.querySelector(".ai-host"); if (host && window.AICHAT && D.ai && D.ai[host.dataset.aiPid]) window.AICHAT.mount(host, { pid: host.dataset.aiPid, status: D.ai[host.dataset.aiPid] });
        if (window.LMS && window.LMS.decorate) window.LMS.decorate(); return;
      }
      const body = { links: () => (window.ULINKS ? window.ULINKS.html() : ""), courses: coursesTab, exams: examsTab, certs: certsTab, profile: (d) => profileTab(d, o) }[tab](D);
      const subsActive = D.subs.filter((s) => subState(s) === "active").length, comp = window.PROGRAMS.filter((p) => unitsOf(p).length && L().progComplete(p)).length;
      view.innerHTML = `<div class="db"><section class="db-hero"><div class="wrap db-hero-in"><span class="db-av" aria-hidden="true">${esc((name.trim()[0] || "؟").toUpperCase())}</span><div><small>لوحة المتدرب</small><h1>مرحبًا، ${esc(name)}</h1><p>تابع دوراتك واختباراتك وشهاداتك من مكان واحد.</p></div>${window.NOTIF ? window.NOTIF.bell() : ""}<button type="button" class="btn btn-ghost sm db-out" id="db-logout">تسجيل الخروج</button>
        <ul class="db-hero-s"><li><b>${N(subsActive)}</b><small>دورات فعّالة</small></li><li><b>${N(comp)}</b><small>شهادات</small></li><li><b>${N(D.exams.reduce((a, e) => a + (+e.attempts_used || 0), 0))}</b><small>محاولات اختبار</small></li></ul></div></section>
        <div class="wrap">${window.INSTALL ? window.INSTALL.banner() : ""}<div class="db-tabs" role="tablist">${TABS.filter((t) => t[0] !== "links" || linksOk()).map((t) => `<button type="button" role="tab" class="${tab === t[0] ? "on" : ""}" aria-selected="${tab === t[0]}" data-t="${t[0]}">${ic(t[2], 16)} ${t[1]}</button>`).join("")}</div>
        ${D.err ? `<p class="db-warn" role="alert">${esc(D.err)}</p>` : ""}<div class="db-body" id="db-body">${D.loaded ? body : `<p class="db-muted" aria-busy="true">جارٍ التحميل…</p>`}</div></div></div>`;
      bind();
    };
    const bind = () => {
      view.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; draw(); }));
      const pf = view.querySelector("#db-pf");
      if (pf) pf.onsubmit = async (e) => {
        e.preventDefault(); let v = view.querySelector("#db-nm").value.trim(); const msg = view.querySelector("#db-pm"); if (!v) return;
        if (v !== view.querySelector("#db-nm").defaultValue.trim()) { v = window.passportName(v); if (!v) { msg.textContent = window.passportNameMsg(); msg.className = "db-msg bad"; return; } }
        S.name = v; try { localStorage.setItem("pmlms.v1", JSON.stringify(S)); } catch (x) {}
        if (c && c.user) { const ph = view.querySelector("#db-ph").value.trim(); if (ph && !/^[0-9+() -]{5,25}$/.test(ph)) { msg.textContent = "رقم الهاتف غير صالح (أرقام و + و - فقط)."; msg.className = "db-msg bad"; return; } const r1 = await c.client.from("profiles").update({ full_name: v, phone: ph || null, country: view.querySelector("#db-co").value || null, city: view.querySelector("#db-ci").value.trim() || null }).eq("id", c.user.id), r2 = await c.client.auth.updateUser({ data: { full_name: v } }); if (r1.error || r2.error) { msg.textContent = "تم الحفظ على الجهاز، لكن تعذّر تحديث الحساب."; msg.className = "db-msg bad"; return; } if (c.profile) { c.profile.full_name = v; c.profile.phone = ph || null; c.profile.country = view.querySelector("#db-co").value || null; c.profile.city = view.querySelector("#db-ci").value.trim() || null; } }
        msg.textContent = "تم حفظ البيانات."; msg.className = "db-msg ok"; window.HOME && HOME.renderShell();
      };
      if (window.PUSH) window.PUSH.bind(view);
      if (window.AVATAR) { window.AVATAR.bind(view); window.AVATAR.paint(); }
      if (window.REVIEWS) window.REVIEWS.bind(view, D);
      view.querySelectorAll("[data-certpdf]").forEach((bt) => { bt.onclick = async () => { const old = bt.textContent; bt.disabled = true; bt.textContent = "جارٍ التحضير…"; try { const r = await window.CLOUD.client.storage.from("cert-pdfs").createSignedUrl(bt.dataset.certpdf, 120, { download: true }); if (r.error || !r.data) throw r.error || new Error("x"); const a = document.createElement("a"); a.href = r.data.signedUrl; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { bt.textContent = "تعذّر التنزيل، حاول لاحقًا"; setTimeout(() => (bt.textContent = old), 3000); bt.disabled = false; return; } bt.disabled = false; bt.textContent = old; }; });
      const pw = view.querySelector("#db-pw");
      if (pw) pw.onsubmit = async (e) => {
        e.preventDefault(); const a = view.querySelector("#db-p1").value, b = view.querySelector("#db-p2").value, msg = view.querySelector("#db-wm");
        if (a.length < 10) { msg.textContent = "كلمة المرور 10 أحرف على الأقل."; msg.className = "db-msg bad"; return; }
        if (a !== b) { msg.textContent = "كلمتا المرور غير متطابقتين."; msg.className = "db-msg bad"; return; }
        const sb = pw.querySelector("button"); msg.textContent = ""; sb.disabled = true;
        try {
          if (window.pwnedCount && (await window.pwnedCount(a)) > 0) { msg.dir = "auto"; msg.textContent = window.pwnedMsg(); msg.className = "db-msg bad"; return; }
          const { error } = await (c.setNewPassword ? c.setNewPassword(a) : c.client.auth.updateUser({ password: a }));
          if (error) { msg.textContent = "تعذّر تحديث كلمة المرور. سجّل الدخول من جديد وحاول مرة أخرى."; msg.className = "db-msg bad"; return; }
          pw.reset(); msg.textContent = "تم تحديث كلمة المرور."; msg.className = "db-msg ok";
        } finally { sb.disabled = false; }
      };
      if (window.NOTIF) window.NOTIF.bind();
      const lo = view.querySelector("#db-logout"); if (lo) lo.onclick = () => L().logout();
      view.querySelectorAll("[data-extab]").forEach((b4) => (b4.onclick = () => { tab = "exams"; D.exCourse = b4.dataset.extab; draw(); window.scrollTo(0, 0); }));
      view.querySelectorAll("[data-exg]").forEach((g) => (g.ontoggle = () => { D.exGroups = D.exGroups || new Set(); D.exGroups[g.open ? "add" : "delete"](g.dataset.exg); }));
      view.querySelectorAll("[data-xt]").forEach((bx) => (bx.onclick = () => { D.exTab = bx.dataset.xt; draw(); }));
      view.querySelectorAll("[data-exc]").forEach((b2) => (b2.onclick = () => { D.exCourse = b2.dataset.exc; draw(); window.scrollTo(0, 0); }));
      const eb = view.querySelector("[data-exback]"); if (eb) eb.onclick = () => { D.exCourse = null; draw(); };
      view.querySelectorAll("[data-restart]").forEach((b3) => (b3.onclick = async () => { if (!confirm("سيُمسح تقدمك في كل دروس هذه الدورة لتبدأ من جديد، وستحتاج إلى إكمالها مرة أخرى للحصول على الشهادة. تبقى الدروس متاحة دائمًا للمراجعة. هل تريد المتابعة؟")) return; await L().restartProgram(b3.dataset.restart); draw(); }));
    };
    draw(); if (D.loaded && fresh) return; fetchData(D).then(() => { CACHE = { D, uid, t: Date.now() }; if (!window.NAV.stale(nv) && view.querySelector(".db")) { draw(); if (window.LMS && window.LMS.decorate) window.LMS.decorate(); } });
  }
  window.DASH = { mount, courseStats };
})();
