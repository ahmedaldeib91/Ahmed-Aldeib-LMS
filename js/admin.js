/* مساحة عمل الإدارة: المستخدمون والمقالات.
   الأمان الفعلي في قاعدة البيانات (RLS + دوال admin_* تتحقق من is_admin())، وهذه الواجهة تعرضها فقط. */
(function () {
  "use strict";
  let U = null, view = null, db = null, C = null, bound = false;
  const S = { section: "users", q: "", role: "all", status: "all", sort: "new", page: 1, per: 10, sel: null, tab: "overview", users: [], lessons: [], quizzes: [], arts: [], d: null };
  const b = (...a) => U.b(...a), esc = (s) => U.esc(s), ic = (...a) => U.ic(...a);
  const isAr = () => U.lang() === "ar";
  const N = (n) => Number(n).toLocaleString(isAr() ? "ar-EG" : "en-US");
  const fmtD = (d) => (d ? new Date(d).toLocaleDateString(isAr() ? "ar-EG" : "en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—");
  const $ = (s, r) => (r || view).querySelector(s);
  const $$ = (s, r) => [...(r || view).querySelectorAll(s)];
  const initials = (u) => ((u.full_name || u.email || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();
  const uname = (u) => u.full_name || u.email || "—";
  const courses = () => window.COURSES;
  const stOf = (u) => u.status || "active";

  /* ---------- البيانات ---------- */
  function derive() {
    const les = {}, qz = {}, last = {};
    S.lessons.forEach((r) => {
      const m = (les[r.user_id] = les[r.user_id] || {});
      (m[r.course_id] = m[r.course_id] || new Set()).add(r.lesson_idx);
      if (r.completed_at && (!last[r.user_id] || r.completed_at > last[r.user_id])) last[r.user_id] = r.completed_at;
    });
    S.quizzes.forEach((r) => {
      (qz[r.user_id] = qz[r.user_id] || {})[r.course_id] = r;
      if (r.updated_at && (!last[r.user_id] || r.updated_at > last[r.user_id])) last[r.user_id] = r.updated_at;
    });
    S.d = { les, qz, last };
  }
  const lessonsCount = (id) => Object.values(S.d.les[id] || {}).reduce((a, s) => a + s.size, 0);
  const quizzesPassed = (id) => Object.values(S.d.qz[id] || {}).filter((q) => q.passed).length;
  const courseStat = (uid, c) => {
    const done = S.d.les[uid] && S.d.les[uid][c.id] ? S.d.les[uid][c.id].size : 0, q = (S.d.qz[uid] || {})[c.id];
    return { done, total: c.lessons.length, quiz: q, complete: done === c.lessons.length && !!(q && q.passed) };
  };
  const coursesCompleted = (uid) => courses().filter((c) => courseStat(uid, c).complete).length;

  async function load() {
    const [pr, lp, qr, ar] = await Promise.all([
      db.from("profiles").select("id,full_name,email,role,status,created_at"),
      db.from("lesson_progress").select("user_id,course_id,lesson_idx,completed_at"),
      db.from("quiz_results").select("user_id,course_id,best_score,passed,updated_at"),
      db.from("articles").select("slug,category,title_ar,is_published,published_at")
    ]);
    S.users = pr.data || []; S.lessons = lp.data || []; S.quizzes = qr.data || []; S.arts = ar.data || [];
    derive();
  }
  const rpc = async (fn, args) => { const { error } = await db.rpc(fn, args); if (error) throw error; };
  const refresh = async () => { await load(); draw(); };

  /* ---------- التصفية والترتيب ---------- */
  function visible() {
    const q = S.q.trim().toLowerCase();
    const r = S.users.filter((u) => (S.role === "all" || u.role === S.role) && (S.status === "all" || stOf(u) === S.status) && (!q || ((u.full_name || "") + " " + (u.email || "")).toLowerCase().includes(q)));
    const cmp = {
      new: (a, c) => String(c.created_at).localeCompare(String(a.created_at)),
      old: (a, c) => String(a.created_at).localeCompare(String(c.created_at)),
      name: (a, c) => uname(a).localeCompare(uname(c)),
      active: (a, c) => lessonsCount(c.id) - lessonsCount(a.id)
    }[S.sort];
    return r.sort(cmp);
  }

  /* ---------- عناصر صغيرة ---------- */
  const roleBadge = (u) => `<span class="abadge ${u.role === "admin" ? "is-admin" : ""}">${u.role === "admin" ? b("مدير", "Admin") : b("متعلم", "Learner")}</span>`;
  const statusBadge = (u) => `<span class="abadge st-${stOf(u)}"><i></i>${stOf(u) === "active" ? b("نشط", "Active") : b("موقوف", "Suspended")}</span>`;
  const avatar = (u, big) => `<span class="av ${big ? "lg" : ""}" aria-hidden="true">${esc(initials(u))}</span>`;
  const toast = (msg, bad) => { const t = $("#adm-toast"); if (!t) return; t.textContent = msg; t.className = "adm-toast show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = "adm-toast"), 3200); };
  const errMsg = (e) => { const m = String((e && e.message) || e), l = m.toLowerCase(); return l.includes("already registered") || l.includes("already been registered") ? b("هذا البريد مسجَّل مسبقًا.", "This email is already registered.") : l.includes("rate limit") ? b("تم تجاوز الحد المؤقت للمحاولات. أعد المحاولة بعد قليل.", "Temporary limit reached. Try again shortly.") : l.includes("demote the admin first") ? b("أزل صلاحية المدير أولًا قبل الحذف.", "Remove admin rights before deleting.") : l.includes("yourself") || l.includes("your own") ? b("لا يمكنك تنفيذ هذا الإجراء على حسابك.", "You can't do this on your own account.") : m; };

  /* ---------- الهيكل العام ---------- */
  function sidebar() {
    const items = [["users", "users", b("المستخدمون", "Users"), S.users.length], ["articles", "file", b("المقالات", "Articles"), S.arts.length]];
    return `<aside class="adm-side"><p class="adm-brand">${b("لوحة الإدارة", "Admin")}</p><nav aria-label="${b("أقسام الإدارة", "Admin sections")}">${items.map(([k, i, l, n]) => `<button type="button" class="adm-nav ${S.section === k ? "on" : ""}" data-sec="${k}" ${S.section === k ? 'aria-current="page"' : ""}>${ic(i, 18)}<span>${l}</span><em>${N(n)}</em></button>`).join("")}</nav><a class="adm-back" href="#/dashboard">${ic("arrow", 16, "flip")} ${b("لوحتي", "My dashboard")}</a></aside>`;
  }
  function draw() {
    view.innerHTML = `<section class="adm-wrap"><div class="wrap wide"><div class="adm">${sidebar()}<div class="adm-main">${S.section === "users" ? usersView() : articlesView()}</div></div></div></section><div id="adm-toast" class="adm-toast" role="status" aria-live="polite"></div>`;
    refreshTable();
  }

  /* ---------- المستخدمون ---------- */
  function usersView() {
    const active = S.users.filter((u) => stOf(u) === "active").length, admins = S.users.filter((u) => u.role === "admin").length, susp = S.users.length - active, learning = S.users.filter((u) => lessonsCount(u.id) > 0).length;
    const st = (n, l, i) => `<div class="adm-stat"><span class="si">${ic(i, 18)}</span><div><b>${N(n)}</b><small>${l}</small></div></div>`;
    const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`;
    return `<header class="adm-head"><div><h1>${b("المستخدمون", "Users")}</h1><p>${b("أدر الحسابات وتابع نشاط التعلم والصلاحيات من مكان واحد.", "Manage accounts, learning activity and permissions in one place.")}</p></div>
      <button type="button" class="btn btn-gold" data-act="add">${ic("userplus", 18)} ${b("إضافة مستخدم", "Add User")}</button></header>
      <div class="adm-stats">${st(S.users.length, b("إجمالي المستخدمين", "Total users"), "users")}${st(active, b("حسابات نشطة", "Active accounts"), "check")}${st(learning, b("يتعلمون الآن", "Learning"), "book")}${st(admins, b("مديرون", "Admins"), "shield")}${st(susp, b("موقوفون", "Suspended"), "ban")}</div>
      <div class="adm-split ${S.sel ? "has-sel" : ""}"><div class="adm-list">
        <div class="adm-tools"><label class="adm-search">${ic("search", 18)}<input id="q" type="search" autocomplete="off" value="${esc(S.q)}" placeholder="${b("ابحث بالاسم أو البريد", "Search by name or email")}" aria-label="${b("بحث", "Search")}"></label>
          <select id="f-role" aria-label="${b("تصفية بالدور", "Filter by role")}">${opt("all", b("كل الأدوار", "All roles"), S.role)}${opt("learner", b("متعلم", "Learner"), S.role)}${opt("admin", b("مدير", "Admin"), S.role)}</select>
          <select id="f-status" aria-label="${b("تصفية بالحالة", "Filter by status")}">${opt("all", b("كل الحالات", "All statuses"), S.status)}${opt("active", b("نشط", "Active"), S.status)}${opt("suspended", b("موقوف", "Suspended"), S.status)}</select>
          <select id="f-sort" aria-label="${b("الترتيب", "Sort")}">${opt("new", b("الأحدث", "Newest"), S.sort)}${opt("old", b("الأقدم", "Oldest"), S.sort)}${opt("name", b("الاسم", "Name"), S.sort)}${opt("active", b("الأكثر نشاطًا", "Most active"), S.sort)}</select></div>
        <div id="adm-table"></div></div>${S.sel ? detailsPanel() : ""}</div>${S.sel ? '<div class="adm-backdrop" data-act="close"></div>' : ""}`;
  }
  function refreshTable() {
    const box = $("#adm-table"); if (!box) return;
    const list = visible(), pages = Math.max(1, Math.ceil(list.length / S.per)); if (S.page > pages) S.page = pages;
    const slice = list.slice((S.page - 1) * S.per, S.page * S.per);
    box.innerHTML = slice.length
      ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المستخدم", "User")}</th><th>${b("الدور", "Role")}</th><th>${b("الحالة", "Status")}</th><th class="hide-m">${b("التقدم", "Progress")}</th><th class="hide-m col-joined">${b("التسجيل", "Joined")}</th><th class="col-a"><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${slice.map(rowHtml).join("")}</tbody></table></div>
        <div class="adm-pg"><span>${b("عرض", "Showing")} ${N((S.page - 1) * S.per + 1)}–${N(Math.min(S.page * S.per, list.length))} ${b("من", "of")} ${N(list.length)}</span><div><button type="button" class="btn btn-line sm" data-page="${S.page - 1}" ${S.page <= 1 ? "disabled" : ""}>${b("السابق", "Prev")}</button><button type="button" class="btn btn-line sm" data-page="${S.page + 1}" ${S.page >= pages ? "disabled" : ""}>${b("التالي", "Next")}</button></div></div>`
      : `<div class="adm-empty">${ic("users", 32)}<h3>${b("لا يوجد مستخدمون مطابقون", "No matching users")}</h3><p>${b("جرّب تغيير البحث أو التصفية.", "Try changing the search or filters.")}</p></div>`;
  }
  function rowHtml(u) {
    const self = u.id === C.user.id;
    return `<tr data-id="${esc(u.id)}" class="${S.sel === u.id ? "sel" : ""}"><td><button type="button" class="adm-ucell" data-id="${esc(u.id)}">${avatar(u)}<span><b>${esc(uname(u))}${self ? ` <em class="you">${b("أنت", "You")}</em>` : ""}</b><small dir="ltr">${esc(u.email || "")}</small></span></button></td>
      <td>${roleBadge(u)}</td><td>${statusBadge(u)}</td>
      <td class="hide-m"><span class="adm-prog">${ic("book", 15)} ${N(lessonsCount(u.id))} <small>${b("درس", "lessons")}</small> · ${ic("trophy", 15)} ${N(coursesCompleted(u.id))}</span></td>
      <td class="hide-m col-joined">${fmtD(u.created_at)}</td>
      <td class="col-a"><div class="kebab"><button type="button" class="kb" data-menu="${esc(u.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button>
        <ul class="kmenu" role="menu" hidden>
          <li><button type="button" role="menuitem" data-do="view" data-id="${esc(u.id)}">${ic("user", 16)} ${b("عرض التفاصيل", "View details")}</button></li>
          <li><button type="button" role="menuitem" data-do="edit" data-id="${esc(u.id)}">${ic("edit", 16)} ${b("تعديل", "Edit")}</button></li>
          ${self ? "" : `<li><button type="button" role="menuitem" data-do="status" data-id="${esc(u.id)}">${ic("ban", 16)} ${stOf(u) === "active" ? b("إيقاف الحساب", "Suspend") : b("تفعيل الحساب", "Activate")}</button></li>
          <li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-do="delete" data-id="${esc(u.id)}">${ic("trash", 16)} ${b("حذف", "Delete")}</button></li>`}
        </ul></div></td></tr>`;
  }

  /* ---------- لوحة التفاصيل ---------- */
  function detailsPanel() {
    const u = S.users.find((x) => x.id === S.sel); if (!u) return "";
    const tabs = [["overview", b("نظرة عامة", "Overview")], ["account", b("بيانات الحساب", "Account")], ["activity", b("نشاط التعلم", "Activity")], ["courses", b("الدورات", "Courses")], ["controls", b("التحكم", "Controls")]];
    return `<aside class="adm-panel" aria-label="${b("تفاصيل المستخدم", "User details")}"><header class="adm-ph">${avatar(u, true)}<div class="adm-pt"><h2>${esc(uname(u))}</h2><p dir="ltr">${esc(u.email || "")}</p><div class="badges">${roleBadge(u)}${statusBadge(u)}</div></div><button type="button" class="adm-x" data-act="close" aria-label="${b("إغلاق", "Close")}">${ic("close", 20)}</button></header>
      <div class="adm-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="${S.tab === k ? "on" : ""}" aria-selected="${S.tab === k}" data-tab="${k}">${l}</button>`).join("")}</div>
      <div class="adm-pbody">${panelBody(u)}</div></aside>`;
  }
  function panelBody(u) {
    const self = u.id === C.user.id;
    if (S.tab === "overview") {
      const k = (n, l, i) => `<div class="adm-k"><span>${ic(i, 18)}</span><b>${N(n)}</b><small>${l}</small></div>`;
      return `<div class="adm-ks">${k(lessonsCount(u.id), b("دروس مكتملة", "Lessons done"), "book")}${k(quizzesPassed(u.id), b("اختبارات ناجحة", "Quizzes passed"), "check")}${k(coursesCompleted(u.id), b("دورات مكتملة", "Courses completed"), "trophy")}</div>
        <dl class="adm-dl"><div><dt>${b("تاريخ التسجيل", "Joined")}</dt><dd>${fmtD(u.created_at)}</dd></div><div><dt>${b("آخر نشاط", "Last activity")}</dt><dd>${fmtD(S.d.last[u.id])}</dd></div><div><dt>${b("الدور", "Role")}</dt><dd>${roleBadge(u)}</dd></div><div><dt>${b("الحالة", "Status")}</dt><dd>${statusBadge(u)}</dd></div></dl>`;
    }
    if (S.tab === "account") {
      return `<form id="acct" class="adm-form"><label for="ac-n">${b("الاسم الكامل", "Full name")}</label><input id="ac-n" type="text" maxlength="80" value="${esc(u.full_name || "")}">
        <label for="ac-e">${b("البريد الإلكتروني", "Email")}</label><input id="ac-e" type="text" dir="ltr" value="${esc(u.email || "")}" readonly><p class="hint">${b("البريد للقراءة فقط.", "Email is read-only.")}</p>
        <label>${b("معرّف الحساب", "Account ID")}</label><input type="text" dir="ltr" value="${esc(u.id)}" readonly>
        <p id="ac-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-act="reset">${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ التغييرات", "Save changes")}</button></div></form>`;
    }
    if (S.tab === "activity") {
      const ev = [];
      S.lessons.filter((r) => r.user_id === u.id).forEach((r) => { const c = courses().find((x) => x.id === r.course_id); ev.push({ t: r.completed_at, i: "book", txt: b("أكمل درس: ", "Completed lesson: ") + (c && c.lessons[r.lesson_idx] ? c.lessons[r.lesson_idx].title : "#" + (r.lesson_idx + 1)), sub: c ? c.title : r.course_id }); });
      S.quizzes.filter((r) => r.user_id === u.id).forEach((r) => { const c = courses().find((x) => x.id === r.course_id); ev.push({ t: r.updated_at, i: r.passed ? "check" : "close", txt: (r.passed ? b("اجتاز الاختبار", "Passed the quiz") : b("حاول الاختبار", "Attempted the quiz")) + " · " + N(r.best_score) + "%", sub: c ? c.title : r.course_id }); });
      ev.sort((a, c) => String(c.t).localeCompare(String(a.t)));
      return ev.length ? `<ol class="adm-tl">${ev.slice(0, 40).map((e) => `<li><span class="dot">${ic(e.i, 14)}</span><div><b lang="ar">${esc(e.txt)}</b><small lang="ar">${esc(e.sub)}</small></div><time>${fmtD(e.t)}</time></li>`).join("")}</ol>` : `<div class="adm-empty sm">${ic("book", 28)}<p>${b("لا يوجد نشاط تعلم بعد.", "No learning activity yet.")}</p></div>`;
    }
    if (S.tab === "courses") {
      return `<div class="adm-courses">${courses().map((c) => { const s = courseStat(u.id, c), pct = Math.round(((s.done + (s.quiz && s.quiz.passed ? 1 : 0)) / (s.total + 1)) * 100); return `<div class="adm-course"><div class="ch"><b lang="ar">${esc(c.title)}</b>${s.complete ? `<span class="abadge is-ok">${ic("trophy", 13)} ${b("مكتملة", "Completed")}</span>` : ""}</div><div class="bar-p"><i style="width:${pct}%"></i></div><small>${N(s.done)}/${N(s.total)} ${b("دروس", "lessons")} · ${s.quiz ? b("الاختبار: ", "Quiz: ") + N(s.quiz.best_score) + "%" : b("لم يُجرَ اختبار", "No quiz yet")}</small></div>`; }).join("")}</div>`;
    }
    const lock = self ? `<p class="hint">${b("هذا حسابك، فبعض الإجراءات معطّلة حمايةً لك من فقدان الوصول.", "This is your account, so some actions are disabled to protect your access.")}</p>` : "";
    return `<div class="adm-ctl"><section><h3>${b("الدور", "Role")}</h3><p>${b("المدير يصل إلى لوحة الإدارة ويدير المستخدمين والمقالات.", "Admins can access this workspace and manage users and articles.")}</p><div class="adm-row"><select id="ct-role" ${self ? "disabled" : ""}><option value="learner" ${u.role === "learner" ? "selected" : ""}>${b("متعلم", "Learner")}</option><option value="admin" ${u.role === "admin" ? "selected" : ""}>${b("مدير", "Admin")}</option></select><button type="button" class="btn btn-line sm" data-act="role" ${self ? "disabled" : ""}>${b("تطبيق", "Apply")}</button></div></section>
      <section><h3>${b("حالة الحساب", "Account status")}</h3><p>${stOf(u) === "active" ? b("الحساب نشط. الإيقاف يمنع حفظ التقدم والنتائج.", "Account is active. Suspending blocks saving progress and results.") : b("الحساب موقوف حاليًا.", "Account is currently suspended.")}</p><button type="button" class="btn btn-line sm" data-act="status" ${self ? "disabled" : ""}>${stOf(u) === "active" ? b("إيقاف الحساب", "Suspend account") : b("تفعيل الحساب", "Activate account")}</button></section>
      <section class="danger"><h3>${b("منطقة الخطر", "Danger zone")}</h3><p>${b("حذف الحساب نهائي ويزيل تقدم المستخدم ونتائجه.", "Deleting is permanent and removes the user's progress and results.")}</p><button type="button" class="btn btn-danger sm" data-act="delete" ${self ? "disabled" : ""}>${ic("trash", 16)} ${b("حذف المستخدم", "Delete user")}</button></section>${lock}</div>`;
  }

  /* ---------- نوافذ الحوار ---------- */
  function dialog(html) {
    const d = document.createElement("dialog"); d.className = "adm-dlg"; d.innerHTML = html;
    document.body.appendChild(d); d.addEventListener("close", () => d.remove()); d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    d.showModal(); return d;
  }
  function confirmDlg(title, msg, label, danger) {
    return new Promise((res) => {
      const d = dialog(`<form method="dialog" class="adm-dlgf"><h3>${title}</h3><p>${msg}</p><div class="adm-fa"><button class="btn btn-line sm" value="no">${b("إلغاء", "Cancel")}</button><button class="btn ${danger ? "btn-danger" : "btn-gold"} sm" value="yes" autofocus>${label}</button></div></form>`);
      d.addEventListener("close", () => res(d.returnValue === "yes"));
    });
  }
  function addUserDlg() {
    const d = dialog(`<form class="adm-dlgf" id="addf"><h3>${b("إضافة مستخدم", "Add User")}</h3><p>${b("يُنشأ الحساب فورًا ويستطيع صاحبه الدخول بالبريد وكلمة المرور.", "The account is created immediately and can log in with this email and password.")}</p>
      <label for="n-name">${b("الاسم الكامل", "Full name")}</label><input id="n-name" type="text" required maxlength="80" autocomplete="off">
      <label for="n-email">${b("البريد الإلكتروني", "Email")}</label><input id="n-email" type="email" required dir="ltr" autocomplete="off">
      <label for="n-pass">${b("كلمة المرور (8 أحرف فأكثر)", "Password (8+ characters)")}</label><input id="n-pass" type="password" required minlength="8" dir="ltr" autocomplete="new-password">
      <label for="n-role">${b("الدور", "Role")}</label><select id="n-role"><option value="learner">${b("متعلم", "Learner")}</option><option value="admin">${b("مدير", "Admin")}</option></select>
      <p id="n-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("إنشاء المستخدم", "Create user")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#addf", d).onsubmit = async (e) => {
      e.preventDefault(); const btn = $("[type=submit]", d), err = $("#n-err", d); err.textContent = ""; btn.disabled = true;
      try {
        const cfg = window.SUPABASE_CFG;
        const tmp = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "adm-tmp-" + Date.now() } });
        const { data, error } = await tmp.auth.signUp({ email: $("#n-email", d).value.trim(), password: $("#n-pass", d).value, options: { data: { full_name: $("#n-name", d).value.trim() } } });
        if (error) throw error;
        if (!data.user || (data.user.identities && !data.user.identities.length)) throw new Error("already registered");
        if ($("#n-role", d).value === "admin") await rpc("admin_set_role", { target: data.user.id, new_role: "admin" });
        d.close(); await refresh(); toast(b("تم إنشاء المستخدم.", "User created."));
      } catch (x) { err.textContent = errMsg(x); btn.disabled = false; }
    };
  }
  function articleDlg() {
    const d = dialog(`<form class="adm-dlgf" id="artf"><h3>${b("إضافة مقال", "Add article")}</h3>
      <label for="a-t">${b("العنوان (عربي)", "Title (Arabic)")}</label><input id="a-t" type="text" required maxlength="140">
      <label for="a-s">${b("المعرّف (slug)", "Slug")}</label><input id="a-s" type="text" required pattern="[a-z0-9\\-]+" dir="ltr" placeholder="my-first-article">
      <label for="a-c">${b("القسم", "Category")}</label><select id="a-c">${window.KCATS.map((k) => `<option value="${k.slug}">${esc(k.t[isAr() ? "ar" : "en"])}</option>`).join("")}</select>
      <label for="a-m">${b("ملخص", "Summary")}</label><input id="a-m" type="text" maxlength="300">
      <label for="a-i">${b("رابط الصورة (اختياري)", "Image URL (optional)")}</label><input id="a-i" type="text" dir="ltr" placeholder="https://…">
      <label class="chk"><input id="a-p" type="checkbox"> ${b("نشر الآن", "Publish now")}</label>
      <p id="a-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("إضافة", "Add")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#artf", d).onsubmit = async (e) => {
      e.preventDefault(); const pub = $("#a-p", d).checked, err = $("#a-e", d); err.textContent = "";
      const { error } = await db.from("articles").insert({ slug: $("#a-s", d).value.trim(), category: $("#a-c", d).value, title_ar: $("#a-t", d).value.trim(), summary_ar: $("#a-m", d).value.trim() || null, image_url: $("#a-i", d).value.trim() || null, is_published: pub, published_at: pub ? new Date().toISOString() : null });
      if (error) { err.textContent = errMsg(error); return; }
      d.close(); if (window.CLOUD.loadArticles) await window.CLOUD.loadArticles(); await refresh(); toast(b("تمت إضافة المقال.", "Article added."));
    };
  }

  /* ---------- المقالات ---------- */
  function articlesView() {
    const arts = [...S.arts].sort((a, c) => String(c.published_at || "9").localeCompare(String(a.published_at || "9")));
    return `<header class="adm-head"><div><h1>${b("المقالات", "Articles")}</h1><p>${b("انشر محتوى مركز المعرفة وأدره.", "Publish and manage Knowledge Center content.")}</p></div><button type="button" class="btn btn-gold" data-act="add-art">${ic("plus", 18)} ${b("إضافة مقال", "Add article")}</button></header>
      <div class="adm-list">${arts.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("العنوان", "Title")}</th><th class="hide-m">${b("القسم", "Category")}</th><th>${b("الحالة", "Status")}</th><th class="col-a"><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${arts.map((x) => `<tr><td><b lang="ar">${esc(x.title_ar)}</b></td><td class="hide-m">${esc(x.category)}</td><td><span class="abadge ${x.is_published ? "st-active" : "st-suspended"}"><i></i>${x.is_published ? b("منشور", "Published") : b("مسودة", "Draft")}</span></td>
        <td class="col-a"><div class="kebab"><button type="button" class="kb" data-menu="a-${esc(x.slug)}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button><ul class="kmenu" role="menu" hidden><li><button type="button" role="menuitem" data-art="toggle" data-slug="${esc(x.slug)}" data-pub="${x.is_published ? 1 : 0}">${x.is_published ? b("إلغاء النشر", "Unpublish") : b("نشر", "Publish")}</button></li><li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-art="del" data-slug="${esc(x.slug)}">${b("حذف", "Delete")}</button></li></ul></div></td></tr>`).join("")}</tbody></table></div>` : `<div class="adm-empty">${ic("file", 32)}<h3>${b("لا توجد مقالات بعد", "No articles yet")}</h3><p>${b("أضف أول مقال لمركز المعرفة.", "Add the first Knowledge Center article.")}</p></div>`}</div>`;
  }

  /* ---------- الأحداث ---------- */
  const closeMenus = () => $$(".kmenu:not([hidden])").forEach((m) => { m.hidden = true; const k = m.previousElementSibling; if (k) k.setAttribute("aria-expanded", "false"); });
  const select = (id, tab) => { S.sel = id; S.tab = tab || "overview"; draw(); const p = $(".adm-panel"); if (p && window.innerWidth < 1100) { const t = $(".adm-tabs button.on", p); if (t) t.focus(); } };
  async function userAction(act, u) {
    try {
      if (act === "status") {
        const to = stOf(u) === "active" ? "suspended" : "active";
        if (to === "suspended" && !(await confirmDlg(b("إيقاف الحساب؟", "Suspend account?"), b("لن يتمكن ", "") + esc(uname(u)) + b(" من حفظ تقدمه ونتائجه حتى يُعاد تفعيل حسابه.", " won't be able to save progress or results until reactivated."), b("إيقاف", "Suspend"), true))) return;
        await rpc("admin_set_status", { target: u.id, new_status: to }); await refresh(); toast(to === "active" ? b("تم تفعيل الحساب.", "Account activated.") : b("تم إيقاف الحساب.", "Account suspended."));
      } else if (act === "delete") {
        if (!(await confirmDlg(b("حذف المستخدم نهائيًا؟", "Delete user permanently?"), b("سيُحذف ", "") + esc(uname(u)) + b(" مع كل تقدمه ونتائجه. لا يمكن التراجع.", " along with all progress and results. This cannot be undone."), b("حذف نهائي", "Delete permanently"), true))) return;
        await rpc("admin_delete_user", { target: u.id }); if (S.sel === u.id) S.sel = null; await refresh(); toast(b("تم حذف المستخدم.", "User deleted."));
      } else if (act === "role") {
        const role = $("#ct-role").value; if (role === u.role) return;
        if (!(await confirmDlg(b("تغيير الدور؟", "Change role?"), esc(uname(u)) + b(" سيصبح ", " will become ") + (role === "admin" ? b("مديرًا", "an admin") : b("متعلمًا", "a learner")) + ".", b("تأكيد", "Confirm"), role === "admin"))) return;
        await rpc("admin_set_role", { target: u.id, new_role: role }); await refresh(); toast(b("تم تحديث الدور.", "Role updated."));
      }
    } catch (x) { toast(errMsg(x), true); }
  }
  function bind() {
    if (bound) return; bound = true;
    document.addEventListener("click", (e) => { if (view && !e.target.closest(".kebab")) closeMenus(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && view && view.querySelector(".adm-panel") && !document.querySelector("dialog[open]")) { S.sel = null; draw(); } });
  }
  function wire() {
    view.onclick = async (e) => {
      const t = e.target.closest("[data-sec],[data-act],[data-id],[data-tab],[data-menu],[data-do],[data-page],[data-art]"); if (!t) return;
      if (t.dataset.menu) { e.stopPropagation(); const m = t.nextElementSibling, open = m.hidden; closeMenus(); m.hidden = !open; t.setAttribute("aria-expanded", String(open)); return; }
      if (t.dataset.do) { closeMenus(); const u = S.users.find((x) => x.id === t.dataset.id); if (!u) return; if (t.dataset.do === "view") return select(u.id, "overview"); if (t.dataset.do === "edit") return select(u.id, "account"); return userAction(t.dataset.do, u); }
      if (t.dataset.art) { closeMenus(); const slug = t.dataset.slug; try { if (t.dataset.art === "del") { if (!(await confirmDlg(b("حذف المقال؟", "Delete article?"), b("سيُحذف المقال نهائيًا.", "The article will be deleted permanently."), b("حذف", "Delete"), true))) return; await db.from("articles").delete().eq("slug", slug); } else { const on = t.dataset.pub !== "1"; await db.from("articles").update({ is_published: on, published_at: on ? new Date().toISOString() : null }).eq("slug", slug); } if (window.CLOUD.loadArticles) await window.CLOUD.loadArticles(); await refresh(); } catch (x) { toast(errMsg(x), true); } return; }
      if (t.dataset.sec) { S.section = t.dataset.sec; S.sel = null; return draw(); }
      if (t.dataset.page) { S.page = +t.dataset.page; return refreshTable(); }
      if (t.dataset.tab) { S.tab = t.dataset.tab; return draw(); }
      if (t.dataset.id && t.classList.contains("adm-ucell")) return select(t.dataset.id, S.sel === t.dataset.id ? S.tab : "overview");
      const act = t.dataset.act, u = S.users.find((x) => x.id === S.sel);
      if (act === "add") return addUserDlg();
      if (act === "add-art") return articleDlg();
      if (act === "close") { S.sel = null; return draw(); }
      if (act === "reset") return draw();
      if (u && ["status", "delete", "role"].includes(act)) return userAction(act, u);
    };
    view.oninput = (e) => { if (e.target.id === "q") { S.q = e.target.value; S.page = 1; refreshTable(); } };
    view.onchange = (e) => {
      const m = { "f-role": "role", "f-status": "status", "f-sort": "sort" }[e.target.id]; if (m) { S[m] = e.target.value; S.page = 1; refreshTable(); }
    };
    view.onsubmit = async (e) => {
      if (e.target.id !== "acct") return; e.preventDefault();
      const u = S.users.find((x) => x.id === S.sel), err = $("#ac-err"); err.textContent = "";
      try { await rpc("admin_update_profile", { target: u.id, new_name: $("#ac-n").value }); await refresh(); toast(b("تم حفظ التغييرات.", "Changes saved.")); } catch (x) { err.textContent = errMsg(x); }
    };
  }

  /* ---------- نقطة الدخول ---------- */
  async function render(v, util) {
    U = util; view = v; C = window.CLOUD;
    const title = b("لوحة الإدارة", "Admin");
    U.setMeta(title); U.faqLd(false);
    const gate = (icon, t, d, href, lbl) => { view.innerHTML = U.pageHead(title, "") + '<section class="sec"><div class="wrap">' + U.emptyState(icon, t, d, href, lbl) + "</div></section>"; };
    if (!(C && C.enabled && C.user)) return gate("lock", b("سجّل الدخول أولًا", "Please log in first"), b("هذه الصفحة للمدير فقط.", "This page is for the administrator only."), "#/login", b("تسجيل الدخول", "Login"));
    view.innerHTML = '<section class="adm-wrap"><div class="wrap wide"><div class="adm-load" aria-busy="true"><span class="spin"></span> ' + b("جارٍ التحميل…", "Loading…") + "</div></div></section>";
    await C.loadProfile();
    if (!C.isAdmin()) return gate("lock", b("صلاحية غير كافية", "Not authorized"), b("هذا الحساب ليس مديرًا.", "This account is not an administrator."), "#/", b("الرئيسية", "Home"));
    db = C.client; bind(); wire();
    await load(); draw();
  }
  window.ADMIN = { render };
})();
