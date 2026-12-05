/* المساعد الذكي للمتعلم (المرحلة 3) + عارض Markdown آمن مشترك مع ساحة التجربة في الإدارة.
   - renderMd(text, {tables}): يهرب كل النص أولًا ثم يبني وسومًا ثابتة فقط (عريض، قوائم، عناوين، أسطر، كود سطري وكتل كود مسوَّرة،
     أرقام المصادر [n]، وجداول إن سُمح). لا روابط ولا HTML من النموذج إطلاقًا.
   - AICHAT.mount(el, {pid, status}): واجهة المحادثة داخل صفحة الدورة. الإتاحة يقرّرها الخادم (ai_course_assistant_status
     والدالة ai-chat تعيد التحقق من الاشتراك في كل رسالة)؛ لا يُوثق بالمتصفح.
   - المتعلم يقرأ محادثاته فقط (ai_my_conversations / ai_conversation_messages) ويقيّم إجاباته (ai_feedback_submit).
   - المظهر في css/ai-chat.css: رأس بلون الدورة، صور رمزية، فقاعات، اقتراحات بداية، مصادر مرقّمة، مربع إدخال متمدّد، وضع داكن.
     النصوص ثنائية اللغة حسب أقرب [lang] والاتجاه حسب أقرب [dir]؛ أصناف المتعلم الخاصة بادئتها aic- (لا تصادم مع أنماط التكاملات). */
(function (root) {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  /* ---------- Markdown آمن ---------- */
  function inline(s) {
    // s مهرَّب مسبقًا؛ نضيف وسومًا ثابتة فقط
    return s
      .replace(/`([^`\n]{1,200})`/g, "<code>$1</code>")
      .replace(/\*\*([^*\n][^*\n]*?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])\*([^*\s][^*\n]*?)\*(?=[\s).,!?؟،:]|$)/g, "$1<em>$2</em>")
      .replace(/\[(\d{1,2})\]/g, '<sup class="ai-cite">[$1]</sup>');
  }
  function renderMd(text, opt) {
    const o = opt || {};
    const lines = esc(String(text == null ? "" : text).replace(/\r\n?/g, "\n")).split("\n");
    const out = []; let i = 0, para = [];
    const flush = () => { if (para.length) { out.push("<p>" + para.map(inline).join("<br>") + "</p>"); para = []; } };
    const isRow = (l) => /^\s*\|.*\|\s*$/.test(l);
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { flush(); i++; continue; }
      let m;
      /* كتلة كود مسوَّرة (``` أو ~~~): المحتوى مهرَّب أصلًا ولا يُطبَّق عليه أي تنسيق؛ وسم اللغة حروف آمنة فقط */
      if ((m = l.match(/^\s{0,3}(`{3,}|~{3,})\s*([\w#+.-]{0,20})\s*$/))) {
        flush(); const end = m[1].charAt(0) === "`" ? /^\s{0,3}`{3,}\s*$/ : /^\s{0,3}~{3,}\s*$/, body = []; i++;
        while (i < lines.length && !end.test(lines[i])) { body.push(lines[i]); i++; }
        i++;
        out.push('<pre class="aic-code" dir="ltr"' + (m[2] ? ' data-lang="' + m[2] + '"' : "") + "><code>" + body.join("\n") + "</code></pre>");
        continue;
      }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); out.push("<hr>"); i++; continue; }
      if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.+)$/))) { flush(); const t = m[1].length <= 2 ? "h4" : "h5"; out.push("<" + t + ">" + inline(m[2].replace(/\s+#+\s*$/, "")) + "</" + t + ">"); i++; continue; }
      if (/^\s*[-*•]\s+/.test(l)) { flush(); const li = []; while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) { li.push("<li>" + inline(lines[i].replace(/^\s*[-*•]\s+/, "")) + "</li>"); i++; } out.push("<ul>" + li.join("") + "</ul>"); continue; }
      if (/^\s*\d{1,3}[.)]\s+/.test(l)) { flush(); const st = parseInt(l.match(/\d{1,3}/)[0], 10), li = []; while (i < lines.length && /^\s*\d{1,3}[.)]\s+/.test(lines[i])) { li.push("<li>" + inline(lines[i].replace(/^\s*\d{1,3}[.)]\s+/, "")) + "</li>"); i++; } out.push("<ol" + (st > 1 ? ' start="' + st + '"' : "") + ">" + li.join("") + "</ol>"); continue; }
      if (o.tables && isRow(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        flush();
        const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
        const head = cells(l); i += 2; const body = [];
        while (i < lines.length && isRow(lines[i])) { body.push(cells(lines[i])); i++; }
        out.push('<div class="ai-tw"><table class="ai-tbl"><thead><tr>' + head.map((c) => "<th>" + c + "</th>").join("") + "</tr></thead><tbody>" + body.map((r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>");
        continue;
      }
      para.push(l); i++;
    }
    flush();
    return out.join("");
  }

  /* ---------- رسائل الأخطاء ---------- */
  const ERR = {
    not_subscribed: "المساعد الذكي متاح لمشتركي هذه الدورة فقط.",
    assistant_unavailable: "المساعد الذكي غير متاح لهذه الدورة حاليًا.",
    account_inactive: "حسابك غير مفعّل حاليًا. تواصل مع الإدارة.",
    rate_limited: "أرسلت رسائل كثيرة في وقت قصير. انتظر قليلًا ثم حاول مجددًا.",
    budget_exceeded: "تم بلوغ حد استخدام المساعد لهذه الفترة. حاول لاحقًا.",
    provider_busy: "خدمة الذكاء الاصطناعي مشغولة الآن. حاول بعد دقيقة.",
    provider_error: "تعذّر الحصول على إجابة الآن. حاول مرة أخرى بعد قليل.",
    message_too_long: "الرسالة أطول من 2000 حرف.",
    invalid_message: "اكتب سؤالك أولًا.",
    conversation_not_found: "لم تعد هذه المحادثة متاحة. ابدأ محادثة جديدة.",
    unauthorized: "انتهت الجلسة. سجّل الدخول مجددًا.",
    network: "تعذّر الاتصال بالخادم. تحقّق من الإنترنت ثم حاول مجددًا."
  };
  const ERR_EN = {
    not_subscribed: "The AI assistant is available to subscribers of this course only.",
    assistant_unavailable: "The AI assistant isn't available for this course right now.",
    account_inactive: "Your account isn't active right now. Please contact the administration.",
    rate_limited: "You've sent many messages in a short time. Please wait a moment and try again.",
    budget_exceeded: "The assistant's usage limit for this period has been reached. Please try later.",
    provider_busy: "The AI service is busy right now. Please try again in a minute.",
    provider_error: "Couldn't get an answer right now. Please try again shortly.",
    message_too_long: "The message is longer than 2000 characters.",
    invalid_message: "Please type your question first.",
    conversation_not_found: "This conversation is no longer available. Start a new one.",
    unauthorized: "Your session has expired. Please sign in again.",
    network: "Couldn't reach the server. Check your connection and try again."
  };
  const errText = (code, en) => { const M = en ? ERR_EN : ERR; return own(M, code) ? M[code] : M.provider_error; };
  /* نوع الشريط: warn (انتظر وحاول) · lock (غير متاح لك) · err (غير ذلك) */
  const KIND = { rate_limited: "warn", budget_exceeded: "warn", provider_busy: "warn", not_subscribed: "lock", assistant_unavailable: "lock", account_inactive: "lock", unauthorized: "lock" };

  async function callChat(body) {
    const cfg = root.SUPABASE_CFG || {}, c = root.CLOUD;
    if (!c || !c.client) { const e = new Error("unauthorized"); e.code = "unauthorized"; throw e; }
    const { data } = await c.client.auth.getSession(); const tok = data && data.session && data.session.access_token;
    if (!tok) { const e = new Error("unauthorized"); e.code = "unauthorized"; throw e; }
    let res; try { res = await fetch(cfg.url + "/functions/v1/ai-chat", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(body) }); }
    catch (z) { const e = new Error("network"); e.code = "network"; throw e; }
    let j = null; try { j = await res.json(); } catch (z) { /* ignore */ }
    if (!res.ok || !j || j.ok === false) { const e = new Error((j && j.error_code) || "provider_error"); e.code = (j && j.error_code) || (res.status === 401 ? "unauthorized" : "provider_error"); e.http = res.status; e.body = j; throw e; }
    return j;
  }

  /* ---------- أدوات الواجهة ---------- */
  const IC = {
    spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    arrowDn: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    thumbUp: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
    thumbDn: '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>',
    warn: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    quiz: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    compare: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>'
  };
  const svg = (p, s) => '<svg class="aic-i" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + p + "</svg>";
  /* اللغة والاتجاه من أقرب عنصر يحملهما (المسار يضبط #view)، وإلا من <html> */
  const attr = (el, a, d) => { try { const n = el.closest("[" + a + "]"); return String((n && n.getAttribute(a)) || (root.document && root.document.documentElement.getAttribute(a)) || d).toLowerCase(); } catch (z) { return d; } };
  const langOf = (el) => (attr(el, "lang", "ar").indexOf("en") === 0 ? "en" : "ar");
  const dirOf = (el) => (attr(el, "dir", "rtl") === "ltr" ? "ltr" : "rtl");
  const fmtT = (d, en) => { try { return new Date(d).toLocaleString(en ? "en-GB" : "ar-EG-u-nu-latn", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (z) { return ""; } };

  /* ---------- واجهة المحادثة ---------- */
  function mount(el, o) {
    const st = o.status || {}, pid = o.pid, rpc = (fn, a) => root.CLOUD.client.rpc(fn, a);
    const en = langOf(el) === "en", dir = dirOf(el), b = (ar, e) => (en ? e : ar), E = (c) => errText(c, en);
    const S = { conv: null, msgs: [], convs: [], busy: false, tables: true, showSrc: st.show_sources !== false };
    let locked = false;
    const name = String(st.name || b("المساعد الذكي", "AI Assistant"));
    const nm = String((root.LMS && root.LMS.S && root.LMS.S.name) || (root.CLOUD && root.CLOUD.profile && root.CLOUD.profile.full_name) || "").trim();
    const first = nm && nm.indexOf("@") < 0 ? nm.split(/\s+/)[0] : "";
    const welcomeTxt = st.welcome_message || (first ? b("مرحبًا " + first + "!", "Hi " + first + "!") : b("مرحبًا!", "Hi there!")) + " " + b("أنا مساعد هذه الدورة. اسألني عن أي مفهوم في مادتها وسأجيبك مع ذكر المصدر.", "I'm this course's assistant. Ask me about any concept in its material and I'll answer with the source.");
    const T = { ready: b("جاهز للإجابة من مادة الدورة", "Ready · answers from the course material"), busy: b("يكتب الآن…", "Typing…"), off: b("غير متاح حاليًا", "Currently unavailable") };
    const NOTE = { no_source: b("لم يُعثر على الإجابة في مادة الدورة", "Not found in the course material"), refused: b("خارج نطاق المساعد", "Outside the assistant's scope"), filtered: b("لم تُعرض إجابة", "No answer was shown"), error: b("خطأ", "Error") };
    /* اقتراحات البداية عامة (لا تعتمد على قدرات المساعد) وتكتفي بتعبئة مربع الإدخال دون إرسال */
    const SUGS = [
      [IC.list, b("لخّص لي درسًا من الدورة", "Summarize a lesson for me"), b("لخّص لي درس: ", "Summarize this lesson: ")],
      [IC.bulb, b("اشرح لي مفهومًا ببساطة", "Explain a concept simply"), b("اشرح لي ببساطة مفهوم: ", "Explain this concept simply: ")],
      [IC.quiz, b("اختبرني بأسئلة تدريبية", "Quiz me with practice questions"), b("اختبرني بأسئلة تدريبية عن: ", "Quiz me with practice questions on: ")],
      [IC.compare, b("قارن بين مفهومين", "Compare two concepts"), b("قارن لي بين ", "Compare ")]
    ];
    el.innerHTML = `<section class="ai-chat" dir="${dir}" lang="${en ? "en" : "ar"}" data-state="ready" aria-label="${esc(name)}">
      <header class="aic-head"><span class="aic-av" aria-hidden="true"><img src="assets/ai-assistant.webp" alt="" width="48" height="48" decoding="async"></span>
        <div class="aic-ht"><h3>${esc(name)}</h3><p class="aic-status"><i class="aic-dot" aria-hidden="true"></i><span class="aic-stt">${T.ready}</span></p></div>
        <div class="aic-acts"><button type="button" class="aic-hb" data-ai-hist aria-expanded="false" aria-controls="ai-hist">${svg(IC.clock, 18)}<span>${b("محادثاتي", "History")}</span></button><button type="button" class="aic-hb aic-hb-new" data-ai-new>${svg(IC.plus, 18)}<span>${b("محادثة جديدة", "New chat")}</span></button></div></header>
      <div class="aic-hist" id="ai-hist" hidden><p class="aic-hmsg">${b("جارٍ التحميل…", "Loading…")}</p></div>
      <div class="aic-main"><div class="ai-log" role="log" aria-live="polite" aria-relevant="additions" aria-label="${b("المحادثة", "Conversation")}"></div>
        <button type="button" class="aic-jump" hidden aria-label="${b("الانتقال إلى آخر رسالة", "Jump to the latest message")}">${svg(IC.arrowDn, 18)}</button></div>
      <p class="aic-alert" role="alert" hidden>${svg(IC.warn, 18)}<span class="aic-alert-t"></span></p>
      <form class="ai-form is-empty" novalidate><label class="sr" for="ai-in">${b("سؤالك للمساعد", "Your question for the assistant")}</label>
        <div class="aic-box"><textarea id="ai-in" rows="1" maxlength="2000" dir="auto" enterkeyhint="send" placeholder="${b("اكتب سؤالك عن محتوى الدورة…", "Ask about this course's material…")}"></textarea>
          <button type="submit" class="aic-send" aria-label="${b("إرسال", "Send")}">${svg(IC.send, 20)}</button></div>
        <div class="ai-fbar"><small class="aic-hint">${b("Enter للإرسال · Shift+Enter لسطر جديد", "Enter to send · Shift+Enter for a new line")}</small><small class="ai-cnt" aria-live="off">0 / 2000</small></div>
        <p class="aic-disc">${b("يجيب من مادة هذه الدورة ويذكر مصادره. قد يخطئ؛ راجع المادة عند الشك.", "Answers come from this course's material, with sources. It can make mistakes, so double-check the material when in doubt.")}</p></form></section>`;
    const $ = (q) => el.querySelector(q), chat = $(".ai-chat"), log = $(".ai-log"), ta = $("#ai-in"), alertEl = $(".aic-alert"), alertT = $(".aic-alert-t"), form = $(".ai-form"), sendBtn = $(".aic-send"), jump = $(".aic-jump"), stt = $(".aic-stt"), newBtn = $("[data-ai-new]"), cntEl = $(".ai-cnt");
    const showErr = (m, kind) => { alertT.textContent = m || ""; alertEl.hidden = !m; alertEl.className = "aic-alert" + (m && kind ? " is-" + kind : ""); };
    const setState = (s) => { chat.dataset.state = s; stt.textContent = s === "busy" ? T.busy : s === "locked" ? T.off : T.ready; };
    const setBusy = (v) => { S.busy = v; sendBtn.disabled = v || locked; sendBtn.classList.toggle("is-busy", v); sendBtn.setAttribute("aria-busy", String(v)); newBtn.disabled = v; setState(locked ? "locked" : v ? "busy" : "ready"); };
    const lock = () => { locked = true; ta.disabled = true; sendBtn.disabled = true; chat.classList.add("is-locked"); setState("locked"); };

    /* ---- التمرير: إلى آخر رسالة بسلاسة (إلا مع تقليل الحركة)، وزر انتقال حين يبتعد المتعلم عن النهاية ---- */
    const reduce = () => { try { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (z) { return false; } };
    const near = () => log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    const scrollY = (top, smooth) => { if (smooth && !reduce() && log.scrollTo) { try { log.scrollTo({ top, behavior: "smooth" }); return; } catch (z) { /* متصفح قديم */ } } log.scrollTop = top; };
    const toBottom = (smooth) => scrollY(log.scrollHeight, smooth);
    const updJump = () => { jump.hidden = near() || !S.msgs.length; };
    /* بعد وصول الإجابة: الإجابة الطويلة تُعرض من أولها لا من آخرها */
    const reveal = () => { const a = log.querySelectorAll(".ai-msg.ai-a"), last = a[a.length - 1]; if (last && last.offsetHeight > log.clientHeight - 40) scrollY(Math.max(0, last.offsetTop - 14), true); else toBottom(true); };

    /* ---- بناء الرسائل ---- */
    const avatar = `<span class="aic-mav" aria-hidden="true"><img src="assets/ai-assistant.webp" alt="" width="34" height="34" decoding="async"></span>`;
    const srcHtml = (s) => `<span class="ai-src" title="${esc([s.title, s.lecture, s.page ? b("صفحة ", "Page ") + s.page : ""].filter(Boolean).join(" · "))}"><b class="aic-sn">${esc(s.n)}</b><span class="aic-sx">${esc(s.title || b("مصدر", "Source"))}</span>${s.page ? `<em class="aic-sp">${b("ص ", "p. ")}${esc(s.page)}</em>` : ""}${s.lecture ? `<em class="aic-sl">${esc(s.lecture)}</em>` : ""}</span>`;
    const rateHtml = (m) => {
      if (!m.id || m.answer_status === "error") return "";
      const up = m.my_rating === "up", dn = m.my_rating === "down", L1 = b("إجابة مفيدة", "Helpful answer"), L2 = b("إجابة غير مفيدة", "Unhelpful answer");
      return `<div class="aic-rate" role="group" aria-label="${b("تقييم الإجابة", "Rate this answer")}"><button type="button" class="aic-rb${up ? " on" : ""}" data-rate="up" data-mid="${esc(m.id)}" aria-pressed="${up}" aria-label="${L1}" title="${L1}">${svg(IC.thumbUp, 16)}</button><button type="button" class="aic-rb${dn ? " on" : ""}" data-rate="down" data-mid="${esc(m.id)}" aria-pressed="${dn}" aria-label="${L2}" title="${L2}">${svg(IC.thumbDn, 16)}</button>${m.my_rating ? `<span class="aic-rt">${b("شكرًا لتقييمك", "Thanks for your feedback")}</span>` : ""}</div>`;
    };
    function msgHtml(m) {
      const fresh = m.fresh ? " aic-in" : "";
      if (m.role === "user") return `<div class="ai-msg ai-u${fresh}"><div class="ai-bub" dir="auto">${esc(m.content).replace(/\n/g, "<br>")}</div></div>`;
      if (m.pending) return `<div class="ai-msg ai-a aic-pend${fresh}">${avatar}<div class="aic-mc"><div class="ai-bub ai-typing"><i></i><i></i><i></i><span class="sr">${b("المساعد يكتب…", "The assistant is typing…")}</span></div></div></div>`;
      const srcs = S.showSrc && (m.sources || []).length ? `<div class="ai-srcs"><small>${b("المصادر", "Sources")}</small>${m.sources.map(srcHtml).join("")}</div>` : "";
      const note = own(NOTE, m.answer_status) ? `<small class="aic-note s-${esc(m.answer_status)}">${svg(IC.info, 14)}<span>${NOTE[m.answer_status]}</span></small>` : "";
      return `<div class="ai-msg ai-a${m.answer_status === "error" ? " is-error" : ""}${fresh}" data-mid="${esc(m.id || "")}">${avatar}<div class="aic-mc"><div class="ai-bub" dir="auto">${renderMd(m.content, { tables: S.tables })}${note}</div>${srcs}${rateHtml(m)}</div></div>`;
    }
    const welcomeHtml = () => `<div class="ai-msg ai-a aic-welcome">${avatar}<div class="aic-mc"><div class="ai-bub" dir="auto">${renderMd(welcomeTxt, {})}</div></div></div>`;
    const sugsHtml = () => `<div class="aic-sugs" role="group" aria-labelledby="aic-sugs-t"><p class="aic-sugs-t" id="aic-sugs-t">${b("اقتراحات للبدء", "Quick starts")}</p><div class="aic-sugs-g">${SUGS.map((s) => `<button type="button" class="aic-sug" data-ai-q="${esc(s[2])}"><span class="aic-sug-i">${svg(s[0], 20)}</span><span class="aic-sug-t">${esc(s[1])}</span></button>`).join("")}</div></div>`;
    /* رسم كامل (تحميل/محادثة جديدة/فتح محادثة) أو إضافة رسالة واحدة دون إعادة رسم السجل (لا تُعاد قراءته لقارئ الشاشة) */
    function paint(mode) {
      const keep = log.scrollTop;
      log.innerHTML = welcomeHtml() + (S.msgs.length ? "" : sugsHtml()) + S.msgs.map(msgHtml).join("");
      S.msgs.forEach((m) => { delete m.fresh; });
      if (mode === false) log.scrollTop = keep; else toBottom(false);
      updJump();
    }
    const add = (m) => { log.insertAdjacentHTML("beforeend", msgHtml(m)); delete m.fresh; };
    const drop = (q) => { const x = log.querySelector(q); if (x) x.remove(); };
    function updRate(m) {
      const msg = [].slice.call(log.querySelectorAll(".ai-msg[data-mid]")).filter((x) => x.dataset.mid === m.id)[0], g = msg && msg.querySelector(".aic-rate"); if (!g) return;
      g.querySelectorAll("[data-rate]").forEach((bt) => { const on = bt.dataset.rate === m.my_rating; bt.classList.toggle("on", on); bt.setAttribute("aria-pressed", String(on)); });
      let t = g.querySelector(".aic-rt"); if (!t) { t = root.document.createElement("span"); t.className = "aic-rt"; g.appendChild(t); }
      t.textContent = b("شكرًا لتقييمك", "Thanks for your feedback");
    }

    async function loadHist() {
      const box = $("#ai-hist");
      try { const { data, error } = await rpc("ai_my_conversations", { p_course: pid }); if (error) throw error; S.convs = data || []; }
      catch (e) { box.innerHTML = '<p class="aic-hmsg is-bad">' + b("تعذّر تحميل المحادثات.", "Couldn't load your conversations.") + "</p>"; return; }
      box.innerHTML = S.convs.length ? `<ul class="aic-hl">${S.convs.map((c) => `<li><button type="button" class="${S.conv === c.id ? "on" : ""}"${S.conv === c.id ? ' aria-current="true"' : ""} data-conv="${esc(c.id)}"><b dir="auto">${esc(c.title || b("محادثة", "Conversation"))}</b><small>${esc(fmtT(c.last_at, en))} · ${esc(c.message_count)} ${b("رسالة", "messages")}</small></button></li>`).join("")}</ul>` : '<p class="aic-hmsg">' + b("لا توجد محادثات سابقة.", "No previous conversations.") + "</p>";
    }
    async function openConv(id) {
      if (S.busy) return;
      showErr(""); log.innerHTML = '<p class="aic-hmsg" aria-busy="true">' + b("جارٍ التحميل…", "Loading…") + "</p>";
      try { const { data, error } = await rpc("ai_conversation_messages", { p_conversation: id }); if (error) throw error; S.conv = id; S.msgs = data.messages || []; }
      catch (e) { S.conv = null; S.msgs = []; showErr(E("conversation_not_found"), "err"); }
      paint();
    }
    async function send() {
      const q = ta.value.trim(); if (S.busy) return;
      if (!q) { showErr(E("invalid_message"), "err"); return; }
      if (q.length > 2000) { showErr(E("message_too_long"), "err"); return; }
      showErr(""); setBusy(true); ta.value = ""; grow(); cnt();
      const um = { role: "user", content: q, fresh: true }, pm = { role: "assistant", pending: true, fresh: true };
      S.msgs.push(um, pm); drop(".aic-sugs"); add(um); add(pm); toBottom(true);
      try {
        const r = await callChat({ course_id: pid, conversation_id: S.conv, message: q, mode: "learner" });
        S.conv = r.conversation_id; S.msgs.pop(); drop(".aic-pend");
        const am = { id: r.message_id, role: "assistant", content: r.answer, answer_status: r.answer_status, sources: r.sources || [], fresh: true };
        S.msgs.push(am); add(am); reveal();
      } catch (e) {
        S.msgs.pop(); drop(".aic-pend");
        if (e.body && e.body.conversation_id) S.conv = e.body.conversation_id;
        if (e.code === "provider_error" || e.code === "provider_busy") { const em = { role: "assistant", content: E(e.code), answer_status: "error", id: e.body && e.body.message_id, fresh: true }; S.msgs.push(em); add(em); reveal(); }
        else { S.msgs.pop(); ta.value = q; grow(); cnt(); paint(); }
        const ra = Math.ceil(Number(e.body && e.body.retry_after) / 60);
        showErr(E(e.code) + (ra > 0 && isFinite(ra) ? " (" + ra + " " + b("د", "min") + ")" : ""), own(KIND, e.code) ? KIND[e.code] : "err");
        if (e.code === "not_subscribed" || e.code === "assistant_unavailable" || e.code === "account_inactive") lock();
      }
      setBusy(false); if (!locked) ta.focus();
    }
    async function rate(btn) {
      const mid = btn.dataset.mid, r = btn.dataset.rate, m = S.msgs.find((x) => x.id === mid); if (!m) return;
      let reason = null;
      if (r === "down") {
        const box = btn.closest(".aic-mc") || btn.closest(".ai-msg"); if (box.querySelector(".aic-why")) return;
        box.insertAdjacentHTML("beforeend", `<form class="aic-why"><label for="ai-why-${esc(mid)}">${b("ما المشكلة في الإجابة؟ (اختياري)", "What was wrong with the answer? (optional)")}</label><input id="ai-why-${esc(mid)}" type="text" maxlength="300" dir="auto"><div class="aic-why-b"><button type="submit" class="aic-btn aic-btn-p">${b("إرسال التقييم", "Send feedback")}</button><button type="button" class="aic-btn" data-why-x>${b("إلغاء", "Cancel")}</button></div></form>`);
        const f = box.querySelector(".aic-why"); f.querySelector("input").focus();
        f.querySelector("[data-why-x]").onclick = () => f.remove();
        f.onsubmit = async (e) => { e.preventDefault(); reason = f.querySelector("input").value.trim() || null; f.remove(); await submit(); };
        return;
      }
      await submit();
      async function submit() {
        try { const { error } = await rpc("ai_feedback_submit", { p_message: mid, p_rating: r, p_reason: reason }); if (error) throw error; m.my_rating = r; updRate(m); }
        catch (e) { showErr(b("تعذّر حفظ التقييم.", "Couldn't save your rating."), "err"); }
      }
    }
    /* مربع الإدخال: يتمدد حتى 170px ثم يمرَّر، وعدّاد الأحرف، ولون الإرسال أخفّ حين يكون فارغًا */
    function grow() { ta.style.height = "auto"; const h = ta.scrollHeight; ta.style.height = Math.min(h, 170) + "px"; ta.style.overflowY = h > 170 ? "auto" : "hidden"; }
    function cnt() { const n = ta.value.length; cntEl.textContent = n + " / 2000"; cntEl.classList.toggle("over", n > 2000); cntEl.classList.toggle("near", n > 1800 && n <= 2000); form.classList.toggle("is-empty", !ta.value.trim()); }
    ta.addEventListener("input", () => { cnt(); grow(); });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    form.addEventListener("submit", (e) => { e.preventDefault(); send(); });
    log.addEventListener("scroll", updJump, { passive: true });
    jump.addEventListener("click", () => { toBottom(true); ta.focus(); });
    el.addEventListener("click", (e) => {
      const t = e.target.closest("button"); if (!t || !el.contains(t)) return;
      if (t.hasAttribute("data-ai-new")) { if (S.busy) return; S.conv = null; S.msgs = []; showErr(""); paint(); ta.focus(); }
      else if (t.hasAttribute("data-ai-hist")) { const box = $("#ai-hist"), open = box.hidden; box.hidden = !open; t.setAttribute("aria-expanded", String(open)); if (open) loadHist(); }
      else if (t.dataset.conv) { if (S.busy) return; $("#ai-hist").hidden = true; el.querySelector("[data-ai-hist]").setAttribute("aria-expanded", "false"); openConv(t.dataset.conv); }
      else if (t.dataset.rate) rate(t);
      else if (t.hasAttribute("data-ai-q")) { if (locked) return; ta.value = t.getAttribute("data-ai-q"); cnt(); grow(); ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (z) { /* ignore */ } }
    });
    paint(); cnt();
    return { send, openConv, state: S };
  }

  const api = { renderMd, mount, errText, esc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AICHAT = api;
})(typeof window !== "undefined" ? window : globalThis);
