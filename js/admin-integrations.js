/* صفحة «التكاملات» في لوحة الإدارة (وحدة مستقلة).
   window.AdminIntegrations = { mount(containerEl, ctx?), unmount() }
   - البيانات: admin_list_integrations() · admin_integration_events() · admin_save_integration_config() · admin_health_stats()
   - الأسرار: عبر Edge Function «integration-secrets» فقط (set/clear)؛ لا تعود أي قيمة سرية أبدًا، نعرض التلميح المقنّع فقط.
   - الاختبار: Edge Function «platform-health» (قاعدة البيانات/المصادقة/التخزين/البريد). MyPay: فحص اكتمال + اختبار وصول من المتصفح فقط.
   الأمان الفعلي في الخادم (is_admin داخل كل RPC وداخل الدوال)، وهذه الواجهة تعرضه فقط. */
(function () {
  "use strict";

  /* ---------- البيئة ---------- */
  let host = null, ctx = {}, alive = false;
  const S = { list: [], loading: false, err: "", stats: null, filter: "all", busy: {}, results: {}, events: {}, open: {} };
  const lang = () => { try { if (ctx.isAr) return ctx.isAr() ? "ar" : "en"; if (window.HOME && HOME.lang) return HOME.lang(); } catch (z) { /* ignore */ } return (document.documentElement.lang || "ar").slice(0, 2) === "en" ? "en" : "ar"; };
  const b = (ar, en) => (ctx.b ? ctx.b(ar, en) : lang() === "en" ? en : ar);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const db = () => ctx.db || (window.CLOUD && window.CLOUD.client) || null;
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const loc = () => (lang() === "ar" ? "ar-u-nu-latn" : "en-GB");
  const fmtT = (d) => { if (!d) return "—"; const t = new Date(d); return isNaN(t) ? "—" : t.toLocaleString(loc(), { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
  const ago = (d) => { if (!d) return ""; const s = Math.round((Date.now() - new Date(d).getTime()) / 1000); if (!isFinite(s)) return ""; const f = (n, ar, en) => b("منذ " + N(n) + " " + ar, N(n) + " " + en + " ago"); return s < 60 ? b("الآن", "just now") : s < 3600 ? f(Math.floor(s / 60), "دقيقة", "min") : s < 86400 ? f(Math.floor(s / 3600), "ساعة", "h") : f(Math.floor(s / 86400), "يوم", "d"); };

  /* ---------- التعريفات ---------- */
  const CAT = { platform: ["المنصة", "Platform"], email: ["البريد", "Email"], payments: ["المدفوعات", "Payments"], analytics: ["التحليلات", "Analytics"], security: ["الأمان", "Security"], messaging: ["المراسلة", "Messaging"], ai: ["الذكاء الاصطناعي", "AI"], webhooks: ["Webhooks", "Webhooks"], auth: ["تسجيل الدخول", "Sign-in"], storage: ["التخزين", "Storage"], media: ["الوسائط", "Media"], content: ["المحتوى", "Content"] };
  const opts = (...v) => v.map((x) => [x, x]);
  const NOTES = { k: "notes", t: "area", l: ["ملاحظات داخلية", "Internal notes"], max: 500 };
  const D = {
    google_auth: { mono: "G", c1: "#1a73e8", c2: "#4c8df6", name: ["تسجيل الدخول بحساب Google", "Google sign-in"], static: true,
      desc: ["زر «المتابعة بحساب Google» في صفحتي الدخول وإنشاء الحساب. المزوّد مضبوط في Supabase Auth (مشروع Google Cloud: ahmed-aldeib-lms) وأسراره هناك لا هنا.", "The “Continue with Google” button on login/register. The provider is configured in Supabase Auth (Google Cloud project ahmed-aldeib-lms); its secrets live there, not here."] },
    gdrive: { mono: "GD", c1: "#0f9d58", c2: "#34a853", name: ["Google Drive — تسليم ملفات PDF", "Google Drive — PDF delivery"], static: true,
      desc: ["تجلب الدالة pdf-deliver ملفات PDF من Google Drive بحساب خدمة (سر GDRIVE_SERVICE_ACCOUNT_JSON في Supabase) وتختمها ببريد المتدرب.", "The pdf-deliver function fetches PDFs from Google Drive with a service account (secret GDRIVE_SERVICE_ACCOUNT_JSON in Supabase) and stamps them with the learner's email."] },
    video_embed: { mono: "YT", c1: "#cc1f1f", c2: "#ff4e45", name: ["YouTube وVimeo — تضمين الفيديو", "YouTube & Vimeo — video embeds"], static: true,
      desc: ["تُضمَّن فيديوهات الدروس من youtube-nocookie.com وplayer.vimeo.com عبر yt-embed.js.", "Lesson videos are embedded from youtube-nocookie.com and player.vimeo.com via yt-embed.js."] },
    hibp: { mono: "PW", c1: "#3b4a6b", c2: "#64748b", name: ["Have I Been Pwned — فحص كلمات المرور", "Have I Been Pwned — password check"], static: true,
      desc: ["عند إنشاء حساب يُفحص إن كانت كلمة المرور مسرّبة؛ يُرسل أول 5 خانات فقط من البصمة (k-anonymity) ولا تغادر كلمة المرور المتصفح.", "On sign-up the password is checked against known leaks; only the first 5 characters of its hash are sent (k-anonymity), the password never leaves the browser."] },
    translate: { mono: "Tr", c1: "#1a73e8", c2: "#7baaf7", name: ["Google Translate — ترجمة الأسئلة", "Google Translate — question translation"], static: true,
      desc: ["زر «ترجمة» في الاختبارات يستعمل نقطة Google العامة؛ نص السؤال المعروض فقط هو ما يُرسل.", "The exam “Translate” button uses Google's public endpoint; only the displayed question text is sent."] },
    supabase: { mono: "SB", c1: "#1c9f6c", c2: "#3ecf8e", name: ["Supabase", "Supabase"], core: true,
      desc: ["قاعدة البيانات والمصادقة والتخزين للمنصة. بيانات الاعتماد تديرها المنصة ولا تُعدَّل من هنا.", "The platform's database, auth and storage. Credentials are managed by the platform and are not editable here."] },
    brevo: { mono: "Br", c1: "#0b996e", c2: "#18c08f", name: ["Brevo — البريد التفاعلي", "Brevo — transactional email"], core: true,
      desc: ["إرسال رسائل الترحيب وتذكير انتهاء الاشتراك وإصدار الشهادات عبر دالة send-email.", "Sends welcome, expiry-reminder and certificate emails through the send-email function."],
      fields: [{ k: "sender_name", t: "text", l: ["اسم المرسل", "Sender name"], max: 80 }, { k: "sender_email", t: "email", l: ["بريد المرسل", "Sender email"], hint: ["يجب أن يكون مرسلًا مفعّلًا في Brevo، وإلا تُرفض الرسائل.", "Must be an active Brevo sender or messages are rejected."] }, { k: "reply_to_email", t: "email", l: ["بريد الرد (اختياري)", "Reply-to (optional)"] }, NOTES],
      secrets: [{ k: "api_key", l: ["مفتاح Brevo API", "Brevo API key"] }] },
    mypay: { mono: "MP", c1: "#5b3cc4", c2: "#8b6cf0", name: ["MyPay — بوابة الدفع", "MyPay — payment gateway"], core: true,
      desc: ["بوابة الدفع الليبية. تُحفظ هنا بيانات الربط تمهيدًا للتكامل.", "Libyan payment gateway. Connection details are stored here ahead of the integration."],
      fields: [{ k: "merchant_id", t: "text", l: ["معرّف التاجر", "Merchant ID"], req: true, pat: "^[A-Za-z0-9_-]{1,64}$" }, { k: "terminal_id", t: "text", l: ["معرّف الطرفية (اختياري)", "Terminal ID (optional)"], pat: "^[A-Za-z0-9_-]{1,64}$" },
        { k: "mode", t: "select", l: ["الوضع", "Mode"], req: true, o: [["sandbox", ["تجريبي (Sandbox)", "Sandbox"]], ["live", ["فعلي (Live)", "Live"]]] }, { k: "currency", t: "select", l: ["العملة", "Currency"], req: true, o: opts("LYD", "USD", "EUR") },
        { k: "endpoint_url", t: "url", l: ["عنوان الواجهة (Endpoint) — https فقط", "API endpoint URL — https only"], req: true }, { k: "callback_url", t: "url", l: ["عنوان الإشعار (Callback/Webhook)", "Callback / webhook URL"], req: true },
        { k: "return_url", t: "url", l: ["عنوان العودة بعد الدفع (اختياري)", "Return URL (optional)"] }, { k: "cancel_url", t: "url", l: ["عنوان الإلغاء (اختياري)", "Cancel URL (optional)"] }, NOTES],
      secrets: [{ k: "api_key", l: ["مفتاح API", "API key"], req: true }, { k: "secret_key", l: ["المفتاح السري", "Secret key"], req: true }, { k: "webhook_secret", l: ["سر التحقق من الإشعارات (اختياري)", "Webhook signing secret (optional)"] }] },
    ga: { mono: "GA", c1: "#e37400", c2: "#f9ab00", name: ["Google Analytics", "Google Analytics"], planned: true,
      desc: ["قياس زيارات الموقع وسلوك المتعلمين.", "Site traffic and learner behaviour analytics."],
      fields: [{ k: "measurement_id", t: "text", l: ["Measurement ID", "Measurement ID"], ph: "G-XXXXXXX", pat: "^G-[A-Z0-9]{4,20}$" }, { k: "anonymize_ip", t: "bool", l: ["إخفاء عناوين IP", "Anonymize IP"] }, NOTES] },
    turnstile: { mono: "Ts", c1: "#f38020", c2: "#fbad41", name: ["Cloudflare Turnstile", "Cloudflare Turnstile"], planned: true,
      desc: ["حماية النماذج من الروبوتات. حماية تسجيل الدخول الحالية مضبوطة في إعدادات Supabase Auth وليس هنا.", "Bot protection for forms. The current login CAPTCHA is configured in Supabase Auth settings, not here."],
      fields: [{ k: "site_key", t: "text", l: ["Site key (عام)", "Site key (public)"], pat: "^[0-9A-Za-z_-]{10,100}$" }, { k: "widget_mode", t: "select", l: ["نوع الأداة", "Widget mode"], o: opts("managed", "non-interactive", "invisible") }, NOTES] },
    recaptcha: { mono: "rC", c1: "#1a73e8", c2: "#4c8df6", name: ["Google reCAPTCHA", "Google reCAPTCHA"], planned: true,
      desc: ["بديل لحماية النماذج من الروبوتات.", "Alternative bot protection for forms."],
      fields: [{ k: "site_key", t: "text", l: ["Site key (عام)", "Site key (public)"], pat: "^[0-9A-Za-z_-]{20,100}$" }, { k: "version", t: "select", l: ["الإصدار", "Version"], o: opts("v2", "v3") }, { k: "min_score", t: "num", l: ["أدنى درجة (v3)", "Min score (v3)"], min: 0, max: 1, step: "0.1" }, NOTES] },
    whatsapp: { mono: "WA", c1: "#128c4a", c2: "#25d366", name: ["WhatsApp Business", "WhatsApp Business"], planned: true,
      desc: ["إشعارات للمتعلمين عبر واتساب.", "Learner notifications over WhatsApp."],
      fields: [{ k: "phone_number", t: "text", l: ["رقم الهاتف", "Phone number"], pat: "^[0-9+() -]{5,25}$" }, { k: "phone_number_id", t: "text", l: ["Phone number ID", "Phone number ID"], pat: "^[0-9]{5,30}$" }, { k: "business_account_id", t: "text", l: ["Business account ID", "Business account ID"], pat: "^[0-9]{5,30}$" }, { k: "mode", t: "select", l: ["الوضع", "Mode"], o: opts("sandbox", "live") }, NOTES] },
    sms: { mono: "SMS", c1: "#0e7490", c2: "#22b8cf", name: ["بوابة الرسائل القصيرة", "SMS gateway"], planned: true,
      desc: ["رسائل SMS لرموز التحقق والتنبيهات.", "SMS for verification codes and alerts."],
      fields: [{ k: "provider", t: "select", l: ["المزوّد", "Provider"], o: opts("twilio", "vonage", "infobip", "local", "other") }, { k: "sender_id", t: "text", l: ["اسم المرسل", "Sender ID"], pat: "^[A-Za-z0-9 ]{1,11}$" }, { k: "mode", t: "select", l: ["الوضع", "Mode"], o: opts("sandbox", "live") }, NOTES] },
    ai: { mono: "AI", c1: "#7c3aed", c2: "#c084fc", name: ["خدمات الذكاء الاصطناعي", "AI services"], planned: true,
      desc: ["مساعد تعليمي وتوليد أسئلة بالذكاء الاصطناعي.", "AI tutor and question generation."],
      fields: [{ k: "provider", t: "select", l: ["المزوّد", "Provider"], o: opts("anthropic", "openai", "google", "azure", "other") }, { k: "model", t: "text", l: ["النموذج", "Model"], pat: "^[A-Za-z0-9._:-]{1,80}$" }, { k: "endpoint_url", t: "url", l: ["عنوان الواجهة (اختياري)", "Endpoint URL (optional)"] }, { k: "max_tokens", t: "int", l: ["أقصى عدد رموز", "Max tokens"], min: 1, max: 200000 }, NOTES] },
    webhook: { mono: "WH", c1: "#334155", c2: "#64748b", name: ["Webhooks صادرة", "Outgoing webhooks"], planned: true,
      desc: ["إرسال أحداث المنصة إلى نظام خارجي.", "Send platform events to an external system."],
      fields: [{ k: "url", t: "url", l: ["عنوان الاستقبال (https)", "Receiver URL (https)"] }, { k: "events", t: "list", l: ["الأحداث (مفصولة بفواصل)", "Events (comma separated)"], ph: "user.created, certificate.issued" }, { k: "mode", t: "select", l: ["الوضع", "Mode"], o: opts("sandbox", "live") }, NOTES] }
  };
  const def = (k) => D[k] || { mono: (k || "?").slice(0, 2).toUpperCase(), c1: "#475569", c2: "#94a3b8", name: [k, k], desc: ["", ""], planned: true };
  const L = (p) => b(p[0], p[1]);

  /* ---------- الحالة المحسوبة ---------- */
  const ST = {
    healthy: ["متصل وسليم", "Healthy"], warning: ["تحذير", "Warning"], critical: ["عطل", "Critical"], unconfigured: ["بانتظار بيانات الربط", "Awaiting connection details"],
    disabled: ["معطّل", "Disabled"], unknown: ["غير معروف — لم يُختبر", "Unknown — not tested"], linked: ["مربوط بالمنصة", "Linked to the platform"], planned: ["قريبًا / مخطّط", "Planned"]
  };
  function mypayMissing(i) {
    const c = i.config || {}, sec = i.secrets || {}, d = D.mypay, miss = [];
    d.fields.filter((f) => f.req && (c[f.k] == null || c[f.k] === "")).forEach((f) => miss.push(L(f.l)));
    d.secrets.filter((s) => s.req && !(sec[s.k] && sec[s.k].set)).forEach((s) => miss.push(L(s.l)));
    return miss;
  }
  function statusOf(i) {
    const d = def(i.key);
    if (d.static) return "linked";
    if (d.planned) return i.enabled ? i.last_status && i.last_status !== "unconfigured" ? i.last_status : "unknown" : "planned";
    if (i.key === "mypay" && mypayMissing(i).length) return "unconfigured";
    if (!i.enabled && i.key !== "supabase") return "disabled";
    const s = i.last_status;
    return s && ST[s] && s !== "disabled" ? s : "unknown";
  }
  const group = (s) => (s === "healthy" || s === "linked" ? "ok" : s === "disabled" || s === "planned" ? "off" : "attn");

  /* ---------- الأخطاء ---------- */
  const expired = () => b("انتهت الجلسة. سجّل الدخول مجددًا.", "Your session expired. Please log in again.");
  function errText(e) {
    const m = String((e && (e.message || e.error)) || e || ""), code = e && e.code, st = e && e.status;
    if (st === 401 || /jwt|not authenticated|session/i.test(m) && !/forbidden/i.test(m)) return expired();
    if (st === 403 || code === "42501" || /forbidden|not an admin/i.test(m)) return b("هذا الإجراء متاح للمدير فقط.", "Only admins can do this.");
    if (st === 409) return b("تعارض: تغيّرت البيانات من جلسة أخرى. حدّث الصفحة وأعد المحاولة.", "Conflict: data changed elsewhere. Refresh and try again.");
    if (st === 413) return b("البيانات أكبر من المسموح.", "Payload too large.");
    if (st === 422 || code === "22023" || /invalid config|rejected|invalid value|not allowed/i.test(m)) return b("قيمة غير مقبولة: ", "Rejected value: ") + m.replace(/^invalid config:\s*/i, "");
    if (st === 429) return b("تم تجاوز الحد المؤقت. أعد المحاولة بعد قليل.", "Rate limited. Try again shortly.");
    if (e && e.net || /failed to fetch|networkerror|load failed/i.test(m)) return b("تعذّر الاتصال بالخادم. تحقق من الاتصال وأعد المحاولة.", "Could not reach the server. Check your connection and try again.");
    if (st >= 500) return b("خطأ في الخادم (", "Server error (") + st + ")";
    return m || b("حدث خطأ غير متوقع.", "Unexpected error.");
  }
  async function rpc(fn, args) {
    const c = db(); if (!c) throw new Error(expired());
    let r; try { r = await c.rpc(fn, args); } catch (x) { throw Object.assign(new Error(String(x && x.message || x)), { net: true }); }
    if (r.error) throw r.error;
    return r.data;
  }
  async function edge(fn, body) {
    const cfg = window.SUPABASE_CFG || {}, c = db();
    let tok = ""; try { const s = c && (await c.auth.getSession()); tok = s && s.data && s.data.session ? s.data.session.access_token : ""; } catch (z) { /* ignore */ }
    if (!tok || !cfg.url) throw Object.assign(new Error("session"), { status: 401 });
    let res; try { res = await fetch(cfg.url + "/functions/v1/" + fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(body || {}) }); }
    catch (z) { throw Object.assign(new Error("network"), { net: true }); }
    let j = {}; try { j = await res.json(); } catch (z) { /* ignore */ }
    if (!res.ok) throw Object.assign(new Error(j.detail || j.error || "HTTP " + res.status), { status: res.status });
    return j;
  }

  /* ---------- الإشعارات ونوافذ الحوار ---------- */
  function toast(msg, bad) {
    if (ctx.toast) return ctx.toast(msg, bad);
    let t = host && host.querySelector(".ai-toast"); if (!t) return;
    t.textContent = msg; t.className = "ai-toast show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = "ai-toast"; }, 3600);
  }
  const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  /* نافذة حوار modal: تحبس التركيز (showModal + حلقة Tab) وتُغلق بـEsc ما لم يمنعها guard */
  function dialog(html, opt) {
    opt = opt || {};
    const d = document.createElement("dialog"); d.className = "adm-dlg ai-dlg" + (opt.wide ? " wide" : ""); d.setAttribute("aria-modal", "true");
    d.dir = lang() === "ar" ? "rtl" : "ltr"; d.lang = lang(); d.innerHTML = html;
    const t = d.querySelector("h3"); if (t) { t.id = "ai-dt-" + Math.random().toString(36).slice(2, 8); d.setAttribute("aria-labelledby", t.id); }
    const prev = document.activeElement, pa = prev && prev.getAttribute && prev.getAttribute("data-ai"), pk = prev && prev.getAttribute && prev.getAttribute("data-k");
    document.body.appendChild(d);
    d.tryClose = async (v) => { if (opt.guard && !(await opt.guard())) return; d.close(v); };
    d.addEventListener("cancel", (e) => { e.preventDefault(); d.tryClose("cancel"); });
    d.addEventListener("click", (e) => { if (e.target === d) d.tryClose("cancel"); });
    d.addEventListener("keydown", (e) => { if (e.key !== "Tab") return; const f = [...d.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } });
    d.addEventListener("close", () => { d.querySelectorAll("input[type=password]").forEach((i) => (i.value = "")); d.remove(); if (opt.onClose) opt.onClose(d.returnValue); if (prev && prev.focus && document.contains(prev)) prev.focus(); else if (pa && host) { const el = host.querySelector(`[data-ai="${pa}"]${pk ? `[data-k="${pk}"]` : ""}`); if (el) el.focus(); } });
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
    const af = d.querySelector("[autofocus]") || d.querySelector(FOCUSABLE); if (af) af.focus();
    return d;
  }
  function confirmDlg(title, msg, label, danger) {
    return new Promise((res) => {
      const d = dialog(`<form method="dialog" class="adm-dlgf"><h3>${title}</h3><div class="ai-cmsg">${msg}</div><div class="adm-fa"><button class="btn btn-line sm" value="no">${b("إلغاء", "Cancel")}</button><button class="btn ${danger ? "btn-danger" : "btn-gold"} sm" value="yes">${label}</button></div></form>`, { onClose: (v) => res(v === "yes") });
      const no = d.querySelector('button[value="no"]'); if (no) no.focus();
    });
  }

  /* ---------- الأنماط (تعتمد متغيرات الموقع، والوضع الداكن عبر html[data-theme=dark]) ---------- */
  const CSS = `
.ai-wrap{--ai-ok:#15803d;--ai-ok-bg:#e7f6ec;--ai-warn:#a35c00;--ai-warn-bg:#fff3dc;--ai-crit:#b91c1c;--ai-crit-bg:#fde8e8;--ai-unc:#1e4f8a;--ai-unc-bg:#e6effa;--ai-off:#5b6577;--ai-off-bg:#eef1f5;--ai-unk:#6b4fa3;--ai-unk-bg:#f1ecfa;--ai-plan:#3f4c9e;--ai-plan-bg:#eceffd;--ai-card:var(--card,#fff);color:var(--text)}
html[data-theme="dark"] .ai-wrap{--ai-ok:#6ee7a0;--ai-ok-bg:#0f3322;--ai-warn:#fcc96b;--ai-warn-bg:#3a2a0b;--ai-crit:#fca5a5;--ai-crit-bg:#3d1414;--ai-unc:#9cc3f5;--ai-unc-bg:#132a48;--ai-off:#aab4c6;--ai-off-bg:#1c2640;--ai-unk:#c9b5f5;--ai-unk-bg:#271d42;--ai-plan:#b3bdfa;--ai-plan-bg:#1d2350}
.ai-wrap *{box-sizing:border-box}
.ai-head{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;justify-content:space-between;margin-bottom:14px}
.ai-head h1{margin:0 0 4px;font-size:1.6rem}.ai-head p{margin:0;color:var(--muted);max-width:62ch}
.ai-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;padding:0;list-style:none}
.ai-chip{font:inherit;font-size:.9rem;font-weight:700;border:1.5px solid var(--line);background:var(--ai-card);color:var(--text);border-radius:99px;padding:6px 14px;cursor:pointer;display:inline-flex;gap:6px;align-items:center;min-height:36px}
.ai-chip[aria-pressed="true"]{background:var(--navy,#0B1B3A);border-color:var(--navy,#0B1B3A);color:#fff}
html[data-theme="dark"] .ai-chip[aria-pressed="true"]{background:#1d3566;border-color:#3b5fa8}
.ai-chip em{font-style:normal;opacity:.75;font-size:.82rem}
.ai-chip:focus-visible,.ai-wrap button:focus-visible,.ai-wrap summary:focus-visible,.ai-dlg :is(button,input,select,textarea):focus-visible{outline:3px solid var(--blue,#1F7BFF);outline-offset:2px}
.ai-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:16px}
.ai-card{background:var(--ai-card);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);padding:16px;display:flex;flex-direction:column;gap:10px;min-width:0}
.ai-card.is-crit{border-color:var(--ai-crit)}.ai-card.is-warn{border-color:var(--ai-warn)}
.ai-ch{display:flex;gap:12px;align-items:flex-start}
.ai-logo{flex:0 0 44px;width:44px;height:44px}
.ai-ct{min-width:0;flex:1}.ai-ct h2{margin:0;font-size:1.05rem;line-height:1.35;overflow-wrap:anywhere}.ai-ct small{color:var(--muted);font-size:.8rem}
.ai-st{display:inline-flex;align-items:center;gap:6px;border-radius:99px;padding:3px 10px;font-size:.78rem;font-weight:800;white-space:nowrap}
.ai-st i{width:8px;height:8px;border-radius:50%;background:currentColor;flex:0 0 8px}
.ai-st.s-healthy,.ai-st.s-linked{color:var(--ai-ok);background:var(--ai-ok-bg)}.ai-st.s-warning{color:var(--ai-warn);background:var(--ai-warn-bg)}.ai-st.s-critical{color:var(--ai-crit);background:var(--ai-crit-bg)}
.ai-st.s-unconfigured{color:var(--ai-unc);background:var(--ai-unc-bg)}.ai-st.s-disabled{color:var(--ai-off);background:var(--ai-off-bg)}.ai-st.s-unknown{color:var(--ai-unk);background:var(--ai-unk-bg)}.ai-st.s-planned{color:var(--ai-plan);background:var(--ai-plan-bg)}
.ai-st.s-unknown i,.ai-st.s-planned i,.ai-st.s-unconfigured i{background:transparent;border:2px solid currentColor}
.ai-desc{margin:0;color:var(--muted);font-size:.92rem}
.ai-dl{display:grid;grid-template-columns:minmax(6em,42%) minmax(0,1fr);gap:4px 12px;margin:0;font-size:.86rem}
.ai-dl .ai-st,.ai-res .ai-st{white-space:normal;max-width:100%}
.ai-dl dt{color:var(--muted)}.ai-dl dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.ai-note{margin:0;font-size:.84rem;border-radius:10px;padding:8px 10px;background:var(--ai-unc-bg);color:var(--ai-unc)}
.ai-note.warn{background:var(--ai-warn-bg);color:var(--ai-warn)}.ai-note.bad{background:var(--ai-crit-bg);color:var(--ai-crit)}
.ai-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}
.ai-acts .btn{min-height:38px}
.ai-acts .btn[disabled],.ai-dlg .btn[disabled]{opacity:.55;cursor:not-allowed}
.ai-res{border:1px dashed var(--line);border-radius:12px;padding:10px;font-size:.86rem}
.ai-res h3{margin:0 0 6px;font-size:.92rem}
.ai-res ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.ai-res li{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.ai-res li b{min-width:7em}.ai-res .lat{color:var(--muted);font-variant-numeric:tabular-nums}
.ai-res .det{flex-basis:100%;color:var(--muted);font-size:.8rem;overflow-wrap:anywhere}
.ai-ev summary{cursor:pointer;font-weight:700;font-size:.88rem;padding:4px 0;list-style-position:inside}
.ai-evt{width:100%;border-collapse:collapse;font-size:.8rem;margin-top:6px}
.ai-evt th,.ai-evt td{padding:5px 6px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
.ai-evt th{color:var(--muted);font-weight:700}.ai-evt td.msg{overflow-wrap:anywhere;max-width:22ch}
.ai-evw{overflow-x:auto;max-width:100%}
.ai-ok{color:var(--ai-ok);font-weight:800}.ai-bad{color:var(--ai-crit);font-weight:800}.ai-mut{color:var(--muted)}
.ai-empty{color:var(--muted);font-size:.84rem;margin:6px 0 0}
.ai-load,.ai-err{padding:40px 16px;text-align:center;color:var(--muted)}.ai-err{color:var(--ai-crit)}
.ai-load .spin{display:inline-block;vertical-align:middle;margin-inline-end:8px}
.ai-toast{position:fixed;inset-inline-start:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;pointer-events:none;background:#0B1B3A;color:#fff;padding:10px 18px;border-radius:12px;font-weight:700;transition:.25s;z-index:60;max-width:92vw}
[dir="rtl"] .ai-toast{transform:translateX(50%) translateY(20px)}
.ai-toast.show{opacity:1;transform:translateX(-50%)}[dir="rtl"] .ai-toast.show{transform:translateX(50%)}.ai-toast.bad{background:#b91c1c}
.ai-dlg.wide{width:min(640px,94vw)}
.ai-dlg .adm-dlgf{max-height:min(86vh,820px);overflow:auto}
.ai-dlg fieldset{border:1px solid var(--line);border-radius:12px;padding:10px 12px 12px;margin:12px 0 0;min-width:0}
.ai-dlg legend{font-weight:800;padding:0 6px;font-size:.92rem}
.ai-dlg textarea,.ai-dlg input[type=url],.ai-dlg input[type=number]{font:inherit;width:100%;border:1.5px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff;color:var(--ink)}
html[data-theme="dark"] .ai-dlg :is(textarea,input,select){background:#0d1629;color:#e6ecf8;border-color:#2a3550}
html[data-theme="dark"] .ai-dlg{background:#111b33;color:#d9e2f2}
html[data-theme="dark"] .ai-dlg .adm-dlgf>p,html[data-theme="dark"] .ai-cmsg{color:#b6c3da}
.ai-dlg .hint{font-size:.8rem;color:var(--muted);margin:2px 0 0}
.ai-dlg .chk{display:flex;gap:8px;align-items:center;margin-top:10px}
.ai-sec{display:grid;gap:6px;padding:8px 0;border-bottom:1px solid var(--line)}.ai-sec:last-child{border-bottom:0}
.ai-sech{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;align-items:center}
.ai-mask{font-family:Consolas,monospace;direction:ltr;unicode-bidi:isolate}
.ai-secrow{display:flex;gap:8px;flex-wrap:wrap}.ai-secrow input{flex:1 1 180px;min-width:0}
.ai-cmsg{color:#5b6b82;margin:0 0 10px}.ai-cmsg p{margin:0 0 8px}.ai-cmsg ul{margin:0 0 8px;padding-inline-start:20px}
.ai-ro{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:10px 0}.ai-ro dt{color:var(--muted)}.ai-ro dd{margin:0;font-weight:700;overflow-wrap:anywhere}
@media (max-width:480px){.ai-head h1{font-size:1.3rem}.ai-card{padding:12px}.ai-acts .btn{flex:1 1 auto}.ai-dl{grid-template-columns:1fr}.ai-dl dt{margin-top:4px}.ai-ro{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.ai-toast{transition:none}}
`;
  function injectCss() {
    if (document.getElementById("adm-int-css")) return;
    const s = document.createElement("style"); s.id = "adm-int-css"; s.textContent = CSS; document.head.appendChild(s);
  }

  /* ---------- البيانات ---------- */
  async function load() {
    S.loading = true; S.err = ""; draw();
    try {
      const [list, stats] = await Promise.all([rpc("admin_list_integrations"), rpc("admin_health_stats").catch(() => null)]);
      S.list = Array.isArray(list) ? list : []; S.stats = stats;
    } catch (e) { S.err = errText(e); }
    S.loading = false; draw();
  }
  async function loadEvents(key) {
    const kind = key === "mypay" && S.open["pay:" + key] ? "payment_error" : null;
    S.events[key] = { loading: true }; drawCard(key);
    try { S.events[key] = { rows: (await rpc("admin_integration_events", { p_key: key, p_limit: 25, p_kind: kind })) || [], kind }; }
    catch (e) { S.events[key] = { err: errText(e) }; }
    drawCard(key);
  }
  const item = (k) => S.list.find((x) => x.key === k);

  /* ---------- الرسم ---------- */
  function logo(k) {
    const d = def(k), id = "aig-" + k, fs = d.mono.length > 2 ? 12 : 15;
    return `<svg class="ai-logo" viewBox="0 0 44 44" role="img" aria-label="${esc(L(d.name))}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${d.c1}"/><stop offset="1" stop-color="${d.c2}"/></linearGradient></defs><rect width="44" height="44" rx="12" fill="url(#${id})"/><rect x="3" y="3" width="38" height="38" rx="10" fill="none" stroke="#fff" stroke-opacity=".28"/><text x="22" y="22" dy=".35em" text-anchor="middle" font-family="Manrope,Arial,sans-serif" font-weight="800" font-size="${fs}" fill="#fff">${esc(d.mono)}</text></svg>`;
  }
  const badge = (s) => `<span class="ai-st s-${s}"><i aria-hidden="true"></i>${esc(L(ST[s] || ST.unknown))}</span>`;
  const secretState = (i, name) => { const s = (i.secrets || {})[name]; return s && s.set ? `<span class="ai-mask">•••• ${esc(String(s.hint || "").replace(/^…/, "") || b("مضبوط", "set"))}</span>` : `<span class="ai-mut">${b("غير مضبوط", "Not set")}</span>`; };
  const KIND = { test: ["اختبار", "Test"], health: ["فحص", "Health"], error: ["خطأ", "Error"], enable: ["تفعيل", "Enabled"], disable: ["تعطيل", "Disabled"], config: ["إعدادات", "Config"], secret_set: ["ضبط سر", "Secret set"], secret_clear: ["مسح سر", "Secret cleared"], payment_error: ["خطأ دفع", "Payment error"], send_test: ["رسالة اختبار", "Test email"] };

  function eventsHtml(i) {
    const k = i.key, ev = S.events[k], open = !!S.open["ev:" + k];
    let body;
    if (ev && ev.loading) body = `<p class="ai-empty"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</p>`;
    else if (ev && ev.err) body = `<p class="ai-empty ai-bad" role="alert">${esc(ev.err)}</p>`;
    else {
      const rows = ev && ev.rows ? ev.rows : i.recent_events || [];
      body = rows.length ? `<div class="ai-evw"><table class="ai-evt"><thead><tr><th scope="col">${b("الوقت", "Time")}</th><th scope="col">${b("النوع", "Kind")}</th><th scope="col">${b("النتيجة", "Result")}</th><th scope="col">${b("الزمن", "Latency")}</th><th scope="col">${b("الرسالة", "Message")}</th></tr></thead><tbody>${rows.map((r) => `<tr><td><time datetime="${esc(r.at)}" title="${esc(fmtT(r.at))}">${esc(ago(r.at) || fmtT(r.at))}</time></td><td>${esc(L(KIND[r.kind] || [r.kind, r.kind]))}</td><td>${r.ok === true ? `<span class="ai-ok">✓ ${b("نجح", "OK")}</span>` : r.ok === false ? `<span class="ai-bad">✗ ${b("فشل", "Failed")}</span>` : "—"}</td><td dir="ltr">${r.latency_ms != null ? N(r.latency_ms) + " ms" : "—"}</td><td class="msg" dir="auto">${esc(r.message || "")}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="ai-empty">${k === "mypay" ? b("لا توجد أحداث دفع أو أخطاء. معالجة المدفوعات في المنصة غير موصولة بـMyPay بعد، لذلك لن تظهر أحداث دفع هنا حتى يتم الربط.", "No payment events or errors. Payment processing is not wired to MyPay yet, so no payment events will appear until it is.") : b("لا أحداث مسجّلة بعد.", "No events recorded yet.")}</p>`;
    }
    const payToggle = k === "mypay" ? `<label class="chk" style="display:flex;gap:6px;align-items:center;font-size:.82rem;margin-top:6px"><input type="checkbox" data-ai="paykind" data-k="${k}" ${S.open["pay:" + k] ? "checked" : ""}> ${b("أحداث الدفع فقط (payment_error)", "Payment events only (payment_error)")}</label>` : "";
    return `<details class="ai-ev" data-k="${k}" ${open ? "open" : ""}><summary>${b("آخر الأحداث", "Recent events")}</summary>${payToggle}${body}${open ? `<button type="button" class="btn btn-line sm" style="margin-top:6px" data-ai="evreload" data-k="${k}">${b("تحديث الأحداث", "Refresh events")}</button>` : ""}</details>`;
  }

  function resultHtml(k) {
    const r = S.results[k]; if (!r) return "";
    if (r.err) return `<div class="ai-res" role="alert"><h3>${b("نتيجة الاختبار", "Test result")}</h3><p class="ai-bad" style="margin:0">${esc(r.err)}</p></div>`;
    const li = (x) => `<li><b>${esc(x.label)}</b>${badge(x.status)}${x.ms != null ? `<span class="lat" dir="ltr">${N(x.ms)} ms</span>` : ""}${x.det ? `<span class="det" dir="auto">${esc(x.det)}</span>` : ""}</li>`;
    return `<div class="ai-res" aria-live="polite"><h3>${esc(r.title)} <small class="ai-mut">· ${esc(fmtT(r.at))}</small></h3>${r.caveat ? `<p class="ai-note warn">${esc(r.caveat)}</p>` : ""}<ul>${r.items.map(li).join("")}</ul></div>`;
  }

  function metaHtml(i, s) {
    const d = def(i.key), rows = [];
    rows.push([b("الحالة", "Status"), badge(s)]);
    if (!d.planned && i.key !== "supabase") rows.push([b("التفعيل", "Enabled"), i.enabled ? `<span class="ai-ok">${b("مفعّل", "On")}</span>` : `<span class="ai-mut">${b("معطّل", "Off")}</span>`]);
    rows.push([b("آخر اتصال ناجح", "Last successful"), i.last_ok_at ? `<time datetime="${esc(i.last_ok_at)}" title="${esc(fmtT(i.last_ok_at))}">${esc(fmtT(i.last_ok_at))}</time>` : `<span class="ai-mut">${b("لا يوجد", "Never")}</span>`]);
    rows.push([b("آخر فحص", "Last check"), i.last_check_at ? `<time datetime="${esc(i.last_check_at)}">${esc(fmtT(i.last_check_at))}</time>` : `<span class="ai-mut">${b("لم يُفحص", "Never")}</span>`]);
    (d.secrets || []).forEach((x) => rows.push([L(x.l), secretState(i, x.k)]));
    if (i.key === "supabase") {
      const c = i.config || {};
      rows.push([b("معرّف المشروع", "Project ref"), `<span class="ai-mask">${esc(c.project_ref || "—")}</span>`]);
      rows.push([b("عنوان API", "API URL"), `<span class="ai-mask">${esc((window.SUPABASE_CFG && window.SUPABASE_CFG.url) || "—")}</span>`]);
      rows.push([b("المنطقة", "Region"), c.region ? `<span class="ai-mask">${esc(c.region)}</span>` : `<span class="ai-mut">${b("غير متاحة", "Not available")}</span>`]);
    }
    if (i.key === "brevo") {
      const c = i.config || {}, ld = i.last_details || {};
      rows.push([b("المرسل المحفوظ هنا", "Sender saved here"), c.sender_email ? `<span class="ai-mask">${esc(c.sender_email)}</span>` : `<span class="ai-mut">${b("غير محدد (يُستخدم إعداد الخادم)", "Not set (server setting used)")}</span>`]);
      if (ld.effective_sender) rows.push([b("المرسل الذي فحصه آخر اختبار", "Sender verified by last check"), `<span class="ai-mask">${esc(ld.effective_sender)}</span>`]);
      const em = S.stats && S.stats.email;
      if (em) rows.push([b("البريد (24 ساعة)", "Email (24h)"), `${b("أُرسل", "sent")} ${N(em.sent_24h)} · <span class="${em.failed_24h ? "ai-bad" : ""}">${b("فشل", "failed")} ${N(em.failed_24h)}</span> · ${b("في الانتظار", "queued")} ${N(em.queued)}${em.failed ? ` · ${b("إجمالي الفاشل", "total failed")} ${N(em.failed)}` : ""}`]);
    }
    return `<dl class="ai-dl">${rows.map(([t, v]) => `<dt>${t}</dt><dd>${v}</dd>`).join("")}</dl>`;
  }

  function notesHtml(i) {
    const out = [], d = def(i.key);
    if (i.key === "supabase") out.push(`<p class="ai-note">${b("بيانات اعتماد قاعدة البيانات والمصادقة والتخزين تديرها منصة Supabase نفسها (متغيرات بيئة الدوال)، ولا تُعرض ولا تُعدَّل من هذه الصفحة.", "Database, auth and storage credentials are managed by Supabase itself (function environment) and are never shown or edited on this page.")}</p>`);
    if (i.key === "mypay") {
      out.push(`<p class="ai-note warn">${b("تنبيه: معالجة المدفوعات في المنصة غير موصولة بـMyPay بعد. حفظ البيانات هنا لا يفعّل الدفع.", "Note: payment processing in the LMS is not connected to MyPay yet. Saving details here does not enable payments.")}</p>`);
      const miss = mypayMissing(i); if (miss.length) out.push(`<p class="ai-note">${b("ينقص: ", "Missing: ")}${esc(miss.join("، "))}</p>`);
    }
    if (d.planned) out.push(`<p class="ai-note">${b("تكامل مخطّط: لا تستخدمه أي ميزة في المنصة حاليًا. يمكن حفظ الإعدادات غير السرية فقط.", "Planned integration: no LMS feature uses it yet. Only non-secret settings can be saved.")}</p>`);
    if (i.last_error && statusOf(i) !== "healthy") out.push(`<p class="ai-note bad" dir="auto">${b("آخر خطأ: ", "Last error: ")}${esc(i.last_error)}</p>`);
    return out.join("");
  }

  function cardHtml(i) {
    const d = def(i.key), s = statusOf(i), busy = (a) => S.busy[i.key + ":" + a], anyBusy = Object.keys(S.busy).some((x) => x.indexOf(i.key + ":") === 0 && S.busy[x]);
    const cat = CAT[i.category] ? L(CAT[i.category]) : i.category;
    const canToggle = !d.planned && !d.static && i.key !== "supabase";
    const testLbl = i.key === "mypay" ? b("فحص الجاهزية", "Readiness check") : b("اختبار الاتصال", "Test connection");
    const spin = (a, lbl) => (busy(a) ? `<span class="spin" style="width:14px;height:14px;border-width:2px;display:inline-block;vertical-align:middle"></span> ` : "") + lbl;
    return `<article class="ai-card ${s === "critical" ? "is-crit" : s === "warning" ? "is-warn" : ""}" id="ai-card-${esc(i.key)}" data-k="${esc(i.key)}" aria-labelledby="ai-h-${esc(i.key)}" aria-busy="${anyBusy}">
      <div class="ai-ch">${logo(i.key)}<div class="ai-ct"><h2 id="ai-h-${esc(i.key)}">${esc(L(d.name))}</h2><small>${esc(cat)}</small></div></div>
      <p class="ai-desc">${esc(L(d.desc))}</p>${metaHtml(i, s)}${notesHtml(i)}${resultHtml(i.key)}
      <div class="ai-acts">
        <button type="button" class="btn btn-line sm" data-ai="settings" data-k="${esc(i.key)}" ${anyBusy ? "disabled" : ""}>${b("إدارة الإعدادات", "Manage settings")}</button>
        ${d.planned || d.static ? "" : `<button type="button" class="btn btn-gold sm" data-ai="test" data-k="${esc(i.key)}" ${anyBusy ? "disabled" : ""}>${spin("test", testLbl)}</button>`}
        ${i.key === "brevo" ? `<button type="button" class="btn btn-line sm" data-ai="sendtest" data-k="brevo" ${anyBusy || !i.enabled ? "disabled" : ""}>${spin("sendtest", b("إرسال رسالة اختبار", "Send test email"))}</button>` : ""}
        ${canToggle ? `<button type="button" class="btn ${i.enabled ? "btn-line" : "btn-line"} sm" data-ai="toggle" data-k="${esc(i.key)}" aria-pressed="${!!i.enabled}" ${anyBusy ? "disabled" : ""}>${spin("toggle", i.enabled ? b("تعطيل", "Disable") : b("تفعيل", "Enable"))}</button>` : ""}
      </div>${eventsHtml(i)}</article>`;
  }

  function visible() {
    return S.list.filter((i) => { const g = group(statusOf(i)); return S.filter === "all" || (S.filter === "ok" && g === "ok") || (S.filter === "attn" && g === "attn") || (S.filter === "off" && g === "off"); });
  }
  function draw() {
    if (!host || !alive) return;
    const fx = document.activeElement && host.contains(document.activeElement) ? { ai: document.activeElement.getAttribute("data-ai"), k: document.activeElement.getAttribute("data-k"), f: document.activeElement.getAttribute("data-f") } : null;
    const cnt = (g) => S.list.filter((i) => g === "all" || group(statusOf(i)) === g).length;
    const chip = (f, ar, en) => `<li><button type="button" class="ai-chip" data-ai="filter" data-f="${f}" aria-pressed="${S.filter === f}">${b(ar, en)} <em>${N(cnt(f))}</em></button></li>`;
    let body;
    if (S.loading && !S.list.length) body = `<div class="ai-load" aria-busy="true"><span class="spin"></span>${b("جارٍ تحميل التكاملات…", "Loading integrations…")}</div>`;
    else if (S.err && !S.list.length) body = `<div class="ai-err" role="alert"><p>${esc(S.err)}</p><button type="button" class="btn btn-line sm" data-ai="reload">${b("إعادة المحاولة", "Retry")}</button></div>`;
    else { const v = visible(); body = v.length ? `<div class="ai-grid">${v.map(cardHtml).join("")}</div>` : `<div class="ai-load">${b("لا توجد تكاملات في هذا التصنيف.", "No integrations in this filter.")}</div>`; }
    host.innerHTML = `<div class="ai-wrap" dir="${lang() === "ar" ? "rtl" : "ltr"}" lang="${lang()}"><header class="ai-head"><div><h1>${b("التكاملات", "Integrations")}</h1><p>${b("اربط المنصة بالخدمات الخارجية وتابع حالة الاتصال. الأسرار تُحفظ في خزنة الخادم ولا تُعرض أبدًا؛ يظهر فقط آخر 4 أحرف.", "Connect the platform to external services and monitor connection health. Secrets are kept in the server vault and never shown; only the last 4 characters appear.")}</p></div>
      <button type="button" class="btn btn-line sm" data-ai="reload" ${S.loading ? "disabled" : ""}>${S.loading ? `<span class="spin" style="width:14px;height:14px;border-width:2px;display:inline-block;vertical-align:middle"></span> ` : ""}${b("تحديث", "Refresh")}</button></header>
      ${S.list.length ? `<ul class="ai-chips" aria-label="${b("تصفية التكاملات", "Filter integrations")}">${chip("all", "الكل", "All")}${chip("ok", "متصل", "Connected")}${chip("attn", "يحتاج انتباهًا", "Needs attention")}${chip("off", "معطّل / مخطّط", "Disabled / planned")}</ul>` : ""}
      ${S.err && S.list.length ? `<p class="ai-note bad" role="alert">${esc(S.err)}</p>` : ""}${body}<div class="ai-toast" role="status" aria-live="polite"></div></div>`;
    if (fx && (fx.ai || fx.f)) { const sel = fx.f ? `[data-ai="filter"][data-f="${fx.f}"]` : `[data-ai="${fx.ai}"]${fx.k ? `[data-k="${fx.k}"]` : ""}`; const el = host.querySelector(sel); if (el) el.focus(); }
  }
  function drawCard(k) {
    if (!host || !alive) return; const old = host.querySelector(`#ai-card-${k}`), i = item(k); if (!old || !i) return draw();
    const act = document.activeElement, fx = act && old.contains(act) ? act.getAttribute("data-ai") : null;
    const t = document.createElement("div"); t.innerHTML = cardHtml(i); const n = t.firstElementChild; old.replaceWith(n);
    if (fx) { const el = n.querySelector(`[data-ai="${fx}"]`) || n.querySelector("summary"); if (el) el.focus(); }
  }
  const setBusy = (k, a, v) => { S.busy[k + ":" + a] = v; drawCard(k); };

  /* ---------- الاختبارات ---------- */
  const NAMES = { database: ["قاعدة البيانات", "Database"], auth: ["المصادقة", "Auth"], storage: ["التخزين", "Storage"], email: ["البريد (Brevo)", "Email (Brevo)"] };
  function detOf(r) {
    const d = r.details || {}, p = [];
    if (r.name === "database") { if (d.server_version) p.push("PostgreSQL " + d.server_version); if (d.connections != null) p.push(b("الاتصالات ", "connections ") + d.connections + "/" + d.max_connections); }
    if (r.name === "auth") { (d.notes || []).forEach((x) => p.push(x)); }
    if (r.name === "storage") { if (d.roundtrip_ok != null) p.push(b("رفع/تنزيل/حذف ملف مؤقت: ", "temp upload/download/delete: ") + (d.roundtrip_ok ? "OK" : "FAILED")); if (d.leftover_object) p.push(b("ملف متبقٍ: ", "leftover: ") + d.leftover_object); }
    if (r.name === "email") {
      p.push(b("مصدر المفتاح: ", "key source: ") + ({ vault: b("الخزنة (هذه الصفحة)", "vault (this page)"), env: b("متغير بيئة الخادم", "server env"), none: b("لا يوجد", "none") }[d.key_source] || d.key_source || "—"));
      if (d.effective_sender) p.push(b("المرسل: ", "sender: ") + d.effective_sender + (d.sender_active === true ? b(" (مفعّل)", " (active)") : d.sender_active === false ? b(" (غير مفعّل في Brevo)", " (NOT active in Brevo)") : ""));
      (d.plan || []).forEach((x) => p.push((x.type || "plan") + (x.credits != null ? ": " + N(x.credits) + " " + (x.credits_type || b("رصيد", "credits")) : "")));
      if (d.sender_domain) p.push(b("نطاق المرسل ", "sender domain ") + d.sender_domain + ": " + (d.sender_domain_authenticated === true ? b("موثّق", "authenticated") : d.sender_domain_authenticated === false ? b("غير موثّق", "NOT authenticated") : b("غير معروف", "unknown")));
      if (d.send_test) p.push(b("رسالة الاختبار: ", "test email: ") + (d.send_test.ok ? b("أُرسلت إلى ", "sent to ") + (d.send_test.to || "") : b("فشلت ", "failed ") + (d.send_test.status || d.send_test.error || "")));
      (d.notes || []).forEach((x) => p.push(x));
    }
    if (r.error) p.unshift(r.error);
    return p.join(" · ");
  }
  const okStatus = (s) => (["healthy", "warning", "critical", "unknown"].includes(s) ? s : "unknown");
  async function runHealth(k, checks, sendTest) {
    const a = sendTest ? "sendtest" : "test"; setBusy(k, a, true);
    try {
      const j = await edge("platform-health", sendTest ? { checks, send_test: true } : { checks });
      S.results[k] = { at: j.at || new Date().toISOString(), title: sendTest ? b("نتيجة رسالة الاختبار", "Test email result") : b("نتيجة الاختبار", "Test result"),
        items: (j.results || []).map((r) => ({ label: L(NAMES[r.name] || [r.name, r.name]), status: okStatus(r.status), ms: r.latency_ms, det: detOf(r) })) };
      toast(b("اكتمل الاختبار.", "Test finished."));
      const list = await rpc("admin_list_integrations").catch(() => null); if (Array.isArray(list)) S.list = list;
      const st = await rpc("admin_health_stats").catch(() => null); if (st) S.stats = st;
      if (S.events[k]) delete S.events[k];
    } catch (e) { S.results[k] = { err: errText(e) }; toast(errText(e), true); }
    S.busy[k + ":" + a] = false; draw();
  }
  /* MyPay: لا يوجد عقد API رسمي متاح لنا، فلا نستدعي أي واجهة MyPay ولا ندّعي نجاحًا.
     1) فحص اكتمال الإعدادات والأسرار. 2) إن وُجد endpoint_url: محاولة وصول HTTPS من متصفحك (no-cors) — تثبت فقط أن الخادم يستجيب. */
  async function mypayCheck(k) {
    const i = item(k); if (!i) return; setBusy(k, "test", true);
    const items = [], miss = mypayMissing(i);
    items.push({ label: b("اكتمال بيانات الربط", "Configuration completeness"), status: miss.length ? "warning" : "unknown", det: miss.length ? b("ينقص: ", "Missing: ") + miss.join("، ") : b("كل الحقول والأسرار المطلوبة مضبوطة (لم يُتحقق من صحتها).", "All required fields and secrets are set (validity not verified).") });
    const u = (i.config || {}).endpoint_url;
    if (u && /^https:\/\//i.test(u)) {
      const t0 = performance.now(), ac = new AbortController(), to = setTimeout(() => ac.abort(), 8000);
      try { await fetch(u, { mode: "no-cors", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", redirect: "follow", signal: ac.signal }); items.push({ label: b("وصول HTTPS للعنوان", "HTTPS reachability"), status: "unknown", ms: Math.round(performance.now() - t0), det: b("استجاب الخادم (اتصال TLS ناجح من متصفحك). لا يثبت هذا صحة بيانات الاعتماد.", "The server answered (TLS connection succeeded from your browser). This does not prove the credentials are valid.") }); }
      catch (z) { items.push({ label: b("وصول HTTPS للعنوان", "HTTPS reachability"), status: "critical", ms: Math.round(performance.now() - t0), det: ac.signal.aborted ? b("انتهت المهلة (8 ثوانٍ).", "Timed out (8 s).") : b("تعذّر الوصول (DNS أو TLS أو حجب الشبكة).", "Unreachable (DNS, TLS or network block).") }); }
      clearTimeout(to);
    } else items.push({ label: b("وصول HTTPS للعنوان", "HTTPS reachability"), status: "unconfigured", det: b("لم يُحدَّد عنوان الواجهة، فلم يُجرَ اختبار الوصول.", "No endpoint URL set, so no reachability probe was run.") });
    S.results[k] = { at: new Date().toISOString(), title: b("فحص الجاهزية", "Readiness check"), caveat: b("اختبار وصول فقط – لا يتحقق من صحة بيانات الاعتماد. لا تُسجَّل نتيجته في الخادم ولا تُغيّر حالة البطاقة.", "Reachability test only – does not validate credentials. The result is not stored on the server and does not change the card status."), items };
    S.busy[k + ":test"] = false; drawCard(k);
  }

  /* ---------- التفعيل / التعطيل ---------- */
  async function toggle(k) {
    const i = item(k); if (!i) return; const on = !i.enabled, d = def(k);
    if (on && k === "mypay" && mypayMissing(i).length) return toast(b("أكمل بيانات الربط والأسرار المطلوبة أولًا.", "Complete the required details and secrets first."), true);
    const conseq = {
      brevo: on ? b("<p>يُسجَّل التفعيل في سجل التدقيق.</p><p>تُستأنف الرسائل التلقائية (الترحيب، وتذكير انتهاء الاشتراك، وإصدار الشهادات). الرسائل التي بقيت في قائمة الانتظار أثناء التعطيل تحاول المهمة اليومية (09:00 بتوقيت ليبيا) إرسالها عند تشغيلها التالي، بشرط ألا يزيد عمر الرسالة على 3 أيام.</p>", "<p>The change is recorded in the audit log.</p><p>Automatic emails resume (welcome, subscription-expiry reminders, certificates). Emails that stayed queued while disabled are retried by the daily job (09:00 Libya time) at its next run, provided they are not older than 3 days.</p>")
        : b("<p>يُسجَّل التعطيل في سجل التدقيق ويظهر التكامل «معطّلًا».</p><p><b>مهم:</b> يوقف التعطيل إرسال كل الرسائل التلقائية (الترحيب، وتذكير انتهاء الاشتراك، وإصدار الشهادات) فورًا وحتى إعادة التفعيل. الرسائل المطلوبة أثناء التعطيل لا تُرسَل في حينها بل تبقى في قائمة الانتظار؛ وبعد إعادة التفعيل تحاول المهمة اليومية (09:00 بتوقيت ليبيا) إرسالها بشرط ألا يزيد عمر الرسالة على 3 أيام، أما الأقدم فلا يُرسَل تلقائيًا.</p>", "<p>The change is audited and the integration shows as disabled.</p><p><b>Important:</b> disabling stops all automatic emails (welcome, subscription-expiry reminders, certificates) immediately and until you re-enable. Emails requested while disabled are not sent at the time; they stay queued. After you re-enable, the daily job (09:00 Libya time) tries to send them if they are not older than 3 days; older ones are not sent automatically.</p>"),
      mypay: on ? b("<p>يُسجَّل أن بيانات MyPay جاهزة. لن تبدأ أي عمليات دفع: المعالجة غير موصولة بالمنصة بعد.</p>", "<p>MyPay is marked ready. No payments start: processing is not wired into the LMS yet.</p>")
        : b("<p>يُسجَّل التعطيل في سجل التدقيق. لا أثر على المتعلمين لأن الدفع غير موصول بعد.</p>", "<p>The change is audited. No learner impact, as payments are not wired yet.</p>")
    }[k] || "";
    if (!(await confirmDlg(on ? b("تفعيل ", "Enable ") + esc(L(d.name)) + "؟" : b("تعطيل ", "Disable ") + esc(L(d.name)) + "؟", conseq + `<p>${b("يُنفَّذ الإجراء على الخادم ويُسجَّل باسمك.", "The action runs on the server and is logged under your name.")}</p>`, on ? b("تفعيل", "Enable") : b("تعطيل", "Disable"), !on))) return;
    setBusy(k, "toggle", true);
    try { const row = await rpc("admin_save_integration_config", { p_key: k, p_config: null, p_enabled: on }); merge(k, row); delete S.events[k]; toast(on ? b("تم التفعيل.", "Enabled.") : b("تم التعطيل.", "Disabled.")); }
    catch (e) { toast(errText(e), true); }
    S.busy[k + ":toggle"] = false; draw();
  }
  function merge(k, row) { const i = item(k); if (i && row && typeof row === "object") Object.keys(row).forEach((x) => { if (x !== "recent_events" && x !== "secret_names") i[x] = row[x]; }); }

  /* ---------- نافذة الإعدادات ---------- */
  function fieldHtml(f, v) {
    const id = "ai-f-" + f.k, lbl = `<label for="${id}">${esc(L(f.l))}${f.req ? ' <span aria-hidden="true">*</span>' : ""}</label>`, hint = f.hint ? `<p class="hint" id="${id}-h">${esc(L(f.hint))}</p>` : "", ad = f.hint ? ` aria-describedby="${id}-h"` : "", rq = f.req ? ' aria-required="true"' : "";
    if (f.t === "bool") return `<label class="chk" for="${id}"><input id="${id}" type="checkbox" data-fk="${f.k}" ${v === true ? "checked" : ""}> ${esc(L(f.l))}</label>`;
    if (f.t === "select") return lbl + `<select id="${id}" data-fk="${f.k}"${rq}${ad}><option value="">${b("— غير محدد —", "— not set —")}</option>${f.o.map(([o, t]) => `<option value="${esc(o)}" ${v === o ? "selected" : ""}>${esc(Array.isArray(t) ? L(t) : t)}</option>`).join("")}</select>` + hint;
    if (f.t === "area") return lbl + `<textarea id="${id}" data-fk="${f.k}" rows="2" maxlength="${f.max || 500}" dir="auto">${esc(v || "")}</textarea>` + hint;
    const type = f.t === "email" ? "email" : f.t === "url" ? "url" : f.t === "int" || f.t === "num" ? "number" : "text";
    const val = f.t === "list" ? (Array.isArray(v) ? v.join(", ") : "") : v == null ? "" : String(v);
    const ltr = ["email", "url", "int", "num", "list"].includes(f.t) || f.pat ? ' dir="ltr"' : ' dir="auto"';
    return lbl + `<input id="${id}" type="${type}" data-fk="${f.k}" value="${esc(val)}"${ltr}${rq}${ad} autocomplete="off" spellcheck="false" ${f.max ? `maxlength="${f.max}"` : ""} ${f.ph ? `placeholder="${esc(f.ph)}"` : f.t === "url" ? 'placeholder="https://…"' : ""} ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null && type === "number" ? `max="${f.max}"` : ""} ${f.step ? `step="${f.step}"` : f.t === "int" ? 'step="1"' : ""}>` + hint;
  }
  function readField(d, f) {
    const el = d.querySelector(`[data-fk="${f.k}"]`); if (!el) return undefined;
    if (f.t === "bool") return el.checked;
    const s = el.value.trim(); if (s === "") return null;
    if (f.t === "int") return Number.isInteger(+s) ? +s : s;
    if (f.t === "num") return isFinite(+s) ? +s : s;
    if (f.t === "list") return s.split(",").map((x) => x.trim()).filter(Boolean);
    return s;
  }
  function validate(f, v) {
    if (v == null) return f.req ? b("حقل مطلوب: ", "Required: ") + L(f.l) : "";
    if (f.t === "email" && !/^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/.test(v)) return b("بريد غير صالح: ", "Invalid email: ") + L(f.l);
    if (f.t === "url") { let ok = false; try { const u = new URL(v); ok = u.protocol === "https:" && !!u.hostname; } catch (z) { /* invalid */ } if (!ok || /[\s"'<>\\`]/.test(v)) return b("يجب أن يبدأ العنوان بـ https:// : ", "Must be an https:// URL: ") + L(f.l); }
    if (f.t === "int" && (!Number.isInteger(v) || v < f.min || v > f.max)) return b("رقم صحيح بين ", "Integer between ") + f.min + "–" + f.max + ": " + L(f.l);
    if (f.t === "num" && (typeof v !== "number" || v < f.min || v > f.max)) return b("رقم بين ", "Number between ") + f.min + "–" + f.max + ": " + L(f.l);
    if (f.pat && typeof v === "string" && !new RegExp(f.pat).test(v)) return b("صيغة غير صالحة: ", "Invalid format: ") + L(f.l);
    if (f.t === "list" && v.some((x) => !/^[a-z][a-z0-9_.]{0,39}$/.test(x))) return b("أسماء أحداث غير صالحة (حروف صغيرة ونقاط فقط).", "Invalid event names (lowercase letters, digits, dots, underscores).");
    if (typeof v === "string" && /^(xkeysib-|xsmtpsib-|sk-|sk_live_|sk_test_|rk_live_|ghp_|AKIA|eyJ)/.test(v)) return b("هذه القيمة تبدو سرًّا؛ استخدم خانة الأسرار.", "This value looks like a secret; use the secrets section.");
    return "";
  }
  const same = (a, c) => JSON.stringify(a == null ? null : a) === JSON.stringify(c == null ? null : c);

  function settingsDlg(k) {
    const i = item(k); if (!i) return; const d = def(k), cfg = i.config || {}, fields = d.fields || [], secrets = d.secrets || [];
    let saving = false;
    const secHtml = secrets.length ? `<fieldset><legend>${b("الأسرار (تُحفظ في خزنة الخادم)", "Secrets (stored in the server vault)")}</legend><p class="hint">${b("لا تُعرض القيمة بعد الحفظ أبدًا؛ يظهر فقط آخر 4 أحرف. الحد الأدنى 8 أحرف دون مسافات.", "The value is never shown after saving; only the last 4 characters. Minimum 8 characters, no spaces.")}</p>${secrets.map((s) => `<div class="ai-sec"><div class="ai-sech"><label for="ai-s-${s.k}"><b>${esc(L(s.l))}</b></label><span data-sstate="${s.k}">${secretState(i, s.k)}</span></div>
        <div class="ai-secrow"><input id="ai-s-${s.k}" type="password" data-sk="${s.k}" autocomplete="new-password" autocapitalize="off" spellcheck="false" dir="ltr" maxlength="4096" placeholder="${(i.secrets || {})[s.k] && i.secrets[s.k].set ? b("أدخل قيمة جديدة للاستبدال", "Enter a new value to replace") : b("أدخل القيمة", "Enter the value")}" data-lpignore="true" data-1p-ignore>
        <button type="button" class="btn btn-gold sm" data-sact="set" data-sk="${s.k}">${(i.secrets || {})[s.k] && i.secrets[s.k].set ? b("استبدال", "Replace") : b("حفظ", "Save")}</button>
        <button type="button" class="btn btn-line sm danger" data-sact="clear" data-sk="${s.k}" ${(i.secrets || {})[s.k] && i.secrets[s.k].set ? "" : "disabled"}>${b("مسح", "Clear")}</button></div></div>`).join("")}</fieldset>` : "";
    let inner;
    if (k === "supabase") {
      const c = cfg;
      inner = `<p>${b("بيانات الاعتماد مُدارة من المنصة (Supabase) ولا يمكن تعديلها من هنا: مفاتيح قاعدة البيانات والمصادقة والتخزين تُحقن في الدوال كمتغيرات بيئة، والمفتاح العام فقط موجود في المتصفح.", "Credentials are managed by the platform (Supabase) and are not editable here: database, auth and storage keys are injected into functions as environment variables; only the public key lives in the browser.")}</p>
        <dl class="ai-ro"><dt>${b("معرّف المشروع", "Project ref")}</dt><dd class="ai-mask">${esc(c.project_ref || "—")}</dd><dt>${b("عنوان API", "API URL")}</dt><dd class="ai-mask">${esc((window.SUPABASE_CFG && window.SUPABASE_CFG.url) || "—")}</dd><dt>${b("المنطقة", "Region")}</dt><dd>${c.region ? `<span class="ai-mask">${esc(c.region)}</span>` : b("غير متاحة من الخادم", "Not exposed by the server")}</dd><dt>${b("قاعدة البيانات / المصادقة / التخزين", "Database / auth / storage")}</dt><dd>${b("مُدارة", "Managed")}</dd></dl>
        <div class="adm-fa"><button type="button" class="btn btn-gold sm" data-dact="close">${b("إغلاق", "Close")}</button></div>`;
    } else {
      inner = `<p>${d.planned ? b("تكامل مخطّط: تُحفظ الإعدادات غير السرية فقط، ولا تستخدمها أي ميزة بعد.", "Planned integration: only non-secret settings are saved; no feature uses them yet.") : b("تُتحقق القيم على الخادم قبل الحفظ، ويُسجَّل كل تغيير في سجل التدقيق.", "Values are validated on the server before saving, and every change is audited.")}</p>
        ${k === "brevo" ? `<p class="ai-note warn">${b("دالة send-email تستخدم المرسل المحفوظ هنا (إن وُجد) بدلًا من إعداد الخادم، وفحص المنصة يتحقق من المرسل الفعلي نفسه (المحفوظ هنا وإلا إعداد الخادم). تأكد أنه مرسل مفعّل في Brevo ثم شغّل «اختبار الاتصال».", "send-email uses the sender saved here (if any) instead of the server setting, and the health check verifies that same effective sender (the one saved here, otherwise the server setting). Make sure it is an active Brevo sender, then run Test connection.")}</p>` : ""}
        <form class="ai-cfg" novalidate><fieldset><legend>${b("الإعدادات", "Settings")}</legend>${fields.map((f) => fieldHtml(f, cfg[f.k])).join("")}</fieldset><p class="adm-err" role="alert" id="ai-cfg-err"></p>
        <div class="adm-fa"><button type="button" class="btn btn-line sm" data-dact="close">${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm" data-dact="save">${b("حفظ الإعدادات", "Save settings")}</button></div></form>${secHtml}`;
    }
    const collect = () => { const o = {}; fields.forEach((f) => { const v = readField(dlg, f); if (v !== undefined) o[f.k] = v; }); return o; };
    const changes = () => { const o = collect(), ch = {}; Object.keys(o).forEach((x) => { const old = cfg[x] === undefined ? (fields.find((f) => f.k === x).t === "bool" ? false : null) : cfg[x]; if (!same(o[x], old)) ch[x] = o[x]; }); return ch; };
    const pwDirty = () => [...dlg.querySelectorAll("input[type=password]")].some((x) => x.value);
    const guard = async () => { if (saving) return false; if (k === "supabase") return true; if (!Object.keys(changes()).length && !pwDirty()) return true; return confirmDlg(b("تجاهل التغييرات؟", "Discard changes?"), b("لديك تغييرات غير محفوظة في هذه النافذة. ستُفقد عند الإغلاق.", "You have unsaved changes in this dialog. They will be lost."), b("تجاهل وإغلاق", "Discard and close"), true); };
    const dlg = dialog(`<div class="adm-dlgf"><h3>${b("إعدادات ", "Settings: ")}${esc(L(d.name))}</h3>${inner}</div>`, { wide: true, guard });
    const err = dlg.querySelector("#ai-cfg-err");
    const lock = (v) => { saving = v; dlg.querySelectorAll("button,input,select,textarea").forEach((x) => { if (v) { x.dataset.wd = x.disabled ? "1" : ""; x.disabled = true; } else if (x.dataset.wd !== undefined) { x.disabled = x.dataset.wd === "1"; delete x.dataset.wd; } }); };
    dlg.addEventListener("click", async (e) => {
      const t = e.target.closest("button"); if (!t || saving) return;
      if (t.dataset.dact === "close") { e.preventDefault(); return dlg.tryClose("close"); }
      const sa = t.dataset.sact; if (!sa) return; e.preventDefault();
      const name = t.dataset.sk, sdef = secrets.find((s) => s.k === name), inp = dlg.querySelector(`input[data-sk="${name}"]`);
      if (sa === "set") {
        let v = inp.value.trim();
        if (v.length < 8 || v.length > 4096 || /[\u0000- \u007f]/.test(v)) { v = ""; return toast(b("القيمة يجب أن تكون 8 أحرف فأكثر دون مسافات.", "The value must be at least 8 characters, without spaces."), true); }
        inp.value = ""; lock(true);
        try { const j = await edge("integration-secrets", { action: "set", key: k, name, value: v }); v = ""; if (j && j.ok) { const i2 = item(k); i2.secrets = Object.assign({}, i2.secrets, { [name]: { set: true, hint: j.hint || null, updated_at: new Date().toISOString() } }); i2.secret_set = true; i2.secret_hint = j.hint || null; } toast(b("حُفظ السر في الخزنة.", "Secret stored in the vault.")); }
        catch (x) { toast(errText(x), true); }
        finally { v = ""; lock(false); refreshSecRow(name); }
      } else if (sa === "clear") {
        const extra = k === "brevo" ? b(" بعد المسح تعود دالة الإرسال إلى مفتاح متغير بيئة الخادم إن وُجد، وإلا تتوقف رسائل البريد.", " After clearing, send-email falls back to the server env key if any; otherwise emails stop.") : "";
        if (!(await confirmDlg(b("مسح السر؟", "Clear secret?"), esc(L(sdef.l)) + b(" سيُحذف نهائيًا من خزنة الخادم ولا يمكن استعادته؛ ستحتاج لإدخاله من جديد.", " will be permanently deleted from the server vault and cannot be recovered; you will need to enter it again.") + extra, b("مسح نهائي", "Clear permanently"), true))) return;
        lock(true);
        try { await edge("integration-secrets", { action: "clear", key: k, name }); const i2 = item(k); const ns = Object.assign({}, i2.secrets); delete ns[name]; i2.secrets = ns; i2.secret_set = Object.keys(ns).length > 0; toast(b("مُسح السر.", "Secret cleared.")); }
        catch (x) { toast(errText(x), true); }
        finally { lock(false); refreshSecRow(name); }
      }
    });
    function refreshSecRow(name) {
      const i2 = item(k), set = (i2.secrets || {})[name] && i2.secrets[name].set, st = dlg.querySelector(`[data-sstate="${name}"]`);
      if (st) st.innerHTML = secretState(i2, name);
      const sb = dlg.querySelector(`[data-sact="set"][data-sk="${name}"]`), cb = dlg.querySelector(`[data-sact="clear"][data-sk="${name}"]`), inp = dlg.querySelector(`input[data-sk="${name}"]`);
      if (sb) sb.textContent = set ? b("استبدال", "Replace") : b("حفظ", "Save"); if (cb) cb.disabled = !set; if (inp) { inp.value = ""; inp.placeholder = set ? b("أدخل قيمة جديدة للاستبدال", "Enter a new value to replace") : b("أدخل القيمة", "Enter the value"); }
      delete S.events[k]; drawCard(k);
    }
    const form = dlg.querySelector("form.ai-cfg");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault(); if (saving) return; err.textContent = "";
      const ch = changes(); if (!Object.keys(ch).length) { err.textContent = b("لا توجد تغييرات للحفظ.", "No changes to save."); return; }
      for (const f of fields) { if (!(f.k in ch) && !f.req) continue; const v = f.k in ch ? ch[f.k] : cfg[f.k]; const m = k === "mypay" && f.req && v == null ? "" : validate(f, v); if (m) { err.textContent = m; const el = dlg.querySelector(`[data-fk="${f.k}"]`); if (el) el.focus(); return; } }
      lock(true);
      try { const row = await rpc("admin_save_integration_config", { p_key: k, p_config: ch, p_enabled: null }); merge(k, row); Object.keys(cfg).forEach((x) => delete cfg[x]); Object.assign(cfg, (row && row.config) || {}); delete S.events[k]; toast(b("حُفظت الإعدادات.", "Settings saved.")); lock(false); drawCard(k); dlg.close("saved"); }
      catch (x) { lock(false); err.textContent = errText(x); }
    });
  }

  /* ---------- الأحداث ---------- */
  async function onClick(e) {
    const t = e.target.closest("[data-ai]"); if (!t || !host.contains(t) || t.disabled) return;
    const a = t.dataset.ai, k = t.dataset.k;
    if (a === "filter") { S.filter = t.dataset.f; draw(); return; }
    if (a === "reload") { load(); return; }
    if (a === "settings") return settingsDlg(k);
    if (a === "toggle") return toggle(k);
    if (a === "evreload") return loadEvents(k);
    if (a === "test") { if (k === "supabase") return runHealth(k, ["database", "auth", "storage"]); if (k === "brevo") return runHealth(k, ["email"]); if (k === "mypay") return mypayCheck(k); return; }
    if (a === "sendtest") {
      const ld = (item("brevo") || {}).last_details || {};
      if (!(await confirmDlg(b("إرسال رسالة اختبار؟", "Send a test email?"), b("<p>تُرسل رسالة واحدة عبر Brevo إلى <b>عنوان المرسل نفسه فقط</b>", "<p>One email is sent through Brevo <b>only to the sender address itself</b>") + (ld.effective_sender ? ` (<span class="ai-mask">${esc(ld.effective_sender)}</span>)` : "") + b("، ولا تُرسل لأي متعلم. تُستهلك رسالة واحدة من رصيد Brevo.</p>", ", never to a learner. It uses one Brevo credit.</p>"), b("إرسال", "Send")))) return;
      return runHealth("brevo", ["email"], true);
    }
  }
  function onToggle(e) {
    const d = e.target; if (!d.matches || !d.matches("details.ai-ev")) return; const k = d.dataset.k;
    S.open["ev:" + k] = d.open;
    if (d.open && !S.events[k]) loadEvents(k);
    else if (d.open && !d.querySelector('[data-ai="evreload"]')) drawCard(k);
  }
  function onChange(e) { const t = e.target; if (t.dataset && t.dataset.ai === "paykind") { S.open["pay:" + t.dataset.k] = t.checked; loadEvents(t.dataset.k); } }

  /* ---------- الواجهة العامة ---------- */
  function mount(el, c) {
    if (alive) unmount();
    host = el; ctx = c || {}; alive = true;
    injectCss();
    host.addEventListener("click", onClick); host.addEventListener("toggle", onToggle, true); host.addEventListener("change", onChange);
    S.results = {}; S.events = {}; S.busy = {}; S.open = {}; S.filter = "all";
    draw(); load();
  }
  function unmount() {
    if (!host) { alive = false; return; }
    host.removeEventListener("click", onClick); host.removeEventListener("toggle", onToggle, true); host.removeEventListener("change", onChange);
    document.querySelectorAll("dialog.ai-dlg").forEach((d) => { try { d.querySelectorAll("input[type=password]").forEach((i) => (i.value = "")); d.close(); } catch (z) { d.remove(); } });
    host.innerHTML = ""; host = null; alive = false; S.list = []; S.results = {}; S.events = {}; S.stats = null;
  }
  window.AdminIntegrations = { mount, unmount };
})();
