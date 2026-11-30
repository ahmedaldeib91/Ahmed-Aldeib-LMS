/* عرض الشهادة المشترك بين صفحة المتدرب ومعاينة المدير والتحقق العام.
   قالب قابل للضبط لكل دورة من لوحة الإدارة ← الشهادات ← الإعدادات (النصوص تقبل {name} {course} {hours} {date} {org}). */
(function () {
  "use strict";
  const DEF = { enabled: true, auto_issue: true, require_domain_exams: false, title: "شهادة إتمام", intro_text: "تشهد {org} بأن", completion_text: "قد أتمّ بنجاح دورة", hours_text: "بإجمالي {hours} ساعات تعلم", org_name: "", signer_name: "", signer_title: "", footer_text: "", show_hours: true, show_serial: true };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const merge = (st) => { const o = Object.assign({}, DEF); Object.keys(st || {}).forEach((k) => { if (st[k] !== null && st[k] !== undefined && st[k] !== "") o[k] = st[k]; }); return o; };
  const url = (serial) => location.origin + location.pathname + "#/verify/" + encodeURIComponent(serial);
  /* rec: {holder_name, serial, issued_at, hours, status}; st: إعدادات الدورة؛ prog: {name:{ar}, hours} */
  function html(rec, st, prog) {
    const s = merge(st), org = s.org_name || (window.SITE && window.SITE.name) || "Ahmed Aldeib", pname = (prog && prog.name && prog.name.ar) || (prog && prog.code) || "";
    const hours = rec.hours != null ? rec.hours : prog && prog.hours, date = new Date(rec.issued_at || Date.now()).toLocaleDateString("ar-u-nu-latn", { year: "numeric", month: "long", day: "numeric" });
    const fill = (t) => esc(t).replace(/\{org\}/g, esc(org)).replace(/\{name\}/g, esc(rec.holder_name)).replace(/\{course\}/g, esc(pname)).replace(/\{hours\}/g, esc(hours)).replace(/\{date\}/g, esc(date));
    return `<div class="cert${rec.status === "revoked" ? " cert-revoked" : ""}"><div class="logo" aria-hidden="true">AD</div><small>${esc(org)}</small>
      <h1>${fill(s.title)}</h1><p style="margin:0">${fill(s.intro_text)}</p><div><span class="name">${esc(rec.holder_name)}</span></div>
      <p style="margin:0">${fill(s.completion_text)}</p><div class="course">${esc(pname)}</div>
      ${s.show_hours && hours ? `<p style="margin:0">${fill(s.hours_text)}</p>` : ""}<small>${esc(date)}</small>
      ${s.signer_name ? `<div class="cert-sign"><b>${esc(s.signer_name)}</b>${s.signer_title ? `<span>${esc(s.signer_title)}</span>` : ""}</div>` : ""}
      ${s.footer_text ? `<p class="cert-foot">${fill(s.footer_text)}</p>` : ""}
      ${s.show_serial && rec.serial ? `<small class="cert-serial" dir="ltr">${esc(rec.serial)} · ${esc(url(rec.serial))}</small>` : ""}${rec.status === "revoked" ? `<div class="cert-stamp">ملغاة</div>` : ""}</div>`;
  }
  window.CERTV = { DEF, merge, html, url, esc };
})();
