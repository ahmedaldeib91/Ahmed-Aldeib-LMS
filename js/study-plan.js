/* خطة الدراسة وخارطة التعلّم التفاعلية للمتدرب (لكل دورة). كل البيانات من دالة الخادم study_plan (RLS + حساب الخادم) ولا شيء مصطنع.
   الإنجاز يُحسب من الأنشطة المكتملة فعلاً: دروس أُكملت صراحةً + اختبارات وحدات مُجتازة + اختبارات شاملة مُجتازة. فتح الدرس لا يُكمله. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const fmt = (d) => { if (!d) return ""; const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric" }); };
  const STAGES = ["الوحدات والدروس", "اختبارات الوحدات", "الاختبارات الشاملة", "اكتملت الخطة"];
  const NODE = {
    done: ['<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', "مكتمل"],
    passed: ['<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', "مُجتاز"],
    progress: ['<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 3a9 9 0 100 18V3z"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/></svg>', "قيد التنفيذ"],
    attempted: ['<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 7v6M12 17v.1"/><circle cx="12" cy="12" r="9"/></svg>', "لم يُجتز بعد"],
    new: ['<span class="sp-dot"></span>', "لم يبدأ"],
    locked: ['<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 118 0v3"/></svg>', "مقفل"],
    empty: ['<span class="sp-dot"></span>', "لا دروس بعد"]
  };
  const node = (st) => `<span class="sp-node st-${st}" title="${NODE[st][1]}" role="img" aria-label="${NODE[st][1]}">${NODE[st][0]}</span>`;

  function lessonRow(u, l) {
    if (l.state === "group") return `<li class="sp-grp"><b>${esc(l.title)}</b></li>`;
    const act = l.state === "done" ? "مراجعة" : l.state === "progress" ? "متابعة" : "ابدأ";
    return `<li class="sp-les st-${l.state} ${l.lvl ? "sub" : ""}">${node(l.state)}<a class="sp-lt" href="#/lesson/${esc(u.id)}/${l.idx}">${esc(l.title)}</a>
      <span class="sp-lm">${l.required ? "" : "<em>اختياري</em>"}${l.mins ? `<small>${N(l.mins)} د</small>` : ""}${l.completed_at ? `<small>أُكمل ${esc(fmt(l.completed_at))}</small>` : ""}</span>
      <a class="btn sm ${l.state === "done" ? "alt" : ""}" href="#/lesson/${esc(u.id)}/${l.idx}">${act}</a></li>`;
  }
  function unitBlock(u, i, open) {
    const pc = u.lessons_total ? Math.round((u.lessons_done / u.lessons_total) * 100) : 0;
    return `<details class="sp-unit st-${u.state}" data-t="${esc(u.title)}" ${open ? "open" : ""}><summary>${node(u.state)}<span class="sp-un">${N(i + 1)}</span>
      <div class="sp-ut"><b>${esc(u.title)}</b><small>${N(u.lessons_done)} من ${N(u.lessons_total)} دروس · ${N(pc)}٪</small><div class="bar-p"><i style="width:${pc}%"></i></div></div><span class="sp-chev" aria-hidden="true"></span></summary>
      ${u.lessons.length ? `<ul class="sp-ls">${u.lessons.map((l) => lessonRow(u, l)).join("")}</ul>` : `<p class="db-muted sp-pad">لا توجد دروس منشورة في هذه الوحدة بعد.</p>`}</details>`;
  }
  const lockText = (e, T) => e.lock_reason === "lessons" ? "🔒 أكمل الدروس المطلوبة في وحدته أولاً ليُفتح هذا الاختبار."
    : e.lock_reason === "domain_tests" ? `🔒 يُفتح بعد اجتياز اختبارات كل الوحدات (اجتزت ${N(T.domain_passed)} من ${N(T.domain_total)}).` : "";
  function examNode(e, T, unitTitle) {
    const st = e.status, best = e.best_pct == null ? null : Math.round(e.best_pct);
    let act = "", note = "";
    if (st === "locked") note = `<p class="sp-lock">${lockText(e, T)}</p>`;
    else if (e.closed && st !== "passed") note = '<p class="sp-warn">أُغلق هذا الاختبار.</p>';
    else if (e.not_open && st !== "passed") note = `<p class="sp-warn">يفتح في ${esc(fmt(e.available_from))}</p>`;
    else if (st === "progress") act = `<a class="btn amber sm" href="#/exam/${esc(e.id)}">متابعة المحاولة</a>`;
    else if (e.attempts_left === 0 && st !== "passed") note = '<p class="sp-warn">استنفدت المحاولات المتاحة.</p>';
    else act = `<a class="btn sm ${st === "passed" ? "alt" : ""}" href="#/exam/${esc(e.id)}">${st === "passed" ? "إعادة المحاولة" : st === "attempted" ? "محاولة جديدة" : "ابدأ الاختبار"}</a>`;
    const meta = [e.pass_pct ? "النجاح " + N(e.pass_pct) + "٪" : "", e.duration_min ? N(e.duration_min) + " دقيقة" : "", e.max_attempts ? "المحاولات " + N(e.attempts_used) + "/" + N(e.max_attempts) : "المحاولات " + N(e.attempts_used)].filter(Boolean);
    return `<li class="sp-ex st-${st}">${node(st)}<div class="sp-xb"><b>${esc(e.title)}</b>${unitTitle ? `<small class="sp-src">${esc(unitTitle)}</small>` : e.domain && e.kind === "domain" ? `<small class="sp-src">${esc(e.domain)}</small>` : ""}
      <small>${meta.join(" · ")}</small>${best != null ? `<div class="sp-best"><div class="bar-p ${st === "passed" ? "ok" : ""}"><i style="width:${Math.min(100, best)}%"></i></div><span>أفضل نتيجة <b>${N(best)}٪</b>${e.passed_at ? " · اجتزته " + esc(fmt(e.passed_at)) : ""}</span></div>` : ""}${note}</div>
      <div class="sp-xa"><span class="sp-badge st-${st}">${NODE[st][1]}</span>${act}</div></li>`;
  }

  function render(host, d, pid) {
    const T = d.totals, X = d.exams, dom = X.filter((e) => e.kind === "domain"), full = X.filter((e) => e.kind === "full"), U = d.units;
    const utitle = {}; U.forEach((u) => (utitle[u.id] = u.title));
    const cur = d.stage - 1, nx = d.next;
    const nxLine = nx ? (nx.type === "lesson" ? `${nx.resume ? "أكمل الدرس" : "ابدأ الدرس"}: <b>${esc(nx.title)}</b>` : `${nx.resume ? "تابع الاختبار" : "الاختبار التالي"}: <b>${esc(nx.title)}</b>`) : (d.stage === 4 ? "أنجزت كل أنشطة الخطة. أحسنت!" : "لا يوجد نشاط متاح حاليًا.");
    const nxHref = nx ? (nx.type === "lesson" ? "#/lesson/" + nx.unit + "/" + nx.idx : "#/exam/" + nx.id) : "";
    const tile = (v, l) => `<div class="sp-tile"><b>${v}</b><span>${l}</span></div>`;
    const stages = STAGES.map((s, i) => `<li class="${i < cur ? "past" : i === cur ? "now" : ""}"><span>${i < cur ? "✓" : N(i + 1)}</span>${s}</li>`).join("");
    const firstOpen = U.findIndex((u) => u.state === "progress" || u.state === "new");
    const stage1 = d.lessons_enabled ? (U.length ? `<div class="sp-tools"><input type="search" class="sp-q" placeholder="ابحث عن وحدة…" aria-label="بحث في الوحدات"><button type="button" class="btn alt sm" data-sp="open">فتح الكل</button><button type="button" class="btn alt sm" data-sp="close">طيّ الكل</button></div>
        <div class="sp-units">${U.map((u, i) => unitBlock(u, i, i === firstOpen)).join("")}</div>` : '<p class="db-muted">لا توجد وحدات منشورة في هذه الدورة بعد.</p>')
      : '<p class="db-muted">باقتك تشمل الاختبارات فقط، لذلك لا تتضمن خطتك دروسًا.</p>';
    host.innerHTML = `<section class="sp" aria-label="خطة الدراسة">
      <div class="sp-top"><div class="sp-ring" style="--p:${T.pct}"><b>${N(T.pct)}٪</b><small>الإنجاز</small></div>
        <div class="sp-next"><small>${d.stage === 4 ? "اكتملت الخطة" : "المرحلة الحالية: " + STAGES[cur]}</small><p>${nxLine}</p>${nx ? `<a class="btn" href="${esc(nxHref)}">متابعة التعلّم</a>` : ""}</div></div>
      <ol class="sp-stages" aria-label="مراحل الخطة">${stages}</ol>
      <div class="sp-tiles">${d.lessons_enabled ? tile(N(T.units_done) + "/" + N(T.units_total), "وحدات مكتملة") + tile(N(T.lessons_done) + "/" + N(T.lessons_total), "دروس مكتملة") : ""}${tile(N(T.domain_passed) + "/" + N(T.domain_total), "اختبارات وحدات مُجتازة")}${tile(N(T.full_passed) + "/" + N(T.full_total), "اختبارات شاملة مُجتازة")}</div>
      <p class="sp-note">يُحسب الإنجاز من الأنشطة المكتملة فعليًا فقط؛ فتح الدرس لا يكمله، والاختبارات الشاملة لا تُفتح إلا بعد اجتياز اختبارات كل الوحدات.</p>
      <ol class="sp-road">
        <li class="sp-stage ${cur === 0 ? "now" : cur > 0 ? "past" : ""}"><h3><span>1</span> المرحلة الأولى: الوحدات والدروس</h3>${stage1}</li>
        <li class="sp-stage ${cur === 1 ? "now" : cur > 1 ? "past" : ""}"><h3><span>2</span> المرحلة الثانية: اختبارات الوحدات <small>اجتزت ${N(T.domain_passed)} من ${N(T.domain_total)}</small></h3>
          ${dom.length ? `<ul class="sp-exl">${dom.map((e) => examNode(e, T, e.unit_id ? utitle[e.unit_id] : "")).join("")}</ul>` : '<p class="db-muted">لا توجد اختبارات وحدات منشورة في هذه الدورة.</p>'}</li>
        <li class="sp-stage ${cur === 2 ? "now" : cur > 2 ? "past" : ""}"><h3><span>3</span> المرحلة الثالثة: الاختبارات الشاملة <small>اجتزت ${N(T.full_passed)} من ${N(T.full_total)}</small></h3>
          ${full.length ? `<ul class="sp-exl">${full.map((e) => examNode(e, T, "")).join("")}</ul>` : '<p class="db-muted">لا توجد اختبارات شاملة منشورة في هذه الدورة.</p>'}</li>
      </ol></section>`;
    const q = host.querySelector(".sp-q");
    if (q) q.oninput = () => { const v = q.value.trim().toLowerCase(); host.querySelectorAll(".sp-unit").forEach((el) => { el.hidden = !!v && !el.dataset.t.toLowerCase().includes(v); }); };
    host.querySelectorAll("[data-sp]").forEach((b) => (b.onclick = () => host.querySelectorAll(".sp-unit").forEach((el) => { if (!el.hidden) el.open = b.dataset.sp === "open"; })));
  }

  async function mount(host, pid) {
    host.innerHTML = '<p class="db-muted" aria-busy="true" style="padding:24px 0">جارٍ تحميل خطتك…</p>';
    const c = window.CLOUD;
    try {
      const { data, error } = await c.client.rpc("study_plan", { p_program: pid });
      if (error) throw error;
      if (!host.isConnected) return; render(host, data, pid);
    } catch (e) {
      if (host.isConnected) host.innerHTML = '<div class="db-empty sm"><p>تعذّر تحميل خطة الدراسة الآن. حدّث الصفحة وحاول مجددًا.</p></div>';
    }
  }
  window.STUDYPLAN = { mount };
})();
