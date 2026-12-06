/* إدارة الدورة ← «خطة الدراسة»: إعدادات عرض خريطة رحلة التعلّم لكل دورة (study_plan_settings) مع معاينة.
   إعدادات عرض فقط: قواعد الفتح والقفل وصلاحيات الوصول في الخادم لا تتغيّر. تعديل المحتوى والترتيب من تبويبي الدروس والأنشطة والاختبارات. */
(function () {
  "use strict";
  let X = null;
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const OPTS = [["show_resources", "إظهار الأنشطة (الخرائط الذهنية والبطاقات)", "Show activities"], ["show_unit_exams", "إظهار اختبارات الوحدات", "Show unit exams"], ["show_full_exams", "إظهار الاختبارات الشاملة", "Show full exams"], ["show_milestones", "إظهار محطات الإنجاز بعد كل وحدة", "Show milestones"]];

  function form(pid, s) {
    const units = X.unitsOf(pid), U = s.units || {};
    const chk = (k, on, label) => `<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-sp="${k}" ${on ? "checked" : ""}> <span>${label}</span></label>`;
    return `<section class="kc-card"><h3>${b("إعدادات خطة الدراسة", "Study plan settings")}</h3>
        ${chk("enabled", s.enabled !== false, b("إظهار خطة الدراسة للمتدربين", "Show the study plan to learners"))}
        ${OPTS.map((o) => chk(o[0], s[o[0]] !== false, b(o[1], o[2]))).join("")}
        <label for="sp-weeks" style="display:block;margin-top:10px">${b("المدة المقترحة لإنهاء الدورة (أسابيع)", "Suggested duration (weeks)")}</label>
        <input id="sp-weeks" type="number" min="0" max="104" value="${esc(s.weeks || "")}" style="max-width:140px">
        <label for="sp-note" style="display:block;margin-top:10px">${b("رسالة/إرشادات تظهر أعلى الخطة", "Note shown above the plan")}</label>
        <textarea id="sp-note" rows="3" maxlength="1000" style="width:100%">${esc(s.note || "")}</textarea></section>
      <section class="adm-list" style="margin-top:14px"><div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الوحدة", "Module")}</th><th>${b("اسمها في الخريطة", "Label in map")}</th><th>${b("الأيام المقترحة", "Suggested days")}</th><th>${b("إخفاء من الخريطة", "Hide from map")}</th></tr></thead><tbody>
        ${units.map((u) => { const o = U[u.course_id] || {}; return `<tr data-unit="${esc(u.course_id)}"><td><b>${esc(u.title)}</b></td><td><input type="text" maxlength="60" data-f="label" value="${esc(o.label || "")}" placeholder="${b("تلقائي", "Auto")}"></td><td><input type="number" min="0" max="365" data-f="days" value="${esc(o.days || "")}" style="width:90px"></td><td><input type="checkbox" data-f="hidden" ${o.hidden ? "checked" : ""} aria-label="${b("إخفاء", "Hide")}"></td></tr>`; }).join("")}
        </tbody></table></div></section>
      <div class="adm-hbtns" style="margin-top:12px"><button type="button" class="btn btn-gold" id="sp-save">${b("حفظ الإعدادات", "Save")}</button><button type="button" class="btn btn-line" id="sp-prev">${b("معاينة الخريطة", "Preview map")}</button></div>
      <p class="hint">${b("الإخفاء هنا يخص الخريطة فقط ولا يمنع الوصول. لإخفاء درس أو وحدة فعليًا، أو لتغيير الترتيب، استخدم تبويب الدروس. قواعد فتح الاختبارات تبقى كما هي.", "Hiding here affects the map only, not access. To really hide or reorder content use the Lessons tab. Exam unlock rules are unchanged.")}</p>
      <div class="adm-hbtns"><button type="button" class="btn btn-line sm" data-k="wtab" data-a="lessons">${b("تعديل الدروس وترتيبها", "Edit lessons")}</button><button type="button" class="btn btn-line sm" data-k="wtab" data-a="acts">${b("تعديل الأنشطة", "Edit activities")}</button><button type="button" class="btn btn-line sm" data-k="wtab" data-a="quizzes">${b("تعديل الاختبارات", "Edit exams")}</button></div>
      <p id="sp-msg" role="status" aria-live="polite"></p><div id="sp-preview"></div>`;
  }

  function read(box) {
    const s = { units: {} };
    box.querySelectorAll("[data-sp]").forEach((i) => (s[i.dataset.sp] = i.checked));
    s.weeks = Number(box.querySelector("#sp-weeks").value) || 0;
    s.note = box.querySelector("#sp-note").value.trim();
    box.querySelectorAll("tr[data-unit]").forEach((tr) => {
      const o = { label: tr.querySelector('[data-f="label"]').value.trim(), days: Number(tr.querySelector('[data-f="days"]').value) || 0, hidden: tr.querySelector('[data-f="hidden"]').checked };
      if (o.label || o.days || o.hidden) s.units[tr.dataset.unit] = o;
    });
    return s;
  }

  async function mount(pid) {
    const box = document.getElementById("ksp-root"); if (!box || box.dataset.pid !== pid) return;
    try {
      const { data, error } = await X.db.rpc("study_plan_settings_get", { p_program: pid }); if (error) throw error;
      if (!box.isConnected) return;
      box.innerHTML = form(pid, data || {});
    } catch (e) { box.textContent = b("تعذّر تحميل الإعدادات: ", "Could not load settings: ") + ((e && e.message) || e); return; }
    box.addEventListener("click", async (ev) => {
      const msg = box.querySelector("#sp-msg");
      if (ev.target.closest("#sp-save")) {
        const { error } = await X.db.rpc("admin_set_study_plan_settings", { p_program: pid, p_settings: read(box) });
        msg.textContent = error ? b("تعذّر الحفظ: ", "Save failed: ") + error.message : b("تم حفظ إعدادات الخطة.", "Study plan settings saved.");
        if (!error) X.toast(msg.textContent);
      } else if (ev.target.closest("#sp-prev") && window.STUDYPLAN) {
        const old = box.querySelector("#sp-preview"), host = document.createElement("div"); host.id = "sp-preview"; old.replaceWith(host);
        window.STUDYPLAN.mount(host, pid, read(box));
      }
    });
  }

  window.KSP = {
    init(ctx) { X = ctx; },
    tab(pid) { setTimeout(() => mount(pid), 0); return `<div id="ksp-root" data-pid="${esc(pid)}"><p aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p></div>`; }
  };
})();
