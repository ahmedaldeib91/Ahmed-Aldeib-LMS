/* المحتوى التدريبي للمتدرب: كل وحدة قابلة للطي (دروس ← ملفات ← أنشطة ← اختبار الوحدة) ثم الاختبارات الشاملة مقفلة حتى استيفاء كل المتطلبات.
   البيانات كلها من الدالة study_plan (حقيقية؛ الإنجاز من lesson_progress وunit_resource_progress وexam_attempts)، والقفل مفروض في الخادم (exam_start + مشغّل المحاولات). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const fmt = (d) => { if (!d) return ""; const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric" }); };
  const KIND = { mindmap: "خريطة ذهنية", flashcards: "بطاقات تعليمية" };

  const row = (st, label, sub, href, lock, ind) => {
    const ic = st === "done" ? "✓" : st === "locked" ? "🔒" : st === "failed" ? "!" : st === "progress" ? "◐" : "○";
    const body = `<span class="tc-ck">${ic}</span><span class="tc-lb">${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}`;
    return `<li class="tc-it st-${st}${ind ? " sub" : ""}">${href && !lock ? `<a href="${esc(href)}">${body}</a>` : `<span class="tc-d"${lock ? ` title="${esc(lock)}"` : ""}>${body}</span>`}${lock ? `<p class="tc-lk">${esc(lock)}</p>` : ""}</li>`;
  };
  const exRow = (e) => {
    let st = e.status === "passed" ? "done" : e.status === "attempted" ? "failed" : e.status, lock = "";
    if (e.status === "locked") lock = e.lock_reason === "domain_tests" ? "تُفتح بعد إكمال كل وحدات الدورة واجتياز اختبارات الوحدات." : "أكمل دروس الوحدة وأنشطتها المطلوبة أولًا ليُفتح هذا الاختبار.";
    else if (e.closed && st !== "done") { lock = "أُغلق هذا الاختبار."; st = "locked"; }
    else if (e.not_open && st !== "done") { lock = "يفتح في " + fmt(e.available_from) + "."; st = "locked"; }
    else if (e.attempts_left === 0 && st !== "done") { lock = "استنفدت المحاولات المتاحة."; st = "locked"; }
    const best = e.best_pct == null ? "" : "أفضل نتيجة " + N(Math.round(e.best_pct)) + "٪ · نجاح " + N(e.pass_pct || 70) + "٪" + (e.attempts_used ? " · " + N(e.attempts_used) + " محاولة" : "");
    return row(st, e.title, best || (e.status === "progress" ? "محاولة قيد التنفيذ" : "لم تحاول بعد"), "#/exam/" + e.id, lock);
  };

  function render(host, d, pid, mis) {
    const T = d.totals, units = d.units || [], exams = d.exams || [], nx = d.next || {};
    const byUnit = {}, loose = [], full = [];
    exams.forEach((e) => { if (e.kind === "full") full.push(e); else if (e.unit_id && units.some((u) => u.id === e.unit_id)) (byUnit[e.unit_id] = byUnit[e.unit_id] || []).push(e); else loose.push(e); });
    const reqTot = T.lessons_total + T.resources_total + T.domain_total, reqDone = T.lessons_done + T.resources_done + T.domain_passed, pct = reqTot ? Math.round((reqDone / reqTot) * 100) : 0;
    const fullLocked = full.length > 0 && full.some((e) => e.status === "locked");
    /* المتطلبات المتبقية لفتح الاختبارات الشاملة */
    const remain = [];
    units.forEach((u, i) => {
      const ls = (u.lessons || []).filter((l) => l.state !== "group" && l.required && l.state !== "done").length, rs = (u.resources || []).filter((r) => r.required && r.state !== "done").length, ex = (byUnit[u.id] || []).filter((e) => e.status !== "passed").length;
      const parts = []; if (ls) parts.push(N(ls) + " درس"); if (rs) parts.push(N(rs) + " نشاط مطلوب"); if (ex) parts.push("اجتياز اختبار الوحدة");
      if (parts.length) remain.push(`<li><b>الوحدة ${N(i + 1)}: ${esc(u.title)}</b> — ${parts.join(" · ")}</li>`);
    });
    loose.filter((e) => e.status !== "passed").forEach((e) => remain.push(`<li><b>${esc(e.title)}</b> — اجتياز الاختبار</li>`));

    const unitHtml = units.map((u, i) => {
      const ex = byUnit[u.id] || [], les = (u.lessons || []).filter((l) => l.type !== "file"), fil = (u.lessons || []).filter((l) => l.type === "file"), res = u.resources || [];
      const lr = (l) => l.state === "group" ? `<li class="tc-grp">${esc(l.title)}</li>` : row(l.state === "new" ? "new" : l.state, l.title, l.completed_at ? "أُكمل " + fmt(l.completed_at) : l.mins ? N(l.mins) + " د" : "", "#/lesson/" + u.id + "/" + l.idx, "", l.lvl === 1);
      const done = u.lessons_done + res.filter((r) => r.state === "done").length + ex.filter((e) => e.status === "passed").length, total = u.lessons_total + res.length + ex.length, pc = total ? Math.round((done / total) * 100) : 0;
      const exDone = ex.length && ex.every((e) => e.status === "passed"), complete = u.complete && (!ex.length || exDone);
      const open = (nx.unit === u.id || (nx.type === "resource" && res.some((r) => r.id === nx.id)) || (nx.type === "exam" && ex.some((e) => e.id === nx.id))) || (!complete && !units.slice(0, i).some((p) => !(p.complete)) && false);
      const blk = (t, inner) => `<div class="tc-blk"><h5>${t}</h5>${inner}</div>`;
      return `<section class="tc-un st-${complete ? "done" : done ? "progress" : "new"}${open ? " open" : ""}"><button type="button" class="tc-uh" aria-expanded="${open}" data-tg><span class="tc-badge">الوحدة ${N(i + 1)}</span><b>${esc(u.title)}</b><small>${N(done)} من ${N(total)} · ${N(pc)}٪</small><span class="tc-st">${complete ? "✓ مكتملة" : done ? "قيد التنفيذ" : "لم تبدأ"}</span><i class="tc-chev" aria-hidden="true"></i></button>
        <div class="tc-ub"><div class="tc-bar"><i style="width:${pc}%"></i></div>
          ${blk("دروس الوحدة | Module Lessons", `<ul class="tc-ls">${les.map(lr).join("") || '<li class="tc-none">لا دروس بعد.</li>'}</ul>`)}
          ${fil.length ? blk("ملفات الوحدة | Module Files", `<ul class="tc-ls">${fil.map(lr).join("")}</ul>`) : ""}
          ${res.length ? blk("أنشطة الوحدة | Module Activities", `<ul class="tc-ls">${res.map((r) => row(r.state, r.title || KIND[r.kind] || r.kind, (KIND[r.kind] || "") + (r.required ? " · مطلوبة" : ""), "#/resource/" + r.id, r.state === "locked" ? "أكمل دروس هذه الوحدة المطلوبة لتُفتح الأنشطة." : "")).join("")}</ul>`) : ""}
          ${blk("اختبار الوحدة | Module Assessment", ex.length ? `<ul class="tc-ls">${ex.map(exRow).join("")}</ul>` : '<p class="tc-none">لا يوجد اختبار مرتبط بهذه الوحدة.</p>')}
        </div></section>`;
    }).join("");
    const looseHtml = loose.length ? `<section class="tc-un open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">اختبارات</span><b>اختبارات المجالات</b><small>${N(loose.filter((e) => e.status === "passed").length)} من ${N(loose.length)}</small><span class="tc-st"></span><i class="tc-chev" aria-hidden="true"></i></button><div class="tc-ub"><ul class="tc-ls">${loose.map(exRow).join("")}</ul></div></section>` : "";
    const fullHtml = full.length ? `<section class="tc-un tc-full st-${fullLocked ? "locked" : "new"} open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">المرحلة النهائية</span><b>الاختبارات الشاملة | Comprehensive Assessments</b><small>${N(full.filter((e) => e.status === "passed").length)} من ${N(full.length)}</small><span class="tc-st">${fullLocked ? "🔒 مقفلة" : "✓ مفتوحة"}</span><i class="tc-chev" aria-hidden="true"></i></button>
      <div class="tc-ub">${fullLocked ? `<div class="tc-lockbox"><b>🔒 الاختبارات الشاملة مقفلة حاليًا</b><p>تُفتح تلقائيًا عند إكمال كل دروس الوحدات وأنشطتها المطلوبة واجتياز اختبار كل وحدة.</p><div class="tc-bar"><i style="width:${pct}%"></i></div><p><b>${N(pct)}٪</b> من المتطلبات مكتملة (${N(reqDone)} من ${N(reqTot)})</p>${remain.length ? `<p>المتبقي:</p><ul class="tc-rem">${remain.join("")}</ul>` : ""}</div>` : '<p class="tc-ok">🎉 أكملت كل المتطلبات، الاختبارات الشاملة مفتوحة الآن.</p>'}
        <ul class="tc-ls">${full.map(exRow).join("")}</ul></div></section>` : "";
    /* اختبر أخطاءك: يُفتح بعد اجتياز اختبارات الوحدات وقبل الشاملة؛ وبعد إجراء الاختبارات الشاملة تُضاف أخطاؤها إليه تلقائيًا ويظهر بعدها */
    const fullTaken = full.length > 0 && full.every((e) => (e.attempts_used || 0) > 0 || e.status === "passed"), mx = (mis || [])[0];
    const misHtml = mx ? `<section class="tc-un tc-mis st-${mx.locked ? "locked" : "new"} open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">${fullTaken ? "بعد الشاملة" : "قبل الشاملة"}</span><b>اختبر أخطاءك | Test Your Mistakes</b><small>${mx.locked ? "" : N(mx.question_count || 0) + " سؤال"}</small><span class="tc-st">${mx.locked ? "🔒 مقفل" : "✓ مفتوح"}</span><i class="tc-chev" aria-hidden="true"></i></button>
      <div class="tc-ub">${mx.locked ? '<p class="tc-lk">يُفتح بعد إكمال الوحدات واجتياز اختبارات الوحدات، وقبل الانتقال إلى الاختبارات الشاملة.</p>' : `<p class="db-muted">${fullTaken ? "تجمع أخطاءك في اختبارات الوحدات والاختبارات الشاملة معًا." : "تجمع أخطاءك في اختبارات الوحدات؛ وبعد الاختبارات الشاملة تُضاف أخطاؤها هنا تلقائيًا."}</p>`}
        <ul class="tc-ls">${exRow({ ...mx, status: mx.locked ? "locked" : mx.in_progress ? "progress" : "new", lock_reason: "domain_tests", best_pct: null, attempts_used: 0 }).replace("تُفتح بعد إكمال كل وحدات الدورة واجتياز اختبارات الوحدات.", "يُفتح بعد اجتياز اختبارات الوحدات.")}</ul></div></section>` : "";
    const noLessons = !d.lessons_enabled ? '<p class="db-muted">باقتك تشمل الاختبارات فقط، لذلك لا تتضمن دروسًا.</p>' : "";
    host.innerHTML = `<div class="tc"><div class="tc-top"><div class="tc-ring" style="--p:${pct}"><b>${N(pct)}٪</b><small>الإنجاز</small></div><div><p class="tc-t">المسار: الدروس ← الملفات ← الأنشطة ← اختبار الوحدة ← الاختبارات الشاملة</p><p class="db-muted" style="margin:4px 0 0">الإنجاز يُحسب من الأنشطة المكتملة فعليًا فقط؛ فتح الدرس لا يكمله.</p></div></div>${noLessons}${unitHtml}${looseHtml}${fullTaken ? fullHtml + misHtml : misHtml + fullHtml}</div>`;
    host.onclick = (ev) => { const t = ev.target.closest("[data-tg]"); if (!t || !host.contains(t)) return; const s = t.closest(".tc-un"), o = s.classList.toggle("open"); t.setAttribute("aria-expanded", o); };
  }

  async function mount(host, pid) {
    host.innerHTML = '<p class="db-muted" aria-busy="true" style="padding:24px 0">جارٍ تحميل المحتوى التدريبي…</p>';
    try {
      const [{ data, error }, ex] = await Promise.all([window.CLOUD.client.rpc("study_plan", { p_program: pid }), window.CLOUD.client.rpc("exams_for_course", { p_course: pid }).then((r) => r, () => ({ data: [] }))]);
      if (error) throw error;
      if (host.isConnected) render(host, data, pid, ((ex && ex.data) || []).filter((e) => e.kind === "mistakes"));
    } catch (e) { if (host.isConnected) host.innerHTML = '<div class="db-empty sm"><p>تعذّر تحميل المحتوى التدريبي الآن. حدّث الصفحة وحاول مجددًا.</p></div>'; }
  }
  window.TCONT = { mount };
})();
