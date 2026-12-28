/* طبقة Supabase: تعمل فقط إذا وُجد url وanonKey. بدونها يبقى الموقع محليًا كما هو. */
(function () {
  "use strict";
  const cfg = window.SUPABASE_CFG || {};
  const C = { enabled: !!(cfg.url && cfg.anonKey), client: null, user: null, ready: Promise.resolve() };
  if (C.enabled) {
    C.ready = new Promise((res) => {
      const s = document.createElement("script");
      /* نسخة مثبّتة + Subresource Integrity: إن تغيّر الملف على الـCDN يرفض المتصفح تشغيله.
         عند الترقية: نزّل الملف الجديد بالضبط واحسب sha384 (openssl dgst -sha384 -binary | openssl base64 -A) */
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
      s.integrity = "sha384-GFr3yTh5lJznCbZfpTtXnwboFsxqtTQoeTZCRHhE0579KrRmlCzen5AA8ohaB5ug";
      s.crossOrigin = "anonymous";
      s.onerror = () => { C.enabled = false; res(); };
      s.onload = () => {
        C.client = window.supabase.createClient(cfg.url, cfg.anonKey);
        C.client.auth.getSession().then(({ data }) => { C.user = (data.session && data.session.user) || null; C._tok = (data.session && data.session.access_token) || null; res(); });
        C.client.auth.onAuthStateChange((_e, sess) => { C.user = (sess && sess.user) || null; C._tok = (sess && sess.access_token) || null; if (_e === "SIGNED_IN" && sess) { let p = ""; try { p = sessionStorage.getItem("oauth_pending") || ""; sessionStorage.removeItem("oauth_pending"); } catch (e) {} if (p) setTimeout(async () => { C.logEvent("login", { method: "google" }, sess.access_token); await C.endOtherSessions(); if (window.LMS && LMS.afterAuth) LMS.afterAuth(sess.user); }, 0); } if (_e === "PASSWORD_RECOVERY") { C.recovery = true; setTimeout(() => { location.hash = "#/reset"; }, 0); } });
      };
      document.head.appendChild(s);
    });
  }
  /* captchaToken (Cloudflare Turnstile، js/turnstile.js) اختياري: يُرسل فقط إن وُجد؛ مطلوب حين تُفعَّل حماية CAPTCHA في Supabase Auth */
  const cap = (t) => (t ? { captchaToken: t } : {});
  /* سجل التدقيق: أحداث الدخول/الخروج/كلمة المرور تُرسل إلى log_client_event «أطلق وانسَ» (fetch keepalive بالرمز الحالي):
     لا انتظار، لا تأثير على الدخول عند الفشل، وحد محلي 18/دقيقة تحت حد الخادم 20/دقيقة. يحتاج جلسة (الخادم يرفض الزائر). */
  const LOGW = [];
  C.logEvent = (action, details, token) => {
    try {
      const tok = token || C._tok; if (!C.enabled || !tok) return;
      const now = Date.now(); while (LOGW.length && now - LOGW[0] > 60000) LOGW.shift(); if (LOGW.length >= 18) return; LOGW.push(now);
      fetch(cfg.url + "/rest/v1/rpc/log_client_event", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify({ p_action: action, p_section: "auth", p_details: details || null }) }).catch(() => {});
    } catch (e) { /* لا يُكسر أي شيء */ }
  };
  C.signUp = (email, password, name, phone, country, city, captchaToken) => C.client.auth.signUp({ email, password, options: { data: { full_name: name, phone: phone || "", country: country || "", city: city || "" }, ...cap(captchaToken) } });
  /* الدخول بحساب Google (OAuth): يتطلب تفعيل مزوّد Google في Supabase Auth. العودة بعد الدخول تُعالَج في onAuthStateChange. */
  C.signInGoogle = () => { try { sessionStorage.setItem("oauth_pending", "1"); } catch (e) {} return C.client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } }); };
  C.signIn = (email, password, captchaToken) => C.client.auth.signInWithPassword({ email, password, options: cap(captchaToken) }).then((r) => { try { const t = r && !r.error && r.data && r.data.session && r.data.session.access_token; if (t) C.logEvent("login", { method: "password" }, t); } catch (e) {} return r && !r.error && r.data && r.data.session ? C.endOtherSessions().then(() => r) : r; });
  /* منظّف HTML بقائمة سماح (tags/attributes/URL schemes)؛ ما عداها يُحذف أو يُفكّ غلافه */
  const OK_TAGS = new Set("p br b strong i em u s del h1 h2 h3 h4 h5 h6 ul ol li blockquote a img table thead tbody tfoot tr th td div span code pre hr small sub sup figure figcaption".split(" "));
  const DROP_TAGS = new Set("script style iframe object embed link meta form base svg math template noscript frame frameset applet".split(" "));
  const OK_ATTR = new Set(["href", "src", "alt", "title", "class", "dir", "lang", "colspan", "rowspan", "target", "rel", "width", "height"]);
  const safeUrl = (v, img) => { const u = String(v).replace(/[^\x21-\x7e]/g, ""); if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return /^https?:/i.test(u) || (!img && /^mailto:/i.test(u)); return true; };
  C.cleanHtml = (html) => {
    const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html");
    const walk = (node) => {
      [...node.childNodes].forEach((ch) => {
        if (ch.nodeType === 8) { ch.remove(); return; }
        if (ch.nodeType !== 1) return;
        const t = ch.tagName.toLowerCase();
        if (DROP_TAGS.has(t)) { ch.remove(); return; }
        walk(ch);
        if (!OK_TAGS.has(t)) { ch.replaceWith(...ch.childNodes); return; }
        [...ch.attributes].forEach((a) => {
          const n = a.name.toLowerCase();
          if (!OK_ATTR.has(n) || ((n === "href" || n === "src") && !safeUrl(a.value, t === "img"))) ch.removeAttribute(a.name);
        });
        if (t === "a" && ch.getAttribute("target")) ch.setAttribute("rel", "noopener noreferrer");
      });
    };
    walk(doc.body);
    return doc.body.innerHTML;
  };
  /* مدة الدرس: الثواني الدقيقة إن وُجدت ووافقت الدقائق المسجلة، وإلا الدقائق */
  window.DUR = (() => {
    const N = (n) => Number(n || 0).toLocaleString("en-US"), p = (n) => String(n).padStart(2, "0");
    const secsOf = (l) => (l && +l.secs > 0 && Math.max(1, Math.round(l.secs / 60)) === +l.mins ? +l.secs : 0);
    /* ما يدخل في الإجماليات؛ الدرس بلا فيديو مدته صفر */
    const lenOf = (l) => secsOf(l) || (+l.mins || 0) * 60;
    /* «1 دقيقة و50 ثانية» (أو 1 min 50 s) */
    const words = (s, unit) => { const m = Math.floor(s / 60), x = s % 60, en = unit === "min"; return [m ? N(m) + (en ? " min" : " دقيقة") : "", x ? N(x) + (en ? " s" : " ثانية") : ""].filter(Boolean).join(en ? " " : " و"); };
    const text = (l, unit) => secsOf(l) ? words(secsOf(l), unit) : +l.mins > 0 ? N(l.mins) + " " + unit : ""; /* مدة صفر لا تُعرض */
    const find = (cid, idx) => { const c = (window.COURSES || []).find((x) => x.id === cid); return c && c.lessons.find((l) => l.idx === idx); };
    /* «2 ساعة و57 دقيقة» (أو 2 h 57 min): إجمالي الوحدة بالساعات والدقائق */
    const hm = (s, unit) => { const m = Math.round(s / 60), h = Math.floor(m / 60), r = m % 60, en = unit === "min"; return [h ? N(h) + (en ? " h" : " ساعة") : "", r || !h ? N(r) + (en ? " min" : " دقيقة") : ""].filter(Boolean).join(en ? " " : " و"); };
    /* إجمالي الوحدة: بلا ملفات ولا عناوين الأقسام */
    const total = (ls, unit) => { const t = (ls || []).filter((l) => l.type !== "file" && (!l.group || secsOf(l))), s = t.reduce((a, l) => a + lenOf(l), 0); return !s ? "" : hm(s, unit); };
    const course = (cid) => (window.COURSES || []).find((x) => x.id === cid);
    return { secsOf, lenOf, words, hm, text, find, course, total, exact: (ls) => (ls || []).some(secsOf) };
  })();
  C.videoEmbed = (url) => {
    const u = String(url || ""), esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    if (window.YTU && /youtu/i.test(u)) return YTU.html(u);
    let m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return '<div class="vid"><iframe src="https://player.vimeo.com/video/' + m[1] + '" title="video" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    return /^https?:\/\//.test(u) ? '<p><a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">▶ فتح الفيديو</a></p>' : "";
  };
  C.clearContent = () => (window.COURSES || []).forEach((c) => { c.lessons.forEach((l) => { delete l.html; delete l.video_url; delete l.link_url; }); c.quiz = c.quiz.map(() => ({})); c._loaded = false; });
  /* استعادة كلمة المرور: رابط يصل بالبريد ثم نموذج كلمة مرور جديدة (#/reset) */
  C.resetPassword = (email, captchaToken) => C.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/", ...cap(captchaToken) }).then((r) => { try { if (r && !r.error && C._tok) C.logEvent("password_reset_request", { target: C.user && C.user.email && String(C.user.email).toLowerCase() === String(email || "").trim().toLowerCase() ? "self" : "other_user" }); } catch (e) {} return r; });
  C.setNewPassword = (pw) => C.client.auth.updateUser({ password: pw, data: { must_change_password: false } }).then((r) => { try { if (r && !r.error) C.logEvent("password_change", { via: C.recovery ? "recovery_link" : "account" }); } catch (e) {} /* تغيير كلمة المرور يُنهي الجلسات الأخرى دائمًا: بلا استثناء للمدير أو لاختبار جارٍ */
    return r && !r.error ? C.client.auth.signOut({ scope: "others" }).catch(() => {}).then(() => r) : r; });
  /* جلسة واحدة لكل حساب متدرب: الدخول الجديد يلغي الجلسات الأخرى. المدير مستثنى، ولا تُلغى أثناء اختبار جارٍ. */
  C.endOtherSessions = async () => {
    try {
      const p = await C.loadProfile();
      if (!p || p.role === "admin") return; /* دور غير معروف: لا نلغي شيئًا */
      const x = await C.client.rpc("has_running_exam");
      if (x && x.data === true) return;
      await C.client.auth.signOut({ scope: "others" });
    } catch (e) { /* لا يُعطّل الدخول */ }
  };
  /* الجهاز القديم: يسأل الخادم هل جلسته ما زالت قائمة (أخطاء الشبكة لا تُخرج أحدًا) */
  let checking = false;
  C.checkSession = async () => {
    if (!C.client || !C.user || checking) return;
    checking = true;
    try {
      const { error } = await C.client.auth.getUser();
      if (error && /session_not_found|session.*(does not exist|missing)/i.test(String(error.code || "") + " " + String(error.message || ""))) {
        C.clearContent();
        try { await C.client.auth.signOut({ scope: "local" }); } catch (e) {}
        try { localStorage.removeItem(C.client.auth.storageKey); sessionStorage.setItem("kicked", "1"); } catch (e) {}
        C.user = null;
        if (window.LMS && LMS.kicked) LMS.kicked();
      }
    } catch (e) { /* ignore */ } finally { checking = false; }
  };
  setInterval(() => { if (!document.hidden) C.checkSession(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) C.checkSession(); });
  C.ready.then(() => {
    C.checkSession();
    let k = ""; try { k = sessionStorage.getItem("kicked") || ""; sessionStorage.removeItem("kicked"); } catch (e) {}
    if (!k) return;
    const n = document.createElement("div"); n.setAttribute("role", "alert"); n.className = "kick-note";
    n.textContent = "تم تسجيل الدخول إلى حسابك من جهاز آخر، فخرج هذا الجهاز. الحساب يعمل على جهاز واحد في الوقت نفسه. ✕";
    n.onclick = () => n.remove();
    document.body.appendChild(n);
  });
  C.signOut = (scope) => { C.clearContent(); C.logEvent("logout"); /* الرمز يُلتقط قبل الخروج */ return C.client.auth.signOut(scope ? { scope } : undefined); };
  /* نص الدروس والأسئلة يُجلب من Supabase ولا يصل إلا لمن تسمح له سياسة RLS (مشترك أو مدير) */
  C.hasContent = (cid) => { const c = (window.COURSES || []).find((x) => x.id === cid); return !!(c && c._loaded); };
  C.loadContent = async (cid) => {
    const c = (window.COURSES || []).find((x) => x.id === cid); if (!c) return false;
    if (c._loaded) return true;
    if (!C.enabled || !C.client || !C.user) return false;
    /* اختبارات الوحدات أُزيلت من تجربة المتدرب: لا تُجلب أسئلتها ولا إجاباتها */
    const l = await C.client.from("lesson_content").select("lesson_idx,html,video_url,link_url").eq("course_id", cid);
    if (l.error || !l.data) return false;
    if (c.lessons.length && !l.data.length) return false; /* لا صلاحية */
    c.lessons.forEach((x) => { const r = l.data.find((y) => y.lesson_idx === x.idx); x.html = r ? C.cleanHtml(r.html) : ""; x.video_url = r ? r.video_url : ""; x.link_url = r ? r.link_url : ""; });
    c.quiz = [];
    c._loaded = true; return true;
  };
  /* ملفات الدروس: حاوية تخزين خاصة (lesson-files). القائمة تخضع لنفس صلاحية نص الدرس (RLS)،
     والتنزيل عبر رابط موقّع مؤقت (ساعة) يُطلب عند الضغط فقط — لا روابط عامة. */
  C.FILE_BUCKET = "lesson-files";
  C.FILE_MAX = 100 * 1024 * 1024;
  C.FILE_TYPES = { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv", txt: "text/plain", zip: "application/zip", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
  C.fileExt = (name) => { const m = String(name || "").toLowerCase().match(/\.([a-z0-9]{1,5})$/); return m ? m[1] : ""; };
  C.fileTag = (name, mime) => { const e = C.fileExt(name); if (e) return e === "jpeg" ? "JPG" : e.toUpperCase(); const k = Object.keys(C.FILE_TYPES).find((x) => C.FILE_TYPES[x] === mime); return k ? k.toUpperCase() : "FILE"; };
  C.fileKind = (name, mime) => { const e = C.fileExt(name) || (Object.keys(C.FILE_TYPES).find((x) => C.FILE_TYPES[x] === mime) || ""); return /^(pdf)$/.test(e) ? "pdf" : /^(docx?|txt)$/.test(e) ? "doc" : /^(pptx?)$/.test(e) ? "ppt" : /^(xlsx?|csv)$/.test(e) ? "xls" : /^(png|jpe?g|webp)$/.test(e) ? "img" : /^zip$/.test(e) ? "zip" : "other"; };
  C.fmtSize = (n, ar) => { n = Number(n) || 0; const u = ar === false ? ["B", "KB", "MB"] : ["بايت", "ك.ب", "م.ب"]; if (n < 1024) return n + " " + u[0]; if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " " + u[1]; return (n / 1048576).toFixed(1) + " " + u[2]; };
  C.lessonFiles = async (unit, idx) => {
    if (!C.enabled || !C.client || !C.user) return [];
    const { data, error } = await C.client.from("lesson_files").select("id,file_name,mime_type,size_bytes,storage_path,sort_order,source").eq("unit", unit).eq("lesson_idx", idx).order("sort_order").order("created_at");
    return error || !data ? [] : data;
  };
  C.fileUrl = async (path, name) => {
    const { data, error } = await C.client.storage.from(C.FILE_BUCKET).createSignedUrl(path, 3600, { download: name || true });
    if (error || !data) throw error || new Error("sign failed");
    return data.signedUrl;
  };
  /* تسليم الملفات المركزي: كل ملفات PDF (ومصادر التخزين غير Supabase) تُجلب عبر خدمة pdf-deliver التي تتحقق من الصلاحية
     وتختم PDF بالبريد على الخادم؛ لا يُسلَّم الأصل أبدًا إن كانت العلامة إلزامية. المتصفح يتلقى النسخة الجاهزة فقط. */
  const DLMSG = { unsupported_file: "هذا الملف ليس PDF، تعذّر عرضه.", file_not_found: "الملف غير متوفر.", forbidden: "لا تملك صلاحية هذا الملف.", unauthenticated: "انتهت الجلسة، سجّل الدخول من جديد.", busy: "الخدمة مشغولة الآن، حاول بعد لحظات.", rate_limited: "طلبات كثيرة، انتظر دقيقة ثم حاول.", duplicate_request: "الملف قيد التحضير بالفعل، انتظر لحظات.", file_too_large: "الملف أكبر من الحد المسموح.", timeout: "استغرق التحضير وقتًا طويلًا، حاول مجددًا.", watermark_failed: "تعذّر تجهيز نسخة محمية من الملف. تواصل مع الدعم.", drive_auth_failed: "تعذّر الوصول إلى مصدر الملف (Google Drive). أبلغ الإدارة.", drive_access_denied: "الملف غير مشارك مع حساب الخدمة. أبلغ الإدارة.", drive_not_configured: "مصدر الملف غير مُعدّ بعد. أبلغ الإدارة.", file_not_found: "الملف غير موجود في مصدره. أبلغ الإدارة." };
  C.deliverBytes = async (f, raw) => {
    const cfg = window.SUPABASE_CFG || {}, { data } = await C.client.auth.getSession(), tok = data && data.session && data.session.access_token;
    if (!tok) throw new Error(DLMSG.unauthenticated);
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 60000);
    let res; try { res = await fetch(cfg.url + "/functions/v1/pdf-deliver", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(f.lesson ? { lesson: f.lesson } : raw ? { file_id: f.id, raw: true } : { file_id: f.id }) }); } catch (e) { clearTimeout(tm); throw new Error(DLMSG.timeout); }
    clearTimeout(tm);
    if (!res.ok) { let j = {}; try { j = await res.json(); } catch (e) {} throw new Error(DLMSG[j.code] || "تعذّر تنزيل الملف، حاول مجددًا."); }
    return res.blob();
  };
  C.deliverFile = async (f) => {
    const blob = await C.deliverBytes(f), u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.rel = "noopener"; a.setAttribute("download", f.file_name || "file"); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    return true;
  };
  /* الدورات (البرامج) والمنهج تُدار من لوحة الإدارة وتُقرأ هنا؛ المنشور فقط يظهر للزوار */
  /* عناوين الوحدات والدروس بالإنجليزية (جدول title_translations، مفتاحه العنوان العربي). TT تعرض الإنجليزية عند اختيارها وإلا العنوان كما هو. */
  const titleKey = (t) => String(t || "").replace(/\u0640/g, "").replace(/\s+/g, " ").trim();
  let TITLES = {};
  window.TT = (t) => ((window.HOME && window.HOME.lang() === "en" && TITLES[titleKey(t)]) || t);
  window.TT.get = (t) => TITLES[titleKey(t)] || "";
  window.TT.save = async (ar, en) => {
    const k = titleKey(ar), v = String(en || "").trim(); if (!k || (TITLES[k] || "") === v) return;
    const q = C.client.from("title_translations");
    const { error } = v ? await q.upsert({ ar: k, en: v }) : await q.delete().eq("ar", k);
    if (error) throw error;
    if (v) TITLES[k] = v; else delete TITLES[k];
  };
  C.loadTitles = async () => {
    const { data } = await C.client.from("title_translations").select("ar,en").limit(5000);
    if (data) TITLES = Object.fromEntries(data.map((r) => [r.ar, r.en]));
  };
  C.loadCatalog = async () => {
    if (!C.enabled || !C.client) return false;
    const db = C.client;
    await C.loadTitles().catch(() => {});
    const [cs, u, o, pc, qc, ps, cx, ca] = await Promise.all([
      /* أعداد بطاقة الدورة؛ غيابها لا يعطّل الكتالوج */
      db.from("courses").select("*"), db.from("course_units").select("*").order("sort"), db.from("lesson_outline").select("*").order("sort"),
      db.from("program_courses").select("program_id,course_id,sort").order("sort"), db.rpc("quiz_counts"), db.rpc("program_public_stats"), db.rpc("course_card_stats"), db.rpc("course_public_assistants")
    ]);
    if (cs.error || u.error || o.error || pc.error || !cs.data || !cs.data.length) return false;
    const pub = cs.data.filter((c) => c.status === "published"), pubIds = new Set(pub.map((c) => c.id));
    const linked = pc.data.filter((x) => pubIds.has(x.program_id)), unitIds = new Set(linked.map((x) => x.course_id));
    const pst = {}; ((ps && ps.data) || []).forEach((r) => (pst[r.program_id] = { cards: Number(r.flashcards), questions: Number(r.questions) }));
    const cst = {}; ((cx && cx.data) || []).forEach((r) => (cst[r.program_id] = { questions: Number(r.questions), flashcards: Number(r.flashcards), files: Number(r.files), mindmaps: Number(r.mindmaps) }));
    const qn = {}; (qc.data || []).forEach((r) => (qn[r.course_id] = Number(r.n)));
    const units = u.data.filter((r) => unitIds.has(r.course_id) && !r.hidden).map((r) => ({
      id: r.course_id, title: r.title, level: r.level, hours: Number(r.hours), color: r.color, summary: r.summary, outcomes: r.outcomes || [],
      passScore: r.pass_score || null, shuffle: !!r.shuffle, _loaded: false,
      lessons: o.data.filter((x) => x.course_id === r.course_id && x.status === "published" && !x.hidden).map((x) => ({ idx: x.lesson_idx, title: x.title, mins: x.mins, secs: x.secs || 0, type: x.lesson_type, required: x.required, lvl: x.lvl || 0, pages: x.pages || 0 })),
      quiz: []
    }));
    units.forEach((u) => u.lessons.forEach((l, i) => { l.group = l.lvl === 0 && !!u.lessons[i + 1] && u.lessons[i + 1].lvl === 1; }));
    const have = new Set(units.map((x) => x.id));
    const old = window.COURSES || []; old.splice(0, old.length, ...units);
    const prog = window.PROGRAMS || [], order = prog.map((p) => p.id);
    const progs = pub.map((c) => ({
      id: c.id, code: c.code || c.title_ar, art: c.art || "roadmap", badge: c.badge || "", cover: c.cover_url || "", soon: !!c.coming_soon, track: c.category, level: c.level,
      hours: Number(c.hours), instructor: c.instructor, regOpen: c.reg_open, meta: c.meta || {}, stats: pst[c.id] || null, cardStats: cst[c.id] || null, aiTutor: ((ca && ca.data) || []).filter((r) => r.program_id === c.id).map((r) => r.name)[0] || null,
      name: { ar: c.title_ar, en: c.title_en || c.title_ar }, desc: { ar: c.short_ar, en: c.short_en || c.short_ar }, long: { ar: c.long_ar, en: c.long_en || c.long_ar },
      audience: (c.meta && c.meta.audience) || { ar: "", en: "" },
      courses: linked.filter((x) => x.program_id === c.id).map((x) => x.course_id).filter((id) => have.has(id)), _t: new Date(c.created_at).getTime()
    })).sort((a, b) => { const oa = a.meta && a.meta.order != null && Number.isFinite(+a.meta.order) ? +a.meta.order : null, ob = b.meta && b.meta.order != null && Number.isFinite(+b.meta.order) ? +b.meta.order : null; if (oa !== null || ob !== null) return (oa === null ? 1e9 : oa) - (ob === null ? 1e9 : ob); const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 1e6 + a._t : ia) - (ib < 0 ? 1e6 + b._t : ib); });
    prog.splice(0, prog.length, ...progs);
    return true;
  };
  C.pull = async () => {
    const [p, q] = await Promise.all([C.client.from("lesson_progress").select("course_id,lesson_idx"), C.client.from("quiz_results").select("course_id,best_score,passed")]);
    const done = {}, quiz = {};
    (p.data || []).forEach((r) => (done[r.course_id] = done[r.course_id] || []).push(r.lesson_idx));
    (q.data || []).forEach((r) => (quiz[r.course_id] = { score: r.best_score, passed: r.passed }));
    return { done, quiz, ok: !p.error };
  };
  /* تقدّم الدروس يُكتب عبر دوال الخادم فقط (lesson_open / lesson_complete / lesson_progress_reset):
     الخادم يتحقق من الاشتراك وظهور الدرس ومن مرور وقت أدنى منذ فتح الدرس قبل احتسابه مكتملًا.
     completeLesson تُرجع {done:true} أو {done:false, reason, wait_s}؛ وتَرمي خطأً عند الرفض أو انقطاع الشبكة.
     isNetErr: خطأ بلا code = لم يصل الطلب للخادم (انقطاع)، وما له code = رفضٌ من الخادم. */
  C.isNetErr = (e) => !(e && e.code);
  C.openLesson = async (course, idx) => { if (!C.user) return null; const { data, error } = await C.client.rpc("lesson_open", { p_unit: course, p_idx: idx }); if (error) throw error; return data; };
  C.completeLesson = async (course, idx) => { const { data, error } = await C.client.rpc("lesson_complete", { p_unit: course, p_idx: idx }); if (error) throw error; return data || {}; };
  C.resetProgress = async (units) => { if (!C.user || !units || !units.length) return 0; const { data, error } = await C.client.rpc("lesson_progress_reset", { p_units: units }); if (error) throw error; return data; };
  C.pushQuiz = (course, q) => C.user && C.client.from("quiz_results").upsert({ user_id: C.user.id, course_id: course, best_score: q.score, passed: q.passed, updated_at: new Date().toISOString() });
  C.loadArticles = async () => {
    const { data, error } = await C.client.from("articles").select("slug,category,title_ar,title_en,summary_ar,summary_en,image_url,published_at").eq("is_published", true).order("published_at", { ascending: false });
    if (error || !data) return;
    window.ARTICLES = data.map((a) => ({ slug: a.slug, category: a.category, title: { ar: a.title_ar, en: a.title_en || a.title_ar }, summary: { ar: a.summary_ar || "", en: a.summary_en || a.summary_ar || "" }, date: a.published_at, image: a.image_url }));
  };
  /* المصطلحات المهنية: من الجدول إن وُجدت فيه مصطلحات منشورة، وإلا تبقى القائمة الثابتة (js/glossary-data.js) */
  C.loadGlossary = async () => {
    if (!window.GLOSSARY_STATIC) window.GLOSSARY_STATIC = window.GLOSSARY || [];
    const { data, error } = await C.client.from("glossary_terms").select("term_en,term_ar,group_key,def_ar,def_en").eq("is_published", true).order("created_at", { ascending: true }).limit(3000);
    if (error || !data) return;
    window.GLOSSARY = data.length ? data.map((r) => ({ en: r.term_en, ar: r.term_ar, g: r.group_key, da: r.def_ar, de: r.def_en })) : window.GLOSSARY_STATIC;
  };
  /* مقال واحد بنصه الكامل (للزوار: المنشور فقط بسياسة RLS) */
  C.loadArticle = async (slug) => { if (!C.client) return null; const { data } = await C.client.from("articles").select("*").eq("slug", slug).eq("is_published", true).maybeSingle(); return data || null; };
  C.profile = null;
  C.loadProfile = async () => {
    if (!C.user) { C.profile = null; return null; }
    const { data } = await C.client.from("profiles").select("role,full_name,email,phone,country,city,member_code").eq("id", C.user.id).maybeSingle();
    C.profile = data || null; return C.profile;
  };
  C.isAdmin = () => !!(C.profile && C.profile.role === "admin");
  /* المصادقة الثنائية (TOTP) من Supabase Auth: الفرض الفعلي في قاعدة البيانات (is_admin تشترط aal2 لمن فعّل عاملًا)؛ هذه مساعدات الواجهة فقط */
  C.mfa = {
    state: async () => {
      if (!C.client) return { enrolled: false, factorId: null, aal: null };
      const [f, a] = await Promise.all([C.client.auth.mfa.listFactors(), C.client.auth.mfa.getAuthenticatorAssuranceLevel()]);
      const t = ((f.data && f.data.totp) || []).find((x) => x.status === "verified");
      return { enrolled: !!t, factorId: t ? t.id : null, aal: a.data ? a.data.currentLevel : null };
    },
    enroll: async () => {
      const f = await C.client.auth.mfa.listFactors();
      for (const x of (f.data && f.data.all) || []) if (x.factor_type === "totp" && x.status !== "verified") await C.client.auth.mfa.unenroll({ factorId: x.id });
      return C.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Admin-" + Date.now() });
    },
    verify: async (factorId, code) => {
      const ch = await C.client.auth.mfa.challenge({ factorId });
      if (ch.error) return ch;
      return C.client.auth.mfa.verify({ factorId, challengeId: ch.data.id, code: String(code || "").replace(/\s/g, "") });
    },
  };
  /* حالة الوصول للدورات: للقفل في الواجهة فقط؛ الفرض الفعلي في سياسات قاعدة البيانات */
  C.access = null;
  C.loadAccess = async () => {
    if (!C.enabled || !C.client) return null;
    const map = {};
    if (C.user) {
      const { data, error } = await C.client.rpc("course_access_status");
      if (!error && data) data.forEach((r) => (map[r.course_id] = { required: r.requires_subscription, allowed: r.allowed, expires: r.expires_at }));
      if (error) return null;
    } else {
      const [ca, pc] = await Promise.all([C.client.from("course_access").select("program_id,requires_subscription"), C.client.from("program_courses").select("program_id,course_id")]);
      if (ca.error || pc.error) return null;
      const req = {}; (ca.data || []).forEach((r) => (req[r.program_id] = r.requires_subscription));
      const by = {}; (pc.data || []).forEach((r) => (by[r.course_id] = by[r.course_id] || []).push(r.program_id));
      /* الدورة مقيّدة فقط إذا كانت كل البرامج التي تتضمنها تتطلب اشتراكًا */
      Object.entries(by).forEach(([cid, ps]) => { const gated = ps.every((p) => req[p]); map[cid] = { required: gated, allowed: !gated, expires: null }; });
    }
    C.access = map; return map;
  };
  C.hasAccess = (course) => { const a = C.access && C.access[course]; return !a || !a.required || a.allowed || C.isAdmin(); };
  window.CLOUD = C;
})();
