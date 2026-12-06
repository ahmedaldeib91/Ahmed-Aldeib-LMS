/* مسار الوحدة المتسلسل: الدروس (فيديو) ← الملفات ← الأنشطة (البطاقات التعليمية ثم الخريطة الذهنية) ← إكمال الوحدة ← الوحدة التالية.
   البيانات من الدالة study_plan (حقيقية)؛ لا سجلات تقدّم جديدة: اكتمال الوحدة يُستنتج من lesson_progress وunit_resource_progress.
   - UPATH.tail(pid, unit): وجهة «التالي» بعد آخر درس في الوحدة (أول نشاط أو صفحة إكمال الوحدة).
   - UPATH.around(plan, resourceId): السابق والتالي لنشاط داخل المسار.
   - UPATH.done(pid, unit): صفحة «إكمال الوحدة» (#/unitdone/<program>/<unit>). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const cache = {}, ORD = { flashcards: 0, mindmap: 1 };
  const plan = (pid, fresh) => {
    const c = cache[pid]; if (!fresh && c && Date.now() - c.t < 30000) return c.p;
    const p = window.CLOUD.client.rpc("study_plan", { p_program: pid }).then(({ data, error }) => { if (error) throw error; return data; });
    cache[pid] = { t: Date.now(), p }; p.catch(() => { delete cache[pid]; }); return p;
  };
  const acts = (u) => (u.resources || []).slice().sort((a, b) => (ORD[a.kind] == null ? 9 : ORD[a.kind]) - (ORD[b.kind] == null ? 9 : ORD[b.kind]));
  const leaves = (u) => (u.lessons || []).filter((l) => l.state !== "group");
  const doneHref = (pid, uid) => "#/unitdone/" + pid + "/" + uid;

  async function tail(pid, uid) {
    const d = await plan(pid), u = (d.units || []).find((x) => x.id === uid); if (!u) return null;
    const a = acts(u); return a.length ? "#/resource/" + a[0].id : doneHref(pid, uid);
  }
  function around(d, rid) {
    for (const u of d.units || []) {
      const a = acts(u), i = a.findIndex((x) => x.id === rid); if (i < 0) continue; const ls = leaves(u);
      return { unit: u, i, n: a.length,
        prev: i > 0 ? { href: "#/resource/" + a[i - 1].id, label: "السابق" } : ls.length ? { href: "#/lesson/" + u.id + "/" + ls[ls.length - 1].idx, label: "السابق" } : null,
        next: i < a.length - 1 ? { href: "#/resource/" + a[i + 1].id, label: "التالي" } : { href: doneHref(d.program, u.id), label: "إكمال الوحدة" } };
    }
    return null;
  }

  async function done(pid, uid) {
    const v = document.getElementById("view"); if (!v) return;
    v.innerHTML = '<div class="rsv"><p class="db-muted" aria-busy="true">جارٍ التحميل…</p></div>';
    const nv = window.NAV.seq;
    let d; try { d = await plan(pid, true); } catch (e) { if (window.NAV.stale(nv)) return; v.innerHTML = '<div class="rsv"><div class="db-empty"><h3>تعذّر تحميل الوحدة الآن.</h3><a class="btn" href="#/dashboard">لوحتي</a></div></div>'; return; }
    if (window.NAV.stale(nv)) return;
    const us = d.units || [], i = us.findIndex((x) => x.id === uid), u = us[i];
    if (!u) { v.innerHTML = '<div class="rsv"><div class="db-empty"><h3>هذه الوحدة غير متاحة.</h3><a class="btn" href="#/dashboard">لوحتي</a></div></div>'; return; }
    const ls = leaves(u), les = ls.filter((l) => l.type !== "file"), fil = ls.filter((l) => l.type === "file"), a = acts(u), ex = (d.exams || []).filter((e) => e.unit_id === uid && e.kind === "domain");
    const ok = (arr) => arr.filter((x) => x.state === "done").length;
    const exPass = !ex.length || ex.every((e) => e.status === "passed"), complete = !!u.complete, nu = us[i + 1];
    const back = "#/dashboard/c/" + esc(pid) + "/content";
    const line = (t, k, n, hrefOf, arr) => { const rest = arr.find((x) => x.state !== "done"); return `<li class="ud-r ${n && ok(arr) === n ? "ok" : ""}"><span class="ud-ck">${n && ok(arr) === n ? "✓" : "○"}</span><b>${t}</b><small>${N(ok(arr))} من ${N(n)}</small>${rest ? `<a class="btn alt sm" href="${esc(hrefOf(rest))}">${k}</a>` : ""}</li>`; };
    const rows = (les.length ? line("الدروس (الفيديو)", "أكمل", les.length, (l) => "#/lesson/" + u.id + "/" + l.idx, les) : "") + (fil.length ? line("الملفات", "افتح", fil.length, (l) => "#/lesson/" + u.id + "/" + l.idx, fil) : "") + (a.length ? line("الأنشطة (البطاقات ثم الخريطة)", "افتح", a.length, (r) => "#/resource/" + r.id, a) : "")
      + ex.map((e) => `<li class="ud-r ${e.status === "passed" ? "ok" : ""}"><span class="ud-ck">${e.status === "passed" ? "✓" : "○"}</span><b>اختبار الوحدة: ${esc(e.title)}</b>${e.status === "passed" ? "<small>مُجتاز</small>" : e.status === "locked" ? "<small>🔒 أكمل الوحدة أولًا</small>" : `<a class="btn alt sm" href="#/exam/${esc(e.id)}">ابدأ</a>`}</li>`).join("");
    const nxFirst = nu ? (leaves(nu)[0] ? "#/lesson/" + nu.id + "/" + leaves(nu)[0].idx : doneHref(pid, nu.id)) : "";
    const cta = complete ? `<div class="ud-ok"><h2>🎉 أكملت هذه الوحدة</h2><p>تم حفظ تقدّمك وظهرت الوحدة منجزة في خطة الدراسة.</p>${exPass ? "" : '<p class="db-muted">بقي اجتياز اختبار الوحدة لإتمامها بالكامل.</p>'}</div>` : '<div class="ud-wait"><h2>بقي القليل لإكمال الوحدة</h2><p>أنجز العناصر التالية ثم عُد إلى هنا.</p></div>';
    v.innerHTML = `<div class="rsv ud"><div class="rv-h"><a class="btn alt sm" href="${back}">→ المحتوى التدريبي</a><a class="btn alt sm" href="#/dashboard/c/${esc(pid)}/plan">خطة الدراسة</a><h2>إكمال الوحدة: ${esc(u.title)}</h2></div>${cta}<ul class="ud-l">${rows}</ul>
      <div class="rv-tools">${complete && nu ? `<a class="btn" href="${esc(nxFirst)}">الوحدة التالية: ${esc(nu.title)} ←</a>` : complete ? `<a class="btn" href="${back}">المحتوى التدريبي والاختبارات الشاملة ←</a>` : ""}<a class="btn alt" href="#/dashboard/c/${esc(pid)}/plan">عرض خريطة الدورة</a></div></div>`;
  }
  window.UPATH = { plan, tail, around, done, acts };
})();
