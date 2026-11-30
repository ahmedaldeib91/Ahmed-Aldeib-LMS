/* فحص المنصة وإصلاح الأخطاء (لوحة الإدارة): يختبر الاتصال وقاعدة البيانات وسلامة بيانات الاختبارات والاشتراكات والواجهة،
   ويحدد مكان كل مشكلة وسببها وطريقة معالجتها. ويدعم اختبار أجواء محددة: جهاز/صفحة، متدرب، اختبار. */
(function () {
  "use strict";
  let X = null, last = null, scen = { dev: "iphone", page: "#/", frameRes: null, user: "", course: "", exam: "", userRes: null, examRes: null };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const DEV = { iphone: ["آيفون SE", "iPhone SE", 375, 667], iphone14: ["آيفون 14", "iPhone 14", 390, 844], android: ["أندرويد", "Android", 360, 800], androidbig: ["أندرويد كبير", "Large Android", 412, 915], tablet: ["تابلت", "Tablet", 768, 1024], laptop: ["لابتوب", "Laptop", 1366, 768], desktop: ["شاشة كبيرة", "Desktop", 1920, 1080] };
  const PAGES = [["#/", "الرئيسية", "Home"], ["#/programs", "البرامج", "Programs"], ["#/program/capm", "صفحة برنامج CAPM", "CAPM program"], ["#/exams", "الاختبارات", "Exams"], ["#/dashboard", "لوحة المتدرب", "Learner dashboard"], ["#/login", "تسجيل الدخول", "Login"], ["#/register", "إنشاء حساب", "Register"], ["#/blog", "المدونة", "Blog"], ["#/knowledge", "مركز المعرفة", "Knowledge"], ["#/lesson/capm-pm101/0", "صفحة درس", "Lesson page"], ["#/admin", "لوحة الإدارة", "Admin"]];
  const ICON = { ok: "✅", warn: "⚠️", fail: "❌", info: "ℹ️" };
  const ago = (t) => new Date(t).toLocaleTimeString("ar");

  /* ---------- تحميل الجداول (مع ترقيم) ---------- */
  async function all(table, cols) { let out = [], from = 0; for (;;) { const { data, error } = await X.db.from(table).select(cols).range(from, from + 999); if (error) throw error; out = out.concat(data || []); if (!data || data.length < 1000) break; from += 1000; } return out; }
  const errHint = (m) => { m = String(m || ""); if (/permission|row-level|policy|42501/i.test(m)) return "صلاحيات الجدول: راجع سياسات RLS وأوامر GRANT في Supabase (ملفات supabase/*.sql)."; if (/does not exist|42P01|42883|schema cache/i.test(m)) return "الجدول أو الدالة غير موجودة: نفّذ ملف SQL المقابل من مجلد supabase/ في Supabase SQL Editor."; if (/JWT|401|expired/i.test(m)) return "انتهت الجلسة: سجّل الخروج ثم الدخول من جديد."; if (/fetch|network|Failed/i.test(m)) return "مشكلة اتصال بالإنترنت أو بخادم Supabase."; return "راجع نص الخطأ أعلاه؛ وإن تكرّر أرسله للمطوّر."; };

  /* ---------- التحقق من صلاحية سؤال ---------- */
  function validQ(q) {
    const p = [], t = q.qtype, o = q.options, c = q.correct;
    if (!String(q.stem || "").trim()) p.push("نص السؤال فارغ");
    if (["mcq_single", "mcq_multi", "graphic"].includes(t)) {
      if (!Array.isArray(o) || o.length < 2) p.push("أقل من خيارين");
      else { if (o.some((x) => !String((x && typeof x === "object" ? x.text || x.label : x) || "").trim())) p.push("خيار فارغ"); if (!Array.isArray(c) || !c.length) p.push("لا إجابة صحيحة محددة"); else if (c.some((i) => !(i >= 0 && i < o.length))) p.push("الإجابة الصحيحة خارج الخيارات"); else if (t !== "mcq_multi" && c.length > 1) p.push("أكثر من إجابة صحيحة في سؤال إجابة واحدة"); }
      if (t === "graphic" && !q.image_url) p.push("سؤال رسم بلا صورة");
    } else if (t === "matching") {
      if (!o || !Array.isArray(o.left) || !Array.isArray(o.right) || o.left.length < 2) p.push("أطراف المطابقة ناقصة");
      else if (!Array.isArray(c) || c.length < o.left.length) p.push("أزواج المطابقة الصحيحة ناقصة");
      else if (c.some((x) => !Array.isArray(x) || !(x[0] >= 0 && x[0] < o.left.length) || !(x[1] >= 0 && x[1] < o.right.length))) p.push("زوج مطابقة يشير لعنصر غير موجود");
    } else if (t === "hotspot") { if (!q.image_url) p.push("نقر على الصورة بلا صورة"); if (!Array.isArray(c) || !c.length) p.push("لا مناطق صحيحة محددة"); }
    return p;
  }
  const qLoc = (q, cname) => "إدارة الدورات ← " + (cname || q.course_id) + " ← الاختبارات ← بنك الأسئلة (ابحث: «" + String(q.stem || "").slice(0, 30) + "»)";
  const cut = (a, n) => a.slice(0, n).join("، ") + (a.length > n ? " … (+" + (a.length - n) + ")" : "");

  /* ---------- الفحص الشامل ---------- */
  async function runAll() {
    const R = [], add = (g, s, t, o) => R.push(Object.assign({ g, s, t }, o || {}));
    const safe = async (g, t, fn, where) => { try { await fn(); } catch (e) { add(g, "fail", t, { where: where || "", cause: String((e && e.message) || e), fix: errHint(e && e.message) }); } };
    const G = { conn: "الاتصال والحساب", db: "قاعدة البيانات والصلاحيات", ex: "سلامة الاختبارات والأسئلة", subs: "الاشتراكات والمستخدمون", cnt: "المحتوى والدورات", ui: "الواجهة والمتصفح", perf: "الأداء" };
    const C = X.C;
    /* 1) الاتصال */
    await safe(G.conn, "الاتصال بقاعدة البيانات (Supabase)", async () => { const t0 = performance.now(), { error } = await X.db.from("profiles").select("id", { count: "exact", head: true }); const ms = Math.round(performance.now() - t0); if (error) throw error; add(G.conn, ms > 1500 ? "warn" : "ok", "الاتصال بقاعدة البيانات (Supabase)", { detail: "زمن الاستجابة " + ms + " مللي ثانية", cause: ms > 1500 ? "الاستجابة بطيئة" : "", fix: ms > 1500 ? "تحقق من سرعة الإنترنت أو من حالة خادم Supabase (قد يكون المشروع في وضع الخمول)." : "" }); }, "js/supabase-config.js");
    add(G.conn, C && C.user ? "ok" : "fail", "جلسة المستخدم", { detail: C && C.user ? "مسجّل: " + (C.user.email || "") : "لا توجد جلسة", fix: C && C.user ? "" : "سجّل الدخول." });
    add(G.conn, C && C.isAdmin && C.isAdmin() ? "ok" : "fail", "صلاحية المدير", { detail: "الدور الحالي: " + ((C && C.profile && C.profile.role) || "—"), fix: "يجب أن يكون الدور admin في جدول profiles." });
    add(G.conn, navigator.onLine ? "ok" : "fail", "اتصال المتصفح بالإنترنت", { detail: navigator.onLine ? "متصل" : "غير متصل" });
    /* 2) الجداول */
    const data = {};
    const TBL = [["profiles", "id,role,email,status,created_at"], ["subscriptions", "id,user_id,program_id,status,expires_at,scope,plan"], ["courses", "id,status,title_ar"], ["course_units", "course_id,title"], ["qb_questions", "id,course_id,stem,qtype,options,correct,domain,status,image_url,scenario_id"], ["exams", "id,course_id,kind,status,domain,title,duration_min,seconds_per_question,pass_pct,distribution,pick_count"], ["exam_questions", "exam_id,question_id"], ["course_groups", "id,course_id,status"], ["articles", "slug,is_published"]];
    for (const [t, cols] of TBL) { try { data[t] = await all(t, cols); add(G.db, "ok", "جدول " + t, { detail: data[t].length + " سجل" }); } catch (e) { data[t] = []; add(G.db, "fail", "جدول " + t, { where: "Supabase ← Table Editor ← " + t, cause: String((e && e.message) || e), fix: errHint(e && e.message) }); } }
    await safe(G.db, "دالة exams_for_course (RPC)", async () => { const { error } = await X.db.rpc("exams_for_course", { p_course: "capm" }); if (error) throw error; add(G.db, "ok", "دالة exams_for_course (RPC)", { detail: "تعمل" }); }, "supabase/exams.sql");
    await safe(G.db, "دالة admin_learner_exam_results (RPC)", async () => { const { error } = await X.db.rpc("admin_learner_exam_results", { p_user: C.user.id }); if (error) throw error; add(G.db, "ok", "دالة admin_learner_exam_results (RPC)", { detail: "تعمل" }); });
    /* 3) الاختبارات والأسئلة */
    const cname = (id) => { const c = (data.courses || []).find((x) => x.id === id); return c ? c.title_ar : id; };
    const Q = data.qb_questions || [], EX = data.exams || [], EQ = data.exam_questions || [], qById = new Map(Q.map((q) => [q.id, q])), act = Q.filter((q) => q.status === "active");
    const bad = act.map((q) => ({ q, p: validQ(q) })).filter((x) => x.p.length);
    add(G.ex, bad.length ? "fail" : "ok", "صلاحية الأسئلة النشطة (" + act.length + ")", bad.length ? { where: bad[0] ? qLoc(bad[0].q, cname(bad[0].q.course_id)) : "", cause: bad.length + " سؤال به مشاكل: " + cut(bad.map((x) => "«" + String(x.q.stem).slice(0, 28) + "» (" + x.p.join("، ") + ")"), 6), fix: "افتح السؤال من بنك الأسئلة وصحّح الخيارات أو الإجابة الصحيحة أو أرشفه. السؤال غير الصالح يُحتسب خطأ دائمًا للمتدرب." } : { detail: "كل الأسئلة صالحة" });
    const dups = {}; act.forEach((q) => { const k = q.course_id + "|" + String(q.stem || "").replace(/\s+/g, " ").trim(); (dups[k] = dups[k] || []).push(q); }); const dl = Object.values(dups).filter((a) => a.length > 1);
    add(G.ex, dl.length ? "warn" : "ok", "أسئلة مكررة", dl.length ? { where: "بنك الأسئلة", cause: dl.length + " نص مكرر: " + cut(dl.map((a) => "«" + String(a[0].stem).slice(0, 28) + "» ×" + a.length), 5), fix: "احذف أو أرشف النسخ المكررة حتى لا تتكرر في الاختبار نفسه." } : { detail: "لا تكرار" });
    const courses = [...new Set(act.map((q) => q.course_id))];
    courses.forEach((cid) => { const offs = window.DOMAINS ? window.DOMAINS.domainsOf(cid) : []; if (!offs.length) return; const out = act.filter((q) => q.course_id === cid && !offs.includes(q.domain)); add(G.ex, out.length ? "warn" : "ok", "تصنيف أسئلة " + cname(cid) + " على مجالات المرجع", out.length ? { where: "بنك الأسئلة ← صنّف الأسئلة وفقًا للمجالات", cause: out.length + " سؤال بلا مجال مرجعي صحيح (مثل «" + (out[0].domain || "بدون") + "»)", fix: "اضغط «صنّف الأسئلة وفقًا للمجالات» واختر كل الأسئلة." } : { detail: "كل الأسئلة مصنفة" }); });
    const cnt = {}; EQ.forEach((r) => (cnt[r.exam_id] = (cnt[r.exam_id] || 0) + 1));
    const orphan = EQ.filter((r) => !qById.has(r.question_id)); add(G.ex, orphan.length ? "fail" : "ok", "ارتباطات أسئلة محذوفة داخل الاختبارات", orphan.length ? { where: "جدول exam_questions", cause: orphan.length + " ارتباط يشير لسؤال غير موجود", fix: "أعد بناء قوائم الاختبارات من «صنّف الأسئلة وفقًا للمجالات» أو احذف هذه الصفوف." } : { detail: "سليمة" });
    const pubEmpty = EX.filter((e) => e.status === "published" && e.kind !== "mistakes" && !(e.distribution && e.distribution.length) && !EQ.some((r) => r.exam_id === e.id && qById.get(r.question_id) && qById.get(r.question_id).status === "active"));
    add(G.ex, pubEmpty.length ? "fail" : "ok", "اختبارات منشورة بلا أسئلة نشطة", pubEmpty.length ? { where: "الاختبارات ← " + cut(pubEmpty.map((e) => e.title), 4), cause: "المتدرب سيرى «الاختبار لا أسئلة فيه» عند البدء", fix: "أضف أسئلة من البنك أو أعد الاختبار إلى «مسودة»." } : { detail: "لا يوجد" });
    const nodur = EX.filter((e) => e.status === "published" && e.kind !== "mistakes" && !e.duration_min && !e.seconds_per_question);
    add(G.ex, nodur.length ? "warn" : "ok", "اختبارات منشورة بلا مدة", nodur.length ? { where: "الاختبار ← إعدادات الأسئلة ← الوقت", cause: cut(nodur.map((e) => e.title), 5), fix: "حدّد مدة بالدقائق أو مدة لكل سؤال إن أردت اختبارًا موقوتًا." } : { detail: "كلها محدّدة" });
    const badPass = EX.filter((e) => !(e.pass_pct >= 1 && e.pass_pct <= 100)); add(G.ex, badPass.length ? "fail" : "ok", "درجة النجاح", badPass.length ? { cause: cut(badPass.map((e) => e.title), 5), fix: "اجعل درجة النجاح بين 1 و100." } : { detail: "سليمة" });
    courses.forEach((cid) => { const offs = window.DOMAINS ? window.DOMAINS.domainsOf(cid) : []; if (!offs.length) return; const dex = EX.filter((e) => e.course_id === cid && e.kind === "domain" && e.status !== "archived"); const missing = offs.filter((d) => !dex.some((e) => e.domain === d)); const dupd = offs.filter((d) => dex.filter((e) => e.domain === d).length > 1); const emptyD = dex.filter((e) => !cnt[e.id]); add(G.ex, missing.length || dupd.length ? "warn" : emptyD.length ? "warn" : "ok", "اختبارات المجالات لدورة " + cname(cid), missing.length || dupd.length || emptyD.length ? { where: "الاختبارات ← اختبارات المجالات", cause: [missing.length ? "مجالات بلا اختبار: " + cut(missing, 4) : "", dupd.length ? "مجالات لها أكثر من اختبار: " + cut(dupd, 4) : "", emptyD.length ? "اختبارات فارغة: " + cut(emptyD.map((e) => e.title), 4) : ""].filter(Boolean).join(" | "), fix: "أنشئ اختبار مجال لكل مجال، ثم شغّل «صنّف الأسئلة وفقًا للمجالات» مع تصفير الاختبارات وإعادة بنائها." } : { detail: dex.length + " اختبار مجال بأسماء صحيحة" }); });
    const mist = [...new Set(EX.filter((e) => e.kind === "mistakes").map((e) => e.course_id))]; add(G.ex, "info", "اختبر أخطاءك", { detail: mist.length ? "مفعّل لـ " + mist.length + " دورة" : "لا يوجد اختبار أخطاء" });
    /* 4) الاشتراكات */
    const S = data.subscriptions || [], P = data.profiles || [], pid = new Set(P.map((p) => p.id)), now = Date.now();
    const stale = S.filter((s) => s.status === "active" && s.expires_at && new Date(s.expires_at) < now); add(G.subs, stale.length ? "warn" : "ok", "اشتراكات نشطة انتهت مدتها", stale.length ? { where: "الاشتراكات", cause: stale.length + " اشتراك (يُعامَل كمنتهٍ تلقائيًا لكن حالته لم تُحدَّث)", fix: "جدّد الاشتراك أو غيّر حالته إلى منتهٍ." } : { detail: "لا يوجد" });
    const ghost = S.filter((s) => !pid.has(s.user_id)); add(G.subs, ghost.length ? "warn" : "ok", "اشتراكات لمستخدمين غير موجودين", ghost.length ? { where: "الاشتراكات", cause: ghost.length + " اشتراك بلا ملف مستخدم", fix: "احذف هذه الاشتراكات أو أعد إنشاء المستخدم." } : { detail: "لا يوجد" });
    const seen = {}, dd = []; S.filter((s) => s.status === "active").forEach((s) => { const k = s.user_id + "|" + s.program_id; if (seen[k]) dd.push(s); seen[k] = 1; }); add(G.subs, dd.length ? "warn" : "ok", "اشتراكات نشطة مكررة للبرنامج نفسه", dd.length ? { where: "الاشتراكات", cause: dd.length + " تكرار", fix: "أبقِ اشتراكًا واحدًا فعّالًا لكل متدرب وبرنامج." } : { detail: "لا يوجد" });
    const cids = new Set((data.courses || []).map((c) => c.id)); const nop = S.filter((s) => !cids.has(s.program_id)); add(G.subs, nop.length ? "warn" : "ok", "اشتراكات ببرنامج غير موجود", nop.length ? { cause: [...new Set(nop.map((s) => s.program_id))].join("، "), fix: "صحّح معرّف البرنامج أو أنشئ الدورة." } : { detail: "لا يوجد" });
    const admins = P.filter((p) => p.role === "admin").length; add(G.subs, admins ? "ok" : "fail", "حسابات المدير", { detail: admins + " مدير", fix: admins ? "" : "لا يوجد مدير!" }); add(G.subs, "info", "المستخدمون", { detail: P.length + " مستخدم، منهم موقوف: " + P.filter((p) => p.status === "suspended").length });
    /* 5) المحتوى */
    const units = new Set((data.course_units || []).map((u) => u.course_id)), miss = []; (window.PROGRAMS || []).forEach((p) => (p.courses || []).forEach((c) => { if (!units.has(c)) miss.push(p.id + "/" + c); })); add(G.cnt, miss.length ? "warn" : "ok", "وحدات البرامج في قاعدة البيانات", miss.length ? { where: "إدارة الدورات ← المنهج", cause: "وحدات بلا سجل: " + cut(miss, 6), fix: "أنشئ الوحدة من إدارة الدورات أو أزلها من البرنامج." } : { detail: "كل الوحدات موجودة" });
    const pub = (data.courses || []).filter((c) => c.status === "published"); add(G.cnt, pub.length ? "ok" : "warn", "دورات منشورة", { detail: pub.length + " منشورة من " + (data.courses || []).length, fix: pub.length ? "" : "لا دورة منشورة: ستظهر الصفحة العامة فارغة." }); add(G.cnt, "info", "مقالات مركز المعرفة", { detail: (data.articles || []).filter((a) => a.is_published).length + " منشورة" });
    /* 6) الواجهة */
    const scripts = [...document.scripts].map((s) => s.getAttribute("src")).filter((s) => s && !/^https?:/.test(s)); const badS = [];
    await Promise.all(scripts.map(async (s) => { try { const r = await fetch(s, { cache: "no-store" }); if (!r.ok) badS.push(s + " (" + r.status + ")"); } catch (e) { badS.push(s + " (شبكة)"); } }));
    add(G.ui, badS.length ? "fail" : "ok", "ملفات JavaScript (" + scripts.length + ")", badS.length ? { where: "index.html", cause: "تعذّر تحميل: " + badS.join("، "), fix: "تأكد من وجود الملف ومساره ورقم ?v= في index.html بعد الرفع." } : { detail: "كلها تُحمَّل" });
    const assets = ["assets/logo-64.jpg", "assets/exam-stamp.webp", "assets/hero-5.webp"], badA = []; await Promise.all(assets.map(async (a) => { try { const r = await fetch(a, { cache: "no-store" }); if (!r.ok) badA.push(a); } catch (e) { badA.push(a); } }));
    add(G.ui, badA.length ? "fail" : "ok", "صور أساسية", badA.length ? { cause: "مفقودة: " + badA.join("، "), fix: "ارفع الملف إلى مجلد assets/." } : { detail: "موجودة" });
    const glob = ["CLOUD", "LMS", "HOME", "KADM", "KEX", "DOMAINS", "PMI_TERMS", "DEVLOG", "PROGRAMS"].filter((g) => !window[g]); add(G.ui, glob.length ? "fail" : "ok", "وحدات الموقع المحمّلة", glob.length ? { cause: "غير معرّفة: " + glob.join("، "), fix: "ملف السكربت المقابل لم يُحمَّل أو فيه خطأ؛ راجع «أخطاء المتصفح» أدناه." } : { detail: "كلها محمّلة" });
    const feat = { localStorage: (() => { try { localStorage.setItem("_t", "1"); localStorage.removeItem("_t"); return true; } catch (e) { return false; } })(), "تصدير Excel (DecompressionStream)": typeof DecompressionStream !== "undefined", "الحافظة": !!navigator.clipboard, "وحدات dvh": !!(window.CSS && CSS.supports && CSS.supports("height", "100dvh")) }; const nf = Object.keys(feat).filter((k) => !feat[k]); add(G.ui, nf.length ? "warn" : "ok", "ميزات المتصفح", nf.length ? { cause: "غير مدعومة في هذا المتصفح: " + nf.join("، "), fix: "حدّث المتصفح؛ التصدير إلى Excel يحتاج متصفحًا حديثًا." } : { detail: "كلها مدعومة" });
    add(G.ui, document.querySelector('meta[name="viewport"]') ? "ok" : "fail", "وسم viewport للجوال", { detail: (document.querySelector('meta[name="viewport"]') || {}).content || "غير موجود" });
    const mt = window.SITE_CFG && window.SITE_CFG.maintenance && window.SITE_CFG.maintenance.enabled; add(G.ui, mt ? "warn" : "ok", "شريط «الموقع تحت الصيانة»", mt ? { where: "js/home-data.js ← maintenance.enabled", cause: "الشريط ظاهر لكل الزوار الآن", fix: "اجعل enabled: false عند اكتمال الموقع." } : { detail: "غير ظاهر" });
    add(G.ui, window.SITE_CFG && window.SITE_CFG.social && window.SITE_CFG.social.whatsapp ? "ok" : "warn", "رابط واتساب للاشتراك", { detail: (window.SITE_CFG && window.SITE_CFG.social && window.SITE_CFG.social.whatsapp) || "غير مضبوط", fix: "اضبط social.whatsapp في js/home-data.js." });
    const errs = (window.ERRLOG ? window.ERRLOG.get() : []), grp = {}; errs.forEach((e) => { const k = e.k + "|" + e.m; (grp[k] = grp[k] || []).push(e); });
    const hint = (e) => { const m = e.m || ""; if (e.k === "resource") return "الملف غير موجود (404) أو الرابط خاطئ: تحقق من المسار ورقم ?v= ومن الرفع إلى GitHub."; if (/is not defined|is not a function|undefined|null/i.test(m)) return "متغير أو دالة غير معرّفة/فارغة: غالبًا ملف لم يُحمَّل قبله أو بيانات ناقصة؛ افتح الملف في السطر المذكور وأضف فحصًا للقيمة."; if (/fetch|network|CORS/i.test(m)) return "فشل اتصال بالخادم أو CORS: تحقق من الإنترنت ومن إعدادات Supabase."; if (/JWT|401|403|permission|policy/i.test(m)) return "صلاحيات أو جلسة منتهية: سجّل الدخول من جديد وراجع سياسات RLS."; if (/Syntax/i.test(m)) return "خطأ كتابة في الكود: شغّل node --check على الملف."; return "افتح الملف في السطر المذكور وتتبّع الاستدعاء؛ إن لم يتضح السبب أرسل التقرير للمطوّر."; };
    Object.values(grp).forEach((a) => { const e = a[a.length - 1]; add(G.ui, e.k === "console" ? "warn" : "fail", "خطأ " + ({ js: "JavaScript", resource: "تحميل ملف", promise: "وعد مرفوض", console: "console.error" })[e.k] + " ×" + a.length, { where: (e.f ? e.f + ":" + e.l : "") + (e.h ? " (الصفحة " + e.h + ")" : ""), cause: e.m, fix: hint(e), detail: "آخر حدوث " + ago(e.t) }); });
    if (!errs.length) add(G.ui, "ok", "أخطاء المتصفح في هذه الجلسة", { detail: "لا أخطاء مسجّلة (تصفّح الصفحات ثم أعد الفحص لالتقاط أخطاء أكثر)" });
    /* 7) الأداء */
    try { const nav = performance.getEntriesByType("navigation")[0], res = performance.getEntriesByType("resource"), bytes = res.reduce((a, r) => a + (r.transferSize || 0), 0), slow = res.filter((r) => r.duration > 1500).map((r) => r.name.split("/").slice(-1)[0] + " (" + Math.round(r.duration) + "ms)");
      add(G.perf, nav && nav.loadEventEnd > 4000 ? "warn" : "ok", "زمن تحميل الصفحة", { detail: nav ? "DOM " + Math.round(nav.domContentLoadedEventEnd) + "ms · كامل " + Math.round(nav.loadEventEnd) + "ms" : "—", fix: "قلّل حجم الصور والخطوط إن زاد عن 4 ثوانٍ." });
      add(G.perf, bytes > 3e6 ? "warn" : "ok", "حجم التحميل", { detail: (bytes / 1024).toFixed(0) + " KB · تقدير 4G ≈ " + (bytes / 1.5e6 * 8 / 8).toFixed(1) + " ث · 3G ≈ " + (bytes / 4e4).toFixed(1) + " ث", fix: bytes > 3e6 ? "اضغط الصور (webp) وأجّل تحميل غير الضروري." : "" });
      add(G.perf, slow.length ? "warn" : "ok", "ملفات بطيئة (>1.5 ث)", slow.length ? { cause: cut(slow, 5), fix: "ضغط الملف أو استخدام CDN." } : { detail: "لا يوجد" });
    } catch (e) {}
    return { at: Date.now(), items: R, data: { courses: (data.courses || []).map((c) => ({ id: c.id, t: c.title_ar })), users: P, exams: EX } };
  }

  /* ---------- عرض النتائج ---------- */
  const card = (r) => `<li class="dg-it dg-${r.s}"><div class="dg-h"><span class="dg-i">${ICON[r.s]}</span><b>${esc(r.t)}</b>${r.detail ? `<small>${esc(r.detail)}</small>` : ""}</div>${r.s === "ok" || r.s === "info" ? "" : `<dl class="dg-d">${r.where ? `<dt>أين</dt><dd>${esc(r.where)}</dd>` : ""}${r.cause ? `<dt>السبب</dt><dd>${esc(r.cause)}</dd>` : ""}${r.fix ? `<dt>المعالجة</dt><dd>${esc(r.fix)}</dd>` : ""}</dl>`}</li>`;
  function groupsHtml(items) { const gs = []; items.forEach((i) => { let g = gs.find((x) => x.n === i.g); if (!g) gs.push((g = { n: i.g, a: [] })); g.a.push(i); }); return gs.map((g) => `<section class="dg-g"><h3>${esc(g.n)} <small>${g.a.filter((x) => x.s === "fail").length ? "❌ " + g.a.filter((x) => x.s === "fail").length : ""} ${g.a.filter((x) => x.s === "warn").length ? "⚠️ " + g.a.filter((x) => x.s === "warn").length : ""}</small></h3><ul class="dg-l">${g.a.map(card).join("")}</ul></section>`).join(""); }
  function summary(items) { const c = (s) => items.filter((i) => i.s === s).length; return `<div class="dg-sum"><span class="dg-b ok">✅ ${c("ok")} ${b("سليم", "OK")}</span><span class="dg-b warn">⚠️ ${c("warn")} ${b("تنبيه", "Warnings")}</span><span class="dg-b fail">❌ ${c("fail")} ${b("خطأ", "Errors")}</span></div>`; }

  function view() {
    const dev = DEV[scen.dev], devOpts = Object.keys(DEV).map((k) => `<option value="${k}" ${scen.dev === k ? "selected" : ""}>${esc(b(DEV[k][0], DEV[k][1]))} (${DEV[k][2]}×${DEV[k][3]})</option>`).join(""), pgOpts = PAGES.map((p) => `<option value="${p[0]}" ${scen.page === p[0] ? "selected" : ""}>${esc(b(p[1], p[2]))}</option>`).join("");
    const users = last ? last.data.users : [], courses = last ? last.data.courses : [], exams = last ? last.data.exams : [];
    return `<div class="adm-head"><h1>${b("فحص المنصة وإصلاح الأخطاء", "Platform check and troubleshooting")}</h1><p class="adm-sub">${b("يختبر الاتصال وقاعدة البيانات وسلامة الأسئلة والاختبارات والاشتراكات والواجهة، ويحدد مكان كل مشكلة وسببها وطريقة معالجتها.", "Tests connection, database, questions/exams/subscriptions integrity and the UI, and pinpoints where each problem is, why, and how to fix it.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-gold" data-dg="run">▶ ${b("تشغيل الفحص الشامل", "Run full check")}</button><button type="button" class="btn btn-line sm" data-dg="pdf" ${last ? "" : "disabled"}>${b("تحميل التقرير PDF", "Download PDF")}</button><button type="button" class="btn btn-line sm" data-dg="copy" ${last ? "" : "disabled"}>${b("نسخ التقرير", "Copy report")}</button><button type="button" class="btn btn-line sm" data-dg="clr">${b("مسح سجل الأخطاء", "Clear error log")}</button></div>
      <div id="dg-out">${last ? summary(last.items) + `<p class="adm-sub">${b("آخر فحص", "Last run")}: ${esc(ago(last.at))}</p>` + groupsHtml(last.items) : `<div class="adm-empty"><h3>${b("لم يُشغَّل الفحص بعد", "No run yet")}</h3><p>${b("اضغط «تشغيل الفحص الشامل».", "Press “Run full check”.")}</p></div>`}</div>
      <h2 class="dl-h2">${b("اختبار أجواء محددة", "Targeted scenario tests")}</h2><div class="dl-grid">
      <section class="dl-card"><h3>📱 ${b("جهاز وصفحة", "Device & page")}</h3><p class="hint">${b("يفتح الصفحة بمقاس الجهاز المختار ويفحص تجاوز العرض وحجم الأزرار والخطوط والصور والأخطاء.", "Opens the page at the chosen device size and checks overflow, tap targets, fonts, images and errors.")}</p><label>${b("الجهاز", "Device")}</label><select id="dg-dev">${devOpts}</select><label>${b("الصفحة", "Page")}</label><select id="dg-pg">${pgOpts}</select><button type="button" class="btn btn-gold sm" data-dg="frame">${b("اختبر", "Test")}</button><div id="dg-fr"></div></section>
      <section class="dl-card"><h3>👤 ${b("فحص متدرب", "Check a learner")}</h3><p class="hint">${b("يشرح لماذا لا يستطيع متدرب الدخول لدورة أو اختبار (اشتراك، انتهاء، اختبارات مجالات، قفل الشامل).", "Explains why a learner can't access a course or exam.")}</p><label>${b("المتدرب", "Learner")}</label><select id="dg-u"><option value="">—</option>${users.filter((u) => u.role !== "admin").map((u) => `<option value="${esc(u.id)}" ${scen.user === u.id ? "selected" : ""}>${esc(u.email || u.id)}</option>`).join("")}</select><label>${b("الدورة", "Course")}</label><select id="dg-uc">${courses.map((c) => `<option value="${esc(c.id)}" ${scen.course === c.id ? "selected" : ""}>${esc(c.t || c.id)}</option>`).join("")}</select><button type="button" class="btn btn-gold sm" data-dg="user" ${last ? "" : "disabled"}>${b("افحص", "Check")}</button><div id="dg-ur">${scen.userRes ? `<ul class="dg-l">${scen.userRes.map(card).join("")}</ul>` : last ? "" : `<p class="hint">${b("شغّل الفحص الشامل أولًا لتحميل القوائم.", "Run the full check first to load the lists.")}</p>`}</div></section>
      <section class="dl-card"><h3>📝 ${b("فحص اختبار", "Check an exam")}</h3><p class="hint">${b("يتحقق من أسئلة اختبار محدد واحدًا واحدًا وإعداداته.", "Validates one exam's questions and settings.")}</p><label>${b("الاختبار", "Exam")}</label><select id="dg-e"><option value="">—</option>${exams.map((e) => `<option value="${esc(e.id)}" ${scen.exam === e.id ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select><button type="button" class="btn btn-gold sm" data-dg="exam" ${last ? "" : "disabled"}>${b("افحص", "Check")}</button><div id="dg-er">${scen.examRes ? `<ul class="dg-l">${scen.examRes.map(card).join("")}</ul>` : ""}</div></section></div>`;
  }

  /* ---------- سيناريو: جهاز وصفحة ---------- */
  function frameTest(root) {
    const d = DEV[scen.dev], w = d[2], h = d[3], box = root.querySelector("#dg-fr"), k = Math.min(1, 420 / w), before = (window.ERRLOG ? window.ERRLOG.get().length : 0);
    box.innerHTML = `<p class="hint">${b("جارٍ التحميل…", "Loading…")}</p><div class="dg-fw" style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"><iframe id="dg-if" title="preview" style="width:${w}px;height:${h}px;transform:scale(${k})"></iframe></div><ul class="dg-l" id="dg-fres"></ul>`;
    const f = box.querySelector("#dg-if"); f.src = location.origin + location.pathname + "?diag=" + Date.now() + scen.page;
    f.onload = () => setTimeout(() => { const res = [], doc = f.contentDocument, win = f.contentWindow; try {
      const add = (s, t, o) => res.push(Object.assign({ s, t }, o || {})), root2 = doc.documentElement, vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const over = [...doc.querySelectorAll("body *")].filter((e) => !e.classList.contains("skip") && vis(e) && (e.getBoundingClientRect().right > w + 1 || e.getBoundingClientRect().left < -1)).filter((e) => { for (let p = e.parentElement; p && p !== doc.body; p = p.parentElement) { const o = win.getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return false; } return true; });
      add(root2.scrollWidth > w + 1 || over.length ? "fail" : "ok", "تجاوز العرض (تمرير أفقي)", root2.scrollWidth > w + 1 || over.length ? { cause: "عرض الصفحة " + root2.scrollWidth + "px أكبر من " + w + "px. عناصر: " + cut(over.map((e) => e.tagName.toLowerCase() + (e.className ? "." + String(e.className).split(" ")[0] : "")), 5), fix: "في css/styles.css أضف للعنصر max-width:100% أو overflow-x:auto أو flex-wrap:wrap، وتجنّب width ثابتًا أكبر من الشاشة." } : { detail: "لا تجاوز" });
      if (w < 800) { const small = [...doc.querySelectorAll("a,button,input,select,summary")].filter((e) => vis(e) && (e.getBoundingClientRect().width < 36 || e.getBoundingClientRect().height < 36)); add(small.length > 3 ? "warn" : "ok", "أزرار صغيرة للمس (<36px)", small.length > 3 ? { cause: small.length + " عنصر مثل: " + cut(small.map((e) => (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 16) || e.tagName), 5), fix: "اجعل الحد الأدنى للارتفاع والعرض 44px (min-height:44px) للأزرار والروابط المهمة." } : { detail: small.length + " عنصر" }); }
      const tiny = [...doc.querySelectorAll("p,li,span,td,a,label,button")].filter((e) => e.children.length === 0 && (e.textContent || "").trim() && vis(e) && parseFloat(win.getComputedStyle(e).fontSize) < 12); add(tiny.length > 5 ? "warn" : "ok", "خطوط صغيرة (<12px)", tiny.length > 5 ? { cause: tiny.length + " عنصر", fix: "ارفع حجم الخط إلى 13px على الأقل للنصوص المقروءة." } : { detail: tiny.length + " عنصر" });
      const imgs = [...doc.images], broken = imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.src), noalt = imgs.filter((i) => !i.hasAttribute("alt")); add(broken.length ? "fail" : "ok", "صور لا تُحمَّل", broken.length ? { cause: cut(broken.map((i) => i.src.split("/").slice(-1)[0]), 5), fix: "تحقق من مسار الصورة ووجودها في assets/." } : { detail: imgs.length + " صورة سليمة" }); add(noalt.length ? "warn" : "ok", "صور بلا وصف alt", noalt.length ? { cause: noalt.length + " صورة", fix: "أضف alt (فارغًا للزخرفة) لتحسين الوصول." } : { detail: "كلها بها alt" });
      const nm = doc.querySelector('meta[name="viewport"]'); add(nm ? "ok" : "fail", "وسم viewport", { detail: nm ? nm.content : "مفقود" });
      const errs = (window.ERRLOG ? window.ERRLOG.get() : []).slice(before); add(errs.length ? "fail" : "ok", "أخطاء أثناء تحميل الصفحة", errs.length ? { cause: cut(errs.map((e) => e.m), 3), where: errs[0].f ? errs[0].f + ":" + errs[0].l : "", fix: "افتح الملف في السطر المذكور." } : { detail: "لا أخطاء" });
      add("info", "الصفحة", { detail: doc.title + " · ارتفاع " + root2.scrollHeight + "px" });
    } catch (e) { res.push({ s: "fail", t: "تعذّر فحص الصفحة", cause: String(e && e.message), fix: "قد تكون الصفحة تحتاج تسجيل دخول." }); }
      box.querySelector("#dg-fres").innerHTML = res.map(card).join(""); const hp = box.querySelector(".hint"); if (hp) hp.remove(); }, 2800);
  }

  /* ---------- سيناريو: متدرب ---------- */
  async function userTest(root) {
    const uid = root.querySelector("#dg-u").value, cid = root.querySelector("#dg-uc").value; scen.user = uid; scen.course = cid; const res = [], add = (s, t, o) => res.push(Object.assign({ s, t }, o || {}));
    if (!uid) { add("warn", "اختر متدربًا"); scen.userRes = res; return render(); }
    const subs = (await all("subscriptions", "id,user_id,program_id,status,expires_at,scope,plan")).filter((s) => s.user_id === uid && s.program_id === cid), prof = last.data.users.find((u) => u.id === uid) || {};
    add(prof.status === "suspended" ? "fail" : "ok", "حالة الحساب", { detail: prof.status || "active", fix: "الحساب موقوف: أعد تفعيله من المستخدمين.", cause: prof.status === "suspended" ? "المتدرب لا يستطيع استخدام المنصة" : "" });
    const act = subs.filter((s) => s.status === "active" && (!s.expires_at || new Date(s.expires_at) > Date.now()));
    if (!subs.length) add("fail", "الاشتراك في هذه الدورة", { cause: "لا يوجد اشتراك", fix: "أضف اشتراكًا من قسم الاشتراكات." });
    else if (!act.length) add("fail", "الاشتراك في هذه الدورة", { cause: "كل اشتراكاته منتهية أو معلّقة أو ملغاة: " + subs.map((s) => s.status + (s.expires_at ? " حتى " + s.expires_at.slice(0, 10) : "")).join("، "), fix: "جدّد الاشتراك أو فعّله." });
    else add("ok", "الاشتراك في هذه الدورة", { detail: act.map((s) => (s.scope === "exams" ? "اختبارات فقط" : "بكج كامل") + (s.expires_at ? " حتى " + s.expires_at.slice(0, 10) : " بلا انتهاء")).join("، ") });
    if (act.length && act.every((s) => s.scope === "exams")) add("info", "الدروس", { detail: "مقفلة عمدًا لأن الاشتراك «اختبارات فقط»", fix: "غيّر نوع الاشتراك إلى «بكج كامل» لفتح الدروس." });
    const { data, error } = await X.db.rpc("admin_learner_exam_results", { p_user: uid });
    if (error) add("fail", "نتائج الاختبارات", { cause: error.message, fix: errHint(error.message) });
    else { const rows = (data || []).filter((r) => r.course_id === cid), done = rows.filter((r) => r.status !== "in_progress"), passed = new Set(done.filter((r) => r.passed).map((r) => r.exam_id || r.exam_title));
      const dEx = last.data.exams.filter((e) => e.course_id === cid && e.kind === "domain" && e.status === "published"), notPassed = dEx.filter((e) => !done.some((r) => r.passed && (r.exam_id === e.id || r.exam_title === e.title)));
      add("info", "محاولات الاختبارات", { detail: done.length + " مسلّمة، " + rows.filter((r) => r.status === "in_progress").length + " جارية، اجتاز " + passed.size });
      add(dEx.length && notPassed.length ? "warn" : "ok", "اختبارات المجالات", dEx.length ? (notPassed.length ? { cause: "لم يجتز " + notPassed.length + " من " + dEx.length + ": " + cut(notPassed.map((e) => e.title), 4), fix: "هذا سبب قفل الاختبارات الشاملة: يجب اجتياز كل اختبارات المجالات المنشورة." } : { detail: "اجتاز كل اختبارات المجالات (الشاملة مفتوحة)" }) : { detail: "لا اختبارات مجالات منشورة" });
      const ev = rows.reduce((a, r) => a + Object.values(r.ev || {}).reduce((x, y) => x + (+y || 0), 0), 0); add(ev > 10 ? "warn" : "ok", "تنبيهات الاختبار (نسخ/مغادرة)", { detail: ev + " تنبيه", cause: ev > 10 ? "كثرة محاولات خروج أو نسخ" : "", fix: "راجع نتائج المتدرب في الاختبار." }); }
    scen.userRes = res; render();
  }

  /* ---------- سيناريو: اختبار ---------- */
  async function examTest(root) {
    const id = root.querySelector("#dg-e").value; scen.exam = id; const res = [], add = (s, t, o) => res.push(Object.assign({ s, t }, o || {})), e = last.data.exams.find((x) => x.id === id);
    if (!e) { add("warn", "اختر اختبارًا"); scen.examRes = res; return render(); }
    const [eq, Q] = await Promise.all([all("exam_questions", "exam_id,question_id"), all("qb_questions", "id,course_id,stem,qtype,options,correct,domain,status,image_url")]), by = new Map(Q.map((q) => [q.id, q])), rows = eq.filter((r) => r.exam_id === id), qs = rows.map((r) => by.get(r.question_id)).filter(Boolean);
    add(e.status === "published" ? "ok" : "info", "الحالة", { detail: e.status });
    add(rows.length || (e.distribution && e.distribution.length) || e.kind === "mistakes" ? "ok" : "fail", "عدد الأسئلة", { detail: e.kind === "mistakes" ? "يُبنى تلقائيًا من أخطاء المتدرب" : rows.length + " سؤال", fix: "أضف أسئلة من البنك." });
    const missing = rows.length - qs.length; if (missing) add("fail", "أسئلة محذوفة من البنك", { cause: missing + " ارتباط بلا سؤال", fix: "احذفها من تبويب الأسئلة." });
    const arch = qs.filter((q) => q.status !== "active"); if (arch.length) add("warn", "أسئلة مؤرشفة داخل الاختبار", { cause: arch.length + " سؤال لن تظهر للمتدرب", fix: "استعدها أو أزلها من الاختبار." });
    const bad = qs.map((q) => ({ q, p: validQ(q) })).filter((x) => x.p.length); add(bad.length ? "fail" : "ok", "صلاحية الأسئلة", bad.length ? { where: "الاختبار ← الأسئلة ← تعديل", cause: cut(bad.map((x) => "«" + String(x.q.stem).slice(0, 28) + "» (" + x.p.join("، ") + ")"), 6), fix: "عدّل السؤال: خيارات كافية وإجابة صحيحة ضمن النطاق." } : { detail: "كلها صالحة" });
    if (e.kind === "domain" && e.domain) { const off = qs.filter((q) => q.domain !== e.domain); add(off.length ? "warn" : "ok", "مجال الأسئلة", off.length ? { cause: off.length + " سؤال مجاله يختلف عن «" + e.domain + "»", fix: "شغّل «صنّف الأسئلة وفقًا للمجالات» لإعادة البناء." } : { detail: "كلها من مجال الاختبار" }); }
    add(e.duration_min || e.seconds_per_question ? "ok" : "info", "المدة", { detail: e.duration_min ? e.duration_min + " دقيقة" : e.seconds_per_question ? e.seconds_per_question + " ث لكل سؤال" : "بلا مدة" });
    add("ok", "درجة النجاح", { detail: e.pass_pct + "% · الدرجة الكلية " + (rows.length) + " (درجة لكل سؤال)" });
    const d = new Set(); const dup = qs.filter((q) => { const k = String(q.stem).trim(); if (d.has(k)) return true; d.add(k); return false; }); if (dup.length) add("warn", "أسئلة مكررة داخل الاختبار", { cause: dup.length + " سؤال", fix: "احذف المكرر." });
    scen.examRes = res; render();
  }

  /* ---------- تقرير نصي / PDF ---------- */
  const text = () => { if (!last) return ""; return "تقرير فحص المنصة — " + new Date(last.at).toLocaleString("ar") + "\n\n" + last.items.map((i) => ICON[i.s] + " [" + i.g + "] " + i.t + (i.detail ? " — " + i.detail : "") + (i.where ? "\n   أين: " + i.where : "") + (i.cause ? "\n   السبب: " + i.cause : "") + (i.fix ? "\n   المعالجة: " + i.fix : "")).join("\n"); };
  function pdf() { if (!last) return; const box = document.createElement("div"); box.id = "adm-print"; box.className = "dl-pdf dg-pdf"; box.innerHTML = `<div class="dlp-cover"><h1>تقرير فحص المنصة</h1><p>${esc(new Date(last.at).toLocaleString("ar"))} · ahmedaldeib.ly</p></div>${summary(last.items)}${groupsHtml(last.items)}`; document.body.appendChild(box); const t = document.title; document.title = "فحص-المنصة-" + new Date(last.at).toISOString().slice(0, 10); const done = () => { box.remove(); document.title = t; window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); }

  /* ---------- ربط الأحداث ---------- */
  let rootEl = null;
  function render() { if (X && X.draw) X.draw(); }
  function wire(root) {
    rootEl = root; const el = root.querySelector("#dg-out") && root.querySelector("#dg-out").closest(".adm-main") || root;
    el.onclick = async (e) => { const t = e.target.closest("[data-dg]"); if (!t) return; const a = t.dataset.dg;
      if (a === "run") { t.disabled = true; t.textContent = "⏳ " + b("جارٍ الفحص…", "Running…"); try { last = await runAll(); } catch (x) { X.toast(String((x && x.message) || x), true); } render(); }
      else if (a === "pdf") pdf();
      else if (a === "copy") { try { await navigator.clipboard.writeText(text()); X.toast(b("نُسخ التقرير.", "Report copied.")); } catch (x) { X.toast(b("تعذّر النسخ.", "Copy failed."), true); } }
      else if (a === "clr") { if (window.ERRLOG) window.ERRLOG.clear(); X.toast(b("مُسح سجل الأخطاء.", "Error log cleared.")); }
      else if (a === "frame") { scen.dev = el.querySelector("#dg-dev").value; scen.page = el.querySelector("#dg-pg").value; frameTest(el); }
      else if (a === "user") { t.disabled = true; try { await userTest(el); } catch (x) { X.toast(String((x && x.message) || x), true); render(); } }
      else if (a === "exam") { t.disabled = true; try { await examTest(el); } catch (x) { X.toast(String((x && x.message) || x), true); render(); } } };
  }
  window.ADIAG = { init(ctx) { X = ctx; }, view, wire };
})();
