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
  const pct = (c) => Math.round(((doneSet(c.id).size + (passed(c.id) ? 1 : 0)) / (c.lessons.length + 1)) * 100);
  const complete = (c) => doneSet(c.id).size === c.lessons.length && passed(c.id);
  const nextLesson = (c) => { const d = doneSet(c.id); for (let i = 0; i < c.lessons.length; i++) if (!d.has(i)) return i; return -1; };

  /* ---------- shared pieces ---------- */
  function courseCard(c) {
    const p = pct(c), started = p > 0;
    return `<article class="card"><div class="band" style="background:${c.color}"></div><div class="body">
      <div class="cico" style="--c:${c.color}">${ic(CICON[c.id] || "book", 26)}</div><span class="tag" style="align-self:flex-start">${c.level}</span>
      <h3>${c.title}</h3><p>${c.summary}</p>
      <div class="meta"><span>${N(c.lessons.length)} دروس</span><span>${N(c.hours)} ساعات</span><span>اختبار نهائي</span></div>
      ${started ? `<div class="bar-p" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></div><small>${N(p)}٪ مكتمل</small>` : ""}
      <a class="btn" href="#/course/${c.id}">${p === 100 ? "مراجعة الدورة" : started ? "تابع التعلم" : "ابدأ الدورة"}</a>
    </div></article>`;
  }

  function setTitle(t) { document.title = (t ? t + " | " : "") + window.SITE.name; }

  /* ---------- views ---------- */
  const ic = window.ic;
  const CICON = { pm101: "clipboard", pm201: "calendar", pm301: "shield", pm401: "loop" };

  function courses(q) {
    setTitle("الدورات");
    q = (q || "").trim();
    const list = q ? window.COURSES.filter((c) => (c.title + c.summary + c.lessons.map((l) => l.title).join(" ")).includes(q)) : window.COURSES;
    view.innerHTML = `<div class="page-head"><div class="wrap"><h1 style="font-size:2rem;margin:0">${q ? "نتائج البحث: " + esc(q) : "كل الدورات"}</h1><p style="margin:0;color:var(--muted)">${q ? N(list.length) + " نتيجة" : "اختر الدورة المناسبة لمستواك."}</p></div></div>
    <section class="block" style="padding-top:32px"><div class="wrap">${list.length ? `<div class="grid">${list.map(courseCard).join("")}</div>` : "<p>لا توجد نتائج مطابقة.</p>"}</div></section>`;
  }

  function coursePage(id) {
    const c = course(id); if (!c) return notFound();
    setTitle(c.title);
    const d = doneSet(id), p = pct(c), nx = nextLesson(c);
    const cta = nx >= 0 ? `<a class="btn" href="#/lesson/${id}/${nx}">${d.size ? "تابع من الدرس " + N(nx + 1) : "ابدأ الدرس الأول"}</a>`
      : passed(id) ? `<a class="btn amber" href="#/certificate/${id}">عرض الشهادة</a>` : `<a class="btn" href="#/quiz/${id}">ابدأ الاختبار النهائي</a>`;
    view.innerHTML = `
    <div class="page-head" style="border-top:6px solid ${c.color}"><div class="wrap">
      <div class="crumbs"><a href="#/courses">الدورات</a> / ${c.title}</div>
      <h1 style="font-size:2.2rem">${c.title}</h1>
      <p style="max-width:720px;color:var(--ink2)">${c.summary}</p>
      <div class="meta"><span class="tag">${c.level}</span><span>${N(c.lessons.length)} دروس</span><span>${N(c.hours)} ساعات</span></div>
      <div class="row">${cta}</div>
    </div></div>
    <div class="wrap two">
      <div><h2>محتوى الدورة</h2><ul class="syl">
        ${c.lessons.map((l, i) => `<li><a href="#/lesson/${id}/${i}"><span class="dot ${d.has(i) ? "done" : ""}">${d.has(i) ? "✓" : N(i + 1)}</span><span class="t">${l.title}</span><small>${N(l.mins)} دقيقة</small></a></li>`).join("")}
        <li><a href="#/quiz/${id}"><span class="dot ${passed(id) ? "done" : ""}">${passed(id) ? "✓" : "؟"}</span><span class="t">الاختبار النهائي</span><small>${N(c.quiz.length)} أسئلة</small></a></li>
      </ul></div>
      <aside class="panel"><h3>ستتعلم</h3><ul class="ticks">${c.outcomes.map((o) => `<li>${o}</li>`).join("")}</ul>
        <h3 style="margin-top:20px">تقدمك</h3><div class="bar-p"><i style="width:${p}%"></i></div><small>${N(p)}٪ مكتمل</small>
        ${complete(c) ? `<p style="margin-top:14px"><a class="btn amber" href="#/certificate/${id}">احصل على الشهادة</a></p>` : ""}
      </aside>
    </div>`;
  }

  function lessonPage(id, idx) {
    const c = course(id); idx = +idx;
    if (!c || !c.lessons[idx]) return notFound();
    const l = c.lessons[idx], d = doneSet(id);
    setTitle(l.title);
    const last = idx === c.lessons.length - 1;
    view.innerHTML = `<div class="wrap lesson-wrap">
      <aside class="side panel no-print"><h3 style="font-size:1rem"><a href="#/course/${id}">${c.title}</a></h3>
        <ul class="syl">${c.lessons.map((x, i) => `<li><a href="#/lesson/${id}/${i}" ${i === idx ? 'aria-current="page" style="border-color:var(--teal);background:#eefaf8"' : ""}><span class="dot ${d.has(i) ? "done" : ""}">${d.has(i) ? "✓" : N(i + 1)}</span><span class="t">${x.title}</span></a></li>`).join("")}
        <li><a href="#/quiz/${id}"><span class="dot ${passed(id) ? "done" : ""}">${passed(id) ? "✓" : "؟"}</span><span class="t">الاختبار النهائي</span></a></li></ul>
      </aside>
      <article class="article">
        <div class="crumbs">الدرس ${N(idx + 1)} من ${N(c.lessons.length)} · ${N(l.mins)} دقيقة</div>
        <h1>${l.title}</h1>${l.html}
        <div class="pager">
          ${idx > 0 ? `<a class="btn alt" href="#/lesson/${id}/${idx - 1}">→ الدرس السابق</a>` : "<span></span>"}
          <button class="btn" id="mark">${d.has(idx) ? "تم إكماله ✓" : last ? "أكمل الدرس وانتقل للاختبار" : "أكمل الدرس والتالي"}</button>
        </div>
      </article></div>`;
    $("#mark").onclick = () => {
      const s = doneSet(id); s.add(idx); S.done[id] = [...s]; save(); if (window.CLOUD && CLOUD.user) CLOUD.pushLesson(id, idx);
      location.hash = last ? `#/quiz/${id}` : `#/lesson/${id}/${idx + 1}`;
    };
    window.scrollTo(0, 0);
  }

  function quizPage(id) {
    const c = course(id); if (!c) return notFound();
    setTitle("اختبار " + c.title);
    const need = window.SITE.passScore, prev = S.quiz[id];
    view.innerHTML = `<div class="wrap" style="max-width:820px;padding-block:32px">
      <div class="crumbs"><a href="#/course/${id}">${c.title}</a> / الاختبار النهائي</div>
      <h1 style="font-size:2rem">الاختبار النهائي</h1>
      <p style="color:var(--muted)">النجاح بنسبة ${N(need)}٪ أو أكثر.${prev ? ` أفضل نتيجة سابقة: ${N(prev.score)}٪.` : ""}</p>
      <form id="qf" novalidate>
        ${c.quiz.map((q, i) => `<fieldset class="q" style="border:1px solid var(--line)" data-i="${i}"><legend style="display:none">السؤال ${N(i + 1)}</legend>
          <h3>${N(i + 1)}. ${q.q}</h3>
          ${q.options.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"> <span>${o}</span></label>`).join("")}
          <div class="why" hidden></div></fieldset>`).join("")}
        <p id="warn" class="badc" role="alert" hidden>أجب عن جميع الأسئلة أولًا.</p>
        <button class="btn" type="submit" id="sub">تسليم الإجابات</button>
      </form><div id="res"></div></div>`;
    window.scrollTo(0, 0);
    $("#qf").onsubmit = (e) => {
      e.preventDefault();
      const picks = c.quiz.map((_, i) => { const r = document.querySelector(`input[name=q${i}]:checked`); return r ? +r.value : -1; });
      if (picks.includes(-1)) { $("#warn").hidden = false; return; }
      $("#warn").hidden = true;
      let ok = 0;
      c.quiz.forEach((q, i) => {
        const fs = document.querySelector(`fieldset[data-i="${i}"]`);
        const opts = fs.querySelectorAll(".opt");
        opts.forEach((o, j) => { o.classList.toggle("right", j === q.answer); if (j === picks[i] && j !== q.answer) o.classList.add("wrong"); o.querySelector("input").disabled = true; });
        const w = fs.querySelector(".why"); w.hidden = false; w.textContent = (picks[i] === q.answer ? "إجابة صحيحة. " : "الصحيح: " + q.options[q.answer] + ". ") + q.why;
        if (picks[i] === q.answer) ok++;
      });
      const score = Math.round((ok / c.quiz.length) * 100), pass = score >= need;
      const old = S.quiz[id] || {};
      S.quiz[id] = { score: Math.max(score, old.score || 0), passed: pass || !!old.passed }; save(); if (window.CLOUD && CLOUD.user) CLOUD.pushQuiz(id, S.quiz[id]);
      $("#sub").hidden = true;
      $("#res").innerHTML = `<div class="panel result"><div class="score ${pass ? "pass" : "fail"}">${N(score)}٪</div>
        <p>${pass ? "أحسنت! اجتزت الاختبار." : "لم تبلغ درجة النجاح بعد، راجع الدروس وأعد المحاولة."} (${N(ok)} من ${N(c.quiz.length)})</p>
        <div class="row" style="justify-content:center">
          ${pass && complete(c) ? `<a class="btn amber" href="#/certificate/${id}">احصل على الشهادة</a>` : ""}
          ${pass && !complete(c) ? `<a class="btn" href="#/course/${id}">أكمل بقية الدروس للحصول على الشهادة</a>` : ""}
          ${!pass ? `<a class="btn" href="#/quiz/${id}" onclick="setTimeout(()=>location.reload(),0)">أعد المحاولة</a><a class="btn alt" href="#/lesson/${id}/0">راجع الدروس</a>` : ""}
        </div></div>`;
      $("#res").scrollIntoView({ behavior: "smooth", block: "center" });
    };
  }

  function dashboard() {
    setTitle("لوحتي");
    if (!S.name) return welcome("#/dashboard");
    const done = window.COURSES.filter(complete);
    view.innerHTML = `<div class="page-head"><div class="wrap"><h1 style="font-size:2rem;margin:0">مرحبًا، ${esc(S.name)}</h1>
      <p style="margin:0;color:var(--muted)">أكملت ${N(done.length)} من ${N(window.COURSES.length)} دورات.</p></div></div>
      <section class="block" style="padding-top:32px"><div class="wrap">
        <div class="grid">${window.COURSES.map(courseCard).join("")}</div>
        <div class="sec-head" style="margin-top:44px"><h2>شهاداتي</h2></div>
        ${done.length ? `<div class="grid">${done.map((c) => `<div class="panel"><h3>${c.title}</h3><p>النتيجة: ${N(S.quiz[c.id].score)}٪</p><a class="btn amber" href="#/certificate/${c.id}">عرض الشهادة</a></div>`).join("")}</div>`
          : `<p style="color:var(--muted)">أكمل دورة واجتز اختبارها لتظهر شهادتك هنا.</p>`}
        <p style="margin-top:36px"><button class="btn alt" id="reset">مسح بيانات تقدمي</button></p>
      </div></section>`;
    $("#reset").onclick = () => { if (confirm("سيتم حذف الاسم والتقدم والنتائج من هذا الجهاز وتسجيل خروجك. هل أنت متأكد؟")) { if (window.CLOUD && CLOUD.user) CLOUD.signOut(); Object.keys(S).forEach((k) => delete S[k]); Object.assign(S, { name: "", done: {}, quiz: {} }); save(); HOME.renderShell(); location.hash = "#/"; } };
  }

  function welcome(back) {
    setTitle("التسجيل");
    view.innerHTML = `<div class="welcome panel"><h2>أهلًا بك 👋</h2><p style="color:var(--muted)">اكتب اسمك كما تريده أن يظهر على الشهادة. يُحفظ على جهازك فقط.</p>
      <form id="nf"><label for="nm">الاسم الكامل</label><input type="text" id="nm" maxlength="60" required autocomplete="name"><p></p><button class="btn" type="submit">متابعة</button></form></div>`;
    $("#nm").focus();
    $("#nf").onsubmit = (e) => { e.preventDefault(); const v = $("#nm").value.trim(); if (!v) return; S.name = v; save(); HOME.renderShell(); back ? (location.hash === back ? route() : (location.hash = back)) : route(); };
  }

  function certificate(id) {
    const c = course(id); if (!c) return notFound();
    if (!complete(c)) { view.innerHTML = `<div class="welcome panel"><h2>الشهادة غير متاحة بعد</h2><p>أكمل جميع دروس الدورة واجتز الاختبار النهائي.</p><a class="btn" href="#/course/${id}">العودة للدورة</a></div>`; return; }
    if (!S.name) return welcome("#/certificate/" + id);
    setTitle("شهادة " + c.title);
    const date = new Date().toLocaleDateString("ar-u-nu-latn", { year: "numeric", month: "long", day: "numeric" });
    view.innerHTML = `<div class="wrap cert-page">
      <div class="row no-print" style="justify-content:center;margin-bottom:20px"><button class="btn" onclick="window.print()">طباعة / حفظ PDF</button><a class="btn alt" href="#/dashboard">لوحتي</a></div>
      <div class="cert"><div class="logo" aria-hidden="true">AD</div><small>${esc(window.SITE.name)}</small>
        <h1>شهادة إتمام</h1><p style="margin:0">تشهد ${esc(window.SITE.name)} بأن</p>
        <div><span class="name">${esc(S.name)}</span></div>
        <p style="margin:0">قد أتمّ بنجاح دورة</p><div class="course">${c.title}</div>
        <p style="margin:0">بنتيجة اختبار ${N(S.quiz[id].score)}٪ · ${N(c.hours)} ساعات تعلم</p><small>${date}</small></div></div>`;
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
      <a class="btn" href="#/${CLOUD.user ? "contact" : "login"}">${CLOUD.user ? "تواصل لتفعيل الاشتراك" : "تسجيل الدخول"}</a> <a class="btn ghost" href="#/courses">كل الدورات</a></div>`;
  }

  /* ---------- router ---------- */
  const LEGACY = ["courses", "course", "lesson", "quiz", "dashboard", "certificate", "tools"];
  function route() {
    const full = location.hash.replace(/^#\/?/, ""), qi = full.indexOf("?"), h = qi < 0 ? full : full.slice(0, qi);
    const query = qi < 0 ? "" : decodeURIComponent(full.slice(qi + 1).replace(/^q=/, ""));
    const p = h.split("/");
    const legacy = LEGACY.includes(p[0]);
    view.dir = legacy ? "rtl" : HOME.dir(); view.lang = legacy ? "ar" : HOME.lang();
    HOME.setActive(["course", "lesson", "quiz", "courses", "dashboard", "certificate", "tools", "admin"].includes(p[0]) ? "none" : p[0]);
    if (["lesson", "quiz"].includes(p[0]) && !S.name) { welcome("#/" + h); finish(p); return; }
    if (["course", "lesson", "quiz", "certificate"].includes(p[0]) && p[1] && CLOUD.enabled && !CLOUD.hasAccess(p[1])) { lockedPage(p[1]); finish(p); return; }
    if (!legacy && HOME.page(p[0], p[1], view)) { finish(p); return; }
    switch (p[0]) {
      case "courses": courses(query); break;
      case "course": coursePage(p[1]); break;
      case "lesson": lessonPage(p[1], p[2]); break;
      case "quiz": quizPage(p[1]); break;
      case "dashboard": dashboard(); break;
      case "certificate": certificate(p[1]); break;
      case "tools": tools(); break;
      default: notFound();
    }
    finish(p);
  }
  function finish(p) {
    view.classList.remove("page"); void view.offsetWidth; view.classList.add("page");
    if (p[0] !== "lesson") window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }

  window.LMS = {
    S, course, doneSet, pct, N, COURSES: window.COURSES, route,
    setName(v) { S.name = v; save(); HOME.renderShell(); location.hash = "#/dashboard"; }
  };
  async function adopt(user) {
    S.name = (user.user_metadata && user.user_metadata.full_name) || user.email;
    const r = await CLOUD.pull();
    Object.entries(r.done).forEach(([c, a]) => { S.done[c] = [...new Set([...(S.done[c] || []), ...a])]; });
    Object.entries(r.quiz).forEach(([c, q]) => { const o = S.quiz[c]; S.quiz[c] = { score: Math.max(q.score, o ? o.score : 0), passed: q.passed || !!(o && o.passed) }; });
    await CLOUD.loadProfile(); await CLOUD.loadAccess();
    save(); HOME.renderShell();
  }
  window.LMS.afterAuth = async (user) => { await adopt(user); location.hash = "#/dashboard"; };
  HOME.renderShell();
  window.addEventListener("hashchange", route);
  route();
  CLOUD.ready.then(async () => { if (!CLOUD.enabled) return; if (CLOUD.user) await adopt(CLOUD.user); else await CLOUD.loadAccess(); await CLOUD.loadArticles(); route(); });
})();
