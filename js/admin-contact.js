/* رسائل «تواصل معنا» (إدارة النظام): الرسائل الواردة من نموذج صفحة التواصل، محفوظة في جدول contact_messages.
   القراءة والتعديل (الحالة والملاحظة فقط) للمدير عبر سياسات RLS؛ الإضافة لا تتم إلا من الدالة contact-submit.
   الرد يتم من بريدك: زر «رد بالبريد» يفتح رسالة جاهزة إلى المرسل. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const R = { rows: null, loading: false, err: "", f: "all", q: "", open: null };
  const ST = [["new", "جديدة", "New"], ["read", "مقروءة", "Read"], ["replied", "تم الرد", "Replied"]];
  const TOPIC = { general: ["استفسار عام", "General"], subscription: ["الاشتراك في دورة", "Subscription"], pmp: ["دورة PMP", "PMP course"], capm: ["دورة CAPM", "CAPM course"], inperson: ["الدورات الحضورية", "In-person"], technical: ["مشكلة تقنية", "Technical"], other: ["أخرى", "Other"] };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const stName = (k) => { const s = ST.find((x) => x[0] === k); return s ? b(s[1], s[2]) : k; };
  const tName = (k) => { const t = TOPIC[k]; return t ? b(t[0], t[1]) : k; };
  const waNum = (p) => String(p || "").replace(/[^0-9]/g, "");
  const COLS = "id,code,name,email,phone,topic,message,lang,status,note,email_sent,created_at";

  async function load() {
    R.loading = true; R.err = ""; paint();
    try {
      const r = await X.db.from("contact_messages").select(COLS).order("created_at", { ascending: false }).limit(300);
      if (r.error) throw r.error; R.rows = r.data || [];
    } catch (e) { R.err = H.err(e); }
    R.loading = false; paint();
  }
  const shown = () => (R.rows || []).filter((x) => (R.f === "all" || x.status === R.f) && (!R.q || (x.name + " " + x.email + " " + x.code + " " + x.message).toLowerCase().includes(R.q.toLowerCase())));
  function counts() {
    const rows = R.rows || [], c = (k) => rows.filter((x) => x.status === k).length;
    const week = rows.filter((x) => Date.now() - new Date(x.created_at) < 7 * 864e5).length;
    return `<div class="an-nums"><div><b>${N(rows.length)}</b><small>${b("إجمالي الرسائل", "Total messages")}</small></div><div><b>${N(c("new"))}</b><small>${b("جديدة", "New")}</small></div><div><b>${N(week)}</b><small>${b("آخر 7 أيام", "Last 7 days")}</small></div><div><b>${N(c("replied"))}</b><small>${b("تم الرد", "Replied")}</small></div></div>`;
  }
  function card(x) {
    const open = R.open === x.id, long = x.message.length > 220;
    const subj = encodeURIComponent((x.lang === "en" ? "Re: your message to Ahmed Aldeib" : "رداً على رسالتك إلى Ahmed Aldeib") + " (" + x.code + ")");
    return `<article class="acm-c st-${esc(x.status)}" data-cid="${esc(x.id)}">
      <header class="acm-h"><div><b>${esc(x.name)}</b> <small dir="ltr">${esc(x.email)}${x.phone ? " · " + esc(x.phone) : ""}</small></div><small>${esc(H.dt(x.created_at))}</small></header>
      <div class="acm-m"><span class="ct-tag">${esc(tName(x.topic))}</span><span class="acm-code" dir="ltr">${esc(x.code)}</span>${x.email_sent ? "" : `<span class="acm-warn" title="${esc(b("لم يُرسَل إشعار بريدي لهذه الرسالة؛ هي محفوظة هنا.", "No email notification went out for this message; it is saved here."))}">${b("بلا إشعار بريدي", "No email alert")}</span>`}</div>
      <p class="acm-b" dir="auto">${esc(!open && long ? x.message.slice(0, 220) + "…" : x.message)}</p>${long ? `<button type="button" class="btn btn-line sm" data-cm="toggle">${open ? b("عرض أقل", "Show less") : b("عرض الكل", "Show all")}</button>` : ""}
      <div class="acm-row"><span class="an-acts"><a class="btn btn-gold sm" data-cm="mail" href="mailto:${esc(x.email)}?subject=${subj}">${b("رد بالبريد", "Reply by email")}</a>${x.phone ? `<a class="btn btn-line sm" href="https://wa.me/${waNum(x.phone)}" target="_blank" rel="noopener noreferrer">${b("واتساب", "WhatsApp")}</a>` : ""}</span>
        <label class="afb-sl"><span>${b("الحالة", "Status")}</span><select data-cm-st>${ST.map(([k, a, e]) => `<option value="${k}" ${x.status === k ? "selected" : ""}>${esc(b(a, e))}</option>`).join("")}</select></label></div>
      <input class="acm-note" data-cm-note maxlength="500" value="${esc(x.note || "")}" placeholder="${esc(b("ملاحظة داخلية…", "Internal note…"))}" aria-label="${esc(b("ملاحظة", "Note"))}"></article>`;
  }
  function list() {
    if (R.loading && !R.rows) return H.loading();
    if (R.err) return H.errBox(R.err, "reload");
    const rows = shown();
    if (!rows.length) return `<p class="an-note">${b("لا توجد رسائل مطابقة.", "No matching messages.")}</p>`;
    return `<div class="acm-list">${rows.map(card).join("")}</div>`;
  }
  function view(o) {
    const emb = !!(o && o.embedded);
    return `${emb ? "" : `<header class="adm-head"><div><h1>${b("رسائل التواصل", "Contact Messages")}</h1>`}<p class="${emb ? "an-note" : ""}">${b("الرسائل الواردة من نموذج صفحة «تواصل معنا». تصلك أيضًا على البريد، وهنا نسخة محفوظة تتابع منها حالتها.", "Messages from the Contact page form. They also reach your email; this is the saved copy where you track them.")}</p>${emb ? "" : "</div></header>"}
      <section class="sy-card"><div id="cm-nums"></div></section>
      <section class="sy-card an-logc"><div class="an-logh"><h2>${b("الرسائل", "Messages")}</h2><span class="an-acts"><button type="button" class="btn btn-line sm" data-cm="reload">${b("تحديث", "Refresh")}</button></span></div>
        <div class="an-filter"><select id="cm-f" aria-label="${esc(b("تصفية بالحالة", "Filter by status"))}"><option value="all">${b("كل الحالات", "All statuses")}</option>${ST.map(([k, a, e]) => `<option value="${k}">${esc(b(a, e))}</option>`).join("")}</select><input id="cm-q" type="search" placeholder="${esc(b("بحث بالاسم أو البريد أو الرقم…", "Search name, email or code…"))}" aria-label="${esc(b("بحث", "Search"))}"></div>
        <div id="cm-list"></div></section>`;
  }
  function paint() {
    if (!root) return;
    const n = root.querySelector("#cm-nums"); if (n) n.innerHTML = R.rows ? counts() : "";
    const l = root.querySelector("#cm-list"); if (l) l.innerHTML = list();
    const f = root.querySelector("#cm-f"); if (f) f.value = R.f;
  }
  async function save(id, patch) {
    const r = await X.db.from("contact_messages").update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq("id", id);
    if (r.error) { X.toast(H.err(r.error), true); return false; }
    const row = (R.rows || []).find((x) => x.id === id); if (row) Object.assign(row, patch); paint(); return true;
  }
  function wire(el) {
    root = el; paint(); if (!R.rows && !R.loading) load();
    el.addEventListener("input", (e) => { if (e.target.id === "cm-q") { R.q = e.target.value; const l = el.querySelector("#cm-list"); l.innerHTML = list(); } });
    el.addEventListener("change", (e) => {
      const t = e.target, c = t.closest && t.closest("[data-cid]");
      if (t.id === "cm-f") { R.f = t.value; paint(); }
      else if (c && t.hasAttribute("data-cm-st")) save(c.dataset.cid, { status: t.value }).then(() => { if (window.NOTIF) window.NOTIF.reload(); });
      else if (c && t.hasAttribute("data-cm-note")) save(c.dataset.cid, { note: t.value.trim() || null });
    });
    el.addEventListener("click", (e) => {
      const c0 = e.target.closest("[data-cid]");
      /* فتح الاستفسار (النقر عليه) يعلّمه مقروءًا فينقص عدّاد الجرس */
      if (c0 && !e.target.closest("select,input,textarea")) { const r0 = (R.rows || []).find((x) => x.id === c0.dataset.cid); if (r0 && r0.status === "new") { save(r0.id, { status: "read" }).then(() => { if (window.NOTIF) window.NOTIF.reload(); }); } }
      const a = e.target.closest("[data-cm]"); if (!a) return;
      const c = a.closest("[data-cid]"), id = c && c.dataset.cid;
      if (a.dataset.cm === "reload") load();
      else if (a.dataset.cm === "toggle") { R.open = R.open === id ? null : id; paint(); }
      else if (a.dataset.cm === "mail") { const row = (R.rows || []).find((x) => x.id === id); if (row && row.status === "new") save(id, { status: "read" }).then(() => { if (window.NOTIF) window.NOTIF.reload(); }); }
    });
  }
  window.ACONTACT = { init(ctx, h) { X = ctx; H = h; }, view, wire };
})();
