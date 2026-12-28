/* صفحة الاختبار التجريبي للزوار (#/trial): دون تسجيل، بواجهة اختبارات المنصة نفسها وتقرير ومراجعة.
   التصحيح في المتصفح، ويُحفظ الاسم والهاتف والنتيجة فقط (لا الإجابات). الرابط في القائمة يظهر فقط بعد أن ينشره المدير. */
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
  const SIZES = [10, 20, 30, 40, 50, 60, 70, 80];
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
  /* من اختبر: الاسم والهاتف. تعذُّر الحفظ لا يمنع الزائر من الاختبار */
  const who = { name: "", phone: "", exp: "" };
  const western = (s) => String(s || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const cleanPhone = (s) => western(s).replace(/[\s\-()]/g, "").replace(/^00/, "+");
  async function startRow(total) {
    try {
      const r = await Promise.race([client().rpc("trial_start", { p_name: who.name, p_phone: who.phone, p_total: total, p_experience: who.exp || null }), new Promise((ok) => setTimeout(() => ok({}), 4000))]);
      return r.data || null;
    } catch (e) { return null; }
  }
  function finishRow(id, res) {
    if (!id) return;
    const correct = res._items.filter((it) => it.got > 0).length;
    client().rpc("trial_finish", { p_id: id, p_correct: correct, p_score: res.pct, p_domains: res.domain_scores || {} }).then(() => {}, () => {});
  }
  const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /* في كل محاولة: ترتيب جديد للأسئلة ولخيارات كل سؤال، مع نقل الإجابة الصحيحة والنص الإنجليزي معها */
  function mix(qs) {
    return shuffle(qs).map((q) => {
      const order = shuffle(q.options.map((_, i) => i));
      return { ...q, options: order.map((i) => q.options[i]), options_en: q.options_en ? order.map((i) => q.options_en[i]) : q.options_en, correct: q.correct.map((k) => order.indexOf(k)).sort((a, b) => a - b) };
    });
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
      <section class="panel ex-notes" style="margin-block:14px"><ul><li>بنك الاختبار: <b>${qs.length}</b> سؤالًا، تختار منها العدد الذي تريد.</li><li>${ex.duration_min ? "المدة: <b>" + ex.duration_min + "</b> دقيقة لكل الأسئلة، وتتناسب مع العدد الذي تختاره، ويُسلَّم الاختبار عند انتهائها." : "بلا مدة محددة."}</li><li>درجة النجاح <b>${ex.pass_pct}</b>٪.</li><li>لا يحتاج إلى إنشاء حساب. يُحفظ اسمك ورقم هاتفك ونتيجتك ليطّلع عليها صاحب المنصة.</li><li>بعد التسليم يظهر لك تقرير بنتيجتك وأخطائك ونقاط ضعفك، ثم مراجعة الأسئلة مع الشرح.</li><li>ويتضمن التقرير <b>مؤشرًا تقريبيًا</b> لنضجك في إدارة المشاريع، للاسترشاد فقط.</li></ul>${ex.instructions ? `<p style="white-space:pre-wrap">${esc(ex.instructions)}</p>` : ""}</section>
      <section class="panel adm-dlgf" style="margin-block:14px"><label for="tr-name">الاسم</label><input id="tr-name" maxlength="80" autocomplete="name" value="${esc(who.name)}"><label for="tr-phone">رقم الهاتف</label><input id="tr-phone" type="tel" dir="ltr" maxlength="20" autocomplete="tel" value="${esc(who.phone)}"><label for="tr-exp">خبرتك في العمل على المشاريع</label><select id="tr-exp"><option value="">اختر…</option>${[["lt3", "أقل من 3 سنوات"], ["ge3", "3 سنوات فأكثر"]].map(([k, l]) => `<option value="${k}"${who.exp === k ? " selected" : ""}>${l}</option>`).join("")}</select><p class="adm-err" id="tr-err" role="alert"></p></section>
      <h2 style="text-align:center;margin-block:18px 12px">كم سؤالًا تريد أن تختبر؟</h2>
      <div class="row" style="justify-content:center;flex-wrap:wrap;gap:10px">${(SIZES.some((n) => n <= qs.length) ? SIZES.filter((n) => n <= qs.length) : [qs.length]).map((n) => `<button type="button" class="btn" data-n="${n}">${n} ${n <= 10 ? "أسئلة" : "سؤالًا"}</button>`).join("")}</div></div>`;
    view.querySelectorAll("[data-n]").forEach((btn) => (btn.onclick = async () => {
      const name = view.querySelector("#tr-name").value.trim(), phone = cleanPhone(view.querySelector("#tr-phone").value), exp = view.querySelector("#tr-exp").value, err = view.querySelector("#tr-err");
      const bad = name.length < 2 ? "#tr-name" : !/^\+?[0-9]{7,15}$/.test(phone) ? "#tr-phone" : exp ? "" : "#tr-exp";
      if (bad) { err.textContent = { "#tr-name": "اكتب اسمك أولًا.", "#tr-phone": "اكتب رقم هاتف صحيحًا.", "#tr-exp": "اختر سنوات خبرتك." }[bad]; view.querySelector(bad).focus(); return; }
      err.textContent = ""; who.name = name; who.phone = phone; who.exp = exp;
      view.querySelectorAll("[data-n]").forEach((x) => (x.disabled = true));
      const set = mix(pick(qs, +btn.dataset.n)), mins = ex.duration_min ? Math.max(1, Math.round((ex.duration_min * set.length) / qs.length)) : ex.duration_min;
      const here = window.NAV.seq, id = await startRow(set.length);
      if (window.NAV.stale(here)) return;
      window.EXAMS.trial(view, { ...ex, experience: exp, onResult: (res) => finishRow(id, res), duration_min: mins, mode: "exam", tools: { calculator: "basic", whiteboard: true, translate: set.every((q) => q.stem_en) } }, set, () => page(view));
    }));
  }
  /* بطاقته في «مركز المعرفة»: تُضاف فقط إن كان منشورًا (يُسأل الخادم مرة واحدة) */
  const ready = window.CLOUD && window.CLOUD.ready;
  if (ready) ready.then(async () => { try { if (client() && (await fetchExam())) { if (!(window.KCATS || []).some((k) => k.slug === "trial")) window.KCATS.push({ slug: "trial", icon: "examcheck", href: "#/trial", noArticles: true, t: { ar: "الاختبار التجريبي", en: "Trial Exam" } }); if (window.HOME && window.HOME.renderShell) window.HOME.renderShell(); if (/^#?\/?($|knowledge)/.test(location.hash)) window.dispatchEvent(new HashChangeEvent("hashchange")); } } catch (e) { /* الاختبار غير مفعّل */ } });
  window.TRIAL = { page };
})();
