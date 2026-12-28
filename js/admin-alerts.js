/* إدارة إشعارات المدير (إدارة التواصل والتفاعل): مفتاح تشغيل/إيقاف لكل نوع تنبيه يصل إلى جرس لوحة الإدارة.
   التفضيلات في جدول admin_alert_prefs (للمدير فقط عبر RLS)؛ المشغّلات في قاعدة البيانات تتحقق منها قبل إدراج الإشعار.
   «رسائل التواصل» يعرضها الجرس مباشرة من جدول الرسائل، ويقرأ js/notifications.js هذا التفضيل ليُظهرها أو يُخفيها. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const KINDS = [
    ["new_user", "مستخدم جديد", "New user", "عند تسجيل مستخدم جديد في المنصة.", "When a new user signs up."],
    ["contact", "استفسار من «تواصل معنا»", "Contact inquiry", "عند وصول رسالة جديدة من نموذج التواصل؛ تُحتسب في عدّاد الجرس حتى تفتحها.", "When a new message arrives from the contact form; counted on the bell until you open it."],
    ["review", "تقييم دورة", "Course rating", "عند إرسال متدرب تقييمًا جديدًا لدورة.", "When a learner submits a new course rating."],
    ["sub_request", "طلب اشتراك جديد", "New subscription request", "عند إرسال طلب اشتراك من الموقع أو لوحة المتدرب.", "When a subscription request is submitted."],
    ["feedback", "ملاحظة من متدرب", "Learner feedback", "عند وصول ملاحظة أو بلاغ جديد في التغذية الراجعة.", "When new feedback is submitted."],
    ["company_certificate", "شهادات من الشركة", "Company certificates", "عند وصول شهادة جديدة من منصة الشركة.", "When the company platform sends a certificate."],
    ["company_group", "مجموعات تدريبية من الشركة", "Company training groups", "عند وصول مجموعة جديدة من منصة الشركة.", "When a new group arrives from the company platform."],
    ["sub_expiring", "اشتراكات قاربت على الانتهاء", "Subscriptions expiring", "ملخص يومي (7:15 صباحًا) بعدد الاشتراكات التي تنتهي خلال 7 أيام.", "A daily summary (07:15) of subscriptions ending within 7 days."],
    ["certificate", "إصدار شهادة", "Certificate issued", "عند إصدار شهادة لمتدرب.", "When a certificate is issued."]
  ];
  const R = { prefs: null, loading: false, err: "", tab: "company" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const on = (k) => !R.prefs || R.prefs[k] !== false;

  async function load() {
    R.loading = true; R.err = ""; paint();
    try {
      const r = await X.db.from("admin_alert_prefs").select("key,enabled");
      if (r.error) throw r.error;
      R.prefs = {}; (r.data || []).forEach((x) => (R.prefs[x.key] = x.enabled));
    } catch (e) { R.err = H.err(e); }
    R.loading = false; paint();
  }
  function body() {
    if (R.err) return `<div class="adm-empty"><p class="adm-err">${esc(R.err)}</p><button type="button" class="btn btn-line sm" data-al="reload">${b("إعادة المحاولة", "Retry")}</button></div>`;
    if (!R.prefs) return `<div class="adm-load"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`;
    const row = ([k, a, e, da, de]) => `<li class="al-row"><div><b>${b(a, e)}</b><small>${b(da, de)}</small></div><label class="al-sw"><input type="checkbox" data-al-k="${k}" ${on(k) ? "checked" : ""} aria-label="${esc(b(a, e))}"><span>${on(k) ? b("مفعّل", "On") : b("موقوف", "Off")}</span></label></li>`;
    /* تبويب لتنبيهات الشركة وآخر لتنبيهات المنصة */
    const co = R.tab === "company", of = (c) => KINDS.filter(([k]) => k.startsWith("company_") === c);
    const tab = (id, a, e, n) => `<button type="button" role="tab" class="${R.tab === id ? "on" : ""}" aria-selected="${R.tab === id}" data-al-tab="${id}">${b(a, e)} (${n})</button>`;
    return `<div class="adm-tabs" role="tablist">${tab("company", "من الشركة", "From the company", of(true).length)}${tab("platform", "من منصتي", "From my platform", of(false).length)}</div><ul class="al-list">${of(co).map(row).join("")}</ul>`;
  }
  function paint() { const el = root && root.querySelector("#al-body"); if (el) el.innerHTML = body(); }
  function view(o) {
    const emb = !!(o && o.embedded);
    return `${emb ? "" : `<header class="adm-head"><div><h1>${b("إدارة الإشعارات", "Notification Management")}</h1>`}<p class="${emb ? "an-note" : ""}">${b("اختر التنبيهات التي تصلك في جرس لوحة الإدارة. إيقاف نوع لا يحذف أي بيانات، ويوقف فقط ظهور تنبيهاته الجديدة. (تنبيهات انتهاء الاشتراك للمتدرب تُرسل تلقائيًا قبل شهر وأسبوع ويوم.)", "Choose which alerts reach the admin bell. Turning one off deletes no data; it only stops new alerts of that type. (Learner subscription-expiry reminders are sent automatically 30, 7 and 1 day before.)")}</p>${emb ? "" : "</div></header>"}
      <section class="sy-card"><div id="al-body"></div></section>`;
  }
  async function save(k, v, box) {
    const r = await X.db.from("admin_alert_prefs").upsert({ key: k, enabled: v, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (r.error) { X.toast(H.err(r.error), true); box.checked = !v; return; }
    R.prefs = R.prefs || {}; R.prefs[k] = v; paint();
    X.toast(v ? b("تم تفعيل هذا التنبيه", "Alert turned on") : b("تم إيقاف هذا التنبيه", "Alert turned off"));
    if (k === "contact" && window.NOTIF) window.NOTIF.reload();
  }
  function wire(el) {
    root = el; paint(); if (!R.prefs && !R.loading) load();
    el.addEventListener("change", (e) => { const t = e.target; if (t && t.hasAttribute && t.hasAttribute("data-al-k")) save(t.dataset.alK, t.checked, t); });
    el.addEventListener("click", (e) => { const a = e.target.closest("[data-al]"); if (a && a.dataset.al === "reload") load(); const t = e.target.closest("[data-al-tab]"); if (t) { R.tab = t.dataset.alTab; paint(); } });
  }
  window.AALERTS = { init(ctx, h) { X = ctx; H = h; }, view, wire };
})();
