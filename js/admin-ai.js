/* إدارة المساعد الذكي (لوحة الإدارة) — المرحلة 1: مجموعة جانبية ومسارات #/admin/ai/<tab>.
   التبويبات العاملة: نظرة عامة · المساعدون · إعدادات الذكاء الاصطناعي (المزوّدون والمفتاح والأسعار واختبار الاتصال) · سجلات النظام.
   التبويبات الأخرى (مصادر المعرفة، التعليمات، ساحة التجربة، المحادثات، الأسئلة غير المجابة، الاستهلاك) تظهر معطّلة
   بعلامة المرحلة القادمة ولا تعرض أي بيانات. لا أرقام وهمية: ما لا يتوفر بعد يُعرض «يتوفر في المرحلة N».
   المصدر: دوال ai_* (is_admin() داخل كل دالة، وكل تعديل يُسجَّل في سجل التدقيق) و Edge Functions:
   ai-test-connection (اختبار الاتصال) و integration-secrets (حفظ/حذف المفتاح في Vault؛ لا تعود أي قيمة سرية أبدًا). */
(function () {
  "use strict";
  let X = null, H = null;
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const N = (n) => (n == null ? "—" : Number(n).toLocaleString("en-US"));

  /* [المفتاح، الأيقونة، العنوان عربي، إنجليزي، المرحلة (0 = متاح الآن)] */
  const TABS = [
    ["overview", "gauge", "نظرة عامة", "Overview", 0],
    ["assistants", "bot", "المساعدون", "Assistants", 0],
    ["providers", "key", "إعدادات الذكاء الاصطناعي", "AI Settings", 0],
    ["logs", "list", "سجلات النظام", "System logs", 0],
    ["sources", "book", "مصادر الدورة والمعرفة", "Course & knowledge sources", 2],
    ["instructions", "doc", "التعليمات", "Instructions", 2],
    ["playground", "flask", "ساحة التجربة", "Playground", 2],
    ["conversations", "msg", "المحادثات", "Conversations", 2],
    ["unanswered", "help", "أسئلة بلا إجابة", "Unanswered questions", 2],
    ["usage", "chart", "الاستهلاك التفصيلي", "Detailed usage", 3]
  ];
  const SVG = {
    spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    gauge: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l4-5"/><circle cx="12" cy="15" r="1.4"/>',
    bot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l2 2M15 8l2 2"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    doc: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M7 5l12 7-12 7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'
  };
  const ic = (n, s) => (SVG[n] ? `<svg class="ic" width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${SVG[n]}</svg>` : X.ic(n, s || 18));
  const isAi = (sec) => /^ai:/.test(sec || "");
  const key = (sec) => String(sec || "").slice(3);
  const tabOf = (sec) => TABS.find((t) => t[0] === key(sec));
  const label = (sec) => { const t = isAi(sec) && tabOf(sec); return t ? b(t[2], t[3]) : null; };
  const L2 = (m, k) => (m[k] ? b(m[k][0], m[k][1]) : k || "—");

  /* ---------- قواميس العرض ---------- */
  const ST = { draft: ["مسودة", "Draft"], active: ["مفعّل", "Active"], paused: ["موقوف مؤقتًا", "Paused"] };
  const LANG = { ar: ["العربية", "Arabic"], en: ["الإنجليزية", "English"], auto: ["حسب لغة المتعلم", "Learner's language"] };
  const STYLE = { explanatory: ["شرح مفصّل", "Explanatory"], socratic: ["سقراطي (بالأسئلة)", "Socratic"], concise: ["مختصر", "Concise"], step_by_step: ["خطوة بخطوة", "Step by step"], exam_coach: ["مدرّب اختبارات", "Exam coach"] };
  const LVL = { debug: ["تصحيح", "Debug"], info: ["معلومة", "Info"], warn: ["تحذير", "Warning"], error: ["خطأ", "Error"] };
  const ERRC = {
    provider_not_connected: ["هذا المزوّد غير متصل بعد في هذه المرحلة.", "This provider is not connected yet in this phase."],
    model_not_allowed: ["النموذج ليس نموذج محادثة في قائمة هذا المزوّد.", "The model is not a chat model in this provider's list."],
    key_missing: ["لا يوجد مفتاح API. احفظ المفتاح أولًا.", "No API key. Save the key first."],
    auth_failed: ["رفض المزوّد المفتاح (غير صالح أو بلا صلاحية).", "The provider rejected the key (invalid or not permitted)."],
    quota_exceeded: ["تجاوزت الحصة المتاحة لدى المزوّد.", "Provider quota exceeded."],
    rate_limited: ["طلبات كثيرة لدى المزوّد؛ أعد المحاولة بعد قليل.", "Provider rate limit; try again shortly."],
    model_not_found: ["النموذج غير موجود لدى المزوّد.", "The model does not exist at the provider."],
    bad_request: ["رفض المزوّد الطلب.", "The provider rejected the request."],
    upstream_unavailable: ["خدمة المزوّد غير متاحة حاليًا.", "The provider service is currently unavailable."],
    timeout: ["لم يصل رد خلال المهلة.", "No answer within the timeout."],
    network_error: ["تعذّر الوصول إلى المزوّد.", "Could not reach the provider."],
    empty_answer: ["وصل رد بلا نص.", "The provider returned no text."],
    too_many_tests: ["اختبارات كثيرة خلال دقيقة؛ انتظر قليلًا.", "Too many tests in a minute; wait a little."]
  };
  const SETTINGS_SEL = [
    ["answer_length", "طول الإجابة", "Answer length", { short: ["قصيرة", "Short"], medium: ["متوسطة", "Medium"], long: ["مفصّلة", "Long"] }],
    ["tone", "النبرة", "Tone", { formal: ["رسمية", "Formal"], friendly: ["ودودة", "Friendly"], neutral: ["محايدة", "Neutral"] }],
    ["format", "التنسيق", "Format", { markdown: ["منسّق (عناوين وقوائم)", "Formatted (markdown)"], plain: ["نص عادي", "Plain text"] }],
    ["reply_language", "لغة الرد", "Reply language", { assistant: ["لغة المساعد", "Assistant language"], learner: ["لغة سؤال المتعلم", "Learner's question language"] }]
  ];
  const SETTINGS_ANS = [
    ["cite_sources", "الإحالة إلى مصادر الدورة", "Cite course sources"], ["show_sources", "عرض المصادر للمتعلم", "Show sources to the learner"],
    ["include_examples", "إضافة أمثلة", "Include examples"], ["use_pmi_terms", "استخدام مصطلحات PMI", "Use PMI terminology"],
    ["allow_general_knowledge", "السماح بالمعرفة العامة خارج محتوى الدورة", "Allow general knowledge beyond the course"],
    ["refuse_off_topic", "رفض الأسئلة خارج موضوع الدورة", "Refuse off-topic questions"], ["admit_uncertainty", "التصريح بعدم المعرفة بدل التخمين", "Say “I don't know” instead of guessing"]
  ];
  const SETTINGS_CAP = [
    ["cap_explain_concepts", "شرح المفاهيم", "Explain concepts"], ["cap_practice_questions", "أسئلة تدريبية", "Practice questions"],
    ["cap_generate_quizzes", "إنشاء اختبارات قصيرة", "Generate short quizzes"], ["cap_summarize_lessons", "تلخيص الدروس", "Summarize lessons"],
    ["cap_exam_tips", "نصائح الاختبار", "Exam tips"], ["cap_study_plan", "خطة مذاكرة", "Study plan"],
    ["cap_solve_graded_work", "حل الأعمال المقيَّمة (غير مستحسن)", "Solve graded work (not recommended)"]
  ];

  /* ---------- أدوات ---------- */
  const usd = (v) => { if (v == null) return "—"; const n = Number(v); if (!n) return "$0.00"; return "$" + (n < 0.01 ? n.toFixed(6).replace(/0+$/, "") : n.toFixed(2)); };
  const dt = (d) => (H ? H.dt(d) : d || "—");
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
  const stBadge = (s) => `<span class="aim-st s-${esc(s)}"><i></i>${esc(L2(ST, s))}</span>`;
  const later = (ph) => `<span class="aim-later">${b("يتوفر في المرحلة " + ph, "Available in phase " + ph)}</span>`;
  const errMsg = (e) => {
    const m = String((e && e.message) || e || ""), l = m.toLowerCase();
    if (l.includes("already active for this course")) { const q = m.match(/"([^"]+)"/); return b("يوجد مساعد مفعّل آخر لهذه الدورة" + (q ? " («" + q[1] + "»)" : "") + ". أوقفه مؤقتًا أولًا؛ مساعد واحد فقط مفعّل لكل دورة.", "Another assistant is already active for this course" + (q ? " (“" + q[1] + "”)" : "") + ". Pause it first: only one active assistant per course."); }
    if (l.includes("provider") && l.includes("is disabled")) return b("لا يمكن التفعيل: المزوّد معطّل في إعدادات الذكاء الاصطناعي.", "Cannot activate: the provider is disabled in AI Settings.");
    if (l.includes("only draft assistants can be deleted")) return b("يمكن حذف المساعد في حالة «مسودة» فقط.", "Only draft assistants can be deleted.");
    if (l.includes("cannot be backdated")) return b("لا يمكن إدخال سعر بتاريخ سابق؛ التكلفة المسجّلة سابقًا لا تتغيّر.", "Prices cannot be backdated; already-logged costs never change.");
    if (l.includes("not connected yet")) return b("هذا المزوّد غير متصل بعد في هذه المرحلة ولا يمكن تفعيله.", "This provider is not connected yet in this phase and cannot be enabled.");
    if (l.includes("pause the active assistants")) return b("أوقف المساعدين المفعّلين لهذا المزوّد قبل تعطيله.", "Pause this provider's active assistants before disabling it.");
    if (l.includes("used to cost usage")) return b("استُخدم هذا السعر لحساب تكلفة سابقة فلا يمكن حذفه؛ أضف سعرًا جديدًا بدلًا منه.", "This price already costed usage and cannot be deleted; add a new price instead.");
    if (l.includes("invalid transition")) return b("انتقال حالة غير مسموح.", "Status change not allowed.") + " (" + m + ")";
    if (l.includes("invalid input") || l.includes("cannot activate")) return m;
    return H ? H.err(e) : m;
  };
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (z) { return "UTC"; } };
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const rpc = (fn, a) => H.rpcv(fn, a);

  /* ---------- الحالة ---------- */
  const S = {
    ov: { range: "30d", from: "", to: "", data: null, loading: false, err: "", seq: 0 },
    as: { rows: null, loading: false, err: "", q: "", st: "", course: "", sort: "updated" },
    pv: { data: null, loading: false, err: "", busy: {}, test: {}, testModel: {} },
    lg: { rows: [], next: null, sources: [], loading: false, err: "", loaded: false, f: { level: "", source: "", q: "", from: "", to: "" } },
    courses: null
  };
  let root = null;

  /* ---------- القائمة الجانبية ---------- */
  const GKEY = "adm.aigrp.v1";
  function navHtml(cur) {
    let saved = "1"; try { saved = localStorage.getItem(GKEY) || "1"; } catch (z) { /* ignore */ }
    const open = isAi(cur) || saved !== "0";
    return `<details class="adm-navgrp aim-grp" ${open ? "open" : ""}><summary>${ic("spark", 18)}<span>${b("إدارة المساعد الذكي", "AI Assistant Management")}</span><i class="sy-chev">${ic("down", 16)}</i></summary><nav aria-label="${b("إدارة المساعد الذكي", "AI Assistant Management")}">${TABS.map((t) => {
      if (t[4]) return `<button type="button" class="adm-nav adm-snav aim-soon" disabled aria-disabled="true" title="${b("قيد التنفيذ في المرحلة " + t[4], "Coming in phase " + t[4])}">${ic(t[1], 18)}<span>${b(t[2], t[3])}</span><em class="aim-ph">${b("المرحلة " + t[4], "Phase " + t[4])}</em></button>`;
      const k = "ai:" + t[0], on = cur === k;
      return `<button type="button" class="adm-nav adm-snav ${on ? "on" : ""}" data-sec="${k}" ${on ? 'aria-current="page"' : ""}>${ic(t[1], 18)}<span>${b(t[2], t[3])}</span></button>`;
    }).join("")}</nav></details>`;
  }

  /* ---------- الهيكل ---------- */
  const head = (t, d, btns) => `<header class="adm-head"><div><h1>${t}</h1><p>${d}</p></div>${btns ? `<div class="adm-hbtns">${btns}</div>` : ""}</header>`;
  const refreshBtn = () => `<button type="button" class="btn btn-line" data-ai="reload">${ic("refresh", 18)} ${b("تحديث", "Refresh")}</button>`;
  function view(sec) {
    const k = key(sec), t = tabOf(sec);
    if (!H) return `<div class="adm-empty"><h3>${b("الصفحة غير متاحة", "Page unavailable")}</h3><p>${b("ملف إدارة النظام لم يُحمَّل؛ حدّث الصفحة.", "The system admin script did not load; refresh the page.")}</p></div>`;
    if (!t || t[4]) return `<div id="aim-root">${head(b("إدارة المساعد الذكي", "AI Assistant Management"), "")}<section class="sy-card sy-soon"><h2>${b("غير متاح بعد", "Not available yet")}</h2></section></div>`;
    let h = "";
    if (k === "overview") h = head(b("نظرة عامة على المساعد الذكي", "AI Assistant overview"), b("أرقام فعلية من سجل الاستخدام. ما يعتمد على مراحل لاحقة يظهر «يتوفر في المرحلة N» وليس صفرًا.", "Real numbers from the usage log. Anything that depends on later phases shows “available in phase N”, never zero."), refreshBtn()) + `<div class="aim-range" role="group" aria-label="${b("الفترة", "Period")}">${rangeBar()}</div><div id="aim-body"></div>`;
    else if (k === "assistants") h = head(b("المساعدون", "Assistants"), b("مساعد لكل دورة؛ مساعد واحد فقط يمكن أن يكون مفعّلًا في الدورة الواحدة. المحادثة مع المتعلمين تبدأ في المرحلة 2.", "One assistant per course row; only one can be active per course. Chat with learners starts in phase 2."), refreshBtn() + `<button type="button" class="btn btn-gold" data-ai="new">${ic("plus", 18)} ${b("مساعد جديد", "New assistant")}</button>`) + `<div id="aim-body"></div>`;
    else if (k === "providers") h = head(b("إعدادات الذكاء الاصطناعي", "AI Settings"), b("المزوّدون والنماذج وإعدادات التوليد والحدود وأسعار النماذج واختبار الاتصال. المفتاح يُحفظ في خزنة الخادم ولا يُعرض أبدًا.", "Providers, models, generation settings, limits, model prices and connection tests. The key is stored in the server vault and never shown."), refreshBtn()) + `<div id="aim-body"></div>`;
    else if (k === "logs") h = head(b("سجلات نظام المساعد الذكي", "AI system logs"), b("أحداث تشغيلية مختصرة (اختبارات الاتصال وتغييرات الحالة). لا تحتوي نصوص الأسئلة أو المفاتيح.", "Short operational events (connection tests, status changes). They never contain prompts or keys."), refreshBtn()) + `<div id="aim-body"></div>`;
    return `<div id="aim-root" class="aim">${h}</div>`;
  }
  function wire(rootEl, sec) {
    const g = rootEl.querySelector(".aim-grp"); if (g) g.addEventListener("toggle", () => { try { localStorage.setItem(GKEY, g.open ? "1" : "0"); } catch (z) { /* ignore */ } });
    if (!isAi(sec) || !H) return;
    root = rootEl.querySelector("#aim-root"); if (!root) return;
    const k = key(sec);
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
    root.addEventListener("input", onInput);
    root.addEventListener("mouseover", tipShow); root.addEventListener("focusin", tipShow); root.addEventListener("mouseout", tipHide);
    if (k === "overview") loadOverview();
    else if (k === "assistants") loadAssistants();
    else if (k === "providers") loadProviders();
    else if (k === "logs") loadLogs(false);
  }
  const body = () => root && root.isConnected && root.querySelector("#aim-body");
  const cur = () => (root && root.isConnected ? key(window.AAI._sec || "") : "");

  /* =====================================================================  نظرة عامة */
  const RANGES = [["today", "اليوم", "Today"], ["7d", "7 أيام", "7 days"], ["30d", "30 يومًا", "30 days"], ["month", "هذا الشهر", "This month"], ["custom", "مخصص", "Custom"]];
  function rangeBar() {
    const o = S.ov;
    return RANGES.map((r) => `<button type="button" class="aim-chip ${o.range === r[0] ? "on" : ""}" aria-pressed="${o.range === r[0]}" data-ai="range" data-r="${r[0]}">${b(r[1], r[2])}</button>`).join("") +
      `<span class="aim-custom" ${o.range === "custom" ? "" : "hidden"}><label>${b("من", "From")} <input type="date" id="aim-from" value="${esc(o.from)}"></label><label>${b("إلى", "To")} <input type="date" id="aim-to" value="${esc(o.to)}"></label><button type="button" class="btn btn-line sm" data-ai="apply">${b("تطبيق", "Apply")}</button></span>`;
  }
  function rangeArgs() {
    const now = new Date(), tomorrow = new Date(dayStart(now).getTime() + 86400000); let from;
    const r = S.ov.range;
    if (r === "today") from = dayStart(now);
    else if (r === "7d") from = new Date(dayStart(now).getTime() - 6 * 86400000);
    else if (r === "month") from = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (r === "custom") {
      const f = S.ov.from, t = S.ov.to; if (!f || !t) return null;
      const [fy, fm, fd] = f.split("-").map(Number), [ty, tm, td] = t.split("-").map(Number);
      const a = new Date(fy, fm - 1, fd), z = new Date(ty, tm - 1, td + 1);
      if (!(a < z)) return null;
      return { p_from: a.toISOString(), p_to: z.toISOString(), p_tz: tz() };
    } else from = new Date(dayStart(now).getTime() - 29 * 86400000);
    return { p_from: from.toISOString(), p_to: tomorrow.toISOString(), p_tz: tz() };
  }
  async function loadOverview() {
    const o = S.ov, a = rangeArgs(), box = body(); if (!box) return;
    if (!a) { box.innerHTML = `<p class="adm-err" role="alert">${b("اختر تاريخي البداية والنهاية (البداية قبل النهاية).", "Pick a start and end date (start before end).")}</p>`; return; }
    const my = ++o.seq; o.loading = true; o.err = ""; box.innerHTML = H.loading();
    try { const d = await rpc("ai_overview_stats", a); if (my !== o.seq) return; o.data = d; }
    catch (e) { if (my !== o.seq) return; o.err = errMsg(e); }
    o.loading = false; paintOverview();
  }
  const stat = (icn, val, lbl, sub, cls) => `<div class="adm-stat ${cls || ""}"><span class="si">${ic(icn, 18)}</span><div><b>${val}</b><small>${lbl}</small>${sub ? `<em class="aim-sub">${sub}</em>` : ""}</div></div>`;
  function paintOverview() {
    const box = body(); if (!box) return; const o = S.ov;
    if (o.err) { box.innerHTML = H.errBox(o.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    const d = o.data; if (!d) { box.innerHTML = H.loading(); return; }
    const as = d.assistants || {}, u = d.usage || {}, c = d.cost || {}, na = d.not_available || {};
    const costSub = (c.unpriced_requests ? b(N(c.unpriced_requests) + " طلب بلا سعر (" + N(c.unpriced_tokens) + " رمز) غير محسوب", N(c.unpriced_requests) + " unpriced request(s) (" + N(c.unpriced_tokens) + " tokens) not counted") : c.prices_defined ? b("كل الطلبات مسعّرة", "All requests priced") : b("لم تُدخل أسعار نماذج بعد", "No model prices entered yet"));
    let h = `<div class="adm-stats aim-stats">
      ${stat("bot", N(as.total), b("المساعدون", "Assistants"), b(N(as.active) + " مفعّل · " + N(as.paused) + " موقوف · " + N(as.draft) + " مسودة", N(as.active) + " active · " + N(as.paused) + " paused · " + N(as.draft) + " draft"))}
      ${stat("book", N(as.courses_linked) + " / " + N(d.courses_total), b("دورات مرتبطة بمساعد", "Courses with an assistant"))}
      ${stat("chart", N(u.requests), b("طلبات للمزوّد في الفترة", "Provider requests in period"), b(N(u.ok) + " ناجح · " + N(u.failed) + " فاشل", N(u.ok) + " ok · " + N(u.failed) + " failed"), u.failed ? "sy-warning" : "")}
      ${stat("list", N((u.input_tokens || 0) + (u.output_tokens || 0)), b("الرموز (Tokens)", "Tokens"), b("دخل " + N(u.input_tokens) + " · خرج " + N(u.output_tokens), "in " + N(u.input_tokens) + " · out " + N(u.output_tokens)))}
      ${stat("gauge", usd(c.priced_total), b("التكلفة التقديرية (USD)", "Estimated cost (USD)"), costSub, c.unpriced_requests ? "sy-warning" : "")}
    </div>
    <div class="adm-stats aim-stats aim-later-row">
      ${[["conversations", "msg", "المحادثات", "Conversations"], ["questions", "help", "أسئلة المتعلمين", "Learner questions"], ["unanswered", "help", "أسئلة بلا إجابة", "Unanswered"], ["knowledge_sources", "book", "مصادر المعرفة", "Knowledge sources"], ["satisfaction", "spark", "رضا المتعلمين", "Learner satisfaction"]]
        .map((x) => stat(x[1], "—", b(x[2], x[3]), later(na[x[0]] || 2), "aim-na")).join("")}
    </div>`;
    const daily = d.daily || [], any = (u.requests || 0) > 0;
    h += `<div class="sy-grid2 aim-charts">
      <section class="sy-card"><div class="sy-ch"><h3>${b("الطلبات يوميًا", "Requests per day")}</h3><span class="aim-legend"><i class="lg-ok"></i>${b("ناجح", "OK")} <i class="lg-bad"></i>${b("فاشل", "Failed")}</span></div>${any ? barsChart(daily) : emptyChart()}</section>
      <section class="sy-card"><div class="sy-ch"><h3>${b("الرموز عبر الزمن", "Tokens over time")}</h3><span class="aim-legend"><i class="lg-in"></i>${b("دخل", "Input")} <i class="lg-out"></i>${b("خرج", "Output")}</span></div>${any ? lineChart(daily) : emptyChart()}</section>
    </div>
    <section class="sy-card aim-mt"><div class="sy-ch"><h3>${b("التكلفة حسب الدورة", "Cost by course")}</h3><span class="sy-muted">${b("بالدولار، من الأسعار التي أدخلها المدير", "USD, from admin-entered prices")}</span></div>${courseChart(d.by_course || [], d.unattributed)}</section>
    <div class="aim-tip" role="status" aria-live="polite" hidden></div>
    <p class="sy-muted aim-foot">${b("الفترة", "Period")}: ${esc(dt(d.range && d.range.from))} → ${esc(dt(d.range && d.range.to))} · ${b("المنطقة الزمنية", "Time zone")}: ${esc(d.range && d.range.tz)} · ${b("يشمل اختبارات الاتصال من صفحة الإعدادات.", "Includes connection tests from the settings page.")}</p>`;
    box.innerHTML = h;
  }
  const emptyChart = () => `<div class="adm-empty sm">${ic("chart", 28)}<p>${b("لا يوجد استخدام مسجّل في هذه الفترة.", "No usage recorded in this period.")}</p></div>`;
  const dayLbl = (s) => { const p = String(s).split("-"); return p.length === 3 ? p[2] + "/" + p[1] : s; };
  function barsChart(rows) {
    const W = 640, Hh = 220, pl = 36, pb = 26, pt = 10, n = rows.length, max = Math.max(1, ...rows.map((r) => r.requests || 0));
    const bw = (W - pl - 8) / n, step = Math.max(1, Math.ceil(n / 10));
    const y = (v) => pt + (Hh - pt - pb) * (1 - v / max);
    let g = `<line x1="${pl}" y1="${Hh - pb}" x2="${W}" y2="${Hh - pb}" class="ax"/>` + [0, 0.5, 1].map((f) => `<text x="${pl - 6}" y="${y(max * f) + 4}" class="tk" text-anchor="end">${N(Math.round(max * f))}</text><line x1="${pl}" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" class="gr"/>`).join("");
    rows.forEach((r, i) => {
      const x = pl + i * bw + bw * 0.15, w = Math.max(1, bw * 0.7), okH = (Hh - pt - pb) * (r.ok || 0) / max, bad = (Hh - pt - pb) * (r.failed || 0) / max;
      const tip = esc(r.day + " — " + b("طلبات: ", "requests: ") + N(r.requests) + " (" + b("ناجح ", "ok ") + N(r.ok) + ", " + b("فاشل ", "failed ") + N(r.failed) + ")");
      g += `<g class="bar" tabindex="0" data-tip="${tip}" aria-label="${tip}"><rect x="${x}" y="${Hh - pb - okH}" width="${w}" height="${okH}" class="b-ok"/><rect x="${x}" y="${Hh - pb - okH - bad}" width="${w}" height="${bad}" class="b-bad"/><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${Hh - pt - pb}" class="hit"/></g>`;
      if (i % step === 0) g += `<text x="${pl + i * bw + bw / 2}" y="${Hh - 8}" class="tk" text-anchor="middle">${esc(dayLbl(r.day))}</text>`;
    });
    return `<div class="aim-chart" dir="ltr"><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${b("مخطط الطلبات اليومية", "Daily requests chart")}">${g}</svg></div>`;
  }
  function lineChart(rows) {
    const W = 640, Hh = 220, pl = 46, pb = 26, pt = 10, n = rows.length, max = Math.max(1, ...rows.map((r) => Math.max(r.input_tokens || 0, r.output_tokens || 0)));
    const x = (i) => pl + (n === 1 ? (W - pl) / 2 : i * (W - pl - 8) / (n - 1)), y = (v) => pt + (Hh - pt - pb) * (1 - v / max), step = Math.max(1, Math.ceil(n / 10));
    const path = (k) => rows.map((r, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(r[k] || 0).toFixed(1)).join(" ");
    let g = `<line x1="${pl}" y1="${Hh - pb}" x2="${W}" y2="${Hh - pb}" class="ax"/>` + [0, 0.5, 1].map((f) => `<text x="${pl - 6}" y="${y(max * f) + 4}" class="tk" text-anchor="end">${N(Math.round(max * f))}</text><line x1="${pl}" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" class="gr"/>`).join("");
    g += `<path d="${path("input_tokens")}" class="l-in"/><path d="${path("output_tokens")}" class="l-out"/>`;
    rows.forEach((r, i) => {
      const tip = esc(r.day + " — " + b("دخل ", "in ") + N(r.input_tokens) + " · " + b("خرج ", "out ") + N(r.output_tokens));
      g += `<g class="pt" tabindex="0" data-tip="${tip}" aria-label="${tip}"><circle cx="${x(i)}" cy="${y(r.input_tokens || 0)}" r="3" class="d-in"/><circle cx="${x(i)}" cy="${y(r.output_tokens || 0)}" r="3" class="d-out"/><rect x="${x(i) - 6}" y="${pt}" width="12" height="${Hh - pt - pb}" class="hit"/></g>`;
      if (i % step === 0) g += `<text x="${x(i)}" y="${Hh - 8}" class="tk" text-anchor="middle">${esc(dayLbl(r.day))}</text>`;
    });
    return `<div class="aim-chart" dir="ltr"><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${b("مخطط الرموز", "Tokens chart")}">${g}</svg></div>`;
  }
  function courseChart(rows, un) {
    if (!rows.length && !(un && un.requests)) return `<div class="adm-empty sm">${ic("book", 28)}<p>${b("لا توجد طلبات مرتبطة بدورات في هذه الفترة.", "No course-linked requests in this period.")}</p></div>`;
    const max = Math.max(...rows.map((r) => Number(r.cost) || 0), 0);
    const li = rows.map((r) => {
      const t = (X.isAr() ? r.title_ar || r.title_en : r.title_en || r.title_ar) || r.course_id, pct = max ? Math.max(2, (Number(r.cost) || 0) / max * 100) : 0;
      const tip = esc(t + " — " + usd(r.cost) + " · " + N(r.requests) + b(" طلب", " requests") + (r.unpriced ? " · " + N(r.unpriced) + b(" بلا سعر", " unpriced") : ""));
      return `<li tabindex="0" data-tip="${tip}"><span class="cl">${esc(t)}</span><span class="cb"><i style="width:${pct.toFixed(1)}%"></i></span><span class="cv">${usd(r.cost)}${r.unpriced ? ` <em class="aim-warn" title="${b("طلبات بلا سعر غير محسوبة", "Unpriced requests not counted")}">+${N(r.unpriced)}?</em>` : ""}</span></li>`;
    }).join("");
    const unl = un && un.requests ? `<p class="sy-muted aim-mt">${b("طلبات غير مرتبطة بدورة (مثل اختبارات الاتصال): ", "Requests not linked to a course (e.g. connection tests): ")}${N(un.requests)} · ${usd(un.cost)}</p>` : "";
    return `<ul class="aim-cbars">${li}</ul>${unl}`;
  }
  function tipShow(e) {
    const t = e.target.closest && e.target.closest("[data-tip]"); const tipEl = root && root.querySelector(".aim-tip"); if (!t || !tipEl) return;
    tipEl.textContent = t.getAttribute("data-tip"); tipEl.hidden = false;
    const r = t.getBoundingClientRect(), pr = root.getBoundingClientRect();
    tipEl.style.top = (r.top - pr.top - 8) + "px"; tipEl.style.left = Math.min(Math.max(0, r.left - pr.left + r.width / 2), pr.width - 40) + "px";
  }
  function tipHide(e) { const t = e.target.closest && e.target.closest("[data-tip]"); const tipEl = root && root.querySelector(".aim-tip"); if (t && tipEl) tipEl.hidden = true; }

  /* =====================================================================  المساعدون */
  async function loadCourses() {
    if (S.courses) return S.courses;
    const { data, error } = await X.db.from("courses").select("id,title_ar,title_en,archived_at").order("id");
    if (error) throw error; S.courses = data || []; return S.courses;
  }
  async function loadAssistants() {
    const a = S.as, box = body(); if (!box) return; a.loading = true; a.err = ""; box.innerHTML = H.loading();
    try { const [rows] = await Promise.all([rpc("ai_assistants_list"), loadCourses(), S.pv.data ? null : loadProvidersData()]); a.rows = rows || []; }
    catch (e) { a.err = errMsg(e); }
    a.loading = false; paintAssistants();
  }
  const ctitle = (r) => (X.isAr() ? r.course_title_ar || r.course_title_en : r.course_title_en || r.course_title_ar) || r.course_id;
  function visibleAssistants() {
    const a = S.as, q = a.q.trim().toLowerCase();
    const rows = (a.rows || []).filter((r) => (!a.st || r.status === a.st) && (!a.course || r.course_id === a.course) && (!q || [r.name, r.description, ctitle(r), r.model, r.course_id].join(" ").toLowerCase().includes(q)));
    const cmp = { updated: (x, y) => String(y.updated_at).localeCompare(String(x.updated_at)), name: (x, y) => String(x.name).localeCompare(String(y.name)), course: (x, y) => String(ctitle(x)).localeCompare(String(ctitle(y))), status: (x, y) => ["active", "paused", "draft"].indexOf(x.status) - ["active", "paused", "draft"].indexOf(y.status), usage: (x, y) => ((y.usage_30d || {}).requests || 0) - ((x.usage_30d || {}).requests || 0) }[a.sort];
    return cmp ? rows.sort(cmp) : rows;
  }
  function paintAssistants() {
    const box = body(); if (!box) return; const a = S.as;
    if (a.err) { box.innerHTML = H.errBox(a.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    if (!a.rows) { box.innerHTML = H.loading(); return; }
    const courses = S.courses || [];
    const tools = `<div class="adm-tools"><label class="adm-search">${X.ic("search", 18)}<input id="aim-q" type="search" autocomplete="off" value="${esc(a.q)}" placeholder="${b("ابحث بالاسم أو الدورة أو النموذج", "Search by name, course or model")}" aria-label="${b("بحث", "Search")}"></label>
      <select id="aim-fst" aria-label="${b("الحالة", "Status")}">${opt("", b("كل الحالات", "All statuses"), a.st)}${Object.keys(ST).map((k) => opt(k, L2(ST, k), a.st)).join("")}</select>
      <select id="aim-fco" aria-label="${b("الدورة", "Course")}">${opt("", b("كل الدورات", "All courses"), a.course)}${courses.map((c) => opt(c.id, (X.isAr() ? c.title_ar || c.title_en : c.title_en || c.title_ar) || c.id, a.course)).join("")}</select>
      <select id="aim-fso" aria-label="${b("الترتيب", "Sort")}">${[["updated", "الأحدث تعديلًا", "Recently updated"], ["name", "الاسم", "Name"], ["course", "الدورة", "Course"], ["status", "الحالة", "Status"], ["usage", "الأكثر استخدامًا (30 يومًا)", "Most used (30 days)"]].map((s) => opt(s[0], b(s[1], s[2]), a.sort)).join("")}</select></div>`;
    const rows = visibleAssistants();
    let tbl;
    if (!a.rows.length) tbl = `<div class="adm-empty">${ic("bot", 34)}<h3>${b("لا يوجد مساعدون بعد", "No assistants yet")}</h3><p>${b("أنشئ أول مساعد وحدّد دورته ونموذجه. يبقى «مسودة» حتى تفعّله.", "Create the first assistant and pick its course and model. It stays a draft until you activate it.")}</p><p class="aim-mt"><button type="button" class="btn btn-gold sm" data-ai="new">${ic("plus", 16)} ${b("مساعد جديد", "New assistant")}</button></p></div>`;
    else if (!rows.length) tbl = `<div class="adm-empty sm"><p>${b("لا نتائج مطابقة للتصفية.", "No results match the filters.")}</p></div>`;
    else tbl = `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th>${b("المساعد", "Assistant")}</th><th>${b("الدورة", "Course")}</th><th>${b("الحالة", "Status")}</th><th>${b("المزوّد / النموذج", "Provider / model")}</th><th>${b("اللغة", "Language")}</th><th>${b("طلبات 30 يومًا", "Requests 30d")}</th><th>${b("رموز 30 يومًا", "Tokens 30d")}</th><th>${b("تكلفة 30 يومًا", "Cost 30d")}</th><th>${b("المحادثات", "Conversations")}</th><th>${b("آخر استخدام", "Last used")}</th><th>${b("آخر تعديل", "Updated")}</th><th><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${rows.map(rowHtml).join("")}</tbody></table></div>`;
    box.innerHTML = `<div class="adm-list">${tools}${tbl}</div>`;
  }
  function rowHtml(r) {
    const u = r.usage_30d || {}, id = esc(r.id);
    const acts = [`<button type="button" class="btn btn-line sm" data-ai="edit" data-aid="${id}">${ic("edit", 15)} ${b("تعديل", "Edit")}</button>`];
    if (r.status === "draft" || r.status === "paused") acts.push(`<button type="button" class="btn btn-line sm" data-ai="activate" data-aid="${id}">${ic("play", 15)} ${b("تفعيل", "Activate")}</button>`);
    if (r.status === "active") acts.push(`<button type="button" class="btn btn-line sm" data-ai="pause" data-aid="${id}">${ic("pause", 15)} ${b("إيقاف مؤقت", "Pause")}</button>`);
    if (r.status === "paused") acts.push(`<button type="button" class="btn btn-line sm" data-ai="todraft" data-aid="${id}">${ic("undo", 15)} ${b("إرجاع لمسودة", "Back to draft")}</button>`);
    if (r.status === "draft") acts.push(`<button type="button" class="btn btn-line sm aim-del" data-ai="delete" data-aid="${id}">${ic("trash", 15)} ${b("حذف", "Delete")}</button>`);
    return `<tr><td><b>${esc(r.name)}</b>${r.description ? `<small class="aim-desc">${esc(r.description)}</small>` : ""}${r.status_note ? `<small class="aim-note">${b("ملاحظة الحالة: ", "Status note: ")}${esc(r.status_note)}</small>` : ""}</td>
      <td>${esc(ctitle(r))}${r.course_archived ? ` <span class="abadge">${b("مؤرشفة", "Archived")}</span>` : ""}</td><td>${stBadge(r.status)}</td>
      <td><span dir="ltr">${esc(r.provider_name || r.provider)} · ${esc(r.model)}</span>${r.provider_enabled ? "" : `<small class="aim-warn">${b("المزوّد معطّل", "Provider disabled")}</small>`}</td>
      <td>${esc(L2(LANG, r.language))}</td><td>${N(u.requests)}${u.failed ? ` <small class="aim-warn">(${N(u.failed)} ${b("فاشل", "failed")})</small>` : ""}</td><td>${N(u.tokens)}</td>
      <td>${usd(u.cost)}${u.unpriced ? ` <small class="aim-warn">+${N(u.unpriced)} ${b("بلا سعر", "unpriced")}</small>` : ""}</td><td>${later(2)}</td>
      <td class="sy-nowrap">${r.last_used_at ? esc(dt(r.last_used_at)) : "—"}</td><td class="sy-nowrap">${esc(dt(r.updated_at))}</td><td><div class="aim-acts">${acts.join("")}</div></td></tr>`;
  }

  function chatModels(prov) { const p = provOf(prov); return p ? (p.models || []).filter((m) => m.chat) : []; }
  const provOf = (k) => (S.pv.data && S.pv.data.providers || []).find((p) => p.provider === k);
  async function assistantDlg(id) {
    let a = null;
    try { await Promise.all([loadCourses(), S.pv.data ? null : loadProvidersData()]); if (id) a = await rpc("ai_assistant_get", { p_id: id }); }
    catch (e) { X.toast(errMsg(e), true); return; }
    const ed = !!a, s = (a && a.settings) || {}, prov = (a && a.provider) || "google";
    const courses = (S.courses || []).filter((c) => !c.archived_at || (a && a.course_id === c.id));
    const modelsOpts = (p, curM) => { const ms = chatModels(p); return ms.length ? ms.map((m) => opt(m.id, (m.label ? m.label + " — " : "") + m.id, curM)).join("") : `<option value="">${b("لا توجد نماذج محادثة — أضفها في الإعدادات", "No chat models — add them in AI Settings")}</option>`; };
    const provs = (S.pv.data && S.pv.data.providers) || [];
    const yes = (k) => s[k] === true;
    const num = (idn, v, min, max, step) => `<input id="${idn}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step || 1}" value="${v == null ? "" : esc(v)}" placeholder="${b("بلا حد", "No limit")}">`;
    const d = H.wide(X.dialog(`<form class="adm-dlgf aim-dlg" id="aim-af" novalidate><h3>${ed ? b("تعديل مساعد", "Edit assistant") : b("مساعد جديد", "New assistant")}${ed ? " " + stBadge(a.status) : ""}</h3>
      <fieldset class="sy-fs"><legend>${b("الأساسيات", "Basics")}</legend>
        <div class="adm-2c"><div><label for="aim-an">${b("اسم المساعد", "Assistant name")} *</label><input id="aim-an" type="text" required maxlength="120" value="${esc(ed ? a.name : "")}"></div>
        <div><label for="aim-ac">${b("الدورة", "Course")} *</label><select id="aim-ac" required ${ed && a.status === "active" ? "disabled" : ""}>${ed ? "" : opt("", b("اختر الدورة", "Choose a course"), "")}${courses.map((c) => opt(c.id, ((X.isAr() ? c.title_ar || c.title_en : c.title_en || c.title_ar) || c.id) + " (" + c.id + ")", ed ? a.course_id : "")).join("")}</select>${ed && a.status === "active" ? `<p class="hint">${b("أوقف المساعد مؤقتًا لنقله إلى دورة أخرى.", "Pause the assistant to move it to another course.")}</p>` : ""}</div></div>
        <label for="aim-ad">${b("الوصف (داخلي)", "Description (internal)")}</label><textarea id="aim-ad" rows="2" maxlength="2000">${esc(ed ? a.description || "" : "")}</textarea>
        <label for="aim-aw">${b("رسالة الترحيب للمتعلم", "Welcome message for learners")}</label><textarea id="aim-aw" rows="2" maxlength="2000">${esc(ed ? a.welcome_message || "" : "")}</textarea>
        <div class="adm-2c"><div><label for="aim-al">${b("اللغة", "Language")}</label><select id="aim-al">${Object.keys(LANG).map((k) => opt(k, L2(LANG, k), ed ? a.language : "auto")).join("")}</select></div>
        <div><label for="aim-ats">${b("أسلوب التدريس", "Teaching style")}</label><select id="aim-ats">${Object.keys(STYLE).map((k) => opt(k, L2(STYLE, k), ed ? a.teaching_style : "explanatory")).join("")}</select></div></div>
        <div class="adm-2c"><div><label for="aim-ap">${b("المزوّد", "Provider")}</label><select id="aim-ap">${provs.map((p) => opt(p.provider, p.display_name + (p.supported ? "" : " — " + b("غير متصل بعد", "not connected yet")), prov)).join("")}</select></div>
        <div><label for="aim-am">${b("النموذج", "Model")} *</label><select id="aim-am">${modelsOpts(prov, ed ? a.model : (provOf(prov) || {}).default_model)}</select></div></div>
      </fieldset>
      <fieldset class="sy-fs"><legend>${b("تعليمات النظام (للمدير فقط)", "System instructions (admin only)")}</legend>
        <textarea id="aim-ai" rows="6" maxlength="20000" placeholder="${b("مثال: أنت مساعد لدورة CAPM. أجب من محتوى الدورة فقط…", "e.g. You are the assistant of the CAPM course. Answer from course content only…")}">${esc(ed ? a.instructions || "" : "")}</textarea>
        <p class="hint">${b("لا تظهر للمتعلمين. تُستخدم عند تفعيل المحادثة في المرحلة 2. حتى 20000 حرف.", "Never shown to learners. Used once chat ships in phase 2. Up to 20,000 characters.")} <span id="aim-aic"></span></p>
      </fieldset>
      <fieldset class="sy-fs"><legend>${b("خصائص الإجابة", "Answer properties")}</legend>
        <div class="aim-grid">${SETTINGS_SEL.map(([k, ar, en, o]) => `<div><label for="aim-s-${k}">${b(ar, en)}</label><select id="aim-s-${k}">${opt("", b("الافتراضي", "Default"), s[k] || "")}${Object.keys(o).map((v) => opt(v, L2(o, v), s[k] || "")).join("")}</select></div>`).join("")}</div>
        <div class="aim-checks">${SETTINGS_ANS.map(([k, ar, en]) => `<label class="aim-chk"><input type="checkbox" id="aim-s-${k}" ${yes(k) ? "checked" : ""}> ${b(ar, en)}</label>`).join("")}</div>
      </fieldset>
      <fieldset class="sy-fs"><legend>${b("القدرات المسموح بها", "Allowed capabilities")}</legend>
        <div class="aim-checks">${SETTINGS_CAP.map(([k, ar, en]) => `<label class="aim-chk"><input type="checkbox" id="aim-s-${k}" ${yes(k) ? "checked" : ""}> ${b(ar, en)}</label>`).join("")}</div>
      </fieldset>
      <fieldset class="sy-fs"><legend>${b("حدود الاستخدام (اختيارية)", "Usage limits (optional)")}</legend>
        <div class="aim-grid"><div><label for="aim-l1">${b("رسائل لكل متعلم يوميًا", "Messages per learner per day")}</label>${num("aim-l1", ed ? a.max_messages_per_user_day : null, 1, 10000)}</div>
        <div><label for="aim-l2">${b("أقصى رموز للإجابة", "Max tokens per answer")}</label>${num("aim-l2", ed ? a.max_output_tokens : null, 64, 32000)}</div>
        <div><label for="aim-l3">${b("ميزانية الرموز شهريًا", "Monthly token budget")}</label>${num("aim-l3", ed ? a.monthly_token_budget : null, 1000, 10000000000)}</div>
        <div><label for="aim-l4">${b("حد التكلفة شهريًا (USD)", "Monthly cost limit (USD)")}</label>${num("aim-l4", ed ? a.monthly_cost_limit_usd : null, 0, 1000000, "0.01")}</div></div>
        <p class="hint">${b("تُحفظ الآن وتُطبَّق عند تشغيل المحادثة (المرحلة 2).", "Saved now; enforced once chat runs (phase 2).")}</p>
      </fieldset>
      ${ed ? "" : `<p class="hint">${b("يُنشأ المساعد بحالة «مسودة». فعّله من الجدول بعد المراجعة.", "The assistant is created as a draft. Activate it from the table after review.")}</p>`}
      <p class="adm-err" role="alert" id="aim-aErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`));
    const $ = (q) => d.querySelector(q);
    $("[data-close]").onclick = () => d.close();
    $("#aim-ap").onchange = (e) => { $("#aim-am").innerHTML = modelsOpts(e.target.value, (provOf(e.target.value) || {}).default_model); };
    const cnt = () => { $("#aim-aic").textContent = "(" + N($("#aim-ai").value.length) + " / 20,000)"; }; $("#aim-ai").oninput = cnt; cnt();
    $("#aim-af").onsubmit = async (e) => {
      e.preventDefault(); const er = $("#aim-aErr"), btn = $("[type=submit]"); er.textContent = "";
      const v = (q) => $(q).value.trim(), nv = (q) => { const t = $(q).value.trim(); return t === "" ? null : Number(t); };
      const p = { name: v("#aim-an"), description: v("#aim-ad"), welcome_message: v("#aim-aw"), language: v("#aim-al"), teaching_style: v("#aim-ats"), provider: v("#aim-ap"), model: v("#aim-am"), instructions: $("#aim-ai").value,
        max_messages_per_user_day: nv("#aim-l1"), max_output_tokens: nv("#aim-l2"), monthly_token_budget: nv("#aim-l3"), monthly_cost_limit_usd: nv("#aim-l4") };
      if (!(ed && a.status === "active")) p.course_id = v("#aim-ac");
      if (ed) p.id = a.id;
      const st = {}; SETTINGS_SEL.forEach(([k]) => { const x = $("#aim-s-" + k).value; if (x) st[k] = x; }); SETTINGS_ANS.concat(SETTINGS_CAP).forEach(([k]) => { st[k] = $("#aim-s-" + k).checked; }); p.settings = st;
      if (!p.name) { er.textContent = b("اسم المساعد مطلوب.", "Assistant name is required."); $("#aim-an").focus(); return; }
      if (!ed && !p.course_id) { er.textContent = b("اختر الدورة.", "Choose a course."); $("#aim-ac").focus(); return; }
      if (!p.model) { er.textContent = b("اختر نموذجًا (أضف نماذج المحادثة في إعدادات الذكاء الاصطناعي).", "Choose a model (add chat models in AI Settings)."); return; }
      for (const k of ["max_messages_per_user_day", "max_output_tokens", "monthly_token_budget", "monthly_cost_limit_usd"]) if (p[k] != null && !isFinite(p[k])) { er.textContent = b("قيمة رقمية غير صالحة.", "Invalid number."); return; }
      btn.disabled = true;
      try { await rpc("ai_assistant_save", { p }); d.close(); X.toast(ed ? b("تم حفظ التغييرات.", "Changes saved.") : b("أُنشئ المساعد كمسودة.", "Assistant created as a draft.")); loadAssistants(); }
      catch (x) { er.textContent = errMsg(x); btn.disabled = false; }
    };
  }
  async function statusAction(act, r) {
    const to = { activate: "active", pause: "paused", todraft: "draft" }[act];
    const T = {
      activate: [b("تفعيل المساعد؟", "Activate assistant?"), b("سيصبح «" + r.name + "» المساعد المفعّل لدورة «" + ctitle(r) + "». مساعد واحد فقط مفعّل لكل دورة. (لن يرى المتعلمون المحادثة قبل المرحلة 2.)", "“" + r.name + "” becomes the active assistant of “" + ctitle(r) + "”. Only one assistant can be active per course. (Learners see no chat before phase 2.)"), b("تفعيل", "Activate"), false],
      pause: [b("إيقاف المساعد مؤقتًا؟", "Pause assistant?"), b("سيتوقف «" + r.name + "» عن العمل حتى تعيد تفعيله.", "“" + r.name + "” stops until you activate it again."), b("إيقاف مؤقت", "Pause"), true],
      todraft: [b("إرجاع إلى مسودة؟", "Move back to draft?"), b("يصبح «" + r.name + "» مسودة ويمكن حذفه بعدها.", "“" + r.name + "” becomes a draft and can then be deleted."), b("إرجاع", "Move"), false]
    }[act];
    const d = X.dialog(`<form method="dialog" class="adm-dlgf"><h3>${T[0]}</h3><p>${esc(T[1])}</p><label for="aim-sn">${b("ملاحظة (اختيارية)", "Note (optional)")}</label><input id="aim-sn" type="text" maxlength="500"><p class="adm-err" role="alert" id="aim-sErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn ${T[3] ? "btn-danger" : "btn-gold"} sm" value="yes">${T[2]}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const er = d.querySelector("#aim-sErr"), btn = d.querySelector("[value=yes]"); er.textContent = ""; btn.disabled = true;
      try { await rpc("ai_assistant_set_status", { p_id: r.id, p_status: to, p_note: d.querySelector("#aim-sn").value.trim() || null }); d.close(); X.toast(b("تم تحديث الحالة.", "Status updated.")); loadAssistants(); }
      catch (x) { er.textContent = errMsg(x); btn.disabled = false; }
    };
  }
  async function deleteAssistant(r) {
    if (!(await X.confirmDlg(b("حذف المساعد؟", "Delete assistant?"), esc(b("سيُحذف «" + r.name + "» وإعداداته نهائيًا. تبقى سجلات الاستخدام السابقة بدون ربط بالمساعد.", "“" + r.name + "” and its settings will be deleted permanently. Past usage logs are kept, unlinked.")), b("حذف", "Delete"), true))) return;
    try { await rpc("ai_assistant_delete", { p_id: r.id }); X.toast(b("حُذف المساعد.", "Assistant deleted.")); loadAssistants(); }
    catch (x) { X.toast(errMsg(x), true); }
  }

  /* =====================================================================  الإعدادات والمزوّدون */
  async function loadProvidersData() { const d = await rpc("ai_providers_list"); S.pv.data = d; return d; }
  async function loadProviders() {
    const p = S.pv, box = body(); if (!box) return; p.loading = true; p.err = ""; box.innerHTML = H.loading();
    try { await loadProvidersData(); } catch (e) { p.err = errMsg(e); }
    p.loading = false; paintProviders();
  }
  function paintProviders() {
    const box = body(); if (!box) return; const p = S.pv;
    if (p.err) { box.innerHTML = H.errBox(p.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    if (!p.data) { box.innerHTML = H.loading(); return; }
    box.innerHTML = keyCard(p.data.key || {}) + `<div class="aim-provs">${(p.data.providers || []).map(provCard).join("")}</div>` + pricesCard(p.data.prices || []);
  }
  function keyCard(k) {
    return `<section class="sy-card aim-key"><div class="sy-ch"><h3>${ic("key", 18)} ${b("مفتاح API للذكاء الاصطناعي", "AI API key")}</h3>${k.set ? `<span class="sy-st healthy"><i></i>${b("محفوظ في الخزنة", "Stored in vault")}</span>` : `<span class="sy-st unknown"><i></i>${b("غير محفوظ", "Not stored")}</span>`}</div>
      <dl class="sy-kv sm"><div><dt>${b("الحالة", "Status")}</dt><dd>${k.set ? b("محفوظ", "Stored") + (k.hint ? ` · <span class="aim-mask" dir="ltr">${esc(k.hint)}</span>` : "") : b("لا يوجد مفتاح محفوظ هنا", "No key stored here")}</dd></div>
      ${k.updated_at ? `<div><dt>${b("آخر تحديث", "Last updated")}</dt><dd>${esc(dt(k.updated_at))}</dd></div>` : ""}
      <div><dt>${b("الاستخدام", "Used for")}</dt><dd>${b("Google Gemini في هذه المرحلة (المفتاح واحد لتكامل الذكاء الاصطناعي). إن لم يُحفظ هنا تُستخدم القيمة GEMINI_API_KEY من أسرار Edge Functions إن وُجدت؛ يظهر المصدر بعد اختبار الاتصال.", "Google Gemini in this phase (one key for the AI integration). If none is stored here, the GEMINI_API_KEY Edge Function secret is used when present; the source shows after a connection test.")}</dd></div></dl>
      <form class="aim-keyf" id="aim-keyf" autocomplete="off"><label for="aim-kv" class="sr">${b("المفتاح الجديد", "New key")}</label><input id="aim-kv" type="password" autocomplete="new-password" spellcheck="false" dir="ltr" minlength="8" maxlength="4096" placeholder="${b("ألصق المفتاح الجديد هنا", "Paste the new key here")}">
      <button type="submit" class="btn btn-gold sm">${b("حفظ المفتاح", "Save key")}</button>${k.set ? `<button type="button" class="btn btn-line sm aim-del" data-ai="keyclear">${b("حذف المفتاح", "Clear key")}</button>` : ""}</form>
      <p class="hint">${b("يُرسل المفتاح مرة واحدة إلى الخادم ويُحفظ مشفّرًا في Vault، ولا يمكن عرضه بعد ذلك؛ يظهر آخر 4 أحرف فقط.", "The key is sent once to the server and stored encrypted in Vault; it can never be shown again, only its last 4 characters.")}</p><p class="adm-err" role="alert" id="aim-kErr"></p></section>`;
  }
  function provCard(p) {
    const P = esc(p.provider), dis = p.supported ? "" : "disabled", g = p.generation || {}, lim = p.limits || {}, models = p.models || [], t = S.pv.test[p.provider];
    const mrow = (m, i) => `<tr data-mi="${i}"><td><input type="text" class="m-id" dir="ltr" maxlength="80" value="${esc(m.id || "")}" ${dis} aria-label="${b("معرّف النموذج", "Model id")}"></td><td><input type="text" class="m-label" maxlength="80" value="${esc(m.label || "")}" ${dis} aria-label="${b("الاسم", "Label")}"></td><td><input type="checkbox" class="m-chat" ${m.chat ? "checked" : ""} ${dis} aria-label="chat"></td><td><input type="checkbox" class="m-embed" ${m.embed ? "checked" : ""} ${dis} aria-label="embed"></td><td><input type="checkbox" class="m-vision" ${m.vision ? "checked" : ""} ${dis} aria-label="vision"></td><td>${p.supported ? `<button type="button" class="btn btn-line sm" data-ai="mdel" data-p="${P}" aria-label="${b("حذف النموذج", "Remove model")}">${ic("trash", 14)}</button>` : ""}</td></tr>`;
    const chatMs = models.filter((m) => m.chat);
    const testRes = !t ? "" : t.busy ? `<div class="aim-test">${H.loading(b("جارٍ الاختبار…", "Testing…"))}</div>` : t.err ? `<div class="sy-errbox" role="alert">${esc(t.err)}</div>` : testHtml(t.r);
    const last = p.last_test_at ? `<p class="sy-muted">${b("آخر اختبار", "Last test")}: ${esc(dt(p.last_test_at))} · ${p.last_test_ok ? `<span class="aim-ok">${b("نجح", "OK")}</span>` : `<span class="aim-warn">${b("فشل", "Failed")}</span>`}${p.last_test_model ? " · <span dir=\"ltr\">" + esc(p.last_test_model) + "</span>" : ""}${p.last_test_latency_ms != null ? " · " + N(p.last_test_latency_ms) + " ms" : ""}${p.last_test_error ? ` · <span class="aim-warn">${esc(p.last_test_error)}</span>` : ""}</p>` : `<p class="sy-muted">${b("لم يُختبر بعد.", "Not tested yet.")}</p>`;
    return `<section class="sy-card aim-prov" data-prov="${P}"><div class="sy-ch"><h3>${esc(p.display_name)}</h3><span>${p.supported ? (p.enabled ? `<span class="sy-st healthy"><i></i>${b("مفعّل", "Enabled")}</span>` : `<span class="sy-st unknown"><i></i>${b("معطّل", "Disabled")}</span>`) : `<span class="sy-st warning"><i></i>${b("غير متصل بعد", "Not yet connected")}</span>`}</span></div>
      ${p.supported ? "" : `<p class="sy-note sm">${b("لا يوجد تكامل خادم لهذا المزوّد في المرحلة 1؛ لا يمكن تفعيله، واختبار الاتصال يرجع «غير متصل بعد».", "No server integration for this provider in phase 1; it cannot be enabled and the connection test returns “not connected yet”.")}</p>`}
      <p class="sy-muted">${b("المساعدون المرتبطون", "Linked assistants")}: ${N(p.assistants)} (${N(p.active_assistants)} ${b("مفعّل", "active")})</p>
      <label class="aim-chk"><input type="checkbox" class="p-enabled" ${p.enabled ? "checked" : ""} ${dis}> ${b("تفعيل المزوّد", "Enable provider")}</label>
      <div class="aim-grid"><div><label>${b("النموذج الافتراضي", "Default model")}<select class="p-default" ${dis}>${opt("", "—", p.default_model || "")}${chatMs.map((m) => opt(m.id, m.id, p.default_model || "")).join("")}</select></label></div></div>
      <h4 class="sy-h4">${b("النماذج وقدراتها", "Models and capabilities")}</h4>
      <div class="adm-tblw"><table class="adm-tbl aim-mtbl"><thead><tr><th>${b("المعرّف", "Id")}</th><th>${b("الاسم", "Label")}</th><th>${b("محادثة", "Chat")}</th><th>Embeddings</th><th>${b("صور", "Vision")}</th><th></th></tr></thead><tbody>${models.map(mrow).join("") || `<tr><td colspan="6" class="sy-muted">${b("لا توجد نماذج.", "No models.")}</td></tr>`}</tbody></table></div>
      ${p.supported ? `<button type="button" class="btn btn-line sm aim-mt" data-ai="madd" data-p="${P}">${ic("plus", 14)} ${b("إضافة نموذج", "Add model")}</button>` : ""}
      <h4 class="sy-h4">${b("إعدادات التوليد", "Generation settings")}</h4>
      <div class="aim-grid"><div><label>${b("درجة الإبداع (temperature)", "Temperature")}<input type="number" class="g-temperature" min="0" max="2" step="0.1" value="${esc(g.temperature ?? "")}" ${dis}></label></div><div><label>top_p<input type="number" class="g-top_p" min="0" max="1" step="0.05" value="${esc(g.top_p ?? "")}" ${dis}></label></div><div><label>top_k<input type="number" class="g-top_k" min="1" max="100" step="1" value="${esc(g.top_k ?? "")}" ${dis}></label></div><div><label>${b("أقصى رموز للإخراج", "Max output tokens")}<input type="number" class="g-max_output_tokens" min="1" max="65536" step="1" value="${esc(g.max_output_tokens ?? "")}" ${dis}></label></div></div>
      <h4 class="sy-h4">${b("الحدود", "Limits")}</h4>
      <div class="aim-grid"><div><label>${b("طلبات في الدقيقة", "Requests per minute")}<input type="number" class="l-requests_per_minute" min="1" max="10000" step="1" value="${esc(lim.requests_per_minute ?? "")}" ${dis}></label></div><div><label>${b("طلبات يوميًا", "Daily requests")}<input type="number" class="l-daily_requests" min="1" max="1000000" step="1" value="${esc(lim.daily_requests ?? "")}" ${dis}></label></div><div><label>${b("ميزانية شهرية (USD)", "Monthly budget (USD)")}<input type="number" class="l-monthly_budget_usd" min="0" max="1000000" step="0.01" value="${esc(lim.monthly_budget_usd ?? "")}" ${dis}></label></div></div>
      <p class="hint">${b("الحدود وإعدادات التوليد تُطبَّق على المحادثة عند تشغيلها (المرحلة 2).", "Limits and generation settings apply to chat once it runs (phase 2).")}</p>
      <label>${b("ملاحظات", "Notes")}<textarea class="p-notes" rows="2" maxlength="500" ${dis}>${esc(p.notes || "")}</textarea></label>
      <p class="adm-err" role="alert" data-perr="${P}"></p>
      <div class="aim-acts aim-mt">${p.supported ? `<button type="button" class="btn btn-gold sm" data-ai="psave" data-p="${P}">${b("حفظ الإعدادات", "Save settings")}</button>` : ""}
        <span class="aim-testctl"><select class="t-model" aria-label="${b("نموذج الاختبار", "Test model")}">${chatMs.length ? chatMs.map((m) => opt(m.id, m.id, S.pv.testModel[p.provider] || p.default_model || "")).join("") : opt("", b("بدون نموذج", "No model"), "")}</select><button type="button" class="btn btn-line sm" data-ai="ptest" data-p="${P}" ${t && t.busy ? "disabled" : ""}>${ic("play", 14)} ${b("اختبار الاتصال", "Test connection")}</button></span></div>
      ${last}${testRes}</section>`;
  }
  function testHtml(r) {
    if (!r) return "";
    const msg = r.error_code ? L2(ERRC, r.error_code) : "";
    return `<div class="aim-test ${r.ok ? "ok" : "bad"}" role="status"><b>${r.ok ? b("نجح الاتصال", "Connection OK") : b("فشل الاختبار", "Test failed")}</b>
      <dl class="sy-kv sm"><div><dt>${b("النموذج", "Model")}</dt><dd dir="ltr">${esc(r.model || "—")}</dd></div><div><dt>${b("زمن الاستجابة", "Latency")}</dt><dd>${N(r.latency_ms)} ms</dd></div>
      ${r.key_source ? `<div><dt>${b("مصدر المفتاح", "Key source")}</dt><dd>${esc({ vault: b("خزنة الخادم", "Server vault"), env: "GEMINI_API_KEY", none: b("لا يوجد", "None") }[r.key_source] || r.key_source)}</dd></div>` : ""}
      ${r.tokens ? `<div><dt>${b("الرموز", "Tokens")}</dt><dd>${b("دخل", "in")} ${N(r.tokens.input)} · ${b("خرج", "out")} ${N(r.tokens.output)}</dd></div>` : ""}
      ${r.ok || r.tokens ? `<div><dt>${b("التكلفة", "Cost")}</dt><dd>${r.priced ? usd(r.cost) : b("بلا سعر (أضف سعر النموذج أدناه)", "Unpriced (add the model price below)")}</dd></div>` : ""}
      ${r.answer_preview ? `<div><dt>${b("معاينة الرد", "Answer preview")}</dt><dd><q dir="auto">${esc(r.answer_preview)}</q></dd></div>` : ""}
      ${r.error_code ? `<div><dt>${b("الرمز", "Code")}</dt><dd dir="ltr">${esc(r.error_code)}${r.http_status ? " (HTTP " + esc(r.http_status) + ")" : ""}</dd></div><div><dt>${b("السبب", "Reason")}</dt><dd>${esc(msg)}${r.message ? `<small class="sy-muted" dir="ltr"> — ${esc(r.message)}</small>` : ""}</dd></div>` : ""}</dl></div>`;
  }
  function readProv(card) {
    const q = (s) => card.querySelector(s), numOr = (s) => { const el = q(s); if (!el) return undefined; const t = el.value.trim(); return t === "" ? undefined : Number(t); };
    const models = [...card.querySelectorAll("tr[data-mi]")].map((tr) => { const m = { id: tr.querySelector(".m-id").value.trim(), chat: tr.querySelector(".m-chat").checked, embed: tr.querySelector(".m-embed").checked, vision: tr.querySelector(".m-vision").checked }; const l = tr.querySelector(".m-label").value.trim(); if (l) m.label = l; return m; });
    const obj = (pre, keys) => { const o = {}; keys.forEach((k) => { const v = numOr("." + pre + k); if (v !== undefined) o[k] = v; }); return o; };
    return { enabled: q(".p-enabled").checked, default_model: q(".p-default").value || null, models, generation: obj("g-", ["temperature", "top_p", "top_k", "max_output_tokens"]), limits: obj("l-", ["requests_per_minute", "daily_requests", "monthly_budget_usd"]), notes: q(".p-notes").value.trim() || null };
  }
  async function saveProv(prov, card) {
    const er = card.querySelector(`[data-perr="${prov}"]`), btn = card.querySelector('[data-ai="psave"]'); er.textContent = "";
    const p = readProv(card);
    if (p.models.some((m) => !/^[A-Za-z0-9._:-]{1,80}$/.test(m.id))) { er.textContent = b("معرّف نموذج غير صالح (حروف لاتينية وأرقام و . _ : - فقط).", "Invalid model id (letters, digits and . _ : - only)."); return; }
    if (Object.values(p.generation).concat(Object.values(p.limits)).some((v) => !isFinite(v))) { er.textContent = b("قيمة رقمية غير صالحة.", "Invalid number."); return; }
    const was = provOf(prov) || {};
    if (p.enabled && !was.enabled && !(await X.confirmDlg(b("تفعيل المزوّد؟", "Enable provider?"), b("تأكد من نجاح اختبار الاتصال أولًا. التفعيل يسمح بتفعيل المساعدين على هذا المزوّد.", "Make sure a connection test succeeded first. Enabling lets assistants on this provider be activated."), b("تفعيل", "Enable"), false))) return;
    if (!p.enabled && was.enabled && !(await X.confirmDlg(b("تعطيل المزوّد؟", "Disable provider?"), b("لن يمكن تفعيل مساعدين جدد على هذا المزوّد.", "Assistants on this provider can no longer be activated."), b("تعطيل", "Disable"), true))) return;
    if (btn) btn.disabled = true;
    try { await rpc("ai_provider_save", { p_provider: prov, p }); X.toast(b("تم حفظ إعدادات المزوّد.", "Provider settings saved.")); await loadProvidersData(); paintProviders(); }
    catch (x) { er.textContent = errMsg(x); if (btn) btn.disabled = false; }
  }
  async function testProv(prov, card) {
    const model = card.querySelector(".t-model").value || undefined; S.pv.testModel[prov] = model || "";
    S.pv.test[prov] = { busy: true }; paintProviders();
    try { const r = await H.edge("ai-test-connection", model ? { provider: prov, model } : { provider: prov }); S.pv.test[prov] = { r }; }
    catch (e) { S.pv.test[prov] = { err: e && e.http === 404 ? b("دالة الاختبار غير منشورة على الخادم.", "The test function is not deployed.") : errMsg(e) }; }
    try { await loadProvidersData(); } catch (z) { /* keep previous */ }
    paintProviders();
  }
  function pricesCard(prices) {
    const provs = (S.pv.data && S.pv.data.providers) || [], now = Date.now();
    const allModels = [...new Set(provs.flatMap((p) => (p.models || []).map((m) => m.id)))];
    const state = (r) => (new Date(r.effective_from).getTime() > now ? ["scheduled", b("مجدول", "Scheduled")] : r.current ? ["current", b("ساري", "Current")] : ["old", b("سابق", "Superseded")]);
    const rows = prices.map((r) => { const s = state(r); return `<tr><td>${esc(r.provider)}</td><td dir="ltr">${esc(r.model)}</td><td>$${esc(Number(r.input_per_million).toString())}</td><td>$${esc(Number(r.output_per_million).toString())}</td><td class="sy-nowrap">${esc(dt(r.effective_from))}</td><td><span class="aim-pst p-${s[0]}">${s[1]}</span>${r.used ? ` <span class="abadge">${b("مستخدم في التكلفة", "Used for costs")}</span>` : ""}</td><td>${esc(r.note || "")}</td><td>${r.used ? "" : `<button type="button" class="btn btn-line sm aim-del" data-ai="pricedel" data-pid="${esc(r.id)}">${ic("trash", 14)} ${b("حذف", "Delete")}</button>`}</td></tr>`; }).join("");
    return `<section class="sy-card aim-mt"><div class="sy-ch"><h3>${b("أسعار النماذج (لكل مليون رمز)", "Model prices (per 1M tokens)")}</h3><span class="sy-muted">USD</span></div>
      <p class="hint">${b("تُحسب التكلفة عند تسجيل كل طلب من السعر الساري وقتها فقط. بلا سعر = «غير مسعّر» ولا يُفترض أي سعر. الأسعار لا تُعدَّل ولا تُدخل بتاريخ سابق؛ لتغيير السعر أضف سعرًا جديدًا.", "Cost is computed when each request is logged, from the price effective at that moment only. No price = “unpriced”; no price is ever assumed. Prices are never edited or backdated; to change one, add a new price.")}</p>
      ${prices.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المزوّد", "Provider")}</th><th>${b("النموذج", "Model")}</th><th>${b("الدخل / مليون", "Input / 1M")}</th><th>${b("الخرج / مليون", "Output / 1M")}</th><th>${b("يسري من", "Effective from")}</th><th>${b("الحالة", "State")}</th><th>${b("ملاحظة", "Note")}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="adm-empty sm"><p>${b("لا توجد أسعار بعد؛ كل الاستخدام يظهر «غير مسعّر».", "No prices yet; all usage shows as unpriced.")}</p></div>`}
      <form id="aim-prf" class="aim-prf" novalidate><h4 class="sy-h4">${b("إضافة سعر", "Add a price")}</h4><div class="aim-grid">
        <div><label for="aim-pp">${b("المزوّد", "Provider")}</label><select id="aim-pp">${provs.map((p) => opt(p.provider, p.display_name, "google")).join("")}</select></div>
        <div><label for="aim-pm">${b("النموذج", "Model")}</label><input id="aim-pm" type="text" dir="ltr" maxlength="80" list="aim-pml" required placeholder="gemini-2.5-flash"><datalist id="aim-pml">${allModels.map((m) => `<option value="${esc(m)}">`).join("")}</datalist></div>
        <div><label for="aim-pi">${b("الدخل لكل مليون (USD)", "Input per 1M (USD)")}</label><input id="aim-pi" type="number" min="0" max="100000" step="0.000001" required></div>
        <div><label for="aim-po">${b("الخرج لكل مليون (USD)", "Output per 1M (USD)")}</label><input id="aim-po" type="number" min="0" max="100000" step="0.000001" required></div>
        <div><label for="aim-pe">${b("يسري من (فارغ = الآن)", "Effective from (empty = now)")}</label><input id="aim-pe" type="datetime-local"></div>
        <div><label for="aim-pn">${b("ملاحظة / المصدر", "Note / source")}</label><input id="aim-pn" type="text" maxlength="300"></div></div>
        <p class="adm-err" role="alert" id="aim-pErr"></p><button type="submit" class="btn btn-gold sm">${ic("plus", 14)} ${b("إضافة السعر", "Add price")}</button></form></section>`;
  }
  async function addPrice(f) {
    const q = (s) => f.querySelector(s), er = q("#aim-pErr"), btn = q("[type=submit]"); er.textContent = "";
    const pin = q("#aim-pi").value.trim(), pout = q("#aim-po").value.trim(), model = q("#aim-pm").value.trim(), eff = q("#aim-pe").value;
    if (!/^[A-Za-z0-9._:-]{1,80}$/.test(model)) { er.textContent = b("أدخل معرّف النموذج.", "Enter the model id."); return; }
    if (pin === "" || pout === "" || !isFinite(+pin) || !isFinite(+pout) || +pin < 0 || +pout < 0) { er.textContent = b("أدخل سعري الدخل والخرج (أرقام ≥ 0).", "Enter input and output prices (numbers ≥ 0)."); return; }
    const p = { provider: q("#aim-pp").value, model, input_per_million: +pin, output_per_million: +pout };
    if (eff) p.effective_from = new Date(eff).toISOString();
    const note = q("#aim-pn").value.trim(); if (note) p.note = note;
    if (!(await X.confirmDlg(b("إضافة السعر؟", "Add price?"), esc(p.provider + " / " + p.model + ": $" + p.input_per_million + " " + b("دخل", "in") + " · $" + p.output_per_million + " " + b("خرج", "out") + " " + b("لكل مليون رمز. لا يمكن تعديله لاحقًا.", "per 1M tokens. It cannot be edited later.")), b("إضافة", "Add"), false))) return;
    btn.disabled = true;
    try { await rpc("ai_model_price_save", { p }); X.toast(b("أُضيف السعر.", "Price added.")); await loadProvidersData(); paintProviders(); }
    catch (x) { er.textContent = errMsg(x); btn.disabled = false; }
  }
  async function keySave(f) {
    const inp = f.querySelector("#aim-kv"), er = root.querySelector("#aim-kErr"), v = inp.value.trim(); er.textContent = "";
    if (v.length < 8 || v.length > 4096 || /\s/.test(v)) { er.textContent = b("المفتاح يجب أن يكون 8 إلى 4096 حرفًا بلا مسافات.", "The key must be 8–4096 characters without spaces."); return; }
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try { await H.edge("integration-secrets", { action: "set", key: "ai", name: "api_key", value: v }); inp.value = ""; X.toast(b("حُفظ المفتاح في الخزنة. شغّل اختبار الاتصال للتأكد.", "Key stored in the vault. Run a connection test to confirm.")); await loadProvidersData(); paintProviders(); }
    catch (x) { inp.value = ""; er.textContent = errMsg(x); btn.disabled = false; }
  }
  async function keyClear() {
    if (!(await X.confirmDlg(b("حذف مفتاح الذكاء الاصطناعي؟", "Clear the AI key?"), b("سيُحذف المفتاح من الخزنة. إن وُجد GEMINI_API_KEY في أسرار الخادم فسيُستخدم بدلًا منه.", "The key is deleted from the vault. If a GEMINI_API_KEY server secret exists it will be used instead."), b("حذف", "Clear"), true))) return;
    try { await H.edge("integration-secrets", { action: "clear", key: "ai", name: "api_key" }); X.toast(b("حُذف المفتاح.", "Key cleared.")); await loadProvidersData(); paintProviders(); }
    catch (x) { X.toast(errMsg(x), true); }
  }

  /* =====================================================================  السجلات */
  const dayISO = (v, plus) => { if (!v) return null; const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d + (plus ? 1 : 0)).toISOString(); };
  async function loadLogs(more) {
    const g = S.lg, box = body(); if (!box) return; g.loading = true; g.err = ""; if (!more) { g.rows = []; g.next = null; } paintLogs();
    try {
      const d = await rpc("ai_system_logs_list", { p_level: g.f.level || null, p_source: g.f.source || null, p_assistant: null, p_from: dayISO(g.f.from), p_to: dayISO(g.f.to, true), p_q: g.f.q.trim() || null, p_limit: 50, p_before: more ? g.next : null });
      g.rows = more ? g.rows.concat(d.rows || []) : d.rows || []; g.next = d.next_before || null; g.sources = d.sources || []; g.loaded = true;
    } catch (e) { g.err = errMsg(e); }
    g.loading = false; paintLogs();
  }
  function paintLogs() {
    const box = body(); if (!box) return; const g = S.lg;
    const tools = `<div class="adm-tools sy-tools"><label class="adm-search">${X.ic("search", 18)}<input id="aim-lq" type="search" autocomplete="off" value="${esc(g.f.q)}" placeholder="${b("ابحث في الرسائل والأحداث", "Search messages and events")}" aria-label="${b("بحث", "Search")}"></label>
      <select id="aim-llv" aria-label="${b("المستوى", "Level")}">${opt("", b("كل المستويات", "All levels"), g.f.level)}${Object.keys(LVL).map((k) => opt(k, L2(LVL, k), g.f.level)).join("")}</select>
      <select id="aim-lsr" aria-label="${b("المصدر", "Source")}">${opt("", b("كل المصادر", "All sources"), g.f.source)}${(g.sources || []).map((s) => opt(s, s, g.f.source)).join("")}</select>
      <label class="sy-dl">${b("من", "From")} <input id="aim-lfr" type="date" value="${esc(g.f.from)}"></label><label class="sy-dl">${b("إلى", "To")} <input id="aim-lto" type="date" value="${esc(g.f.to)}"></label></div>`;
    let tb;
    if (g.err && !g.rows.length) tb = H.errBox(g.err, "reload").replace(/data-sy=/g, "data-ai=");
    else if (!g.loaded && g.loading) tb = H.loading();
    else if (!g.rows.length) tb = `<div class="adm-empty">${ic("list", 30)}<h3>${b("لا توجد سجلات", "No logs")}</h3><p>${b("تظهر هنا اختبارات الاتصال وتغييرات حالة المساعدين.", "Connection tests and assistant status changes appear here.")}</p></div>`;
    else tb = `<div class="adm-tblw"><table class="adm-tbl sy-tbl"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("المستوى", "Level")}</th><th>${b("المصدر", "Source")}</th><th>${b("الحدث", "Event")}</th><th>${b("المساعد", "Assistant")}</th><th>${b("الرسالة", "Message")}</th></tr></thead><tbody>${g.rows.map((r) => `<tr><td class="sy-nowrap">${esc(dt(r.created_at))}</td><td><span class="aim-lv lv-${esc(r.level)}">${esc(L2(LVL, r.level))}</span></td><td dir="ltr">${esc(r.source)}</td><td dir="ltr">${esc(r.event)}</td><td>${esc(r.assistant_name || "—")}</td><td>${esc(r.message || "")}${r.details && Object.keys(r.details).length ? `<details class="aim-det"><summary>${b("التفاصيل", "Details")}</summary><pre class="sy-pre sm">${esc(H.json(r.details))}</pre></details>` : ""}</td></tr>`).join("")}</tbody></table></div>
      ${g.next ? `<p class="aim-more"><button type="button" class="btn btn-line sm" data-ai="more" ${g.loading ? "disabled" : ""}>${b("تحميل المزيد", "Load more")}</button></p>` : ""}`;
    const keepFocus = document.activeElement && document.activeElement.id === "aim-lq";
    box.innerHTML = `<div class="adm-list">${tools}${tb}</div>`;
    if (keepFocus) { const i = box.querySelector("#aim-lq"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }

  /* =====================================================================  الأحداث */
  let qt = null;
  function onClick(e) {
    const t = e.target.closest("[data-ai]"); if (!t || !root.contains(t)) return;
    const a = t.dataset.ai, k = cur();
    if (a === "reload") { if (k === "overview") loadOverview(); else if (k === "assistants") { S.courses = null; loadAssistants(); } else if (k === "providers") loadProviders(); else loadLogs(false); return; }
    if (a === "range") { S.ov.range = t.dataset.r; const rb = root.querySelector(".aim-range"); if (rb) rb.innerHTML = rangeBar(); if (S.ov.range !== "custom") loadOverview(); return; }
    if (a === "apply") { S.ov.from = (root.querySelector("#aim-from") || {}).value || ""; S.ov.to = (root.querySelector("#aim-to") || {}).value || ""; loadOverview(); return; }
    if (a === "new") return assistantDlg(null);
    const r = t.dataset.aid && (S.as.rows || []).find((x) => x.id === t.dataset.aid);
    if (a === "edit" && r) return assistantDlg(r.id);
    if ((a === "activate" || a === "pause" || a === "todraft") && r) return statusAction(a, r);
    if (a === "delete" && r) return deleteAssistant(r);
    const card = t.dataset.p && root.querySelector(`.aim-prov[data-prov="${t.dataset.p}"]`);
    if (a === "psave" && card) return saveProv(t.dataset.p, card);
    if (a === "ptest" && card) return testProv(t.dataset.p, card);
    if (a === "madd" && card) { const tb = card.querySelector(".aim-mtbl tbody"), empty = tb.querySelector("td[colspan]"); if (empty) empty.parentNode.remove(); const i = tb.querySelectorAll("tr[data-mi]").length; tb.insertAdjacentHTML("beforeend", `<tr data-mi="${i}"><td><input type="text" class="m-id" dir="ltr" maxlength="80" aria-label="${b("معرّف النموذج", "Model id")}"></td><td><input type="text" class="m-label" maxlength="80" aria-label="${b("الاسم", "Label")}"></td><td><input type="checkbox" class="m-chat" checked aria-label="chat"></td><td><input type="checkbox" class="m-embed" aria-label="embed"></td><td><input type="checkbox" class="m-vision" aria-label="vision"></td><td><button type="button" class="btn btn-line sm" data-ai="mdel" data-p="${esc(t.dataset.p)}" aria-label="${b("حذف النموذج", "Remove model")}">${ic("trash", 14)}</button></td></tr>`); tb.lastElementChild.querySelector(".m-id").focus(); return; }
    if (a === "mdel") { const tr = t.closest("tr"); if (tr) tr.remove(); return; }
    if (a === "keyclear") return keyClear();
    if (a === "pricedel") { const pr = ((S.pv.data && S.pv.data.prices) || []).find((x) => x.id === t.dataset.pid); if (!pr) return; X.confirmDlg(b("حذف السعر؟", "Delete price?"), esc(pr.provider + " / " + pr.model + " — " + dt(pr.effective_from)), b("حذف", "Delete"), true).then(async (ok) => { if (!ok) return; try { await rpc("ai_model_price_delete", { p_id: pr.id }); X.toast(b("حُذف السعر.", "Price deleted.")); await loadProvidersData(); paintProviders(); } catch (x) { X.toast(errMsg(x), true); } }); return; }
    if (a === "more") return loadLogs(true);
  }
  function onChange(e) {
    const id = e.target.id;
    const am = { "aim-fst": "st", "aim-fco": "course", "aim-fso": "sort" }[id]; if (am) { S.as[am] = e.target.value; paintAssistants(); return; }
    const lm = { "aim-llv": "level", "aim-lsr": "source", "aim-lfr": "from", "aim-lto": "to" }[id]; if (lm) { S.lg.f[lm] = e.target.value; loadLogs(false); }
  }
  function onInput(e) {
    if (e.target.id === "aim-q") { S.as.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => { const pos = e.target.selectionStart; paintAssistants(); const i = root.querySelector("#aim-q"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (z) { /* ignore */ } } }, 200); }
    if (e.target.id === "aim-lq") { S.lg.f.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => loadLogs(false), 300); }
  }
  /* النماذج داخل الصفحة (المفتاح والسعر) */
  document.addEventListener("submit", (e) => {
    if (!root || !root.contains(e.target)) return;
    if (e.target.id === "aim-keyf") { e.preventDefault(); keySave(e.target); }
    else if (e.target.id === "aim-prf") { e.preventDefault(); addPrice(e.target); }
  }, true);

  /* ---------- مزامنة العنوان ---------- */
  function syncHash(sec) {
    window.AAI._sec = sec;
    const h = location.hash; if (!/^#\/admin(\/|$|\?)/.test(h)) return;
    if (isAi(sec)) { const want = "#/admin/ai/" + key(sec); if (h !== want) { try { history.replaceState(history.state, "", want); } catch (z) { /* ignore */ } } }
    else if (/^#\/admin\/ai\//.test(h)) { try { history.replaceState(history.state, "", "#/admin"); } catch (z) { /* ignore */ } }
  }
  function fromHash() { const m = location.hash.match(/^#\/admin\/ai\/([a-z]+)/); if (!m) return null; const t = TABS.find((x) => x[0] === m[1] && !x[4]); return "ai:" + (t ? t[0] : "overview"); }

  window.AAI = {
    _sec: "",
    init(ctx) { X = ctx; H = window.ASYS && window.ASYS.H ? window.ASYS.H : null; },
    navHtml, view, wire, label, isAi, syncHash, fromHash,
    _test: { S, rangeArgs, barsChart, lineChart, courseChart, testHtml, errMsg, TABS }
  };
})();
