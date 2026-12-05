/* حماية محتوى الدروس: منع النسخ/التحديد/القائمة السياقية/الطباعة، علامة مائية ديناميكية، تنبيه أمني مركزي، وتسجيل الأحداث في Supabase.
   حدود تقنية (لا ندّعي غير ذلك): المتصفحات لا تكشف لقطات الشاشة عمومًا؛ نرصد فقط ما يُعلنه النظام (مفتاح PrintScreen على ويندوز، اختصارات لقطة ماك)
   ولا يمكن رصد لقطات الجوال أو التسجيل الخارجي أو التصوير بكاميرا. الحماية هنا رادعة وتوثّق المحاولات ولا تمنع المصمّم المصمّم على النسخ.
   لا تُطبَّق على: المديرين، الاختبارات (لتجنب التعارض مع Safe Exam Browser)، الحقول القابلة للتحرير، نماذج الدخول والتسجيل.
   الإعدادات من الخادم (content_protection_config) والكتابة عبر log_security_event فقط (الخادم يحدّد الحدود والتكرار). */
(function () {
  "use strict";
  const CFG_TTL = 10 * 60 * 1000;
  let cfg = null, cfgAt = 0, cfgUid = null, cfgP = null, ctx = null, wm = null, wmObs = null, wmTimer = null, wmKey = "", bound = false, warnEl = null, warnTimer = null, warnPrev = null;
  const last = {}, SENT = [];
  const C = () => window.CLOUD;
  const lang = () => (window.HOME && window.HOME.lang && window.HOME.lang() === "en" ? "en" : "ar");
  const DEF = { enabled: true, copy_protection: true, watermark: true, capture_detection: true, blur_on_leave: false, logging: true, log_events: {}, warn_seconds: 6,
    title_ar: "تنبيه أمني", title_en: "Security alert",
    message_ar: "تم رصد محاولة لنسخ أو التقاط محتوى المنصة. هذا المحتوى محمي بحقوق الملكية الفكرية. يرجى الالتزام بشروط الاستخدام.",
    message_en: "An attempt to copy or capture the platform content was detected. This content is protected by intellectual property rights. Please comply with the terms of use." };
  const EVKEY = { copy_attempt: "copy", select_attempt: "select", contextmenu_attempt: "contextmenu", screen_capture: "capture", print_attempt: "print" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- الإعدادات ---------- */
  async function loadCfg() {
    const c = C(); if (!c || !c.enabled || !c.client || !c.user) return null;
    if (cfg && cfgUid === c.user.id && Date.now() - cfgAt < CFG_TTL) return cfg;
    if (cfgP) return cfgP;
    cfgP = (async () => {
      let next = null;
      try { const { data, error } = await c.client.rpc("content_protection_config"); if (!error && data && typeof data === "object") next = Object.assign({}, DEF, data); } catch (e) { /* نستخدم الافتراضي */ }
      /* تعذّر الجلب: الحماية تعمل بالإعدادات الافتراضية (الأكثر تحفظًا) والتسجيل يحدده الخادم */
      cfg = next || Object.assign({}, DEF, cfg || {}); cfgAt = Date.now(); cfgUid = c.user.id; cfgP = null; return cfg;
    })();
    return cfgP;
  }
  const isAdmin = () => { const c = C(); return !!(c && c.isAdmin && c.isAdmin()); };
  const editable = (el) => { while (el && el.nodeType === 1) { const t = el.tagName; if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || el.isContentEditable) return true; el = el.parentElement; } return false; };
  const inProt = (n) => { const el = n && n.nodeType === 3 ? n.parentElement : n; return !!(ctx && ctx.el.isConnected && el && el.closest && el.closest("[data-prot]")) && !editable(el); };
  const selInProt = () => { try { const s = window.getSelection(); return !!(s && !s.isCollapsed && (inProt(s.anchorNode) || inProt(s.focusNode))); } catch (e) { return false; } };

  /* ---------- التنبيه المركزي (نافذة واحدة فقط) ---------- */
  function warn() {
    if (!cfg || warnEl) return; /* لا تتراكم تنبيهات */
    const ar = lang() === "ar", secs = Math.max(2, Math.min(60, +cfg.warn_seconds || 6));
    const el = document.createElement("div");
    el.className = "prot-warn"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "prot-w-t"); el.setAttribute("aria-describedby", "prot-w-m");
    el.dir = ar ? "rtl" : "ltr"; el.lang = ar ? "ar" : "en";
    el.innerHTML = `<div class="prot-warn-box"><span class="prot-warn-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16.2v.1"/></svg></span>
      <h2 id="prot-w-t">${esc(ar ? cfg.title_ar : cfg.title_en)}</h2><p id="prot-w-m">${esc(ar ? cfg.message_ar : cfg.message_en)}</p>
      <div class="prot-warn-bar" aria-hidden="true"><i style="animation-duration:${secs}s"></i></div><button type="button" class="btn prot-warn-ok">${ar ? "حسنًا" : "OK"}</button></div>`;
    warnPrev = document.activeElement;
    document.body.appendChild(el); warnEl = el;
    const v = document.getElementById("view"); if (v) v.setAttribute("inert", "");
    const ok = el.querySelector(".prot-warn-ok"); ok.addEventListener("click", closeWarn); ok.focus({ preventScroll: true });
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") closeWarn(); else if (e.key === "Tab") { e.preventDefault(); ok.focus(); } });
    warnTimer = setTimeout(closeWarn, secs * 1000);
  }
  function closeWarn() {
    clearTimeout(warnTimer); warnTimer = null;
    if (warnEl) { warnEl.remove(); warnEl = null; }
    const v = document.getElementById("view"); if (v) v.removeAttribute("inert");
    try { if (warnPrev && warnPrev.isConnected) warnPrev.focus({ preventScroll: true }); } catch (e) { /* ignore */ } warnPrev = null;
  }

  /* ---------- تسجيل الحدث (الخادم يقرر الحدود والتكرار) ---------- */
  function log(type, meta) {
    try {
      const c = C(); if (!c || !c.enabled || !c.client || !c.user || !cfg || !cfg.logging || !ctx) return;
      if (cfg.log_events && cfg.log_events[EVKEY[type]] === false) return;
      const now = Date.now(); while (SENT.length && now - SENT[0] > 60000) SENT.shift(); if (SENT.length >= 15) return; SENT.push(now);
      c.client.rpc("log_security_event", { p_type: type, p_course: ctx.course || null, p_lesson: ctx.lesson == null ? null : +ctx.lesson, p_meta: meta || {}, p_route: (location.hash || "").slice(0, 120) }).then(() => {}, () => {});
    } catch (e) { /* لا يُكسر أي شيء */ }
  }
  /* حدث محظور: تسجيل (مع تهدئة محلية) + تنبيه اختياري */
  function hit(type, meta, withWarn) {
    if (!ctx) return;
    const now = Date.now(), gap = type === "select_attempt" ? 15000 : 1500;
    if (last[type] && now - last[type] < gap) return; last[type] = now;
    log(type, meta);
    if (withWarn) warn();
  }

  /* ---------- مستمعو المستند (يُربطون مرة واحدة فقط) ---------- */
  function bind() {
    if (bound) return; bound = true;
    const on = (t, f, o) => document.addEventListener(t, f, o || true);
    const copyOn = () => !!(ctx && ctx.el.isConnected && cfg && cfg.enabled && cfg.copy_protection);
    on("copy", (e) => { if (!copyOn() || !(selInProt() || inProt(e.target))) return; e.preventDefault(); try { e.clipboardData && e.clipboardData.setData("text/plain", ""); } catch (z) { /* ignore */ } hit("copy_attempt", { via: "copy_event", surface: "lesson" }, true); });
    on("cut", (e) => { if (!copyOn() || !(selInProt() || inProt(e.target))) return; e.preventDefault(); hit("copy_attempt", { via: "cut_event", surface: "lesson" }, true); });
    on("contextmenu", (e) => { if (!copyOn() || !inProt(e.target)) return; e.preventDefault(); hit("contextmenu_attempt", { surface: "lesson", touch: e.pointerType === "touch" }, true); });
    on("selectstart", (e) => { if (!copyOn() || !inProt(e.target)) return; e.preventDefault(); hit("select_attempt", { surface: "lesson" }, false); });
    on("dragstart", (e) => { if (copyOn() && inProt(e.target)) e.preventDefault(); });
    on("keydown", (e) => {
      if (!ctx || !ctx.el.isConnected || !cfg || !cfg.enabled || editable(e.target)) return;
      const mod = e.ctrlKey || e.metaKey, k = (e.key || "").toLowerCase();
      if (cfg.copy_protection && mod && !e.altKey) {
        if ((k === "c" || k === "x") && selInProt()) { e.preventDefault(); hit("copy_attempt", { via: "shortcut", key: k, surface: "lesson" }, true); }
        else if (k === "a" && inProt(document.activeElement && document.activeElement !== document.body ? document.activeElement : ctx.el)) { e.preventDefault(); hit("select_attempt", { via: "shortcut", key: "a", surface: "lesson" }, false); }
        else if (k === "p") { e.preventDefault(); hit("print_attempt", { via: "shortcut", surface: "lesson" }, true); }
      }
      /* لقطة شاشة ماك (Cmd+Shift+3/4/5): تُرصد إن وصلت الأحداث للصفحة؛ النظام قد يبتلعها */
      if (cfg.capture_detection && e.metaKey && e.shiftKey && ["3", "4", "5"].includes(e.key)) hit("screen_capture", { via: "mac_shortcut", key: e.key }, true);
    });
    on("keyup", (e) => {
      if (!ctx || !ctx.el.isConnected || !cfg || !cfg.enabled || !cfg.capture_detection) return;
      if (e.key === "PrintScreen" || e.code === "PrintScreen") {
        hit("screen_capture", { via: "printscreen" }, true);
        /* إفراغ الحافظة حيث يسمح المتصفح (لا يطلب إذنًا؛ قد يُرفض ولا بأس) */
        try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(" ").catch(() => {}); } catch (z) { /* ignore */ }
      }
    });
    window.addEventListener("beforeprint", () => { if (copyOn() || (ctx && cfg && cfg.enabled)) hit("print_attempt", { via: "beforeprint", surface: "lesson" }, false); });
    /* إخفاء المحتوى عند مغادرة النافذة (اختياري): يغطي أدوات اللقطة التي تسحب التركيز */
    const hideOn = () => { if (ctx && ctx.el.isConnected && cfg && cfg.enabled && cfg.blur_on_leave) ctx.el.classList.add("prot-hide"); };
    const hideOff = () => { if (ctx) ctx.el.classList.remove("prot-hide"); };
    document.addEventListener("visibilitychange", () => (document.hidden ? hideOn() : hideOff()));
    window.addEventListener("blur", hideOn); window.addEventListener("focus", hideOff);
    window.addEventListener("hashchange", () => { if (ctx && !/^#\/lesson\//.test(location.hash || "")) unmount(); });
  }

  /* ---------- العلامة المائية ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  function wmLines() {
    const c = C(), pr = (c && c.profile) || {}, md = (c && c.user && c.user.user_metadata) || {}, nm = String(pr.full_name || md.full_name || "").trim().replace(/\s+/g, " ").slice(0, 30);
    const id = String((c && c.user && c.user.id) || "").replace(/-/g, "").slice(0, 8).toUpperCase(), d = new Date();
    return [(nm || (lang() === "ar" ? "متدرب" : "Trainee")) + " · ID " + id, "Ahmed Aldeib · " + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes())];
  }
  const xml = (s) => s.replace(/[&<>"']/g, (c2) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c2]));
  function wmStyle(el) {
    const L = wmLines(), key = L.join("|");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="230"><g transform="rotate(-24 190 115)" font-family="Arial,Helvetica,sans-serif" font-size="14" fill="#64748b" fill-opacity="0.16" text-anchor="middle"><text x="190" y="108" direction="ltr" unicode-bidi="plaintext">${xml(L[0])}</text><text x="190" y="130" direction="ltr">${xml(L[1])}</text></g></svg>`;
    const css = { position: "fixed", inset: "0", "z-index": "9000", "pointer-events": "none", "user-select": "none", display: "block", visibility: "visible", opacity: "1", "background-image": 'url("data:image/svg+xml;utf8,' + encodeURIComponent(svg) + '")', "background-repeat": "repeat", "mix-blend-mode": "normal", transform: "none", filter: "none", width: "auto", height: "auto" };
    Object.keys(css).forEach((p) => el.style.setProperty(p, css[p], "important"));
    wmKey = key;
  }
  function ensureWm() {
    if (!ctx || !cfg || !cfg.enabled || !cfg.watermark) return;
    if (!wm) { wm = document.createElement("div"); wm.className = "prot-wm"; wm.setAttribute("aria-hidden", "true"); wm.setAttribute("role", "presentation"); }
    if (!wm.isConnected) document.body.appendChild(wm);
    const L = wmLines().join("|"); if (L !== wmKey || !wm.style.getPropertyValue("background-image") || wm.style.getPropertyValue("display") !== "block" || wm.style.getPropertyValue("opacity") !== "1") wmStyle(wm);
    if (!wmObs) {
      /* إن أُزيلت العلامة أو عُدّلت أنماطها تُعاد فورًا (الحماية من الإخفاء العادي؛ لا تمنع أدوات المطوّر المتقدمة) */
      wmObs = new MutationObserver(() => { if (wm && !wm.isConnected || (wm && wm.getAttribute("style") && wmKey && !/display:\s*block/.test(wm.getAttribute("style")))) ensureWm(); });
      wmObs.observe(document.body, { childList: true }); wmObs.observe(wm, { attributes: true });
    }
    if (!wmTimer) wmTimer = setInterval(ensureWm, 5000);
  }
  function dropWm() { if (wmObs) { wmObs.disconnect(); wmObs = null; } clearInterval(wmTimer); wmTimer = null; if (wm) { wm.remove(); wm = null; } wmKey = ""; }

  /* ---------- الربط بصفحة الدرس ---------- */
  async function mount(el, info) {
    unmount();
    if (!el) return;
    const c = C(); if (!c || !c.enabled || !c.user) return;
    try { if (!c.profile && c.loadProfile) await c.loadProfile(); } catch (e) { /* ignore */ }
    const conf = await loadCfg();
    if (!el.isConnected || !conf || !conf.enabled || (isAdmin() && !conf.apply_to_admins)) return;
    ctx = { el, course: info && info.course, lesson: info && info.lesson };
    el.setAttribute("data-prot", "1");
    if (conf.copy_protection) el.classList.add("prot-on");
    bind(); ensureWm();
  }
  function unmount() {
    closeWarn();
    if (ctx && ctx.el) { ctx.el.removeAttribute("data-prot"); ctx.el.classList.remove("prot-on", "prot-hide"); }
    ctx = null; dropWm();
  }
  window.PROT = { mount, unmount, config: loadCfg, _test: { warn: () => { if (!cfg) cfg = Object.assign({}, DEF); warn(); }, get ctx() { return ctx; }, setCfg: (c) => { cfg = Object.assign({}, DEF, c); cfgAt = Date.now(); cfgUid = "test"; }, hit, wmLines, ensureWm } };
})();
