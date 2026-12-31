/* تبويبة «إحصائيات المنصة»: ساعات التعلّم والنشاط لكل دورة وللإجمالي، عبر دالة admin_platform_stats. */
(function () {
  "use strict";
  const PERIODS = [[1, "شهر", "Month"], [3, "ربع سنة", "Quarter"], [6, "نصف سنة", "Half year"], [12, "سنة", "Year"]];
  let months = 1, seq = 0;

  const isAr = () => (document.documentElement.lang || "ar").slice(0, 2) !== "en";
  const b = (a, e) => (isAr() ? a : e);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n, d) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: d == null ? 0 : d });
  const hrs = (secs) => Number(secs || 0) / 3600;
  /* أقل من ساعة تُعرض بالدقائق حتى لا يظهر «0 ساعة» */
  const dur = (secs) => (secs > 0 && secs < 3600 ? [N(Math.max(1, Math.round(secs / 60))), b("دقيقة", "min")] : [N(hrs(secs), 1), b("ساعة", "hours")]);
  const total = (x) => Number(x.lesson_secs || 0) + Number(x.exam_secs || 0);
  const day = (s) => new Date(s).toLocaleDateString(isAr() ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "long", day: "numeric" });
  const monthName = (ym) => new Date(ym + "-15T12:00:00Z").toLocaleDateString(isAr() ? "ar-u-nu-latn" : "en-GB", { month: "short", year: "2-digit" });

  /* نسبة التغيّر عن الفترة السابقة المساوية؛ بلا فترة سابقة لا تُعرض نسبة */
  function delta(cur, prev) {
    cur = Number(cur || 0); prev = Number(prev || 0);
    if (!prev) return "";
    const p = Math.round(((cur - prev) / prev) * 100);
    return `<em class="st-d ${p < 0 ? "down" : p > 0 ? "up" : ""}"><bdi dir="ltr">${p > 0 ? "+" : ""}${N(p)}%</bdi></em>`;
  }

  const view = () => `<div class="st-wrap"><div class="st-top"><h3>${b("إحصائيات المنصة", "Platform statistics")}</h3>
    <div class="st-periods" role="group" aria-label="${b("الفترة", "Period")}">${PERIODS.map(([m, a, e]) => `<button type="button" data-m="${m}" class="${m === months ? "on" : ""}" aria-pressed="${m === months}">${b(a, e)}</button>`).join("")}</div></div>
    <div id="st-body" aria-live="polite"><p class="st-load">${b("جارٍ تحميل الإحصائيات…", "Loading statistics…")}</p></div></div>`;

  function body(d) {
    const c = d.cur || {}, p = d.prev || {}, all = total(c), t = dur(all), per = PERIODS.find((x) => x[0] === d.months_back) || PERIODS[0];
    const card = (label, val, unit, dl) => `<div class="st-card"><b>${val}${unit ? ` <small>${unit}</small>` : ""}</b><span>${label}</span>${dl || ""}</div>`;
    const metric = (label, key, suffix) => card(label, c[key] == null ? "—" : N(c[key], 1), c[key] == null ? "" : suffix || "", delta(c[key], p[key]));
    const la = dur(c.lesson_secs), ex = dur(c.exam_secs), daily = dur(all / d.days), each = dur(c.active ? all / c.active : 0);
    const rate = c.exams ? Math.round((c.passed / c.exams) * 100) : null;
    const equal = hrs(all) >= 24 ? [N(hrs(all) / 24, 1), b("يومًا من التعلّم المتواصل، ليلًا ونهارًا", "days of non-stop learning")] : [t[0], t[1] + " " + b("من التعلّم الفعلي", "of real learning")];
    const series = d.series || [], top = Math.max(1, ...series.map((x) => x.secs));
    const progs = d.programs || [], ptop = Math.max(1, ...progs.map(total));
    return `<section class="st-hero"><p>${b("ساعات تعلّم المتدربين على المنصة خلال " + per[1], "Learners' hours on the platform, last " + per[2].toLowerCase())} · ${day(d.from)} – ${day(d.to)}</p>
        <div class="st-big"><b>${t[0]}</b><span>${t[1]}</span></div>${delta(all, total(p)) ? `<div class="st-grow">${delta(all, total(p))} ${b("مقارنة بالفترة السابقة", "vs. the previous period")}</div>` : ""}</section>
      <div class="st-grid three">${card(b("متدرب نشط", "active learners"), N(c.active), "", delta(c.active, p.active))}${card(b("درس تم فتحه", "lessons opened"), N(c.opened), "", delta(c.opened, p.opened))}${card(b("درس مكتمل", "lessons completed"), N(c.completed), "", delta(c.completed, p.completed))}</div>
      <section class="st-blue"><p>${b("ما يعادل", "That equals")}</p><b>${equal[0]}</b><p>${equal[1]}</p>
        <div class="st-grid two">${card(b("متوسط التعلّم يوميًا", "average per day"), daily[0], daily[1])}${card(b("متوسط كل متدرب نشط", "average per active learner"), each[0], each[1])}${card(b("داخل الدروس", "in lessons"), la[0], la[1])}${card(b("داخل الاختبارات", "in exams"), ex[0], ex[1])}</div></section>
      <h4>${b("النمو والأداء", "Growth and performance")}</h4>
      <div class="st-grid four">${metric(b("مستخدمون جدد", "new users"), "new_users")}${metric(b("اشتراكات جديدة", "new subscriptions"), "new_subs")}${metric(b("طلبات اشتراك", "subscription requests"), "requests")}${metric(b("زوار أدّوا الاختبار التجريبي", "trial exam takers"), "trial")}
        ${metric(b("محاولات اختبار", "exam attempts"), "exams")}${card(b("نسبة النجاح", "pass rate"), rate == null ? "—" : N(rate), rate == null ? "" : "%")}${metric(b("متوسط الدرجة", "average score"), "avg_pct", "%")}${metric(b("متوسط تقييم الدورات", "average course rating"), "rating", "/ 5")}
        ${metric(b("تنزيل ملفات", "file downloads"), "downloads")}${metric(b("أسئلة للمساعد الذكي", "AI assistant questions"), "ai")}</div>
      <h4>${b("ساعات التعلّم شهريًا", "Learning hours by month")}</h4>
      <div class="st-chart">${series.map((x) => { const v = dur(x.secs); return `<div class="st-col" title="${esc(monthName(x.month))}: ${v[0]} ${v[1]}"><span>${x.secs ? v[0] + (x.secs < 3600 ? b(" د", " m") : "") : "0"}</span><div class="st-trk"><i style="height:${Math.round((x.secs / top) * 100)}%"></i></div><small>${esc(monthName(x.month))}</small></div>`; }).join("")}</div>
      <h4>${b("كل دورة خلال الفترة", "Each course in this period")}</h4>
      <div class="st-tblw"><table class="st-tbl"><thead><tr><th>${b("الدورة", "Course")}</th><th>${b("ساعات التعلّم", "Learning time")}</th><th>${b("متدرب نشط", "Active")}</th><th>${b("دروس مكتملة", "Completed")}</th><th>${b("محاولات / نجاح", "Attempts / passed")}</th><th>${b("اشتراكات جديدة", "New subs")}</th><th>${b("اشتراكات سارية", "Live subs")}</th></tr></thead><tbody>
        ${progs.map((x) => { const v = dur(total(x)); return `<tr><th><bdi dir="ltr">${esc(x.code)}</bdi><small>${esc(isAr() ? x.title_ar : x.title_en || x.title_ar)}</small></th><td><b>${v[0]}</b> ${v[1]}<i class="st-bar"><i style="width:${Math.round((total(x) / ptop) * 100)}%"></i></i></td><td>${N(x.active)}</td><td>${N(x.completed)}</td><td>${N(x.exams)} / ${N(x.passed)}</td><td>${N(x.new_subs)}</td><td>${N(x.live_subs)}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="st-note">${d.tracking_since ? b("يُسجَّل وقت الدروس منذ " + day(d.tracking_since) + ".", "Lesson time is recorded since " + day(d.tracking_since) + ".") : b("لم يُسجَّل وقت دروس بعد: يبدأ العدّ مع أول متدرب يفتح درسًا.", "No lesson time yet: counting starts when a learner opens a lesson.")} ${b("لا يُحتسب نشاط المدير.", "Admin activity is not counted.")}</p>`;
  }

  async function load(root) {
    const host = root.querySelector("#st-body"), mine = ++seq, C = window.CLOUD;
    if (!host || !C || !C.client) return;
    host.classList.add("busy");
    let res; try { res = await C.client.rpc("admin_platform_stats", { p_months: months }); } catch (e) { res = { error: e }; }
    if (mine !== seq || !host.isConnected) return;
    host.classList.remove("busy");
    if (res.error || !res.data) { host.innerHTML = `<p class="st-load">${b("تعذّر تحميل الإحصائيات.", "Could not load the statistics.")} <button type="button" class="btn btn-line sm" data-retry>${b("إعادة المحاولة", "Retry")}</button></p>`; host.querySelector("[data-retry]").onclick = () => load(root); return; }
    host.innerHTML = body(res.data);
  }

  function wire(root) {
    root.querySelectorAll(".st-periods [data-m]").forEach((btn) => btn.onclick = () => {
      months = +btn.dataset.m;
      root.querySelectorAll(".st-periods [data-m]").forEach((x) => { const on = x === btn; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
      load(root);
    });
    load(root);
  }

  window.ASTATS = { view, wire };
})();
