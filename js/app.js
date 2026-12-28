(function () {
  "use strict";
  const KEY = "pmlms.v1";
  const $ = (s) => document.querySelector(s);
  const view = $("#view");
  const N = (n) => Number(n).toLocaleString("en-US");

  /* ---------- state ---------- */
  let S = { name: "", done: {}, quiz: {} };
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const course = (id) => window.COURSES.find((c) => c.id === id);
  const doneSet = (id) => new Set(S.done[id] || []);
  const passed = (id) => !!(S.quiz[id] && S.quiz[id].passed);
  const leaves = (c) => c.lessons.filter((l) => !l.group);
  const reqLessons = (c) => leaves(c).filter((l) => l.required !== false);
  const pct = (c) => { const d = doneSet(c.id), lf = leaves(c), n = lf.length + (c.quiz.length ? 1 : 0); return n ? Math.round(((lf.filter((l) => d.has(l.idx)).length + (c.quiz.length && passed(c.id) ? 1 : 0)) / n) * 100) : 0; };
  const complete = (c) => reqLessons(c).length > 0 && reqLessons(c).every((l) => doneSet(c.id).has(l.idx)) && (!c.quiz.length || passed(c.id));
  /* شهادة واحدة لكل دورة (برنامج): تُمنح عند إتمام كل دروس كل وحداتها الإلزامية */
  const progOfUnit = (uid) => (window.PROGRAMS || []).find((p) => p.courses.includes(uid));
  const progUnits = (p) => p.courses.map(course).filter(Boolean);
  const progComplete = (p) => { const us = progUnits(p); return us.length > 0 && us.every(complete); };
  const HM = (h) => { const m = Math.round((+h || 0) * 60), H = Math.floor(m / 60), r = m % 60; return [H ? N(H) + " ساعة" : "", r || !H ? N(r) + " دقيقة" : ""].filter(Boolean).join(" و"); };
  const progHours = (p) => (+p.hours > 0 ? +p.hours : progUnits(p).reduce((a, u) => a + (+u.hours || 0), 0));
  /* البدء من جديد: مسح تقدم المتدرب في كل وحدات الدورة (محليًا وعلى الخادم) مع بقاء الدروس متاحة للمراجعة */
  async function restartProgram(pid) {
    const pg = (window.PROGRAMS || []).find((p) => p.id === pid); if (!pg) return;
    const ids = pg.courses; ids.forEach((id) => { delete S.done[id]; delete S.quiz[id]; }); save();
    if (window.CLOUD && CLOUD.user) { try { await CLOUD.resetProgress(ids); await CLOUD.client.from("quiz_results").delete().eq("user_id", CLOUD.user.id).in("course_id", ids); } catch (e) {} }
  }
  /* نص ثنائي اللغة + تنبيه قصير (نفس نمط exams.js) */
  const bi = (ar, en) => (window.HOME && HOME.lang && HOME.lang() === "en" ? en : ar);
  const lessonToast = (m) => { let t = $("#ls-toast"); if (!t) { t = document.createElement("div"); t.id = "ls-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); } t.textContent = m; t.className = "adm-toast bad show"; clearTimeout(lessonToast.t); lessonToast.t = setTimeout(() => (t.className = "adm-toast"), 4500); };
  const completeErr = (e) => { const m = String((e && e.message) || ""); return /subscription/.test(m) ? bi("لا يوجد اشتراك نشط في هذه الدورة، لذا لم يُحفظ إكمال الدرس.", "No active subscription for this course, so the lesson was not saved as complete.") : /suspended/.test(m) ? bi("حسابك موقوف حاليًا، لذا لا يُحفظ التقدم.", "Your account is suspended, so progress is not saved.") : /not available/.test(m) ? bi("هذا الدرس غير متاح حاليًا.", "This lesson is not available right now.") : bi("تعذّر حفظ إكمال الدرس. حاول مرة أخرى.", "Could not save lesson completion. Please try again."); };
  const RESTART_MSG = "سيُمسح تقدمك في كل دروس هذه الدورة لتبدأ من جديد، وستحتاج إلى إكمالها مرة أخرى للحصول على الشهادة. تبقى الدروس متاحة دائمًا للمراجعة. هل تريد المتابعة؟";
  const nextLesson = (c) => { const d = doneSet(c.id), l = leaves(c).find((x) => !d.has(x.idx)); return l ? l.idx : -1; };
  /* قائمة الدروس: الأقسام (lvl 0 ذات فصول) عناوين، والفصول (lvl 1) متداخلة تحتها */
  const lessonList = (c, d, cur) => c.lessons.map((l) => {
    const cls = l.group ? "grp" : l.lvl === 1 ? "sub" : isSectionTitle(l.title) ? "grp" : "", on = cur === l.idx ? ' aria-current="page" style="border-color:var(--teal);background:#eefaf8"' : "";
    return `<li class="${cls}"><a href="#/lesson/${c.id}/${l.idx}"${on}>${l.group ? "" : `<span class="dot ${d.has(l.idx) ? "done" : ""}">${d.has(l.idx) ? "✓" : ""}</span>`}<span class="t">${esc(TT(l.title))}</span>${l.group ? "" : `<small>${l.type === "file" ? (l.pages ? N(l.pages) + " صفحة" : "ملف") : DUR.text(l, "دقيقة")}</small>`}</a></li>`; }).join("");

  /* ---------- shared pieces ---------- */
  function setTitle(t) { document.title = (t ? t + " | " : "") + window.SITE.name; }

  /* ---------- views ---------- */
  const ic = window.ic;
  const CICON = { pm101: "clipboard", pm201: "calendar", pm301: "shield", pm401: "loop" };

  function coursePage(id) {
    const c = course(id); if (!c) return notFound();
    setTitle(TT(c.title));
    const d = doneSet(id), p = pct(c), nx = nextLesson(c), nxPos = leaves(c).findIndex((l) => l.idx === nx);
    const cta = nx >= 0 ? `<a class="btn" href="#/lesson/${id}/${nx}">${d.size ? "تابع الدروس" : "ابدأ الدرس الأول"}</a>`
      : (() => { const pg = progOfUnit(id), nu = pg ? progUnits(pg).find((u) => !complete(u)) : null; return nu ? `<a class="btn" href="#/course/${nu.id}">انتقل إلى الوحدة التالية</a>` : ""; })();
    view.innerHTML = `
    <div class="page-head" style="border-top:6px solid ${c.color}"><div class="wrap">
      <div class="crumbs"><a href="#/programs">البرامج</a> / ${esc(TT(c.title))}</div>
      <h1 style="font-size:2.2rem">${esc(TT(c.title))}</h1>
      <p style="max-width:720px;color:var(--ink2)">${c.summary}</p>
      <div class="meta"><span class="tag">${c.level}</span><span>${N(c.lessons.length)} دروس</span><span>${N(c.hours)} ساعات</span></div>
      <div class="row">${cta}</div>
    </div></div>
    <div class="wrap two">
      <div><h2>محتوى الوحدة</h2><ul class="syl">
        ${lessonList(c, d, -1)}
        ${c.quiz.length ? `<li><a href="#/quiz/${id}"><span class="dot ${passed(id) ? "done" : ""}">${passed(id) ? "✓" : "؟"}</span><span class="t">الاختبار النهائي</span><small>${N(c.quiz.length)} أسئلة</small></a></li>` : ""}
      </ul></div>
      <aside class="panel"><h3>ستتعلم</h3><ul class="ticks">${c.outcomes.map((o) => `<li>${o}</li>`).join("")}</ul>
        <h3 style="margin-top:20px">تقدمك</h3><div class="bar-p"><i style="width:${p}%"></i></div><small>${N(p)}٪ مكتمل</small>
        ${(() => { const pg = progOfUnit(id); if (!pg) return ""; const any = progUnits(pg).some((u) => doneSet(u.id).size), first = progUnits(pg)[0], fl = first && leaves(first)[0]; return (progComplete(pg) ? "" : `<p class="muted" style="margin-top:14px"><small>تُمنح شهادة واحدة عند إتمام كل وحدات الدورة.</small></p>`) + (fl && progComplete(pg) ? `<p style="margin-top:10px"><a class="btn alt" href="#/lesson/${first.id}/${fl.idx}">مراجعة الدروس</a></p>` : "") + (any ? `<p style="margin-top:10px"><button type="button" class="btn alt" id="restart-prog" data-pid="${pg.id}">↻ ابدأ الدورة من جديد</button></p>` : ""); })()}
      </aside>
    </div>`;
    const rb = $("#restart-prog"); if (rb) rb.onclick = async () => { if (!confirm(RESTART_MSG)) return; const pid = rb.dataset.pid, pg = (window.PROGRAMS || []).find((p) => p.id === pid); await restartProgram(pid); const first = pg && pg.courses[0]; location.hash = "#/course/" + (first || id); route(); };
  }

  /* ملف الدرس المرتبط برابط Google Drive: يُقرأ داخل الموقع فقط (قارئ PDF بنسخة مختومة بالبريد) وزر تنزيل باسم الملف؛ لا فتح خارجي للرابط */
  const isDriveLesson = (l) => l.type === "file" && /^https:\/\/drive\.google\.com\/file\/d\/[\w-]{10,}/.test(l.link_url || "");
  function driveEmbed(l) {
    if (!isDriveLesson(l)) return "";
    return `<section class="lf-drive" id="lf-drive" style="margin:14px 0"><div class="lf-dtb no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><button type="button" class="btn sm" id="lfd-dl" aria-label="تنزيل ${esc(l.title)}">⬇ ${esc(l.title)}</button></div><div class="lf-reader" id="lfd-rd"></div></section>`;
  }
  function lessonPage(id, idx) {
    const c = course(id), pos = c ? c.lessons.findIndex((x) => x.idx === +idx) : -1;
    if (!c || pos < 0) return notFound();
    const l = c.lessons[pos], d = doneSet(id); idx = l.idx;
    setTitle(l.title);
    /* التنقل عبر كل وحدات البرنامج: السابق/التالي يعبران حدود الوحدات */
    const prog = (window.PROGRAMS || []).find((p) => p.courses.includes(id)), units = prog ? prog.courses.map(course).filter(Boolean) : [c], ui = units.findIndex((u) => u.id === id);
    const prevRef = c.lessons[pos - 1] ? { u: id, i: c.lessons[pos - 1].idx } : ui > 0 && units[ui - 1].lessons.length ? { u: units[ui - 1].id, i: units[ui - 1].lessons[units[ui - 1].lessons.length - 1].idx } : null;
    const nextRef = c.lessons[pos + 1] ? { u: id, i: c.lessons[pos + 1].idx } : ui >= 0 && units[ui + 1] && units[ui + 1].lessons.length ? { u: units[ui + 1].id, i: units[ui + 1].lessons[0].idx } : null;
    const last = !nextRef, href = (r) => `#/lesson/${r.u}/${r.i}`, endHref = `#/course/${id}`;
    let tailHref = null;
    const vnav = `<nav class="vnav no-print" aria-label="التنقل بين الدروس">${prevRef ? `<a class="btn alt" href="${href(prevRef)}">→ السابق</a>` : "<span></span>"}<a class="btn" href="${nextRef ? href(nextRef) : endHref}">${nextRef ? "التالي ←" : "إنهاء ←"}</a></nav>`;
    const unitStat = (u) => { const lf = leaves(u), dn = doneSet(u.id); return { done: lf.filter((x) => dn.has(x.idx)).length, total: lf.length }; };
    const all = units.reduce((a, u) => { const t = unitStat(u); return { done: a.done + t.done, total: a.total + t.total }; }, { done: 0, total: 0 }), allPct = all.total ? Math.round((all.done / all.total) * 100) : 0;
    const side = `<div class="lsb-wrap no-print"><a class="btn alt lsb-back" id="lsb-back" href="${prog ? "#/dashboard/c/" + prog.id : "#/dashboard"}">→ رجوع</a><button type="button" class="btn lsb-toggle" id="lsb-toggle" aria-expanded="false" aria-controls="lsb-list"><span>☰ قائمة الدروس</span><small>${N(all.done)}/${N(all.total)}</small></button><aside class="side panel lsb" id="lsb-list"><header class="lsb-h"><a class="lsb-prog-t" href="#/course/${id}">${esc(prog ? (prog.name && prog.name.ar) || prog.code : c.title)}</a><div class="lsb-pr"><div class="bar-p"><i style="width:${allPct}%"></i></div><small>${N(all.done)}/${N(all.total)} · ${N(allPct)}٪</small></div><ul class="lsb-facts"><li><b>${N(units.length)}</b><small>وحدات</small></li><li><b>${N(all.done)}</b><small>درس مكتمل</small></li><li><b>${N(all.total - all.done)}</b><small>متبقٍ</small></li>${prog && progHours(prog) ? `<li><b>${HM(progHours(prog))}</b><small>مدة الدورة</small></li>` : ""}</ul>${prog && all.done ? `<button type="button" class="lsb-restart" id="lsb-restart">↻ ابدأ من جديد</button>` : ""}<button type="button" class="lsb-all" id="lsb-all">طيّ/فتح كل الوحدات</button></header>
        ${units.map((u, n) => { const t = unitStat(u); return `<details class="lsb-u ${u.id === id ? "lcur" : ""}" ${u.id === id ? "open" : ""}><summary><span class="lsb-n ${t.total && t.done === t.total ? "ok" : ""}">${t.total && t.done === t.total ? "✓" : ""}</span><span class="lsb-t">${esc(TT(u.title))}</span><small>${N(t.done)}/${N(t.total)}${DUR.total(u.lessons, "د") ? " · " + DUR.total(u.lessons, "د") : ""}</small><i class="lsb-chev" aria-hidden="true"></i></summary><ul class="syl">${lessonList(u, doneSet(u.id), u.id === id ? idx : -1)}</ul></details>`; }).join("")}</aside></div>`;
    view.innerHTML = `<div class="wrap lesson-wrap">
      ${side}
      <article class="article">
        <div class="crumbs">${l.type === "file" ? (l.pages ? N(l.pages) + " صفحة" : "ملف") : DUR.text(l, "دقيقة")}</div>
        <h1>${esc(TT(l.title))}</h1>${l.video_url ? CLOUD.videoEmbed(l.video_url) + vnav : ""}${l.html || ""}${driveEmbed(l)}${l.link_url && /^https?:\/\//.test(l.link_url) && !isDriveLesson(l) ? `<p><a class="btn alt" href="${esc(l.link_url)}" target="_blank" rel="noopener noreferrer">رابط مرتبط بالدرس ↗</a></p>` : ""}
        <section class="lfiles" id="lfiles" data-u="${esc(id)}" data-i="${idx}" aria-labelledby="lfiles-h" hidden></section>
        <div class="pager">
          ${prevRef ? `<a class="btn alt" href="${href(prevRef)}">→ الدرس السابق</a>` : "<span></span>"}
          <button class="btn" id="mark">${l.group ? "التالي" : d.has(idx) ? "تم إكماله ✓" : last ? "أكمل الدرس" : "أكمل الدرس والتالي"}</button>
        </div>
      </article></div>`;
    if (window.YTU) YTU.mount(view);
    /* بدء عدّاد الدرس على الخادم (أول فتح فقط)؛ لا يؤثر على العرض إن فشل */
    if (!l.group && !d.has(idx) && window.CLOUD && CLOUD.user) CLOUD.openLesson(id, idx).catch(() => {});
    let auto = false; /* انتقال بسبب انتهاء الفيديو: الدرس التالي يبدأ من نفسه */
    const stay = () => { auto = false; if (window.YTU) YTU.exitFull(); };
    $("#mark").onclick = async () => {
      const mk = $("#mark"), go = () => { if (auto && window.YTU) YTU.autoNext(); window.NAV.go(tailHref || (nextRef ? href(nextRef) : endHref)); };
      if (l.group || doneSet(id).has(idx)) return go();
      if (window.CLOUD && CLOUD.enabled && CLOUD.user) {
        mk.disabled = true;
        try {
          let r = await CLOUD.completeLesson(id, idx);
          /* إن لم يكن فتح الدرس قد سُجّل، يسجّله الخادم في المحاولة الأولى ويقبل الثانية */
          if (!r.done) r = await CLOUD.completeLesson(id, idx);
          if (!r.done) { mk.disabled = false; stay(); return lessonToast(completeErr()); }
        } catch (e) {
          /* رفض من الخادم: لا نعرض الدرس مكتملًا. انقطاع الشبكة: نحفظه محليًا ويُعاد إرساله عند الدخول التالي */
          if (!CLOUD.isNetErr(e)) { mk.disabled = false; stay(); return lessonToast(completeErr(e)); }
        }
      }
      const s = doneSet(id); s.add(idx); S.done[id] = [...s]; save();
      if (!mk.isConnected) return;
      /* علامة الصح تظهر على الدرس الحالي قبل الانتقال */
      mk.textContent = "تم إكماله ✓";
      view.querySelectorAll('.lsb a[href="#/lesson/' + id + "/" + idx + '"] .dot').forEach((x) => { x.classList.add("done"); x.textContent = "✓"; });
      setTimeout(() => { if (mk.isConnected) go(); }, 900);
    };
    /* انتهى الفيديو: نفس زر «أكمل الدرس والتالي» */
    const vb = view.querySelector(".lesson-wrap .yt-box");
    /* زر «الدرس التالي» بجانب الإيقاف: نفس رابط «التالي» أسفل الفيديو (تخطٍّ بلا تسجيل إكمال) */
    if (vb && nextRef) {
      vb.setAttribute("data-next", "1");
      vb.addEventListener("yt:next", () => { const a = view.querySelector(".vnav a.btn:not(.alt)"); if (!a) return; YTU.autoNext(); window.NAV.go(a.getAttribute("href")); });
    }
    if (vb) vb.addEventListener("yt:ended", () => { const mk = $("#mark"); if (!vb.isConnected || !mk || mk.disabled) return; auto = true; mk.click(); });
    const lt = $("#lsb-toggle"); if (lt) lt.onclick = () => { const w = lt.closest(".lsb-wrap"), o = w.classList.toggle("open"); lt.setAttribute("aria-expanded", String(o)); if (o) { const cur = w.querySelector("a[aria-current=page]"); if (cur) setTimeout(() => cur.scrollIntoView({ block: "center" }), 50); } };
    const lrs = $("#lsb-restart"); if (lrs) lrs.onclick = async () => { if (!confirm(RESTART_MSG)) return; await restartProgram(prog.id); location.hash = "#/lesson/" + units[0].id + "/" + (leaves(units[0])[0] || {}).idx; route(); };
    const lbk = $("#lsb-back"); if (lbk) lbk.onclick = (e) => { e.preventDefault(); goBack(); };
    const lall = $("#lsb-all"); if (lall) lall.onclick = () => { const ds = [...document.querySelectorAll(".lsb-u")], open = ds.some((x) => !x.open); ds.forEach((x) => (x.open = open)); };
    const curEl = document.querySelector(".lsb a[aria-current=page]"); if (curEl && window.innerWidth > 900) setTimeout(() => curEl.scrollIntoView({ block: "center" }), 0);
    lessonFilesCard(id, idx, l.type === "file");
    if (isDriveLesson(l)) { const rdh = $("#lfd-rd"), dlb = $("#lfd-dl"), ref = { lesson: { unit: id, idx }, file_name: l.title + ".pdf" }; if (rdh) pdfReader(rdh, ref);
      if (dlb) dlb.onclick = async () => { const t = dlb.textContent; dlb.disabled = true; dlb.textContent = "جارٍ التحضير…"; try { await CLOUD.deliverFile(ref); } catch (x) { lessonToast(x && x.message ? x.message : "تعذّر تنزيل الملف."); } dlb.disabled = false; dlb.textContent = t; }; }
    /* آخر درس في الوحدة: «التالي» ينتقل إلى الأنشطة (البطاقات ثم الخريطة) ثم صفحة إكمال الوحدة، لا إلى الوحدة التالية مباشرة */
    if (prog && !c.lessons[pos + 1] && window.UPATH && window.CLOUD && CLOUD.user) UPATH.tail(prog.id, id).then((h) => { if (!h || location.hash.indexOf("#/lesson/" + id + "/") !== 0) return; tailHref = h; const vn = view.querySelector(".vnav a.btn:not(.alt)"); if (vn) { vn.setAttribute("href", h); vn.textContent = h.indexOf("#/resource/") === 0 ? "الأنشطة ←" : "إكمال الوحدة ←"; } }).catch(() => {});
    /* حماية المحتوى (النسخ/العلامة المائية/التسجيل) للمتدرب؛ تتجاهلها وحدة PROT للمدير وتعمل بإعدادات الخادم */
    if (window.PROT) PROT.mount(document.querySelector(".lesson-wrap .article"), { course: id, lesson: idx });
    window.scrollTo(0, 0);
  }

  /* بطاقة «ملفات الدرس»: تُجلب بعد الرسم (RLS تحدد من يراها) وتُخفى إن لم توجد ملفات */
  /* قارئ PDF مضمّن: النسخة المختومة تُجلب عبر خدمة التسليم ثم تُرسم صفحاتها (pdf.js) داخل الصفحة بتحميل كسول */
  async function pdfReader(host, f) {
    host.innerHTML = '<p class="db-muted" aria-busy="true">جارٍ تحضير الملف للقراءة…</p>'; host.hidden = false;
    try {
      const [lib, blob] = await Promise.all([window.PDFWM.libJs(), CLOUD.deliverBytes(f.lesson ? f : { id: f.id })]);
      const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
      if (!host.isConnected) return;
      host.innerHTML = `<div class="pdf-tb no-print" dir="rtl" style="display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap;margin-bottom:8px"><button type="button" class="btn alt sm" data-z="-1" aria-label="تصغير">−</button><span class="db-muted" data-zl aria-live="polite">100%</span><button type="button" class="btn alt sm" data-z="1" aria-label="تكبير">+</button><button type="button" class="btn alt sm" data-z="0">ملاءمة العرض</button><button type="button" class="btn alt sm" data-fs>⛶ ملء الشاشة</button><span class="db-muted">${N(doc.numPages)} صفحة</span></div><div class="pdf-rd" dir="ltr" aria-label="${esc(f.file_name)}" style="overflow:auto;max-height:min(85vh,1000px)"></div>`;
      const box = host.querySelector(".pdf-rd"), zl = host.querySelector("[data-zl]"), first = await doc.getPage(1), v1 = first.getViewport({ scale: 1 });
      let zoom = 1, io = null;
      const paint = () => {
        if (io) io.disconnect(); box.textContent = ""; zl.textContent = Math.round(zoom * 100) + "%";
        const W = Math.min(box.clientWidth || 800, 1000) * zoom;
        io = new IntersectionObserver((es) => es.forEach((en) => { if (!en.isIntersecting) return; io.unobserve(en.target); const n = +en.target.dataset.p; doc.getPage(n).then((pg) => { if (!en.target.isConnected) return; const sc = W / pg.getViewport({ scale: 1 }).width, vp = pg.getViewport({ scale: sc * Math.min(2, window.devicePixelRatio || 1) }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.style.cssText = "width:100%;height:auto;display:block"; en.target.textContent = ""; en.target.appendChild(cv); pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }); }); }), { root: box, rootMargin: "600px 0px" });
        for (let n = 1; n <= doc.numPages; n++) { const d = document.createElement("div"); d.className = "pdf-pg"; d.dataset.p = n; d.style.cssText = `width:${W}px;margin:0 auto 10px;aspect-ratio:${v1.width} / ${v1.height};background:#fff;border:1px solid var(--line,#ddd);border-radius:6px;overflow:hidden;display:grid;place-content:center;color:#94a3b8`; d.textContent = n; box.appendChild(d); io.observe(d); }
      };
      host.querySelector(".pdf-tb").onclick = (e) => {
        const z = e.target.closest("[data-z]"), fs = e.target.closest("[data-fs]");
        if (z) { const d = +z.dataset.z; zoom = d === 0 ? 1 : Math.max(0.5, Math.min(3, Math.round((zoom + d * 0.25) * 100) / 100)); paint(); }
        else if (fs) { if (document.fullscreenElement) document.exitFullscreen(); else if (host.requestFullscreen) host.requestFullscreen().catch(() => {}); }
      };
      host.style.background = "var(--bg,#fff)";
      paint();
    } catch (x) { host.innerHTML = `<p class="badc">${esc(x && x.message && !/^(Failed|Load|Network)/i.test(x.message) ? x.message : "تعذّر عرض الملف للقراءة.")}</p>`; }
  }
  async function lessonFilesCard(unit, idx, auto) {
    if (!window.CLOUD || !CLOUD.enabled || !CLOUD.user || !CLOUD.lessonFiles) return;
    const isPdfF = (f) => !!(window.PDFWM && window.PDFWM.isPdf(f.file_name, f.mime_type));
    let files = [];
    try { files = await CLOUD.lessonFiles(unit, idx); } catch (x) { return; }
    const box = $("#lfiles");
    if (!box || box.dataset.u !== String(unit) || box.dataset.i !== String(idx) || !files.length) return;
    box.innerHTML = `<h2 id="lfiles-h">ملفات الدرس <small>(${N(files.length)})</small></h2><ul class="lf-items">${files.map((f) => `<li class="lf-item"><span class="lf-ic lf-${CLOUD.fileKind(f.file_name, f.mime_type)}" aria-hidden="true">${esc(CLOUD.fileTag(f.file_name, f.mime_type))}</span><span class="lf-meta"><b dir="auto">${esc(f.file_name)}</b><small>${esc(CLOUD.fileTag(f.file_name, f.mime_type))} · <span dir="ltr">${esc(CLOUD.fmtSize(f.size_bytes))}</span></small></span><button type="button" class="btn alt sm lf-dl" data-id="${esc(f.id)}" data-mime="${esc(f.mime_type || "")}" data-path="${esc(f.storage_path)}" data-src="${esc(f.source || "supabase")}" data-name="${esc(f.file_name)}" aria-label="تنزيل ${esc(f.file_name)}">⬇ تنزيل</button>${isPdfF(f) ? `<button type="button" class="btn sm lf-read" data-id="${esc(f.id)}" data-name="${esc(f.file_name)}">📖 قراءة</button>` : ""}</li>`).join("")}</ul><div class="lf-reader" hidden></div>`;
    box.hidden = false;
    const rd = box.querySelector(".lf-reader"), openRd = (b) => { const on = rd.dataset.id === b.dataset.id && !rd.hidden; if (on) { rd.hidden = true; rd.innerHTML = ""; rd.dataset.id = ""; b.textContent = "📖 قراءة"; return; } box.querySelectorAll(".lf-read").forEach((x) => (x.textContent = "📖 قراءة")); rd.dataset.id = b.dataset.id; b.textContent = "✕ إخفاء"; pdfReader(rd, { id: b.dataset.id, file_name: b.dataset.name }); };
    if (auto) { const b0 = box.querySelector(".lf-read"); if (b0) openRd(b0); }
    box.onclick = async (e) => {
      const rb = e.target.closest(".lf-read"); if (rb) { openRd(rb); return; }
      const btn = e.target.closest(".lf-dl"); if (!btn || btn.disabled) return;
      const label = btn.textContent; btn.disabled = true; btn.textContent = "جارٍ التحضير…";
      try {
        /* PDF وأي مصدر خارجي: عبر خدمة التسليم المركزية (تحقق + ختم على الخادم). غيرها: رابط موقّع مؤقت */
        if (btn.dataset.mime === "application/pdf" || /\.pdf$/i.test(btn.dataset.name || "") || (btn.dataset.src && btn.dataset.src !== "supabase")) { await CLOUD.deliverFile({ id: btn.dataset.id, file_name: btn.dataset.name }); btn.disabled = false; btn.textContent = label; return; }
        const url = await CLOUD.fileUrl(btn.dataset.path, btn.dataset.name);
        const a = document.createElement("a"); a.href = url; a.rel = "noopener"; a.setAttribute("download", btn.dataset.name); document.body.appendChild(a); a.click(); a.remove();
      } catch (x) { alert(x && x.message && !/^(Failed|Load|Network)/i.test(x.message) ? x.message : "تعذّر تنزيل الملف. تأكد من اتصالك أو من صلاحية اشتراكك ثم حاول مجددًا."); }
      btn.disabled = false; btn.textContent = label;
    };
  }

  function quizPage(id) {
    const c = course(id); if (!c) return notFound();
    setTitle("اختبار " + c.title);
    const qs = c.shuffle ? [...c.quiz].sort(() => Math.random() - 0.5) : c.quiz;
    const need = c.passScore || window.SITE.passScore, prev = S.quiz[id];
    view.innerHTML = `<div class="wrap" style="max-width:820px;padding-block:32px">
      <div class="crumbs"><a href="#/course/${id}">${c.title}</a> / الاختبار النهائي</div>
      <h1 style="font-size:2rem">الاختبار النهائي</h1>
      <p style="color:var(--muted)">النجاح بنسبة ${N(need)}٪ أو أكثر.${prev ? ` أفضل نتيجة سابقة: ${N(prev.score)}٪.` : ""}</p>
      <form id="qf" novalidate>
        ${qs.map((q, i) => `<fieldset class="q" style="border:1px solid var(--line)" data-i="${i}"><legend style="display:none">السؤال ${N(i + 1)}</legend>
          <h3>${N(i + 1)}. ${q.q}</h3>
          ${q.options.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"> <span>${o}</span></label>`).join("")}
          <div class="why" hidden></div></fieldset>`).join("")}
        <p id="warn" class="badc" role="alert" hidden>أجب عن جميع الأسئلة أولًا.</p>
        <button class="btn" type="submit" id="sub">تسليم الإجابات</button>
      </form><div id="res"></div></div>`;
    window.scrollTo(0, 0);
    $("#qf").onsubmit = (e) => {
      e.preventDefault();
      const picks = qs.map((_, i) => { const r = document.querySelector(`input[name=q${i}]:checked`); return r ? +r.value : -1; });
      if (picks.includes(-1)) { $("#warn").hidden = false; return; }
      $("#warn").hidden = true;
      let ok = 0;
      qs.forEach((q, i) => {
        const fs = document.querySelector(`fieldset[data-i="${i}"]`);
        const opts = fs.querySelectorAll(".opt");
        opts.forEach((o, j) => { o.classList.toggle("right", j === q.answer); if (j === picks[i] && j !== q.answer) o.classList.add("wrong"); o.querySelector("input").disabled = true; });
        const w = fs.querySelector(".why"); w.hidden = false; w.textContent = (picks[i] === q.answer ? "إجابة صحيحة. " : "الصحيح: " + q.options[q.answer] + ". ") + q.why;
        if (picks[i] === q.answer) ok++;
      });
      const score = Math.round((ok / qs.length) * 100), pass = score >= need;
      const old = S.quiz[id] || {};
      S.quiz[id] = { score: Math.max(score, old.score || 0), passed: pass || !!old.passed }; save(); if (window.CLOUD && CLOUD.user) CLOUD.pushQuiz(id, S.quiz[id]);
      $("#sub").hidden = true;
      $("#res").innerHTML = `<div class="panel result"><div class="score ${pass ? "pass" : "fail"}">${N(score)}٪</div>
        <p>${pass ? "أحسنت! اجتزت الاختبار." : "لم تبلغ درجة النجاح بعد، راجع الدروس وأعد المحاولة."} (${N(ok)} من ${N(qs.length)})</p>
        <div class="row" style="justify-content:center">
          
          ${pass && !complete(c) ? `<a class="btn" href="#/course/${id}">أكمل بقية الدروس للحصول على الشهادة</a>` : ""}
          ${!pass ? `<a class="btn" href="#/quiz/${id}" onclick="setTimeout(()=>location.reload(),0)">أعد المحاولة</a><a class="btn alt" href="#/lesson/${id}/${c.lessons.length ? c.lessons[0].idx : 0}">راجع الدروس</a>` : ""}
        </div></div>`;
      $("#res").scrollIntoView({ behavior: "smooth", block: "center" });
    };
  }

  function dashboard(p) {
    setTitle("لوحتي");
    if (!S.name) return welcome("#/dashboard");
    const onReset = async () => { if (confirm("سيتم حذف الاسم والتقدم والنتائج من هذا الجهاز وتسجيل خروجك. يبقى تقدمك محفوظًا في حسابك ويعود عند الدخول مجددًا. هل أنت متأكد؟")) { await flushAll(); if (window.CLOUD && CLOUD.user) CLOUD.signOut(); Object.keys(S).forEach((k) => delete S[k]); Object.assign(S, { name: "", done: {}, quiz: {} }); save(); HOME.renderShell(); location.hash = "#/"; } };
    window.DASH.mount(view, { onReset, sub: p && p[1] === "c" && p[2] ? { pid: p[2], sec: p[3] || "" } : null });
  }

  /* تعيين كلمة مرور جديدة بعد الضغط على رابط الاستعادة المرسل بالبريد */
  /* حساب Google جديد: يحتاج الاسم والهاتف والدولة والمدينة قبل المتابعة */
  function needsProfile() {
    const u = window.CLOUD && CLOUD.enabled && CLOUD.user, p = window.CLOUD && CLOUD.profile; if (!u || !p) return false;
    const g = (u.app_metadata && u.app_metadata.provider === "google") || (u.identities || []).some((i) => i.provider === "google");
    return !!g && !(p.full_name && p.phone && p.country && p.city);
  }
  function completePage() {
    setTitle("إكمال بيانات الحساب");
    if (!needsProfile()) { location.replace("#/dashboard"); return; }
    const p = CLOUD.profile;
    view.innerHTML = `<div class="welcome panel"><h2>أكمل بيانات حسابك</h2><p style="color:var(--muted)">أنشأتَ حسابك بـGoogle. نحتاج بعض البيانات قبل المتابعة.</p><form id="cpf"><label for="cp-n">الاسم الكامل</label><input id="cp-n" type="text" maxlength="80" required autocomplete="name" dir="ltr" lang="en" placeholder="AHMED MOHAMED ALI" value="${esc(p.full_name || "")}"><small class="muted name-note">يُكتب الاسم بالإنجليزية مطابقًا لجواز السفر تمامًا (يظهر على الشهادة).</small><label for="cp-p">رقم الهاتف</label><input id="cp-p" type="tel" required minlength="5" maxlength="25" autocomplete="tel" dir="ltr" placeholder="+218 9X XXX XXXX" value="${esc(p.phone || "")}"><div class="auth-2c"><div><label for="cp-c">الدولة</label><select id="cp-c" required autocomplete="country-name">${window.countryOptions(p.country || "", true)}</select></div><div><label for="cp-t">المدينة</label><input id="cp-t" type="text" required maxlength="60" autocomplete="address-level2" value="${esc(p.city || "")}"></div></div><p class="muted" id="cp-m" role="alert"></p><button class="btn btn-gold" type="submit">حفظ ومتابعة</button> <button class="btn btn-line" type="button" id="cp-out">تسجيل الخروج</button></form></div>`;
    $("#cp-n").focus();
    $("#cp-out").onclick = logout;
    $("#cpf").onsubmit = async (e) => {
      e.preventDefault(); const m = $("#cp-m"), btn = $("#cpf button[type=submit]"), nm = window.passportName($("#cp-n").value), ph = $("#cp-p").value.trim(), co = $("#cp-c").value, ci = $("#cp-t").value.trim();
      if (!nm) { m.textContent = window.passportNameMsg(); return; }
      if (!co || !ci) { m.textContent = "أكمل كل الحقول."; return; }
      if (!/^[0-9+() -]{5,25}$/.test(ph)) { m.textContent = "رقم الهاتف غير صالح (أرقام و + و - فقط)."; return; }
      m.textContent = ""; btn.disabled = true;
      try {
        const r = await CLOUD.client.from("profiles").update({ full_name: nm, phone: ph, country: co, city: ci }).eq("id", CLOUD.user.id);
        if (r.error) { m.textContent = "تعذّر الحفظ. حاول مرة أخرى."; return; }
        S.name = nm; save(); await CLOUD.loadProfile(); HOME.renderShell(); location.hash = "#/dashboard";
      } finally { btn.disabled = false; }
    };
  }
  function resetPage() {
    setTitle("كلمة مرور جديدة");
    if (!(window.CLOUD && CLOUD.enabled && CLOUD.recovery && CLOUD.user)) { view.innerHTML = '<div class="welcome panel"><h2>الرابط غير صالح أو منتهٍ</h2><p style="color:var(--muted)">اطلب رابط استعادة جديدًا من صفحة تسجيل الدخول.</p><a class="btn" href="#/login">تسجيل الدخول</a></div>'; return; }
    view.innerHTML = `<div class="welcome panel"><h2>تعيين كلمة مرور جديدة</h2><form id="rsf"><label for="rp1">كلمة المرور الجديدة (10 أحرف فأكثر)</label><input type="password" id="rp1" minlength="10" required autocomplete="new-password" dir="ltr"><label for="rp2">تأكيد كلمة المرور</label><input type="password" id="rp2" minlength="10" required autocomplete="new-password" dir="ltr"><p id="rsm" role="alert" style="min-height:1.2em"></p><button class="btn" type="submit">حفظ كلمة المرور</button></form></div>`;
    $("#rp1").focus();
    $("#rsf").onsubmit = async (e) => {
      e.preventDefault(); const a = $("#rp1").value, b2 = $("#rp2").value, m = $("#rsm"), btn = $("#rsf button");
      if (a.length < 10) { m.textContent = "كلمة المرور 10 أحرف على الأقل."; return; }
      if (a !== b2) { m.textContent = "كلمتا المرور غير متطابقتين."; return; }
      m.textContent = ""; btn.disabled = true;
      try {
        if (window.pwnedCount && (await window.pwnedCount(a)) > 0) { m.dir = "auto"; m.textContent = window.pwnedMsg(); return; }
        const { error } = await CLOUD.setNewPassword(a);
        if (error) { m.textContent = "تعذّر تحديث كلمة المرور. اطلب رابطًا جديدًا وحاول مرة أخرى."; return; }
        CLOUD.recovery = false; await window.LMS.afterAuth(CLOUD.user);
      } finally { btn.disabled = false; }
    };
  }

  /* حساب أنشأه المدير: لا يُستعمل قبل تغيير الرمز المؤقت */
  const mustChange = () => !!(window.CLOUD && CLOUD.enabled && CLOUD.user && CLOUD.user.user_metadata && CLOUD.user.user_metadata.must_change_password);
  function mustChangePage() {
    setTitle("تغيير الرمز"); view.dir = "rtl"; view.lang = "ar";
    view.innerHTML = `<div class="welcome panel"><h2>غيّر الرمز المؤقت</h2><p style="color:var(--muted)">هذا أول دخول لك. اختر رمزًا جديدًا لا يعرفه غيرك للمتابعة.</p><form id="mcf"><label for="mc1">الرمز الجديد (10 أحرف فأكثر)</label><input type="password" id="mc1" minlength="10" required autocomplete="new-password" dir="ltr"><label for="mc2">تأكيد الرمز</label><input type="password" id="mc2" minlength="10" required autocomplete="new-password" dir="ltr"><p id="mcm" role="alert" style="min-height:1.2em"></p><button class="btn" type="submit">حفظ ومتابعة</button> <button class="btn btn-line" type="button" id="mc-out">تسجيل الخروج</button></form></div>`;
    $("#mc1").focus();
    $("#mc-out").onclick = async () => { await CLOUD.signOut(); location.hash = "#/login"; route(); };
    $("#mcf").onsubmit = async (e) => {
      e.preventDefault(); const a = $("#mc1").value, b2 = $("#mc2").value, m = $("#mcm"), btn = $("#mcf button[type=submit]");
      if (a.length < 10) { m.textContent = "الرمز 10 أحرف على الأقل."; return; }
      if (a !== b2) { m.textContent = "الرمزان غير متطابقين."; return; }
      m.textContent = ""; btn.disabled = true;
      try {
        if (window.pwnedCount && (await window.pwnedCount(a)) > 0) { m.dir = "auto"; m.textContent = window.pwnedMsg(); return; }
        const { data, error } = await CLOUD.setNewPassword(a);
        if (error) { m.textContent = error.code === "same_password" || /different from the old/i.test(error.message || "") ? "اختر رمزًا مختلفًا عن المؤقت." : "تعذّر تغيير الرمز. حاول مرة أخرى."; return; }
        if (data && data.user) CLOUD.user = data.user;
        await window.LMS.afterAuth(CLOUD.user); route();
      } finally { btn.disabled = false; }
    };
  }

  function welcome(back) {
    setTitle("التسجيل");
    view.innerHTML = `<div class="welcome panel"><h2>أهلًا بك 👋</h2><p style="color:var(--muted)">اكتب اسمك كما تريده أن يظهر على الشهادة. يُحفظ على جهازك فقط.</p>
      <form id="nf"><label for="nm">الاسم الكامل</label><input type="text" id="nm" maxlength="60" required autocomplete="name"><p></p><button class="btn" type="submit">متابعة</button></form></div>`;
    $("#nm").focus();
    $("#nf").onsubmit = (e) => { e.preventDefault(); const v = $("#nm").value.trim(); if (!v) return; S.name = v; save(); HOME.renderShell(); back ? (location.hash === back ? route() : (location.hash = back)) : route(); };
  }

  function certificate(id) {
    /* المعرّف هو معرّف الدورة (البرنامج)؛ ويُقبل معرّف وحدة قديم فيُحوَّل إلى دورته */
    const pg = (window.PROGRAMS || []).find((p) => p.id === id) || progOfUnit(id); if (!pg) return notFound();
    const us = progUnits(pg), pname = (pg.name && pg.name.ar) || pg.code;
    const noContent = CLOUD.enabled && !us.every((u) => CLOUD.hasAccess(u.id)); /* باقة اختبارات فقط: لا محتوى لكن الشهادة تُمنح باجتياز الاختبارات */
    if (noContent && !(CLOUD.user && CLOUD.client)) return lockedPage(us[0] ? us[0].id : id);
    const msg = (h, t) => { view.innerHTML = '<div class="welcome panel"><h2>' + h + "</h2><p>" + t + '</p><a class="btn" href="#/dashboard">لوحتي</a></div>'; };
    const show = (rec, st) => {
      setTitle("شهادة " + pname);
      view.innerHTML = '<div class="wrap cert-page"><div class="row no-print" style="justify-content:center;margin-bottom:20px"><button class="btn" onclick="window.print()">⬇ تنزيل الشهادة PDF / طباعة</button><a class="btn alt" href="#/dashboard">لوحتي</a></div>' + window.CERTV.html(rec, st, pg) + "</div>";
    };
    const local = () => ({ holder_name: S.name, issued_at: new Date().toISOString(), hours: progHours(pg), status: "valid" });
    const notYet = () => {
      const lf = us.flatMap((u) => leaves(u).map((l) => ({ u, l }))), dn = lf.filter((x) => doneSet(x.u.id).has(x.l.idx)).length, pc = lf.length ? Math.round((dn / lf.length) * 100) : 0;
      view.innerHTML = `<div class="welcome panel"><h2>الشهادة غير متاحة بعد</h2><p>تُمنح شهادة واحدة لدورة <b>${esc(pname)}</b> عند إتمام كل دروسها. تقدمك الآن ${N(pc)}٪ (${N(dn)} من ${N(lf.length)} درسًا).</p><div class="bar-p"><i style="width:${pc}%"></i></div><p></p><a class="btn" href="#/course/${us[0] ? us[0].id : id}">متابعة التعلّم</a></div>`;
    };
    if (!(CLOUD.enabled && CLOUD.user)) return msg("الشهادة غير متاحة بعد", "تظهر شهادتك هنا فور وصولها من الإدارة.");
    view.innerHTML = '<div class="adm-load"><span class="spin"></span></div>';
    const nv = window.NAV.seq;
    (async () => {
      let rec = null, st = null;
      try {
        const [r, c] = await Promise.all([CLOUD.client.from("certificates").select("*").eq("user_id", CLOUD.user.id).eq("course_id", pg.id).maybeSingle(), CLOUD.client.from("certificate_settings").select("*").eq("course_id", pg.id).maybeSingle()]);
        rec = r.data || null; st = c.data || null;
      } catch (x) {}
      if (window.NAV.stale(nv)) return;
      /* شهادة رفعها المدير من الشركة: يُنزَّل ملفها كما هو بدل تصميم المنصة */
      if (rec && rec.status !== "revoked" && /\/external-[^/]*\.pdf$/i.test(rec.pdf_path || "")) {
        msg("شهادتك جاهزة 🎓", "هذه هي الشهادة الصادرة لك. اضغط لتنزيلها.");
        const bt = document.createElement("button"); bt.type = "button"; bt.className = "btn amber"; bt.textContent = "تنزيل الشهادة (PDF)";
        bt.onclick = async () => { bt.disabled = true; try { const r = await CLOUD.client.storage.from("cert-pdfs").createSignedUrl(rec.pdf_path, 120, { download: "Certificate.pdf" }); if (r.error || !r.data) throw new Error("x"); const a = document.createElement("a"); a.href = r.data.signedUrl; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); bt.disabled = false; } catch (e) { bt.textContent = "تعذّر التنزيل، حاول لاحقًا"; } };
        (view.querySelector(".panel") || view.firstElementChild || view).appendChild(bt); return;
      }
      if (rec && rec.status === "revoked") return msg("هذه الشهادة ملغاة", "تواصل مع الإدارة لمعرفة التفاصيل.");
      return msg("الشهادة غير متاحة بعد", "تظهر شهادتك هنا فور وصولها من الإدارة.");
    })();
  }
  /* التحقق العام من شهادة برقمها: #/verify/AD-2026-001000 */
  function verifyPage(serial) {
    setTitle("التحقق من شهادة");
    const box = (inner) => { view.innerHTML = '<div class="wrap" style="max-width:720px;padding-block:40px"><div class="panel"><h1 style="margin-top:0">التحقق من شهادة</h1>' + inner + "</div></div>"; };
    const form = '<form id="vf" class="row" style="gap:8px;flex-wrap:wrap"><input id="vs" dir="ltr" placeholder="AD-2026-001000" value="' + esc(serial || "") + '" style="flex:1;min-width:200px"><button class="btn" type="submit">تحقق</button></form>';
    const bind = () => { const f = $("#vf"); if (f) f.onsubmit = (e) => { e.preventDefault(); const v = $("#vs").value.trim(); if (v) location.hash = "#/verify/" + encodeURIComponent(v); }; };
    if (!serial) { box(form); return bind(); }
    box(form + '<p class="adm-sub">جارٍ التحقق…</p>'); bind();
    const nv = window.NAV.seq;
    (async () => {
      try {
        const { data, error } = await CLOUD.client.rpc("verify_certificate", { p_serial: serial }); if (window.NAV.stale(nv)) return; if (error) throw error;
        const pr = (window.PROGRAMS || []).find((p) => p.id === (data && data.course_id)), cn = (data && data.course_title) || (pr && pr.name && pr.name.ar) || (data && data.course_id) || "";
        if (!data || data.status === "not_found") box(form + '<p class="adm-err" style="font-weight:700">❌ لا توجد شهادة بهذا الرقم.</p>');
        else if (data.status === "revoked") box(form + '<p class="adm-err" style="font-weight:700">⚠️ هذه الشهادة <b>ملغاة</b>.</p><p>' + esc(data.holder_name) + " — " + esc(cn) + "</p>");
        else box(form + '<p style="color:#15803d;font-weight:800">✅ شهادة صحيحة وسارية</p><ul><li>الاسم: <b>' + esc(data.holder_name) + "</b></li><li>الدورة: <b>" + esc(cn) + "</b></li>" + (data.cert_no != null ? "<li>رقم الشهادة: <b>" + esc(String(data.cert_no).padStart(3, "0")) + "</b></li>" : "") + "<li>تاريخ الإصدار: " + esc(new Date(data.issued_at).toLocaleDateString("ar-u-nu-latn")) + "</li>" + (data.hours ? "<li>ساعات التعلم: " + esc(data.hours) + "</li>" : "") + '<li dir="ltr" style="text-align:start">' + esc(data.serial) + "</li></ul>");
        bind();
      } catch (x) { box(form + '<p class="adm-err">تعذّر التحقق الآن. حاول لاحقًا.</p>'); bind(); }
    })();
  }

  function tools() {
    setTitle("الأدوات");
    view.innerHTML = `<div class="page-head"><div class="wrap"><h1 style="font-size:2rem;margin:0">أدوات الحساب</h1><p style="margin:0;color:var(--muted)">أدوات سريعة لتطبيق ما تعلمته.</p></div></div>
    <div class="wrap" style="padding-block:32px;display:grid;gap:28px">
      <section class="panel"><h2>حاسبة القيمة المكتسبة EVM</h2>
        <div class="fgrid">
          <div><label for="bac">الميزانية عند الإكمال BAC</label><input type="number" id="bac" value="100000" min="0"></div>
          <div><label for="pv">القيمة المخططة PV</label><input type="number" id="pv" value="50000" min="0"></div>
          <div><label for="ev">القيمة المكتسبة EV</label><input type="number" id="ev" value="40000" min="0"></div>
          <div><label for="ac">التكلفة الفعلية AC</label><input type="number" id="ac" value="45000" min="0"></div>
        </div><div class="kpis" id="evm" aria-live="polite"></div></section>
      <section class="panel"><h2>حاسبة التقدير بثلاث نقاط PERT</h2>
        <div class="fgrid">
          <div><label for="o">متفائل O</label><input type="number" id="o" value="4" min="0"></div>
          <div><label for="m">أرجح M</label><input type="number" id="m" value="6" min="0"></div>
          <div><label for="p">متشائم P</label><input type="number" id="p" value="14" min="0"></div>
        </div><div class="kpis" id="pert" aria-live="polite"></div></section>
      <section class="panel"><h2>درجة الخطر</h2>
        <div class="fgrid">
          <div><label for="pr">الاحتمال (1–5)</label><input type="number" id="pr" value="4" min="1" max="5"></div>
          <div><label for="im">الأثر (1–5)</label><input type="number" id="im" value="3" min="1" max="5"></div>
        </div><div class="kpis" id="risk" aria-live="polite"></div></section>
    </div>`;
    const v = (i) => parseFloat($("#" + i).value) || 0;
    const f = (x, d = 2) => (isFinite(x) ? (+x.toFixed(d)).toString() : "—");
    const k = (val, lab, cls = "") => `<div class="kpi"><b class="${cls}">${val}</b><span>${lab}</span></div>`;
    const calc = () => {
      const bac = v("bac"), pv = v("pv"), ev = v("ev"), ac = v("ac");
      const cpi = ac ? ev / ac : NaN, spi = pv ? ev / pv : NaN, cv = ev - ac, sv = ev - pv;
      $("#evm").innerHTML = k(f(cpi), "CPI مؤشر التكلفة", cpi >= 1 ? "good" : "badc") + k(f(spi), "SPI مؤشر الجدول", spi >= 1 ? "good" : "badc") +
        k(f(cv, 0), "CV انحراف التكلفة", cv >= 0 ? "good" : "badc") + k(f(sv, 0), "SV انحراف الجدول", sv >= 0 ? "good" : "badc") +
        k(cpi ? f(bac / cpi, 0) : "—", "EAC التقدير عند الإكمال");
      const o = v("o"), m = v("m"), p = v("p"), e = (o + 4 * m + p) / 6, sd = (p - o) / 6;
      $("#pert").innerHTML = k(f(e), "التقدير المتوقع E") + k(f(sd), "الانحراف المعياري") + k(f(e - 2 * sd) + " – " + f(e + 2 * sd), "نطاق ثقة ≈ 95٪");
      const sc = Math.min(5, Math.max(1, v("pr"))) * Math.min(5, Math.max(1, v("im")));
      $("#risk").innerHTML = k(N(sc), sc >= 15 ? "مرتفع: استجابة فورية" : sc >= 6 ? "متوسط: خطة ومتابعة" : "منخفض: مراقبة", sc >= 15 ? "badc" : sc >= 6 ? "" : "good");
    };
    view.querySelectorAll("input").forEach((i) => i.addEventListener("input", calc));
    calc();
  }

  function notFound() { view.dir = "rtl"; view.lang = "ar"; setTitle("غير موجود"); view.innerHTML = `<div class="welcome panel"><h2>الصفحة غير موجودة</h2><a class="btn" href="#/">الرئيسية</a></div>`; }

  function lockedPage(id) {
    const c = COURSES.find((x) => x.id === id);
    view.dir = "rtl"; view.lang = "ar"; setTitle("الدورة تتطلب اشتراكًا");
    view.innerHTML = `<div class="welcome panel"><h2>${c ? c.title : "هذه الدورة"} — تتطلب اشتراكًا فعّالًا</h2>
      <p>${CLOUD.user ? "لا يوجد لديك اشتراك فعّال في هذه الدورة حاليًا. تقدّمك وشهاداتك محفوظة وستعود كما هي عند تفعيل الاشتراك." : "سجّل الدخول بحسابك للوصول إلى هذه الدورة."}</p>
      <a class="btn" href="#/${CLOUD.user ? "contact" : "login"}">${CLOUD.user ? "تواصل لتفعيل الاشتراك" : "تسجيل الدخول"}</a> <a class="btn ghost" href="#/programs">كل البرامج</a></div>`;
  }

  /* ---------- router ---------- */
  const LEGACY = ["courses", "course", "lesson", "quiz", "dashboard", "certificate", "tools", "exam", "reset", "resource", "unitdone", "complete"];
  /* حاوية طباعة الإدارة: تُفعّل قاعدة الإخفاء أثناء الطباعة فقط وتُزال بعدها */
  window.addEventListener("beforeprint", () => { if (document.getElementById("adm-print")) document.documentElement.classList.add("adm-printing"); });
  window.addEventListener("afterprint", () => document.documentElement.classList.remove("adm-printing"));
  /* قبل اكتمال تحميل الدورات لا نعرف الدرس بعد: نعرض «جارٍ التحميل» بدل «الصفحة غير موجودة» أو صفحة القفل */
  let booted = false;
  function route() {
    window.NAV.begin(); document.body.classList.remove("tc-lock"); /* قفل تمرير عارض المحتوى لا ينتقل لصفحة أخرى */
    const stale = document.getElementById("adm-print"); if (stale) stale.remove();
    if (window.TS) setTimeout(window.TS.sweep, 0); /* بعد رسم الصفحة الجديدة: أزل widgets التحقق (Turnstile) التي تركت الصفحة */
    const full = location.hash.replace(/^#\/?/, ""), qi = full.indexOf("?"), h = qi < 0 ? full : full.slice(0, qi);
    const query = qi < 0 ? "" : decodeURIComponent(full.slice(qi + 1).replace(/^q=/, ""));
    const p = h.split("/");
    /* SEO: صفحات الحساب والمحتوى المدفوع لا تُفهرس (الحماية الفعلية بالصلاحيات؛ هذا وسم إضافي) */
    (function () { const priv = ["login", "register", "signup", "reset", "complete", "dashboard", "admin", "certificate", "exam", "unitdone", "lesson", "quiz", "course", "resource", "tools"].includes(p[0]); let m = document.querySelector('meta[name="robots"]'); if (!m) { m = document.createElement("meta"); m.name = "robots"; document.head.appendChild(m); } m.setAttribute("content", priv ? "noindex, nofollow" : "index, follow, max-image-preview:large"); })();
    /* فتح التطبيق المثبَّت (start_url فيه source=pwa): المستخدم المسجَّل يذهب مباشرة إلى لوحته حسب دوره */
    if (!h && /[?&]source=pwa\b/.test(location.search) && S.name) { try { history.replaceState(null, "", location.pathname); } catch (e) {} location.replace(window.CLOUD && CLOUD.isAdmin && CLOUD.isAdmin() ? "#/admin" : "#/dashboard"); return; }
    if (p[0] === "courses") { location.replace("#/programs"); return; }
    if (needsProfile() && !["complete", "privacy", "terms"].includes(p[0])) { location.replace("#/complete"); return; }
    const legacy = LEGACY.includes(p[0]);
    document.body.classList.toggle("app-wide", ["admin", "dashboard", "course", "lesson", "exam", "exams", "resource", "unitdone", "tools", "certificate"].includes(p[0]));
    view.dir = legacy ? "rtl" : HOME.dir(); view.lang = legacy ? "ar" : HOME.lang();
    HOME.setActive(["course", "lesson", "quiz", "courses", "dashboard", "certificate", "tools", "admin", "verify"].includes(p[0]) ? "none" : p[0] === "trial" ? "knowledge" : p[0]);
    /* إعدادات المنصة (js/site-settings.js): وضع الصيانة لغير المدير وإغلاق التسجيل؛ #/login و#/reset متاحان دائمًا */
    if (window.SITESET && window.SITESET.gate(view, p)) { view.dir = HOME.dir(); view.lang = HOME.lang(); finish(p); return; }
    if (mustChange() && !["privacy", "terms"].includes(p[0])) { mustChangePage(); finish(p); return; }
    if (!booted && CLOUD.enabled && p[1] && ["course", "lesson", "quiz", "certificate"].includes(p[0])) { view.innerHTML = '<div class="welcome panel"><p aria-busy="true">جارٍ تحميل المحتوى…</p></div>'; finish(p); return; }
    if (["lesson", "quiz"].includes(p[0]) && !S.name && (!CLOUD.enabled || CLOUD.hasAccess(p[1]))) { welcome("#/" + h); finish(p); return; }
    if (["course", "lesson", "quiz"].includes(p[0]) && p[1] && CLOUD.enabled && !CLOUD.hasAccess(p[1])) { lockedPage(p[1]); finish(p); return; }
    if (["course", "lesson", "quiz"].includes(p[0]) && p[1] && course(p[1]) && !CLOUD.hasContent(p[1])) {
      view.dir = "rtl"; view.lang = "ar";
      view.innerHTML = '<div class="welcome panel"><p aria-busy="true">جارٍ تحميل المحتوى…</p></div>';
      const hh = location.hash;
      CLOUD.loadContent(p[1]).then((ok) => { if (location.hash !== hh) return; if (ok) route(); else { lockedPage(p[1]); finish(p); } });
      return;
    }
    if (!legacy && HOME.page(p[0], p[1], view)) { if (p[0] === "exams" && window.EXAMS) window.EXAMS.mountList(view); finish(p); return; }
    switch (p[0]) {
      case "trial": window.TRIAL ? window.TRIAL.page(view) : notFound(); break;
      case "course": coursePage(p[1]); break;
      case "lesson": lessonPage(p[1], p[2]); break;
      case "quiz": location.replace("#/course/" + (p[1] || "")); break;
      case "exam": window.EXAMS ? (p[2] === "review" && p[3] ? window.EXAMS.review(p[3], p[1]) : window.EXAMS.take(p[1])) : notFound(); break;
      case "unitdone": window.UPATH ? window.UPATH.done(p[1], p[2]) : notFound(); break;
      case "resource": window.RES ? window.RES.view(p[1]) : notFound(); break;
      case "dashboard": dashboard(p); break;
      case "certificate": certificate(p[1]); break;
      case "verify": verifyPage(p[1] ? decodeURIComponent(p[1]) : ""); break;
      case "reset": resetPage(); break;
      case "complete": completePage(); break;
      case "tools": tools(); break;
      default: notFound();
    }
    finish(p);
  }
  /* زر «رجوع» في كل الصفحات الداخلية (المنطق في js/nav.js) */
  const goBack = () => window.NAV.back();
  function addBack(p) {
    const first = p[0] || ""; if (["", "home", "admin", "lesson"].includes(first) || (first === "exam" && view.querySelector("#ex")) || view.querySelector(".pg-backbar")) return;
    const ar = window.HOME && HOME.lang ? HOME.lang() === "ar" : true, bar = document.createElement("div"); bar.className = "pg-backbar no-print";
    bar.innerHTML = '<div class="wrap"><button type="button" class="pg-back">' + (ar ? "→ رجوع" : "← Back") + '</button></div>'; view.prepend(bar); bar.querySelector("button").onclick = goBack;
  }
  /* صفحات الاختبار تُرسم لاحقًا (غير متزامنة) وتستبدل المحتوى: نعيد شريط «رجوع» بعد كل رسم إلا أثناء أداء الاختبار (#ex) */
  { let bt = 0; new MutationObserver(() => { if (bt) return; bt = setTimeout(() => { bt = 0; const p = (location.hash || "#/").replace(/^#[/]?/, "").split("?")[0].split("/"); if (p[0] === "exam" && !view.querySelector(".pg-backbar") && !view.querySelector("#ex")) addBack(p); }, 60); }).observe(view, { childList: true }); }
  /* ارتفاع شريط الصيانة/التواصل (يختفي عند التمرير على الجوال) */
  const setTbh = () => { const t = document.querySelector(".topbar"), h = document.querySelector("#top .hdr"), st = document.documentElement.style; st.setProperty("--tbh", (t ? t.offsetHeight : 0) + "px"); st.setProperty("--hdrh", (h ? h.offsetHeight + 1 : 72) + "px"); };
  window.addEventListener("resize", setTbh); window.addEventListener("load", setTbh);
  /* مسار التنقّل (breadcrumbs): شرائح قابلة للنقر للصفحات السابقة، والأخيرة هي الصفحة الحالية */
  function crumbItems(p, last) {
    const ar = window.HOME && HOME.lang ? HOME.lang() === "ar" : true, t = (a, e) => (ar ? a : e), H = [t("الرئيسية", "Home"), "#/"], dash = [t("لوحتي", "My dashboard"), "#/dashboard"];
    const pgOf = (uid) => (window.PROGRAMS || []).find((x) => x.id === uid || (x.courses || []).includes(uid)), pName = (pg) => (pg ? (pg.code || (pg.name && (ar ? pg.name.ar : pg.name.en)) || pg.id) : "");
    const key = p[0] || "", id = p[1];
    const map = { programs: [H, [t("البرامج", "Programs")]], blog: [H, [t("المدونة", "Blog")]], about: [H, [t("حول المنصة", "About the Platform")]], institute: [H, [t("عن المعهد", "About PMI")]], stats: [H, [t("إحصائيات", "Statistics")]], install: [H, [t("ثبّت التطبيق", "Install the App")]], contact: [H, [t("تواصل معنا", "Contact")]], login: [H, [t("تسجيل الدخول", "Login")]], register: [H, [t("إنشاء حساب", "Register")]], privacy: [H, [t("سياسة الخصوصية", "Privacy")]], terms: [H, [t("الشروط والأحكام", "Terms")]], verify: [H, [t("التحقق من شهادة", "Verify certificate")]], exams: [H, dash, [t("الاختبارات", "Exams")]], tools: [H, [t("الأدوات", "Tools")]] };
    if (map[key]) return map[key];
    if (key === "dashboard" && !(p[1] === "c" && p[2])) return [H, [t("لوحتي", "My dashboard")]];
    if (key === "knowledge") return id ? [H, [t("مركز المعرفة", "Knowledge center"), "#/knowledge"], [last || id]] : [H, [t("مركز المعرفة", "Knowledge center")]];
    if (key === "article") return [H, [t("المدونة", "Blog"), "#/blog"], [last || t("مقال", "Article")]];
    if (key === "program") { const pg = pgOf(id); return [H, [t("البرامج", "Programs"), "#/programs"], [last || pName(pg) || id]]; }
    if (key === "course" || key === "lesson") { const pg = pgOf(id), u = course(id), a = [H, dash]; if (pg) a.push([pName(pg), key === "lesson" ? "#/dashboard/c/" + pg.id : "#/program/" + pg.id]); if (key === "lesson") { a.push([u ? u.title : id, "#/course/" + id]); const l = u && (u.lessons || []).find((x) => String(x.idx) === String(p[2])); a.push([last || (l ? l.title : t("الدرس", "Lesson"))]); } else a.push([last || (u ? u.title : id)]); return a; }
    if (key === "dashboard" && p[1] === "c" && p[2]) { const pg = pgOf(p[2]), secs = { guide: t("كيف تستخدم الدورة", "How to use the course"), plan: t("خطة الدراسة", "Study plan"), content: t("محتوى الدورة", "Course content"), exams: t("اختبارات الدورة ونتائجي", "Exams & results"), results: t("نتائج اختباراتي", "My results"), cert: t("شهادتي", "My certificate"), activities: t("الأنشطة", "Activities"), ai: t("المساعد الذكي", "AI Assistant") }; return p[3] ? [H, dash, [pName(pg), "#/dashboard/c/" + p[2]], [secs[p[3]] || p[3]]] : [H, dash, [pName(pg)]]; }
    if (key === "certificate") { const pg = pgOf(id); return [H, dash, [last || t("شهادة ", "Certificate ") + pName(pg)]]; }
    if (key === "exam") return [H, [t("الاختبارات", "Exams"), "#/exams"], [last || t("الاختبار", "Exam")]];
    return null;
  }
  /* لا مسار تنقل: زر رجوع واحد دائمًا (addBack) يعيد المستخدم إلى الصفحة التي جاء منها */
  function addCrumbs(p, last) { const old = view.querySelector(".pg-crumbs"); if (old) old.remove(); }
  function finish(p) {
    setTbh();
    view.classList.remove("page"); void view.offsetWidth; view.classList.add("page");
    if (p[0] !== "lesson") window.scrollTo(0, 0);
    /* الحماية (منع النسخ/التحديد/الطباعة + رصد اللقطات + علامة مائية) تشمل الدروس والاختبارات والمساعد الذكي لا غيرها */
    if (window.PROT && p[0] !== "lesson") { const sf = p[0] === "exam" ? "exam" : p[0] === "resource" ? "resource" : p[0] === "dashboard" && p[1] === "c" && p[3] === "ai" ? "ai" : null; if (sf) PROT.mount(view, { surface: sf }); else PROT.unmount(); }
    window.NAV.track(); addBack(p); addCrumbs(p);
    /* لون الدورة على صفحات الدورة (برنامج/دورة/درس/اختبار قصير/شهادة) */
    if (window.COURSE_COLOR) window.COURSE_COLOR.apply(view, ["program", "course", "lesson", "quiz", "certificate"].includes(p[0]) ? p[1] : "");
    view.focus({ preventScroll: true });
  }

  /* حفظ كل التقدم على الخادم قبل الخروج: إجابات الاختبار الجاري، ودروس مكتملة، ونتائج */
  async function flushAll() {
    try { if (window.EXAMS && EXAMS.flush) await EXAMS.flush(); } catch (e) {}
    if (window.CLOUD && CLOUD.user) { try { await Promise.all(Object.entries(S.quiz || {}).map(([id, q]) => CLOUD.pushQuiz(id, q))); } catch (e) {} }
  }
  async function logout(auto) { /* auto === true: خروج الخمول (js/idle.js) بلا سؤال */
    if (auto !== true && !confirm("هل تريد تسجيل الخروج؟ يُحفظ تقدمك في الدروس والاختبارات ويعود كما هو عند دخولك مجددًا.")) return;
    await flushAll();
    try { if (window.CLOUD && CLOUD.user) await CLOUD.signOut(auto === true ? "local" : ""); } catch (e) {}
    CLOUD.user = null; CLOUD.profile = null; CLOUD.access = null;
    Object.keys(S).forEach((k) => delete S[k]); Object.assign(S, { name: "", done: {}, quiz: {} }); save();
    HOME.renderShell(); location.hash = "#/";
    try { await CLOUD.loadAccess(); } catch (e) {}
    route();
  }

  window.LMS = {
    S, course, doneSet, pct, N, HM, complete, nextLesson, logout, addCrumbs, decorate() { const p = (location.hash || "#/").replace(/^#[/]?/, "").split("?")[0].split("/"); addBack(p); addCrumbs(p); }, progComplete, progUnits, progHours, restartProgram, COURSES: window.COURSES, route,
    setName(v) { S.name = v; save(); HOME.renderShell(); location.hash = "#/dashboard"; }
  };
  async function adopt(user) {
    /* تقدّم محلي يخص حسابًا آخر على نفس الجهاز لا يُدمج ولا يُرسل للحساب الحالي */
    if (S.uid && S.uid !== user.id) { S.done = {}; S.quiz = {}; }
    S.uid = user.id;
    S.name = (user.user_metadata && user.user_metadata.full_name) || user.email;
    const r = await CLOUD.pull();
    /* الخادم هو المرجع: الدروس المكتملة محليًا فقط (حُفظت أثناء انقطاع الشبكة) تُرسل عبر lesson_complete؛
       ما يرفضه الخادم يُزال من العرض، وما تعذّر إرساله لانقطاع الشبكة يبقى معلّقًا محليًا */
    if (!r.ok) { Object.entries(r.done).forEach(([c, a]) => { S.done[c] = [...new Set([...(S.done[c] || []), ...a])]; }); } /* تعذّرت القراءة: لا نحذف شيئًا */
    else { const merged = {}; let tries = 0;
      Object.entries(r.done).forEach(([c, a]) => (merged[c] = [...a]));
      for (const [c, a] of Object.entries(S.done || {})) {
        const have = new Set(merged[c] || []);
        for (const i of a || []) {
          if (have.has(i)) continue;
          let keep = false;
          if (tries++ < 30) { try { const x = await CLOUD.completeLesson(c, i); keep = !!(x && x.done); } catch (e) { keep = CLOUD.isNetErr(e); } }
          if (keep) have.add(i);
        }
        if (have.size) merged[c] = [...have];
      }
      S.done = merged; }
    Object.entries(r.quiz).forEach(([c, q]) => { const o = S.quiz[c]; S.quiz[c] = { score: Math.max(q.score, o ? o.score : 0), passed: q.passed || !!(o && o.passed) }; });
    await CLOUD.loadProfile(); await CLOUD.loadAccess();
    save(); HOME.renderShell();
  }
  window.LMS.kicked = () => { S.name = ""; save(); location.hash = "#/login"; location.reload(); };
  window.LMS.afterAuth = async (user) => { await adopt(user); location.hash = needsProfile() ? "#/complete" : "#/dashboard"; };
  HOME.renderShell();
  window.addEventListener("hashchange", route);
  route();
  setTimeout(() => { if (!booted) { booted = true; route(); } }, 15000); /* شبكة متعثرة: لا يبقى «جارٍ التحميل» للأبد */
  CLOUD.ready.then(async () => { if (!CLOUD.enabled) return; try { await CLOUD.loadCatalog(); if (CLOUD.user) await adopt(CLOUD.user); else await CLOUD.loadAccess(); await CLOUD.loadArticles(); try { await CLOUD.loadGlossary(); } catch (e) {} } finally { booted = true; route(); } });
})();
