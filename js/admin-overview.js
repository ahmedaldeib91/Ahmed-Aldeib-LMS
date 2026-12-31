/* لوحة المدير التنفيذية: «نظرة عامة» (Executive Dashboard).
   مصدر الأرقام الوحيد: دالة قاعدة البيانات admin_overview (تجميع على الخادم + is_admin())؛ لا بيانات ثابتة ولا تقديرات.
   تعريفات المؤشرات موثّقة في supabase/migrations/20261205200000_admin_overview.sql.
   أي مؤشر لا تدعمه بيانات المنصة (الإيرادات: لا مدفوعات مسجّلة) يظهر «غير متاح» مع السبب بدل رقم مضلّل. */
(function () {
  "use strict";
  let X = null, root = null;
  const S = { range: "30d", from: "", to: "", program: "", progs: [], data: null, learn: null, loading: false, err: "", seq: 0, at: 0 };
  const STALE_MS = 5 * 60 * 1000;
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), ic = (...a) => X.ic(...a);
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; } };
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const RANGES = [["today", "اليوم", "Today"], ["7d", "آخر 7 أيام", "Last 7 days"], ["30d", "آخر 30 يومًا", "Last 30 days"], ["month", "هذا الشهر", "This month"], ["3m", "ربع سنة", "Quarter"], ["6m", "نصف سنة", "Half year"], ["year", "هذه السنة", "This year"], ["custom", "نطاق مخصص", "Custom"]];

  /* ---------- النطاق الزمني (نهاية حصرية = بداية اليوم التالي) ---------- */
  function rangeArgs(o, now) {
    now = now || new Date();
    const t = dayStart(now), tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1); let from;
    switch (o.range) {
      case "today": from = t; break;
      case "7d": from = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6); break;
      case "month": from = new Date(t.getFullYear(), t.getMonth(), 1); break;
      case "3m": from = new Date(t.getFullYear(), t.getMonth() - 3, t.getDate() + 1); break;
      case "6m": from = new Date(t.getFullYear(), t.getMonth() - 6, t.getDate() + 1); break;
      case "year": from = new Date(t.getFullYear(), 0, 1); break;
      case "custom": {
        if (!o.from || !o.to) return null;
        const [fy, fm, fd] = o.from.split("-").map(Number), [ty, tm, td] = o.to.split("-").map(Number);
        const a = new Date(fy, fm - 1, fd), z = new Date(ty, tm - 1, td + 1);
        if (!(a < z)) return null;
        return { p_from: a.toISOString(), p_to: z.toISOString(), p_tz: tz(), _days: Math.round((z - a) / 86400000) };
      }
      default: from = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 29);
    }
    return { p_from: from.toISOString(), p_to: tomorrow.toISOString(), p_tz: tz(), _days: Math.round((tomorrow - from) / 86400000) };
  }

  /* ---------- حساب التغيّر مقابل الفترة السابقة (null = لا مقارنة ممكنة) ---------- */
  function dCount(cur, prev) {
    if (prev == null || cur == null) return null;
    if (prev === 0) return cur === 0 ? { dir: "flat", txt: "0%" } : { dir: "up", txt: b("جديد", "New") };
    const p = Math.round((cur - prev) / prev * 100);
    return { dir: p > 0 ? "up" : p < 0 ? "down" : "flat", txt: (p > 0 ? "+" : "") + N(p) + "%" };
  }
  function dPts(cur, prev) { // نسبتان (٪) → فرق بالنقاط
    if (cur == null || prev == null) return null;
    const p = Math.round((cur - prev) * 10) / 10;
    return { dir: p > 0 ? "up" : p < 0 ? "down" : "flat", txt: (p > 0 ? "+" : "") + p.toLocaleString("en-US") + b(" نقطة", " pts") };
  }
  const pct = (a, z) => (z > 0 ? Math.round(a / z * 1000) / 10 : null);
  const pctTxt = (v) => (v == null ? "—" : v.toLocaleString("en-US") + "%");

  /* ---------- تعريف المؤشرات العشرة من استجابة الخادم ---------- */
  function kpis(d) {
    const tr = d.trainees, at = d.active_trainees, pg = d.programs, en = d.enrollments, cm = d.completion, ex = d.exams, sb = d.subscriptions, ce = d.certificates, eg = d.engagement;
    const out = [];
    out.push({ k: "trainees", ar: "إجمالي المتدربين", en: "Total Trainees", icon: "users", tone: "blue",
      v: N(tr.total), sub: tr.no_subscription == null ? b(N(tr.new) + " جديد في الفترة · مشتركو البرنامج المحدد", N(tr.new) + " new in period · subscribers of the selected program") : b(N(tr.new) + " جديد في الفترة · " + N(tr.no_subscription) + " بلا اشتراك", N(tr.new) + " new in period · " + N(tr.no_subscription) + " without a subscription"),
      d: dCount(tr.new, tr.new_prev), dl: b("التسجيلات الجديدة", "new sign-ups"),
      def: b("عدد الحسابات بدور «متدرب» حتى نهاية الفترة (يستثني المديرين). الحسابات الموقوفة محسوبة هنا وغير محسوبة في «النشطين».", "Accounts with the Learner role up to the end of the period (admins excluded). Suspended accounts count here, not in Active.") });
    const abase = at.base;
    out.push({ k: "active", ar: "المتدربون النشطون", en: "Active Trainees", icon: "user", tone: "teal",
      v: N(at.value), sub: abase ? b(pctTxt(pct(at.value, abase)) + " من " + N(abase) + " حساب نشط", pctTxt(pct(at.value, abase)) + " of " + N(abase) + " active accounts") : b("لا حسابات نشطة", "No active accounts"),
      d: dCount(at.value, at.prev), dl: b("مقابل الفترة السابقة", "vs previous period"),
      def: b("متدربون نفّذوا نشاط تعلّم واحدًا على الأقل في الفترة: فتح/إكمال درس، بدء اختبار، حفظ نتيجة اختبار قصير، أو سؤال للمساعد. تسجيل الدخول وحده لا يُحتسب (غير مسجَّل في المنصة).", "Learners with at least one learning event in the period: lesson opened/completed, exam started, quiz result saved or an AI question. Login alone is not counted (not tracked).") });
    out.push({ k: "programs", ar: "إجمالي البرامج التدريبية", en: "Total Courses", icon: "book", tone: "violet",
      v: N(pg.total), sub: b(N(pg.published) + " منشور · " + N(pg.with_content) + " بمحتوى دروس منشور", N(pg.published) + " published · " + N(pg.with_content) + " with published lessons"), d: null,
      def: b("البرامج غير المؤرشفة في إدارة الدورات (مثل PMP وCAPM). مؤشر حالي لا يتأثر بالفترة.", "Non-archived programs in Course Management (e.g. PMP, CAPM). A current snapshot, not affected by the period.") });
    out.push({ k: "enroll", ar: "إجمالي التسجيلات", en: "Total Enrollments", icon: "clipboard", tone: "indigo",
      v: N(en.total), sub: b(N(en.new) + " جديد في الفترة · " + N(en.subscription_rows) + " سجل اشتراك", N(en.new) + " new in period · " + N(en.subscription_rows) + " subscription records"),
      d: dCount(en.new, en.prev), dl: b("التسجيلات الجديدة", "new enrollments"),
      def: b("عدد أزواج (متدرب، برنامج) المميّزة التي لها اشتراك واحد على الأقل بأي حالة. من يجدّد أو يُضاف له اشتراك ثانٍ في البرنامج نفسه لا يُحتسب مرتين. لا يوجد جدول تسجيل منفصل: الاشتراك هو التسجيل.", "Distinct (learner, program) pairs with at least one subscription of any status. Renewals or a second subscription to the same program are not double-counted. There is no separate enrollment table: a subscription is the enrollment.") });
    // معدل الإكمال
    const cr = pct(cm.completed, cm.pairs), crp = pct(cm.completed_prev, cm.pairs_prev);
    out.push({ k: "completion", ar: "معدل إكمال الدورات", en: "Course Completion Rate", icon: "target", tone: "green",
      v: cr == null ? null : pctTxt(cr), na: b("لا يوجد مشتركون ببرنامج له دروس منشورة", "No subscribers on a program with published lessons"),
      sub: cr == null ? "" : b(N(cm.completed) + " من " + N(cm.pairs) + " أكملوا كل الدروس · متوسط التقدم " + (cm.avg_progress == null ? "—" : cm.avg_progress + "%"), N(cm.completed) + " of " + N(cm.pairs) + " finished all lessons · avg progress " + (cm.avg_progress == null ? "—" : cm.avg_progress + "%")),
      d: dPts(cr, crp), dl: b("مقابل بداية الفترة", "vs start of period"),
      def: b("من بين المتدربين ذوي الاشتراك غير الملغى ببرنامج له دروس منشورة وظاهرة: نسبة من أكمل كل هذه الدروس حتى نهاية الفترة. فتح الدرس أو الدخول لا يكفي؛ يلزم تسجيل الإكمال.", "Among learners with a non-cancelled subscription to a program that has published, visible lessons: the share who completed ALL of them by the end of the period. Opening a lesson or logging in is not enough; completion must be recorded.") });
    const pr = pct(ex.passed, ex.attempts), prp = pct(ex.passed_prev, ex.attempts_prev);
    out.push({ k: "exam", ar: "معدل النجاح في الاختبارات", en: "Exam Pass Rate", icon: "award", tone: "amber",
      v: pr == null ? null : pctTxt(pr), na: b("لا اختبارات مُسلَّمة في هذه الفترة", "No submitted exams in this period"),
      sub: pr == null ? "" : b(N(ex.passed) + " ناجح من " + N(ex.attempts) + " محاولة مُسلَّمة", N(ex.passed) + " passed of " + N(ex.attempts) + " submitted attempts"),
      d: dPts(pr, prp), dl: b("مقابل الفترة السابقة", "vs previous period"),
      def: b("المحاولات المُسلَّمة التي لها نتيجة نجاح/رسوب (اختبارات كاملة ومجالات) في الفترة. محاولات «مراجعة الأخطاء» التدريبية والمحاولات الجارية غير محسوبة.", "Submitted attempts with a pass/fail result (full and domain exams) in the period. Practice \"mistakes\" reviews and in-progress attempts are excluded.") });
    out.push({ k: "subs", ar: "الاشتراكات السارية", en: "Active Subscriptions", icon: "lock", tone: "cyan",
      v: N(sb.active), sub: b(N(sb.pending) + " معلّق · " + N(sb.expired) + " منتهٍ · " + N(sb.cancelled) + " ملغى", N(sb.pending) + " pending · " + N(sb.expired) + " expired · " + N(sb.cancelled) + " cancelled"),
      d: dCount(sb.new, sb.prev), dl: b("اشتراكات جديدة", "new subscriptions"),
      def: b("اشتراكات المتدربين غير الملغاة التي بدأت ولم تنتهِ الآن (مثل حالة «ساري» في صفحة الاشتراكات). مؤشر حالي لحظي. تختلف عن «التسجيلات»: التسجيل يُحتسب مرة لكل متدرب وبرنامج مهما تعددت اشتراكاته.", "Non-cancelled learner subscriptions that have started and not expired right now (same as \"Active\" in Subscriptions). A live snapshot. Different from Enrollments, which counts each learner-program pair once.") });
    out.push({ k: "revenue", ar: "إجمالي الإيرادات المحصّلة", en: "Total Revenue", icon: "chart", tone: "slate",
      v: null, na: b("غير متاح: لا توجد بيانات مدفوعات", "Not available: no payment data"), sub: "", d: null,
      def: b("لا يحتوي النظام على جدول مدفوعات، ولا مبلغ على الاشتراكات، ولا سعر مُسجَّل للبرامج (الدفع يتم خارج المنصة والوصول بإضافة اشتراك). لذلك لا يُعرض رقم بدل رقم مضلّل. يظهر المؤشر عند تسجيل المدفوعات في النظام.", "The system has no payments table, no amount on subscriptions and no program price set (payment happens outside the platform; access is granted by adding a subscription). No number is shown rather than a misleading one. It appears once payments are recorded.") });
    out.push({ k: "certs", ar: "الشهادات الصادرة", en: "Certificates Issued", icon: "trophy", tone: "gold",
      v: N(ce.total), sub: b(N(ce.new) + " صدرت في الفترة", N(ce.new) + " issued in period"), d: dCount(ce.new, ce.prev), dl: b("إصدارات الفترة", "issued in period"),
      def: b("الشهادات السارية (غير الملغاة) الصادرة حتى نهاية الفترة، من صفحة الشهادات.", "Valid (non-revoked) certificates issued up to the end of the period, from the Certificates page.") });
    const acts = eg.lessons_completed + eg.exams_started + eg.ai_questions, actsPrev = eg.lessons_completed_prev + eg.exams_started_prev + eg.ai_questions_prev;
    const er = pct(at.value, abase);
    out.push({ k: "engage", ar: "مستوى التفاعل التعليمي", en: "Learning Engagement", icon: "flag", tone: "rose",
      v: er == null ? null : pctTxt(er), na: b("لا حسابات نشطة لحساب النسبة", "No active accounts to compute a rate"),
      sub: er == null ? "" : b(N(eg.lessons_completed) + " درس مكتمل · " + N(eg.exams_started) + " اختبار بدأ · " + N(eg.ai_questions) + " سؤال للمساعد", N(eg.lessons_completed) + " lessons done · " + N(eg.exams_started) + " exams started · " + N(eg.ai_questions) + " AI questions"),
      d: dCount(acts, actsPrev), dl: b("حجم نشاط التعلم", "learning activity"),
      def: b("نسبة المتدربين النشطين تعلّميًا في الفترة من إجمالي الحسابات النشطة. يُعرض معها حجم نشاط التعلم (دروس مكتملة + اختبارات بدأت + أسئلة للمساعد) ومقارنته بالفترة السابقة.", "Share of active accounts that had learning activity in the period, with the activity volume (lessons completed + exams started + AI questions) compared with the previous period.") });
    if (d.selected) { // وضع برنامج محدد: بطاقة البرامج تعرض محتوى البرنامج نفسه
      const sl = d.selected, row = (d.by_program || []).find((r) => r.id === sl.id) || {}, p = out.find((c) => c.k === "programs");
      p.ar = "محتوى البرنامج"; p.en = "Program Content"; p.v = N(sl.lessons);
      p.sub = b(N(sl.units) + " وحدة · دروس منشورة وظاهرة", N(sl.units) + " units · published, visible lessons");
      p.def = b("عدد الدروس المنشورة والظاهرة في وحدات البرنامج المحدد. الحلقة تعرض متوسط تقدم مشتركيه.", "Published, visible lessons across the selected program's units. The ring shows its subscribers' average progress.");
      p._avg = row.avg_progress == null ? null : Number(row.avg_progress);
    }
    return decorate(out, d);
  }

  /* ---------- أشكال بيانية داخل البطاقات (SVG خفيفة، بيانات الخادم فقط) ---------- */
  const SUBCOL0 = { active: "#15803d", pending: "#D5A64A", expired: "#94a3b8", cancelled: "#b91c1c" };
  function ring(p, lbl) {
    const R = 34, C = 2 * Math.PI * R, v = p == null ? 0 : Math.max(0, Math.min(100, p));
    const tip = esc(lbl + ": " + (p == null ? "—" : Math.round(p * 10) / 10 + "%"));
    return `<div class="ov-ring" data-tip="${tip}" tabindex="0" aria-label="${tip}"><svg viewBox="0 0 84 84" aria-hidden="true"><circle class="rt" cx="42" cy="42" r="${R}" fill="none" stroke-width="9"/><circle class="rv" cx="42" cy="42" r="${R}" fill="none" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(v / 100 * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 42 42)"/><text x="42" y="47" text-anchor="middle" class="rn">${p == null ? "—" : Math.round(v) + "%"}</text></svg><small>${esc(lbl)}</small></div>`;
  }
  function bars(rows, fn, lbl, fn2, lbl2) { // هستوغرام: عمود لكل فترة، وعمود داخلي اختياري (مثل الناجحين من المحاولات)
    const n = rows.length || 1, W = 200, H = 48, vals = rows.map(fn), max = Math.max(1, ...vals), bw = W / n, w = Math.max(1.5, Math.min(16, bw * 0.7));
    let g = `<line x1="0" x2="${W}" y1="${H - 1}" y2="${H - 1}" class="sb"/>`;
    rows.forEach((r, i) => {
      const v = vals[i], h = v ? Math.max(3, (H - 6) * v / max) : 0, x = i * bw + (bw - w) / 2, v2 = fn2 ? fn2(r) : 0;
      const tip = esc(dayLbl(r.day, S.gran) + " — " + lbl + ": " + N(v) + (fn2 ? " · " + lbl2 + ": " + N(v2) : ""));
      g += `<g class="sbg" data-tip="${tip}"><rect x="${(i * bw).toFixed(2)}" y="0" width="${bw.toFixed(2)}" height="${H}" class="hit"/>${v ? `<rect x="${x.toFixed(2)}" y="${(H - 1 - h).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" class="sbar"/>` : `<rect x="${x.toFixed(2)}" y="${H - 3}" width="${w.toFixed(2)}" height="2" class="sz"/>`}${fn2 && v2 ? `<rect x="${x.toFixed(2)}" y="${(H - 1 - (H - 6) * v2 / max).toFixed(2)}" width="${w.toFixed(2)}" height="${((H - 6) * v2 / max).toFixed(2)}" class="sbar2"/>` : ""}</g>`;
    });
    return `<div class="ov-strip" dir="ltr"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(lbl)}">${g}</svg></div>`;
  }
  function spark(rows, fn, lbl) { // خط مساحي (Sparkline)
    const n = rows.length, W = 200, H = 48, vals = rows.map(fn), max = Math.max(1, ...vals), px = (i) => (n > 1 ? i * (W - 4) / (n - 1) + 2 : W / 2), py = (v) => H - 4 - (H - 10) * v / max;
    const pts = vals.map((v, i) => px(i).toFixed(1) + " " + py(v).toFixed(1));
    const line = "M" + pts.join(" L"), area = line + ` L${px(n - 1).toFixed(1)} ${H - 1} L${px(0).toFixed(1)} ${H - 1} Z`;
    const dots = rows.map((r, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(vals[i]).toFixed(1)}" r="7" class="hit" data-tip="${esc(dayLbl(r.day, S.gran) + " — " + lbl + ": " + N(vals[i]))}"/>`).join("");
    return `<div class="ov-strip" dir="ltr"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(lbl)}"><line x1="0" x2="${W}" y1="${H - 1}" y2="${H - 1}" class="sb"/><path d="${area}" class="sa"/><path d="${line}" class="sl"/>${dots}</svg></div>`;
  }
  function seg(items) { // شريط مجزّأ (حالة الاشتراكات، منشور/غير منشور…)
    const tot = items.reduce((a, i) => a + (i.v || 0), 0);
    if (!tot) return "";
    const bar = items.filter((i) => i.v).map((i) => { const tip = esc(i.l + ": " + N(i.v) + " (" + Math.round(i.v / tot * 100) + "%)"); return `<i style="width:${(i.v / tot * 100).toFixed(2)}%;background:${i.c}" tabindex="0" data-tip="${tip}" aria-label="${tip}"></i>`; }).join("");
    return `<div class="ov-seg"><span class="ov-segbar">${bar}</span><span class="ov-segl">${items.map((i) => `<em><i style="background:${i.c}"></i>${esc(i.l)} <b>${N(i.v)}</b></em>`).join("")}</span></div>`;
  }
  function decorate(out, d) {
    const rows = d.series || [], tr = d.trainees, at = d.active_trainees, pg = d.programs, cm = d.completion, ex = d.exams, sb = d.subscriptions, eg = d.engagement;
    const by = {}; out.forEach((c) => (by[c.k] = c));
    by.trainees.ring = ring(pct(tr.active_accounts, tr.total), b("حسابات نشطة", "Active accounts"));
    by.trainees.strip = bars(rows, (r) => r.registrations, b("حسابات جديدة", "New accounts"));
    by.active.ring = ring(pct(at.value, at.base), b("من الحسابات النشطة", "of active accounts"));
    by.active.strip = spark(rows, (r) => r.active, b("متدربون نشطون", "Active trainees"));
    if (d.selected) { by.programs.ring = ring(by.programs._avg, b("متوسط التقدم", "Avg progress")); }
    else {
      by.programs.ring = ring(pct(pg.with_content, pg.total), b("بمحتوى منشور", "With content"));
      by.programs.strip = seg([{ v: pg.published, c: "#7c5cd6", l: b("منشور", "Published") }, { v: pg.total - pg.published, c: "#cbd5e1", l: b("غير منشور", "Not published") }]);
    }
    by.enroll.strip = bars(rows, (r) => r.enrollments, b("تسجيلات جديدة", "New enrollments"));
    by.completion.ring = ring(pct(cm.completed, cm.pairs), b("أكملوا الدروس", "Completed all"));
    by.completion.strip = seg([{ v: cm.completed, c: "#15803d", l: b("أكمل", "Completed") }, { v: Math.max(0, cm.pairs - cm.completed), c: "#cbd5e1", l: b("قيد التقدم", "In progress") }]);
    by.exam.ring = ring(pct(ex.passed, ex.attempts), b("نسبة النجاح", "Pass rate"));
    by.exam.strip = bars(rows, (r) => r.exam_attempts, b("محاولات", "Attempts"), (r) => r.exam_passed, b("ناجحة", "Passed"));
    const stot = sb.active + sb.pending + sb.expired + sb.cancelled;
    by.subs.ring = ring(pct(sb.active, stot), b("ساري من الكل", "Active of all"));
    by.subs.strip = seg(["active", "pending", "expired", "cancelled"].map((k) => ({ v: sb[k], c: SUBCOL0[k], l: b(SUBLBL[k][0], SUBLBL[k][1]) })));
    by.certs.strip = bars(rows, (r) => r.certs, b("شهادات صدرت", "Issued"));
    by.engage.ring = ring(pct(at.value, at.base), b("نشطون تعلّميًا", "Learning-active"));
    by.engage.strip = spark(rows, (r) => r.lessons + r.exams_started + r.ai_questions, b("نشاط التعلم", "Learning activity"));
    return out;
  }

  /* ---------- رسوم ---------- */
  const dayLbl = (s, gran) => { const p = String(s).split("-"); return p.length === 3 ? (gran === "month" ? p[1] + "/" + p[0].slice(2) : p[2] + "/" + p[1]) : s; };
  function trendChart(rows, gran) {
    const W = 640, H = 230, pl = 36, pb = 26, pt = 12, n = rows.length;
    const max = Math.max(1, ...rows.map((r) => Math.max(r.enrollments, r.registrations)));
    const top = Math.max(1, Math.ceil(max / 4) * 4 || 1), step = Math.max(1, Math.ceil(n / 10)), bw = (W - pl - 8) / n;
    const y = (v) => pt + (H - pt - pb) * (1 - v / top);
    let g = [0, 0.5, 1].map((f) => `<line x1="${pl}" x2="${W}" y1="${y(top * f)}" y2="${y(top * f)}" class="gr"/><text x="${pl - 6}" y="${y(top * f) + 4}" class="tk" text-anchor="end">${N(Math.round(top * f))}</text>`).join("") + `<line x1="${pl}" y1="${H - pb}" x2="${W}" y2="${H - pb}" class="ax"/>`;
    const px = (i) => pl + i * bw + bw / 2;
    rows.forEach((r, i) => {
      const w = Math.max(2, Math.min(28, bw * 0.6)), h = (H - pt - pb) * r.enrollments / top;
      const tip = esc(r.day + " — " + b("تسجيلات: ", "Enrollments: ") + N(r.enrollments) + " · " + b("حسابات جديدة: ", "New accounts: ") + N(r.registrations));
      g += `<g class="pt" tabindex="0" data-tip="${tip}" aria-label="${tip}"><rect x="${px(i) - w / 2}" y="${H - pb - h}" width="${w}" height="${h}" rx="3" class="b-en"/><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" class="hit"/></g>`;
      if (i % step === 0) g += `<text x="${px(i)}" y="${H - 8}" class="tk" text-anchor="middle">${esc(dayLbl(r.day, gran))}</text>`;
    });
    const line = rows.map((r, i) => (i ? "L" : "M") + px(i).toFixed(1) + " " + y(r.registrations).toFixed(1)).join(" ");
    g += `<path d="${line}" class="l-rg"/>` + rows.map((r, i) => `<circle cx="${px(i)}" cy="${y(r.registrations)}" r="3" class="d-rg"/>`).join("");
    return `<div class="ov-chart" dir="ltr"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${b("تطور التسجيلات والحسابات الجديدة", "Enrollment and new-account trends")}">${g}</svg></div>`;
  }
  const SUBCOL = { active: "#15803d", pending: "#D5A64A", expired: "#94a3b8", cancelled: "#b91c1c" };
  const SUBLBL = { active: ["ساري", "Active"], pending: ["معلّق", "Pending"], expired: ["منتهٍ", "Expired"], cancelled: ["ملغى", "Cancelled"] };
  function donut(counts) {
    const keys = ["active", "pending", "expired", "cancelled"], tot = keys.reduce((a, k) => a + (counts[k] || 0), 0), R = 54, C = 2 * Math.PI * R;
    let off = 0, arcs = "";
    keys.forEach((k) => { const v = counts[k] || 0; if (!v) return; const len = v / tot * C; const tip = esc(b(SUBLBL[k][0], SUBLBL[k][1]) + ": " + N(v) + " (" + Math.round(v / tot * 100) + "%)"); arcs += `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${SUBCOL[k]}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)" class="seg" tabindex="0" data-tip="${tip}" aria-label="${tip}"/>`; off += len; });
    const legend = keys.map((k) => `<li><i style="background:${SUBCOL[k]}"></i>${b(SUBLBL[k][0], SUBLBL[k][1])}<b>${N(counts[k] || 0)}</b></li>`).join("");
    return `<div class="ov-donut"><svg viewBox="0 0 140 140" role="img" aria-label="${b("توزيع حالات الاشتراك", "Subscription status distribution")}"><circle cx="70" cy="70" r="${R}" fill="none" class="trk" stroke-width="18"/>${arcs}<text x="70" y="67" text-anchor="middle" class="dn">${N(tot)}</text><text x="70" y="84" text-anchor="middle" class="dl">${b("اشتراك", "subs")}</text></svg><ul class="ov-lg">${legend}</ul></div>`;
  }
  const pTitle = (p) => (X.isAr() ? p.title_ar || p.title_en : p.title_en || p.title_ar) || p.id;

  /* ---------- الأقسام ---------- */
  function kpiCard(c) {
    const na = c.v == null;
    const dl = c.d ? `<span class="ov-d d-${c.d.dir}" title="${esc(c.dl)}"><i aria-hidden="true">${c.d.dir === "up" ? "▲" : c.d.dir === "down" ? "▼" : "■"}</i>${esc(c.d.txt)}</span><small class="ov-dl">${esc(c.dl)}</small>` : na ? "" : `<small class="ov-dl ov-nc">${b("لا مقارنة متاحة", "No comparison available")}</small>`;
    /* بطاقات عرض فقط (غير قابلة للنقر): المعلومة التفصيلية تظهر بالتلميح عند التمرير على الأشكال أو أيقونة (i) */
    return `<div class="ov-card tone-${c.tone}" role="group" aria-label="${esc(c.ar + " — " + c.en)}"><span class="ov-top"><span class="ov-ic" aria-hidden="true">${ic(c.icon, 22)}</span><span class="ov-l"><b>${esc(c.ar)}</b><small dir="ltr">${esc(c.en)}</small></span><span class="ov-info" tabindex="0" role="img" data-tip="${esc(c.def)}" aria-label="${esc(c.def)}">i</span></span>
      <div class="ov-mid"><span class="ov-v ${na ? "na" : ""}">${na ? "—" : esc(c.v)}</span>${na ? "" : c.ring || ""}</div>
      ${na ? `<span class="ov-nav">${esc(c.na)}</span>` : `<span class="ov-sub">${esc(c.sub)}</span>${c.strip || ""}<span class="ov-dr">${dl}</span>`}</div>`;
  }
  const emptyBox = (icn, msg) => `<div class="adm-empty sm">${ic(icn, 28)}<p>${msg}</p></div>`;
  function performance(rows, learn) {
    const any = rows.some((r) => r.enrolled > 0 || r.lessons > 0);
    if (!any) return emptyBox("book", b("لا توجد اشتراكات أو دروس منشورة بعد لمقارنة أداء البرامج.", "No subscriptions or published lessons yet to compare program performance."));
    const body = rows.map((r) => {
      const prog = r.avg_progress, comp = pct(r.completed, r.pairs), ex = pct(r.exam_passed, r.exam_attempts);
      const bar = prog == null ? `<span class="ov-nd">${r.lessons ? b("لا مشتركين", "No subscribers") : b("لا دروس منشورة", "No published lessons")}</span>` : `<span class="ov-bar" data-tip="${esc(pTitle(r) + " — " + b("متوسط التقدم ", "avg progress ") + prog + "%")}" tabindex="0"><i style="width:${Math.max(2, Math.min(100, prog))}%"></i></span><b>${prog}%</b>`;
      return `<tr class="${r.enrolled || r.lessons ? "" : "dim"}"><td class="pn"><b>${esc(pTitle(r))}</b><small>${r.lessons ? N(r.lessons) + b(" درس منشور", " published lessons") : b("بلا دروس منشورة", "no published lessons")}</small></td>
        <td>${N(r.enrolled)}<small>${N(r.sub_active)} ${b("ساري", "active")}</small></td>
        <td>${learn ? dur((learn.by_program || {})[r.id] || 0).join(" ") : "—"}</td>
        <td class="pc">${bar}</td>
        <td>${comp == null ? "—" : pctTxt(comp)}<small>${r.pairs ? N(r.completed) + " / " + N(r.pairs) : ""}</small></td>
        <td>${ex == null ? "—" : pctTxt(ex)}<small>${r.exam_attempts ? N(r.exam_passed) + " / " + N(r.exam_attempts) : b("لا محاولات", "no attempts")}</small></td></tr>`;
    }).join("");
    return `<div class="ov-tw"><table class="ov-tbl"><thead><tr><th>${b("البرنامج", "Program")}</th><th>${b("المتدربون", "Learners")}</th><th>${b("ساعات التعلّم (الفترة)", "Learning time (period)")}</th><th>${b("متوسط التقدم", "Avg progress")}</th><th>${b("الإكمال", "Completion")}</th><th>${b("نجاح الاختبارات (الفترة)", "Exam pass (period)")}</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function distribution(d) {
    const sb = d.subscriptions, rows = d.by_program.filter((r) => r.sub_active + r.sub_pending + r.sub_expired + r.sub_cancelled > 0);
    const tot = sb.active + sb.pending + sb.expired + sb.cancelled;
    if (!tot) return emptyBox("users", b("لا توجد اشتراكات مسجّلة لعرض توزيع المتدربين.", "No subscriptions recorded to show the learner distribution."));
    const max = Math.max(1, ...rows.map((r) => r.sub_active + r.sub_pending + r.sub_expired + r.sub_cancelled));
    const bars = rows.map((r) => {
      const t = r.sub_active + r.sub_pending + r.sub_expired + r.sub_cancelled;
      const segs = ["active", "pending", "expired", "cancelled"].map((k) => { const v = r["sub_" + k]; if (!v) return ""; const tip = esc(pTitle(r) + " — " + b(SUBLBL[k][0], SUBLBL[k][1]) + ": " + N(v)); return `<i style="width:${(v / max * 100).toFixed(2)}%;background:${SUBCOL[k]}" tabindex="0" data-tip="${tip}" aria-label="${tip}"></i>`; }).join("");
      return `<li><span class="cl">${esc(pTitle(r))}</span><span class="cb">${segs}</span><span class="cv">${N(t)}</span></li>`;
    }).join("");
    const by = Object.entries(sb.by_scope || {}).map(([k, v]) => `${k === "full" ? b("دورة كاملة", "Full course") : k === "exams" ? b("اختبارات فقط", "Exams only") : esc(k)}: ${N(v)}`).join(" · ");
    return `<div class="ov-dist">${donut(sb)}<ul class="ov-sbars">${bars}</ul></div>
      <p class="sy-muted ov-foot2">${d.trainees.no_subscription == null ? "" : b("المتدربون بلا أي اشتراك: ", "Learners with no subscription: ") + "<b>" + N(d.trainees.no_subscription) + "</b>"}${by ? (d.trainees.no_subscription == null ? "" : " · ") + b("الاشتراكات السارية حسب النطاق: ", "Active by scope: ") + by : ""}</p>`;
  }

  /* ---------- وقت التعلّم (admin_learning) وأقسام الصفحة ---------- */
  const dur = (secs) => (secs > 0 && secs < 3600 ? [N(Math.max(1, Math.round(secs / 60))), b("دقيقة", "min")] : [(Number(secs || 0) / 3600).toLocaleString("en-US", { maximumFractionDigits: 1 }), b("ساعة", "hours")]);
  const hoursOf = (x) => Number((x && x.lesson_secs) || 0) + Number((x && x.exam_secs) || 0);
  const delta = (d) => (d ? `<em class="st-d ${d.dir === "up" ? "up" : d.dir === "down" ? "down" : ""}"><bdi dir="ltr">${esc(d.txt)}</bdi></em>` : "");
  const tile = (label, value, unit, d) => `<div class="st-card"><b>${value}${unit ? ` <small>${unit}</small>` : ""}</b><span>${label}</span>${delta(d)}</div>`;
  const secTitle = (t) => `<h2 class="ov-sec">${t}</h2>`;
  function hero(d, l) {
    if (!l) return `<section class="st-hero"><p>${b("وقت التعلّم غير متاح حاليًا.", "Learning time is not available right now.")}</p></section>`;
    const all = hoursOf(l.cur), t = dur(all), days = Math.max(1, Math.round((new Date(d.range.to) - new Date(d.range.from)) / 86400000));
    const g = hoursOf(l.prev) ? dCount(all, hoursOf(l.prev)) : null, daily = dur(all / days), each = dur(d.active_trainees.value ? all / d.active_trainees.value : 0), la = dur(l.cur.lesson_secs), ex = dur(l.cur.exam_secs);
    const h = all / 3600, equal = h >= 24 ? b("أي ما يعادل " + (h / 24).toLocaleString("en-US", { maximumFractionDigits: 1 }) + " يومًا من التعلّم المتواصل", "Equal to " + (h / 24).toLocaleString("en-US", { maximumFractionDigits: 1 }) + " days of non-stop learning") : "";
    const since = l.tracking_since ? b("وقت الدروس مسجَّل منذ " + l.tracking_since, "Lesson time recorded since " + l.tracking_since) : b("يبدأ عدّ وقت الدروس مع أول متدرب يفتح درسًا", "Lesson time starts counting when a learner opens a lesson");
    return `<section class="st-hero"><p>${b("ساعات تعلّم المتدربين في الفترة المختارة", "Learners' hours in the selected period")}</p>
      <div class="st-big"><b>${t[0]}</b><span>${t[1]}</span></div>${g ? `<div class="st-grow">${delta(g)} ${b("مقارنة بالفترة السابقة", "vs. the previous period")}</div>` : ""}
      ${equal ? `<p>${equal}</p>` : ""}
      <ul class="st-split"><li><b>${la[0]}</b> ${la[1]} ${b("في الدروس", "in lessons")}</li><li><b>${ex[0]}</b> ${ex[1]} ${b("في الاختبارات", "in exams")}</li><li><b>${daily[0]}</b> ${daily[1]} ${b("متوسط يومي", "per day")}</li><li><b>${each[0]}</b> ${each[1]} ${b("لكل متدرب نشط", "per active learner")}</li></ul>
      <p class="st-since">${since}</p></section>`;
  }
  /* الأرقام الأربعة الرئيسية */
  function headline(d, k) {
    const by = {}; k.forEach((c) => (by[c.k] = c));
    const tr = d.trainees, en = d.enrollments;
    const fresh = Object.assign({}, by.trainees, { ar: "المتدربون الجدد", en: "New Trainees", v: N(tr.new), ring: "",
      sub: b("من إجمالي " + N(tr.total) + " متدرب" + (tr.no_subscription == null ? "" : " · " + N(tr.no_subscription) + " بلا اشتراك"), "of " + N(tr.total) + " trainees" + (tr.no_subscription == null ? "" : " · " + N(tr.no_subscription) + " without a subscription")),
      def: b("حسابات بدور «متدرب» أُنشئت في الفترة المختارة.", "Learner accounts created in the selected period.") });
    const subs = Object.assign({}, by.subs, { sub: b(N(en.total) + " تسجيلًا في البرامج · " + N(en.new) + " جديد في الفترة", N(en.total) + " enrollments · " + N(en.new) + " new in period") });
    return [by.active, fresh, subs, by.exam].map(kpiCard).join("");
  }
  function monthly(l, months) {
    const rows = ((l && l.series) || []).slice(-months), top = Math.max(1, ...rows.map((x) => x.secs));
    if (!rows.some((x) => x.secs)) return emptyBox("chart", b("لا ساعات تعلّم مسجّلة بعد.", "No learning hours recorded yet."));
    const mn = (ym) => new Date(ym + "-15T12:00:00Z").toLocaleDateString(X.isAr() ? "ar-u-nu-latn" : "en-GB", { month: "short", year: "2-digit" });
    return `<div class="st-chart">${rows.map((x) => { const v = dur(x.secs); return `<div class="st-col" title="${esc(mn(x.month))}: ${v[0]} ${v[1]}"><span>${x.secs ? v[0] + (x.secs < 3600 ? b(" د", " m") : "") : "0"}</span><div class="st-trk"><i style="height:${Math.round((x.secs / top) * 100)}%"></i></div><small>${esc(mn(x.month))}</small></div>`; }).join("")}</div>`;
  }

  /* ---------- الرسم الكامل ---------- */
  function rangeBar() {
    return RANGES.map((r) => `<button type="button" class="aim-chip ov-chip ${S.range === r[0] ? "on" : ""}" aria-pressed="${S.range === r[0]}" data-ov="range" data-r="${r[0]}">${b(r[1], r[2])}</button>`).join("") +
      `<span class="aim-custom ov-custom" ${S.range === "custom" ? "" : "hidden"}><label>${b("من", "From")} <input type="date" id="ov-from" value="${esc(S.from)}"></label><label>${b("إلى", "To")} <input type="date" id="ov-to" value="${esc(S.to)}"></label><button type="button" class="btn btn-line sm" data-ov="apply">${b("تطبيق", "Apply")}</button></span>` +
      `<label class="ov-psel"><span class="ov-psl">${ic("book", 16)} ${b("الدورة", "Course")}</span><select id="ov-prog" aria-label="${b("اختيار الدورة", "Select course")}">${progOptions()}</select></label>` +
      `<span class="ov-exp"><button type="button" class="btn btn-line" data-ov="export" aria-haspopup="menu" aria-expanded="false">${ic("clipboard", 18)} ${b("تصدير", "Export")}</button><span class="ov-menu" role="menu" hidden><button type="button" role="menuitem" data-ov="xlsx">Excel (.xlsx)</button><button type="button" role="menuitem" data-ov="csv">CSV</button></span></span>`;
  }
  function progOptions() {
    return `<option value="">${b("كل الدورات", "All courses")}</option>` + S.progs.map((p) => `<option value="${esc(p.id)}" ${S.program === p.id ? "selected" : ""}>${esc(pTitle(p))}</option>`).join("");
  }
  /* ---------- التصدير: نفس أرقام اللوحة المعروضة (الفترة + الدورة المحددة) ---------- */
  function exportRows(d) {
    const k = kpis(d), sel = d.selected, today = new Date().toISOString().slice(0, 10);
    const rows = [[b("نظرة عامة — تصدير", "Overview — export")], [b("الدورة", "Course"), sel ? pTitle(sel) : b("كل الدورات", "All courses")], [b("الفترة", "Period"), d.range.from.slice(0, 10) + " → " + d.range.to.slice(0, 10)], [b("المنطقة الزمنية", "Time zone"), d.range.tz], [b("تاريخ التصدير", "Exported"), today], [],
      [b("المؤشر", "Indicator"), b("القيمة", "Value"), b("التغيّر", "Change"), b("التفاصيل", "Details")]];
    if (S.learn) { const c = S.learn.cur; rows.push([b("ساعات التعلّم", "Learning hours"), Math.round(hoursOf(c) / 36) / 100, "", ""], [b("ساعات في الدروس", "Lesson hours"), Math.round(c.lesson_secs / 36) / 100, "", ""], [b("ساعات في الاختبارات", "Exam hours"), Math.round(c.exam_secs / 36) / 100, "", ""], [b("طلبات اشتراك", "Subscription requests"), c.requests, "", ""], [b("تنزيل ملفات", "File downloads"), c.downloads, "", ""], [b("أسئلة للمساعد", "AI questions"), c.ai, "", ""]); }
    k.filter((c) => c.k !== "revenue" && c.k !== "certs" && c.k !== "engage" && c.k !== "programs").forEach((c) => rows.push([b(c.ar, c.en), c.v == null ? c.na : c.v, c.d ? c.d.txt + " (" + c.dl + ")" : "", c.sub || ""]));
    rows.push([], [b("أداء البرامج", "Program performance")], [b("البرنامج", "Program"), b("متدربون", "Learners"), b("اشتراكات سارية", "Active subs"), b("دروس منشورة", "Lessons"), b("متوسط التقدم %", "Avg progress %"), b("أكملوا", "Completed"), b("محاولات اختبار", "Exam attempts"), b("ناجحة", "Passed")]);
    (sel ? d.by_program.filter((r) => r.id === sel.id) : d.by_program).forEach((r) => rows.push([pTitle(r), r.enrolled, r.sub_active, r.lessons, r.avg_progress == null ? "" : r.avg_progress, r.completed, r.exam_attempts, r.exam_passed]));
    rows.push([], [b("السلسلة الزمنية (" + d.range.granularity + ")", "Time series (" + d.range.granularity + ")")], ["day", "registrations", "enrollments", "active", "lessons", "exams_started", "ai_questions", "exam_attempts", "exam_passed", "subs_new", "certs"]);
    (d.series || []).forEach((r) => rows.push([r.day, r.registrations, r.enrollments, r.active, r.lessons, r.exams_started, r.ai_questions, r.exam_attempts, r.exam_passed, r.subs_new, r.certs]));
    return rows;
  }
  function doExport(fmt) {
    if (!S.data) return;
    const rows = exportRows(S.data), name = "overview-" + (S.program || "all") + "-" + new Date().toISOString().slice(0, 10);
    try {
      if (fmt === "xlsx") { window.XLSXLITE.download(name + ".xlsx", window.XLSXLITE.write(rows, { rtl: X.isAr(), sheet: "Overview" })); } else X.downloadCsv(name + ".csv", rows);
      if (X.toast) X.toast(b("تم تصدير الملف.", "File exported."));
    } catch (e) { if (X.toast) X.toast(b("تعذّر التصدير.", "Export failed.")); }
  }
  const fmtAt = (t) => new Date(t).toLocaleString(X.isAr() ? "ar-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  function view() {
    return `<div class="ov" id="ov-root"><header class="adm-head"><div><h1>${b("نظرة عامة", "Overview")}</h1><p>${b("ساعات التعلّم والنمو وأداء الدورات من بيانات المنصة الفعلية، مع مقارنة بالفترة السابقة.", "An executive dashboard of the platform's key indicators from its real data, compared with the previous period.")}</p></div>
      <div class="adm-hbtns"><span class="ov-at sy-muted" id="ov-at"></span><button type="button" class="btn btn-line" data-ov="reload">${ic("loop", 18)} ${b("تحديث", "Refresh")}</button></div></header>
      <div class="ov-filter" role="group" aria-label="${b("الفترة الزمنية", "Time range")}">${rangeBar()}</div>
      <div id="ov-body" aria-live="polite"></div><div class="aim-tip ov-tip" role="status" hidden></div></div>`;
  }
  const loadingHtml = () => `<div class="ov-sk" aria-busy="true"><div class="ov-grid">${Array.from({ length: 4 }, () => '<div class="ov-card sk"><i></i><i></i><i></i></div>').join("")}</div><p class="sy-muted">${b("جارٍ تحميل المؤشرات…", "Loading indicators…")}</p></div>`;
  function errHtml(msg) { return `<div class="adm-empty sm ov-err" role="alert">${ic("shield", 28)}<p>${esc(msg)}</p><button type="button" class="btn btn-line sm" data-ov="reload">${b("إعادة المحاولة", "Retry")}</button></div>`; }
  function paint() {
    const box = root && root.isConnected ? root.querySelector("#ov-body") : null; if (!box) return;
    const at = root.querySelector("#ov-at");
    if (S.err) { box.innerHTML = errHtml(S.err); if (at) at.textContent = ""; return; }
    const d = S.data; if (!d) { box.innerHTML = loadingHtml(); return; }
    if (at) at.textContent = b("آخر تحديث: ", "Last updated: ") + fmtAt(d.generated_at);
    S.gran = d.range.granularity;
    if (!S.progs.length || !d.selected) S.progs = (d.by_program || []).map((r) => ({ id: r.id, title_ar: r.title_ar, title_en: r.title_en }));
    const ps = root.querySelector("#ov-prog"); if (ps) ps.innerHTML = progOptions();
    const k = kpis(d), gran = d.range.granularity, series = d.series || [];
    const perfRows = d.selected ? (d.by_program || []).filter((r) => r.id === d.selected.id) : d.by_program || [];
    const banner = d.selected ? `<div class="ov-banner">${ic("book", 18)}<span><b>${esc(pTitle(d.selected))}</b> · ${b("كل المؤشرات والرسوم أدناه محصورة بمشتركي هذه الدورة.", "All indicators and charts below are limited to this course's subscribers.")}</span><button type="button" class="btn btn-line sm" data-ov="clearprog">${b("كل الدورات", "All courses")}</button></div>` : "";
    const hasTrend = series.some((r) => r.enrollments || r.registrations);
    const granLbl = gran === "day" ? b("يوميًا", "daily") : gran === "week" ? b("أسبوعيًا", "weekly") : b("شهريًا", "monthly");
    const l = S.learn, cur = (l && l.cur) || {}, prev = (l && l.prev) || {}, eg = d.engagement, cm = k.find((c) => c.k === "completion");
    const useTile = (label, key, unit) => tile(label, cur[key] == null ? "—" : N(cur[key]), cur[key] == null ? "" : unit || "", cur[key] == null ? null : dCount(cur[key], prev[key]));
    box.innerHTML = `${banner}${hero(d, l)}<div class="ov-grid four">${headline(d, k)}</div>
      ${secTitle(b("التعلّم", "Learning"))}
      <div class="st-grid four">${tile(b("درس مكتمل", "lessons completed"), N(eg.lessons_completed), "", dCount(eg.lessons_completed, eg.lessons_completed_prev))}${tile(b("معدل إكمال الدورات", "course completion rate"), cm.v == null ? "—" : esc(cm.v), "", null)}${tile(b("اختبار بدأ", "exams started"), N(eg.exams_started), "", dCount(eg.exams_started, eg.exams_started_prev))}</div>
      <section class="sy-card ov-panel"><div class="sy-ch"><h3>${b("ساعات التعلّم شهريًا", "Learning hours by month")}</h3></div>${monthly(l, S.range === "year" ? 12 : 6)}</section>
      ${secTitle(b("النمو", "Growth"))}
      <div class="st-grid two">${useTile(b("طلبات اشتراك", "subscription requests"), "requests")}${d.selected ? "" : useTile(b("زوار أدّوا الاختبار التجريبي", "trial exam takers"), "trial")}</div>
      <div class="ov-row2">
        <section class="sy-card ov-panel"><div class="sy-ch"><h3>${b("تطور التسجيلات", "Enrollment Trends")}</h3><span class="aim-legend"><i class="lg-en"></i>${b("تسجيلات جديدة", "New enrollments")} <i class="lg-rg"></i>${b("حسابات جديدة", "New accounts")} · ${granLbl}</span></div>${hasTrend ? trendChart(series, gran) : emptyBox("chart", b("لا تسجيلات ولا حسابات جديدة في هذه الفترة.", "No enrollments or new accounts in this period."))}</section>
        <section class="sy-card ov-panel"><div class="sy-ch"><h3>${b("توزيع المتدربين", "Learner Distribution")}</h3><span class="sy-muted">${b("حسب البرنامج وحالة الاشتراك", "By program and subscription status")}</span></div>${distribution(d)}</section>
      </div>
      ${secTitle(b("الدورات", "Courses"))}
      <section class="sy-card ov-panel"><div class="sy-ch"><h3>${b("أداء البرامج", "Course Performance")}</h3><span class="sy-muted">${b("التقدم والإكمال حتى نهاية الفترة", "Progress and completion up to the end of the period")}</span></div>${performance(perfRows, l)}</section>
      ${secTitle(b("الاستخدام والرضا", "Usage and satisfaction"))}
      <div class="st-grid four">${useTile(b("تنزيل ملفات", "file downloads"), "downloads")}${useTile(b("أسئلة للمساعد الذكي", "AI assistant questions"), "ai")}${useTile(b("متوسط تقييم الدورات", "average course rating"), "rating", "/ 5")}</div>
      <p class="sy-muted ov-foot">${b("الفترة", "Period")}: ${esc(fmtAt(d.range.from))} → ${esc(fmtAt(d.range.to))} · ${b("تُقارَن بالفترة السابقة المماثلة", "compared with the equal previous period")} · ${b("المنطقة الزمنية", "Time zone")}: ${esc(d.range.tz)} · ${b("الأرقام للمتدربين فقط (المديرون مستثنون). الإيرادات غير معروضة لأن الدفع يتم خارج المنصة.", "Figures cover learners only (admins excluded). Revenue is not shown because payment happens outside the platform.")}</p>`;
  }

  async function load(force) {
    if (!root || !root.isConnected) return;
    const a = rangeArgs(S);
    const box = root.querySelector("#ov-body");
    if (!a) { S.err = b("اختر تاريخي البداية والنهاية (البداية قبل النهاية).", "Pick a start and end date (start before end)."); paint(); return; }
    if (a._days > 800) { S.err = b("الحد الأقصى للنطاق 800 يوم.", "The range is limited to 800 days."); paint(); return; }
    const my = ++S.seq; S.loading = true; S.err = "";
    if (box && (force || !S.data)) box.innerHTML = loadingHtml();
    try {
      const arg = { from: a.p_from, to: a.p_to, tz: a.p_tz }; if (S.program) arg.program = S.program;
      const learnArg = { from: a.p_from, to: a.p_to }; if (S.program) learnArg.program = S.program;
      const [{ data, error }, learn] = await Promise.all([X.db.rpc("admin_overview", { p: arg }), Promise.resolve(X.db.rpc("admin_learning", { p: learnArg })).catch((e) => ({ error: e }))]);
      if (my !== S.seq) return;
      if (error) throw error;
      S.data = data; S.learn = learn && !learn.error ? learn.data : null; S.at = Date.now();
    } catch (e) {
      if (my !== S.seq) return;
      S.err = b("تعذّر تحميل النظرة العامة. حاول مجددًا.", "Could not load the overview. Please try again."); S.data = null;
      try { console.warn("admin_overview", e && (e.code || e.message)); } catch (z) { /* ignore */ }
    }
    S.loading = false; paint();
  }

  /* ---------- تفاعل ---------- */
  function tipShow(e) {
    const t = e.target.closest && e.target.closest("[data-tip]"), tip = root && root.querySelector(".ov-tip"); if (!t || !tip) return;
    tip.textContent = t.getAttribute("data-tip"); tip.hidden = false;
    const r = t.getBoundingClientRect(), pr = root.getBoundingClientRect(), w = Math.min(320, pr.width - 16);
    tip.style.maxWidth = w + "px";
    tip.style.top = Math.max(0, r.top - pr.top - tip.offsetHeight - 8) + "px";
    tip.style.left = Math.min(Math.max(8, r.left - pr.left + r.width / 2 - w / 2), Math.max(8, pr.width - w - 8)) + "px";
  }
  const tipHide = () => { const tip = root && root.querySelector(".ov-tip"); if (tip) tip.hidden = true; };
  function wire(view) {
    root = view.querySelector("#ov-root"); if (!root) return;
    root.addEventListener("click", (e) => {
      const mn = root.querySelector(".ov-menu"), eb = root.querySelector('[data-ov="export"]');
      const t = e.target.closest("[data-ov]");
      if (mn && !mn.hidden && !(t && t.dataset.ov === "export")) { mn.hidden = true; if (eb) eb.setAttribute("aria-expanded", "false"); }
      if (!t || !root.contains(t)) return;
      const a = t.dataset.ov;
      if (a === "export") { if (mn) { mn.hidden = !mn.hidden; t.setAttribute("aria-expanded", String(!mn.hidden)); } }
      else if (a === "xlsx" || a === "csv") doExport(a);
      else if (a === "clearprog") { S.program = ""; const ps = root.querySelector("#ov-prog"); if (ps) ps.value = ""; load(true); }
      else if (a === "range") {
        S.range = t.dataset.r;
        root.querySelectorAll(".ov-chip").forEach((c) => { const on = c.dataset.r === S.range; c.classList.toggle("on", on); c.setAttribute("aria-pressed", on); });
        const cu = root.querySelector(".ov-custom"); if (cu) cu.hidden = S.range !== "custom";
        if (S.range !== "custom") load(true); else { const f = root.querySelector("#ov-from"); if (f) f.focus(); }
      } else if (a === "apply") { S.from = (root.querySelector("#ov-from") || {}).value || ""; S.to = (root.querySelector("#ov-to") || {}).value || ""; load(true); }
      else if (a === "reload") load(true);
    });
    root.addEventListener("change", (e) => { if (e.target && e.target.id === "ov-prog") { S.program = e.target.value; load(true); } });
    root.addEventListener("keydown", (e) => { if (e.key === "Escape") { const mn = root.querySelector(".ov-menu"); if (mn) mn.hidden = true; } });
    root.addEventListener("mouseover", tipShow); root.addEventListener("focusin", tipShow); root.addEventListener("mouseout", tipHide); root.addEventListener("focusout", tipHide);
    if (S.data && Date.now() - S.at < STALE_MS) paint(); else load(true);
  }
  /* تحديث هادئ عند عودة المدير للتبويب بعد مدة (بدون وميض) */
  document.addEventListener("visibilitychange", () => { if (!document.hidden && root && root.isConnected && S.data && Date.now() - S.at > STALE_MS) load(false); });

  window.AOV = { init: (ax) => { X = ax; }, view, wire, _test: { rangeArgs, dCount, dPts, pct, kpis: (d) => kpis(d) } };
})();
