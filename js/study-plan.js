/* خريطة رحلة التعلّم (خطة الدراسة) لكل دورة: مسار متعرّج بمحطات حقيقية.
   كل محطة تعكس سجلًّا فعليًا في قاعدة البيانات عبر دالة الخادم study_plan: lesson_progress (دروس أُكملت صراحةً)، unit_resource_progress (خريطة ذهنية/بطاقات)،
   exam_attempts (اختبارات). فتح الدرس لا يكمله. لا بيانات مصطنعة: لا تظهر خريطة ذهنية/بطاقات لوحدة إلا إن أعدّها المدير ونشرها. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const fmt = (d) => { if (!d) return ""; const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric" }); };
  const STAGES = ["المقدمة والوحدات", "اختبارات الوحدات", "الاختبارات الشاملة", "اكتملت الدورة"];
  const sv = (p, d) => `<svg viewBox="0 0 24 24" width="${d || 22}" height="${d || 22}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICON = {
    lesson: sv('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10.2 9.2v5.6l4.6-2.8z"/>'),
    filelesson: sv('<path d="M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    intro: sv('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    mindmap: sv('<circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="6" r="1.8"/><circle cx="19" cy="6" r="1.8"/><circle cx="5" cy="18" r="1.8"/><circle cx="19" cy="18" r="1.8"/><path d="M10 10.5L6.4 7.2M14 10.5l3.6-3.3M10 13.5l-3.6 3.3M14 13.5l3.6 3.3"/>'),
    flashcards: sv('<rect x="3" y="7" width="14" height="11" rx="2"/><path d="M7 7V5a2 2 0 012-2h10a2 2 0 012 2v9a2 2 0 01-2 2h-2"/>'),
    exam: sv('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6"/>'),
    full: sv('<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3M12 14v4M8 21h8M10 18h4"/>'),
    final: sv('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM5 5H3v2a3 3 0 003 3M19 5h2v2a3 3 0 01-3 3"/><path d="M10.5 8.5l1.2 1.2 2-2.4"/>'),
    lock: sv('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 118 0v3"/>', 14),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16).replace('stroke-width="1.9"', 'stroke-width="3.2"'),
    warn: sv('<path d="M12 7v6M12 17v.1"/>', 16).replace('stroke-width="1.9"', 'stroke-width="3"')
  };
  const LBL = { done: "مكتمل", progress: "قيد التنفيذ", new: "لم يبدأ", locked: "مقفل", failed: "لم يُجتز بعد" };

  /* ---------- بناء المحطات من بيانات الخادم ---------- */
  function build(d, pid) {
    const T = d.totals, nx = d.next || {}, utitle = {};
    const exByUnit = {}, loose = [], full = [];
    d.exams.forEach((e) => { if (e.kind === "full") full.push(e); else if (e.unit_id && d.units.some((u) => u.id === e.unit_id)) (exByUnit[e.unit_id] = exByUnit[e.unit_id] || []).push(e); else loose.push(e); });
    const exNode = (e, kind) => {
      const st = e.status === "passed" ? "done" : e.status === "attempted" ? "failed" : e.status, best = e.best_pct == null ? null : Math.round(e.best_pct);
      let lock = "";
      if (st === "locked") lock = e.lock_reason === "domain_tests" ? `يُفتح بعد اجتياز اختبارات كل الوحدات (اجتزت ${N(T.domain_passed)} من ${N(T.domain_total)}).` : "أكمل دروس الوحدة ومصادرها المطلوبة أولًا ليُفتح هذا الاختبار.";
      else if (e.closed && st !== "done") lock = "أُغلق هذا الاختبار.";
      else if (e.not_open && st !== "done") lock = "يفتح في " + fmt(e.available_from) + ".";
      else if (e.attempts_left === 0 && st !== "done") lock = "استنفدت المحاولات المتاحة.";
      const eff = lock && st !== "locked" ? "locked" : st;
      return { kind, state: eff, title: e.title, num: kind === "full" ? "شامل" : "اختبار الوحدة", href: lock ? "" : "#/exam/" + e.id, lock, pct: st === "done" ? 100 : st === "progress" ? 55 : best || 0,
        sub: best != null ? "أفضل نتيجة " + N(best) + "٪" + (st === "failed" ? " · أعد المحاولة" : "") : "", cur: nx.type === "exam" && nx.id === e.id, flag: st === "done" };
    };
    const sections = []; let no = 0;
    d.units.forEach((u, i) => {
      const exs = exByUnit[u.id] || [], intro = i === 0 && !exs.length && !(u.resources || []).length;
      if (!intro) no += 1;
      const nodes = []; let seq = 0;
      u.lessons.forEach((l) => {
        if (l.state === "group") return; seq += 1;
        nodes.push({ kind: intro && seq === 1 ? "intro" : l.type === "file" ? "filelesson" : "lesson", state: l.state, title: l.title, num: "", href: "#/lesson/" + u.id + "/" + l.idx, pct: l.state === "done" ? 100 : l.state === "progress" ? 50 : 0,
          sub: l.completed_at ? "أُكمل " + fmt(l.completed_at) : l.mins ? DUR.text(DUR.find(u.id, l.idx) || l, "د") : "", cur: nx.type === "lesson" && nx.unit === u.id && nx.idx === l.idx });
      });
      (u.resources || []).forEach((r) => nodes.push({ kind: r.kind, state: r.state, title: r.title, num: r.kind === "mindmap" ? "الخريطة الذهنية" : "بطاقات التعلّم", href: r.state === "locked" ? "" : "#/resource/" + r.id,
        lock: r.state === "locked" ? "أكمل كل دروس هذه الوحدة المطلوبة لتُفتح الخريطة الذهنية والبطاقات." : "", pct: r.state === "done" ? 100 : 0, sub: r.required ? "مطلوبة" : "", cur: nx.type === "resource" && nx.id === r.id }));
      exs.forEach((e) => nodes.push(exNode(e, "exam")));
      sections.push({ id: "u" + i, title: u.title, label: intro ? "المقدمة" : u.title, state: u.state, done: u.lessons_done + (u.resources || []).filter((r) => r.state === "done").length, total: u.lessons_total + (u.resources || []).length, nodes, cur: nodes.some((n) => n.cur) });
    });
    if (loose.length) sections.push({ id: "loose", title: "اختبارات المجالات", label: "المرحلة الثانية", state: loose.every((e) => e.status === "passed") ? "done" : "new", done: loose.filter((e) => e.status === "passed").length, total: loose.length, nodes: loose.map((e) => exNode(e, "exam")), cur: loose.some((e) => nx.type === "exam" && nx.id === e.id) });
    if (full.length) sections.push({ id: "full", title: "الاختبارات الشاملة | Comprehensive Exams", label: "المرحلة الأخيرة", state: full.every((e) => e.status === "passed") ? "done" : "new", done: full.filter((e) => e.status === "passed").length, total: full.length, nodes: full.map((e) => exNode(e, "full")), cur: full.some((e) => nx.type === "exam" && nx.id === e.id) });
    const finished = d.stage === 4;
    sections.push({ id: "final", title: "اكتملت الدورة | Course Completed", label: "الإنجاز", state: finished ? "done" : "locked", done: finished ? 1 : 0, total: 1, cur: false,
      nodes: [{ kind: "final", state: finished ? "done" : "locked", title: "اكتملت الدورة", num: "🎓", pct: finished ? 100 : 0, href: finished ? "#/dashboard/c/" + pid + "/cert" : "", lock: "تكتمل الدورة بإنجاز كل الدروس والمصادر المطلوبة واجتياز اختبارات الوحدات والاختبارات الشاملة.", sub: finished ? "الشهادة والإحصاءات (حسب شروط الإصدار)" : "" }] });
    return sections;
  }

  /* ---------- الرسم ---------- */
  const nodeHtml = (n, i) => n.ms ? `<div class="jm-n k-ms st-${n.state}" data-i="${i}" role="img" tabindex="0" aria-label="${esc(n.title + " — " + n.sub + " — " + (LBL[n.state] || ""))}"><span class="jm-ring" style="--p:${n.pct || 0}"><span class="${n.state === "done" ? "jm-ck" : "jm-ic"}">${n.state === "done" ? ICON.check : ICON.full}</span></span><span class="jm-num">محطة</span><span class="jm-t">${esc(n.title)}</span><small class="jm-sub">${esc(n.sub)}</small></div>`
  : `<${n.href ? "a" : "button type=\"button\""} class="jm-n k-${n.kind} st-${n.state}${n.cur ? " cur" : ""}${n.flag ? " flg" : ""}" data-i="${i}"${n.start ? ` data-start="${esc(n.start)}"` : ""} ${n.href ? `href="${esc(n.href)}"` : `aria-disabled="true" data-lock="${esc(n.lock || LBL.locked)}"`} aria-label="${esc(n.num + " — " + n.title + " — " + (LBL[n.state] || ""))}">
    <span class="jm-ring" style="--p:${n.pct || 0}">${n.state === "done" ? `<span class="jm-ck">${ICON.check}</span>` : `<span class="jm-ic">${ICON[n.kind] || ICON.lesson}</span>`}${n.state === "locked" ? `<span class="jm-lk">${ICON.lock}</span>` : n.state === "failed" ? `<span class="jm-wn">${ICON.warn}</span>` : ""}${n.flag ? '<span class="jm-fl" aria-hidden="true"></span>' : ""}</span>
    ${n.cur ? '<span class="jm-here">أنت هنا</span>' : ""}${n.ub ? `<span class="jm-ub">${esc(n.ub)}</span>` : ""}<span class="jm-num">${esc(n.num)}</span><span class="jm-t">${esc(n.title)}</span>${n.sub ? `<small class="jm-sub">${esc(n.sub)}</small>` : ""}</${n.href ? "a" : "button"}>`;

  function layout(map) {
    const W = map.clientWidth; if (!W) return;
    const rtl = getComputedStyle(map).direction === "rtl", nodes = [...map.querySelectorAll(".jm-n")], slot = W < 520 ? 150 : 170, cols = Math.max(2, Math.min(6, Math.floor(W / slot))), cw = W / cols, pts = [];
    /* عرض البطاقة يتبع عرض العمود حتى لا تتداخل النصوص، وارتفاع الصف يُقاس من أطول بطاقة (لا تداخل مهما طالت العناوين) */
    const nw = Math.max(96, Math.min(138, Math.floor(cw - 14)));
    nodes.forEach((el) => { el.style.width = nw + "px"; const t = el.querySelector(".jm-t"), u = el.querySelector(".jm-ub"); if (t) t.style.maxWidth = nw + "px"; if (u) u.style.maxWidth = nw + "px"; });
    const mh = nodes.reduce((m, el) => Math.max(m, el.offsetHeight), 0), amp = W < 520 ? 12 : 20, rowH = Math.max(W < 520 ? 150 : 160, mh + 44) + amp * 2, top = 52 + amp;
    nodes.forEach((el, i) => {
      const r = Math.floor(i / cols), c = i % cols, cc = (r % 2 ? cols - 1 - c : c), x = (rtl ? cols - 1 - cc + 0.5 : cc + 0.5) * cw, y = top + r * rowH + Math.sin(i * 1.15) * amp; /* التواء خفيف يحاكي طريقًا حقيقيًا */
      el.style.left = x + "px"; el.style.top = y + "px"; pts.push([x, y, r]);
    });
    const rows = Math.ceil(nodes.length / cols), H = (rows - 1) * rowH + top + mh + 8; map.style.height = H + "px";
    const pathOf = (P) => { let dd = P.length ? "M" + P[0][0] + " " + P[0][1] : "";
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i];
        if (a[2] === b[2]) { const m = (a[0] + b[0]) / 2; dd += ` C${m} ${a[1]} ${m} ${b[1]} ${b[0]} ${b[1]}`; }
        else { const sg = a[0] > W / 2 ? 1 : -1, B = Math.min(70, W / cols * 0.6); dd += ` C${a[0] + sg * B} ${a[1]} ${b[0] + sg * B} ${b[1]} ${b[0]} ${b[1]}`; }
      } return dd; };
    const dd = pathOf(pts), kd = Math.min(pts.length, +map.dataset.done || 0), pg = kd > 0 ? pathOf(pts.slice(0, Math.max(1, kd))) : "";
    const svg = map.querySelector(".jm-svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
    svg.querySelectorAll(".jm-road,.jm-dash").forEach((p) => p.setAttribute("d", dd)); const pe = svg.querySelector(".jm-pg"); if (pe) pe.setAttribute("d", pg);
  }

  /* إعدادات المدير للعرض فقط (study_plan_settings): إخفاء عناصر من الخريطة وتسمية الوحدات ومددها */
  function applyCfg(secs, d, cfg) {
    const U = cfg.units || {};
    return secs.map((s) => {
      const u = /^u\d+$/.test(s.id) ? d.units[+s.id.slice(1)] : null, o = (u && U[u.id]) || {};
      if (o.hidden) return null;
      const nodes = s.nodes.filter((n) => !(cfg.show_resources === false && (n.kind === "mindmap" || n.kind === "flashcards")) && !(cfg.show_unit_exams === false && n.kind === "exam") && !(cfg.show_full_exams === false && n.kind === "full"));
      if (!nodes.length) return null;
      return { ...s, nodes, label: (o.label || s.label) + (o.days ? " (" + N(o.days) + " يوم)" : "") };
    }).filter(Boolean);
  }

  function render(host, d, pid, cfg) {
    cfg = cfg || {};
    const T = d.totals, secs = applyCfg(build(d, pid), d, cfg), cur = d.stage - 1, nx = d.next;
    const key = "jm.st." + pid; let prev = {}; try { prev = JSON.parse(sessionStorage.getItem(key) || "{}"); } catch (e) { /* ignore */ }
    const seen = {}; secs.forEach((s) => s.nodes.forEach((n, i) => { const k = s.id + ":" + i; seen[k] = n.state; if (prev[k] && prev[k] !== n.state && (n.state === "done" || prev[k] === "locked")) n.fresh = true; }));
    try { sessionStorage.setItem(key, JSON.stringify(seen)); } catch (e) { /* ignore */ }
    /* خريطة واحدة متصلة لكل الدورة: عقد الوحدات تتبعها «محطة إنجاز» (Milestone) ثم الوحدة التالية حتى النهاية */
    const flat = [];
    secs.forEach((sc) => {
      sc.nodes.forEach((n, i) => flat.push({ ...n, sec: sc.id, start: i === 0 ? sc.id : "", ub: i === 0 && sc.id !== "final" ? sc.label === sc.title ? sc.title : sc.label + " · " + sc.title : "" }));
      if (sc.id !== "final" && cfg.show_milestones !== false) { const pc = sc.total ? Math.round((sc.done / sc.total) * 100) : 0; flat.push({ ms: true, kind: "ms", state: sc.state === "done" ? "done" : sc.done ? "progress" : "new", title: "إنجاز " + sc.label, sub: N(sc.done) + " من " + N(sc.total) + " · " + N(pc) + "٪", pct: pc, sec: sc.id }); }
    });
    let kdone = 0; while (kdone < flat.length && flat[kdone].state === "done") kdone++;
    const curSec = secs.find((s) => s.cur) || secs.find((s) => s.state !== "done" && s.id !== "final") || secs[secs.length - 1];
    const nxLine = nx ? (nx.type === "lesson" ? `${nx.resume ? "أكمل الدرس" : "ابدأ الدرس"}: <b>${esc(nx.title)}</b>` : nx.type === "resource" ? `${nx.kind === "mindmap" ? "راجع الخريطة الذهنية" : "راجع بطاقات التعلّم"}: <b>${esc(nx.title)}</b>` : `${nx.resume ? "تابع الاختبار" : "الاختبار التالي"}: <b>${esc(nx.title)}</b>`) : (d.stage === 4 ? "أنجزت كل أنشطة الدورة. أحسنت!" : "لا يوجد نشاط متاح حاليًا.");
    const nxHref = nx ? (nx.type === "lesson" ? "#/lesson/" + nx.unit + "/" + nx.idx : nx.type === "resource" ? "#/resource/" + nx.id : "#/exam/" + nx.id) : "";
    const tile = (v, l) => `<div class="sp-tile"><b>${v}</b><span>${l}</span></div>`;
    const remaining = (T.lessons_total - T.lessons_done) + (T.resources_total - T.resources_done) + (T.domain_total - T.domain_passed) + (T.full_total - T.full_passed);
    host.innerHTML = `<section class="sp jm" aria-label="خريطة رحلة التعلّم">
      <div class="sp-top"><div class="sp-ring" style="--p:${T.pct}"><b>${N(T.pct)}٪</b><small>الإنجاز</small></div>
        <div class="sp-next"><small>${d.stage === 4 ? "اكتملت الدورة" : "المرحلة الحالية: " + STAGES[cur]}${curSec && d.stage !== 4 ? " · موضعك: " + esc(curSec.label) : ""}</small><p>${nxLine}</p>${nx ? `<a class="btn" href="${esc(nxHref)}">متابعة التعلّم</a>` : ""}</div></div>
      ${cfg.note || cfg.weeks ? `<p class="sp-note">${cfg.weeks ? "المدة المقترحة: <b>" + N(cfg.weeks) + " أسبوع</b>. " : ""}${esc(cfg.note || "").replace(/\n/g, "<br>")}</p>` : ""}
      <div class="sp-tiles">${d.lessons_enabled ? tile(N(T.units_done) + "/" + N(T.units_total), "وحدات مكتملة") + tile(N(T.lessons_done) + "/" + N(T.lessons_total), "دروس مكتملة") + (T.resources_total ? tile(N(T.resources_done) + "/" + N(T.resources_total), "مصادر تعلّم مكتملة") : "") : ""}${tile(N(T.domain_passed) + "/" + N(T.domain_total), "اختبارات وحدات مُجتازة")}${tile(N(T.full_passed) + "/" + N(T.full_total), "اختبارات شاملة مُجتازة")}${tile(N(remaining), "أنشطة متبقية")}</div>
      <ul class="jm-legend" aria-label="دليل الحالات"><li><i class="lg st-done"></i>مكتمل</li><li><i class="lg st-progress"></i>قيد التنفيذ</li><li><i class="lg st-new"></i>لم يبدأ</li><li><i class="lg st-locked"></i>مقفل</li><li><i class="lg st-failed"></i>لم يُجتز</li></ul>
      <p class="sp-note">الإنجاز يُحسب من الأنشطة المكتملة فعليًا فقط؛ فتح الدرس لا يكمله، والاختبارات الشاملة لا تُفتح إلا بعد اجتياز اختبارات كل الوحدات.</p>
      ${!d.lessons_enabled ? '<p class="db-muted">باقتك تشمل الاختبارات فقط، لذلك لا تتضمن رحلتك دروسًا.</p>' : ""}
      <nav class="jm-chips" aria-label="التنقّل بين الوحدات">${secs.map((s) => `<button type="button" class="jm-chip st-${s.state}" data-go="${s.id}"><b>${esc(s.label)}</b><i style="--p:${s.total ? Math.round((s.done / s.total) * 100) : 0}"></i></button>`).join("")}</nav>
      <p class="jm-hint" role="status" aria-live="polite"></p>
      <div class="jm-one"><div class="jm-map" data-done="${kdone}"><svg class="jm-svg" aria-hidden="true"><path class="jm-road"/><path class="jm-pg"/><path class="jm-dash"/></svg>${flat.map((n, i) => nodeHtml(n, i).replace('class="jm-n', n.fresh ? 'class="jm-n fresh' : 'class="jm-n')).join("")}</div></div>
    </section>`;
    const maps = () => [...host.querySelectorAll(".jm-map")];
    const relayout = () => maps().forEach(layout);
    const hint = host.querySelector(".jm-hint");
    host.addEventListener("click", (ev) => {
      const lk = ev.target.closest("[data-lock]"); if (lk) { hint.textContent = "🔒 " + lk.dataset.lock; hint.classList.add("on"); lk.focus(); return; }
      const go = ev.target.closest("[data-go]"); if (go) { const el = host.querySelector('[data-start="' + go.dataset.go + '"]'); if (el) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "center" }); }
    });
    requestAnimationFrame(() => { relayout(); const c = host.querySelector(".jm-n.cur"); if (c) { /* لا نمرّر الصفحة تلقائيًا */ } });
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => { if (!host.isConnected) { ro.disconnect(); return; } relayout(); }); ro.observe(host); }
    else window.addEventListener("resize", relayout);
  }

  async function mount(host, pid, preview) {
    host.innerHTML = '<p class="db-muted" aria-busy="true" style="padding:24px 0">جارٍ تحميل رحلتك…</p>';
    try {
      const { data, error } = await window.CLOUD.client.rpc("study_plan", { p_program: pid });
      if (error) throw error;
      let cfg = preview;
      if (!cfg) { const r = await window.CLOUD.client.rpc("study_plan_settings_get", { p_program: pid }); cfg = r.data || {}; }
      if (!host.isConnected) return;
      if (!preview && cfg.enabled === false) { host.innerHTML = '<div class="db-empty sm"><p>خطة الدراسة غير متاحة لهذه الدورة حاليًا.</p></div>'; return; }
      render(host, data, pid, cfg);
    } catch (e) { if (host.isConnected) host.innerHTML = '<div class="db-empty sm"><p>تعذّر تحميل خطة الدراسة الآن. حدّث الصفحة وحاول مجددًا.</p></div>'; }
  }
  window.STUDYPLAN = { mount };
})();
