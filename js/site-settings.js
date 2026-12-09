/* إعدادات المنصة على الموقع الحي (window.SITESET): تقرأ public_platform_settings() وتطبّقها.
   - أول رسم لا ينتظر الشبكة: نسخة في sessionStorage (حتى 24 ساعة) تُطبَّق فورًا، ثم تُجلب القيم الحديثة في الخلفية (stale-while-revalidate).
   - أي فشل (شبكة/خادم/قيمة غير صالحة) ← القيم الافتراضية المدمجة بصمت. القيم الافتراضية = شكل الموقع الحالي تمامًا.
   - وضع الصيانة «يفشل مفتوحًا»: إن تعذّر جلب الإعدادات لا يُحجب أحد. المدير يتجاوز الصيانة دائمًا، وصفحتا الدخول واستعادة كلمة المرور متاحتان للجميع.
     (بوابة واجهة فقط: صلاحيات البيانات الفعلية في الخادم عبر RLS.)
   - المعاينة (preview) تطبّق قيمًا غير محفوظة في جلسة المدير الحالية فقط (في الذاكرة) ولا تصل للزوار أبدًا. */
(function () {
  "use strict";
  const CKEY = "pmlms.siteset.v1", MAX_STALE = 24 * 3600 * 1000;
  const SC = window.SITE_CFG || {};
  const HEX = /^#[0-9a-f]{6}$/i;
  /* خطوط مسموحة فقط (مطابقة لقائمة السماح في _setting_validate)؛ كلها محمّلة أصلًا من رابط Google Fonts في index.html */
  const FONTS = {
    default: { l: ["الافتراضي", "Default"], body: "", head: "" },
    plex: { l: ["IBM Plex Sans Arabic", "IBM Plex Sans Arabic"], body: '"IBM Plex Sans Arabic",Inter,system-ui,sans-serif', head: '"IBM Plex Sans Arabic",Manrope,system-ui,sans-serif' },
    alexandria: { l: ["Alexandria", "Alexandria"], body: 'Alexandria,"IBM Plex Sans Arabic",system-ui,sans-serif', head: 'Alexandria,"IBM Plex Sans Arabic",system-ui,sans-serif' },
    inter: { l: ["Inter", "Inter"], body: 'Inter,"IBM Plex Sans Arabic",system-ui,sans-serif', head: 'Inter,"IBM Plex Sans Arabic",system-ui,sans-serif' },
    manrope: { l: ["Manrope", "Manrope"], body: 'Manrope,"IBM Plex Sans Arabic",system-ui,sans-serif', head: 'Manrope,Alexandria,"IBM Plex Sans Arabic",system-ui,sans-serif' },
    system: { l: ["خط النظام", "System font"], body: 'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif', head: 'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif' }
  };
  /* القيم الافتراضية = الموقع كما هو اليوم (تُلتقط من SITE_CFG قبل أي تعديل) */
  const DEF = {
    "brand.name": { ar: "Ahmed Aldeib", en: "Ahmed Aldeib" },
    "brand.tagline": { ar: "منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع.", en: "A learning platform specialized in preparing and qualifying project management professionals." },
    "brand.footer_text": { ar: "جميع الحقوق محفوظة © 2026 | تطوير وتصميم: م. أحمد الديب", en: "All rights reserved © 2026 | Developed & designed by Eng. Ahmed Aldeib" },
    "brand.logo": "assets/logo-256.jpg?v=2", "brand.dark_logo": "", "brand.favicon": "",
    "theme.public.primary_color": "#1B6FE0", "theme.public.accent_color": "#D5A64A", "theme.public.secondary_color": "#1F7BFF",
    "theme.public.font_family": "default", "theme.public.heading_font": "default", "theme.public.base_font_size": 16, "theme.public.radius": 12,
    "badges.show_partner_badge": !!(SC.partner && SC.partner.enabled),
    "exam_display.question_font_size": 19, "exam_display.question_line_height": 1.8, "exam_display.show_palette": true,
    "i18n.default_lang": "ar", "i18n.show_lang_switch": true,
    "general.contact_email": (SC.contact && SC.contact.email) || "", "general.contact_phone": (SC.contact && SC.contact.phone) || "",
    "general.whatsapp_url": (SC.social && SC.social.whatsapp) || "", "general.show_whatsapp_float": true,
    "registration.enabled": true, "registration.closed_message": { ar: "التسجيل مغلق حاليًا. تواصل معنا للاستفسار.", en: "Registration is currently closed. Contact us for details." },
    "privacy.show_privacy_link": true,
    "maintenance.enabled": false, "maintenance.show_banner": !!(SC.maintenance && SC.maintenance.enabled),
    "maintenance.message": { ar: "نجري الآن أعمال صيانة لتحسين المنصة. نعود قريبًا.", en: "We are performing maintenance to improve the platform. We'll be back soon." },
    "maintenance.until_at": ""
  };
  const DEF_SC = { brand: SC.brand, contact: Object.assign({}, SC.contact), whatsapp: SC.social && SC.social.whatsapp, partner: SC.partner && SC.partner.enabled, banner: SC.maintenance && SC.maintenance.enabled };
  const COURSE_DEF = window.COURSE_COLOR ? Object.assign({}, window.COURSE_COLOR.DEF) : {};

  let LIVE = {}, PV = null, live_ok = false, fetched = false, origIcons = null;
  const lang = () => { try { if (window.HOME && HOME.lang) return HOME.lang(); return localStorage.getItem("pmlms.lang") || get("i18n.default_lang"); } catch (e) { return "ar"; } };
  const isStr = (x) => typeof x === "string";
  const L = (o) => (o && typeof o === "object" ? (o[lang()] || o.ar || o.en || "") : isStr(o) ? o : "");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  /* تحقق محلي (دفاع ثانٍ؛ الخادم يتحقق أولًا): أي قيمة بنوع غير متوقع تُتجاهل */
  const IMG = /^(assets\/[A-Za-z0-9._/-]{1,200}|https:\/\/[a-z0-9]{20}\.supabase\.co\/storage\/v1\/object\/public\/brand-assets\/[A-Za-z0-9._/-]{1,200})$/;
  function ok(k, v) {
    if (v == null) return false;
    const d = k in DEF ? DEF[k] : undefined;
    if (/_color$/.test(k)) return isStr(v) && HEX.test(v);
    if (/^brand\.(logo|dark_logo|favicon)$/.test(k)) return isStr(v) && (v === "" || (IMG.test(v) && !/\.\./.test(v)));
    if (/_font$|font_family$/.test(k)) return isStr(v) && !!FONTS[v];
    if (k === "i18n.default_lang") return v === "ar" || v === "en";
    if (d && typeof d === "object") return typeof v === "object" && !Array.isArray(v) && Object.values(v).every(isStr);
    if (typeof d === "boolean") return typeof v === "boolean";
    if (typeof d === "number") return typeof v === "number" && isFinite(v);
    if (typeof d === "string") return isStr(v);
    return false;
  }
  function get(k) {
    if (PV && k in PV && ok(k, PV[k])) return PV[k];
    if (k in LIVE && ok(k, LIVE[k])) return LIVE[k];
    return k in DEF ? DEF[k] : undefined;
  }
  const changed = (k) => { const v = get(k), d = DEF[k]; return JSON.stringify(v) !== JSON.stringify(d); };

  /* ---------- ألوان: تباين WCAG واشتقاق نسخة للوضع الداكن ---------- */
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const c = rgb(h).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const toHex = (r, g, b) => "#" + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
  const mix = (h, w, t) => { const a = rgb(h), b = rgb(w); return toHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); };
  /* أفتح اللون تدريجيًا حتى يحقق تباين 4.5 مع خلفية الوضع الداكن */
  const forDark = (h, bg) => { let c = h, t = 0; while (contrast(c, bg || "#0a1226") < 4.5 && t < 0.95) { t += 0.05; c = mix(h, "#ffffff", t); } return c; };

  /* ---------- التطبيق ---------- */
  function cssText() {
    const r = [], d = [];
    if (changed("theme.public.primary_color")) { const c = get("theme.public.primary_color"); r.push("--teal:" + c, "--teal-d:" + mix(c, "#000000", 0.18)); const dc = forDark(c); if (dc !== c) d.push("--teal:" + dc, "--teal-d:" + c); }
    if (changed("theme.public.accent_color")) { const c = get("theme.public.accent_color"); r.push("--gold:" + c, "--amber:" + c, "--gold-2:" + mix(c, "#ffffff", 0.35)); }
    if (changed("theme.public.secondary_color")) { const c = get("theme.public.secondary_color"); r.push("--blue:" + c); const dc = forDark(c); if (dc !== c) d.push("--blue:" + dc); }
    if (changed("theme.public.radius")) r.push("--r:" + Math.max(0, Math.min(24, +get("theme.public.radius"))) + "px");
    const hf = FONTS[get("theme.public.heading_font")], bf = FONTS[get("theme.public.font_family")];
    if (hf && hf.head) r.push("--display:" + hf.head);
    r.push("--ss-ex-fs:" + Math.max(14, Math.min(28, +get("exam_display.question_font_size"))) / 16 + "rem", "--ss-ex-lh:" + Math.max(1.2, Math.min(2.6, +get("exam_display.question_line_height"))));
    let out = ":root{" + r.join(";") + "}";
    if (d.length) out += 'html[data-theme="dark"]{' + d.join(";") + "}";
    if (bf && bf.body) out += "body{font-family:" + bf.body + "}";
    if (changed("theme.public.base_font_size")) out += "body{font-size:" + Math.max(14, Math.min(20, +get("theme.public.base_font_size"))) + "px}";
    return out;
  }
  function apply() {
    const root = document.documentElement;
    let st = document.getElementById("ss-vars"); if (!st) { st = document.createElement("style"); st.id = "ss-vars"; document.head.appendChild(st); }
    st.textContent = cssText();
    root.classList.toggle("ss-nolang", !get("i18n.show_lang_switch"));
    root.classList.toggle("ss-nowa", !get("general.show_whatsapp_float"));
    root.classList.toggle("ss-noprivacy", !get("privacy.show_privacy_link"));
    root.classList.toggle("ss-ex-nopal", !get("exam_display.show_palette"));
    root.classList.toggle("ss-exfs", changed("exam_display.question_font_size") || changed("exam_display.question_line_height"));
    /* قيم يقرؤها الموقع من SITE_CFG عند الرسم */
    SC.contact = Object.assign({}, SC.contact || {}, { email: get("general.contact_email"), phone: get("general.contact_phone") });
    if (SC.social) SC.social.whatsapp = get("general.whatsapp_url") || "";
    if (SC.partner) SC.partner.enabled = !!get("badges.show_partner_badge");
    if (SC.maintenance) SC.maintenance.enabled = !!get("maintenance.show_banner");
    /* ألوان الدورات */
    if (window.COURSE_COLOR) {
      const D = window.COURSE_COLOR.DEF; Object.keys(D).forEach((k) => { if (!(k in COURSE_DEF)) delete D[k]; }); Object.assign(D, COURSE_DEF);
      const src = Object.assign({}, LIVE, PV || {});
      Object.keys(src).forEach((k) => { const m = k.match(/^badges\.([a-z][a-z0-9_]{0,40})_color$/); if (m && isStr(src[k]) && HEX.test(src[k])) D[m[1]] = get(k); });
      if (document.body) window.COURSE_COLOR.paint(document.body);
    }
    favicon();
  }
  function favicon() {
    const links = [...document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]')];
    if (!origIcons) origIcons = links.map((l) => [l, l.getAttribute("href"), l.getAttribute("type")]);
    const f = get("brand.favicon");
    origIcons.forEach(([l, h, t]) => { if (f) { l.setAttribute("href", f); l.removeAttribute("type"); } else { l.setAttribute("href", h); if (t) l.setAttribute("type", t); } });
  }
  /* اسم المنصة: getter حتى تعكس العناوين اللغة الحالية بلا تعديل app.js / exams.js */
  const brandName = () => L(get("brand.name")) || "Ahmed Aldeib";
  try { Object.defineProperty(SC, "brand", { configurable: true, enumerable: true, get: brandName, set: () => {} }); } catch (e) {}
  try { if (window.SITE) Object.defineProperty(window.SITE, "name", { configurable: true, enumerable: true, get: brandName, set: () => {} }); } catch (e) {}

  /* ---------- أجزاء HTML يستعملها home.js ---------- */
  function brandHtml(cls) {
    const logo = get("brand.logo") || DEF["brand.logo"], dl = get("brand.dark_logo");
    const custom = changed("brand.name"), name = esc(brandName());
    return `<a class="brand ${cls || ""}" href="#/" aria-label="${name}"><span class="bmark${dl ? " ss-hasdark" : ""}"><img class="ss-logo-l" src="${esc(logo)}" width="46" height="46" alt="" decoding="async">${dl ? `<img class="ss-logo-d" src="${esc(dl)}" width="46" height="46" alt="" decoding="async">` : ""}</span><span class="brand-name" dir="${custom ? "auto" : "ltr"}">${custom ? name : 'Ahmed <b>Aldeib</b>'}</span></a>`;
  }
  const footerText = () => esc(L(get("brand.footer_text")));
  const tagline = () => esc(L(get("brand.tagline")));

  /* ---------- بوابة المسارات (الصيانة / إغلاق التسجيل) ---------- */
  const isAdmin = () => !!(window.CLOUD && CLOUD.isAdmin && CLOUD.isAdmin());
  const OPEN = ["login", "reset"];
  function gate(view, p) {
    if (!view) return false;
    const page = (p && p[0]) || "", ar = lang() === "ar", t = (a, e) => (ar ? a : e);
    if (get("maintenance.enabled") && !isAdmin() && !OPEN.includes(page)) {
      const until = get("maintenance.until_at"), d = until ? new Date(until) : null;
      const eta = d && !isNaN(d) && d > new Date() ? d.toLocaleString(ar ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
      document.title = t("صيانة", "Maintenance") + " | " + brandName();
      view.innerHTML = `<section class="ss-mtn" role="main"><div class="ss-mtn-card"><span class="ss-mtn-ic" aria-hidden="true"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg></span><h1>${t("الموقع تحت الصيانة", "Under maintenance")}</h1><p>${esc(L(get("maintenance.message")))}</p>${eta ? `<p class="ss-mtn-eta">${t("العودة المتوقعة: ", "Expected back: ")}<bdi>${esc(eta)}</bdi></p>` : ""}<p class="ss-mtn-adm"><a href="#/login">${t("دخول المدير", "Admin login")}</a></p></div></section>`;
      return true;
    }
    if (page === "register" && !get("registration.enabled") && !isAdmin()) {
      view.innerHTML = `<section class="ss-mtn"><div class="ss-mtn-card"><h1>${t("التسجيل مغلق", "Registration closed")}</h1><p>${esc(L(get("registration.closed_message")))}</p><p><a class="btn btn-gold" href="#/login">${t("تسجيل الدخول", "Log in")}</a> <a class="btn btn-line" href="#/contact">${t("تواصل معنا", "Contact us")}</a></p></div></section>`;
      return true;
    }
    return false;
  }
  const defaultLang = () => get("i18n.default_lang");

  /* ---------- الجلب ---------- */
  function readCache() {
    try { const c = JSON.parse(sessionStorage.getItem(CKEY) || "null"); if (c && c.v && typeof c.v === "object" && Date.now() - c.t < MAX_STALE) return c.v; } catch (e) {}
    return null;
  }
  const writeCache = (v) => { try { sessionStorage.setItem(CKEY, JSON.stringify({ t: Date.now(), v })); } catch (e) {} };
  const snapshot = () => JSON.stringify(["brand.name", "brand.logo", "brand.dark_logo", "brand.footer_text", "brand.tagline", "badges.show_partner_badge", "maintenance.show_banner", "general.whatsapp_url"].map(get));
  function rerender(prevShell, prevGate) {
    if (!window.LMS || !window.HOME) return;
    const dl = defaultLang(); let routed = false;
    let pref = null; try { pref = localStorage.getItem("pmlms.lang"); } catch (e) {}
    if (!pref && HOME.setLang && HOME.lang() !== dl) { HOME.setLang(dl); routed = true; }
    if (!routed && snapshot() !== prevShell) { try { HOME.renderShell(); } catch (e) {} }
    if (!routed && gateKey() !== prevGate && !/^#\/admin/.test(location.hash)) { try { LMS.route(); } catch (e) {} }
  }
  const gateKey = () => [get("maintenance.enabled"), get("registration.enabled"), get("maintenance.message"), get("maintenance.until_at")].join("|");
  function setLive(v, fromNet) {
    const prevShell = snapshot(), prevGate = gateKey();
    LIVE = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    live_ok = !!fromNet; apply(); rerender(prevShell, prevGate);
  }
  function fetchLive(timeoutMs) {
    const cfg = window.SUPABASE_CFG || {};
    if (!cfg.url || !cfg.anonKey || !window.fetch) return Promise.reject(new Error("no config"));
    const ac = window.AbortController ? new AbortController() : null, tm = setTimeout(() => ac && ac.abort(), timeoutMs || 6000);
    return fetch(cfg.url + "/rest/v1/rpc/public_platform_settings", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + cfg.anonKey }, body: "{}", signal: ac ? ac.signal : undefined, cache: "no-store" })
      .then((r) => { clearTimeout(tm); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then((j) => { if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("bad payload"); return j; });
  }
  function refresh() {
    return fetchLive().then((j) => { writeCache(j); fetched = true; setLive(j, true); return true; })
      .catch(() => {
        fetched = true;
        /* فشل الجلب: نُبقي المظهر من النسخة المخزنة لكن الصيانة تفشل مفتوحة (لا حجب بلا تأكيد حديث من الخادم) */
        if (LIVE["maintenance.enabled"] === true) { const n = Object.assign({}, LIVE); delete n["maintenance.enabled"]; setLive(n, false); }
        return false;
      });
  }

  /* المعاينة في جلسة المدير فقط */
  function preview(map) { const prevShell = snapshot(); PV = map && typeof map === "object" ? Object.assign({}, map) : null; apply(); if (window.HOME && window.LMS && snapshot() !== prevShell) { try { HOME.renderShell(); } catch (e) {} } }
  function endPreview() { if (!PV) return; preview(null); }

  window.SITESET = {
    DEF, FONTS, get, L, ok, contrast, forDark, mix, apply, preview, endPreview, refresh, gate, defaultLang, brandHtml, footerText, tagline,
    courseDef: () => Object.assign({}, COURSE_DEF), isPreview: () => !!PV, live: () => Object.assign({}, LIVE), status: () => ({ fetched, live_ok }),
    _setLive: setLive /* للاختبارات فقط */
  };
  const cached = readCache(); if (cached) { LIVE = cached; }
  apply();
  refresh();
})();
