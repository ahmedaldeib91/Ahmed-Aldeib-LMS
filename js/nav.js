/* التنقل الموحّد: يعتمد سجلّ المتصفح نفسه (history.state.i) بدل إنشاء سجلّ موازٍ.
   - NAV.seq / NAV.stale(n): رقم الصفحة المعروضة؛ أي رد متأخر من صفحة سابقة يُتجاهل فلا يستبدل محتوى الصفحة الحالية.
   - NAV.back(): يعود فعليًا في سجلّ المتصفح إلى آخر صفحة ذات معنى (يتخطّى الدروس الشقيقة وشاشات الاختبار)، وإلا فالصفحة الأم.
   - داخل إطار «المحتوى التدريبي» (embed=1) لا تُضاف مدخلات للسجلّ حتى لا يختلط رجوع الإطار برجوع الصفحة. */
(function () {
  "use strict";
  const EMB = /[?&]embed=1/.test(location.search);
  const KEY = "pmlms.nav";
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };
  const write = (a) => { try { sessionStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { /* ignore */ } };
  const parts = (h) => String(h || "").replace(/^#[/]?/, "").split("?")[0].split("/");
  let last = null;

  function parentOf(h) {
    const p = parts(h), prog = (u) => (window.PROGRAMS || []).find((x) => x.id === u || (x.courses || []).includes(u));
    if (p[0] === "dashboard") return p[1] === "c" && p[2] ? (p[3] ? "#/dashboard/c/" + p[2] : "#/dashboard") : "#/";
    if (p[0] === "lesson" || p[0] === "course") { const g = prog(p[1]); return g ? "#/dashboard/c/" + g.id + "/content" : "#/dashboard"; }
    if (p[0] === "unitdone") return p[1] ? "#/dashboard/c/" + p[1] + "/content" : "#/dashboard";
    if (p[0] === "certificate") return p[1] ? "#/dashboard/c/" + p[1] + "/cert" : "#/dashboard";
    return { program: "#/programs", knowledge: "#/knowledge", blog: "#/blog", article: "#/blog", exam: "#/dashboard", exams: "#/dashboard", resource: "#/dashboard" }[p[0]] || "#/";
  }
  /* هل الصفحة h من «نفس شاشة» الصفحة الحالية فتُتخطّى عند الرجوع؟ */
  function same(cur, h) {
    if (h === cur) return true;
    const a = parts(cur), b = parts(h);
    if (a[0] === "lesson") return b[0] === "lesson" && b[1] === a[1];
    if (a[0] === "exam") return b[0] === "exam" || b[0] === "login";
    return b[0] === "login" || b[0] === "register";
  }
  const N = {
    EMB, seq: 0, parentOf,
    up: null, /* صفحة أم تعرفها الشاشة الحالية (للرابط المباشر) */
    begin() { N.seq++; N.up = null; },
    stale: (n) => n !== N.seq,
    /* تُستدعى بعد رسم كل صفحة: تُرقّم مدخل السجلّ الحالي وتحفظ عنوانه */
    track() {
      if (EMB) return;
      let st = history.state, i = st && typeof st.navI === "number" ? st.navI : null;
      if (i == null) { i = last == null ? 0 : last + 1; try { history.replaceState(Object.assign({}, st, { navI: i }), ""); } catch (e) { /* ignore */ } const a = read(); a.length = i; a[i] = location.hash || "#/"; write(a); }
      else { const a = read(); a[i] = location.hash || "#/"; write(a); }
      last = i;
    },
    go(h) { if (EMB) location.replace(h); else if (location.hash !== h) location.hash = h; },
    back(fallback) {
      const cur = location.hash || "#/", st = history.state, i = st && typeof st.navI === "number" ? st.navI : 0, a = read();
      if (!EMB) for (let j = i - 1; j >= 0; j--) if (a[j] && !same(cur, a[j])) { history.go(j - i); return; }
      location.replace(fallback || N.up || parentOf(cur));
    }
  };
  window.NAV = N;
  /* داخل الإطار: روابط الموقع تستبدل مدخل السجلّ بدل أن تضيفه (روابط لوحة المتدرب يعالجها training-content قبلنا) */
  if (EMB) document.addEventListener("click", (ev) => { if (ev.defaultPrevented) return; const a = ev.target.closest && ev.target.closest("a[href^='#/']"); if (!a || a.target === "_blank") return; ev.preventDefault(); location.replace(a.getAttribute("href")); });
})();
