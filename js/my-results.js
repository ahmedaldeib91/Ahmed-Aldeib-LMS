/* نتائج اختباراتي: سجلّ كل محاولات المتدرب في دورة واحدة (إحصاءات + بحث وتصفية وترتيب + مراجعة المحاولة).
   البيانات حقيقية من RPC my_exam_attempts (محاولات المتدرب نفسه فقط ومشروطة باشتراك فعّال). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const KIND = { full: "اختبار شامل", domain: "اختبار وحدة", mistakes: "اختبر أخطاءك" };
  const kindOf = (a) => KIND[a.kind] ? a.kind : "domain";
  const dur = (a) => { if (!a.started_at || !a.submitted_at) return "—"; const s = Math.max(0, Math.round((new Date(a.submitted_at) - new Date(a.started_at)) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + " س " : "") + (m || h ? m + " د " : "") + (h ? "" : x + " ث"); };
  const ago = (iso) => { if (!iso) return "—"; const s = Math.max(0, (Date.now() - new Date(iso)) / 1000), U = [[31536000, "سنة"], [2592000, "شهر"], [86400, "يوم"], [3600, "ساعة"], [60, "دقيقة"]]; for (const [v, l] of U) if (s >= v) return "قبل " + N(Math.floor(s / v)) + " " + l; return "الآن"; };
  const dt = (iso) => { try { return new Date(iso).toLocaleDateString("ar-LY-u-nu-latn", { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return ""; } };

  async function mount(host, pid) {
    host.innerHTML = '<p class="db-muted" aria-busy="true">جارٍ تحميل نتائجك…</p>';
    let rows = [];
    try { const { data, error } = await window.CLOUD.client.rpc("my_exam_attempts", { p_course: pid }); if (error) throw error; rows = Array.isArray(data) ? data : []; }
    catch (e) { host.innerHTML = '<div class="db-empty sm"><p>تعذّر تحميل نتائجك الآن. حاول مجددًا.</p></div>'; return; }
    const done = rows.filter((a) => a.submitted_at);
    const tot = done.length, avg = tot ? Math.round(done.reduce((s, a) => s + (+a.pct || 0), 0) / tot) : 0, best = tot ? Math.round(Math.max(...done.map((a) => +a.pct || 0))) : 0, pass = done.filter((a) => a.passed).length;
    const F = { q: "", kind: "", res: "", sort: "new" };
    host.innerHTML = `<div class="mr">
      <header class="mr-top"><div><h3>نتائج اختباراتي</h3><p>راجع كل اختبار أنهيته في هذه الدورة، وافهم نتائجك لتواصل التحسّن.</p></div>
        <div class="mr-stats"><div><b>${N(tot)}</b><small>إجمالي المحاولات</small></div><div><b>${N(avg)}٪</b><small>متوسط النتيجة</small></div><div><b>${N(best)}٪</b><small>أفضل نتيجة</small></div><div><b>${N(pass)}</b><small>محاولات ناجحة</small></div></div></header>
      <section class="mr-body"><div class="mr-hd"><span class="mr-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span><div><h4>محاولاتك</h4><small>تظهر أحدث المحاولات أولًا.</small></div><span class="mr-cnt">${N(tot)} محاولة</span></div>
        <div class="mr-fl"><label class="mr-s"><span class="sr-only">بحث</span><input type="search" id="mr-q" placeholder="ابحث باسم الاختبار أو رقم المحاولة…" autocomplete="off"></label>
          <select id="mr-k" aria-label="نوع الاختبار"><option value="">كل الأنواع</option><option value="domain">اختبار وحدة</option><option value="full">اختبار شامل</option><option value="mistakes">اختبر أخطاءك</option></select>
          <select id="mr-r" aria-label="النتيجة"><option value="">كل النتائج</option><option value="p">ناجح</option><option value="f">غير ناجح</option></select>
          <select id="mr-o" aria-label="الترتيب"><option value="new">الأحدث أولًا</option><option value="old">الأقدم أولًا</option><option value="hi">الأعلى نتيجة</option><option value="lo">الأقل نتيجة</option></select></div>
        <div class="mr-meta"><span id="mr-sh"></span><button type="button" class="mr-clr" id="mr-c">مسح التصفية</button></div>
        <div id="mr-l" role="list"></div></section></div>`;
    const L = host.querySelector("#mr-l"), sh = host.querySelector("#mr-sh"), $ = (s) => host.querySelector(s);
    const draw = () => {
      let r = done.filter((a) => {
        if (F.kind && kindOf(a) !== F.kind) return false;
        if (F.res && (F.res === "p") !== !!a.passed) return false;
        if (F.q) { const q = F.q.toLowerCase(); if (!((a.exam_title || "").toLowerCase().includes(q) || String(a.id).toLowerCase().includes(q))) return false; }
        return true;
      });
      const by = { new: (a, b) => new Date(b.submitted_at) - new Date(a.submitted_at), old: (a, b) => new Date(a.submitted_at) - new Date(b.submitted_at), hi: (a, b) => b.pct - a.pct, lo: (a, b) => a.pct - b.pct }[F.sort];
      r = r.slice().sort(by);
      sh.textContent = `عرض ${N(r.length)} من ${N(tot)} محاولة`;
      if (!tot) { L.innerHTML = '<div class="db-empty sm"><p>لم تُنهِ أي اختبار في هذه الدورة بعد. ستظهر نتائجك هنا بعد أول محاولة.</p></div>'; return; }
      if (!r.length) { L.innerHTML = '<div class="db-empty sm"><p>لا توجد محاولات مطابقة للتصفية الحالية.</p></div>'; return; }
      L.innerHTML = r.map((a) => {
        const k = kindOf(a), pct = Math.max(0, Math.min(100, Math.round(+a.pct || 0))), ok = !!a.passed, rv = a.can_review && a.exam_id;
        return `<article class="mr-row ${ok ? "ok" : "no"}" role="listitem">
          <span class="mr-ck" aria-hidden="true">${ok ? "✓" : "✕"}</span>
          <div class="mr-id"><div class="mr-tags"><span class="mr-tag k-${k}">${KIND[k]}</span><span class="mr-tag ${ok ? "pass" : "fail"}">${ok ? "ناجح" : a.status === "expired" ? "انتهى الوقت" : "غير ناجح"}</span><span class="mr-tag n" dir="ltr">#${esc(String(a.id).slice(0, 8))}</span></div><b>${esc(a.exam_title || "اختبار")}</b></div>
          <div class="mr-sc"><div class="mr-pc"><b>${N(pct)}٪</b><small>حد النجاح ${N(a.pass_pct)}٪</small></div><div class="mr-bar"><i style="width:${pct}%"></i></div></div>
          <dl class="mr-ms"><div><dt>الأسئلة</dt><dd>${N(a.q_count)}</dd></div><div><dt>مدة الحل</dt><dd>${esc(dur(a))}</dd></div><div><dt>أُنجز</dt><dd title="${esc(dt(a.submitted_at))}">${esc(ago(a.submitted_at))}</dd></div></dl>
          ${rv ? `<a class="btn mr-go" href="#/exam/${esc(a.exam_id)}/review/${esc(a.id)}">مراجعة المحاولة</a>` : '<span class="mr-go mr-na" title="لا تتيح إعدادات هذا الاختبار مراجعة الإجابات">المراجعة غير متاحة</span>'}
        </article>`;
      }).join("");
    };
    $("#mr-q").oninput = (e) => { F.q = e.target.value.trim(); draw(); };
    $("#mr-k").onchange = (e) => { F.kind = e.target.value; draw(); };
    $("#mr-r").onchange = (e) => { F.res = e.target.value; draw(); };
    $("#mr-o").onchange = (e) => { F.sort = e.target.value; draw(); };
    $("#mr-c").onclick = () => { Object.assign(F, { q: "", kind: "", res: "", sort: "new" }); $("#mr-q").value = ""; $("#mr-k").value = ""; $("#mr-r").value = ""; $("#mr-o").value = "new"; draw(); };
    draw();
  }
  window.MYRES = { mount };
})();
