/* صفحة الاختبار التجريبي للزوار (#/trial): دون تسجيل، بواجهة اختبارات المنصة نفسها وتقرير ومراجعة.
   التصحيح في المتصفح ولا يُحفظ شيء. الرابط في القائمة يظهر فقط بعد أن ينشره المدير. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const client = () => window.CLOUD && window.CLOUD.enabled && window.CLOUD.client;
  async function fetchExam() {
    const r = await client().from("trial_exam").select("title,instructions,duration_min,pass_pct").eq("published", true).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  }
  async function fetchQuestions() {
    const r = await client().from("trial_questions").select("id,qtype,domain,stem,stem_en,options,options_en,correct,explanation").order("pos").order("created_at").limit(500);
    if (r.error) throw r.error;
    return (r.data || []).map((q) => ({ ...q, points: 1 }));
  }
  const SIZES = [10, 20, 30, 40, 50];
  /* n سؤالًا عشوائيًا موزّعة على المجالات بنسبتها، وبترتيبها الأصلي */
  function pick(qs, n) {
    if (n >= qs.length) return qs;
    const by = new Map();
    qs.forEach((q) => { const k = q.domain || ""; if (!by.has(k)) by.set(k, []); by.get(k).push(q); });
    const g = [...by.values()].map((list) => ({ list: [...list], exact: (list.length * n) / qs.length }));
    g.forEach((x) => (x.take = Math.floor(x.exact)));
    let left = n - g.reduce((a, x) => a + x.take, 0);
    [...g].sort((a, b) => b.exact - b.take - (a.exact - a.take) || Math.random() - 0.5).forEach((x) => { if (left > 0) { x.take++; left--; } });
    const chosen = new Set();
    g.forEach((x) => { for (let i = 0; i < x.take; i++) chosen.add(x.list.splice(Math.floor(Math.random() * x.list.length), 1)[0]); });
    return qs.filter((q) => chosen.has(q));
  }
  const box = (html) => `<div class="welcome panel">${html}</div>`;
  async function page(view) {
    view.dir = "rtl"; view.lang = "ar";
    view.innerHTML = box('<p aria-busy="true">جارٍ التحميل…</p>');
    const seq = window.NAV.seq;
    let ex = null, qs = [], failed = false;
    try { await window.CLOUD.ready; if (client()) { ex = await fetchExam(); if (ex) qs = await fetchQuestions(); } } catch (e) { failed = true; }
    if (window.NAV.stale(seq)) return;
    if (failed) { view.innerHTML = box('<h2>تعذّر تحميل الاختبار</h2><button type="button" class="btn" id="tr-retry">إعادة المحاولة</button>'); view.querySelector("#tr-retry").onclick = () => page(view); return; }
    if (!ex || !qs.length) { view.innerHTML = box('<h2>الاختبار التجريبي غير متاح حاليًا</h2><a class="btn" href="#/">الرئيسية</a>'); return; }
    document.title = ex.title + " | " + (window.SITE ? window.SITE.name : "");
    view.innerHTML = `<div class="wrap" style="max-width:820px;padding-block:32px"><h1 class="ex-title">${esc(ex.title)}</h1>
      <section class="panel ex-notes" style="margin-block:14px"><ul><li>بنك الاختبار: <b>${qs.length}</b> سؤالًا، تختار منها العدد الذي تريد.</li><li>${ex.duration_min ? "المدة: <b>" + ex.duration_min + "</b> دقيقة لكل الأسئلة، وتتناسب مع العدد الذي تختاره، ويُسلَّم الاختبار عند انتهائها." : "بلا مدة محددة."}</li><li>درجة النجاح <b>${ex.pass_pct}</b>٪.</li><li>لا يحتاج إلى تسجيل، ولا تُحفظ إجاباتك.</li><li>بعد التسليم يظهر لك تقرير بنتيجتك وأخطائك ونقاط ضعفك، ثم مراجعة الأسئلة مع الشرح.</li></ul>${ex.instructions ? `<p style="white-space:pre-wrap">${esc(ex.instructions)}</p>` : ""}</section>
      <h2 style="text-align:center;margin-block:18px 12px">كم سؤالًا تريد أن تختبر؟</h2>
      <div class="row" style="justify-content:center;flex-wrap:wrap;gap:10px">${(SIZES.some((n) => n <= qs.length) ? SIZES.filter((n) => n <= qs.length) : [qs.length]).map((n) => `<button type="button" class="btn" data-n="${n}">${n} ${n <= 10 ? "أسئلة" : "سؤالًا"}</button>`).join("")}</div></div>`;
    view.querySelectorAll("[data-n]").forEach((btn) => (btn.onclick = () => {
      const set = pick(qs, +btn.dataset.n), mins = ex.duration_min ? Math.max(1, Math.round((ex.duration_min * set.length) / qs.length)) : ex.duration_min;
      window.EXAMS.trial(view, { ...ex, duration_min: mins, mode: "exam", tools: { calculator: "basic", whiteboard: true, translate: set.every((q) => q.stem_en) } }, set, () => page(view));
    }));
  }
  /* بطاقته في «مركز المعرفة»: تُضاف فقط إن كان منشورًا (يُسأل الخادم مرة واحدة) */
  const ready = window.CLOUD && window.CLOUD.ready;
  if (ready) ready.then(async () => { try { if (client() && (await fetchExam())) { if (!(window.KCATS || []).some((k) => k.slug === "trial")) window.KCATS.push({ slug: "trial", icon: "examcheck", href: "#/trial", noArticles: true, t: { ar: "الاختبار التجريبي", en: "Trial Exam" } }); if (window.HOME && window.HOME.renderShell) window.HOME.renderShell(); if (/^#?\/?($|knowledge)/.test(location.hash)) window.dispatchEvent(new HashChangeEvent("hashchange")); } } catch (e) { /* الاختبار غير مفعّل */ } });
  window.TRIAL = { page };
})();
