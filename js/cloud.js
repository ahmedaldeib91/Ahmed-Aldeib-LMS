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
  C.clearContent = () => (window.COURSES || []).forEach((c) => { c.lessons = c.lessons.map((l) => ({ mins: l.mins })); c.quiz = c.quiz.map(() => ({})); });
  C.signOut = () => { C.clearContent(); return C.client.auth.signOut(); };
  /* نص الدروس والأسئلة يُجلب من Supabase ولا يصل إلا لمن تسمح له سياسة RLS (مشترك أو مدير) */
  C.hasContent = (cid) => { const c = (window.COURSES || []).find((x) => x.id === cid); return !!c && c.lessons.every((l) => l.html) && c.quiz.every((q) => q.q); };
  C.loadContent = async (cid) => {
    const c = (window.COURSES || []).find((x) => x.id === cid); if (!c) return false;
    if (C.hasContent(cid)) return true;
    if (!C.enabled || !C.client || !C.user) return false;
    const [l, q] = await Promise.all([
      C.client.from("lesson_content").select("lesson_idx,title,mins,html").eq("course_id", cid).order("lesson_idx"),
      C.client.from("quiz_content").select("q_idx,q,options,answer,why").eq("course_id", cid).order("q_idx")
    ]);
    if (l.error || q.error || !l.data || !q.data || l.data.length < c.lessons.length || q.data.length < c.quiz.length) return false;
    c.lessons = l.data.map((r) => ({ title: r.title, mins: r.mins, html: r.html }));
    c.quiz = q.data.map((r) => ({ q: r.q, options: r.options, answer: r.answer, why: r.why }));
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
