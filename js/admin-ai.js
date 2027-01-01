/* إدارة المساعد الذكي (لوحة الإدارة) — المراحل 1-4. المرحلة 4: «أسئلة بلا إجابة» (مراجعة وتصفية وفرز ووسم «تمت المراجعة» وحذف، وزر لإضافة جواب معتمد) و«الاستهلاك التفصيلي» (طلبات ورموز وتكلفة بتصفية وتجميع حسب اليوم/الدورة/المساعد/النموذج/النوع/المزوّد/المستخدم/الخطأ، وسجل الطلبات، وتصدير CSV). المرحلة 3: «التعليمات» (مسودة/نسخ منشورة/استعادة، قوالب)، «ساحة التجربة»
   (ai-chat بوضع playground: النموذج والمقاطع المسترجعة ودرجاتها وزمن الاستجابة والرموز، مقارنة نموذجين، واعتماد ونشر)،
   و«المحادثات» (تصفية وبحث، وفتح المحادثة يُسجَّل في سجل التدقيق).    الأصل —مجموعة جانبية ومسارات #/admin/ai/<tab>.
   التبويبات العاملة: نظرة عامة · المساعدون · إعدادات الذكاء الاصطناعي (المزوّدون والمفتاح والأسعار واختبار الاتصال) · سجلات النظام
   · مصادر الدورة والمعرفة (المرحلة 2: رفع ملفات PDF/DOCX/TXT/MD، نص مباشر، أسئلة وأجوبة معتمدة، استيراد ملفات الدروس،
   المعالجة والفهرسة عبر ai-process-source، الاعتماد، إعادة الفهرسة، الحذف، واختبار الاسترجاع المعزول لكل دورة).
   التبويبات الأخرى (التعليمات، ساحة التجربة، المحادثات، الأسئلة غير المجابة، الاستهلاك) تظهر معطّلة بعلامة المرحلة القادمة
   ولا تعرض أي بيانات. لا أرقام وهمية: ما لا يتوفر بعد يُعرض «يتوفر في المرحلة N».
   المصدر: دوال ai_* (is_admin() داخل كل دالة، وكل تعديل يُسجَّل في سجل التدقيق) و Edge Functions:
   ai-test-connection (اختبار الاتصال) و integration-secrets (حفظ/حذف المفتاح في Vault؛ لا تعود أي قيمة سرية أبدًا)
   و ai-process-source (استخراج النص والتقطيع والتضمين والبحث التجريبي). */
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
    ["sources", "book", "مصادر الدورة والمعرفة", "Course & knowledge sources", 0],
    ["instructions", "doc", "التعليمات", "Instructions", 0],
    ["playground", "flask", "ساحة التجربة", "Playground", 0],
    ["conversations", "msg", "المحادثات", "Conversations", 0],
    ["unanswered", "help", "أسئلة بلا إجابة", "Unanswered questions", 0],
    ["usage", "chart", "الاستهلاك التفصيلي", "Detailed usage", 0]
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
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    xmark: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    import: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>'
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
    if (l.includes("ai_knowledge_sources")) return b("لهذا المساعد مصادر معرفة خاصة به؛ احذفها أو اجعلها لكل الدورة (الربط بمحاضرة ← النطاق) قبل حذفه أو نقله إلى دورة أخرى.", "This assistant has its own knowledge sources; delete them or make them course-wide (Link to lecture → Scope) before deleting it or moving it to another course.");
    if (l.includes("cannot approve")) return b("يمكن اعتماد المصدر بعد نجاح فهرسته فقط.", "A source can only be approved after it was indexed successfully.");
    if (l.includes("already processing")) return b("المصدر قيد المعالجة الآن؛ انتظر حتى تنتهي.", "The source is being processed right now; wait until it finishes.");
    if (l.includes("unit does not belong") || l.includes("assistant belongs to another course")) return b("لا يمكن ربط مصدر بمساعد أو محاضرة من دورة أخرى.", "A source cannot be linked to an assistant or lecture of another course.");
    if (l.includes("already imported")) return b("هذا الملف مستورد مسبقًا لنفس النطاق.", "This file is already imported for the same scope.");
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
    courses: null,
    ins: { aid: "", data: null, versions: [], text: "", note: "", dirty: false, err: "" },
    pg: { aid: "", src: "draft", model: "", model2: "", compare: false, override: "", conv: null, turns: [], busy: false, err: "" },
    cv: { rows: null, next: null, loading: false, err: "", f: { course: "", assistant: "", user_q: "", keyword: "", rating: "", answer_status: "", mode: "learner", from: "", to: "" } },
    ua: { rows: null, summary: null, total: 0, more: false, loading: false, err: "", seq: 0, sel: new Set(), f: { course: "", assistant: "", reason: "", status: "new", q: "", from: "", to: "", sort: "recent" } },
    us: { range: "30d", from: "", to: "", data: null, loading: false, err: "", seq: 0, f: { course: "", assistant: "", provider: "", model: "", kind: "", ok: "", user_q: "", group_by: "day" }, raw: { open: false, rows: [], next: null, loading: false, err: "", seq: 0 } }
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
    else if (k === "assistants") h = head(b("المساعدون", "Assistants"), b("مساعد لكل دورة؛ مساعد واحد فقط يمكن أن يكون مفعّلًا في الدورة الواحدة. يظهر لمشتركي الدورة (كاملة أو اختبارات فقط) بعد تفعيله ونشر تعليماته.", "One assistant per course row; only one can be active per course. Course subscribers (full or quizzes-only) see it once it is active and its instructions are published."), refreshBtn() + `<button type="button" class="btn btn-gold" data-ai="new">${ic("plus", 18)} ${b("مساعد جديد", "New assistant")}</button>`) + `<div id="aim-body"></div>`;
    else if (k === "providers") h = head(b("إعدادات الذكاء الاصطناعي", "AI Settings"), b("المزوّدون والنماذج وإعدادات التوليد والحدود وأسعار النماذج واختبار الاتصال. المفتاح يُحفظ في خزنة الخادم ولا يُعرض أبدًا.", "Providers, models, generation settings, limits, model prices and connection tests. The key is stored in the server vault and never shown."), refreshBtn()) + `<div id="aim-body"></div>`;
    else if (k === "sources") h = head(b("مصادر الدورة والمعرفة", "Course & knowledge sources"), b("ملفات ونصوص وأسئلة معتمدة تُقطَّع وتُفهرس لكل دورة على حدة. لا يستخدم المساعد إلا المصادر «المعتمدة» و«المفهرسة» من دورته فقط (مصادر الدورة كلها + مصادر هذا المساعد).", "Files, text and approved Q&A, chunked and indexed per course. An assistant only ever uses APPROVED and INDEXED sources of its own course (course-wide + its own)."), refreshBtn() + `<button type="button" class="btn btn-line" data-ai="ksimport">${ic("import", 18)} ${b("استيراد من ملفات الدروس", "Import from lesson files")}</button><button type="button" class="btn btn-line" data-ai="kscontent">${ic("import", 18)} ${b("استيراد محتوى الدورة (أسئلة/بطاقات/خرائط)", "Import course content (questions/cards/maps)")}</button><button type="button" class="btn btn-line" data-ai="ksvideos">${ic("play", 18)} ${b("معالجة واعتماد نصوص الفيديو", "Process & approve video texts")}</button><button type="button" class="btn btn-gold" data-ai="ksadd">${ic("plus", 18)} ${b("إضافة مصدر", "Add source")}</button>`) + `<div id="aim-body"></div>`;
    else if (k === "instructions") h = head(b("تعليمات المساعد", "Assistant instructions"), b("تعليمات النظام لكل مساعد بنسخ: مسودة للعمل، ونسخ «منشورة» ثابتة. المتعلمون لا يرون التعليمات أبدًا، ويستخدم المساعد النسخة المنشورة فقط.", "System instructions per assistant with versions: a working draft and immutable PUBLISHED versions. Learners never see instructions; the assistant only uses the published version."), refreshBtn()) + `<div id="aim-body"></div>`;
    else if (k === "playground") h = head(b("ساحة التجربة", "Playground"), b("جرّب المساعد قبل النشر: المسودة أو نسخة معدّلة مؤقتًا، أي نموذج محادثة، مع المقاطع المسترجعة ودرجاتها وزمن الاستجابة والرموز. لا يصل شيء للمتعلمين قبل «اعتماد ونشر».", "Test before publishing: the draft or a temporary override, any chat model, with retrieved chunks and scores, latency and tokens. Nothing reaches learners before “Approve & publish”."), refreshBtn()) + `<div id="aim-body"></div>`;
    else if (k === "conversations") h = head(b("محادثات المتعلمين", "Learner conversations"), b("قائمة المحادثات مع التصفية والبحث. فتح أي محادثة يُسجَّل في سجل التدقيق (خصوصية المتعلمين).", "Conversations with filters and search. Opening a conversation is recorded in the audit log (learner privacy)."), refreshBtn()) + `<div id="aim-body"></div>`;
    else if (k === "unanswered") h = head(b("أسئلة المتعلمين بلا إجابة", "Unanswered learner questions"), b("أسئلة لم يجد لها المساعد جوابًا في مادة الدورة أو رفضها أو نالت تقييمًا سلبيًا، مجمّعة بعد توحيد صياغتها. لا تظهر هوية المتعلم هنا. استخدمها لإضافة أجوبة معتمدة أو مصادر ناقصة.", "Questions the assistant could not answer from the course material, refused, or that got a negative rating, grouped after normalising their wording. No learner identity is shown. Use them to add approved answers or missing sources."), refreshBtn()) + `<div id="aim-body"></div>`;
    else if (k === "usage") h = head(b("الاستهلاك التفصيلي", "Detailed usage"), b("طلبات المزوّد والرموز والتكلفة التقديرية مع التصفية والتجميع. لا تُخزَّن نصوص الأسئلة أو الإجابات في هذا السجل. الطلبات بلا سعر لا تُحسب في التكلفة وتُعرض بعلامة تنبيه.", "Provider requests, tokens and estimated cost with filtering and grouping. No question or answer text is stored in this log. Unpriced requests are not counted in the cost and are flagged."), refreshBtn()) + `<div class="aim-range" role="group" aria-label="${b("الفترة", "Period")}">${rangeBar(S.us, "us")}</div><div id="aim-body"></div>`;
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
    else if (k === "sources") loadSources(false);
    else if (k === "instructions") loadIns();
    else if (k === "playground") loadPg();
    else if (k === "conversations") loadCv(false);
    else if (k === "unanswered") loadUa(false);
    else if (k === "usage") loadUs();
  }
  const body = () => root && root.isConnected && root.querySelector("#aim-body");
  const cur = () => (root && root.isConnected ? key(window.AAI._sec || "") : "");

  /* =====================================================================  نظرة عامة */
  const RANGES = [["today", "اليوم", "Today"], ["7d", "7 أيام", "7 days"], ["30d", "30 يومًا", "30 days"], ["month", "هذا الشهر", "This month"], ["custom", "مخصص", "Custom"]];
  function rangeBar(o, pre) {
    o = o || S.ov; pre = pre || "";
    return RANGES.map((r) => `<button type="button" class="aim-chip ${o.range === r[0] ? "on" : ""}" aria-pressed="${o.range === r[0]}" data-ai="${pre}range" data-r="${r[0]}">${b(r[1], r[2])}</button>`).join("") +
      `<span class="aim-custom" ${o.range === "custom" ? "" : "hidden"}><label>${b("من", "From")} <input type="date" id="aim-from" value="${esc(o.from)}"></label><label>${b("إلى", "To")} <input type="date" id="aim-to" value="${esc(o.to)}"></label><button type="button" class="btn btn-line sm" data-ai="${pre}apply">${b("تطبيق", "Apply")}</button></span>`;
  }
  function rangeArgs(o) {
    o = o || S.ov;
    const now = new Date(), tomorrow = new Date(dayStart(now).getTime() + 86400000); let from;
    const r = o.range;
    if (r === "today") from = dayStart(now);
    else if (r === "7d") from = new Date(dayStart(now).getTime() - 6 * 86400000);
    else if (r === "month") from = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (r === "custom") {
      const f = o.from, t = o.to; if (!f || !t) return null;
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
  /* أرقام المحادثة الحقيقية (المرحلة 3). أي حقل null يعني «غير متاح بعد» وليس صفرًا. */
  function chatStats(d, na) {
    const ans = d.answers || {}, sat = d.satisfaction || {};
    const v = (k) => (d[k] == null ? null : d[k]);
    if (v("conversations") == null) return [["conversations", "msg", "المحادثات", "Conversations"], ["questions", "help", "أسئلة المتعلمين", "Learner questions"], ["unanswered", "help", "أسئلة بلا إجابة", "Unanswered"], ["satisfaction", "spark", "رضا المتعلمين", "Learner satisfaction"]]
      .map((x) => stat(x[1], "—", b(x[2], x[3]), later(na[x[0]] || 3), "aim-na")).join("");
    const rated = (sat.up || 0) + (sat.down || 0);
    return stat("msg", N(d.conversations), b("محادثات المتعلمين", "Learner conversations"), b(N(d.chat_users) + " متعلم استخدم المساعد", N(d.chat_users) + " learner(s) used the assistant")) +
      stat("help", N(d.questions), b("أسئلة المتعلمين", "Learner questions"), b(N(ans.answered) + " مُجاب · " + N(ans.no_source) + " بلا مصدر · " + N(ans.refused) + " مرفوض · " + N((ans.error || 0) + (ans.filtered || 0)) + " خطأ/محجوب", N(ans.answered) + " answered · " + N(ans.no_source) + " no source · " + N(ans.refused) + " refused · " + N((ans.error || 0) + (ans.filtered || 0)) + " error/filtered"), ans.no_source ? "sy-warning" : "") +
      stat("help", N(d.unanswered), b("أسئلة بلا إجابة (مسجّلة)", "Unanswered (recorded)"), `<a href="#/admin/ai/unanswered" data-ai="gotab" data-t="unanswered">${b("افتح صفحة المراجعة", "Open the review page")}</a>`) +
      stat("spark", rated ? N(sat.pct) + "%" : "—", b("رضا المتعلمين", "Learner satisfaction"), rated ? "👍 " + N(sat.up) + " · 👎 " + N(sat.down) : b("لا تقييمات في الفترة", "No ratings in period"));
  }
  function paintOverview() {
    const box = body(); if (!box) return; const o = S.ov;
    if (o.err) { box.innerHTML = H.errBox(o.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    const d = o.data; if (!d) { box.innerHTML = H.loading(); return; }
    const as = d.assistants || {}, u = d.usage || {}, c = d.cost || {}, na = d.not_available || {}, kn = d.knowledge || null;
    const costSub = (c.unpriced_requests ? b(N(c.unpriced_requests) + " طلب بلا سعر (" + N(c.unpriced_tokens) + " رمز) غير محسوب", N(c.unpriced_requests) + " unpriced request(s) (" + N(c.unpriced_tokens) + " tokens) not counted") : c.prices_defined ? b("كل الطلبات مسعّرة", "All requests priced") : b("لم تُدخل أسعار نماذج بعد", "No model prices entered yet"));
    let h = `<div class="adm-stats aim-stats">
      ${stat("bot", N(as.total), b("المساعدون", "Assistants"), b(N(as.active) + " مفعّل · " + N(as.paused) + " موقوف · " + N(as.draft) + " مسودة", N(as.active) + " active · " + N(as.paused) + " paused · " + N(as.draft) + " draft"))}
      ${stat("book", N(as.courses_linked) + " / " + N(d.courses_total), b("دورات مرتبطة بمساعد", "Courses with an assistant"))}
      ${stat("chart", N(u.requests), b("طلبات للمزوّد في الفترة", "Provider requests in period"), b(N(u.ok) + " ناجح · " + N(u.failed) + " فاشل", N(u.ok) + " ok · " + N(u.failed) + " failed"), u.failed ? "sy-warning" : "")}
      ${stat("list", N((u.input_tokens || 0) + (u.output_tokens || 0)), b("الرموز (Tokens)", "Tokens"), b("دخل " + N(u.input_tokens) + " · خرج " + N(u.output_tokens), "in " + N(u.input_tokens) + " · out " + N(u.output_tokens)))}
      ${stat("gauge", usd(c.priced_total), b("التكلفة التقديرية (USD)", "Estimated cost (USD)"), costSub, c.unpriced_requests ? "sy-warning" : "")}
      ${kn ? stat("book", N(kn.total), b("مصادر المعرفة", "Knowledge sources"), b(N(kn.searchable) + " معتمد ومفهرس · " + N(kn.indexed) + " مفهرس · " + N(kn.processing) + " قيد المعالجة · " + N(kn.failed) + " فشل · " + N(kn.chunks) + " مقطع", N(kn.searchable) + " approved & indexed · " + N(kn.indexed) + " indexed · " + N(kn.processing) + " processing · " + N(kn.failed) + " failed · " + N(kn.chunks) + " chunks"), kn.failed ? "sy-warning" : "") : ""}
    </div>
    <div class="adm-stats aim-stats aim-later-row">${chatStats(d, na)}</div>`;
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
    else tbl = `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th>${b("المساعد", "Assistant")}</th><th>${b("الدورة", "Course")}</th><th>${b("الحالة", "Status")}</th><th>${b("المزوّد / النموذج", "Provider / model")}</th><th>${b("اللغة", "Language")}</th><th>${b("طلبات 30 يومًا", "Requests 30d")}</th><th>${b("رموز 30 يومًا", "Tokens 30d")}</th><th>${b("تكلفة 30 يومًا", "Cost 30d")}</th><th title="${b("المعتمدة والمفهرسة / كل المصادر المتاحة له (مصادر الدورة كلها + مصادره)", "Approved & indexed / all sources available to it (course-wide + its own)")}">${b("مصادر المعرفة", "Knowledge sources")}</th><th>${b("المحادثات", "Conversations")}</th><th>${b("آخر استخدام", "Last used")}</th><th>${b("آخر تعديل", "Updated")}</th><th><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${rows.map(rowHtml).join("")}</tbody></table></div>`;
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
      <td>${usd(u.cost)}${u.unpriced ? ` <small class="aim-warn">+${N(u.unpriced)} ${b("بلا سعر", "unpriced")}</small>` : ""}</td>
      <td class="sy-nowrap"><a href="#/admin/ai/sources" data-ai="kscourse" data-course="${esc(r.course_id)}" title="${b("المعتمدة والمفهرسة / كل المصادر المتاحة", "Approved & indexed / all available")}">${N(r.knowledge_ready)} / ${N(r.knowledge_sources)}</a>${r.knowledge_sources && !r.knowledge_ready ? `<small class="aim-warn">${b("لا مصدر معتمد", "none approved")}</small>` : ""}</td><td class="sy-nowrap">${r.conversations == null ? later(3) : `<a href="#/admin/ai/conversations" data-ai="cvassistant" data-aid="${id}">${N(r.conversations)}</a><small class="aim-sub">${b("30 يومًا: ", "30d: ") + N(r.conversations_30d)}</small>`}${r.published_version ? `<small class="aim-sub">${b("تعليمات منشورة v", "Instructions v")}${N(r.published_version)}${r.has_draft ? b(" + مسودة", " + draft") : ""}</small>` : `<small class="aim-warn">${b("تعليمات غير منشورة", "Instructions not published")}</small>`}</td>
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
        <p class="hint">${b("تُدار التعليمات الآن في تبويب «التعليمات» بنسخ (مسودة ثم «اعتماد ونشر»). المتعلمون لا يرونها، ويستخدم المساعد النسخة المنشورة فقط.", "Instructions are now managed in the “Instructions” tab with versions (draft, then “Approve & publish”). Learners never see them; only the published version is used.")}${ed ? ` <a href="#/admin/ai/instructions" data-ai="insopen" data-aid="${esc(a.id)}">${b("فتح التعليمات", "Open instructions")}</a>` : ""}</p>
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
        <p class="hint">${b("تُطبَّق على المحادثة: الرسائل اليومية لكل متعلم (افتراضيًا 200)، وأقصى رموز الإجابة، والميزانية الشهرية. وهناك حد ثابت 6 رسائل في الدقيقة لكل متعلم.", "Enforced in chat: daily messages per learner (default 200), max answer tokens and the monthly budget. A fixed limit of 6 messages per minute per learner also applies.")}</p>
      </fieldset>
      ${ed ? "" : `<p class="hint">${b("يُنشأ المساعد بحالة «مسودة». فعّله من الجدول بعد المراجعة.", "The assistant is created as a draft. Activate it from the table after review.")}</p>`}
      <p class="adm-err" role="alert" id="aim-aErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`));
    const $ = (q) => d.querySelector(q);
    $("[data-close]").onclick = () => d.close();
    $("#aim-ap").onchange = (e) => { $("#aim-am").innerHTML = modelsOpts(e.target.value, (provOf(e.target.value) || {}).default_model); };
    const insL = $("[data-ai=insopen]"); if (insL) insL.onclick = (e) => { e.preventDefault(); d.close(); openInstructions(a.id); };
    $("#aim-af").onsubmit = async (e) => {
      e.preventDefault(); const er = $("#aim-aErr"), btn = $("[type=submit]"); er.textContent = "";
      const v = (q) => $(q).value.trim(), nv = (q) => { const t = $(q).value.trim(); return t === "" ? null : Number(t); };
      const p = { name: v("#aim-an"), description: v("#aim-ad"), welcome_message: v("#aim-aw"), language: v("#aim-al"), teaching_style: v("#aim-ats"), provider: v("#aim-ap"), model: v("#aim-am"),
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
      activate: [b("تفعيل المساعد؟", "Activate assistant?"), b("سيصبح «" + r.name + "» المساعد المفعّل لدورة «" + ctitle(r) + "». مساعد واحد فقط مفعّل لكل دورة. يظهر للمشتركين فقط بعد نشر تعليماته.", "“" + r.name + "” becomes the active assistant of “" + ctitle(r) + "”. Only one assistant can be active per course. Subscribers see it only once its instructions are published."), b("تفعيل", "Activate"), false],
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
      <p class="hint">${b("الحدود وإعدادات التوليد تُطبَّق على المحادثة عند تشغيلها (المرحلة 3).", "Limits and generation settings apply to chat once it runs (phase 3).")}</p>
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

  /* =====================================================================  مصادر المعرفة (المرحلة 2) */
  const KST = { pending: ["بانتظار المعالجة", "Pending"], processing: ["قيد المعالجة", "Processing"], indexed: ["مفهرس", "Indexed"], failed: ["فشل", "Failed"], updating: ["قيد إعادة الفهرسة", "Re-indexing"] };
  const KKIND = { file: ["ملف مرفوع", "Uploaded file"], text: ["نص مباشر", "Direct text"], qa: ["سؤال وجواب معتمد", "Approved Q&A"], lesson_file: ["ملف درس", "Lesson file"], url: ["رابط", "Link"] };
  const KERR = Object.assign({}, ERRC, {
    no_text_extracted: ["لم يُستخرج نص من الملف (غالبًا PDF ممسوح ضوئيًا كصور). لا يوجد OCR: ارفع ملفًا نصيًا (PDF نصي أو DOCX) أو الصق النص مباشرة.", "No text could be extracted (probably a scanned PDF). OCR is not supported: upload a text-based PDF/DOCX or paste the text."],
    type_mismatch: ["محتوى الملف لا يطابق نوعه المعلن.", "The file content does not match its declared type."],
    unsupported_type: ["نوع ملف غير مدعوم (PDF أو DOCX أو TXT أو MD فقط).", "Unsupported file type (PDF, DOCX, TXT or MD only)."],
    empty_file: ["الملف فارغ.", "The file is empty."], file_too_large: ["الملف أكبر من 50 ميغابايت.", "The file is larger than 50 MiB."],
    bad_encoding: ["الملف النصي ليس بترميز UTF-8.", "The text file is not UTF-8."], bad_document: ["تعذّر فتح الملف (تالف أو محمي بكلمة مرور).", "The file could not be opened (damaged or password-protected)."],
    too_many_pages: ["عدد صفحات PDF يتجاوز الحد (1500 صفحة أو أقل حسب الإعدادات)؛ قسّم الملف.", "The PDF has more pages than allowed (1500 or the lower limit in AI Settings); split it."], too_many_chunks: ["النص أطول من الحد (5000 مقطع أو أقل حسب الإعدادات)؛ قسّم الملف.", "The text exceeds the limit (5000 chunks or the lower limit in AI Settings); split the file."],
    blocked_address: ["الرابط يشير إلى عنوان داخلي أو محجوز أو منفذ غير مسموح (المسموح: مواقع عامة عبر المنفذين 80 و443).", "The link points to an internal/reserved address or a non-standard port (only public sites on ports 80/443)."],
    too_large: ["المحتوى أكبر من الحد المسموح (الصفحة 5 ميغابايت، أو نص DOCX مفكوك أكبر من 40 ميغابايت).", "The content is larger than allowed (page 5 MB, or the unpacked DOCX text over 40 MB)."],
    http_error: ["ردّ الموقع بخطأ (مثل 404 أو صفحة تتطلب تسجيل دخول).", "The site answered with an error (e.g. 404 or a login-protected page)."],
    invalid_url: ["رابط غير صالح: يجب أن يبدأ بـ http:// أو https:// وبدون اسم مستخدم أو كلمة مرور.", "Invalid link: it must start with http:// or https:// and contain no user name or password."],
    dns_failed: ["تعذّر العثور على الموقع (اسم النطاق غير موجود).", "The site could not be found (the domain does not resolve)."],
    too_many_redirects: ["الموقع يعيد التوجيه أكثر من 3 مرات.", "The site redirects more than 3 times."],
    domain_not_allowed: ["الموقع ليس ضمن قائمة النطاقات المسموح بها في «إعدادات الذكاء الاصطناعي».", "The site is not in the allowed domain list (AI Settings)."],
    fetch_failed: ["تعذّر الاتصال بالموقع.", "The site could not be reached."],
    daily_budget_exceeded: ["استُهلكت ميزانية التضمين اليومية لحسابك؛ أعد المحاولة لاحقًا وسيُستأنف من حيث توقف.", "Your daily embedding budget is used up; retry later — processing resumes where it stopped."],
    source_budget_exceeded: ["المصدر يحتاج رموز تضمين أكثر من حد المصدر الواحد؛ قسّمه أو ارفع الحد في الإعدادات.", "The source needs more embedding tokens than the per-source budget; split it or raise the limit in AI Settings."],
    content_changed: ["تغيّر المحتوى أثناء المعالجة؛ أعد المحاولة لتبدأ من جديد.", "The content changed during processing; retry to start over."],
    model_changed: ["تغيّر نموذج التضمين أثناء المعالجة؛ أعد المحاولة لتبدأ من جديد.", "The embedding model changed during processing; retry to start over."],
    cancelled: ["أُلغيت المعالجة بواسطة المدير.", "Processing was cancelled by an admin."],
    batch_retries_exhausted: ["فشلت الدفعة نفسها عدة مرات؛ أعد المحاولة لاحقًا وسيُستأنف من حيث توقف.", "The same batch failed several times; retry later — progress is kept."],
    busy: ["دفعة أخرى قيد التنفيذ الآن.", "Another batch is running right now."], not_processing: ["المصدر ليس قيد المعالجة.", "The source is not being processed."],
    not_estimable: ["لا يلزم تقدير لهذا النوع من المصادر.", "No estimate is needed for this kind of source."],
    file_missing: ["تعذّرت قراءة الملف من التخزين (حُذف أو نُقل؟).", "The file could not be read from storage (deleted or moved?)."],
    model_not_found: ["نموذج التضمين غير متاح لدى Google. غيّر نموذج Embeddings في «إعدادات الذكاء الاصطناعي» (مثل gemini-embedding-001).", "The embedding model is not available at Google. Change the Embeddings model in AI Settings (e.g. gemini-embedding-001)."],
    bad_dimensions: ["نموذج التضمين لا يعيد 768 بُعدًا؛ اختر نموذجًا آخر في الإعدادات.", "The embedding model does not return 768 dimensions; choose another model in AI Settings."],
    bad_embedding: ["أعاد المزوّد تضمينًا غير صالح.", "The provider returned an invalid embedding."], store_failed: ["تعذّر حفظ الفهرس؛ أعد المحاولة.", "The index could not be saved; retry."],
    claim_lost: ["بدأت معالجة أحدث لهذا المصدر؛ تم تجاهل هذه.", "A newer run took over this source; this one was discarded."], source_deleted: ["حُذف المصدر أثناء المعالجة.", "The source was deleted during processing."],
    processing_failed: ["خطأ غير متوقع أثناء المعالجة.", "Unexpected processing error."], provider_disabled: ["مزوّد Google Gemini معطّل في «إعدادات الذكاء الاصطناعي».", "Google Gemini is disabled in AI Settings."],
    no_embedding_model: ["لا يوجد نموذج Embeddings؛ فعّل خانة Embeddings لنموذج مثل gemini-embedding-001 في الإعدادات.", "No Embeddings model: tick Embeddings for a model such as gemini-embedding-001 in AI Settings."],
    too_many_requests: ["طلبات كثيرة خلال دقيقة؛ انتظر قليلًا ثم أعد المحاولة.", "Too many requests in a minute; wait and retry."],
    already_processing: ["المصدر قيد المعالجة الآن.", "The source is being processed right now."], not_claimable: ["لا يحتاج المصدر إلى معالجة الآن؛ استخدم «إعادة الفهرسة».", "The source does not need processing; use “Re-index”."],
    embedding_failed: ["فشل تضمين السؤال.", "Embedding the question failed."]
  });
  const kerr = (code, msg) => (code && KERR[code] ? L2(KERR, code) : msg || code || "—");
  const MIMES = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain", md: "text/markdown" };
  const MAXF = 50 * 1024 * 1024, BIGF = 10 * 1024 * 1024;   /* 50 MiB = حد الحاوية (والحد الأعلى العام للخطة المجانية) · أكبر من 10 MiB = تقدير وتأكيد قبل المعالجة */
  const fsize = (n) => (n == null ? "—" : n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB");
  const kstBadge = (r) => `<span class="aim-kst k-${esc(r.status)}"><i></i>${esc(L2(KST, r.status))}</span>${r.stale ? `<small class="aim-warn">${b("متوقفة منذ أكثر من 10 دقائق — أعد المحاولة", "stalled for 10+ min — retry")}</small>` : ""}`;
  const ctitleOf = (c) => (c ? (X.isAr() ? c.title_ar || c.title_en : c.title_en || c.title_ar) || c.id : "—");
  const courseById = (id) => (S.courses || []).find((c) => c.id === id);
  const lecLabel = (r) => (r.unit_id ? (r.lecture_title || ("#" + r.lesson_idx)) + (r.unit_title ? " · " + r.unit_title : "") : "");
  S.ks = { rows: null, next: null, loading: false, err: "", stats: null, model: "", f: { course: "", assistant: "", status: "", approved: "", q: "" }, seq: 0, poll: null, pollUntil: 0,
    asst: null, mat: {}, test: { assistant: "", q: "", limit: 8, busy: false, r: null, err: "" } };
  const KS = S.ks;
  const isActive = (r) => (r.status === "pending" || r.status === "processing" || r.status === "updating") && !r.stale;
  /* تقدّم المعالجة على دفعات (صفحات PDF أو مقاطع) من آخر مهمة؛ لا أرقام مختلقة: بلا إجمالي = شريط غير محدد */
  function kprog(r) {
    const j = r.last_job; if (!j || r.status !== "processing" || j.status !== "running") return "";
    const tot = j.pages_total || j.est_chunks || 0, done = j.pages_total ? j.pages_done || 0 : j.chunks_done || 0;
    const pct = tot ? Math.min(100, Math.round(done * 100 / tot)) : null;
    const lbl = j.phase === "fetch" ? b("جلب الرابط…", "Fetching the link…") : j.pages_total ? b("صفحات ", "Pages ") + N(done) + " / " + N(tot) : tot ? b("مقاطع ", "Chunks ") + N(done) + " / " + N(tot) : b("جارٍ التحضير…", "Preparing…");
    const idle = !j.lease_active && j.idle_secs > 45 ? `<small class="aim-warn">${b("متوقفة مؤقتًا — تُستأنف تلقائيًا", "paused — resumes automatically")}</small>` : "";
    return `<div class="aim-kprog" role="progressbar" aria-label="${b("تقدّم المعالجة", "Processing progress")}" ${pct == null ? "" : `aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"`}><span class="aim-kbar${pct == null ? " ind" : ""}"><i style="width:${pct == null ? 35 : pct}%"></i></span><small>${esc(lbl)}${pct == null ? "" : " · " + pct + "%"}${j.batches ? " · " + b("دفعات ", "batches ") + N(j.batches) : ""}</small>${idle}</div>`;
  }
  /* إعادة تحميل جدول المصادر إن كان معروضًا */
  function ksRefresh() { if (cur() === "sources") loadSources(true); }
  /* استئناف تلقائي للمهام المتوقفة (انقطعت السلسلة: انتهت الجلسة أو توقف العامل) — الخادم يمنح دفعة واحدة فقط في كل وقت */
  const kicked = {};
  function autoContinue(rows) {
    (rows || []).forEach((r) => {
      const j = r.last_job;
      if (r.status !== "processing" || r.stale || !j || j.status !== "running" || j.lease_active || !(j.idle_secs > 45)) return;
      if (kicked[r.id] && Date.now() - kicked[r.id] < 60000) return;
      kicked[r.id] = Date.now();
      kbEdge({ action: "continue", source_id: r.id }).catch(() => { /* retried on the next poll */ });
    });
  }

  async function loadAssistantsLite() { if (!KS.asst) KS.asst = (await rpc("ai_assistants_list")) || []; return KS.asst; }
  async function loadMaterial(course) { if (!KS.mat[course]) KS.mat[course] = await rpc("ai_kb_course_material", { p_course: course }); return KS.mat[course]; }
  function ksArgs(before) {
    const f = KS.f;
    return { p_course: f.course || null, p_assistant: f.assistant && f.assistant !== "__course" ? f.assistant : null, p_scope: f.assistant === "__course" ? "course_wide" : null,
      p_status: f.status || null, p_approved: f.approved === "" ? null : f.approved === "1", p_q: f.q.trim() || null, p_limit: 100,
      p_before_at: before ? before.before_at : null, p_before_id: before ? before.before_id : null };
  }
  async function loadSources(silent, more) {
    const box = body(); if (!box) return;
    const my = ++KS.seq; KS.loading = true; if (!silent) { KS.err = ""; if (!more) { KS.rows = null; paintSources(); } }
    try {
      const [d, st] = await Promise.all([rpc("ai_sources_list", ksArgs(more ? KS.next : null)), rpc("ai_sources_stats", { p_course: KS.f.course || null }), loadCourses(), loadAssistantsLite()]);
      if (my !== KS.seq) return;
      KS.rows = more ? (KS.rows || []).concat(d.rows || []) : d.rows || []; KS.next = d.next || null; KS.model = d.embedding_model || ""; KS.stats = st; KS.err = "";
    } catch (e) { if (my !== KS.seq) return; KS.err = errMsg(e); }
    KS.loading = false; paintSources(); autoContinue(KS.rows); schedulePoll();
  }
  function schedulePoll() {
    clearTimeout(KS.poll); KS.poll = null;
    if (cur() !== "sources" || !(KS.rows || []).some(isActive)) return;
    if (!KS.pollUntil) KS.pollUntil = Date.now() + 15 * 60000;
    if (Date.now() > KS.pollUntil) return;
    KS.poll = setTimeout(() => { if (cur() === "sources" && !document.querySelector("dialog[open]")) loadSources(true); else schedulePoll(); }, 4000);
  }
  const kickPoll = () => { KS.pollUntil = Date.now() + 15 * 60000; };

  function ksStatsHtml() {
    const s = KS.stats; if (!s) return "";
    const st = (v, ar, en, cls) => `<div class="aim-kss ${cls || ""}"><b>${N(v)}</b><small>${b(ar, en)}</small></div>`;
    return `<div class="aim-kss-row" role="group" aria-label="${b("ملخص المصادر", "Sources summary")}">${st(s.total, "كل المصادر", "All sources")}${st(s.searchable, "معتمد ومفهرس (يُستخدم)", "Approved & indexed (used)", "ok")}${st(s.indexed, "مفهرس", "Indexed")}${st((s.pending || 0) + (s.processing || 0) + (s.updating || 0), "قيد الانتظار/المعالجة", "Pending/processing")}${st(s.failed, "فشل", "Failed", s.failed ? "bad" : "")}${st(s.chunks, "مقاطع", "Chunks")}</div>
      <p class="sy-muted aim-ksmodel">${b("نموذج التضمين الحالي", "Current embedding model")}: ${s.embedding_model ? `<b dir="ltr">${esc(s.embedding_model)}</b> · ${b("768 بُعدًا", "768 dims")}` : `<span class="aim-warn">${b("لا يوجد — فعّل Embeddings لنموذج في الإعدادات", "none — tick Embeddings for a model in AI Settings")}</span>`}${s.other_model_sources ? ` · <span class="aim-warn">${N(s.other_model_sources)} ${b("مصدر مفهرس بنموذج آخر — أعد فهرسته ليُستخدم", "source(s) indexed with another model — re-index them to be used")}</span>` : ""}${s.stale ? ` · <span class="aim-warn">${N(s.stale)} ${b("معالجة متوقفة", "stalled run(s)")}</span>` : ""}</p>`;
  }
  function ksTools() {
    const f = KS.f, courses = S.courses || [], asst = (KS.asst || []).filter((a) => !f.course || a.course_id === f.course);
    return `<div class="adm-tools aim-kstools"><label class="adm-search">${X.ic("search", 18)}<input id="aim-kq" type="search" autocomplete="off" value="${esc(f.q)}" placeholder="${b("ابحث بالعنوان أو اسم الملف أو السؤال", "Search title, file name or question")}" aria-label="${b("بحث", "Search")}"></label>
      <select id="aim-kco" aria-label="${b("الدورة", "Course")}">${opt("", b("كل الدورات", "All courses"), f.course)}${courses.map((c) => opt(c.id, ctitleOf(c), f.course)).join("")}</select>
      <select id="aim-kas" aria-label="${b("المساعد", "Assistant")}">${opt("", b("كل النطاقات", "All scopes"), f.assistant)}${opt("__course", b("مصادر الدورة كلها (لكل مساعديها)", "Course-wide (all its assistants)"), f.assistant)}${asst.map((a) => opt(a.id, a.name + (f.course ? "" : " — " + ctitle(a)), f.assistant)).join("")}</select>
      <select id="aim-kst" aria-label="${b("حالة المعالجة", "Processing status")}">${opt("", b("كل الحالات", "All statuses"), f.status)}${Object.keys(KST).map((k) => opt(k, L2(KST, k), f.status)).join("")}</select>
      <select id="aim-kap" aria-label="${b("الاعتماد", "Approval")}">${opt("", b("معتمد وغير معتمد", "Approved or not"), f.approved)}${opt("1", b("معتمد", "Approved"), f.approved)}${opt("0", b("غير معتمد", "Not approved"), f.approved)}</select></div>`;
  }
  /* صف مصدر مشترك بين صفحة المصادر وتبويب «المصادر» في إعدادات المساعد (o.dlg: بدون عمود الدورة) */
  function ksRow(r, o) {
    o = o || {};
    const id = esc(r.id), acts = [], busy = r.status === "pending" || r.status === "processing" || r.status === "updating", j = r.last_job || {};
    acts.push(`<button type="button" class="btn btn-line sm" data-ai="ksdet" data-kid="${id}">${ic("eye", 15)} ${b("التفاصيل", "Details")}</button>`);
    if (r.approved) acts.push(`<button type="button" class="btn btn-line sm" data-ai="ksunapprove" data-kid="${id}">${ic("xmark", 15)} ${b("سحب الاعتماد", "Unapprove")}</button>`);
    else if (r.status === "indexed") acts.push(`<button type="button" class="btn btn-line sm aim-okb" data-ai="ksapprove" data-kid="${id}">${ic("check", 15)} ${b("اعتماد", "Approve")}</button>`);
    if (r.status === "indexed") acts.push(r.kind === "url" ? `<button type="button" class="btn btn-line sm" data-ai="ksreindex" data-kid="${id}">${ic("refresh", 15)} ${b("تحديث الرابط", "Refresh link")}</button>`
      : `<button type="button" class="btn btn-line sm" data-ai="ksreindex" data-kid="${id}">${ic("refresh", 15)} ${b("إعادة الفهرسة", "Re-index")}</button>`);
    else if (r.status === "failed" || r.status === "pending" || r.status === "updating" || r.stale) acts.push(`<button type="button" class="btn btn-line sm" data-ai="ksprocess" data-kid="${id}">${ic("play", 15)} ${r.status === "failed" ? (j.resumable ? b("استئناف", "Resume") : b("إعادة المحاولة", "Retry")) : r.stale ? b("استئناف", "Resume") : b("معالجة الآن", "Process now")}</button>`);
    if (busy) acts.push(`<button type="button" class="btn btn-line sm aim-del" data-ai="kscancel" data-kid="${id}">${ic("xmark", 15)} ${b("إلغاء المعالجة", "Cancel")}</button>`);
    if (r.kind === "file") acts.push(`<button type="button" class="btn btn-line sm" data-ai="ksreplace" data-kid="${id}">${ic("upload", 15)} ${b("تحديث الملف", "Replace file")}</button>`);
    if (r.kind === "text" || r.kind === "qa") acts.push(`<button type="button" class="btn btn-line sm" data-ai="ksedit" data-kid="${id}">${ic("edit", 15)} ${b("تعديل المحتوى", "Edit content")}</button>`);
    acts.push(`<button type="button" class="btn btn-line sm" data-ai="ksmeta" data-kid="${id}">${ic("link", 15)} ${b("الربط بمحاضرة", "Link to lecture")}</button>`);
    acts.push(`<button type="button" class="btn btn-line sm aim-del" data-ai="ksdel" data-kid="${id}">${ic("trash", 15)} ${b("حذف", "Delete")}</button>`);
    const name = r.kind === "qa" ? r.question || r.title : r.title;
    const err = r.status === "failed" ? `<small class="aim-kerr" title="${esc(r.error_message || "")}">${esc(kerr(r.error_code, r.error_message))}${j.resumable ? b(" — التقدّم محفوظ", " — progress kept") : ""}</small>` : "";
    const sub = r.kind === "url" ? `<small class="aim-desc aim-url" dir="ltr">${esc(r.url || "")}</small>${r.fetched_at ? `<small class="aim-desc">${b("آخر جلب: ", "Fetched: ")}${esc(dt(r.fetched_at))}${r.http_status ? " · HTTP " + esc(r.http_status) : ""}</small>` : ""}`
      : r.file_name && r.file_name !== r.title ? `<small class="aim-desc" dir="auto">${esc(r.file_name)}</small>` : "";
    return `<tr><td><b dir="auto">${esc(name)}</b>${sub}<small class="aim-desc">${r.assistant_id ? b("خاص بالمساعد: ", "Assistant: ") + esc(r.assistant_name || "—") : b("لكل مساعدي الدورة", "Course-wide")}</small></td>
      <td><span class="aim-kind k-${esc(r.kind)}">${esc(L2(KKIND, r.kind))}</span></td>
      ${o.dlg ? "" : `<td>${esc(X.isAr() ? r.course_title_ar || r.course_title_en : r.course_title_en || r.course_title_ar)}</td>`}
      <td>${r.unit_id ? esc(lecLabel(r)) : `<span class="sy-muted">—</span>`}</td>
      <td class="sy-nowrap">${esc(dt(r.created_at))}</td><td class="sy-nowrap">${r.size_bytes != null ? fsize(r.size_bytes) : r.body_len ? N(r.body_len) + b(" حرف", " chars") : "—"}</td>
      <td>${r.page_count != null ? N(r.page_count) : "—"}</td><td>${r.status === "indexed" || r.chunk_count ? N(r.chunk_count) : "—"}</td>
      <td>${kstBadge(r)}${kprog(r)}${err}${r.status === "indexed" && KS.model && r.embedding_model && r.embedding_model !== KS.model ? `<small class="aim-warn">${b("فُهرس بنموذج آخر", "indexed with another model")}</small>` : ""}</td>
      <td>${r.approved ? `<span class="aim-appr ok">${ic("check", 14)} ${b("معتمد", "Approved")}</span>` : `<span class="aim-appr">${b("غير معتمد", "Not approved")}</span>`}${r.approval_note ? `<small class="aim-note">${esc(r.approval_note)}</small>` : ""}</td>
      <td class="sy-nowrap">${esc(dt(r.updated_at))}</td><td><div class="aim-acts">${acts.join("")}</div></td></tr>`;
  }
  function testPanel() {
    const t = KS.test, asst = KS.asst || [];
    let res = "";
    if (t.busy) res = H.loading(b("جارٍ البحث…", "Searching…"));
    else if (t.err) res = `<div class="sy-errbox" role="alert">${esc(t.err)}</div>`;
    else if (t.r) {
      const r = t.r, lat = r.latency_ms || {};
      const head2 = `<p class="sy-muted">${b("زمن الاستجابة", "Latency")}: ${N(lat.total)} ms (${b("تضمين", "embed")} ${N(lat.embed)} · ${b("بحث", "search")} ${N(lat.retrieve)}) · ${b("مقاطع مؤهلة للبحث", "Eligible chunks")}: ${N(r.eligible_chunks)} · <span dir="ltr">${esc(r.embedding_model || "")}</span>${r.other_model_chunks ? ` · <span class="aim-warn">${N(r.other_model_chunks)} ${b("مقطع مفهرس بنموذج آخر لم يُبحث فيه", "chunk(s) from another model not searched")}</span>` : ""}</p>`;
      const list = (r.results || []).length ? `<ol class="aim-res">${r.results.map((x) => `<li><div class="aim-res-h"><b>${esc(x.source_title)}</b><span class="aim-kind k-${esc(x.kind)}">${esc(L2(KKIND, x.kind))}</span>${x.page ? `<span>${b("صفحة", "Page")} ${N(x.page)}</span>` : ""}${x.lecture_title ? `<span>${b("المحاضرة", "Lecture")}: ${esc(x.lecture_title)}</span>` : ""}<span>${x.scope === "course" ? b("مصدر للدورة كلها", "Course-wide") : b("خاص بالمساعد", "Assistant-specific")}</span><span class="aim-score" dir="ltr">score ${esc(x.score)} · sim ${esc(x.similarity)}${x.vector_rank ? " · v#" + esc(x.vector_rank) : ""}${x.lexical_rank ? " · t#" + esc(x.lexical_rank) : ""}</span></div><p class="aim-snip" dir="auto">${esc(x.content)}</p></li>`).join("")}</ol>`
        : `<div class="adm-empty sm"><p>${b("لا نتائج. تأكد أن للدورة مصادر «معتمدة» و«مفهرسة» بنموذج التضمين الحالي.", "No results. Make sure the course has APPROVED, INDEXED sources for the current embedding model.")}</p></div>`;
      res = head2 + list;
    }
    return `<section class="sy-card aim-mt aim-ktest"><div class="sy-ch"><h3>${ic("search", 18)} ${b("اختبار الاسترجاع", "Test retrieval")}</h3></div>
      <p class="sy-note sm">${b("يبحث فقط في المصادر «المعتمدة» و«المفهرسة» من دورة المساعد المختار (مصادر الدورة كلها + مصادر هذا المساعد). لا يرى أي مصدر من دورة أخرى. لا يُرسل للمتعلمين شيء ولا تُولَّد إجابة؛ هذا بحث فقط (تكلفة تضمين السؤال تُسجَّل كاستخدام).", "Searches ONLY approved & indexed sources of the chosen assistant's course (course-wide + that assistant's own). Never another course. Nothing is sent to learners and no answer is generated; this is retrieval only (the question embedding is logged as usage).")}</p>
      <form id="aim-ktf" class="aim-ktf" novalidate><div class="aim-grid"><div><label for="aim-kta">${b("المساعد", "Assistant")}</label><select id="aim-kta" required>${opt("", b("اختر مساعدًا", "Choose an assistant"), t.assistant)}${asst.map((a) => opt(a.id, a.name + " — " + ctitle(a), t.assistant)).join("")}</select></div>
        <div><label for="aim-ktl">${b("عدد النتائج", "Results")}</label><select id="aim-ktl">${[5, 8, 12, 20].map((n) => opt(n, n, t.limit)).join("")}</select></div></div>
        <label for="aim-ktq">${b("سؤال تجريبي", "Test question")}</label><textarea id="aim-ktq" rows="2" maxlength="1000" dir="auto" placeholder="${b("مثال: ما هو هيكل تجزئة العمل؟", "e.g. What is a work breakdown structure?")}">${esc(t.q)}</textarea>
        <div class="aim-acts aim-mt"><button type="submit" class="btn btn-gold sm" ${t.busy ? "disabled" : ""}>${ic("search", 15)} ${b("ابحث", "Search")}</button></div></form>
      <div class="aim-ktres" aria-live="polite">${res}</div></section>`;
  }
  function paintSources() {
    const box = body(); if (!box || cur() !== "sources") return;
    let tb;
    if (KS.err && !KS.rows) tb = H.errBox(KS.err, "reload").replace(/data-sy=/g, "data-ai=");
    else if (!KS.rows) tb = H.loading();
    else if (!KS.rows.length) tb = Object.values(KS.f).some(Boolean) ? `<div class="adm-empty sm"><p>${b("لا نتائج مطابقة للتصفية.", "No results match the filters.")}</p></div>`
      : `<div class="adm-empty">${ic("book", 34)}<h3>${b("لا توجد مصادر معرفة بعد", "No knowledge sources yet")}</h3><p>${b("ارفع ملف PDF أو DOCX أو TXT أو MD، أو أضف نصًا مباشرًا أو سؤالًا وجوابًا معتمدًا، أو استورد ملفات الدروس الموجودة. بعد الفهرسة راجع المصدر ثم «اعتمده» ليستخدمه المساعد.", "Upload a PDF, DOCX, TXT or MD file, add direct text or an approved Q&A, or import existing lesson files. After indexing, review the source and APPROVE it so the assistant can use it.")}</p><p class="aim-mt"><button type="button" class="btn btn-gold sm" data-ai="ksadd">${ic("plus", 16)} ${b("إضافة مصدر", "Add source")}</button></p></div>`;
    else tb = `<div class="adm-tblw"><table class="adm-tbl aim-tbl aim-kstbl"><thead><tr><th>${b("الملف / العنوان", "File / title")}</th><th>${b("النوع", "Type")}</th><th>${b("الدورة", "Course")}</th><th>${b("المحاضرة", "Lecture")}</th><th>${b("تاريخ الرفع", "Uploaded")}</th><th>${b("الحجم", "Size")}</th><th>${b("الصفحات", "Pages")}</th><th>${b("المقاطع", "Chunks")}</th><th>${b("حالة المعالجة", "Processing")}</th><th>${b("الاعتماد", "Approval")}</th><th>${b("آخر تحديث", "Updated")}</th><th><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${KS.rows.map(ksRow).join("")}</tbody></table></div>
      ${KS.next ? `<p class="aim-more"><button type="button" class="btn btn-line sm" data-ai="ksmore" ${KS.loading ? "disabled" : ""}>${b("تحميل المزيد", "Load more")}</button></p>` : ""}
      ${KS.err ? `<p class="adm-err" role="alert">${esc(KS.err)}</p>` : ""}`;
    const keep = document.activeElement && document.activeElement.id === "aim-kq", pos = keep ? document.activeElement.selectionStart : 0;
    const keepT = document.activeElement && document.activeElement.id === "aim-ktq" ? document.activeElement.value : null;
    if (box.querySelector(".aim-ktf")) { KS.test.q = (box.querySelector("#aim-ktq") || {}).value || KS.test.q; KS.test.assistant = (box.querySelector("#aim-kta") || {}).value || KS.test.assistant; }
    box.innerHTML = `<div class="adm-list">${ksStatsHtml()}${ksTools()}${tb}</div>${testPanel()}`;
    if (keep) { const i = box.querySelector("#aim-kq"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (z) { /* ignore */ } } }
    if (keepT != null) { const i = box.querySelector("#aim-ktq"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }

  /* معالجة عبر الخادم: النتيجة تظهر بالاستطلاع (polling) */
  async function kbEdge(payload) {
    try { return await H.edge("ai-process-source", payload); }
    catch (e) { if (e && e.http === 404 && !/source not found|assistant not found/.test(String(e.message))) throw new Error(b("دالة المعالجة غير منشورة على الخادم.", "The processing function is not deployed.")); throw e; }
  }
  async function startProcess(id, action) {
    try {
      const r = await kbEdge({ action: action || "process", source_id: id });
      if (r && r.ok === false) X.toast(kerr(r.error_code, r.message), true);
      else X.toast(r && r.resumed ? b("استُؤنفت المعالجة من حيث توقفت.", "Processing resumed where it stopped.") : b("بدأت المعالجة؛ تتحدّث الحالة تلقائيًا.", "Processing started; the status refreshes automatically."));
    } catch (e) { X.toast(errMsg(e), true); }
    kickPoll(); ksRefresh();
  }
  const cleanup = () => { kbEdge({ action: "cleanup" }).catch(() => { /* retried by the next delete */ }); };
  /* ملف كبير (> 10 MiB): تقدير الصفحات والمقاطع ورموز التضمين قبل البدء ثم تأكيد */
  async function estimateConfirm(id, title) {
    let r; try { r = await kbEdge({ action: "estimate", source_id: id }); } catch (e) { X.toast(errMsg(e), true); return false; }
    if (!r || r.ok === false) { if (r && r.error_code !== "not_estimable") { X.toast(kerr(r.error_code, r.message), true); return false; } return true; }
    const bu = r.budget || {}, over = r.est_tokens > Number(bu.remaining), overSrc = r.est_tokens > Number(bu.max_tokens_per_source);
    const rows = [[b("الحجم", "Size"), fsize(r.size_bytes)], [b("الصفحات", "Pages"), r.pages == null ? "—" : N(r.pages)], [b("المقاطع المتوقعة", "Expected chunks"), (r.exact ? "" : "≈ ") + N(r.est_chunks)],
      [b("رموز التضمين التقريبية", "Approx. embedding tokens"), "≈ " + N(r.est_tokens)], [b("المتبقي من ميزانيتك اليومية", "Your remaining daily budget"), N(bu.remaining) + " / " + N(bu.daily_limit)]];
    return X.confirmDlg(b("معالجة ملف كبير؟", "Process a large file?"),
      `<p>${esc(title || "")}</p><dl class="sy-kv sm">${rows.map((x) => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join("")}</dl>
       <p class="hint">${b("تُعالَج على دفعات (صفحات PDF أو مقاطع) ويظهر التقدّم في الجدول. لا يُستخدم أي جزء قبل انتهاء الفهرسة كاملة ثم اعتمادك.", "It is processed in batches (PDF pages or chunks) with progress in the table. Nothing is used before the whole index is built and you approve it.")}</p>
       ${over || overSrc ? `<p class="adm-err" role="alert">${over ? b("التقدير أكبر من ميزانيتك اليومية المتبقية: ستتوقف المعالجة عند نفادها وتُستأنف لاحقًا.", "The estimate exceeds your remaining daily budget: processing pauses when it runs out and resumes later.") : ""} ${overSrc ? b("التقدير أكبر من حد المصدر الواحد؛ قسّم الملف أو ارفع الحد في الإعدادات.", "The estimate exceeds the per-source budget; split the file or raise the limit in AI Settings.") : ""}</p>` : ""}`,
      b("ابدأ المعالجة", "Start processing"), false);
  }
  async function processAction(r) {
    const resumable = r.last_job && r.last_job.resumable;
    if ((r.kind === "file" || r.kind === "lesson_file") && r.size_bytes > BIGF && !resumable && r.status !== "indexed") { if (!(await estimateConfirm(r.id, r.title))) return; }
    return startProcess(r.id, r.status === "indexed" ? "reindex" : "process");
  }
  async function cancelProcessing(r) {
    if (!(await X.confirmDlg(b("إلغاء المعالجة؟", "Cancel processing?"), esc(b("تتوقف معالجة «" + r.title + "» ويُحذف ما جُهّز منها. لا يتأثر أي فهرس سابق إلا أنه لا يُستخدم حتى تعيد المعالجة.", "Processing of “" + r.title + "” stops and its prepared batches are discarded. A previous index is kept but not used until you process again.")), b("إلغاء المعالجة", "Cancel processing"), true))) return;
    try { await rpc("ai_source_cancel_processing", { p_id: r.id }); X.toast(b("أُلغيت المعالجة.", "Processing cancelled.")); } catch (x) { X.toast(errMsg(x), true); }
    ksRefresh();
  }
  /* إجراءات صف المصدر (مشتركة بين الصفحة وتبويب المساعد) */
  function ksAction(a, ks) {
    if (a === "ksdet") return detailsDialog(ks.id);
    if (a === "ksapprove") return approveAction(ks, true);
    if (a === "ksunapprove") return approveAction(ks, false);
    if (a === "ksreindex") return X.confirmDlg(ks.kind === "url" ? b("تحديث الرابط؟", "Refresh link?") : b("إعادة الفهرسة؟", "Re-index?"), esc(ks.kind === "url"
        ? b("تُجلب الصفحة من جديد وتُفهرس. لا يُستخدم أثناء ذلك؛ وإن تغيّر المحتوى يُسحب الاعتماد.", "The page is fetched again and re-indexed. It is not used meanwhile; if the content changed, approval is withdrawn.")
        : b("يُعاد استخراج «" + ks.title + "» وفهرسته. لا يُستخدم أثناء ذلك؛ وإن تغيّر المحتوى يُسحب الاعتماد.", "“" + ks.title + "” is extracted and indexed again. It is not used meanwhile; if the content changed, approval is withdrawn.")),
      ks.kind === "url" ? b("تحديث", "Refresh") : b("إعادة الفهرسة", "Re-index"), false).then((ok) => { if (ok) startProcess(ks.id, "reindex"); });
    if (a === "ksprocess") return processAction(ks);
    if (a === "kscancel") return cancelProcessing(ks);
    if (a === "ksreplace") return replaceDialog(ks);
    if (a === "ksedit") return editContentDialog(ks);
    if (a === "ksmeta") return metaDialog(ks);
    if (a === "ksdel") return deleteSource(ks);
  }

  /* ---------- نماذج الإضافة / التعديل ---------- */
  function scopeOpts(course, cur2) {
    const as = (KS.asst || []).filter((a) => a.course_id === course);
    return opt("", b("كل مساعدي الدورة (مصدر للدورة)", "All assistants of the course (course-wide)"), cur2 || "") + as.map((a) => opt(a.id, b("خاص بـ: ", "Only: ") + a.name + " (" + L2(ST, a.status) + ")", cur2 || "")).join("");
  }
  function lectureOpts(mat, unit, idx) {
    const curk = unit ? unit + "|" + idx : "";
    const units = (mat && mat.units) || [], lecs = (mat && mat.lectures) || [];
    return opt("", b("بدون محاضرة محددة", "No specific lecture"), curk) + units.map((u) => `<optgroup label="${esc(u.title || u.unit_id)}">${lecs.filter((l) => l.unit_id === u.unit_id).map((l) => opt(l.unit_id + "|" + l.lesson_idx, l.title || "#" + l.lesson_idx, curk)).join("")}</optgroup>`).join("");
  }
  const lecVal = (v) => { if (!v) return [null, null]; const i = v.lastIndexOf("|"); return [v.slice(0, i), Number(v.slice(i + 1))]; };

  async function addDialog() {
    try { await Promise.all([loadCourses(), loadAssistantsLite()]); } catch (e) { X.toast(errMsg(e), true); return; }
    const courses = (S.courses || []).filter((c) => !c.archived_at), c0 = KS.f.course && courses.some((c) => c.id === KS.f.course) ? KS.f.course : "";
    let mode = "file", mat = null;
    const d = H.wide(X.dialog(`<form class="adm-dlgf aim-dlg" id="aim-kaf" novalidate><h3>${b("إضافة مصدر معرفة", "Add a knowledge source")}</h3>
      <div class="aim-modes" role="tablist" aria-label="${b("نوع المصدر", "Source type")}">${[["file", "upload", "رفع ملف", "Upload file"], ["text", "doc", "نص مباشر", "Direct text"], ["qa", "help", "سؤال وجواب معتمد", "Approved Q&A"], ["url", "link", "رابط صفحة", "Web link"]].map((m) => `<button type="button" role="tab" class="aim-chip ${m[0] === "file" ? "on" : ""}" aria-selected="${m[0] === "file"}" data-mode="${m[0]}">${ic(m[1], 15)} ${b(m[2], m[3])}</button>`).join("")}</div>
      <div class="adm-2c"><div><label for="aim-kc">${b("الدورة", "Course")} *</label><select id="aim-kc" required>${opt("", b("اختر الدورة", "Choose a course"), c0)}${courses.map((c) => opt(c.id, ctitleOf(c) + " (" + c.id + ")", c0)).join("")}</select></div>
        <div><label for="aim-ka">${b("النطاق", "Scope")}</label><select id="aim-ka">${scopeOpts(c0, "")}</select></div></div>
      <div class="adm-2c"><div><label for="aim-kl">${b("المحاضرة (اختياري)", "Lecture (optional)")}</label><select id="aim-kl">${lectureOpts(null)}</select></div>
        <div><label for="aim-kt">${b("العنوان", "Title")}</label><input id="aim-kt" type="text" maxlength="200" placeholder="${b("يُستخدم اسم الملف إن تُرك فارغًا", "File name is used when empty")}"></div></div>
      <div data-pane="file"><label for="aim-kf">${b("الملف", "File")} *</label><input id="aim-kf" type="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown">
        <p class="hint">${b("PDF أو DOCX أو TXT أو MD حتى 50 ميغابايت (الأكبر من 10 ميغابايت يُقدَّر حجمه ويُطلب تأكيدك قبل المعالجة). ملفات PDF الممسوحة ضوئيًا (صور) لا تُقرأ: لا يوجد OCR. النص العربي داخل PDF قد يُستخرج بترتيب غير سليم في بعض الملفات؛ راجع «التفاصيل» قبل الاعتماد.", "PDF, DOCX, TXT or MD up to 50 MiB (files over 10 MiB are estimated and need your confirmation before processing). Scanned (image) PDFs cannot be read: no OCR. Arabic text inside some PDFs may be extracted out of order; check “Details” before approving.")}</p></div>
      <div data-pane="text" hidden><label for="aim-kx">${b("النص", "Text")} *</label><textarea id="aim-kx" rows="8" maxlength="200000" dir="auto"></textarea><p class="hint" id="aim-kxc"></p></div>
      <div data-pane="url" hidden><label for="aim-ku">${b("الرابط", "Link")} *</label><input id="aim-ku" type="url" dir="ltr" maxlength="2048" inputmode="url" placeholder="https://example.com/article">
        <p class="hint">${b("صفحة عامة عبر http أو https (HTML أو نص أو Markdown أو PDF حتى 5 ميغابايت). يجلبها الخادم مرة واحدة ويحفظ نسخة منها، ويمكن «تحديث الرابط» لاحقًا. لا تُدعم الصفحات التي تُبنى بجافاسكربت أو تتطلب تسجيل دخول، ولا صفحات الفيديو (مثل YouTube)، ولا العناوين الداخلية.", "A public page over http or https (HTML, text, Markdown or PDF up to 5 MB). The server fetches it once and stores a copy; use “Refresh link” later. Pages built by JavaScript, login-protected pages, video pages (e.g. YouTube) and internal addresses are not supported.")}</p></div>
      <div data-pane="qa" hidden><label for="aim-kqq">${b("السؤال", "Question")} *</label><textarea id="aim-kqq" rows="2" maxlength="2000" dir="auto"></textarea>
        <label for="aim-kqa">${b("الإجابة المعتمدة", "Approved answer")} *</label><textarea id="aim-kqa" rows="5" maxlength="20000" dir="auto"></textarea></div>
      <p class="hint">${b("بعد الحفظ يُعالَج المصدر تلقائيًا، ثم يجب «اعتماده» ليستخدمه المساعد.", "After saving, the source is processed automatically; it must then be APPROVED before the assistant uses it.")}</p>
      <div class="aim-prog" hidden><progress></progress> <span></span></div>
      <p class="adm-err" role="alert" id="aim-kErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ ومعالجة", "Save & process")}</button></div></form>`));
    const $ = (q) => d.querySelector(q), er = $("#aim-kErr");
    $("[data-close]").onclick = () => d.close();
    d.querySelectorAll("[data-mode]").forEach((btn) => { btn.onclick = () => { mode = btn.dataset.mode; d.querySelectorAll("[data-mode]").forEach((x) => { const on = x === btn; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); }); d.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== mode; }); }; });
    const loadMat = async () => { const c = $("#aim-kc").value; $("#aim-ka").innerHTML = scopeOpts(c, ""); mat = null; $("#aim-kl").innerHTML = lectureOpts(null); if (!c) return; try { mat = await loadMaterial(c); if ($("#aim-kc").value === c) $("#aim-kl").innerHTML = lectureOpts(mat); } catch (e) { er.textContent = errMsg(e); } };
    $("#aim-kc").onchange = loadMat; if (c0) loadMat();
    const cnt = () => { $("#aim-kxc").textContent = N($("#aim-kx").value.length) + " / 200,000"; }; $("#aim-kx").oninput = cnt; cnt();
    $("#aim-kaf").onsubmit = async (e) => {
      e.preventDefault(); er.textContent = "";
      const course = $("#aim-kc").value, assistant = $("#aim-ka").value || null, [unit, lesson] = lecVal($("#aim-kl").value), title = $("#aim-kt").value.trim(), btn = $("[type=submit]");
      if (!course) { er.textContent = b("اختر الدورة.", "Choose a course."); $("#aim-kc").focus(); return; }
      const prog = $(".aim-prog"), say = (t) => { prog.hidden = false; prog.querySelector("span").textContent = t; };
      let src = null, path = null;
      btn.disabled = true;
      try {
        if (mode === "file") {
          const f = $("#aim-kf").files && $("#aim-kf").files[0];
          if (!f) throw new Error(b("اختر ملفًا.", "Choose a file."));
          const ext = (f.name.split(".").pop() || "").toLowerCase();
          if (!MIMES[ext]) throw new Error(b("نوع غير مدعوم: PDF أو DOCX أو TXT أو MD فقط.", "Unsupported type: PDF, DOCX, TXT or MD only."));
          if (f.size > MAXF) throw new Error(b("الملف أكبر من 50 ميغابايت.", "The file is larger than 50 MiB."));
          if (!f.size) throw new Error(b("الملف فارغ.", "The file is empty."));
          path = course + "/" + crypto.randomUUID() + "/file." + ext;
          say(b("جارٍ رفع الملف…", "Uploading the file…"));
          const up = await X.db.storage.from("ai-knowledge").upload(path, f, { contentType: MIMES[ext], upsert: false, cacheControl: "3600" });
          if (up.error) { path = null; throw new Error(b("تعذّر رفع الملف: ", "Upload failed: ") + (up.error.message || "")); }
          say(b("جارٍ التسجيل…", "Registering…"));
          src = await rpc("ai_source_register_file", { p_course: course, p_assistant: assistant, p_unit_id: unit, p_lesson_idx: lesson, p_title: title || null, p_storage_path: path, p_file_name: f.name, p_mime: MIMES[ext], p_size: f.size });
        } else if (mode === "text") {
          const t = $("#aim-kx").value.trim();
          if (!title) throw new Error(b("العنوان مطلوب للنص المباشر.", "A title is required for direct text."));
          if (t.length < 20) throw new Error(b("النص قصير جدًا (20 حرفًا على الأقل).", "The text is too short (at least 20 characters)."));
          src = await rpc("ai_source_create_text", { p_course: course, p_assistant: assistant, p_unit_id: unit, p_lesson_idx: lesson, p_title: title, p_content: t });
        } else if (mode === "url") {
          const u = $("#aim-ku").value.trim();
          if (!/^https?:\/\/\S+$/i.test(u) || u.length > 2048) throw new Error(b("أدخل رابطًا صحيحًا يبدأ بـ http:// أو https://.", "Enter a valid link starting with http:// or https://."));
          src = await rpc("ai_source_create_url", { p_course: course, p_assistant: assistant, p_unit_id: unit, p_lesson_idx: lesson, p_title: title || null, p_url: u });
        } else {
          const q = $("#aim-kqq").value.trim(), a = $("#aim-kqa").value.trim();
          if (q.length < 3 || !a) throw new Error(b("أدخل السؤال والإجابة.", "Enter the question and the answer."));
          src = await rpc("ai_source_create_qa", { p_course: course, p_assistant: assistant, p_unit_id: unit, p_lesson_idx: lesson, p_question: q, p_answer: a, p_title: title || null });
        }
      } catch (x) {
        if (path) { try { await X.db.storage.from("ai-knowledge").remove([path]); } catch (z) { /* best effort */ } }
        prog.hidden = true; er.textContent = errMsg(x); btn.disabled = false; return;
      }
      d.close(); X.toast(b("حُفظ المصدر.", "Source saved."));
      KS.mat = {};
      if (!src || !src.id) return loadSources(true);
      /* ملف كبير: تقدير ثم تأكيد؛ إن رفض المدير يبقى المصدر «بانتظار المعالجة» ويمكن بدؤه لاحقًا */
      if (mode === "file" && Number(src.size_bytes) > BIGF) { if (await estimateConfirm(src.id, src.title)) startProcess(src.id, "process"); else ksRefresh(); return; }
      startProcess(src.id, "process");
    };
  }

  /* ---------- استيراد محتوى الدورة (بنك الأسئلة والبطاقات والخرائط والدروس) كمصادر معرفة نصية ---------- */
  const CKEY = "[محتوى الدورة] ";
  const plainTx = (h) => String(h || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const LET = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"];
  function optsTx(options, correct) {
    if (Array.isArray(options)) { const ok = new Set(Array.isArray(correct) ? correct : []); return options.map((o, k) => (LET[k] || k + 1) + ") " + o + (ok.has(k) ? "  ✓ الإجابة الصحيحة" : "")).join("\n"); }
    return options ? "الخيارات والإجابة: " + JSON.stringify({ options, correct }) : "";
  }
  function qTx(q, i) {
    let t = i + ". سؤال: " + q.stem + "\n" + optsTx(q.options, q.correct);
    if (q.explanation) t += "\nالشرح: " + q.explanation;
    if (q.stem_en) t += "\nEnglish: " + q.stem_en + (Array.isArray(q.options_en) ? "\n" + optsTx(q.options_en, q.correct) : "") + (q.explanation_en ? "\nExplanation: " + q.explanation_en : "");
    return t;
  }
  function mapTx(m) {
    const walk = (items, d) => (items || []).map((it) => "  ".repeat(d) + "- " + (it.ar || "") + (it.en ? " (" + it.en + ")" : "") + "\n" + walk(it.items, d + 1)).join("");
    const c = (m && m.center) || {};
    return (c.ar || "") + (c.en ? " / " + c.en : "") + (c.sub_ar ? " — " + c.sub_ar : "") + "\n" + ((m && m.branches) || []).map((br) => (br.n ? br.n + " " : "") + (br.ar || "") + (br.en ? " (" + br.en + ")" : "") + "\n" + walk(br.items, 1)).join("");
  }
  async function courseDocs(course) {
    const db = X.db, sel = async (q) => { const r = await q; if (r.error) throw r.error; return r.data || []; };
    const pcs = await sel(db.from("program_courses").select("course_id,sort").eq("program_id", course).order("sort"));
    const uids = pcs.map((p) => p.course_id);
    const [units, res, les, lc, qb] = await Promise.all([
      sel(db.from("course_units").select("course_id,title").in("course_id", uids)),
      sel(db.from("unit_resources").select("unit_id,kind,title,cards,map,status").in("unit_id", uids).in("kind", ["flashcards", "mindmap"])),
      sel(db.from("lesson_outline").select("course_id,lesson_idx,title,sort").in("course_id", uids).order("sort")),
      sel(db.from("lesson_content").select("course_id,lesson_idx,html,notes").in("course_id", uids)),
      sel(db.from("qb_questions").select("qtype,stem,options,correct,explanation,domain,stem_en,options_en,explanation_en").eq("course_id", course).eq("status", "active").order("created_at")),
    ]);
    const tt = (u) => (units.find((x) => x.course_id === u) || {}).title || u, docs = [];
    const byDom = {}; qb.forEach((q) => { (byDom[q.domain || "غير مصنف"] = byDom[q.domain || "غير مصنف"] || []).push(q); });
    Object.keys(byDom).forEach((dm) => {
      let part = 1, buf = "", n = 0, i = 0;
      const flush = () => { if (buf.trim().length >= 20) docs.push({ title: CKEY + "أسئلة البنك — " + dm + (part > 1 || n < byDom[dm].length ? " (" + part + ")" : ""), unit: null, body: "بنك أسئلة مجال: " + dm + "\n\n" + buf }); part++; buf = ""; };
      byDom[dm].forEach((q) => { const t = qTx(q, ++i) + "\n\n"; if (buf.length + t.length > 150000) flush(); buf += t; n++; });
      flush();
    });
    uids.forEach((u) => {
      const t = tt(u);
      res.filter((r) => r.unit_id === u && r.kind === "flashcards" && r.status !== "draft").forEach((r) => {
        const body = "البطاقات التعليمية لوحدة: " + t + "\n\n" + (r.cards || []).map((c) => "س: " + c.q + "\nج: " + c.a).join("\n\n");
        if (body.length >= 40) docs.push({ title: CKEY + "بطاقات — " + t, unit: u, body });
      });
      res.filter((r) => r.unit_id === u && r.kind === "mindmap" && r.status !== "draft").forEach((r) => {
        const body = "الخريطة الذهنية لوحدة: " + t + "\n\n" + mapTx(r.map);
        if (body.length >= 40) docs.push({ title: CKEY + "خريطة ذهنية — " + t, unit: u, body });
      });
      const ls = les.filter((l) => l.course_id === u);
      if (ls.length) {
        const body = "دروس وحدة: " + t + "\n\n" + ls.map((l, k) => { const c = lc.find((x) => x.course_id === u && x.lesson_idx === l.lesson_idx) || {}, tx = plainTx(c.html) + (c.notes ? " " + plainTx(c.notes) : ""); return (k + 1) + ". " + l.title + (tx ? " — " + tx : ""); }).join("\n");
        docs.push({ title: CKEY + "دروس — " + t, unit: u, body });
      }
    });
    return docs;
  }
  async function courseContentDialog() {
    try { await Promise.all([loadCourses(), loadAssistantsLite()]); } catch (e) { X.toast(errMsg(e), true); return; }
    const courses = (S.courses || []).filter((c) => !c.archived_at), c0 = KS.f.course || "";
    const d = H.wide(X.dialog(`<form class="adm-dlgf aim-dlg" id="aim-kcf" novalidate><h3>${b("استيراد محتوى الدورة للمساعد", "Import course content for the assistant")}</h3>
      <p class="hint">${b("يحوّل بنك الأسئلة (بالإجابات والشروح) والبطاقات التعليمية والخرائط الذهنية وهيكل الدروس إلى مصادر نصية لكل مساعدي الدورة، ثم يعالجها ويفهرسها. إعادة التشغيل تحدّث المصادر نفسها دون تكرار.", "Turns the question bank (with answers and explanations), flashcards, mind maps and lesson outline into text sources for all assistants of the course, then processes and indexes them. Running again updates the same sources without duplicates.")}</p>
      <label for="aim-kcc">${b("الدورة", "Course")} *</label><select id="aim-kcc">${opt("", b("اختر الدورة", "Choose a course"), c0)}${courses.map((c) => opt(c.id, ctitleOf(c) + " (" + c.id + ")", c0)).join("")}</select>
      <label class="aim-chk"><input type="checkbox" id="aim-kca" checked> ${b("اعتماد المصادر تلقائيًا بعد فهرستها (محتوى المنصة نفسه)", "Approve the sources automatically once indexed (platform's own content)")}</label>
      <div class="aim-prog" hidden><progress></progress> <span></span></div>
      <p class="adm-err" role="alert" id="aim-kcErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm">${ic("import", 15)} ${b("استيراد ومعالجة", "Import & process")}</button></div></form>`));
    const $ = (q) => d.querySelector(q), er = $("#aim-kcErr"), prog = $(".aim-prog"), say = (t) => { prog.hidden = false; prog.querySelector("span").textContent = t; };
    $("[data-close]").onclick = () => d.close();
    $("#aim-kcf").onsubmit = async (e) => {
      e.preventDefault(); er.textContent = ""; const course = $("#aim-kcc").value, btn = $("[type=submit]");
      if (!course) { er.textContent = b("اختر الدورة.", "Choose a course."); return; }
      btn.disabled = true;
      try {
        say(b("جارٍ تجهيز المحتوى…", "Preparing the content…"));
        const docs = await courseDocs(course);
        if (!docs.length) throw new Error(b("لا يوجد محتوى لاستيراده.", "There is nothing to import."));
        const ex = await rpc("ai_sources_list", { p_course: course, p_assistant: null, p_scope: "course_wide", p_status: null, p_approved: null, p_q: CKEY.trim(), p_limit: 100, p_before_at: null, p_before_id: null });
        const have = {}; ((ex && ex.rows) || []).forEach((r) => { if (r.kind === "text") have[r.title] = r; });
        const todo = []; let made = 0, upd = 0, same = 0;
        for (let i = 0; i < docs.length; i++) {
          const o = docs[i], r = have[o.title]; say(b("جارٍ الحفظ ", "Saving ") + (i + 1) + " / " + docs.length);
          if (r) {
            const s = await rpc("ai_source_update_content", { p_id: r.id, p: { content: o.body } });
            if (s && s.status && s.status !== "indexed") { todo.push(r.id); upd++; } else same++;
          } else { const s = await rpc("ai_source_create_text", { p_course: course, p_assistant: null, p_unit_id: o.unit, p_lesson_idx: null, p_title: o.title, p_content: o.body }); if (s && s.id) { todo.push(s.id); made++; } }
        }
        for (let i = 0; i < todo.length; i++) { say(b("جارٍ المعالجة ", "Processing ") + (i + 1) + " / " + todo.length); const r = await kbEdge({ action: "process", source_id: todo[i] }); if (r && r.ok === false) throw new Error(kerr(r.error_code, r.message) + b(" — المتبقي يُعالَج من «معالجة الآن».", " — the rest can be processed with “Process now”.")); }
        kickPoll();
        if ($("#aim-kca").checked) {
          const t0 = Date.now(); let left = 1;
          while (left && Date.now() - t0 < 12 * 60000) {
            await new Promise((r) => setTimeout(r, 5000));
            const l = await rpc("ai_sources_list", { p_course: course, p_assistant: null, p_scope: "course_wide", p_status: null, p_approved: null, p_q: CKEY.trim(), p_limit: 100, p_before_at: null, p_before_id: null });
            const mine = ((l && l.rows) || []).filter((r) => r.kind === "text" && r.title.indexOf(CKEY) === 0);
            for (const r of mine) if (r.status === "indexed" && !r.approved) await rpc("ai_source_set_approved", { p_id: r.id, p_approved: true, p_note: "محتوى المنصة (استيراد تلقائي)" });
            left = mine.filter((r) => !(r.status === "indexed" || r.status === "failed") || (r.status === "indexed" && !r.approved)).length;
            say(b("بانتظار الفهرسة والاعتماد: ", "Waiting for indexing/approval: ") + left);
          }
        }
        d.close(); X.toast(b("تم: أُنشئ " + made + "، حُدِّث " + upd + "، دون تغيير " + same + ".", "Done: " + made + " created, " + upd + " updated, " + same + " unchanged."));
        loadSources(true);
      } catch (x) { prog.hidden = true; er.textContent = errMsg(x); btn.disabled = false; loadSources(true); }
    };
  }

  async function importDialog() {
    try { await Promise.all([loadCourses(), loadAssistantsLite()]); } catch (e) { X.toast(errMsg(e), true); return; }
    const courses = (S.courses || []).filter((c) => !c.archived_at), c0 = KS.f.course || "";
    const d = H.wide(X.dialog(`<form class="adm-dlgf aim-dlg" id="aim-kif" novalidate><h3>${b("استيراد من ملفات الدروس", "Import from lesson files")}</h3>
      <p class="hint">${b("يُستورد مرجع للملف الموجود (لا يُنسخ ولا يُحذف ملف الدرس). المدعوم: PDF وDOCX وTXT وMD حتى 50 ميغابايت.", "A reference to the existing file is imported (the lesson file is never copied or deleted). Supported: PDF, DOCX, TXT, MD up to 50 MiB.")}</p>
      <div class="adm-2c"><div><label for="aim-kic">${b("الدورة", "Course")} *</label><select id="aim-kic">${opt("", b("اختر الدورة", "Choose a course"), c0)}${courses.map((c) => opt(c.id, ctitleOf(c) + " (" + c.id + ")", c0)).join("")}</select></div>
        <div><label for="aim-kia">${b("النطاق", "Scope")}</label><select id="aim-kia">${scopeOpts(c0, "")}</select></div></div>
      <div id="aim-kil" class="aim-flist"></div>
      <p class="adm-err" role="alert" id="aim-kiErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm">${ic("import", 15)} ${b("استيراد المحدد", "Import selected")}</button></div></form>`));
    const $ = (q) => d.querySelector(q), er = $("#aim-kiErr");
    $("[data-close]").onclick = () => d.close();
    let mat = null;
    const paint = () => {
      const box = $("#aim-kil"), sc = $("#aim-kia").value || null;
      if (!$("#aim-kic").value) { box.innerHTML = `<p class="sy-muted">${b("اختر دورة لعرض ملفات دروسها.", "Choose a course to list its lesson files.")}</p>`; return; }
      if (!mat) { box.innerHTML = H.loading(); return; }
      const files = mat.files || [];
      if (!files.length) { box.innerHTML = `<div class="adm-empty sm"><p>${b("لا توجد ملفات مرفقة بدروس هذه الدورة.", "No files are attached to this course's lessons.")}</p></div>`; return; }
      box.innerHTML = `<ul class="aim-files">${files.map((f) => { const done = (f.imported || []).some((x) => (x.assistant_id || null) === sc); const dis = !f.supported || done;
        return `<li class="${dis ? "dis" : ""}"><label><input type="checkbox" value="${esc(f.id)}" ${dis ? "disabled" : ""}> <b dir="auto">${esc(f.file_name)}</b> <small>${esc(f.lecture_title || "")} · ${fsize(f.size_bytes)}</small>${!f.supported ? ` <em class="aim-warn">${b("غير مدعوم", "unsupported")}</em>` : ""}${done ? ` <em class="aim-ok">${b("مستورد لهذا النطاق", "already imported for this scope")}</em>` : (f.imported || []).length ? ` <em class="sy-muted">${b("مستورد لنطاق آخر", "imported for another scope")}</em>` : ""}</label></li>`; }).join("")}</ul>`;
    };
    const load = async () => { const c = $("#aim-kic").value; $("#aim-kia").innerHTML = scopeOpts(c, ""); mat = null; paint(); if (!c) return; try { KS.mat[c] = null; mat = await loadMaterial(c); paint(); } catch (e) { er.textContent = errMsg(e); } };
    $("#aim-kic").onchange = load; $("#aim-kia").onchange = paint; if (c0) load(); else paint();
    $("#aim-kif").onsubmit = async (e) => {
      e.preventDefault(); er.textContent = "";
      const ids = [...d.querySelectorAll("#aim-kil input:checked")].map((x) => x.value), course = $("#aim-kic").value, sc = $("#aim-kia").value || null, btn = $("[type=submit]");
      if (!ids.length) { er.textContent = b("اختر ملفًا واحدًا على الأقل.", "Select at least one file."); return; }
      btn.disabled = true; let ok = 0; const fails = [], made = [];
      for (const id of ids) { try { const s = await rpc("ai_source_import_lesson_file", { p_lesson_file_id: id, p_course: course, p_assistant: sc, p_title: null }); ok++; made.push(s.id); } catch (x) { fails.push(errMsg(x)); } }
      d.close(); KS.mat = {};
      X.toast(b("استُورد " + ok + " ملف", ok + " file(s) imported") + (fails.length ? b("؛ فشل " + fails.length + ": ", "; " + fails.length + " failed: ") + fails[0] : ""), !!fails.length);
      for (const id of made) { try { const r = await kbEdge({ action: "process", source_id: id }); if (r && r.ok === false) { X.toast(kerr(r.error_code, r.message) + b(" — المتبقي بانتظار «معالجة الآن».", " — the rest stay pending (“Process now”)."), true); break; } } catch (x) { X.toast(errMsg(x), true); break; } }
      kickPoll(); loadSources(true);
    };
  }

  async function detailsDialog(id) {
    let s; try { s = await rpc("ai_source_get", { p_id: id }); } catch (e) { X.toast(errMsg(e), true); return; }
    const row = (k, v) => (v == null || v === "" ? "" : `<div><dt>${k}</dt><dd>${v}</dd></div>`);
    const jobs = (s.jobs || []).map((j) => `<tr><td>${esc({ process: b("معالجة", "Process"), reindex: b("إعادة فهرسة", "Re-index"), delete: b("حذف ملف", "Delete file") }[j.action] || j.action)}</td><td>${esc({ queued: b("بالانتظار", "Queued"), running: b("قيد التنفيذ", "Running"), done: b("تم", "Done"), failed: b("فشل", "Failed") }[j.status] || j.status)}</td><td>${N(j.attempts)}</td><td class="sy-nowrap">${esc(dt(j.created_at))}</td><td class="sy-nowrap">${j.finished_at ? esc(dt(j.finished_at)) : "—"}</td><td dir="auto">${esc(j.error || "")}</td></tr>`).join("");
    const prev = (s.preview || []).map((p) => `<li><small class="sy-muted">#${N(p.ordinal + 1)}${p.page ? " · " + b("صفحة ", "page ") + N(p.page) : ""} · ~${N(p.tokens)} tokens</small><p class="aim-snip" dir="auto">${esc(p.content)}${p.content.length >= 600 ? "…" : ""}</p></li>`).join("");
    const d = H.wide(X.dialog(`<div class="adm-dlgf aim-dlg"><h3>${esc(s.title)} ${kstBadge(s)}</h3>
      <dl class="sy-kv sm">${row(b("النوع", "Type"), esc(L2(KKIND, s.kind)))}${row(b("الدورة", "Course"), esc(X.isAr() ? s.course_title_ar || s.course_title_en : s.course_title_en || s.course_title_ar))}
      ${row(b("النطاق", "Scope"), s.assistant_id ? b("خاص بالمساعد: ", "Assistant: ") + esc(s.assistant_name || "—") : b("لكل مساعدي الدورة", "Course-wide"))}${row(b("المحاضرة", "Lecture"), s.unit_id ? esc(lecLabel(s)) : "—")}
      ${row(b("اسم الملف", "File name"), s.file_name ? `<span dir="auto">${esc(s.file_name)}</span>` : "")}${row(b("الحجم", "Size"), s.size_bytes != null ? fsize(s.size_bytes) : "")}${row(b("الصفحات", "Pages"), s.page_count != null ? N(s.page_count) : "")}
      ${row(b("الأحرف المستخرجة", "Extracted characters"), s.char_count != null ? N(s.char_count) : "")}${row(b("المقاطع", "Chunks"), N(s.chunk_count))}
      ${row(b("نموذج التضمين", "Embedding model"), s.embedding_model ? `<span dir="ltr">${esc(s.embedding_model)}</span>${s.current_embedding_model && s.embedding_model !== s.current_embedding_model ? ` <span class="aim-warn">${b("يختلف عن النموذج الحالي؛ أعد الفهرسة", "differs from the current model; re-index")}</span>` : ""}` : "")}
      ${row(b("آخر فهرسة", "Last indexed"), s.indexed_at ? esc(dt(s.indexed_at)) : "")}${row(b("الاعتماد", "Approval"), s.approved ? b("معتمد", "Approved") + (s.approved_at ? " · " + esc(dt(s.approved_at)) : "") : b("غير معتمد", "Not approved"))}${row(b("ملاحظة الاعتماد", "Approval note"), s.approval_note ? esc(s.approval_note) : "")}
      ${row(b("بصمة المحتوى", "Content hash"), s.content_hash ? `<span dir="ltr" class="aim-mask">${esc(s.content_hash.slice(0, 16))}…</span>` : "")}
      ${s.status === "failed" ? row(b("سبب الفشل", "Failure reason"), `<span class="aim-kerr">${esc(kerr(s.error_code, s.error_message))}</span>${s.error_message ? `<small class="sy-muted" dir="ltr"> — ${esc(s.error_code || "")}: ${esc(s.error_message)}</small>` : ""}`) : ""}</dl>
      ${s.kind === "qa" ? `<h4 class="sy-h4">${b("السؤال والإجابة", "Question and answer")}</h4><p class="aim-snip" dir="auto"><b>${esc(s.question)}</b>\n${esc(s.answer)}</p>` : ""}
      <h4 class="sy-h4">${b("معاينة أول المقاطع المفهرسة", "Preview of the first indexed chunks")}</h4>${prev ? `<ol class="aim-res">${prev}</ol>` : `<p class="sy-muted">${b("لا مقاطع مفهرسة بعد.", "No indexed chunks yet.")}</p>`}
      <h4 class="sy-h4">${b("سجل المعالجة", "Processing history")}</h4>${jobs ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الإجراء", "Action")}</th><th>${b("الحالة", "Status")}</th><th>${b("المحاولات", "Attempts")}</th><th>${b("أُنشئ", "Created")}</th><th>${b("انتهى", "Finished")}</th><th>${b("الخطأ", "Error")}</th></tr></thead><tbody>${jobs}</tbody></table></div>` : `<p class="sy-muted">—</p>`}
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`));
    d.querySelector("[data-close]").onclick = () => d.close();
  }

  async function approveAction(r, yes) {
    if (!yes) {
      if (!(await X.confirmDlg(b("سحب الاعتماد؟", "Withdraw approval?"), esc(b("لن يستخدم المساعد «" + r.title + "» حتى يُعتمد مجددًا.", "The assistant stops using “" + r.title + "” until it is approved again.")), b("سحب", "Withdraw"), true))) return;
      try { await rpc("ai_source_set_approved", { p_id: r.id, p_approved: false, p_note: null }); X.toast(b("سُحب الاعتماد.", "Approval withdrawn.")); loadSources(true); } catch (x) { X.toast(errMsg(x), true); }
      return;
    }
    const d = X.dialog(`<form method="dialog" class="adm-dlgf"><h3>${b("اعتماد المصدر؟", "Approve source?")}</h3><p>${esc(b("راجعت محتوى «" + r.title + "» (التفاصيل ← معاينة المقاطع)؟ بعد الاعتماد يصبح متاحًا للمساعد " + (r.assistant_id ? "«" + (r.assistant_name || "") + "»" : "ولكل مساعدي الدورة") + " فقط داخل هذه الدورة.", "Did you review “" + r.title + "” (Details → chunk preview)? Once approved it is used by " + (r.assistant_id ? "“" + (r.assistant_name || "") + "”" : "all assistants of the course") + ", inside this course only."))}</p><label for="aim-kan">${b("ملاحظة (اختيارية)", "Note (optional)")}</label><input id="aim-kan" type="text" maxlength="500"><p class="adm-err" role="alert" id="aim-kanErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm" value="yes">${b("اعتماد", "Approve")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const btn = d.querySelector("[value=yes]"); btn.disabled = true;
      try { await rpc("ai_source_set_approved", { p_id: r.id, p_approved: true, p_note: d.querySelector("#aim-kan").value.trim() || null }); d.close(); X.toast(b("اعتُمد المصدر.", "Source approved.")); loadSources(true); }
      catch (x) { d.querySelector("#aim-kanErr").textContent = errMsg(x); btn.disabled = false; }
    };
  }

  /* ---------- معالجة ثم اعتماد نصوص الفيديو دفعة واحدة ----------
     تشمل المصادر النصية التي يبدأ عنوانها بـ«[فيديو]» فقط (لا أسئلة البنك)، للدورة المختارة في التصفية أو لكل الدورات.
     تعمل بالتتابع، وتراعي حد الخادم (10 عمليات بدء في الدقيقة)، ولا تعتمد إلا ما فُهرس بنجاح. */
  const VIDEO_TAG = "[فيديو]";
  const GAP_MS = 6500;   /* بين بدء معالجتين: أقل من 10 في الدقيقة */
  const FATAL = ["auth_failed", "model_not_found", "quota_exceeded", "daily_budget_exceeded", "bad_dimensions"];
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  async function videoRows(course) {
    let next = null, all = [];
    do {
      const d = await rpc("ai_sources_list", { p_course: course || null, p_q: VIDEO_TAG, p_limit: 200, p_before_at: next ? next.before_at : null, p_before_id: next ? next.before_id : null });
      all = all.concat(d.rows || []); next = d.next || null;
    } while (next);
    return all.filter((r) => r.kind === "text" && String(r.title).startsWith(VIDEO_TAG));
  }
  /* يعيد {ok} أو {ok:false, code, msg} لمصدر واحد */
  async function indexOne(r, st) {
    const until = Date.now() + 5 * 60000;
    let started = r.status === "indexed" || (r.status === "processing" && !r.stale);
    while (!st.stop && Date.now() < until) {
      if (!started) {
        await nap(Math.max(0, st.last + GAP_MS - Date.now())); if (st.stop) break;
        st.last = Date.now();
        const x = await kbEdge({ action: "process", source_id: r.id });
        if (x && x.ok === false) {
          if (x.error_code === "too_many_requests" || x.error_code === "busy") { st.say(b("انتظار حد الخادم…", "Waiting for the server limit…")); await nap(20000); continue; }
          if (x.error_code !== "already_processing") return { ok: false, code: x.error_code, msg: x.message };
        }
        started = true;
      }
      const row = (await videoRows(r.course_id)).find((v) => v.id === r.id);
      if (!row) return { ok: false, code: "source_deleted" };
      if (row.status === "indexed") return { ok: true, row };
      if (row.status === "failed") return { ok: false, code: row.error_code, msg: row.error_message };
      const j = row.last_job;
      if (j && j.status === "running" && !j.lease_active && j.idle_secs > 45) await kbEdge({ action: "continue", source_id: r.id });
      await nap(2500);
    }
    return { ok: false, code: st.stop ? "stopped" : "timeout" };
  }
  async function videoTextsDialog() {
    let list;
    try { await loadCourses(); list = (await videoRows(KS.f.course)).filter((r) => !(r.approved && r.status === "indexed")); } catch (e) { X.toast(errMsg(e), true); return; }
    if (!list.length) { X.toast(b("لا توجد نصوص فيديو تنتظر المعالجة أو الاعتماد.", "No video texts are waiting to be processed or approved.")); return; }
    const per = {}; list.forEach((r) => { per[r.course_id] = (per[r.course_id] || 0) + 1; });
    const chars = list.reduce((a, r) => a + (r.body_len || 0), 0);
    const d = X.dialog(`<form method="dialog" class="adm-dlgf aim-dlg" novalidate><h3>${b("معالجة واعتماد نصوص الفيديو", "Process & approve video texts")}</h3>
      <p><b>${N(list.length)}</b> ${b("نصًا", "texts")} · ${N(chars)} ${b("حرفًا", "characters")}</p>
      <ul>${Object.keys(per).map((id) => `<li>${esc(ctitleOf(courseById(id)) === "—" ? id : ctitleOf(courseById(id)))}: <b>${N(per[id])}</b></li>`).join("")}</ul>
      <p class="sy-note sm">${b("بعد الاعتماد يستخدمها المساعد في إجاباته للمتعلمين، دون مراجعتك لكل نص على حدة. يمكنك سحب اعتماد أي نص لاحقًا. لا تشمل أسئلة البنك.", "Once approved the assistant uses them for learners, without a per-text review. You can withdraw any approval later. Question bank sources are not included.")}</p>
      <p class="hint">${b("تستغرق نحو " + N(Math.ceil(list.length * GAP_MS / 60000)) + " دقائق أو أكثر؛ أبقِ هذه النافذة مفتوحة.", "Takes about " + N(Math.ceil(list.length * GAP_MS / 60000)) + " minutes or more; keep this window open.")}</p>
      <div class="aim-prog" hidden><progress max="${list.length}" value="0"></progress> <span></span></div>
      <p class="adm-err" role="alert" id="aim-vErr"></p>
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="button" class="btn btn-gold sm" data-go>${b("ابدأ", "Start")}</button></div></form>`);
    const st = { stop: false, last: 0, say: () => {} };
    const $ = (q) => d.querySelector(q), er = $("#aim-vErr"), go = $("[data-go]"), shut = $("[data-close]");
    d.addEventListener("close", () => { st.stop = true; ksRefresh(); });
    shut.onclick = () => d.close();
    go.onclick = async () => {
      go.disabled = true; shut.textContent = b("إيقاف وإغلاق", "Stop and close");
      const prog = $(".aim-prog"), bar = prog.querySelector("progress"), txt = prog.querySelector("span"); prog.hidden = false;
      let done = 0, ok = 0; const bad = [];
      for (const r of list) {
        if (st.stop) break;
        const line = N(done + 1) + " / " + N(list.length) + " — " + r.title.replace(VIDEO_TAG, "").trim();
        st.say = (t) => { txt.textContent = line + " · " + t; }; txt.textContent = line;
        let res;
        try {
          res = await indexOne(r, st);
          /* لا اعتماد إلا بعد فهرسة ناجحة */
          if (res.ok && !st.stop) { await rpc("ai_source_set_approved", { p_id: r.id, p_approved: true, p_note: "اعتماد جماعي لنصوص الفيديو" }); ok++; }
        } catch (e) { res = { ok: false, msg: errMsg(e) }; }
        if (!res.ok && res.code !== "stopped") bad.push(r.title.replace(VIDEO_TAG, "").trim() + ": " + kerr(res.code, res.msg));
        bar.value = ++done;
        if (!res.ok && (FATAL.includes(res.code) || (bad.length >= 3 && !ok))) { er.textContent = b("توقفت العملية: ", "Stopped: ") + kerr(res.code, res.msg); break; }
      }
      if (st.stop) return;
      txt.textContent = b("اكتمل: اعتُمد " + N(ok) + " من " + N(list.length), "Done: " + N(ok) + " of " + N(list.length) + " approved");
      if (bad.length && !er.textContent) er.textContent = b("تعذّر: ", "Failed: ") + bad.slice(0, 5).join(" — ");
      shut.textContent = b("إغلاق", "Close"); go.hidden = true; ksRefresh();
    };
  }

  async function metaDialog(r) {
    let mat; try { await loadAssistantsLite(); mat = await loadMaterial(r.course_id); } catch (e) { X.toast(errMsg(e), true); return; }
    const d = X.dialog(`<form class="adm-dlgf aim-dlg" novalidate><h3>${b("العنوان والنطاق والمحاضرة", "Title, scope and lecture")}</h3>
      <label for="aim-kmt">${b("العنوان", "Title")}</label><input id="aim-kmt" type="text" maxlength="200" value="${esc(r.title)}">
      <label for="aim-kma">${b("النطاق", "Scope")}</label><select id="aim-kma">${scopeOpts(r.course_id, r.assistant_id || "")}</select>
      <label for="aim-kml">${b("المحاضرة", "Lecture")}</label><select id="aim-kml">${lectureOpts(mat, r.unit_id, r.lesson_idx)}</select>
      <p class="hint">${b("تغيير النطاق لا يعيد الفهرسة، ويبقى ضمن الدورة نفسها.", "Changing the scope does not re-index and stays inside the same course.")}</p>
      <p class="adm-err" role="alert" id="aim-kmErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const er = d.querySelector("#aim-kmErr"), btn = d.querySelector("[type=submit]"); er.textContent = "";
      const [unit, lesson] = lecVal(d.querySelector("#aim-kml").value), title = d.querySelector("#aim-kmt").value.trim();
      if (!title) { er.textContent = b("العنوان مطلوب.", "Title is required."); return; }
      btn.disabled = true;
      try { await rpc("ai_source_update_meta", { p_id: r.id, p: { title, assistant_id: d.querySelector("#aim-kma").value || null, unit_id: unit, lesson_idx: lesson } }); d.close(); X.toast(b("حُفظت التغييرات.", "Changes saved.")); loadSources(true); }
      catch (x) { er.textContent = errMsg(x); btn.disabled = false; }
    };
  }

  async function replaceDialog(r) {
    const d = X.dialog(`<form class="adm-dlgf aim-dlg" novalidate><h3>${b("تحديث الملف", "Replace file")}</h3><p>${esc(b("سيُستبدل ملف «" + r.title + "» ويُعاد فهرسته. إن تغيّر المحتوى يُسحب الاعتماد تلقائيًا حتى تراجعه.", "The file of “" + r.title + "” is replaced and re-indexed. If the content changed, approval is withdrawn automatically until you review it."))}</p>
      <label for="aim-krf">${b("الملف الجديد", "New file")}</label><input id="aim-krf" type="file" accept=".pdf,.docx,.txt,.md"><div class="aim-prog" hidden><progress></progress> <span></span></div>
      <p class="adm-err" role="alert" id="aim-krErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${ic("upload", 15)} ${b("رفع واستبدال", "Upload & replace")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const er = d.querySelector("#aim-krErr"), btn = d.querySelector("[type=submit]"), f = d.querySelector("#aim-krf").files[0]; er.textContent = "";
      if (!f) { er.textContent = b("اختر ملفًا.", "Choose a file."); return; }
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      if (!MIMES[ext]) { er.textContent = b("نوع غير مدعوم.", "Unsupported type."); return; }
      if (f.size > MAXF || !f.size) { er.textContent = b("الحجم بين 1 بايت و50 ميغابايت.", "Size must be 1 byte to 50 MiB."); return; }
      btn.disabled = true; const prog = d.querySelector(".aim-prog"); prog.hidden = false; prog.querySelector("span").textContent = b("جارٍ الرفع…", "Uploading…");
      const path = r.course_id + "/" + crypto.randomUUID() + "/file." + ext;
      const up = await X.db.storage.from("ai-knowledge").upload(path, f, { contentType: MIMES[ext], upsert: false });
      if (up.error) { er.textContent = b("تعذّر رفع الملف: ", "Upload failed: ") + (up.error.message || ""); btn.disabled = false; prog.hidden = true; return; }
      try { await rpc("ai_source_replace_file", { p_id: r.id, p_storage_path: path, p_file_name: f.name, p_mime: MIMES[ext], p_size: f.size }); }
      catch (x) { try { await X.db.storage.from("ai-knowledge").remove([path]); } catch (z) { /* best effort */ } er.textContent = errMsg(x); btn.disabled = false; prog.hidden = true; return; }
      d.close(); cleanup(); startProcess(r.id, "process");
    };
  }

  async function editContentDialog(r) {
    let s; try { s = await rpc("ai_source_get", { p_id: r.id }); } catch (e) { X.toast(errMsg(e), true); return; }
    const qa = s.kind === "qa";
    const d = H.wide(X.dialog(`<form class="adm-dlgf aim-dlg" novalidate><h3>${b("تعديل المحتوى", "Edit content")}</h3>
      ${qa ? `<label for="aim-keq">${b("السؤال", "Question")}</label><textarea id="aim-keq" rows="2" maxlength="2000" dir="auto">${esc(s.question || "")}</textarea><label for="aim-kea">${b("الإجابة المعتمدة", "Approved answer")}</label><textarea id="aim-kea" rows="6" maxlength="20000" dir="auto">${esc(s.answer || "")}</textarea>`
        : `<label for="aim-kex">${b("النص", "Text")}</label><textarea id="aim-kex" rows="10" maxlength="200000" dir="auto">${esc(s.body || "")}</textarea>`}
      <p class="hint">${b("الحفظ يعيد الفهرسة، وإن تغيّر المحتوى يُسحب الاعتماد تلقائيًا.", "Saving re-indexes; if the content changed, approval is withdrawn automatically.")}</p>
      <p class="adm-err" role="alert" id="aim-keErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ وإعادة الفهرسة", "Save & re-index")}</button></div></form>`));
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const er = d.querySelector("#aim-keErr"), btn = d.querySelector("[type=submit]"); er.textContent = ""; btn.disabled = true;
      const p = qa ? { question: d.querySelector("#aim-keq").value, answer: d.querySelector("#aim-kea").value } : { content: d.querySelector("#aim-kex").value };
      try { await rpc("ai_source_update_content", { p_id: r.id, p }); d.close(); startProcess(r.id, "process"); }
      catch (x) { er.textContent = errMsg(x); btn.disabled = false; }
    };
  }

  async function deleteSource(r) {
    const extra = r.kind === "file" ? b(" يُحذف الملف المرفوع من التخزين أيضًا.", " The uploaded file is also deleted from storage.") : r.kind === "lesson_file" ? b(" ملف الدرس الأصلي لا يُحذف.", " The original lesson file is NOT deleted.") : "";
    if (!(await X.confirmDlg(b("حذف المصدر؟", "Delete source?"), esc(b("سيُحذف «" + r.title + "» وكل مقاطعه المفهرسة نهائيًا ولن يستخدمه أي مساعد.", "“" + r.title + "” and all its indexed chunks are deleted permanently; no assistant will use it.") + extra), b("حذف", "Delete"), true))) return;
    try { await rpc("ai_source_delete", { p_id: r.id }); X.toast(b("حُذف المصدر.", "Source deleted.")); if (r.kind === "file") cleanup(); KS.mat = {}; loadSources(true); }
    catch (x) { X.toast(errMsg(x), true); }
  }

  async function runTest(f) {
    const t = KS.test; t.assistant = f.querySelector("#aim-kta").value; t.q = f.querySelector("#aim-ktq").value.trim(); t.limit = Number(f.querySelector("#aim-ktl").value) || 8;
    if (!t.assistant) { t.err = b("اختر مساعدًا.", "Choose an assistant."); t.r = null; paintSources(); return; }
    if (t.q.length < 2) { t.err = b("اكتب سؤالًا (حرفان على الأقل).", "Type a question (at least 2 characters)."); t.r = null; paintSources(); return; }
    t.busy = true; t.err = ""; t.r = null; paintSources();
    try {
      const r = await kbEdge({ action: "search", assistant_id: t.assistant, query: t.q, limit: t.limit });
      if (r && r.ok === false) t.err = kerr(r.error_code, r.message); else t.r = r;
    } catch (e) { t.err = errMsg(e); }
    t.busy = false; paintSources();
  }

  /* =====================================================================  المرحلة 3: مشترك */
  const CERR = {
    not_subscribed: ["المستخدم غير مشترك في هذه الدورة.", "Not subscribed to this course."], assistant_unavailable: ["المساعد غير متاح (غير مفعّل أو بلا تعليمات منشورة أو المزوّد معطّل).", "Assistant unavailable (not active, no published instructions or provider disabled)."],
    playground_admin_only: ["ساحة التجربة للمدير فقط.", "The playground is admin-only."], rate_limited: ["تم بلوغ حد الرسائل؛ انتظر قليلًا.", "Message limit reached; wait a little."],
    budget_exceeded: ["تم بلوغ الميزانية الشهرية للمساعد.", "The assistant's monthly budget is exhausted."], provider_busy: ["مزوّد الذكاء الاصطناعي مشغول/الحصة؛ أعد المحاولة.", "Provider busy / quota; retry."],
    provider_error: ["فشل استدعاء المزوّد.", "Provider call failed."], key_missing: ["لا يوجد مفتاح API محفوظ.", "No API key stored."], provider_disabled: ["المزوّد معطّل في الإعدادات.", "Provider disabled in settings."],
    invalid_input: ["مدخلات غير صالحة.", "Invalid input."], message_too_long: ["الرسالة أطول من 2000 حرف.", "Message longer than 2000 characters."], conversation_not_found: ["المحادثة غير موجودة.", "Conversation not found."]
  };
  const cerr = (j) => { const c = (j && (j.detail || j.error_code)) || "provider_error"; return (CERR[c] ? L2(CERR, c) : c) + (j && j.detail && j.error_code !== j.detail ? " (" + j.error_code + ")" : ""); };
  async function chatEdge(payload) {
    const cfg = window.SUPABASE_CFG || {}; const { data: sd } = await X.db.auth.getSession(); const tok = sd && sd.session && sd.session.access_token;
    if (!tok) throw new Error(b("انتهت الجلسة. سجّل الدخول مجددًا.", "Your session expired. Please log in again."));
    let res; try { res = await fetch(cfg.url + "/functions/v1/ai-chat", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(payload) }); }
    catch (z) { throw new Error(b("تعذّر الاتصال بالخادم.", "Could not reach the server.")); }
    let j = null; try { j = await res.json(); } catch (z) { /* ignore */ }
    if (res.status === 404 && !(j && j.error_code)) throw new Error(b("دالة المحادثة غير منشورة على الخادم.", "The chat function is not deployed."));
    return j || { ok: false, error_code: "provider_error" };
  }
  const md = (t, tables) => (window.AICHAT ? window.AICHAT.renderMd(t, { tables }) : `<p>${esc(t)}</p>`);
  const ASTAT = { answered: ["مُجاب", "Answered"], no_source: ["بلا مصدر", "No source"], refused: ["مرفوض", "Refused"], error: ["خطأ", "Error"], filtered: ["محجوب", "Filtered"] };
  const aBadge = (s) => (s ? `<span class="aim-ast a-${esc(s)}">${esc(L2(ASTAT, s))}</span>` : "—");
  async function ensureAssistants() { if (!S.as.rows) S.as.rows = (await rpc("ai_assistants_list")) || []; return S.as.rows; }
  const asstOpts = (cur2, any) => (any ? opt("", b("كل المساعدين", "All assistants"), cur2 || "") : "") + (S.as.rows || []).map((a) => opt(a.id, a.name + " — " + ctitle(a) + " (" + L2(ST, a.status) + ")", cur2 || "")).join("");
  function openInstructions(aid) { S.ins.aid = aid; const nb = document.querySelector('[data-sec="ai:instructions"]'); if (nb) nb.click(); }

  /* =====================================================================  التعليمات */
  const TPL = [
    ["tutor", "مدرّس عام للدورة", "General course tutor", "أنت مساعد تعليمي لهذه الدورة. اشرح المفاهيم بلغة واضحة وبسيطة وبخطوات مرتبة.\n- ابدأ بتعريف مختصر ثم وضّح بمثال قصير من سياق إدارة المشاريع.\n- اربط الإجابة بالدرس أو المحاضرة ذات الصلة عندما يظهر ذلك في المقاطع.\n- إن كان سؤال المتعلم غامضًا فاسأله سؤالًا توضيحيًا واحدًا.\n- شجّع المتعلم واقترح عليه ما يراجعه بعد ذلك."],
    ["exam", "مدرّب اختبارات", "Exam coach", "أنت مدرّب للاستعداد لاختبار هذه الدورة.\n- عند شرح أي مفهوم، اذكر كيف يأتي عادة في أسئلة الاختبار وما الخطأ الشائع فيه.\n- عند طلب التدريب، اكتب سؤال اختيار من متعدد واحدًا بأربعة خيارات ثم اشرح الإجابة الصحيحة ولماذا الخيارات الأخرى خاطئة.\n- لا تحل أسئلة اختبارات المنصة المقيَّمة ولا تعطِ مفاتيح إجاباتها؛ اشرح المفهوم بدلًا من ذلك.\n- اختم بنصيحة قصيرة لإدارة الوقت أو للمراجعة."],
    ["pmi", "خبير مهني بأسلوب PMI", "PMI-style professional", "أنت خبير مهني في إدارة المشاريع وفق مصطلحات PMI (PMBOK Guide) ودليل الممارسة.\n- استخدم المصطلحات الرسمية بالإنجليزية بين قوسين بجانب المصطلح العربي، مثل: هيكل تجزئة العمل (WBS).\n- ميّز بين المناهج التنبؤية (Predictive) والرشيقة (Agile) والهجينة عند الحاجة.\n- اجعل الإجابة عملية: ما المدخلات، وما الأدوات، وما المخرجات، ومن المسؤول.\n- التزم بما في مادة الدورة، ونبّه عندما تختلف الممارسة في الواقع."]
  ];
  async function loadIns() {
    const s = S.ins, box = body(); if (!box) return; box.innerHTML = H.loading(); s.err = "";
    try {
      await Promise.all([ensureAssistants(), loadCourses()]);
      if (!s.aid || !(S.as.rows || []).some((a) => a.id === s.aid)) s.aid = ((S.as.rows || [])[0] || {}).id || "";
      if (s.aid) { const [g, vs] = await Promise.all([rpc("ai_instructions_get", { p_assistant: s.aid }), rpc("ai_instructions_versions_list", { p_assistant: s.aid })]); s.data = g; s.versions = vs || []; s.text = g.draft ? g.draft.text : g.published ? g.published.text : ""; s.note = ""; s.dirty = false; }
    } catch (e) { s.err = errMsg(e); }
    paintIns();
  }
  function paintIns() {
    const s = S.ins, box = body(); if (!box) return;
    if (s.err) { box.innerHTML = H.errBox(s.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    if (!(S.as.rows || []).length) { box.innerHTML = `<div class="adm-empty">${ic("bot", 34)}<h3>${b("لا يوجد مساعدون بعد", "No assistants yet")}</h3><p>${b("أنشئ مساعدًا من تبويب «المساعدون» أولًا.", "Create an assistant in the Assistants tab first.")}</p></div>`; return; }
    const g = s.data || {}, pub = g.published, dr = g.draft;
    const state = pub ? `<span class="sy-st healthy"><i></i>${b("منشورة v", "Published v")}${N(pub.version)}</span>` : `<span class="sy-st unknown"><i></i>${b("لا توجد نسخة منشورة — المساعد لا يظهر للمتعلمين", "No published version — hidden from learners")}</span>`;
    const dstate = dr ? (g.draft_differs ? `<span class="aim-kst k-updating"><i></i>${b("مسودة غير منشورة", "Unpublished draft")}</span>` : `<span class="aim-kst k-indexed"><i></i>${b("المسودة = المنشورة", "Draft = published")}</span>`) : "";
    box.innerHTML = `<section class="sy-card"><div class="aim-instop"><label for="aim-isel">${b("المساعد", "Assistant")}</label><select id="aim-isel">${asstOpts(s.aid)}</select> ${state} ${dstate}</div>
      <p class="sy-note sm">${ic("eye", 15)} ${b("المتعلمون لا يرون التعليمات ولا يستطيعون تعديلها أبدًا. المساعد يستخدم النسخة المنشورة فقط؛ المسودة تُجرَّب في «ساحة التجربة» ولا تصل للمتعلمين قبل «اعتماد ونشر». سياسة المنصة الثابتة (الإجابة من مادة الدورة، عدم اختلاق المصادر، مقاومة حقن التعليمات) تُضاف دائمًا ولا يمكن تجاوزها.", "Learners can never see or edit instructions. Only the PUBLISHED version is used; the draft is tested in the Playground and never reaches learners before “Approve & publish”. The fixed platform policy (answer from course material, never invent sources, prompt-injection hardening) is always added and cannot be overridden.")}</p>
      <div class="aim-tpls"><span>${b("قوالب جاهزة:", "Templates:")}</span>${TPL.map((t) => `<button type="button" class="btn btn-line sm" data-ai="instpl" data-t="${t[0]}">${b(t[1], t[2])}</button>`).join("")}</div>
      <label for="aim-itx" class="sr">${b("نص التعليمات", "Instructions text")}</label><textarea id="aim-itx" class="aim-itx" rows="14" maxlength="20000" dir="auto" placeholder="${b("اكتب تعليمات النظام لهذا المساعد…", "Write the system instructions for this assistant…")}">${esc(s.text || "")}</textarea>
      <div class="aim-irow"><small id="aim-icnt">${N((s.text || "").length)} / 20,000</small><label for="aim-inote">${b("ملاحظة النسخة (اختيارية)", "Version note (optional)")}</label><input id="aim-inote" type="text" maxlength="300" value="${esc(s.note || "")}"></div>
      ${dr ? `<p class="sy-muted sm">${b("آخر حفظ للمسودة: ", "Draft last saved: ")}${esc(dt(dr.updated_at))}${dr.updated_by ? " · " + esc(dr.updated_by) : ""}</p>` : ""}
      <p class="adm-err" role="alert" id="aim-ierr"></p>
      <div class="aim-acts"><button type="button" class="btn btn-line" data-ai="insdraft">${ic("check", 16)} ${b("حفظ كمسودة", "Save draft")}</button><button type="button" class="btn btn-gold" data-ai="inspub">${ic("upload", 16)} ${b("اعتماد ونشر", "Approve & publish")}</button><a class="btn btn-line" href="#/admin/ai/playground" data-ai="pgopen">${ic("flask", 16)} ${b("جرّب في ساحة التجربة", "Try in the playground")}</a></div></section>
      <section class="sy-card aim-mt"><div class="sy-ch"><h3>${b("سجل النسخ المنشورة", "Published versions")}</h3><span class="sy-muted">${b("الاستعادة تنشر نسخة جديدة مطابقة؛ لا يُحذف أي سجل.", "Restore publishes a new identical version; history is never rewritten.")}</span></div>
      ${(s.versions || []).length ? `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th>${b("النسخة", "Version")}</th><th>${b("التاريخ", "Date")}</th><th>${b("بواسطة", "By")}</th><th>${b("ملاحظة", "Note")}</th><th>${b("الطول", "Length")}</th><th><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${s.versions.map((v) => `<tr><td><b>v${N(v.version)}</b>${v.current ? ` <span class="sy-st healthy"><i></i>${b("الحالية", "Current")}</span>` : ""}${v.restored_from ? `<small class="aim-sub">${b("مستعادة من v", "restored from v")}${N(v.restored_from)}</small>` : ""}</td><td class="sy-nowrap">${esc(dt(v.created_at))}</td><td>${esc(v.created_by || "—")}</td><td dir="auto">${esc(v.note || "")}</td><td>${N(v.length)}</td><td><div class="aim-acts"><button type="button" class="btn btn-line sm" data-ai="insview" data-vid="${esc(v.id)}">${ic("eye", 14)} ${b("عرض", "View")}</button><button type="button" class="btn btn-line sm" data-ai="insload" data-vid="${esc(v.id)}">${ic("edit", 14)} ${b("نسخ إلى المحرر", "Copy to editor")}</button>${v.current ? "" : `<button type="button" class="btn btn-line sm" data-ai="insrestore" data-vid="${esc(v.id)}">${ic("undo", 14)} ${b("استعادة ونشر", "Restore & publish")}</button>`}</div></td></tr>`).join("")}</tbody></table></div>` : `<div class="adm-empty sm"><p>${b("لم تُنشر أي نسخة بعد.", "No version published yet.")}</p></div>`}</section>`;
  }
  async function insSave(publish) {
    const s = S.ins, er = root.querySelector("#aim-ierr"); er.textContent = "";
    const txt = root.querySelector("#aim-itx").value, note = root.querySelector("#aim-inote").value.trim();
    if (txt.length > 20000) { er.textContent = b("التعليمات أطول من 20000 حرف.", "Instructions exceed 20,000 characters."); return; }
    if (publish && !txt.trim()) { er.textContent = b("لا يمكن نشر تعليمات فارغة.", "Cannot publish empty instructions."); return; }
    const a = (S.as.rows || []).find((x) => x.id === s.aid) || {};
    if (publish && !(await X.confirmDlg(b("اعتماد ونشر التعليمات؟", "Approve & publish instructions?"), esc(b("ستُحفظ نسخة منشورة جديدة لـ «" + a.name + "» ويبدأ المساعد باستخدامها مع المتعلمين فورًا" + (a.status === "active" ? "." : " (عند تفعيله)."), "A new published version is saved for “" + a.name + "” and the assistant uses it with learners immediately" + (a.status === "active" ? "." : " (once active)."))), b("اعتماد ونشر", "Approve & publish"), false))) return;
    try {
      await rpc("ai_instructions_save_draft", { p_assistant: s.aid, p_text: txt, p_note: note || null });
      if (publish) { const r = await rpc("ai_instructions_publish", { p_assistant: s.aid, p_note: note || null }); X.toast(b("نُشرت النسخة v", "Published version v") + r.version); S.as.rows = null; }
      else X.toast(b("حُفظت المسودة (لا تصل للمتعلمين).", "Draft saved (not visible to learners)."));
      loadIns();
    } catch (x) { er.textContent = errMsg(x); }
  }
  function insVersion(id) { return (S.ins.versions || []).find((v) => v.id === id); }

  /* =====================================================================  ساحة التجربة */
  async function loadPg() {
    const s = S.pg, box = body(); if (!box) return; box.innerHTML = H.loading(); s.err = "";
    try { await Promise.all([ensureAssistants(), loadCourses(), S.pv.data ? null : loadProvidersData()]); if (!s.aid || !(S.as.rows || []).some((a) => a.id === s.aid)) s.aid = ((S.as.rows || [])[0] || {}).id || ""; }
    catch (e) { s.err = errMsg(e); }
    paintPg();
  }
  const pgAsst = () => (S.as.rows || []).find((a) => a.id === S.pg.aid);
  function pgTurn(t) {
    if (t.role === "user") return `<div class="ai-msg ai-u"><div class="ai-bub" dir="auto">${esc(t.text).replace(/\n/g, "<br>")}</div></div>`;
    if (t.pending) return `<div class="ai-msg ai-a"><div class="ai-bub ai-typing"><i></i><i></i><i></i></div></div>`;
    return `<div class="aim-pgcols">${t.answers.map((r) => {
      if (!r.ok) return `<div class="ai-msg ai-a"><div class="ai-bub aim-pgerr"><b>${esc(r.model_label || "")}</b> ${esc(cerr(r))}</div></div>`;
      const ret = r.retrieval || {}, tm = r.timing || {}, u = r.usage || {}, ins = r.instructions || {};
      return `<div class="ai-msg ai-a"><div class="ai-bub" dir="auto">${md(r.answer, true)}</div>
        ${(r.sources || []).length ? `<div class="ai-srcs"><small>${b("المصادر المستشهد بها:", "Cited sources:")}</small>${r.sources.map((x) => `<span class="ai-src"><b>[${esc(x.n)}]</b> ${esc(x.title || "")}${x.page ? " · p" + esc(x.page) : ""}${x.lecture ? " · " + esc(x.lecture) : ""}</span>`).join("")}</div>` : ""}
        <dl class="aim-pgmeta"><div><dt>${b("النموذج", "Model")}</dt><dd dir="ltr">${esc(r.model || "—")}</dd></div><div><dt>${b("الحالة", "Status")}</dt><dd>${aBadge(r.answer_status)}</dd></div>
          <div><dt>${b("التعليمات", "Instructions")}</dt><dd>${esc(ins.kind === "draft" ? b("مسودة", "draft") : ins.kind === "override" ? b("نص مؤقت", "override") : ins.kind === "published" ? b("منشورة v", "published v") + (ins.version || "") : b("لا توجد", "none"))}</dd></div>
          <div><dt>${b("الزمن", "Latency")}</dt><dd dir="ltr">${N(tm.total || u.latency_ms)} ms <small>(embed ${N(tm.embed)} · retrieve ${N(tm.retrieve)} · generate ${N(tm.generate)})</small></dd></div>
          <div><dt>${b("الرموز", "Tokens")}</dt><dd dir="ltr">in ${N(u.input_tokens)} · out ${N(u.output_tokens)}</dd></div>
          <div><dt>${b("الاسترجاع", "Retrieval")}</dt><dd>${N(ret.used)} / ${N((ret.results || []).length)} ${b("مقطع مستخدم", "chunks used")} · ${N(ret.eligible_chunks)} ${b("مؤهل", "eligible")} · ${b("حد التشابه", "min similarity")} ${esc(ret.min_similarity)}</dd></div></dl>
        ${(ret.results || []).length ? `<details class="aim-pgret"><summary>${b("المقاطع المسترجعة والدرجات", "Retrieved chunks & scores")}</summary><div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>#</th><th>${b("المصدر", "Source")}</th><th>${b("التشابه", "Similarity")}</th><th>RRF</th><th>${b("ترتيب", "Ranks")}</th><th>${b("مستخدم", "Used")}</th></tr></thead><tbody>${ret.results.map((c, i) => `<tr><td>${i + 1}</td><td><b dir="auto">${esc(c.title || "—")}</b>${c.page ? " · p" + esc(c.page) : ""}${c.lecture ? `<small class="aim-sub" dir="auto">${esc(c.lecture)}</small>` : ""}<small class="aim-sub aim-prev" dir="auto">${esc(c.preview || "")}</small></td><td dir="ltr">${c.similarity == null ? "—" : esc(c.similarity)}</td><td dir="ltr">${c.score == null ? "—" : esc(c.score)}</td><td dir="ltr">v${esc(c.vector_rank == null ? "—" : c.vector_rank)} / l${esc(c.lexical_rank == null ? "—" : c.lexical_rank)}</td><td>${c.used ? "✓" : "—"}</td></tr>`).join("")}</tbody></table></div></details>` : `<p class="sy-muted sm">${b("لم يُسترجع أي مقطع (لا مصادر معتمدة ومفهرسة، أو لا تشابه كافٍ).", "No chunk retrieved (no approved & indexed sources, or not similar enough).")}</p>`}</div>`;
    }).join("")}</div>`;
  }
  function paintPg() {
    const s = S.pg, box = body(); if (!box) return;
    if (s.err) { box.innerHTML = H.errBox(s.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    if (!(S.as.rows || []).length) { box.innerHTML = `<div class="adm-empty">${ic("bot", 34)}<h3>${b("لا يوجد مساعدون بعد", "No assistants yet")}</h3></div>`; return; }
    const a = pgAsst() || {}, ms = chatModels(a.provider || "google"), multi = ms.length > 1;
    box.innerHTML = `<section class="sy-card"><div class="aim-grid">
        <div><label for="aim-pga">${b("المساعد", "Assistant")}</label><select id="aim-pga">${asstOpts(s.aid)}</select></div>
        <div><label for="aim-pgi">${b("التعليمات", "Instructions")}</label><select id="aim-pgi">${opt("draft", b("المسودة (أو المنشورة إن لم توجد)", "Draft (or published if none)"), s.src)}${opt("published", b("النسخة المنشورة", "Published version"), s.src)}${opt("override", b("نص مؤقت لهذه التجربة", "Temporary override"), s.src)}</select></div>
        <div><label for="aim-pgm">${b("النموذج", "Model")}</label><select id="aim-pgm">${opt("", b("نموذج المساعد", "Assistant model") + " (" + (a.model || "") + ")", s.model)}${ms.map((m) => opt(m.id, m.id, s.model)).join("")}</select></div>
        ${multi ? `<div><label class="aim-chk"><input type="checkbox" id="aim-pgc" ${s.compare ? "checked" : ""}> ${b("مقارنة مع نموذج آخر", "Compare with another model")}</label><select id="aim-pgm2" ${s.compare ? "" : "hidden"} aria-label="${b("النموذج الثاني", "Second model")}">${ms.map((m) => opt(m.id, m.id, s.model2 || (ms[1] || {}).id)).join("")}</select></div>` : ""}
      </div>
      <div id="aim-pgow" ${s.src === "override" ? "" : "hidden"}><label for="aim-pgo">${b("نص التعليمات المؤقت (لا يُحفظ ولا يُنشر)", "Temporary instructions (not saved or published)")}</label><textarea id="aim-pgo" rows="5" maxlength="20000" dir="auto">${esc(s.override || "")}</textarea></div>
      <p class="sy-note sm">${b("ساحة التجربة تستدعي النموذج فعليًا وتُحتسب تكلفتها، وتُسجَّل كمحادثات «تجربة» منفصلة عن محادثات المتعلمين. حالة المساعد: ", "The playground really calls the model (costed) and is stored as separate “playground” conversations. Assistant status: ")}${stBadge(a.status)} ${a.published_version ? b("· منشورة v", "· published v") + N(a.published_version) : b("· لا تعليمات منشورة", "· no published instructions")}</p>
      <div class="aim-acts"><button type="button" class="btn btn-line sm" data-ai="pgnew">${ic("plus", 14)} ${b("محادثة جديدة", "New conversation")}</button><button type="button" class="btn btn-gold sm" data-ai="pgapprove">${ic("check", 14)} ${b("اعتماد الإعدادات ونشر المساعد", "Approve settings & publish assistant")}</button></div></section>
      <section class="sy-card aim-mt aim-pgchat"><div class="ai-log aim-pglog" role="log" aria-live="polite">${s.turns.length ? s.turns.map(pgTurn).join("") : `<p class="sy-muted">${b("اكتب سؤالًا لتجربة المساعد. لا يصل أي شيء للمتعلمين.", "Type a question to test the assistant. Nothing reaches learners.")}</p>`}</div>
      <form id="aim-pgf" class="ai-form" novalidate><label class="sr" for="aim-pgq">${b("السؤال", "Question")}</label><textarea id="aim-pgq" rows="2" maxlength="2000" dir="auto" placeholder="${b("سؤال تجريبي… (Enter للإرسال)", "Test question… (Enter to send)")}"></textarea><div class="ai-fbar"><small id="aim-pgcnt">0 / 2000</small><button type="submit" class="btn btn-gold sm" ${s.busy ? "disabled" : ""}>${b("إرسال", "Send")}</button></div></form></section>`;
    const lg = box.querySelector(".aim-pglog"); if (lg) lg.scrollTop = lg.scrollHeight;
  }
  function pgReadForm() {
    const s = S.pg, g = (q) => root.querySelector(q);
    if (g("#aim-pgi")) s.src = g("#aim-pgi").value; if (g("#aim-pgm")) s.model = g("#aim-pgm").value;
    if (g("#aim-pgo")) s.override = g("#aim-pgo").value; if (g("#aim-pgc")) s.compare = g("#aim-pgc").checked; if (g("#aim-pgm2")) s.model2 = g("#aim-pgm2").value;
  }
  async function pgSend(f) {
    const s = S.pg; pgReadForm(); const q = f.querySelector("#aim-pgq").value.trim(); if (!q || s.busy) return;
    if (q.length > 2000) { X.toast(L2(CERR, "message_too_long"), true); return; }
    const pgo = { instructions: s.src }; if (s.src === "override") pgo.instructions_override = s.override || "";
    const models = s.compare ? [s.model || (pgAsst() || {}).model, s.model2].filter(Boolean) : [s.model || ""];
    s.busy = true; s.turns.push({ role: "user", text: q }, { role: "assistant", pending: true }); paintPg();
    const answers = await Promise.all(models.map(async (m, i) => {
      const o = Object.assign({}, pgo); if (m) o.model_override = m;
      try { const r = await chatEdge({ assistant_id: s.aid, mode: "playground", message: q, conversation_id: s.compare ? null : s.conv, playground: o }); r.model_label = m || (pgAsst() || {}).model; if (r.ok && !s.compare) s.conv = r.conversation_id; return r; }
      catch (e) { return { ok: false, error_code: "provider_error", detail: String(e.message || e), model_label: m }; }
    }));
    s.turns.pop(); s.turns.push({ role: "assistant", answers }); s.busy = false; paintPg();
    const ta = root.querySelector("#aim-pgq"); if (ta) ta.focus();
  }
  async function pgApprove() {
    const s = S.pg, a = pgAsst(); if (!a) return;
    let g; try { g = await rpc("ai_instructions_get", { p_assistant: a.id }); } catch (e) { X.toast(errMsg(e), true); return; }
    const hasDraft = !!g.draft, canAct = a.status !== "active";
    const d = X.dialog(`<form method="dialog" class="adm-dlgf"><h3>${b("اعتماد الإعدادات ونشر المساعد", "Approve settings & publish assistant")}</h3>
      <p>${esc(hasDraft ? b("ستُنشر مسودة التعليمات الحالية لـ «" + a.name + "» كنسخة جديدة يستخدمها المساعد مع المتعلمين.", "The current instruction draft of “" + a.name + "” is published as a new version used with learners.") : g.published ? b("لا توجد مسودة جديدة؛ النسخة المنشورة v" + g.published.version + " مستخدمة بالفعل.", "No new draft; published v" + g.published.version + " is already in use.") : b("لا توجد تعليمات بعد. اكتبها في تبويب «التعليمات» أولًا.", "No instructions yet. Write them in the Instructions tab first."))}</p>
      ${canAct ? `<label class="aim-chk"><input type="checkbox" id="aim-pgact"> ${b("تفعيل المساعد للمشتركين بعد النشر (الحالة الآن: ", "Activate the assistant for subscribers after publishing (now: ")}${esc(L2(ST, a.status))})</label>` : ""}
      <label for="aim-pgn">${b("ملاحظة النسخة (اختيارية)", "Version note (optional)")}</label><input id="aim-pgn" type="text" maxlength="300">
      <p class="adm-err" role="alert" id="aim-pgaErr"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm" value="yes" ${!hasDraft && !g.published ? "disabled" : ""}>${b("اعتماد ونشر", "Approve & publish")}</button></div></form>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const er = d.querySelector("#aim-pgaErr"), btn = d.querySelector("[value=yes]"); er.textContent = ""; btn.disabled = true;
      try {
        if (hasDraft) await rpc("ai_instructions_publish", { p_assistant: a.id, p_note: d.querySelector("#aim-pgn").value.trim() || null });
        const act = d.querySelector("#aim-pgact"); if (act && act.checked) await rpc("ai_assistant_set_status", { p_id: a.id, p_status: "active", p_note: null });
        d.close(); X.toast(b("تم الاعتماد والنشر.", "Approved and published.")); S.as.rows = null; await ensureAssistants(); paintPg();
      } catch (x) { er.textContent = errMsg(x); btn.disabled = false; }
    };
  }

  /* =====================================================================  المحادثات */
  async function loadCv(more) {
    const c = S.cv, box = body(); if (!box) return;
    if (!more) { c.rows = null; c.next = null; box.innerHTML = H.loading(); }
    c.loading = true; c.err = "";
    try {
      await Promise.all([ensureAssistants(), loadCourses()]);
      const f = c.f, p = { mode: f.mode || "learner", limit: 50 };
      ["course", "assistant", "user_q", "keyword", "rating", "answer_status"].forEach((k) => { if (f[k]) p[k] = f[k]; });
      if (f.from) p.from = dayISO(f.from); if (f.to) p.to = dayISO(f.to, true);
      if (more && c.next) { p.before_at = c.next.before_at; p.before_id = c.next.before_id; }
      const r = await rpc("ai_conversations_admin_list", { p });
      c.rows = (more ? c.rows || [] : []).concat(r.rows || []); c.next = r.next;
    } catch (e) { c.err = errMsg(e); }
    c.loading = false; paintCv();
  }
  function paintCv() {
    const c = S.cv, box = body(); if (!box) return; const f = c.f;
    if (c.err && !c.rows) { box.innerHTML = H.errBox(c.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    const tools = `<div class="adm-tools aim-cvtools">
      <label class="adm-search">${X.ic("search", 18)}<input id="aim-cvu" type="search" value="${esc(f.user_q)}" placeholder="${b("اسم المتعلم أو بريده", "Learner name or email")}" aria-label="${b("بحث بالمتعلم", "Search learner")}"></label>
      <label class="adm-search">${X.ic("search", 18)}<input id="aim-cvk" type="search" value="${esc(f.keyword)}" placeholder="${b("كلمة في الأسئلة أو الإجابات", "Keyword in questions/answers")}" aria-label="${b("بحث بالكلمات", "Keyword search")}"></label>
      <select id="aim-cvco" aria-label="${b("الدورة", "Course")}">${opt("", b("كل الدورات", "All courses"), f.course)}${(S.courses || []).map((x) => opt(x.id, ctitleOf(x), f.course)).join("")}</select>
      <select id="aim-cvas" aria-label="${b("المساعد", "Assistant")}">${asstOpts(f.assistant, true)}</select>
      <select id="aim-cvr" aria-label="${b("التقييم", "Rating")}">${[["", "كل التقييمات", "All ratings"], ["up", "فيها 👍", "Has 👍"], ["down", "فيها 👎", "Has 👎"], ["none", "بلا تقييم", "Not rated"]].map((x) => opt(x[0], b(x[1], x[2]), f.rating)).join("")}</select>
      <select id="aim-cvs" aria-label="${b("حالة الإجابة", "Answer status")}">${opt("", b("كل الحالات", "All statuses"), f.answer_status)}${Object.keys(ASTAT).map((k) => opt(k, L2(ASTAT, k), f.answer_status)).join("")}</select>
      <select id="aim-cvm" aria-label="${b("النوع", "Type")}">${[["learner", "محادثات المتعلمين", "Learner chats"], ["playground", "ساحة التجربة", "Playground"], ["all", "الكل", "All"]].map((x) => opt(x[0], b(x[1], x[2]), f.mode)).join("")}</select>
      <label class="aim-dt">${b("من", "From")} <input type="date" id="aim-cvf" value="${esc(f.from)}"></label><label class="aim-dt">${b("إلى", "To")} <input type="date" id="aim-cvt" value="${esc(f.to)}"></label></div>`;
    const rows = c.rows || [];
    const tbl = !c.rows ? H.loading() : !rows.length ? `<div class="adm-empty sm">${ic("msg", 28)}<p>${b("لا توجد محادثات مطابقة.", "No matching conversations.")}</p></div>` :
      `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th>${b("المحادثة", "Conversation")}</th><th>${b("المتعلم", "Learner")}</th><th>${b("الدورة / المساعد", "Course / assistant")}</th><th>${b("التاريخ", "Date")}</th><th>${b("الرسائل", "Messages")}</th><th>${b("حالة الإجابات", "Answer status")}</th><th>${b("التقييم", "Rating")}</th><th>${b("زمن الاستجابة", "Latency")}</th><th><span class="sr">${b("فتح", "Open")}</span></th></tr></thead><tbody>${rows.map((r) => `<tr><td><b dir="auto">${esc(r.title || "—")}</b><small class="aim-sub" dir="ltr">${esc(String(r.id).slice(0, 8))}${r.mode === "playground" ? " · " + b("تجربة", "playground") : ""}</small></td>
        <td>${esc(r.user_name || "—")}<small class="aim-sub" dir="ltr">${esc(r.user_email || "")}</small></td><td>${esc((X.isAr() ? r.course_title_ar || r.course_title_en : r.course_title_en || r.course_title_ar) || r.course_id)}<small class="aim-sub">${esc(r.assistant_name || "—")}</small></td>
        <td class="sy-nowrap">${esc(dt(r.last_at))}<small class="aim-sub">${b("بدأت ", "started ")}${esc(dt(r.started_at))}</small></td><td>${N(r.message_count)}</td>
        <td>${Object.keys(r.statuses || {}).map((k) => aBadge(k) + " " + N(r.statuses[k])).join(" ") || "—"}</td><td class="sy-nowrap">${r.rating_up ? "👍 " + N(r.rating_up) : ""} ${r.rating_down ? "👎 " + N(r.rating_down) : ""}${!r.rating_up && !r.rating_down ? "—" : ""}</td>
        <td dir="ltr">${r.avg_latency_ms == null ? "—" : N(r.avg_latency_ms) + " ms"}</td><td><button type="button" class="btn btn-line sm" data-ai="cvopen" data-cid="${esc(r.id)}">${ic("eye", 14)} ${b("عرض", "Open")}</button></td></tr>`).join("")}</tbody></table></div>`;
    box.innerHTML = `<p class="sy-note sm">${ic("eye", 15)} ${b("خصوصية: كل فتح لمحادثة يُسجَّل في سجل التدقيق باسمك (ai_conversation_view). افتح المحادثات لغرض تحسين المساعد فقط.", "Privacy: every conversation you open is recorded in the audit log under your name (ai_conversation_view). Open conversations only to improve the assistant.")}</p><div class="adm-list">${tools}${c.err ? `<p class="adm-err" role="alert">${esc(c.err)}</p>` : ""}${tbl}</div>
      ${c.next ? `<p class="aim-more"><button type="button" class="btn btn-line sm" data-ai="cvmore" ${c.loading ? "disabled" : ""}>${b("تحميل المزيد", "Load more")}</button></p>` : ""}`;
  }
  async function cvOpen(id) {
    let v; try { v = await rpc("ai_conversation_admin_get", { p_id: id }); } catch (e) { X.toast(errMsg(e), true); return; }
    const msgs = (v.messages || []).map((m) => m.role === "user" ? `<div class="ai-msg ai-u"><div class="ai-bub" dir="auto">${esc(m.content).replace(/\n/g, "<br>")}</div><small class="aim-sub">${esc(dt(m.created_at))}</small></div>` :
      `<div class="ai-msg ai-a"><div class="ai-bub" dir="auto">${md(m.content, true)}</div>
        ${(m.sources || []).length ? `<div class="ai-srcs">${m.sources.map((x) => `<span class="ai-src" title="${esc("similarity " + (x.similarity == null ? "—" : x.similarity) + " · score " + (x.score == null ? "—" : x.score))}"><b>[${esc(x.n)}]</b> ${esc(x.title || "")}${x.page ? " · p" + esc(x.page) : ""}${x.lecture ? " · " + esc(x.lecture) : ""}${x.similarity != null ? " · " + esc(x.similarity) : ""}</span>`).join("")}</div>` : ""}
        <small class="aim-sub">${aBadge(m.answer_status)} · <span dir="ltr">${esc(m.model || "—")}</span> · ${N(m.latency_ms)} ms · in ${N(m.input_tokens)} / out ${N(m.output_tokens)} · ${b("مقاطع: ", "chunks: ")}${N(m.retrieved_count)}${m.instruction_version ? " · " + b("تعليمات v", "instructions v") + N(m.instruction_version) : ""}${m.error_code ? " · " + esc(m.error_code) : ""} · ${esc(dt(m.created_at))}</small>
        ${m.feedback ? `<p class="aim-fb">${m.feedback.rating === "up" ? "👍" : "👎"} ${m.feedback.reason ? `<span dir="auto">${esc(m.feedback.reason)}</span>` : ""}</p>` : ""}</div>`).join("");
    const d = H.wide(X.dialog(`<div class="adm-dlgf aim-cvdlg"><h3 dir="auto">${esc(v.title || b("محادثة", "Conversation"))}</h3>
      <p class="sy-muted sm">${esc((v.user || {}).name || "")} <span dir="ltr">${esc((v.user || {}).email || "")}</span> · ${esc((X.isAr() ? v.course_title_ar || v.course_title_en : v.course_title_en || v.course_title_ar) || v.course_id)} · ${esc(v.assistant_name || "—")} · ${N(v.message_count)} ${b("رسالة", "messages")}${v.mode === "playground" ? " · " + b("تجربة", "playground") : ""}</p>
      <p class="sy-note sm">${b("سُجّل هذا العرض في سجل التدقيق.", "This view was recorded in the audit log.")}</p><div class="ai-log aim-cvlog">${msgs || `<p class="sy-muted">—</p>`}</div>
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`));
    d.querySelector("[data-close]").onclick = () => d.close();
  }

  /* =====================================================================  أسئلة بلا إجابة (المرحلة 4) */
  const UREASON = { no_source: ["لا مصدر في مادة الدورة", "No source in the course material"], low_confidence: ["ثقة منخفضة", "Low confidence"], negative_feedback: ["تقييم سلبي 👎", "Negative rating 👎"], refused: ["مرفوض (خارج الموضوع)", "Refused (off-topic)"] };
  const UCLS = { no_source: "no_source", low_confidence: "filtered", negative_feedback: "error", refused: "refused" };
  const uBadge = (k) => `<span class="aim-ast a-${esc(UCLS[k] || "error")}">${esc(L2(UREASON, k))}</span>`;
  const ctitleRow = (r) => (X.isAr() ? r.course_title_ar || r.course_title_en : r.course_title_en || r.course_title_ar) || r.course_id || "—";
  async function loadUa(more) {
    const u = S.ua, box = body(); if (!box) return;
    const my = ++u.seq;
    if (!more) { u.rows = null; u.sel = new Set(); box.innerHTML = H.loading(); }
    u.loading = true; u.err = "";
    try {
      await Promise.all([ensureAssistants(), loadCourses()]);
      const f = u.f, p = { limit: 50, offset: more ? (u.rows || []).length : 0, sort: f.sort || "recent" };
      ["course", "assistant", "reason", "status", "q"].forEach((k) => { if (f[k] && String(f[k]).trim()) p[k] = String(f[k]).trim(); });
      if (f.from) p.from = dayISO(f.from); if (f.to) p.to = dayISO(f.to, true);
      const r = await rpc("ai_unanswered_admin_list", { p });
      if (my !== u.seq) return;
      u.rows = (more ? u.rows || [] : []).concat(r.rows || []); u.summary = r.summary || null; u.total = r.total || 0; u.more = !!r.has_more;
    } catch (e) { if (my !== u.seq) return; u.err = errMsg(e); }
    u.loading = false; paintUa();
  }
  function uaSelSync() {
    const n = S.ua.sel.size, bar = root && root.querySelector("#aim-uabulk"); if (!bar) return;
    bar.querySelector(".n").textContent = N(n); bar.querySelectorAll("button").forEach((x) => { x.disabled = !n; });
    const all = root.querySelector("#aim-uaall"), rows = S.ua.rows || []; if (all) all.checked = !!rows.length && rows.every((r) => S.ua.sel.has(Number(r.id)));
  }
  function paintUa() {
    const u = S.ua, box = body(); if (!box) return; const f = u.f;
    if (u.err && !u.rows) { box.innerHTML = H.errBox(u.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    const sm = u.summary || {}, br = sm.by_reason || {};
    const stats = `<div class="adm-stats aim-stats">${stat("help", N(sm.total), b("أسئلة مختلفة (حسب الفلاتر)", "Distinct questions (filtered)"), b(N(sm.occurrences) + " مرة سُئلت", N(sm.occurrences) + " times asked"))}
      ${stat("eye", N(sm.new), b("بحاجة إلى مراجعة", "To review"), b(N(sm.reviewed) + " تمت مراجعتها", N(sm.reviewed) + " reviewed"), sm.new ? "sy-warning" : "")}
      ${stat("book", N(br.no_source), b("بلا مصدر في المادة", "No source in material"), b("أضف مصدرًا أو جوابًا معتمدًا", "Add a source or approved answer"))}
      ${stat("msg", N((br.negative_feedback || 0) + (br.low_confidence || 0)), b("تقييم سلبي / ثقة منخفضة", "Negative / low confidence"), b(N(br.refused) + " مرفوض", N(br.refused) + " refused"))}</div>`;
    const asst = (S.as.rows || []).filter((a) => !f.course || a.course_id === f.course);
    const tools = `<div class="adm-tools aim-cvtools">
      <label class="adm-search">${X.ic("search", 18)}<input id="aim-uaq" type="search" value="${esc(f.q)}" placeholder="${b("ابحث في نص السؤال", "Search the question text")}" aria-label="${b("بحث", "Search")}" maxlength="100"></label>
      <select id="aim-uaco" aria-label="${b("الدورة", "Course")}">${opt("", b("كل الدورات", "All courses"), f.course)}${(S.courses || []).map((x) => opt(x.id, ctitleOf(x), f.course)).join("")}</select>
      <select id="aim-uaas" aria-label="${b("المساعد", "Assistant")}">${opt("", b("كل المساعدين", "All assistants"), f.assistant)}${asst.map((a) => opt(a.id, a.name, f.assistant)).join("")}</select>
      <select id="aim-uars" aria-label="${b("السبب", "Reason")}">${opt("", b("كل الأسباب", "All reasons"), f.reason)}${Object.keys(UREASON).map((k) => opt(k, L2(UREASON, k), f.reason)).join("")}</select>
      <select id="aim-uast" aria-label="${b("الحالة", "Status")}">${[["", "كل الحالات", "All statuses"], ["new", "بحاجة إلى مراجعة", "To review"], ["reviewed", "تمت المراجعة", "Reviewed"]].map((x) => opt(x[0], b(x[1], x[2]), f.status)).join("")}</select>
      <select id="aim-uaso" aria-label="${b("الترتيب", "Sort")}">${[["recent", "الأحدث أولًا", "Newest first"], ["count", "الأكثر تكرارًا", "Most asked"], ["oldest", "الأقدم أولًا", "Oldest first"]].map((x) => opt(x[0], b(x[1], x[2]), f.sort)).join("")}</select>
      <label class="aim-dt">${b("من", "From")} <input type="date" id="aim-uafr" value="${esc(f.from)}"></label><label class="aim-dt">${b("إلى", "To")} <input type="date" id="aim-uato" value="${esc(f.to)}"></label></div>`;
    const rows = u.rows || [];
    const bulk = `<div class="aim-bulk" id="aim-uabulk"><label><input type="checkbox" id="aim-uaall" aria-label="${b("تحديد كل المعروض", "Select all shown")}"> ${b("تحديد المعروض", "Select shown")}</label>
      <span>${b("المحدد: ", "Selected: ")}<b class="n">0</b></span>
      <button type="button" class="btn btn-line sm" data-ai="uabulk" data-s="reviewed" disabled>${ic("check", 14)} ${b("تمت المراجعة", "Mark reviewed")}</button>
      <button type="button" class="btn btn-line sm" data-ai="uabulk" data-s="new" disabled>${ic("undo", 14)} ${b("إعادة للمراجعة", "Back to review")}</button>
      <button type="button" class="btn btn-line sm danger" data-ai="uabulk" data-s="delete" disabled>${ic("trash", 14)} ${b("حذف", "Delete")}</button></div>`;
    const tbl = !u.rows ? H.loading() : !rows.length ? `<div class="adm-empty sm">${ic("help", 28)}<p>${b("لا توجد أسئلة مطابقة. هذا خبر جيد: المساعد يجد أجوبة لما يُسأل عنه.", "No matching questions. Good news: the assistant finds answers for what is asked.")}</p></div>` :
      `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th><span class="sr">${b("تحديد", "Select")}</span></th><th>${b("السؤال", "Question")}</th><th>${b("الدورة / المساعد", "Course / assistant")}</th><th>${b("السبب", "Reason")}</th><th>${b("التكرار", "Times")}</th><th>${b("آخر مرة", "Last seen")}</th><th>${b("الحالة", "Status")}</th><th><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${rows.map((r) => `<tr>
        <td><input type="checkbox" data-ai="uasel" data-id="${esc(r.id)}" ${u.sel.has(Number(r.id)) ? "checked" : ""} aria-label="${b("تحديد", "Select")}"></td>
        <td><span dir="auto">${esc(r.question_text)}</span></td><td>${esc(ctitleRow(r))}<small class="aim-sub">${esc(r.assistant_name || "—")}</small></td><td>${uBadge(r.reason)}</td>
        <td>${N(r.count)}</td><td class="sy-nowrap">${esc(dt(r.last_seen))}<small class="aim-sub">${b("أول مرة ", "first ")}${esc(dt(r.first_seen))}</small></td>
        <td><span class="aim-st s-${r.status === "reviewed" ? "active" : "paused"}"><i></i>${r.status === "reviewed" ? b("تمت المراجعة", "Reviewed") : b("بحاجة إلى مراجعة", "To review")}</span></td>
        <td class="sy-nowrap"><button type="button" class="btn btn-line sm" data-ai="kscourse" data-course="${esc(r.course_id)}" title="${b("افتح مصادر هذه الدورة لإضافة جواب معتمد أو مصدر", "Open this course's sources to add an approved answer or a source")}">${ic("plus", 14)} ${b("إضافة جواب", "Add answer")}</button>
          <button type="button" class="btn btn-line sm" data-ai="uacopy" data-id="${esc(r.id)}" aria-label="${b("نسخ السؤال", "Copy question")}">${ic("import", 14)}</button>
          <button type="button" class="btn btn-line sm" data-ai="uamark" data-id="${esc(r.id)}" data-s="${r.status === "reviewed" ? "new" : "reviewed"}">${r.status === "reviewed" ? ic("undo", 14) + " " + b("إعادة", "Reopen") : ic("check", 14) + " " + b("تمت المراجعة", "Reviewed")}</button></td></tr>`).join("")}</tbody></table></div>`;
    box.innerHTML = `${stats}<p class="sy-note sm">${ic("eye", 15)} ${b("السؤال يعود تلقائيًا إلى «بحاجة إلى مراجعة» إذا سُئل مرة أخرى بعد وسمه. نصوص الأسئلة مختصرة (حتى 500 حرف) ومنزوعة الأسرار، ولا ترتبط بمتعلم بعينه.", "A question goes back to “To review” if it is asked again after being marked. Texts are trimmed (up to 500 characters), redacted of secrets, and not linked to a learner.")}</p>
      <div class="adm-list">${tools}${u.err ? `<p class="adm-err" role="alert">${esc(u.err)}</p>` : ""}${rows.length ? bulk : ""}${tbl}</div>
      ${u.more ? `<p class="aim-more"><button type="button" class="btn btn-line sm" data-ai="uamore" ${u.loading ? "disabled" : ""}>${b("تحميل المزيد", "Load more")} (${N(rows.length)} / ${N(u.total)})</button></p>` : ""}`;
    uaSelSync();
  }
  async function uaApply(ids, s) {
    if (!ids.length) return;
    if (s === "delete") {
      const ok = await X.confirmDlg(b("حذف الأسئلة المحددة؟", "Delete the selected questions?"), esc(b("سيُحذف " + ids.length + " سؤال نهائيًا. إن سُئل السؤال مجددًا سيُسجَّل من جديد.", ids.length + " question(s) will be deleted permanently. If asked again it will be recorded again.")), b("حذف", "Delete"), true);
      if (!ok) return;
      try { const r = await rpc("ai_unanswered_delete", { p_ids: ids }); X.toast(b("حُذف ", "Deleted ") + N(r.deleted)); } catch (e) { X.toast(errMsg(e), true); return; }
    } else {
      try { const r = await rpc("ai_unanswered_set_status", { p_ids: ids, p_status: s }); X.toast(b("تم تحديث ", "Updated ") + N(r.updated)); } catch (e) { X.toast(errMsg(e), true); return; }
    }
    S.ua.sel = new Set(); loadUa(false);
  }

  /* =====================================================================  الاستهلاك التفصيلي (المرحلة 4) */
  const GROUPS = [["day", "اليوم", "Day"], ["course", "الدورة", "Course"], ["assistant", "المساعد", "Assistant"], ["model", "النموذج", "Model"], ["kind", "النوع", "Kind"], ["provider", "المزوّد", "Provider"], ["user", "المستخدم", "User"], ["error", "رمز الخطأ", "Error code"]];
  const KINDS = { chat: ["محادثة", "Chat"], embed: ["تضمين (فهرسة/بحث)", "Embedding"], test: ["اختبار اتصال", "Connection test"], admin: ["إدارة/تجربة", "Admin"] };
  function usArgs() {
    const u = S.us, a = rangeArgs(u); if (!a) return null;
    const p = { from: a.p_from, to: a.p_to, tz: a.p_tz };
    ["course", "assistant", "provider", "model", "kind", "ok", "user_q"].forEach((k) => { const v = String(u.f[k] || "").trim(); if (v) p[k] = v; });
    return p;
  }
  async function loadUs() {
    const u = S.us, box = body(); if (!box) return;
    const p = usArgs();
    if (!p) { box.innerHTML = `<p class="adm-err" role="alert">${b("اختر تاريخي البداية والنهاية (البداية قبل النهاية).", "Pick a start and end date (start before end).")}</p>`; return; }
    const my = ++u.seq; u.loading = true; u.err = ""; if (!u.data) box.innerHTML = H.loading(); else paintUs();
    try {
      await Promise.all([ensureAssistants(), loadCourses()]);
      const d = await rpc("ai_usage_summary", { p: Object.assign({ group_by: u.f.group_by || "day" }, p) });
      if (my !== u.seq) return; u.data = d;
    } catch (e) { if (my !== u.seq) return; u.err = errMsg(e); }
    u.loading = false; paintUs();
    if (u.raw.open) loadUsRaw(false);
  }
  async function loadUsRaw(more) {
    const r = S.us.raw, p = usArgs(); if (!p) return;
    const my = ++r.seq; r.loading = true; r.err = ""; if (!more) { r.rows = []; r.next = null; } paintUsRaw();
    try {
      const q = Object.assign({ limit: 50 }, p); delete q.tz;
      if (more && r.next) { q.before_at = r.next.before_at; q.before_id = r.next.before_id; }
      const d = await rpc("ai_usage_logs_list", { p: q });
      if (my !== r.seq) return; r.rows = (more ? r.rows : []).concat(d.rows || []); r.next = d.next || null;
    } catch (e) { if (my !== r.seq) return; r.err = errMsg(e); }
    r.loading = false; paintUsRaw();
  }
  function grpLabel(r, by) {
    const t = X.isAr() ? r.label_ar || r.label_en : r.label_en || r.label_ar;
    if (by === "course") return r.key ? t || r.key : b("(بلا دورة)", "(no course)");
    if (by === "assistant") return r.key ? t || b("(مساعد محذوف)", "(deleted assistant)") : b("(بلا مساعد)", "(no assistant)");
    if (by === "user") return r.key ? t || r.sub || b("(مستخدم محذوف)", "(deleted user)") : b("(بلا مستخدم)", "(no user)");
    if (by === "kind") return KINDS[r.key] ? L2(KINDS, r.key) : r.key;
    if (by === "error") return r.key || b("(بلا خطأ)", "(no error)");
    return r.key || "—";
  }
  const csvCell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csvText = (rows) => "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  function csvDownload(name, rows) {
    const url = URL.createObjectURL(new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function paintUs() {
    const u = S.us, box = body(); if (!box) return; const f = u.f;
    if (u.err && !u.data) { box.innerHTML = H.errBox(u.err, "reload").replace(/data-sy=/g, "data-ai="); return; }
    const d = u.data; if (!d) { box.innerHTML = H.loading(); return; }
    const t = d.totals || {}, by = d.group_by || "day", any = (t.requests || 0) > 0;
    const tools = `<div class="adm-tools aim-cvtools">
      <label class="adm-search">${X.ic("search", 18)}<input id="aim-usu" type="search" value="${esc(f.user_q)}" placeholder="${b("اسم المستخدم أو بريده", "User name or e-mail")}" aria-label="${b("بحث بالمستخدم", "Search user")}" maxlength="100"></label>
      <select id="aim-usco" aria-label="${b("الدورة", "Course")}">${opt("", b("كل الدورات", "All courses"), f.course)}${opt("__none", b("طلبات بلا دورة (اختبارات الاتصال…)", "Requests without a course"), f.course)}${(S.courses || []).map((x) => opt(x.id, ctitleOf(x), f.course)).join("")}</select>
      <select id="aim-usas" aria-label="${b("المساعد", "Assistant")}">${asstOpts(f.assistant, true)}</select>
      <select id="aim-uspr" aria-label="${b("المزوّد", "Provider")}">${opt("", b("كل المزوّدين", "All providers"), f.provider)}${["google", "openai", "anthropic"].map((x) => opt(x, x, f.provider)).join("")}</select>
      <label class="adm-search"><input id="aim-usmo" type="search" dir="ltr" value="${esc(f.model)}" placeholder="${b("النموذج (مطابق تمامًا)", "Model (exact)")}" aria-label="${b("النموذج", "Model")}" maxlength="80"></label>
      <select id="aim-uski" aria-label="${b("النوع", "Kind")}">${opt("", b("كل الأنواع", "All kinds"), f.kind)}${Object.keys(KINDS).map((k) => opt(k, L2(KINDS, k), f.kind)).join("")}</select>
      <select id="aim-usok" aria-label="${b("النتيجة", "Outcome")}">${[["", "ناجح وفاشل", "OK and failed"], ["ok", "الناجح فقط", "OK only"], ["failed", "الفاشل فقط", "Failed only"]].map((x) => opt(x[0], b(x[1], x[2]), f.ok)).join("")}</select>
      <select id="aim-usgb" aria-label="${b("تجميع حسب", "Group by")}">${GROUPS.map((g) => opt(g[0], b("تجميع: " + g[1], "Group: " + g[2]), f.group_by)).join("")}</select></div>`;
    const costSub = t.unpriced_requests ? b(N(t.unpriced_requests) + " طلب بلا سعر (" + N(t.unpriced_tokens) + " رمز) غير محسوب", N(t.unpriced_requests) + " unpriced request(s) (" + N(t.unpriced_tokens) + " tokens) not counted") : b("كل الطلبات التي بها رموز مسعّرة", "Every request with tokens is priced");
    const stats = `<div class="adm-stats aim-stats">
      ${stat("chart", N(t.requests), b("الطلبات", "Requests"), b(N(t.ok) + " ناجح · " + N(t.failed) + " فاشل", N(t.ok) + " ok · " + N(t.failed) + " failed"), t.failed ? "sy-warning" : "")}
      ${stat("list", N((t.input_tokens || 0) + (t.output_tokens || 0)), b("الرموز", "Tokens"), b("دخل " + N(t.input_tokens) + " · خرج " + N(t.output_tokens), "in " + N(t.input_tokens) + " · out " + N(t.output_tokens)))}
      ${stat("gauge", usd(t.cost), b("التكلفة التقديرية (USD)", "Estimated cost (USD)"), costSub, t.unpriced_requests ? "sy-warning" : "")}
      ${stat("spark", t.avg_latency_ms == null ? "—" : `<span dir="ltr">${N(t.avg_latency_ms)} ms</span>`, b("متوسط زمن الطلبات الناجحة", "Avg latency (ok requests)"), t.estimated_token_requests ? b(N(t.estimated_token_requests) + " طلب برموز مقدَّرة وليست من المزوّد", N(t.estimated_token_requests) + " request(s) with estimated, not provider-reported, tokens") : b("الرموز من المزوّد", "Tokens as reported by the provider"))}</div>`;
    const daily = d.daily || [];
    const charts = `<div class="sy-grid2 aim-charts">
      <section class="sy-card"><div class="sy-ch"><h3>${b("الطلبات يوميًا", "Requests per day")}</h3><span class="aim-legend"><i class="lg-ok"></i>${b("ناجح", "OK")} <i class="lg-bad"></i>${b("فاشل", "Failed")}</span></div>${any ? barsChart(daily) : emptyChart()}</section>
      <section class="sy-card"><div class="sy-ch"><h3>${b("الرموز عبر الزمن", "Tokens over time")}</h3><span class="aim-legend"><i class="lg-in"></i>${b("دخل", "Input")} <i class="lg-out"></i>${b("خرج", "Output")}</span></div>${any ? lineChart(daily) : emptyChart()}</section></div>`;
    const gs = d.groups || [], max = Math.max(0, ...gs.map((g) => Number(g.cost) || 0));
    const gname = (GROUPS.find((g) => g[0] === by) || GROUPS[0]);
    const gtbl = !gs.length ? `<div class="adm-empty sm">${ic("chart", 28)}<p>${b("لا توجد طلبات مطابقة في هذه الفترة.", "No matching requests in this period.")}</p></div>` :
      `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th>${b(gname[1], gname[2])}</th><th>${b("الطلبات", "Requests")}</th><th>${b("فاشل", "Failed")}</th><th>${b("دخل", "In")}</th><th>${b("خرج", "Out")}</th><th>${b("التكلفة", "Cost")}</th><th>${b("زمن متوسط", "Avg latency")}</th></tr></thead><tbody>${gs.map((g) => {
        const pct = max ? Math.max(2, (Number(g.cost) || 0) / max * 100) : 0, lbl = grpLabel(g, by);
        return `<tr><td><span dir="auto">${esc(lbl)}</span>${g.sub && by !== "course" ? `<small class="aim-sub" dir="ltr">${esc(g.sub)}</small>` : ""}</td><td>${N(g.requests)}</td><td>${g.failed ? `<b class="aim-warn">${N(g.failed)}</b>` : "0"}</td><td>${N(g.input_tokens)}</td><td>${N(g.output_tokens)}</td>
          <td class="sy-nowrap"><span class="cb aim-inl"><i style="width:${pct.toFixed(1)}%"></i></span> ${usd(g.cost)}${g.unpriced ? ` <em class="aim-warn" title="${b("طلبات بلا سعر غير محسوبة", "Unpriced requests not counted")}">+${N(g.unpriced)}?</em>` : ""}</td><td dir="ltr">${g.avg_latency_ms == null ? "—" : N(g.avg_latency_ms) + " ms"}</td></tr>`;
      }).join("")}</tbody></table></div>${d.truncated ? `<p class="sy-muted">${b("عُرضت أول 400 مجموعة فقط؛ ضيّق الفترة أو الفلاتر.", "Only the first 400 groups are shown; narrow the period or filters.")}</p>` : ""}`;
    box.innerHTML = `${tools}${u.err ? `<p class="adm-err" role="alert">${esc(u.err)}</p>` : ""}${stats}${charts}
      <section class="sy-card aim-mt"><div class="sy-ch"><h3>${b("التفصيل حسب: ", "Breakdown by: ")}${b(gname[1], gname[2])}</h3><button type="button" class="btn btn-line sm" data-ai="uscsv" ${gs.length ? "" : "disabled"}>${ic("import", 14)} ${b("تصدير CSV", "Export CSV")}</button></div>${gtbl}</section>
      <section class="sy-card aim-mt"><div class="sy-ch"><h3>${b("سجل الطلبات", "Request log")}</h3><button type="button" class="btn btn-line sm" data-ai="usraw">${S.us.raw.open ? b("إخفاء", "Hide") : b("عرض السجل", "Show log")}</button></div><div id="aim-usraw">${S.us.raw.open ? "" : `<p class="sy-muted">${b("كل طلب للمزوّد (بلا أي نص أسئلة أو أجوبة). يُحمَّل عند الطلب.", "Every provider request (never any question or answer text). Loaded on demand.")}</p>`}</div></section>
      <div class="aim-tip" role="status" aria-live="polite" hidden></div>
      <p class="sy-muted aim-foot">${b("الفترة", "Period")}: ${esc(dt(d.range && d.range.from))} → ${esc(dt(d.range && d.range.to))} · ${b("المنطقة الزمنية", "Time zone")}: ${esc(d.range && d.range.tz)} · ${b("يشمل اختبارات الاتصال والفهرسة.", "Includes connection tests and indexing.")}</p>`;
    if (u.raw.open) paintUsRaw();
  }
  function paintUsRaw() {
    const r = S.us.raw, box = root && root.querySelector("#aim-usraw"); if (!box || !r.open) return;
    if (r.err && !r.rows.length) { box.innerHTML = `<p class="adm-err" role="alert">${esc(r.err)}</p>`; return; }
    if (r.loading && !r.rows.length) { box.innerHTML = H.loading(); return; }
    if (!r.rows.length) { box.innerHTML = `<div class="adm-empty sm">${ic("list", 28)}<p>${b("لا توجد طلبات مطابقة.", "No matching requests.")}</p></div>`; return; }
    box.innerHTML = `<div class="adm-tblw"><table class="adm-tbl aim-tbl"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("النوع", "Kind")}</th><th>${b("النموذج", "Model")}</th><th>${b("الدورة / المساعد", "Course / assistant")}</th><th>${b("المستخدم", "User")}</th><th>${b("الرموز", "Tokens")}</th><th>${b("الزمن", "Latency")}</th><th>${b("التكلفة", "Cost")}</th><th>${b("النتيجة", "Outcome")}</th></tr></thead><tbody>${r.rows.map((x) => `<tr>
      <td class="sy-nowrap">${esc(dt(x.created_at))}</td><td>${esc(L2(KINDS, x.kind))}</td><td dir="ltr">${esc(x.provider)}<small class="aim-sub">${esc(x.model || "—")}</small></td>
      <td>${esc(x.course_id ? ctitleRow(x) : "—")}<small class="aim-sub">${esc(x.assistant_name || "—")}</small></td><td>${esc(x.user_name || "—")}<small class="aim-sub" dir="ltr">${esc(x.user_email || "")}</small></td>
      <td dir="ltr">${N(x.input_tokens)} / ${N(x.output_tokens)}${x.tokens_estimated ? ` <em class="aim-warn" title="${b("رموز مقدَّرة", "Estimated tokens")}">~</em>` : ""}</td><td dir="ltr">${x.latency_ms == null ? "—" : N(x.latency_ms) + " ms"}</td><td>${x.cost == null ? ((x.input_tokens || 0) + (x.output_tokens || 0) > 0 ? `<em class="aim-warn">${b("بلا سعر", "unpriced")}</em>` : "—") : usd(x.cost)}</td>
      <td>${x.ok ? b("ناجح", "OK") : `<b class="aim-warn">${b("فاشل", "Failed")}</b><small class="aim-sub" dir="ltr">${esc(x.error_code || "")}</small>`}</td></tr>`).join("")}</tbody></table></div>
      <p class="aim-more">${r.next ? `<button type="button" class="btn btn-line sm" data-ai="usrawmore" ${r.loading ? "disabled" : ""}>${b("تحميل المزيد", "Load more")}</button> ` : ""}<button type="button" class="btn btn-line sm" data-ai="usrawcsv">${ic("import", 14)} ${b("تصدير المحمَّل CSV", "Export loaded rows CSV")} (${N(r.rows.length)})</button></p>`;
  }
  /* نقرات الصفحتين الجديدتين: يعيد true إذا عالج الإجراء */
  function uaUsClick(a, t) {
    if (a === "uamore") { loadUa(true); return true; }
    if (a === "uamark") { uaApply([Number(t.dataset.id)], t.dataset.s); return true; }
    if (a === "uabulk") { uaApply(Array.from(S.ua.sel), t.dataset.s); return true; }
    if (a === "uacopy") {
      const r = (S.ua.rows || []).find((x) => String(x.id) === t.dataset.id); if (!r) return true;
      const ok = () => X.toast(b("نُسخ السؤال.", "Question copied."));
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.question_text).then(ok, () => X.toast(b("تعذّر النسخ.", "Could not copy."), true)); else X.toast(b("تعذّر النسخ.", "Could not copy."), true);
      return true;
    }
    if (a === "usraw") { const r = S.us.raw; r.open = !r.open; paintUs(); if (r.open) loadUsRaw(false); return true; }
    if (a === "usrawmore") { loadUsRaw(true); return true; }
    if (a === "uscsv") {
      const d = S.us.data; if (!d) return true; const by = d.group_by || "day";
      csvDownload("ai-usage-" + by + "-" + ymd(new Date()) + ".csv", [[by, "key", "requests", "ok", "failed", "input_tokens", "output_tokens", "cost_usd", "unpriced_requests", "avg_latency_ms", "estimated_token_requests"]]
        .concat((d.groups || []).map((g) => [grpLabel(g, by), g.key, g.requests, g.ok, g.failed, g.input_tokens, g.output_tokens, g.cost, g.unpriced, g.avg_latency_ms, g.estimated])));
      return true;
    }
    if (a === "usrawcsv") {
      csvDownload("ai-usage-requests-" + ymd(new Date()) + ".csv", [["time", "kind", "provider", "model", "course", "assistant", "user_email", "input_tokens", "output_tokens", "tokens_estimated", "latency_ms", "cost_usd", "ok", "error_code"]]
        .concat(S.us.raw.rows.map((x) => [x.created_at, x.kind, x.provider, x.model, x.course_id, x.assistant_name, x.user_email, x.input_tokens, x.output_tokens, x.tokens_estimated, x.latency_ms, x.cost, x.ok, x.error_code])));
      return true;
    }
    return false;
  }

  /* =====================================================================  الأحداث */
  let qt = null;
  function onClick(e) {
    const t = e.target.closest("[data-ai]"); if (!t || !root.contains(t)) return;
    const a = t.dataset.ai, k = cur();
    if (a === "reload") { if (k === "overview") loadOverview(); else if (k === "assistants") { S.courses = null; loadAssistants(); } else if (k === "providers") loadProviders(); else if (k === "sources") { S.courses = null; KS.asst = null; KS.mat = {}; kickPoll(); loadSources(false); } else if (k === "instructions") { S.as.rows = null; loadIns(); } else if (k === "playground") { S.as.rows = null; S.pv.data = null; loadPg(); } else if (k === "conversations") { S.as.rows = null; loadCv(false); } else if (k === "unanswered") { S.as.rows = null; S.courses = null; loadUa(false); } else if (k === "usage") { S.as.rows = null; S.courses = null; loadUs(); } else loadLogs(false); return; }
    if (a === "gotab") { e.preventDefault(); const nb = document.querySelector('[data-sec="ai:' + t.dataset.t + '"]'); if (nb) nb.click(); return; }
    if (a === "usrange") { S.us.range = t.dataset.r; const rb = root.querySelector(".aim-range"); if (rb) rb.innerHTML = rangeBar(S.us, "us"); if (S.us.range !== "custom") loadUs(); return; }
    if (a === "usapply") { S.us.from = (root.querySelector("#aim-from") || {}).value || ""; S.us.to = (root.querySelector("#aim-to") || {}).value || ""; loadUs(); return; }
    if (/^(ua|us)[a-z]+$/.test(a) && uaUsClick(a, t)) return;
    if (a === "instpl") { const tp = TPL.find((x) => x[0] === t.dataset.t), ta = root.querySelector("#aim-itx"); if (!tp || !ta) return; const go = () => { ta.value = tp[3]; S.ins.text = ta.value; S.ins.dirty = true; root.querySelector("#aim-icnt").textContent = N(ta.value.length) + " / 20,000"; ta.focus(); }; if (ta.value.trim() && ta.value.trim() !== tp[3]) X.confirmDlg(b("استبدال النص الحالي؟", "Replace the current text?"), esc(b("سيملأ القالب المحرر فقط؛ لن يُحفظ أو يُنشر حتى تضغط حفظ أو اعتماد.", "The template only fills the editor; nothing is saved or published until you save or approve.")), b("استبدال", "Replace"), false).then((ok) => { if (ok) go(); }); else go(); return; }
    if (a === "insdraft") return insSave(false);
    if (a === "inspub") return insSave(true);
    if (a === "insview" || a === "insload" || a === "insrestore") {
      const v = insVersion(t.dataset.vid); if (!v) return;
      if (a === "insview") { const d = H.wide(X.dialog(`<div class="adm-dlgf"><h3>v${N(v.version)} · ${esc(dt(v.created_at))}</h3><pre class="aim-ipre" dir="auto">${esc(v.text)}</pre><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`)); d.querySelector("[data-close]").onclick = () => d.close(); return; }
      if (a === "insload") { const ta = root.querySelector("#aim-itx"); ta.value = v.text; S.ins.text = v.text; S.ins.dirty = true; root.querySelector("#aim-icnt").textContent = N(v.text.length) + " / 20,000"; ta.focus(); X.toast(b("نُسخت إلى المحرر (لم تُحفظ بعد).", "Copied to the editor (not saved yet).")); return; }
      return X.confirmDlg(b("استعادة ونشر v", "Restore & publish v") + v.version + "?", esc(b("ستُنشر نسخة جديدة مطابقة لـ v" + v.version + " وتصبح هي المستخدمة مع المتعلمين فورًا. تبقى المسودة كما هي.", "A new version identical to v" + v.version + " is published and used with learners immediately. The draft is kept.")), b("استعادة ونشر", "Restore & publish"), false)
        .then(async (ok) => { if (!ok) return; try { const r = await rpc("ai_instructions_restore", { p_version: v.id, p_note: null }); X.toast(b("نُشرت النسخة v", "Published v") + r.version); S.as.rows = null; loadIns(); } catch (x) { X.toast(errMsg(x), true); } });
    }
    if (a === "pgopen") { e.preventDefault(); S.pg.aid = S.ins.aid; S.pg.src = "draft"; S.pg.turns = []; S.pg.conv = null; const nb = document.querySelector('[data-sec="ai:playground"]'); if (nb) nb.click(); return; }
    if (a === "pgnew") { S.pg.turns = []; S.pg.conv = null; paintPg(); return; }
    if (a === "pgapprove") return pgApprove();
    if (a === "cvmore") return loadCv(true);
    if (a === "cvopen") return cvOpen(t.dataset.cid);
    if (a === "cvassistant") { e.preventDefault(); S.cv.f.assistant = t.dataset.aid; S.cv.f.course = ""; const nb = document.querySelector('[data-sec="ai:conversations"]'); if (nb) nb.click(); return; }
    if (a === "kscourse") { e.preventDefault(); KS.f = { course: t.dataset.course || "", assistant: "", status: "", approved: "", q: "" }; KS.rows = null; const nb = document.querySelector('[data-sec="ai:sources"]'); if (nb) nb.click(); return; }
    if (a === "ksadd") return addDialog();
    if (a === "ksvideos") return videoTextsDialog();
    if (a === "ksimport") return importDialog();
    if (a === "kscontent") return courseContentDialog();
    if (a === "ksmore") return loadSources(true, true);
    const ks = t.dataset.kid && (KS.rows || []).find((x) => x.id === t.dataset.kid);
    if (ks && /^ks(det|approve|unapprove|reindex|process|cancel|replace|edit|meta|del)$/.test(a)) {
      return ksAction(a, ks);
    }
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
    const lm = { "aim-llv": "level", "aim-lsr": "source", "aim-lfr": "from", "aim-lto": "to" }[id]; if (lm) { S.lg.f[lm] = e.target.value; loadLogs(false); return; }
    const km = { "aim-kco": "course", "aim-kas": "assistant", "aim-kst": "status", "aim-kap": "approved" }[id];
    if (km) { KS.f[km] = e.target.value; if (km === "course") KS.f.assistant = ""; loadSources(false); }
    if (id === "aim-isel") {
      const to = e.target.value, go = () => { S.ins.aid = to; loadIns(); };
      if (S.ins.dirty) X.confirmDlg(b("تجاهل التعديلات غير المحفوظة؟", "Discard unsaved changes?"), "", b("تجاهل", "Discard"), true).then((ok) => { if (ok) go(); else e.target.value = S.ins.aid; }); else go();
      return;
    }
    if (id === "aim-pga") { S.pg.aid = e.target.value; S.pg.conv = null; S.pg.turns = []; S.pg.model = ""; paintPg(); return; }
    if (["aim-pgi", "aim-pgm", "aim-pgc", "aim-pgm2"].includes(id)) { pgReadForm(); if (id !== "aim-pgm2") S.pg.conv = null; paintPg(); return; }
    if (e.target.dataset && e.target.dataset.ai === "uasel") { const id = Number(e.target.dataset.id); if (e.target.checked) S.ua.sel.add(id); else S.ua.sel.delete(id); uaSelSync(); return; }
    if (id === "aim-uaall") { (S.ua.rows || []).forEach((r) => { if (e.target.checked) S.ua.sel.add(Number(r.id)); else S.ua.sel.delete(Number(r.id)); }); paintUa(); return; }
    const uam = { "aim-uaco": "course", "aim-uaas": "assistant", "aim-uars": "reason", "aim-uast": "status", "aim-uaso": "sort", "aim-uafr": "from", "aim-uato": "to" }[id];
    if (uam) { S.ua.f[uam] = e.target.value; if (uam === "course") S.ua.f.assistant = ""; loadUa(false); return; }
    const usm = { "aim-usco": "course", "aim-usas": "assistant", "aim-uspr": "provider", "aim-uski": "kind", "aim-usok": "ok", "aim-usgb": "group_by" }[id];
    if (usm) { S.us.f[usm] = e.target.value; loadUs(); return; }
    const cm = { "aim-cvco": "course", "aim-cvas": "assistant", "aim-cvr": "rating", "aim-cvs": "answer_status", "aim-cvm": "mode", "aim-cvf": "from", "aim-cvt": "to" }[id];
    if (cm) { S.cv.f[cm] = e.target.value; loadCv(false); }
  }
  function onInput(e) {
    if (e.target.id === "aim-q") { S.as.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => { const pos = e.target.selectionStart; paintAssistants(); const i = root.querySelector("#aim-q"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (z) { /* ignore */ } } }, 200); }
    if (e.target.id === "aim-lq") { S.lg.f.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => loadLogs(false), 300); }
    if (e.target.id === "aim-kq") { KS.f.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => loadSources(false), 350); }
    if (e.target.id === "aim-itx") { S.ins.text = e.target.value; S.ins.dirty = true; const c = root.querySelector("#aim-icnt"); if (c) c.textContent = N(e.target.value.length) + " / 20,000"; }
    if (e.target.id === "aim-pgq") { const c = root.querySelector("#aim-pgcnt"); if (c) c.textContent = e.target.value.length + " / 2000"; }
    if (e.target.id === "aim-pgo") S.pg.override = e.target.value;
    const uaq = { "aim-uaq": [S.ua.f, "q", () => loadUa(false)], "aim-usmo": [S.us.f, "model", () => loadUs()], "aim-usu": [S.us.f, "user_q", () => loadUs()] }[e.target.id];
    if (uaq) { uaq[0][uaq[1]] = e.target.value; clearTimeout(qt); qt = setTimeout(() => { const pos = e.target.selectionStart, idn = e.target.id; Promise.resolve(uaq[2]()).then(() => { const i = root && root.querySelector("#" + idn); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (z) { /* ignore */ } } }); }, 400); return; }
    const cq = { "aim-cvu": "user_q", "aim-cvk": "keyword" }[e.target.id];
    if (cq) { S.cv.f[cq] = e.target.value; clearTimeout(qt); qt = setTimeout(() => { const pos = e.target.selectionStart, idn = e.target.id; loadCv(false).then(() => { const i = root && root.querySelector("#" + idn); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (z) { /* ignore */ } } }); }, 400); }
  }
  document.addEventListener("keydown", (e) => {
    if (!root || e.target.id !== "aim-pgq" || !root.contains(e.target)) return;
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); const f = root.querySelector("#aim-pgf"); if (f) pgSend(f); }
  });
  /* النماذج داخل الصفحة (المفتاح والسعر) */
  document.addEventListener("submit", (e) => {
    if (!root || !root.contains(e.target)) return;
    if (e.target.id === "aim-keyf") { e.preventDefault(); keySave(e.target); }
    else if (e.target.id === "aim-prf") { e.preventDefault(); addPrice(e.target); }
    else if (e.target.id === "aim-ktf") { e.preventDefault(); runTest(e.target); }
    else if (e.target.id === "aim-pgf") { e.preventDefault(); pgSend(e.target); }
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
    _test: { S, rangeArgs, barsChart, lineChart, courseChart, testHtml, errMsg, TABS, ksRow, kerr, ksArgs, pgTurn, chatStats, TPL, cerr, UREASON, usArgs, csvText, grpLabel }
  };
})();
