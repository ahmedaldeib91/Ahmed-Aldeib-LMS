/* طبقة Supabase: تعمل فقط إذا وُجد url وanonKey. بدونها يبقى الموقع محليًا كما هو. */
(function () {
  "use strict";
  const cfg = window.SUPABASE_CFG || {};
  const C = { enabled: !!(cfg.url && cfg.anonKey), client: null, user: null, ready: Promise.resolve() };
  if (C.enabled) {
    C.ready = new Promise((res) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
      s.onerror = () => { C.enabled = false; res(); };
      s.onload = () => {
        C.client = window.supabase.createClient(cfg.url, cfg.anonKey);
        C.client.auth.getSession().then(({ data }) => { C.user = (data.session && data.session.user) || null; res(); });
        C.client.auth.onAuthStateChange((_e, sess) => { C.user = (sess && sess.user) || null; });
      };
      document.head.appendChild(s);
    });
  }
  C.signUp = (email, password, name) => C.client.auth.signUp({ email, password, options: { data: { full_name: name } } });
  C.signIn = (email, password) => C.client.auth.signInWithPassword({ email, password });
  C.cleanHtml = (html) => {
    const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html");
    doc.querySelectorAll("script,style,iframe,object,embed,link,meta,form,base").forEach((n) => n.remove());
    doc.body.querySelectorAll("*").forEach((el) => [...el.attributes].forEach((a) => {
      const n = a.name.toLowerCase(), v = a.value.trim().toLowerCase();
      if (n.startsWith("on") || ((n === "href" || n === "src" || n === "xlink:href") && /^(javascript:|data:text\/html|vbscript:)/.test(v))) el.removeAttribute(a.name);
    }));
    return doc.body.innerHTML;
  };
  C.videoEmbed = (url) => {
    const u = String(url || ""), esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    let m = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    if (m) return '<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/' + m[1] + '" title="video" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return '<div class="vid"><iframe src="https://player.vimeo.com/video/' + m[1] + '" title="video" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    return /^https?:\/\//.test(u) ? '<p><a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">▶ فتح الفيديو</a></p>' : "";
  };
  C.clearContent = () => (window.COURSES || []).forEach((c) => { c.lessons.forEach((l) => { delete l.html; delete l.video_url; delete l.link_url; }); c.quiz = c.quiz.map(() => ({})); c._loaded = false; });
  C.signOut = () => { C.clearContent(); return C.client.auth.signOut(); };
  /* نص الدروس والأسئلة يُجلب من Supabase ولا يصل إلا لمن تسمح له سياسة RLS (مشترك أو مدير) */
  C.hasContent = (cid) => { const c = (window.COURSES || []).find((x) => x.id === cid); return !!(c && c._loaded); };
  C.loadContent = async (cid) => {
    const c = (window.COURSES || []).find((x) => x.id === cid); if (!c) return false;
    if (c._loaded) return true;
    if (!C.enabled || !C.client || !C.user) return false;
    const [l, q] = await Promise.all([
      C.client.from("lesson_content").select("lesson_idx,html,video_url,link_url").eq("course_id", cid),
      C.client.from("quiz_content").select("q_idx,q,options,answer,why").eq("course_id", cid).order("q_idx")
    ]);
    if (l.error || q.error || !l.data || !q.data) return false;
    if (c.lessons.length && !l.data.length) return false; /* لا صلاحية */
    c.lessons.forEach((x) => { const r = l.data.find((y) => y.lesson_idx === x.idx); x.html = r ? C.cleanHtml(r.html) : ""; x.video_url = r ? r.video_url : ""; x.link_url = r ? r.link_url : ""; });
    c.quiz = q.data.map((r) => ({ q: r.q, options: r.options, answer: r.answer, why: r.why }));
    c._loaded = true; return true;
  };
  /* الدورات (البرامج) والمنهج تُدار من لوحة الإدارة وتُقرأ هنا؛ المنشور فقط يظهر للزوار */
  C.loadCatalog = async () => {
    if (!C.enabled || !C.client) return false;
    const db = C.client;
    const [cs, u, o, pc, qc] = await Promise.all([
      db.from("courses").select("*"), db.from("course_units").select("*").order("sort"), db.from("lesson_outline").select("*").order("sort"),
      db.from("program_courses").select("program_id,course_id,sort").order("sort"), db.rpc("quiz_counts")
    ]);
    if (cs.error || u.error || o.error || pc.error || !cs.data || !cs.data.length) return false;
    const pub = cs.data.filter((c) => c.status === "published"), pubIds = new Set(pub.map((c) => c.id));
    const linked = pc.data.filter((x) => pubIds.has(x.program_id)), unitIds = new Set(linked.map((x) => x.course_id));
    const qn = {}; (qc.data || []).forEach((r) => (qn[r.course_id] = Number(r.n)));
    const units = u.data.filter((r) => unitIds.has(r.course_id) && !r.hidden).map((r) => ({
      id: r.course_id, title: r.title, level: r.level, hours: Number(r.hours), color: r.color, summary: r.summary, outcomes: r.outcomes || [],
      passScore: r.pass_score || null, shuffle: !!r.shuffle, _loaded: false,
      lessons: o.data.filter((x) => x.course_id === r.course_id && x.status === "published" && !x.hidden).map((x) => ({ idx: x.lesson_idx, title: x.title, mins: x.mins, type: x.lesson_type, required: x.required })),
      quiz: Array.from({ length: qn[r.course_id] || 0 }, () => ({}))
    }));
    const have = new Set(units.map((x) => x.id));
    const old = window.COURSES || []; old.splice(0, old.length, ...units);
    const prog = window.PROGRAMS || [], order = prog.map((p) => p.id);
    const progs = pub.map((c) => ({
      id: c.id, code: c.code || c.title_ar, art: c.art || "roadmap", badge: c.badge || "", cover: c.cover_url || "", soon: !!c.coming_soon, track: c.category, level: c.level,
      hours: Number(c.hours), instructor: c.instructor, regOpen: c.reg_open, meta: c.meta || {},
      name: { ar: c.title_ar, en: c.title_en || c.title_ar }, desc: { ar: c.short_ar, en: c.short_en || c.short_ar }, long: { ar: c.long_ar, en: c.long_en || c.long_ar },
      audience: (c.meta && c.meta.audience) || { ar: "", en: "" },
      courses: linked.filter((x) => x.program_id === c.id).map((x) => x.course_id).filter((id) => have.has(id)), _t: new Date(c.created_at).getTime()
    })).sort((a, b) => { const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 1e6 + a._t : ia) - (ib < 0 ? 1e6 + b._t : ib); });
    prog.splice(0, prog.length, ...progs);
    return true;
  };
  C.pull = async () => {
    const [p, q] = await Promise.all([C.client.from("lesson_progress").select("course_id,lesson_idx"), C.client.from("quiz_results").select("course_id,best_score,passed")]);
    const done = {}, quiz = {};
    (p.data || []).forEach((r) => (done[r.course_id] = done[r.course_id] || []).push(r.lesson_idx));
    (q.data || []).forEach((r) => (quiz[r.course_id] = { score: r.best_score, passed: r.passed }));
    return { done, quiz };
  };
  C.pushLesson = (course, idx) => C.user && C.client.from("lesson_progress").upsert({ user_id: C.user.id, course_id: course, lesson_idx: idx });
  C.pushQuiz = (course, q) => C.user && C.client.from("quiz_results").upsert({ user_id: C.user.id, course_id: course, best_score: q.score, passed: q.passed, updated_at: new Date().toISOString() });
  C.loadArticles = async () => {
    const { data, error } = await C.client.from("articles").select("*").eq("is_published", true).order("published_at", { ascending: false });
    if (error || !data) return;
    window.ARTICLES = data.map((a) => ({ slug: a.slug, category: a.category, title: { ar: a.title_ar, en: a.title_en || a.title_ar }, summary: { ar: a.summary_ar || "", en: a.summary_en || a.summary_ar || "" }, date: a.published_at, image: a.image_url }));
  };
  C.profile = null;
  C.loadProfile = async () => {
    if (!C.user) { C.profile = null; return null; }
    const { data } = await C.client.from("profiles").select("role,full_name,email").eq("id", C.user.id).maybeSingle();
    C.profile = data || null; return C.profile;
  };
  C.isAdmin = () => !!(C.profile && C.profile.role === "admin");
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
