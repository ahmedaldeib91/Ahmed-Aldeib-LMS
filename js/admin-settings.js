/* صفحة «إعدادات المنصة» في إدارة النظام (#/admin/system/settings).
   window.AdminSettings = { mount(el, ctx), unmount() } — تُستدعى من js/admin-system.js.
   - القراءة: admin_get_settings() · الحفظ: admin_save_settings(p_changes, p_note, p_expected_updated_at) (تزامن تفاؤلي)
   - الاستعادة للافتراضي: admin_reset_settings(p_prefix) أو حفظ null للمفاتيح · السجل: admin_settings_history()
   - الصور: حاوية brand-assets (قراءة عامة، كتابة للمدير فقط، 1 MiB، png/jpeg/webp/ico؛ لا SVG)
   - التطبيق على الموقع والمعاينة: js/site-settings.js (window.SITESET). كل الأمان الفعلي في الخادم (is_admin + _setting_validate).
   المسودة (التغييرات غير المحفوظة) تبقى في الذاكرة طوال الجلسة حتى الحفظ أو الإلغاء. */
(function () {
  "use strict";
  let X = null, host = null, alive = false;
  const S = { loaded: null, token: null, loading: false, err: "", draft: {}, tab: "brand", preview: false, busy: "", conflict: false, files: null, filesErr: "", pend: {}, note: "", ga: undefined, gaBusy: false, gaErr: "" };
  const SS = () => window.SITESET;
  const b = (ar, en) => (X ? X.b(ar, en) : ar);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const isAr = () => (X && X.isAr ? X.isAr() : true);
  const db = () => (X && X.db) || (window.CLOUD && window.CLOUD.client);
  const toast = (m, bad) => (X && X.toast ? X.toast(m, bad) : null);
  /* أدوات محلية (لا تعتمد على تهيئة admin-system حتى تعمل الوحدة مستقلة) */
  const H = () => ({
    loading: () => `<div class="adm-load" aria-busy="true"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`,
    dt: (d) => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? String(d) : x.toLocaleString(isAr() ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); },
    err: (e) => { try { if (window.ASYS && window.ASYS.H && X) return window.ASYS.H.err(e); } catch (z) { /* ignore */ } return String((e && e.message) || e || b("حدث خطأ غير متوقع.", "Unexpected error.")); }
  });
  const eq = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  const BUCKET = "brand-assets", MAXB = 1048576, MIME = ["image/png", "image/jpeg", "image/webp", "image/x-icon", "image/vnd.microsoft.icon"];
  const HTMLRE = /(<\s*\/?\s*[A-Za-z!?]|\bon[a-z]+\s*=)/i, CTRL = /[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/;

  /* ---------- تعريف الأقسام ---------- */
  /* ap: live = يُطبَّق على الموقع · ui = واجهة فقط (لا يفرضه الخادم) · stored = محفوظ فقط، لم يُطبَّق بعد */
  const F = (k, t, l, o) => Object.assign({ k, t, l }, o || {});
  const SECTIONS = [
    { id: "brand", ic: "M4 20h16M6 16l6-12 6 12M9 11h6", t: ["الهوية", "Brand identity"], reset: "brand",
      d: ["اسم المنصة وشعارها وأيقونة المتصفح ونص التذييل. يظهر الاسم في عنوان كل صفحة.", "Platform name, logo, favicon and footer text. The name is used in every page title."],
      f: [F("brand.name", "bi", ["اسم المنصة", "Platform name"], { max: 80, req: true, ap: "live", h: ["يظهر في الترويسة وعنوان الصفحة. الافتراضي يحتفظ بالتصميم الحالي «Ahmed Aldeib».", "Shown in the header and page title. The default keeps the current “Ahmed Aldeib” design."] }),
        F("brand.tagline", "bi", ["الوصف المختصر (في التذييل)", "Tagline (footer)"], { max: 200, ap: "live" }),
        F("brand.footer_text", "bi", ["سطر الحقوق في التذييل", "Footer copyright line"], { max: 300, ap: "live" }),
        F("brand.logo", "image", ["الشعار (الوضع الفاتح)", "Logo (light mode)"], { ap: "live", h: ["مربع، 256×256 أو أكبر. PNG/JPG/WebP حتى 1 ميغابايت.", "Square, 256×256 or larger. PNG/JPG/WebP up to 1 MB."] }),
        F("brand.dark_logo", "image", ["الشعار (الوضع الداكن، اختياري)", "Logo (dark mode, optional)"], { ap: "live", h: ["إن تُرك فارغًا يُستخدم شعار الوضع الفاتح.", "If empty, the light logo is used."] }),
        F("brand.favicon", "image", ["أيقونة المتصفح (Favicon)", "Favicon"], { ap: "live", ico: true, h: ["PNG أو ICO مربعة (32×32 أو 192×192).", "Square PNG or ICO (32×32 or 192×192)."] })] },
    { id: "colors", ic: "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1-.8-1.4-.8-2.3 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z", t: ["الألوان", "Colors"], keysReset: true,
      d: ["ألوان الهوية تُطبَّق على الوضعين الفاتح والداكن؛ في الداكن يُشتق تلقائيًا لون أفتح إن كان التباين غير كافٍ.", "Brand colors apply to light and dark mode; in dark mode a lighter variant is derived automatically when contrast is too low."],
      f: [F("theme.public.primary_color", "color", ["اللون الأساسي (الأزرار والروابط)", "Primary (buttons & links)"], { ap: "live" }),
        F("theme.public.accent_color", "color", ["لون التمييز (الذهبي)", "Accent (gold)"], { ap: "live" }),
        F("theme.public.secondary_color", "color", ["اللون الثانوي (الأزرق)", "Secondary (blue)"], { ap: "live" }),
        F("theme.public.radius", "num", ["استدارة الحواف (px)", "Corner radius (px)"], { min: 0, max: 24, step: 1, ap: "live" })] },
    { id: "fonts", ic: "M4 20l6-16h1l6 16M7 14h8", t: ["الخطوط", "Fonts"], keysReset: true,
      d: ["اختيار من قائمة خطوط محمّلة مسبقًا فقط (لا روابط خارجية).", "Choose from a fixed list of already-loaded fonts only (no external URLs)."],
      f: [F("theme.public.font_family", "font", ["خط النصوص", "Body font"], { ap: "live" }),
        F("theme.public.heading_font", "font", ["خط العناوين", "Heading font"], { ap: "live" }),
        F("theme.public.base_font_size", "num", ["حجم الخط الأساسي (px)", "Base font size (px)"], { min: 14, max: 20, step: 1, ap: "live" })] },
    { id: "badges", ic: "M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z", t: ["شارات الدورات", "Course badges"], reset: "badges",
      d: ["لون كل برنامج يُستخدم في بطاقته وصفحته ودروسه وشهادته، وإظهار شارة الشراكة.", "Each program's color (card, page, lessons, certificate) and the partner badge visibility."], dyn: true },
    { id: "exam", ic: "M9 4h6v3H9zM6 5h3M15 5h3v15H6V5M9 12h6M9 16h4", t: ["عرض الأسئلة والاختبارات", "Question & exam display"], reset: "exam_display",
      d: ["إعدادات عرض فقط (الخط والمسافات ولوحة الأسئلة). لا تغيّر منطق الاختبار ولا التصحيح ولا الوقت.", "Display only (font, spacing, question palette). Never changes exam logic, grading or timing."],
      f: [F("exam_display.question_font_size", "num", ["حجم خط السؤال (px)", "Question font size (px)"], { min: 14, max: 28, step: 1, ap: "live" }),
        F("exam_display.question_line_height", "num", ["تباعد الأسطر", "Line height"], { min: 1.2, max: 2.6, step: 0.1, ap: "live" }),
        F("exam_display.show_palette", "bool", ["إظهار لوحة أرقام الأسئلة", "Show the question number palette"], { ap: "live", h: ["يبقى التنقل بزرّي السابق/التالي متاحًا دائمًا.", "Previous/Next navigation always remains available."] })] },
    { id: "lang", ic: "M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18", t: ["اللغة والاتجاه", "Language & direction"], reset: "i18n",
      d: ["لغة الموقع الافتراضية للزائر الذي لم يختر لغة. الاتجاه يتبع اللغة تلقائيًا (العربية من اليمين).", "Default language for visitors who haven't chosen one. Direction follows the language (Arabic is RTL)."],
      f: [F("i18n.default_lang", "select", ["اللغة الافتراضية", "Default language"], { o: [["ar", ["العربية (RTL)", "Arabic (RTL)"]], ["en", ["English (LTR)", "English (LTR)"]]], ap: "live" }),
        F("i18n.show_lang_switch", "bool", ["إظهار زر تبديل اللغة", "Show the language switch"], { ap: "live" })] },
    { id: "general", ic: "M4 6h16M4 12h16M4 18h10", t: ["عام", "General"], reset: "general",
      d: ["بيانات التواصل المعروضة في صفحة «تواصل معنا» وزر واتساب.", "Contact details on the Contact page and the WhatsApp button."],
      f: [F("general.contact_email", "email", ["بريد التواصل", "Contact email"], { ap: "live" }),
        F("general.contact_phone", "phone", ["هاتف التواصل", "Contact phone"], { ap: "live" }),
        F("general.whatsapp_url", "url", ["رابط واتساب (https)", "WhatsApp link (https)"], { ap: "live", ph: "https://wa.me/..." }),
        F("general.show_whatsapp_float", "bool", ["إظهار زر واتساب العائم", "Show the floating WhatsApp button"], { ap: "live" })] },
    { id: "registration", ic: "M9 8a4 4 0 1 0 0 .01M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6", t: ["التسجيل", "Registration"], reset: "registration",
      d: ["إغلاق نموذج إنشاء الحساب في الموقع.", "Close the sign-up form on the site."], note: ["هذا إغلاق في الواجهة فقط: لإيقاف إنشاء الحسابات فعليًا عطّل «Allow new users to sign up» في إعدادات Supabase Auth.", "UI-level only: to truly stop account creation, disable “Allow new users to sign up” in Supabase Auth settings."],
      f: [F("registration.enabled", "bool", ["التسجيل مفتوح", "Registration open"], { ap: "ui" }),
        F("registration.closed_message", "bi", ["رسالة إغلاق التسجيل", "Registration-closed message"], { max: 500, ap: "ui" })] },
    { id: "notifications", ic: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20h4", t: ["الإشعارات", "Notifications"], reset: "notifications",
      d: ["تفضيلات إشعارات الإدارة (خاصة بالمدير، لا تظهر للزوار).", "Admin notification preferences (admin-only, never sent to visitors)."], note: ["محفوظة فقط — نظام البريد (send-email) لا يقرؤها بعد. لا تُرسل أي رسالة بسببها حاليًا.", "Stored only — the email system (send-email) does not read them yet. Nothing is sent because of them today."],
      f: [F("notifications.admin_email", "email", ["بريد إشعارات الإدارة", "Admin notification email"], { def: "", ap: "stored" }),
        F("notifications.signup_alert_enabled", "bool", ["تنبيه عند تسجيل مستخدم جديد", "Alert on new sign-up"], { def: false, ap: "stored" }),
        F("notifications.daily_digest_enabled", "bool", ["ملخص يومي", "Daily digest"], { def: false, ap: "stored" })] },
    { id: "security", ic: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", t: ["الأمان", "Security"], reset: "security",
      d: ["قيم سياسة للتوثيق (خاصة بالمدير). لا تُضعف ولا تغيّر ضوابط الأمان الفعلية.", "Policy values for documentation (admin-only). They never weaken or change the real security controls."],
      note: ["محفوظة فقط. الفرض الفعلي: طول كلمة المرور والتحقق (Turnstile CAPTCHA) ومدة الجلسة في إعدادات Supabase Auth؛ فحص كلمات المرور المسرّبة في js/pwned.js؛ صلاحيات المدير بـ is_admin() داخل كل دالة وسياسات RLS.", "Stored only. Real enforcement: password length, CAPTCHA (Turnstile) and session lifetime in Supabase Auth settings; leaked-password check in js/pwned.js; admin rights via is_admin() in every function plus RLS policies."],
      f: [F("security.min_password_length", "num", ["الحد الأدنى لطول كلمة المرور (سياسة)", "Minimum password length (policy)"], { def: 10, min: 8, max: 128, step: 1, ap: "stored" }),
        F("security.session_timeout_minutes", "num", ["مهلة الجلسة بالدقائق (سياسة)", "Session timeout, minutes (policy)"], { def: 10080, min: 5, max: 43200, step: 1, ap: "stored" })] },
    { id: "privacy", ic: "M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3", t: ["الخصوصية", "Privacy"], reset: "privacy",
      d: ["روابط الخصوصية وسياسة الاحتفاظ بالبيانات.", "Privacy links and data-retention policy."],
      f: [F("privacy.show_privacy_link", "bool", ["إظهار رابط سياسة الخصوصية في التذييل", "Show the privacy-policy link in the footer"], { ap: "live" }),
        F("privacy.data_retention_days", "num", ["مدة الاحتفاظ بالبيانات بالأيام (0 = غير محددة)", "Data retention in days (0 = unspecified)"], { def: 0, min: 0, max: 3650, step: 1, ap: "stored" })] },
    { id: "visitors", custom: true, ic: "M3 20h18M6 16v-5M11 16V7M16 16v-8M21 16v-3", t: ["إحصائيات زوار المنصة", "Visitor statistics"], f: [],
      d: ["قياس زيارات الموقع عبر Google Analytics: التفعيل ومعرّف القياس، والتقارير تُعرض في لوحة Google.", "Site traffic via Google Analytics: switch and measurement id; reports are shown in Google's dashboard."] },
    { id: "maintenance", ic: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z", t: ["وضع الصيانة", "Maintenance mode"], reset: "maintenance",
      d: ["عند التفعيل يرى الزوار والمتعلمون صفحة صيانة، ويبقى المدير قادرًا على الدخول واستخدام الموقع. صفحتا الدخول واستعادة كلمة المرور متاحتان دائمًا.", "When on, visitors and learners see a maintenance page; admins can still log in and use the site. Login and password-reset pages always stay reachable."],
      note: ["بوابة في الواجهة (البيانات محمية أصلًا بـ RLS). إن تعذّر على المتصفح جلب الإعدادات لا يُحجب أحد (تفشل مفتوحة).", "A front-end gate (data is already protected by RLS). If a browser can't fetch the settings nobody is blocked (fails open)."],
      f: [F("maintenance.enabled", "bool", ["تفعيل وضع الصيانة", "Enable maintenance mode"], { ap: "live", warn: true }),
        F("maintenance.message", "bi", ["رسالة الصيانة", "Maintenance message"], { max: 1000, ap: "live" }),
        F("maintenance.until_at", "datetime", ["موعد العودة المتوقع (اختياري)", "Expected back at (optional)"], { ap: "live" }),
        F("maintenance.show_banner", "bool", ["إظهار شريط «الموقع تحت الصيانة» أعلى الصفحة", "Show the “under maintenance” top bar"], { ap: "live", h: ["الشريط الحالي في الموقع؛ لا يحجب أي صفحة.", "The existing top bar; it does not block any page."] })] }
  ];
  /* شارات الدورات: حقل لون لكل برنامج من PROGRAMS */
  function badgeFields() {
    const P = window.PROGRAMS || [], cd = (SS() && SS().courseDef && SS().courseDef()) || {};
    return P.filter((p) => /^[a-z][a-z0-9_]{0,40}$/.test(p.id)).map((p) => F("badges." + p.id + "_color", "color", [(p.code || p.id) + " — لون البرنامج", (p.code || p.id) + " — program color"], { def: cd[p.id] || "#363d94", ap: "live" }))
      .concat([F("badges.show_partner_badge", "bool", ["إظهار شارة شريك التدريب المعتمد (PMI ATP)", "Show the PMI Authorized Training Partner badge"], { ap: "live" })]);
  }
  const fieldsOf = (sec) => (sec.dyn ? badgeFields() : sec.f);
  const secOf = (id) => SECTIONS.find((s) => s.id === id) || SECTIONS[0];
  const fieldOf = (k) => { for (const s of SECTIONS) { const f = fieldsOf(s).find((x) => x.k === k); if (f) return f; } return null; };
  const secOfKey = (k) => SECTIONS.find((s) => fieldsOf(s).some((f) => f.k === k));

  /* ---------- القيم ---------- */
  const def = (f) => (f.def !== undefined ? f.def : SS() ? SS().DEF[f.k] : undefined);
  const stored = (k) => { const r = S.loaded && S.loaded[k]; return r ? r.value : undefined; };
  const base = (f) => { const v = stored(f.k); return v !== undefined ? v : def(f); };
  const cur = (f) => (f.k in S.draft ? S.draft[f.k] : base(f));
  const dirtyIn = (sec) => fieldsOf(sec).filter((f) => f.k in S.draft);
  const dirtyAny = () => Object.keys(S.draft).length > 0;
  function setDraft(f, v) { if (eq(v, base(f))) delete S.draft[f.k]; else S.draft[f.k] = v; }

  /* تحقق محلي يطابق قواعد الخادم (الخادم يبقى المرجع) */
  function validate(f, v) {
    const E = (a, e) => b(a, e);
    if (f.t === "bi") {
      if (!v || typeof v !== "object") return E("قيمة غير صالحة", "Invalid value");
      for (const lg of ["ar", "en"]) { const s = String(v[lg] || ""); if (s.length > f.max) return E("النص أطول من " + f.max + " حرفًا", "Text longer than " + f.max + " characters"); if (HTMLRE.test(s) || CTRL.test(s)) return E("لا يُسمح بوسوم HTML أو نصوص برمجية", "HTML tags or script-like text are not allowed"); }
      if (f.req && !String(v.ar || "").trim() && !String(v.en || "").trim()) return E("أدخل الاسم بلغة واحدة على الأقل", "Enter the name in at least one language");
      return "";
    }
    if (f.t === "color") return /^#[0-9a-f]{6}$/i.test(v || "") ? "" : E("اللون بصيغة ‎#RRGGBB", "Color must be #RRGGBB");
    if (f.t === "num") { if (typeof v !== "number" || !isFinite(v)) return E("أدخل رقمًا", "Enter a number"); if (v < f.min || v > f.max) return E("بين " + f.min + " و" + f.max, "Between " + f.min + " and " + f.max); if (f.step === 1 && v !== Math.trunc(v)) return E("رقم صحيح فقط", "Whole number only"); return ""; }
    if (f.t === "bool") return typeof v === "boolean" ? "" : E("قيمة غير صالحة", "Invalid value");
    if (f.t === "font") return SS() && SS().FONTS[v] ? "" : E("خط غير مسموح", "Font not allowed");
    if (f.t === "select") return f.o.some((o) => o[0] === v) ? "" : E("اختيار غير صالح", "Invalid choice");
    if (f.t === "email") return v === "" || (/^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/.test(v) && v.length <= 254) ? "" : E("بريد غير صالح", "Invalid email");
    if (f.t === "phone") return v === "" || /^[0-9+() -]{5,25}$/.test(v) ? "" : E("هاتف غير صالح (أرقام و + - ( ) فقط)", "Invalid phone (digits, + - ( ) only)");
    if (f.t === "url") return v === "" || (/^https:\/\/[A-Za-z0-9.-]+(:[0-9]{2,5})?(\/[^\s"'<>\\`]*)?$/.test(v) && v.length <= 500) ? "" : E("رابط https:// فقط", "https:// links only");
    if (f.t === "datetime") return v === "" || !isNaN(new Date(v)) ? "" : E("تاريخ غير صالح", "Invalid date");
    if (f.t === "image") return v === "" || (SS() && SS().ok(f.k, v)) ? "" : E("صورة غير صالحة", "Invalid image");
    return "";
  }
  const errOf = (f) => (f.k in S.draft ? validate(f, S.draft[f.k]) : "");

  /* ---------- الخادم ---------- */
  async function rpc(fn, args) {
    const c = db(); if (!c) throw new Error("not authenticated");
    const { data, error } = await c.rpc(fn, args || {}); if (error) throw error; return data;
  }
  function errText(e) {
    const m = String((e && e.message) || e || ""), code = e && e.code;
    if (code === "40001" || /conflict/i.test(m)) return b("تعارض: عدّل مدير آخر هذه الإعدادات بعد تحميلك لها.", "Conflict: another admin changed these settings after you loaded them.");
    if (code === "22023" || /invalid setting/i.test(m)) return b("قيمة مرفوضة من الخادم: ", "Rejected by the server: ") + m.replace(/^invalid setting\s*/i, "");
    const h = H(); return h ? h.err(e) : m;
  }
  async function load(quiet) {
    S.loading = !quiet; S.err = ""; if (!quiet) render();
    try { const r = await rpc("admin_get_settings"); S.loaded = (r && r.settings) || {}; S.token = (r && r.updated_at) || null; S.conflict = false; }
    catch (e) { S.err = errText(e); }
    S.loading = false;
  }

  /* ---------- المعاينة (جلسة المدير فقط) ---------- */
  function previewMap() { const m = {}; Object.keys(S.draft).forEach((k) => { const f = fieldOf(k); if (f && !validate(f, S.draft[k])) m[k] = S.draft[k]; }); return m; }
  function syncPreview() { if (!SS()) return; if (S.preview) SS().preview(previewMap()); else SS().endPreview(); }

  /* ---------- الرسم ---------- */
  const svg = (d, s) => `<svg width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
  const AP = { live: ["مُطبَّق على الموقع", "Applied on the site", "ok"], ui: ["واجهة فقط", "UI only", "ui"], stored: ["محفوظ فقط — لم يُطبَّق بعد", "Stored only — not applied yet", "st"] };
  const apBadge = (a) => (AP[a] ? `<span class="st-ap st-ap-${AP[a][2]}">${b(AP[a][0], AP[a][1])}</span>` : "");
  const dtLocal = (iso) => { if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return ""; const p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); };
  function control(f) {
    const v = cur(f), id = "st-" + f.k.replace(/\./g, "-");
    switch (f.t) {
      case "bi": return `<div class="st-bi"><label><span>${b("بالعربية", "Arabic")}</span><input type="text" id="${id}" data-k="${f.k}" data-sub="ar" dir="rtl" lang="ar" maxlength="${f.max}" value="${esc((v && v.ar) || "")}"></label><label><span>${b("بالإنجليزية", "English")}</span><input type="text" data-k="${f.k}" data-sub="en" dir="ltr" lang="en" maxlength="${f.max}" value="${esc((v && v.en) || "")}"></label></div>`;
      case "color": return `<div class="st-color"><input type="color" id="${id}" data-k="${f.k}" data-sub="pick" value="${esc(/^#[0-9a-f]{6}$/i.test(v) ? v : "#000000")}" aria-label="${esc(b(f.l[0], f.l[1]))}"><input type="text" data-k="${f.k}" data-sub="hex" dir="ltr" maxlength="7" spellcheck="false" value="${esc(v)}" aria-label="HEX"><span class="st-sw" style="background:${/^#[0-9a-f]{6}$/i.test(v) ? v : "transparent"}"></span></div>`;
      case "bool": return `<label class="st-sw2"><input type="checkbox" id="${id}" data-k="${f.k}" ${v ? "checked" : ""}><span class="st-tg" aria-hidden="true"></span><span>${v ? b("مفعّل", "On") : b("معطّل", "Off")}</span></label>`;
      case "num": return `<input type="number" class="st-num" id="${id}" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${esc(v)}" dir="ltr">`;
      case "font": return `<select id="${id}" data-k="${f.k}">${Object.entries(SS().FONTS).map(([k, o]) => `<option value="${k}" ${k === v ? "selected" : ""} style="${o.body ? "font-family:" + esc(o.body) : ""}">${esc(b(o.l[0], o.l[1]))}</option>`).join("")}</select>`;
      case "select": return `<select id="${id}" data-k="${f.k}">${f.o.map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${esc(b(l[0], l[1]))}</option>`).join("")}</select>`;
      case "datetime": return `<input type="datetime-local" id="${id}" data-k="${f.k}" value="${esc(dtLocal(v))}" dir="ltr">`;
      case "image": {
        const up = S.busy === "up:" + f.k;
        return `<div class="st-img"><span class="st-thumb ${f.k === "brand.dark_logo" ? "dk" : ""}">${v ? `<img src="${esc(v)}" alt="" width="64" height="64">` : `<em>${b("الافتراضي", "Default")}</em>`}</span><div class="st-imga"><label class="btn btn-line sm st-file ${up ? "is-busy" : ""}"><input type="file" data-up="${f.k}" accept="image/png,image/jpeg,image/webp${f.ico ? ",image/x-icon,.ico" : ""}" ${up ? "disabled" : ""}>${up ? b("جارٍ الرفع…", "Uploading…") : b("رفع صورة", "Upload image")}</label>${v ? `<button type="button" class="btn btn-line sm" data-clear="${f.k}">${b("إزالة (الافتراضي)", "Remove (use default)")}</button>` : ""}<small dir="ltr" class="st-url">${esc(v ? v.replace(/^https:\/\/[^/]+\/storage\/v1\/object\/public\//, "…/") : "")}</small></div></div>`;
      }
      default: return `<input type="${f.t === "email" ? "email" : f.t === "url" ? "url" : "text"}" id="${id}" data-k="${f.k}" value="${esc(v)}" dir="ltr" ${f.ph ? `placeholder="${esc(f.ph)}"` : ""} maxlength="500">`;
    }
  }
  function fieldHtml(f) {
    const dirty = f.k in S.draft, isDef = eq(cur(f), def(f)), er = errOf(f);
    return `<div class="st-f ${dirty ? "is-dirty" : ""} ${f.warn && cur(f) === true ? "is-warn" : ""}" data-f="${f.k}"><div class="st-fh"><label for="st-${f.k.replace(/\./g, "-")}">${esc(b(f.l[0], f.l[1]))}</label>${apBadge(f.ap)}${dirty ? `<span class="st-mod">${b("معدّل", "Modified")}</span>` : ""}</div>
      ${f.h ? `<p class="st-h">${esc(b(f.h[0], f.h[1]))}</p>` : ""}${control(f)}
      <div class="st-fx"><p class="st-err" data-err="${f.k}" role="alert">${esc(er)}</p>${isDef ? "" : `<button type="button" class="st-link" data-def="${f.k}">${b("↺ القيمة الافتراضية", "↺ Default value")}</button>`}</div></div>`;
  }
  function contrastHtml() {
    if (!SS()) return "";
    const g = (k) => cur(fieldOf(k)), ok6 = (c) => /^#[0-9a-f]{6}$/i.test(c);
    const p = g("theme.public.primary_color"), a = g("theme.public.accent_color"), s = g("theme.public.secondary_color");
    if (![p, a, s].every(ok6)) return "";
    const C = SS().contrast, pd = SS().forDark(p);
    const rows = [[b("نص أبيض على الزر الأساسي", "White text on primary button"), p, "#ffffff"], [b("الروابط على الخلفية الفاتحة", "Links on light background"), p, "#F5F7FB"], [b("الروابط في الوضع الداكن (مشتق)", "Links in dark mode (derived)"), pd, "#0a1226"], [b("نص الزر الذهبي", "Gold button text"), "#1a1204", a], [b("نص أبيض على اللون الثانوي", "White text on secondary"), s, "#ffffff"]];
    const lvl = (r) => (r >= 4.5 ? ["ok", "AA ✓"] : r >= 3 ? ["mid", b("للنص الكبير فقط", "Large text only")] : ["bad", b("ضعيف ✗", "Too low ✗")]);
    return `<div class="st-prev" style="--p:${p};--a:${a};--s:${s};--pd:${pd}"><h3>${b("معاينة الألوان والتباين", "Color preview & contrast")}</h3>
      <div class="st-demo"><span class="st-d-btn">${b("زر أساسي", "Primary")}</span><span class="st-d-gold">${b("اشترك الآن", "Subscribe")}</span><span class="st-d-sec">${b("ثانوي", "Secondary")}</span><a class="st-d-link" href="#" tabindex="-1" onclick="return false">${b("رابط نصي", "Text link")}</a><span class="st-d-dark"><a href="#" tabindex="-1" onclick="return false">${b("رابط (داكن)", "Link (dark)")}</a></span></div>
      <table class="st-ct"><tbody>${rows.map(([l, fg, bg]) => { const r = C(fg, bg), v = lvl(r); return `<tr><td><span class="st-chip" style="color:${fg};background:${bg}">Aa</span></td><td>${esc(l)}</td><td dir="ltr">${r.toFixed(2)}:1</td><td><span class="st-lvl st-lvl-${v[0]}">${v[1]}</span></td></tr>`; }).join("")}</tbody></table>
      ${rows.some(([, fg, bg]) => C(fg, bg) < 4.5) ? `<p class="st-warnp" role="status">${b("⚠ بعض التراكيب تباينها أقل من 4.5:1 (معيار WCAG AA للنص العادي). يمكنك الحفظ، لكن يُفضّل اختيار لون أغمق/أفتح.", "⚠ Some combinations are below 4.5:1 (WCAG AA for normal text). You can still save, but a darker/lighter color is recommended.")}</p>` : ""}</div>`;
  }
  function fontHtml() {
    if (!SS()) return ""; const Fn = SS().FONTS, bf = Fn[cur(fieldOf("theme.public.font_family"))] || Fn.default, hf = Fn[cur(fieldOf("theme.public.heading_font"))] || Fn.default, sz = cur(fieldOf("theme.public.base_font_size"));
    return `<div class="st-prev st-fprev"><h3 style="${hf.head ? "font-family:" + esc(hf.head) : ""}">${b("عنوان تجريبي — إدارة المشاريع", "Sample heading — Project Management")}</h3><p style="${bf.body ? "font-family:" + esc(bf.body) + ";" : ""}font-size:${+sz || 16}px">${b("هذا نص تجريبي يوضح شكل الخط في الفقرات. The quick brown fox jumps over the lazy dog 0123456789.", "This is sample paragraph text. نص عربي تجريبي لعرض الخط 0123456789.")}</p></div>`;
  }
  function filesHtml() {
    const inUse = new Set(); ["brand.logo", "brand.dark_logo", "brand.favicon"].forEach((k) => { const f = fieldOf(k); [stored(k), cur(f)].forEach((v) => v && inUse.add(v)); });
    let body;
    if (S.files === null) body = `<button type="button" class="btn btn-line sm" data-act="files">${b("عرض الملفات المرفوعة", "Show uploaded files")}</button>`;
    else if (S.filesErr) body = `<p class="st-err">${esc(S.filesErr)}</p>`;
    else if (!S.files.length) body = `<p class="sy-muted">${b("لا توجد ملفات مرفوعة.", "No uploaded files.")}</p>`;
    else body = `<ul class="st-files">${S.files.map((x) => { const used = inUse.has(x.url); return `<li><img src="${esc(x.url)}" alt="" width="36" height="36" loading="lazy"><span dir="ltr">${esc(x.name)}</span><small>${(x.size / 1024).toFixed(0)} KB</small>${used ? `<em class="st-ap st-ap-ok">${b("مستخدم", "In use")}</em>` : `<button type="button" class="btn btn-line sm st-del" data-delfile="${esc(x.path)}">${b("حذف", "Delete")}</button>`}</li>`; }).join("")}</ul>`;
    return `<details class="st-filesbox" ${S.files ? "open" : ""}><summary>${b("ملفات الهوية المرفوعة", "Uploaded brand files")}</summary><p class="sy-muted">${b("تُحتفظ بالملفات المستخدمة سابقًا لإمكانية الاستعادة من السجل. الملفات غير المستخدمة يمكن حذفها نهائيًا.", "Previously used files are kept so history restores keep working. Unused files can be deleted permanently.")}</p>${body}</details>`;
  }
  const GA_RE = /^G-[A-Z0-9]{4,20}$/;
  async function gaLoad() {
    S.ga = null; S.gaErr = "";
    try { const { data, error } = await db().from("integrations").select("key,enabled,config,updated_at").eq("key", "ga").maybeSingle(); if (error) throw error; S.ga = data || { key: "ga", enabled: false, config: {} }; }
    catch (e) { S.ga = { key: "ga", enabled: false, config: {} }; S.gaErr = H().err(e); }
    render();
  }
  async function gaSave(p) {
    if (S.gaBusy) return; S.gaBusy = true; S.gaErr = ""; render();
    try { const { data, error } = await db().rpc("admin_save_integration_config", p); if (error) throw error; S.ga = data; toast(b("تم الحفظ.", "Saved.")); }
    catch (e) { S.gaErr = H().err(e); }
    S.gaBusy = false; render();
  }
  function gaHtml() {
    if (S.ga === undefined) { gaLoad(); }
    if (!S.ga) return H().loading();
    const g = S.ga, c = g.config || {}, on = !!g.enabled, id = c.measurement_id || "", ok = GA_RE.test(id);
    return `<div class="st-ga">${S.gaErr ? `<p class="st-err" role="alert">${esc(S.gaErr)}</p>` : ""}
      <div class="st-field"><div class="st-fh"><label for="ga-id">${b("معرّف القياس (Measurement ID)", "Measurement ID")}</label></div>
        <input id="ga-id" type="text" dir="ltr" maxlength="25" placeholder="G-XXXXXXXXXX" value="${esc(id)}" ${S.gaBusy ? "disabled" : ""}>
        <small class="sy-muted">${b("من Google Analytics ← Admin ← Data streams. يبدأ بـ G-.", "From Google Analytics → Admin → Data streams. Starts with G-.")}</small></div>
      <div class="st-field"><label class="st-sw2"><input type="checkbox" id="ga-anon" ${c.anonymize_ip !== false ? "checked" : ""} ${S.gaBusy ? "disabled" : ""}><span>${b("إخفاء عناوين IP للزوار", "Anonymize visitor IP addresses")}</span></label></div>
      <div class="st-btns"><button type="button" class="btn btn-line" data-act="ga-save" ${S.gaBusy ? "disabled" : ""}>${b("حفظ المعرّف", "Save id")}</button>
        <button type="button" class="btn ${on ? "btn-line" : "btn-gold"}" data-act="ga-toggle" aria-pressed="${on}" ${S.gaBusy || (!ok && !on) ? "disabled" : ""}>${on ? b("إيقاف التتبع", "Turn tracking off") : b("تفعيل التتبع", "Turn tracking on")}</button>
        <a class="btn btn-line" href="https://analytics.google.com/" target="_blank" rel="noopener noreferrer">${b("فتح تقارير Google Analytics", "Open Google Analytics reports")}</a></div>
      <p class="st-note">${on ? b("التتبع مفعّل: تُرسل صفحات الموقع العامة وصفحات المتعلمين إلى Google (لا تُرسل صفحات الإدارة، ولا يعمل مع متصفح مفعّل عليه «عدم التتبع»). تظهر الأرقام في Google خلال دقائق (التقارير الفورية)، والتقارير الكاملة خلال 24–48 ساعة.", "Tracking is on: public and learner pages are sent to Google (admin pages are not; browsers with Do-Not-Track are skipped). Numbers show in Google within minutes (realtime) and full reports within 24–48 hours.") : b("التتبع متوقف: لا يُحمَّل أي سكربت من Google على الموقع. أدخل المعرّف ثم فعّله.", "Tracking is off: no Google script loads on the site. Enter the id, then turn it on.")}</p>
      <p class="st-note">${b("ملاحظة خصوصية: تفعيل التتبع يرسل بيانات الزيارة إلى Google. تأكد من أن سياسة الخصوصية تذكر ذلك.", "Privacy note: turning tracking on sends visit data to Google. Make sure your privacy policy says so.")}</p></div>`;
  }
  function render() {
    if (!host || !alive) return;
    if (S.loading || (!S.loaded && !S.err)) { host.innerHTML = `<div class="st-wrap">${head()}${H() ? H().loading() : "…"}</div>`; return; }
    if (S.err && !S.loaded) { host.innerHTML = `<div class="st-wrap">${head()}<div class="sy-errbox" role="alert"><b>${b("تعذّر التحميل", "Could not load")}</b><p>${esc(S.err)}</p><button type="button" class="btn btn-line sm" data-act="reload">${b("إعادة المحاولة", "Retry")}</button></div></div>`; return; }
    const sec = secOf(S.tab), fs = fieldsOf(sec), dn = dirtyIn(sec).length;
    const last = fs.map((f) => S.loaded[f.k]).filter(Boolean).sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at)))[0];
    host.innerHTML = `<div class="st-wrap" dir="${isAr() ? "rtl" : "ltr"}">${head()}<div class="st-bar" data-bar>${barHtml()}</div>
      ${S.conflict ? `<div class="st-conf" role="alert"><b>${b("تعارض في الحفظ", "Save conflict")}</b><p>${b("عدّل مدير آخر بعض هذه الإعدادات بعد أن حمّلتها. أعد تحميل القيم الحالية (تبقى تعديلاتك في المسودة) ثم راجعها واحفظ.", "Another admin changed some of these settings after you loaded them. Reload the current values (your edits stay in the draft), review, then save.")}</p><button type="button" class="btn btn-gold sm" data-act="reloadkeep">${b("تحميل القيم الحالية", "Load current values")}</button></div>` : ""}
      <div class="st-layout"><nav class="st-tabs" role="tablist" aria-label="${esc(b("أقسام الإعدادات", "Settings sections"))}">${SECTIONS.map((s) => `<button type="button" role="tab" id="st-tab-${s.id}" aria-selected="${s.id === sec.id}" aria-controls="st-panel" class="${s.id === sec.id ? "on" : ""}" data-tab="${s.id}">${svg(s.ic, 17)}<span>${esc(b(s.t[0], s.t[1]))}</span>${dirtyIn(s).length ? `<i class="st-dot" title="${esc(b("تغييرات غير محفوظة", "Unsaved changes"))}"></i>` : ""}</button>`).join("")}</nav>
      <section class="st-panel sy-card" id="st-panel" role="tabpanel" aria-labelledby="st-tab-${sec.id}"><header class="st-ph"><div><h2>${esc(b(sec.t[0], sec.t[1]))}</h2><p>${esc(b(sec.d[0], sec.d[1]))}</p>${last ? `<small class="sy-muted">${b("آخر تعديل: ", "Last changed: ")}${esc(H() ? H().dt(last.updated_at) : last.updated_at)}</small>` : `<small class="sy-muted">${b("كل القيم افتراضية (لم يُحفظ شيء بعد).", "All values are defaults (nothing saved yet).")}</small>`}</div><button type="button" class="btn btn-line sm" data-act="history">${b("سجل التغييرات", "Change history")}</button></header>
        ${sec.note ? `<p class="st-note">${esc(b(sec.note[0], sec.note[1]))}</p>` : ""}
        <div class="st-fields">${sec.custom ? gaHtml() : fs.map(fieldHtml).join("")}</div>
        ${sec.id === "colors" ? `<div data-live="colors">${contrastHtml()}</div>` : sec.id === "fonts" ? `<div data-live="fonts">${fontHtml()}</div>` : ""}
        ${sec.id === "brand" ? filesHtml() : ""}
        <footer class="st-acts"><label class="st-notein"><span>${b("ملاحظة التغيير (اختياري، تُحفظ في السجل)", "Change note (optional, kept in history)")}</span><input type="text" data-note maxlength="200" value="${esc(S.note)}"></label>
          <div class="st-btns"><button type="button" class="btn btn-gold" data-act="save" ${dn && !S.busy ? "" : "disabled"}>${S.busy === "save" ? b("جارٍ الحفظ…", "Saving…") : b("حفظ القسم", "Save section")}${dn ? ` (${dn})` : ""}</button><button type="button" class="btn btn-line" data-act="cancel" ${dn ? "" : "disabled"}>${b("إلغاء التعديلات", "Cancel changes")}</button><button type="button" class="btn btn-line st-danger" data-act="reset" ${S.busy ? "disabled" : ""}>${b("استعادة الافتراضي للقسم", "Reset section to defaults")}</button></div></footer>
      </section></div></div>`;
    if (sec.custom) { host.querySelectorAll(".st-acts,[data-act=history]").forEach((n) => n.remove()); }
  }
  function head() {
    return `<header class="adm-head st-head"><div><h1>${b("إعدادات المنصة", "Platform Settings")}</h1><p>${b("هوية المنصة وألوانها وخطوطها وإعدادات العرض والتسجيل والإشعارات والأمان والخصوصية ووضع الصيانة. كل حفظ يُسجَّل في سجل التغييرات وسجل التدقيق باسمك.", "Brand, colors, fonts, display, registration, notifications, security, privacy and maintenance. Every save is recorded in the change history and the audit log under your name.")}</p></div>
      ${S.loaded ? `<div class="adm-hbtns"><button type="button" class="btn ${S.preview ? "btn-gold" : "btn-line"}" data-act="preview" aria-pressed="${S.preview}">${svg("M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", 17)} ${S.preview ? b("إنهاء المعاينة", "End preview") : b("معاينة", "Preview")}</button></div>` : ""}</header>`;
  }
  function barHtml() {
    const secs = SECTIONS.filter((s) => dirtyIn(s).length);
    const pv = S.preview ? `<p class="st-pvn">${b("المعاينة مفعّلة: ترى التغييرات غير المحفوظة على الموقع في جلستك فقط. الزوار لا يرون شيئًا قبل الحفظ.", "Preview is on: you see unsaved changes on the site in your session only. Visitors see nothing until you save.")}</p>` : "";
    if (!secs.length) return pv;
    return `<div class="st-unsaved" role="status">${svg("M12 8v5M12 16h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 18)}<span>${b("تغييرات غير محفوظة في: ", "Unsaved changes in: ")}${secs.map((s) => `<button type="button" class="st-link" data-tab="${s.id}">${esc(b(s.t[0], s.t[1]))} (${dirtyIn(s).length})</button>`).join("، ")}</span><button type="button" class="btn btn-line sm" data-act="discardall">${b("تجاهل الكل", "Discard all")}</button></div>${pv}`;
  }
  /* تحديث جزئي أثناء الكتابة (بلا إعادة رسم الحقول حتى لا يضيع التركيز) */
  function refreshChrome(k) {
    if (!host) return;
    const sec = secOf(S.tab), dn = dirtyIn(sec).length;
    const bar = host.querySelector("[data-bar]"); if (bar) bar.innerHTML = barHtml();
    SECTIONS.forEach((s) => { const t = host.querySelector(`#st-tab-${s.id}`); if (!t) return; const has = dirtyIn(s).length, dot = t.querySelector(".st-dot"); if (has && !dot) t.insertAdjacentHTML("beforeend", `<i class="st-dot"></i>`); if (!has && dot) dot.remove(); });
    const sv = host.querySelector('[data-act="save"]'); if (sv) { sv.disabled = !dn || !!S.busy; sv.textContent = (S.busy === "save" ? b("جارٍ الحفظ…", "Saving…") : b("حفظ القسم", "Save section")) + (dn ? ` (${dn})` : ""); }
    const cn = host.querySelector('[data-act="cancel"]'); if (cn) cn.disabled = !dn;
    if (k) {
      const f = fieldOf(k), w = host.querySelector(`[data-f="${k}"]`);
      if (f && w) {
        w.classList.toggle("is-dirty", k in S.draft); w.classList.toggle("is-warn", !!f.warn && cur(f) === true);
        const e = w.querySelector(`[data-err="${k}"]`); if (e) e.textContent = errOf(f);
        const fh = w.querySelector(".st-fh"); const m = fh && fh.querySelector(".st-mod"); if (k in S.draft && !m) fh.insertAdjacentHTML("beforeend", `<span class="st-mod">${b("معدّل", "Modified")}</span>`); if (!(k in S.draft) && m) m.remove();
        const fx = w.querySelector(".st-fx"), dl = fx && fx.querySelector("[data-def]"), isDef = eq(cur(f), def(f));
        if (fx && isDef && dl) dl.remove(); if (fx && !isDef && !dl) fx.insertAdjacentHTML("beforeend", `<button type="button" class="st-link" data-def="${k}">${b("↺ القيمة الافتراضية", "↺ Default value")}</button>`);
        if (f.t === "bool") { const sp = w.querySelector(".st-sw2 span:last-child"); if (sp) sp.textContent = cur(f) ? b("مفعّل", "On") : b("معطّل", "Off"); }
        if (f.t === "color") { const v = cur(f), sw = w.querySelector(".st-sw"); if (sw) sw.style.background = /^#[0-9a-f]{6}$/i.test(v) ? v : "transparent"; }
      }
    }
    const lc = host.querySelector('[data-live="colors"]'); if (lc) lc.innerHTML = contrastHtml();
    const lf = host.querySelector('[data-live="fonts"]'); if (lf) lf.innerHTML = fontHtml();
    syncPreview();
  }

  /* ---------- الأحداث ---------- */
  function readField(f, el) {
    const w = host.querySelector(`[data-f="${f.k}"]`);
    switch (f.t) {
      case "bi": { const o = {}; w.querySelectorAll("[data-sub]").forEach((i) => (o[i.dataset.sub] = i.value)); return { ar: o.ar || "", en: o.en || "" }; }
      case "color": { const v = el.value.trim(); if (el.dataset.sub === "pick") { const t = w.querySelector('[data-sub="hex"]'); if (t) t.value = v; } else if (/^#[0-9a-f]{6}$/i.test(v)) { const p = w.querySelector('[data-sub="pick"]'); if (p) p.value = v; } return v.toLowerCase() === (base(f) || "").toLowerCase() ? base(f) : v; }
      case "bool": return !!el.checked;
      case "num": return el.value === "" ? NaN : Number(el.value);
      case "datetime": return el.value ? (isNaN(new Date(el.value)) ? el.value : new Date(el.value).toISOString()) : "";
      default: return el.value.trim();
    }
  }
  function onInput(e) {
    const el = e.target;
    if (el.matches("[data-note]")) { S.note = el.value; return; }
    const k = el.dataset && el.dataset.k; if (!k) return; const f = fieldOf(k); if (!f) return;
    if (f.t === "datetime" && e.type === "input") return; /* يُقرأ عند change */
    setDraft(f, readField(f, el)); refreshChrome(k);
  }
  async function onClick(e) {
    const t = e.target.closest("[data-tab],[data-act],[data-def],[data-clear],[data-delfile],[data-restore]"); if (!t || !host.contains(t)) return;
    if (t.dataset.tab) { S.tab = t.dataset.tab; render(); const nt = host.querySelector("#st-tab-" + S.tab); if (nt) nt.focus(); return; }
    if (t.dataset.def) { const f = fieldOf(t.dataset.def); if (f) { setDraft(f, def(f)); render(); syncPreview(); } return; }
    if (t.dataset.clear) { const f = fieldOf(t.dataset.clear); if (f) { await dropPending(f.k); setDraft(f, def(f) || ""); render(); syncPreview(); } return; }
    if (t.dataset.delfile) return delFile(t.dataset.delfile);
    const a = t.dataset.act;
    if (a === "ga-save") { const id = (host.querySelector("#ga-id").value || "").trim().toUpperCase(); if (id && !GA_RE.test(id)) { S.gaErr = b("معرّف غير صالح، الصيغة G-XXXXXXXXXX.", "Invalid id, expected G-XXXXXXXXXX."); return render(); } return gaSave({ p_key: "ga", p_config: { measurement_id: id || null, anonymize_ip: host.querySelector("#ga-anon").checked }, p_enabled: null }); }
    if (a === "ga-toggle") { const on = !(S.ga && S.ga.enabled); if (on) { const id = (host.querySelector("#ga-id").value || "").trim().toUpperCase(); if (!GA_RE.test(id)) { S.gaErr = b("أدخل معرّفًا صحيحًا أولًا.", "Enter a valid id first."); return render(); } if (!(await X.confirmDlg(b("تفعيل تتبع الزوار؟", "Turn visitor tracking on?"), b("سيبدأ الموقع بإرسال بيانات الزيارات إلى Google Analytics.", "The site will start sending visit data to Google Analytics.")))) return; return gaSave({ p_key: "ga", p_config: { measurement_id: id, anonymize_ip: host.querySelector("#ga-anon").checked }, p_enabled: true }); } return gaSave({ p_key: "ga", p_config: null, p_enabled: false }); }
    if (a === "reload") { await load(); return render(); }
    if (a === "reloadkeep") { await load(true); render(); return toast(b("حُمّلت القيم الحالية. راجع تعديلاتك ثم احفظ.", "Current values loaded. Review your edits, then save.")); }
    if (a === "preview") { S.preview = !S.preview; syncPreview(); return render(); }
    if (a === "save") return save();
    if (a === "cancel") return cancel(secOf(S.tab));
    if (a === "discardall") { if (!(await X.confirmDlg(b("تجاهل كل التغييرات؟", "Discard all changes?"), b("ستُفقد كل التعديلات غير المحفوظة في جميع الأقسام.", "All unsaved edits in every section will be lost."), b("تجاهل", "Discard"), true))) return; await discardAll(); return render(); }
    if (a === "reset") return resetSec(secOf(S.tab));
    if (a === "history") return history(secOf(S.tab));
    if (a === "files") return listFiles();
  }
  async function onChange(e) {
    const el = e.target;
    if (el.dataset && el.dataset.up) return upload(el.dataset.up, el.files && el.files[0], el);
    if (el.dataset && el.dataset.k) { const f = fieldOf(el.dataset.k); if (f && (f.t === "datetime" || f.t === "font" || f.t === "select" || f.t === "bool" || f.t === "color")) { setDraft(f, readField(f, el)); refreshChrome(f.k); } }
  }

  /* ---------- الحفظ / الإلغاء / الاستعادة ---------- */
  async function save() {
    const sec = secOf(S.tab), ds = dirtyIn(sec); if (!ds.length || S.busy) return;
    const bad = ds.find((f) => validate(f, S.draft[f.k]));
    if (bad) { toast(b("صحّح الحقول المعلَّمة أولًا: ", "Fix the highlighted fields first: ") + b(bad.l[0], bad.l[1]), true); const el = host.querySelector(`[data-f="${bad.k}"] input,[data-f="${bad.k}"] select`); if (el) el.focus(); return; }
    if (ds.some((f) => f.k === "maintenance.enabled" && S.draft[f.k] === true) && !(await X.confirmDlg(b("تفعيل وضع الصيانة؟", "Turn on maintenance mode?"), b("سيرى كل الزوار والمتعلمين صفحة الصيانة فور الحفظ (خلال دقيقة تقريبًا). أنت وبقية المديرين تستطيعون الدخول والعمل كالمعتاد، وصفحة الدخول تبقى متاحة.", "All visitors and learners will see the maintenance page right after saving (within about a minute). You and other admins can still log in and work as usual; the login page stays reachable."), b("تفعيل وحفظ", "Turn on and save")))) return;
    const ch = {}; ds.forEach((f) => { const v = S.draft[f.k]; ch[f.k] = eq(v, def(f)) ? null : v; });
    S.busy = "save"; refreshChrome();
    try {
      const r = await rpc("admin_save_settings", { p_changes: ch, p_note: S.note.trim() || null, p_expected_updated_at: S.token || "1970-01-01T00:00:00Z" });
      ds.forEach((f) => { delete S.draft[f.k]; delete S.pend[f.k]; });
      S.note = ""; await load(true); /* load يعيد رمز التزامن الجديد (updated_at) من الخادم */
      if (SS()) { try { sessionStorage.removeItem("pmlms.siteset.v1"); } catch (z) {} await SS().refresh(); }
      toast(r && r.changed ? b("حُفظت التغييرات (" + r.changed + ") وسُجّلت في السجل.", "Saved (" + r.changed + " changes) and recorded in the history.") : b("لا تغييرات فعلية للحفظ.", "No actual changes to save."));
    } catch (x) {
      if ((x && x.code === "40001") || /conflict/i.test(String(x && x.message))) S.conflict = true;
      toast(errText(x), true);
    } finally { S.busy = ""; render(); syncPreview(); }
  }
  async function cancel(sec) {
    const ds = dirtyIn(sec); if (!ds.length) return;
    for (const f of ds) { await dropPending(f.k); delete S.draft[f.k]; }
    render(); syncPreview(); toast(b("أُلغيت التعديلات وعادت القيم المحمّلة.", "Edits cancelled; loaded values restored."));
  }
  async function discardAll() { for (const k of Object.keys(S.draft)) { await dropPending(k); delete S.draft[k]; } S.preview = false; syncPreview(); }
  async function resetSec(sec) {
    const fs = fieldsOf(sec), keys = fs.map((f) => f.k).filter((k) => stored(k) !== undefined);
    if (!keys.length && !dirtyIn(sec).length) return toast(b("كل قيم هذا القسم افتراضية أصلًا.", "This section already uses the defaults."));
    const what = sec.reset ? b("كل الإعدادات المحفوظة في المجموعة «" + sec.reset + "»", "every saved setting in the “" + sec.reset + "” group") : b("إعدادات هذا القسم", "this section's settings");
    if (!(await X.confirmDlg(b("استعادة القيم الافتراضية؟", "Reset to defaults?"), b("ستُحذف ", "This removes ") + esc(what) + b(" ويعود الموقع للقيم الافتراضية. يُسجَّل ذلك في السجل ويمكن استعادة أي قيمة سابقة منه.", " and the site returns to the defaults. It is recorded in the history and any previous value can be restored from there."), b("استعادة الافتراضي", "Reset"), true))) return;
    S.busy = "reset"; render();
    try {
      if (keys.length) {
        if (sec.reset) await rpc("admin_reset_settings", { p_prefix: sec.reset, p_note: S.note.trim() || null });
        else { const ch = {}; keys.forEach((k) => (ch[k] = null)); await rpc("admin_save_settings", { p_changes: ch, p_note: S.note.trim() || ("reset " + sec.id), p_expected_updated_at: S.token || "1970-01-01T00:00:00Z" }); }
      }
      for (const f of fs) { await dropPending(f.k); delete S.draft[f.k]; }
      S.note = ""; await load(true);
      if (SS()) { try { sessionStorage.removeItem("pmlms.siteset.v1"); } catch (z) {} await SS().refresh(); }
      toast(b("عادت قيم القسم إلى الافتراضي.", "Section reset to defaults."));
    } catch (x) { if ((x && x.code === "40001") || /conflict/i.test(String(x && x.message))) S.conflict = true; toast(errText(x), true); }
    finally { S.busy = ""; render(); syncPreview(); }
  }

  /* ---------- السجل ---------- */
  const fmtVal = (v, f) => {
    if (v === null || v === undefined) return `<em class="sy-muted">${b("(الافتراضي)", "(default)")}</em>`;
    if (typeof v === "boolean") return v ? b("مفعّل", "On") : b("معطّل", "Off");
    if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) return `<span class="st-chip" style="background:${v}"></span> <bdi dir="ltr">${v}</bdi>`;
    if (f && f.t === "image" && typeof v === "string") return v ? `<img src="${esc(v)}" alt="" width="28" height="28" class="st-himg">` : b("(بلا صورة)", "(none)");
    if (v && typeof v === "object" && !Array.isArray(v)) return `<span>${esc(String(v.ar || "").slice(0, 80))}</span>${v.en ? ` <bdi dir="ltr" class="sy-muted">/ ${esc(String(v.en).slice(0, 80))}</bdi>` : ""}`;
    return `<bdi>${esc(String(typeof v === "string" ? v : JSON.stringify(v)).slice(0, 120))}</bdi>`;
  };
  async function history(sec) {
    const fs = fieldsOf(sec), keys = new Set(fs.map((f) => f.k));
    const prefix = sec.reset ? sec.reset + "." : "theme.public.";
    const d = X.dialog(`<div class="adm-dlgf st-hdlg"><h3>${b("سجل التغييرات — ", "Change history — ")}${esc(b(sec.t[0], sec.t[1]))}</h3><div class="st-hbody">${H() ? H().loading() : "…"}</div><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`);
    d.classList.add("st-hd"); d.querySelector("[data-close]").onclick = () => d.close();
    let rows = [];
    try { rows = ((await rpc("admin_settings_history", { p_key: prefix, p_limit: 200 })) || []).filter((r) => keys.has(r.key)); }
    catch (x) { d.querySelector(".st-hbody").innerHTML = `<p class="st-err">${esc(errText(x))}</p>`; return; }
    const box = d.querySelector(".st-hbody");
    if (!rows.length) { box.innerHTML = `<p class="sy-muted">${b("لا توجد تغييرات مسجّلة لهذا القسم بعد.", "No recorded changes for this section yet.")}</p>`; return; }
    box.innerHTML = `<div class="st-htable"><table><thead><tr><th>${b("الوقت", "When")}</th><th>${b("بواسطة", "By")}</th><th>${b("الإعداد", "Setting")}</th><th>${b("القديم ← الجديد", "Old → New")}</th><th>${b("ملاحظة", "Note")}</th><th></th></tr></thead><tbody>${rows.map((r) => { const f = fieldOf(r.key); return `<tr><td dir="ltr">${esc(H() ? H().dt(r.changed_at) : r.changed_at)}</td><td>${esc(r.changed_by_name || r.changed_by_email || "—")}</td><td>${esc(f ? b(f.l[0], f.l[1]) : r.key)}</td><td><div class="st-ov">${fmtVal(r.old_value, f)} <span aria-hidden="true">${isAr() ? "←" : "→"}</span> ${fmtVal(r.new_value, f)}</div></td><td>${esc(r.note || "")}</td><td>${f ? `<button type="button" class="btn btn-line sm" data-restore="${esc(String(r.id))}">${b("استعادة القديم", "Restore old")}</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div><p class="sy-muted">${b("«استعادة» تضع القيمة القديمة في المسودة فقط؛ احفظ لتطبيقها.", "“Restore” only puts the old value into the draft; save to apply it.")}</p>`;
    box.addEventListener("click", (e) => {
      const t = e.target.closest("[data-restore]"); if (!t) return;
      const r = rows.find((x) => String(x.id) === t.dataset.restore), f = r && fieldOf(r.key); if (!f) return;
      setDraft(f, r.old_value == null ? def(f) : r.old_value); d.close(); S.tab = (secOfKey(f.k) || sec).id; render(); syncPreview();
      toast(b("وُضعت القيمة القديمة في المسودة. راجعها ثم احفظ.", "Old value placed in the draft. Review it, then save."));
    });
  }

  /* ---------- رفع الصور ---------- */
  const pubUrl = (path) => db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const pathOf = (url) => { const m = String(url || "").match(/\/storage\/v1\/object\/public\/brand-assets\/(.+)$/); return m ? decodeURIComponent(m[1]) : null; };
  /* صورة رُفعت في هذه المسودة ولم تُحفظ: تُحذف عند الإزالة/الاستبدال/الإلغاء حتى لا تبقى ملفات يتيمة */
  async function dropPending(k) { const url = S.pend[k]; if (!url) return; delete S.pend[k]; const p = pathOf(url); const used = Object.keys(S.loaded || {}).some((x) => S.loaded[x].value === url); if (p && !used) { try { await db().storage.from(BUCKET).remove([p]); } catch (z) { /* يبقى الملف؛ يمكن حذفه من قائمة الملفات */ } } }
  const decodes = (file) => new Promise((res) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im.naturalWidth > 0 && im.naturalWidth <= 4096 && im.naturalHeight <= 4096); }; im.onerror = () => { URL.revokeObjectURL(u); res(false); }; im.src = u; });
  async function upload(k, file, input) {
    const f = fieldOf(k); if (!f || !file) return;
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    let type = file.type || (ext === "ico" ? "image/x-icon" : "");
    const extOk = ["png", "jpg", "jpeg", "webp"].concat(f.ico ? ["ico"] : []).includes(ext);
    if (!extOk || !MIME.includes(type) || (!f.ico && /icon/.test(type))) { input.value = ""; return toast(b("نوع غير مسموح. المسموح: PNG وJPG وWebP" + (f.ico ? " وICO" : "") + " (لا SVG).", "File type not allowed. Allowed: PNG, JPG, WebP" + (f.ico ? ", ICO" : "") + " (no SVG)."), true); }
    if (file.size > MAXB) { input.value = ""; return toast(b("حجم الملف أكبر من 1 ميغابايت.", "File is larger than 1 MB."), true); }
    if (!(await decodes(file))) { input.value = ""; return toast(b("تعذّر قراءة الصورة (ملف تالف أو أبعاد أكبر من 4096).", "Could not read the image (corrupt file or larger than 4096 px)."), true); }
    S.busy = "up:" + k; render();
    try {
      const path = "brand/" + k.replace(/^brand\./, "").replace(/_/g, "-") + "-" + Date.now() + "." + (ext === "jpeg" ? "jpg" : ext);
      const { error } = await db().storage.from(BUCKET).upload(path, file, { contentType: type, upsert: false, cacheControl: "31536000" });
      if (error) throw error;
      await dropPending(k);
      const url = pubUrl(path); S.pend[k] = url; setDraft(f, url); S.files = null;
      toast(b("رُفعت الصورة. معاينتها ظاهرة الآن؛ احفظ القسم لتطبيقها.", "Image uploaded. It's shown as a preview; save the section to apply it."));
    } catch (x) { toast(/row-level|unauthorized|403/i.test(String(x && x.message)) ? b("الرفع متاح للمدير فقط.", "Only admins can upload.") : /size|payload/i.test(String(x && x.message)) ? b("حجم الملف أكبر من المسموح.", "File too large.") : /mime|type/i.test(String(x && x.message)) ? b("نوع الملف مرفوض من الخادم.", "File type rejected by the server.") : errText(x), true); }
    finally { S.busy = ""; render(); syncPreview(); }
  }
  async function listFiles() {
    S.filesErr = "";
    try {
      const { data, error } = await db().storage.from(BUCKET).list("brand", { limit: 200, sortBy: { column: "created_at", order: "desc" } });
      if (error) throw error;
      S.files = (data || []).filter((x) => x.id && x.name !== ".emptyFolderPlaceholder").map((x) => ({ name: x.name, path: "brand/" + x.name, size: (x.metadata && x.metadata.size) || 0, url: pubUrl("brand/" + x.name) }));
    } catch (x) { S.files = []; S.filesErr = errText(x); }
    render();
  }
  async function delFile(path) {
    const url = pubUrl(path);
    if (["brand.logo", "brand.dark_logo", "brand.favicon"].some((k) => stored(k) === url || S.draft[k] === url)) return toast(b("الملف مستخدم حاليًا ولا يمكن حذفه.", "The file is in use and can't be deleted."), true);
    if (!(await X.confirmDlg(b("حذف الملف نهائيًا؟", "Delete file permanently?"), esc(path) + b(" — لا يمكن التراجع. أي سجل قديم يشير إليه لن يعرض الصورة.", " — this can't be undone. Old history entries pointing to it will no longer show the image."), b("حذف نهائي", "Delete permanently"), true))) return;
    try { const { error } = await db().storage.from(BUCKET).remove([path]); if (error) throw error; toast(b("حُذف الملف.", "File deleted.")); } catch (x) { toast(errText(x), true); }
    await listFiles();
  }

  /* ---------- الحراسة من مغادرة الصفحة بتغييرات غير محفوظة ---------- */
  function navGuard(e) {
    if (!alive || !dirtyAny() || !host) return;
    const t = e.target.closest && e.target.closest("[data-sec],[data-bc],[data-sypg],a[href^='#'],#logout"); if (!t || host.contains(t) || t.closest("dialog")) return;
    if (t.dataset.sec === "sys:settings" || t.dataset.bc === "sec:sys:settings") return;
    e.preventDefault(); e.stopImmediatePropagation();
    X.confirmDlg(b("مغادرة دون حفظ؟", "Leave without saving?"), b("لديك تغييرات غير محفوظة في إعدادات المنصة. المغادرة تتجاهلها.", "You have unsaved changes in Platform Settings. Leaving discards them."), b("تجاهل والمغادرة", "Discard and leave"), true)
      .then(async (yes) => { if (!yes) return; await discardAll(); t.click(); });
  }
  function unloadGuard(e) { if (alive && dirtyAny()) { e.preventDefault(); e.returnValue = ""; return ""; } }
  function hashGuard() { if (alive && !/^#\/admin\/system\/settings/.test(location.hash)) unmount(); }

  function teardown() {
    if (!alive) return;
    document.removeEventListener("click", navGuard, true); window.removeEventListener("beforeunload", unloadGuard); window.removeEventListener("hashchange", hashGuard);
    if (host) { host.removeEventListener("input", onInput); host.removeEventListener("change", onChange); host.removeEventListener("click", onClick); }
    alive = false; host = null;
  }
  async function mount(el, ctx) {
    const again = alive; teardown();
    X = ctx || X; host = el; alive = true;
    host.addEventListener("input", onInput); host.addEventListener("change", onChange); host.addEventListener("click", onClick);
    document.addEventListener("click", navGuard, true); window.addEventListener("beforeunload", unloadGuard); window.addEventListener("hashchange", hashGuard);
    if (!SS()) { host.innerHTML = `<div class="sy-errbox" role="alert"><b>${b("ملف الإعدادات غير محمّل", "Settings script not loaded")}</b><p>js/site-settings.js</p></div>`; return; }
    if (!S.loaded || !again) { await load(); }
    if (alive && host === el) { render(); syncPreview(); if (dirtyAny() && !again) toast(b("استُعيدت تعديلاتك غير المحفوظة من هذه الجلسة.", "Your unsaved edits from this session were restored.")); }
  }
  function unmount() { if (!alive) return; teardown(); S.preview = false; if (SS()) SS().endPreview(); }
  window.AdminSettings = { mount, unmount, _S: S, _SECTIONS: SECTIONS, _validate: validate, _fieldOf: fieldOf };
})();
