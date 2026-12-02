/* المساعد الذكي للمتعلم (المرحلة 3) + عارض Markdown آمن مشترك مع ساحة التجربة في الإدارة.
   - renderMd(text, {tables}): يهرب كل النص أولًا ثم يبني وسومًا ثابتة فقط (عريض، قوائم، عناوين صغيرة، أسطر، كود سطري،
     أرقام المصادر [n]، وجداول إن سُمح). لا روابط ولا HTML من النموذج إطلاقًا.
   - AICHAT.mount(el, {pid, status}): واجهة المحادثة داخل صفحة الدورة. الإتاحة يقرّرها الخادم (ai_course_assistant_status
     والدالة ai-chat تعيد التحقق من الاشتراك في كل رسالة)؛ لا يُوثق بالمتصفح.
   - المتعلم يقرأ محادثاته فقط (ai_my_conversations / ai_conversation_messages) ويقيّم إجاباته (ai_feedback_submit). */
(function (root) {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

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
      if ((m = l.match(/^\s{0,3}#{1,6}\s+(.+)$/))) { flush(); out.push("<h4>" + inline(m[1]) + "</h4>"); i++; continue; }
      if (/^\s*[-*•]\s+/.test(l)) { flush(); const li = []; while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) { li.push("<li>" + inline(lines[i].replace(/^\s*[-*•]\s+/, "")) + "</li>"); i++; } out.push("<ul>" + li.join("") + "</ul>"); continue; }
      if (/^\s*\d{1,3}[.)]\s+/.test(l)) { flush(); const li = []; while (i < lines.length && /^\s*\d{1,3}[.)]\s+/.test(lines[i])) { li.push("<li>" + inline(lines[i].replace(/^\s*\d{1,3}[.)]\s+/, "")) + "</li>"); i++; } out.push("<ol>" + li.join("") + "</ol>"); continue; }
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
  const errText = (code) => ERR[code] || ERR.provider_error;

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

  const STATUS_NOTE = { no_source: "لم يُعثر على الإجابة في مادة الدورة", refused: "خارج نطاق المساعد", filtered: "لم تُعرض إجابة", error: "خطأ" };
  const fmtT = (d) => { try { return new Date(d).toLocaleString("ar-EG-u-nu-latn", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (z) { return ""; } };

  /* ---------- واجهة المحادثة ---------- */
  function mount(el, o) {
    const st = o.status || {}, pid = o.pid, rpc = (fn, a) => root.CLOUD.client.rpc(fn, a);
    const S = { conv: null, msgs: [], convs: [], busy: false, tables: false, showSrc: st.show_sources !== false };
    el.innerHTML = `<section class="ai-chat" dir="rtl" aria-label="المساعد الذكي">
      <header class="ai-ch"><span class="ai-av" aria-hidden="true">✦</span><div><h3>${esc(st.name || "المساعد الذكي")}</h3><small>يجيب من مادة هذه الدورة ويذكر مصادره. قد يخطئ؛ راجع المادة عند الشك.</small></div>
        <div class="ai-ch-act"><button type="button" class="btn alt sm" data-ai-hist aria-expanded="false" aria-controls="ai-hist">🕘 محادثاتي</button><button type="button" class="btn sm" data-ai-new>＋ محادثة جديدة</button></div></header>
      <div class="ai-hist" id="ai-hist" hidden><p class="db-muted">جارٍ التحميل…</p></div>
      <div class="ai-log" role="log" aria-live="polite" aria-relevant="additions"></div>
      <p class="ai-err" role="alert" hidden></p>
      <form class="ai-form" novalidate><label class="sr" for="ai-in">سؤالك للمساعد</label>
        <textarea id="ai-in" rows="2" maxlength="2000" dir="auto" placeholder="اكتب سؤالك عن محتوى الدورة… (Enter للإرسال، Shift+Enter لسطر جديد)"></textarea>
        <div class="ai-fbar"><small class="ai-cnt" aria-live="off">0 / 2000</small><button type="submit" class="btn">إرسال</button></div></form></section>`;
    const $ = (q) => el.querySelector(q), log = $(".ai-log"), ta = $("#ai-in"), errEl = $(".ai-err"), form = $(".ai-form"), sendBtn = form.querySelector("[type=submit]");
    const showErr = (m) => { errEl.textContent = m || ""; errEl.hidden = !m; };

    function msgHtml(m) {
      if (m.role === "user") return `<div class="ai-msg ai-u"><div class="ai-bub" dir="auto">${esc(m.content).replace(/\n/g, "<br>")}</div></div>`;
      if (m.pending) return `<div class="ai-msg ai-a"><div class="ai-bub ai-typing" aria-label="المساعد يكتب"><i></i><i></i><i></i></div></div>`;
      const src = S.showSrc && (m.sources || []).length ? `<div class="ai-srcs"><small>المصادر:</small>${m.sources.map((s) => `<span class="ai-src" title="${esc([s.title, s.lecture, s.page ? "صفحة " + s.page : ""].filter(Boolean).join(" · "))}"><b>[${esc(s.n)}]</b> ${esc(s.title || "مصدر")}${s.page ? " · ص " + esc(s.page) : ""}${s.lecture ? " · " + esc(s.lecture) : ""}</span>`).join("")}</div>` : "";
      const note = STATUS_NOTE[m.answer_status] ? `<small class="ai-note s-${esc(m.answer_status)}">${STATUS_NOTE[m.answer_status]}</small>` : "";
      const rate = m.id && m.answer_status !== "error" ? `<div class="ai-rate" role="group" aria-label="تقييم الإجابة"><button type="button" class="ai-rb ${m.my_rating === "up" ? "on" : ""}" data-rate="up" data-mid="${esc(m.id)}" aria-pressed="${m.my_rating === "up"}" title="إجابة مفيدة">👍</button><button type="button" class="ai-rb ${m.my_rating === "down" ? "on" : ""}" data-rate="down" data-mid="${esc(m.id)}" aria-pressed="${m.my_rating === "down"}" title="إجابة غير مفيدة">👎</button></div>` : "";
      return `<div class="ai-msg ai-a" data-mid="${esc(m.id || "")}"><div class="ai-bub" dir="auto">${renderMd(m.content, { tables: S.tables })}${note}</div>${src}${rate}</div>`;
    }
    function paint(scroll) {
      const welcome = `<div class="ai-msg ai-a ai-welcome"><div class="ai-bub" dir="auto">${renderMd(st.welcome_message || "مرحبًا! أنا مساعد هذه الدورة. اسألني عن أي مفهوم في مادتها وسأجيبك مع ذكر المصدر.", {})}</div></div>`;
      log.innerHTML = welcome + S.msgs.map(msgHtml).join("");
      if (scroll !== false) log.scrollTop = log.scrollHeight;
    }
    async function loadHist() {
      const box = $("#ai-hist");
      try { const { data, error } = await rpc("ai_my_conversations", { p_course: pid }); if (error) throw error; S.convs = data || []; }
      catch (e) { box.innerHTML = '<p class="db-warn">تعذّر تحميل المحادثات.</p>'; return; }
      box.innerHTML = S.convs.length ? `<ul class="ai-hl">${S.convs.map((c) => `<li><button type="button" class="${S.conv === c.id ? "on" : ""}" data-conv="${esc(c.id)}"><b dir="auto">${esc(c.title || "محادثة")}</b><small>${esc(fmtT(c.last_at))} · ${esc(c.message_count)} رسالة</small></button></li>`).join("")}</ul>` : '<p class="db-muted">لا توجد محادثات سابقة.</p>';
    }
    async function openConv(id) {
      showErr(""); log.innerHTML = '<p class="db-muted" aria-busy="true">جارٍ التحميل…</p>';
      try { const { data, error } = await rpc("ai_conversation_messages", { p_conversation: id }); if (error) throw error; S.conv = id; S.msgs = data.messages || []; }
      catch (e) { S.conv = null; S.msgs = []; showErr(errText("conversation_not_found")); }
      paint();
    }
    async function send() {
      const q = ta.value.trim(); if (S.busy) return;
      if (!q) { showErr(errText("invalid_message")); return; }
      if (q.length > 2000) { showErr(errText("message_too_long")); return; }
      showErr(""); S.busy = true; sendBtn.disabled = true; ta.value = ""; cnt();
      S.msgs.push({ role: "user", content: q }, { role: "assistant", pending: true }); paint();
      try {
        const r = await callChat({ course_id: pid, conversation_id: S.conv, message: q, mode: "learner" });
        S.conv = r.conversation_id; S.msgs.pop();
        S.msgs.push({ id: r.message_id, role: "assistant", content: r.answer, answer_status: r.answer_status, sources: r.sources || [] });
      } catch (e) {
        S.msgs.pop();
        if (e.body && e.body.conversation_id) S.conv = e.body.conversation_id;
        if (e.code === "provider_error" || e.code === "provider_busy") S.msgs.push({ role: "assistant", content: errText(e.code), answer_status: "error", id: e.body && e.body.message_id });
        else { S.msgs.pop(); ta.value = q; cnt(); }
        showErr(errText(e.code) + (e.body && e.body.retry_after ? " (" + Math.ceil(e.body.retry_after / 60) + " د)" : ""));
        if (e.code === "not_subscribed" || e.code === "assistant_unavailable" || e.code === "account_inactive") { ta.disabled = true; sendBtn.disabled = true; }
      }
      S.busy = false; if (!ta.disabled) sendBtn.disabled = false; paint(); if (!ta.disabled) ta.focus();
    }
    async function rate(btn) {
      const mid = btn.dataset.mid, r = btn.dataset.rate, m = S.msgs.find((x) => x.id === mid); if (!m) return;
      let reason = null;
      if (r === "down") {
        const box = btn.closest(".ai-msg"); if (box.querySelector(".ai-why")) return;
        box.insertAdjacentHTML("beforeend", `<form class="ai-why"><label for="ai-why-${esc(mid)}">ما المشكلة في الإجابة؟ (اختياري)</label><input id="ai-why-${esc(mid)}" type="text" maxlength="300" dir="auto"><div><button type="submit" class="btn sm">إرسال التقييم</button> <button type="button" class="btn alt sm" data-why-x>إلغاء</button></div></form>`);
        const f = box.querySelector(".ai-why"); f.querySelector("input").focus();
        f.querySelector("[data-why-x]").onclick = () => f.remove();
        f.onsubmit = async (e) => { e.preventDefault(); reason = f.querySelector("input").value.trim() || null; f.remove(); await submit(); };
        return;
      }
      await submit();
      async function submit() {
        try { const { error } = await rpc("ai_feedback_submit", { p_message: mid, p_rating: r, p_reason: reason }); if (error) throw error; m.my_rating = r; paint(false); }
        catch (e) { showErr("تعذّر حفظ التقييم."); }
      }
    }
    const cnt = () => { const n = ta.value.length, c = $(".ai-cnt"); c.textContent = n + " / 2000"; c.classList.toggle("over", n > 2000); };
    ta.addEventListener("input", cnt);
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    form.addEventListener("submit", (e) => { e.preventDefault(); send(); });
    el.addEventListener("click", (e) => {
      const t = e.target.closest("button"); if (!t || !el.contains(t)) return;
      if (t.hasAttribute("data-ai-new")) { S.conv = null; S.msgs = []; showErr(""); paint(); ta.focus(); }
      else if (t.hasAttribute("data-ai-hist")) { const box = $("#ai-hist"), open = box.hidden; box.hidden = !open; t.setAttribute("aria-expanded", String(open)); if (open) loadHist(); }
      else if (t.dataset.conv) { $("#ai-hist").hidden = true; el.querySelector("[data-ai-hist]").setAttribute("aria-expanded", "false"); openConv(t.dataset.conv); }
      else if (t.dataset.rate) rate(t);
    });
    paint();
    return { send, openConv, state: S };
  }

  const api = { renderMd, mount, errText, esc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AICHAT = api;
})(typeof window !== "undefined" ? window : globalThis);
