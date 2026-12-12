/* طلبات الاشتراك (إدارة النظام): الطلبات القادمة من نافذة «اشترك الآن/أبدِ اهتمامك» في الموقع.
   القراءة والتعديل (الحالة والملاحظة فقط) للمدير عبر سياسات RLS على جدول subscription_requests؛ الإضافة لا تتم إلا من الدالة submit_subscription_request. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const R = { rows: null, loading: false, err: "", f: "all", q: "", busy: "", add: false, addErr: "" };
  const SRC = [["site", "الموقع", "Website"], ["company", "الشركة", "Company"]];
  const ST = [["new", "جديد", "New"], ["contacted", "تم التواصل", "Contacted"], ["awaiting_payment", "محال للشركة (بانتظار الدفع)", "With company (awaiting payment)"], ["subscribed", "اشترك", "Subscribed"], ["rejected", "مرفوض", "Rejected"]];
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const stName = (k) => { const s = ST.find((x) => x[0] === k); return s ? b(s[1], s[2]) : k; };
  const waNum = (p) => String(p || "").replace(/[^0-9]/g, "");

  async function load() {
    R.loading = true; R.err = ""; paint();
    try {
      const r = await X.db.from("subscription_requests").select("id,code,name,phone,program_id,program_label,status,note,source,created_at").order("created_at", { ascending: false }).limit(300);
      if (r.error) throw r.error; R.rows = r.data || [];
    } catch (e) { R.err = H.err(e); }
    R.loading = false; paint();
  }
  const shown = () => (R.rows || []).filter((x) => (R.f === "all" || x.status === R.f) && (!R.q || (x.name + " " + x.phone + " " + x.code + " " + (x.program_label || "")).toLowerCase().includes(R.q.toLowerCase())));
  function counts() {
    const c = {}; (R.rows || []).forEach((x) => (c[x.status] = (c[x.status] || 0) + 1));
    const week = (R.rows || []).filter((x) => Date.now() - new Date(x.created_at) < 7 * 864e5).length;
    return `<div class="an-nums"><div><b>${N((R.rows || []).length)}</b><small>${b("إجمالي الطلبات", "Total requests")}</small></div><div><b>${N(week)}</b><small>${b("آخر 7 أيام", "Last 7 days")}</small></div><div><b>${N(c.new || 0)}</b><small>${b("جديدة", "New")}</small></div><div><b>${N(c.subscribed || 0)}</b><small>${b("تحوّلت لاشتراك", "Converted")}</small></div></div>`;
  }
  function table() {
    if (R.loading && !R.rows) return H.loading();
    if (R.err) return H.errBox(R.err, "reload");
    const rows = shown();
    if (!rows.length) return `<p class="an-note">${b("لا توجد طلبات مطابقة.", "No matching requests.")}</p>`;
    return `<div class="an-tw"><table class="an-tb"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("الطلب", "Request")}</th><th>${b("البرنامج", "Program")}</th><th>${b("الحالة", "Status")}</th><th>${b("ملاحظة", "Note")}</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(H.dt(x.created_at))}</td>
      <td><b>${esc(x.name)}</b><small dir="ltr">${esc(x.code)} · ${esc(x.phone)}</small><small>${esc(b("المصدر:", "Source:"))} ${esc(b(...(SRC.find((q) => q[0] === x.source) || SRC[0]).slice(1)))}</small><span class="an-acts"><a class="btn btn-line sm" href="https://wa.me/${waNum(x.phone)}" target="_blank" rel="noopener noreferrer">${b("واتساب", "WhatsApp")}</a>${X.subDlg ? `<button type="button" class="btn btn-gold sm" data-sr="enroll">${b("تسجيل اشتراك", "Enroll")}</button>` : ""}</span></td>
      <td>${esc(x.program_label || x.program_id)}</td>
      <td><select data-sr-st="${esc(x.id)}" aria-label="${esc(b("الحالة", "Status"))}">${ST.map(([k, a, e]) => `<option value="${k}" ${x.status === k ? "selected" : ""}>${esc(b(a, e))}</option>`).join("")}</select></td>
      <td><input data-sr-note="${esc(x.id)}" maxlength="500" value="${esc(x.note || "")}" placeholder="${esc(b("ملاحظة…", "Note…"))}" aria-label="${esc(b("ملاحظة", "Note"))}"></td></tr>`).join("")}</tbody></table></div>`;
  }
  function view(o) {
    const emb = !!(o && o.embedded);
    return `${emb ? "" : `<header class="adm-head"><div><h1>${b("طلبات الاشتراك", "Subscription requests")}</h1>`}<p class="${emb ? "an-note" : ""}">${b("سجل واحد للمشتركين المحتملين من الموقع (زر «اشترك الآن») ومن الشركة (تضيفهم أنت). بعد تأكيد الدفع أضف المتدرب للدورة من صفحة المستخدمين ثم غيّر حالته إلى «اشترك».", "One log for prospects from the website (Subscribe button) and from the company (added by you). After payment is confirmed, enroll the learner from the Users page, then set the status to Subscribed.")}</p>${emb ? "" : "</div></header>"}
      <section class="sy-card"><div id="sr-nums"></div></section>
      <section class="sy-card an-logc"><div class="an-logh"><h2>${b("الطلبات", "Requests")}</h2><span class="an-acts"><button type="button" class="btn btn-gold sm" data-sr="add">${b("إضافة مشترك يدويًا", "Add manually")}</button><button type="button" class="btn btn-line sm" data-sr="reload">${b("تحديث", "Refresh")}</button></span></div><div id="sr-add"></div>
        <div class="an-filter"><select id="sr-f" aria-label="${esc(b("تصفية بالحالة", "Filter by status"))}"><option value="all">${b("كل الحالات", "All statuses")}</option>${ST.map(([k, a, e]) => `<option value="${k}">${esc(b(a, e))}</option>`).join("")}</select><input id="sr-q" type="search" autocomplete="off" placeholder="${esc(b("ابحث بالاسم أو الهاتف أو رقم الطلب", "Search name, phone or code"))}"></div>
        <div id="sr-list"></div></section>`;
  }
  function addForm() {
    const P = (window.PROGRAMS || []).map((p) => `<option value="${esc(p.id)}">${esc(p.code)}</option>`).join("");
    return `<form id="sr-addf" class="an-addf" novalidate><input id="sr-an" maxlength="80" placeholder="${esc(b("الاسم", "Name"))}" aria-label="${esc(b("الاسم", "Name"))}"><input id="sr-ap" type="tel" dir="ltr" maxlength="22" placeholder="+218…" aria-label="${esc(b("الهاتف", "Phone"))}"><select id="sr-ag" aria-label="${esc(b("البرنامج", "Program"))}">${P}</select><select id="sr-as" aria-label="${esc(b("المصدر", "Source"))}">${SRC.map(([k, a, e]) => `<option value="${k}" ${k === "company" ? "selected" : ""}>${esc(b(a, e))}</option>`).join("")}</select><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button><button type="button" class="btn btn-line sm" data-sr="cancel">${b("إلغاء", "Cancel")}</button><p class="sr-err" role="alert">${esc(R.addErr)}</p></form>`;
  }
  async function addRow(f) {
    const name = f.querySelector("#sr-an").value.trim(), ph = f.querySelector("#sr-ap").value.replace(/[\s\-().]/g, "").replace(/^00/, "+");
    if (name.length < 2) { R.addErr = b("اكتب الاسم.", "Enter the name."); return paint(); }
    if (!/^\+?[0-9]{7,15}$/.test(ph)) { R.addErr = b("رقم الهاتف غير صحيح (مع رمز الدولة).", "Invalid phone (with country code)."); return paint(); }
    const pid = f.querySelector("#sr-ag").value, p = (window.PROGRAMS || []).find((x) => x.id === pid);
    const r = await X.db.from("subscription_requests").insert({ name, phone: ph, program_id: pid, program_label: p ? p.code : null, source: f.querySelector("#sr-as").value, lang: "ar", status: f.querySelector("#sr-as").value === "company" ? "subscribed" : "new" });
    if (r.error) { R.addErr = H.err(r.error); return paint(); }
    R.add = false; R.addErr = ""; load();
  }
  function paint() {
    if (!root) return;
    const ad = root.querySelector("#sr-add"); if (ad && !(R.add && ad.firstChild && !R.addErr)) ad.innerHTML = R.add ? addForm() : "";
    const bd = document.getElementById("sr-badge"); if (bd) { const k = (R.rows || []).filter((x) => x.status === "new").length; bd.textContent = k ? N(k) : ""; bd.hidden = !k; }
    const n = root.querySelector("#sr-nums"); if (n) n.innerHTML = R.rows ? counts() : "";
    const l = root.querySelector("#sr-list"); if (l) l.innerHTML = table();
  }
  async function save(id, patch) {
    const r = await X.db.from("subscription_requests").update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq("id", id);
    if (r.error) { R.err = H.err(r.error); paint(); return false; }
    const row = (R.rows || []).find((x) => x.id === id); if (row) Object.assign(row, patch); paint(); return true;
  }
  function wire(el) {
    root = el; paint(); if (!R.rows && !R.loading) load();
    el.addEventListener("input", (e) => { if (e.target.id === "sr-q") { R.q = e.target.value; const l = el.querySelector("#sr-list"), p = e.target.selectionStart; l.innerHTML = table(); } });
    el.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "sr-f") { R.f = t.value; paint(); }
      else if (t.dataset && t.dataset.srSt) save(t.dataset.srSt, { status: t.value });
      else if (t.dataset && t.dataset.srNote) save(t.dataset.srNote, { note: t.value.trim() || null });
    });
    el.addEventListener("click", (e) => { const a = e.target.closest("[data-sr]"); if (a && a.dataset.sr === "enroll") { X.subDlg(null); } else if (a && a.dataset.sr === "add") { R.add = true; R.addErr = ""; paint(); const i = el.querySelector("#sr-an"); if (i) i.focus(); } else if (a && a.dataset.sr === "cancel") { R.add = false; R.addErr = ""; paint(); } else if (a && a.dataset.sr === "reload" || e.target.closest("[data-sy='reload']")) load(); });
    el.addEventListener("submit", (e) => { if (e.target.id === "sr-addf") { e.preventDefault(); addRow(e.target); } });
  }
  /* تحميل صامت لعدّاد «جديد» على تبويب الاشتراكات قبل فتح تبويب الطلبات */
  async function preload() {
    if (R.rows || R.loading || !X) return;
    try { const r = await X.db.from("subscription_requests").select("id,code,name,phone,program_id,program_label,status,note,source,created_at").order("created_at", { ascending: false }).limit(300); if (!r.error) { R.rows = r.data || []; const bd = document.getElementById("sr-badge"); if (bd) { const k = R.rows.filter((x) => x.status === "new").length; bd.textContent = k ? N(k) : ""; bd.hidden = !k; } } } catch (e) { /* العدّاد اختياري */ }
  }
  window.ASUBREQ = { init(ctx, h) { X = ctx; H = h; }, view, wire, preload };
})();
