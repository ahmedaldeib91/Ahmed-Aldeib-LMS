/* مساحة عمل الإدارة: المستخدمون والمقالات.
   الأمان الفعلي في قاعدة البيانات (RLS + دوال admin_* تتحقق من is_admin())، وهذه الواجهة تعرضها فقط. */
(function () {
  "use strict";
  let U = null, view = null, db = null, C = null, bound = false;
  const S = { section: "overview", q: "", course: "all", role: "all", status: "all", sort: "new", page: 1, per: 10, sel: null, tab: "overview", users: [], lessons: [], quizzes: [], arts: [], d: null,
    subs: [], events: [], access: [], sq: "", sst: "all", scr: "all", sfrom: "", sto: "", ssort: "new", spage: 1, ssel: null, stab: "overview", subsTab: "list" };
  const b = (...a) => U.b(...a), esc = (s) => U.esc(s), ic = (...a) => U.ic(...a);
  const isAr = () => U.lang() === "ar";
  const N = (n) => Number(n).toLocaleString("en-US");
  const fmtD = (d) => (d ? new Date(d).toLocaleDateString(isAr() ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—");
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
    const [sb, ev, ac] = await Promise.all([
      db.from("subscriptions").select("*"),
      db.from("subscription_events").select("*").order("created_at", { ascending: false }).limit(1000),
      db.from("course_access").select("*")
    ]);
    S.subs = sb.data || []; S.events = ev.data || []; S.access = ac.data || [];
    if (window.KADM) await KADM.load();
    const [pr, lp, qr, ar, ct] = await Promise.all([
      db.from("profiles").select("id,full_name,email,phone,country,city,role,status,created_at,member_code"),
      db.from("lesson_progress").select("user_id,course_id,lesson_idx,completed_at"),
      db.from("quiz_results").select("user_id,course_id,best_score,passed,updated_at"),
      db.from("articles").select("slug,category,title_ar,title_en,summary_ar,summary_en,image_url,is_published,published_at,body_ar,body_en,author_ar,author_en"),
      db.from("course_trainees").select("user_id,program_id,trainee_no")
    ]);
    S.users = pr.data || []; S.lessons = lp.data || []; S.quizzes = qr.data || []; S.arts = ar.data || []; S.ctr = ct.data || [];
    derive();
  }
  const rpc = async (fn, args) => { const { error } = await db.rpc(fn, args); if (error) throw error; };
  const refresh = async () => { await load(); draw(); };

  /* ---------- التصفية والترتيب ---------- */
  function visible() {
    const q = S.q.trim().toLowerCase();
    const r = S.users.filter((u) => (S.role === "all" || kindOf(u) === S.role) && (S.status === "all" || stOf(u) === S.status) && (!q || ((u.full_name || "") + " " + (u.email || "") + " " + (u.phone || "") + " " + userNo(u) + " " + courseNos(u).join(" ")).toLowerCase().includes(q)));
    const cmp = {
      new: (a, c) => String(c.created_at).localeCompare(String(a.created_at)),
      old: (a, c) => String(a.created_at).localeCompare(String(c.created_at)),
      name: (a, c) => uname(a).localeCompare(uname(c)),
      active: (a, c) => lessonsCount(c.id) - lessonsCount(a.id)
    }[S.sort];
    return r.sort(cmp);
  }

  /* ---------- عناصر صغيرة ---------- */
  /* التسمية تُشتق من الاشتراك: «متدرب» باشتراك فعّال، «متدرب سابق» إن أُلغي اشتراكه أو انتهى، وإلا «مستخدم» (المعلّق لا يُحسب). الدور المخزَّن لا يتغير */
  const kindOf = (u) => { if (u.role === "admin") return "admin"; const st = S.subs.filter((s) => s.user_id === u.id).map(eff); return st.includes("active") ? "learner" : st.includes("expired") || st.includes("cancelled") ? "past" : "user"; };
  const userNo = (u) => window.userNo(u); /* js/home-data.js */
  /* المدير خارج التسلسل: دورته «CAPM-ADMIN» */
  const courseNo = (uid, pid) => { const u = S.users.find((x) => x.id === uid), r = u && u.role === "admin" ? { trainee_no: "ADMIN" } : S.ctr.find((x) => x.user_id === uid && x.program_id === pid); if (!r) return ""; const p = progOf(pid); return window.courseNo(p ? p.code : pid, r.trainee_no); };
  const progIds = (u) => Array.from(new Set((u.role === "admin" ? S.subs : S.ctr).filter((x) => x.user_id === u.id).map((x) => x.program_id)));
  const tnBadges = (u) => progIds(u).map((pid) => window.tnBadge(pid, courseNo(u.id, pid))).join(" ");
  const courseNos = (u) => progIds(u).map((pid) => courseNo(u.id, pid));
  const kindLabel = (k) => (k === "admin" ? b("مدير", "Admin") : k === "learner" ? b("متدرب", "Learner") : k === "past" ? b("متدرب سابق", "Former learner") : b("مستخدم", "User"));
  const roleBadge = (u) => { const k = kindOf(u); return `<span class="abadge ${k === "admin" ? "is-admin" : k === "past" ? "is-past" : ""}">${kindLabel(k)}</span>`; };
  const statusBadge = (u) => `<span class="abadge st-${stOf(u)}"><i></i>${stOf(u) === "active" ? b("نشط", "Active") : b("موقوف", "Suspended")}</span>`;
  const avatar = (u, big) => `<span class="av ${big ? "lg" : ""}" data-av="${esc(u.id)}" aria-hidden="true">${esc(initials(u))}</span>`;
  const toast = (msg, bad) => { const t = $("#adm-toast"); if (!t) return; t.textContent = msg; t.className = "adm-toast show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = "adm-toast"), 3200); };
  const errMsg = (e) => { const m = String((e && e.message) || e), l = m.toLowerCase(); return l.includes("captcha") ? b("تعذّر التحقق الأمني، أعد المحاولة.", "Security check failed, please try again.") : l.includes("already registered") || l.includes("already been registered") ? b("هذا البريد مسجَّل مسبقًا.", "This email is already registered.") : l.includes("rate limit") ? b("تم تجاوز الحد المؤقت للمحاولات. أعد المحاولة بعد قليل.", "Temporary limit reached. Try again shortly.") : l.includes("demote the admin first") ? b("أزل صلاحية المدير أولًا قبل الحذف.", "Remove admin rights before deleting.") : l.includes("yourself") || l.includes("your own") ? b("لا يمكنك تنفيذ هذا الإجراء على حسابك.", "You can't do this on your own account.") : m; };

  /* ---------- الهيكل العام ---------- */
  /* ترتيب أقسام اللوحة: قابل للسحب والإفلات (Alt+↑/↓ بلوحة المفاتيح) ويُحفظ على هذا الجهاز */
  /* (SEB وفحص المنصة وتقرير التطوير نُقلت إلى «إدارة النظام»؛ أي مفتاح قديم محفوظ منها يُتجاهل في navOrder) */
  const NAVKEY = "adm.nav.v1", NAVDEF = ["overview", "users", "subs", "courses", "articles", "stats"];
  const navOrder = () => { let sv = []; try { sv = JSON.parse(localStorage.getItem(NAVKEY) || "[]"); } catch (z) {} sv = Array.isArray(sv) ? sv.filter((k) => NAVDEF.includes(k)) : []; return ["overview", ...[...new Set([...sv, ...NAVDEF])].filter((k) => k !== "overview")]; };
  const saveNav = (o) => { try { localStorage.setItem(NAVKEY, JSON.stringify(o)); } catch (z) {} };
  function sidebar() {
    const all = { stats: ["chart", b("إحصائيات المنصة", "Platform statistics"), null], overview: ["chart", b("نظرة عامة", "Overview"), null], users: ["users", b("المستخدمون", "Users"), S.users.length], subs: ["lock", b("الاشتراكات", "Subscriptions"), S.subs.length], courses: ["book", b("إدارة الدورات", "Courses"), window.KADM ? KADM.count() : 0], articles: ["globe", b("مركز المعرفة", "Knowledge Center"), S.arts.length] };
    return `<aside class="adm-side"><div class="adm-brandrow"><h2 class="adm-brand"><span>${ic("shield", 22)}</span>${b("لوحة الإدارة", "Admin Panel")}</h2>${window.NOTIF ? window.NOTIF.bell() : ""}</div><div class="adm-sidecard"><nav aria-label="${b("أقسام الإدارة", "Admin sections")}">${navOrder().map((k) => { const [i, l, n] = all[k]; return `<button type="button" class="adm-nav ${S.section === k ? "on" : ""}" data-sec="${k}" ${k === "overview" ? "" : 'draggable="true"'} ${S.section === k ? 'aria-current="page"' : ""} ${k === "overview" ? "" : `title="${b("اسحب لإعادة الترتيب", "Drag to reorder")}"`}>${ic(i, 18)}<span>${l}</span>${n == null ? "" : `<em>${N(n)}</em><i class="adm-grip" aria-hidden="true">⋮⋮</i>`}</button>`; }).join("")}${window.ASYS && window.ASYS.mainNav ? window.ASYS.mainNav(S.section) : ""}</nav>${window.ASYS ? window.ASYS.navHtml(S.section) : ""}${window.AAI ? window.AAI.navHtml(S.section) : ""}<p class="adm-hintnav">${b("اسحب أي قسم لإعادة ترتيب اللوحة", "Drag a section to reorder")}</p><a class="adm-back" href="#/dashboard">${ic("arrow", 16, "flip")} ${b("لوحتي", "My dashboard")}</a></div></aside>`;
  }
  /* مسار التنقل داخل لوحة الإدارة: لوحة الإدارة › القسم › الدورة › التبويب › الصفحة الحالية */
  function adminCrumbs() {
    const L = { stats: b("إحصائيات المنصة", "Platform statistics"), overview: b("نظرة عامة", "Overview"), users: b("المستخدمون", "Users"), subs: b("الاشتراكات", "Subscriptions"), courses: b("إدارة الدورات", "Courses"), articles: b("مركز المعرفة", "Knowledge Center") };
    const it = [{ l: b("لوحة الإدارة", "Admin"), bc: "sec:users" }, { l: L[S.section] || (window.ASYS && window.ASYS.label(S.section)) || (window.AAI && window.AAI.label(S.section)) || S.section, bc: "sec:" + S.section }];
    if (window.ASYS && window.ASYS.isSys(S.section) && !window.ASYS.isMain(S.section)) it.splice(1, 0, { l: b("إدارة النظام", "System Administration"), bc: "sec:sys:health" });
    if (window.AAI && window.AAI.isAi(S.section)) it.splice(1, 0, { l: b("إدارة المساعد الذكي", "AI Assistant Management"), bc: "sec:ai:overview" });
    if (S.section === "courses" && window.KADM) KADM.crumbs().forEach((c) => it.push({ l: c.l, bc: "kadm:" + c.go }));
    if (it.length === 2 && (S.section === "users" || S.section === "overview")) it.splice(1, 1);
    return it.length > 1 ? '<nav class="adm-crumbs no-print" aria-label="breadcrumb">' + window.BC.html(it.map((x, i) => ({ l: x.l, bc: i < it.length - 1 ? x.bc : "" }))) + "</nav>" : "";
  }
  /* تحديث شريط المسار فقط (عند تنقّل داخلي لا يعيد رسم اللوحة كلها) */
  window.ADMCRUMB = () => { const el = document.querySelector(".adm-crumbs"), html = adminCrumbs(); if (el) { if (html) el.outerHTML = html; else el.remove(); } else if (html) { const m = document.querySelector(".adm-main"); if (m) m.insertAdjacentHTML("afterbegin", html); } };
  function draw() {
    /* أقسام نُقلت إلى «إدارة النظام» (seb / diag / devlog): أي كود أو رابط قديم يضبطها يُحوَّل إلى صفحتها الجديدة بدل عرض فراغ */
    if (window.ASYS) S.section = window.ASYS.redirect(S.section);
    if (S.section === "certs") S.section = "courses"; /* الشهادات صارت تبويبًا داخل كل دورة */
    view.innerHTML = `<section class="adm-wrap"><div class="wrap wide"><div class="adm">${sidebar()}<div class="adm-main">${adminCrumbs()}${window.ASYS && window.ASYS.isSys(S.section) ? window.ASYS.view(S.section) : window.AAI && window.AAI.isAi(S.section) ? window.AAI.view(S.section) : S.section === "overview" && window.AOV ? window.AOV.view() : S.section === "users" ? usersView() : S.section === "subs" ? subsView() : S.section === "courses" ? window.KADM.view() : S.section === "stats" && window.ASTATS ? window.ASTATS.view() : articlesView()}</div></div></div></section><div id="adm-toast" class="adm-toast" role="status" aria-live="polite"></div>`;
    if (S.section === "overview" && window.AOV) AOV.wire(view); else if (S.section === "subs") { if (S.subsTab === "requests" && window.ASUBREQ) window.ASUBREQ.wire(view.querySelector("#sr-host")); else { refreshSubs(); if (window.ASUBREQ) window.ASUBREQ.preload(); } } else refreshTable();
    if (S.section === "courses" && window.ACERT) ACERT.wire(view);
    if (S.section === "stats" && window.ASTATS) ASTATS.wire(view);
    if (S.section === "articles" && S.kf === "trial" && window.ATRIAL) ATRIAL.wire(view);
    if (window.NOTIF) window.NOTIF.bind();
    if (window.ASYS) { window.ASYS.wire(view, S.section); window.ASYS.syncHash(S.section); }
    if (window.AAI) { window.AAI.syncHash(S.section); window.AAI.wire(view, S.section); }
  }

  /* ---------- المستخدمون ---------- */
  function usersView() {
    const active = S.users.filter((u) => stOf(u) === "active").length, admins = S.users.filter((u) => u.role === "admin").length, susp = S.users.length - active, learning = S.users.filter((u) => lessonsCount(u.id) > 0).length;
    const st = (n, l, i) => `<div class="adm-stat"><span class="si">${ic(i, 18)}</span><div><b>${N(n)}</b><small>${l}</small></div></div>`;
    const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`;
    return `<header class="adm-head"><div><h1>${b("المستخدمون", "Users")}</h1><p>${b("أدر الحسابات وتابع نشاط التعلم والصلاحيات من مكان واحد.", "Manage accounts, learning activity and permissions in one place.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-line" data-act="import">${ic("upload", 18)} ${b("استيراد", "Import")}</button><button type="button" class="btn btn-line" data-act="export">${ic("download", 18)} ${b("تصدير", "Export")}</button><button type="button" class="btn btn-line" data-act="print">${ic("printer", 18)} ${b("طباعة", "Print")}</button><button type="button" class="btn btn-gold" data-act="add">${ic("userplus", 18)} ${b("إضافة مستخدم", "Add User")}</button></div></header>
      <div class="adm-stats">${st(S.users.length, b("إجمالي المستخدمين", "Total users"), "users")}${st(active, b("حسابات نشطة", "Active accounts"), "check")}${st(learning, b("يتعلمون الآن", "Learning"), "book")}${st(admins, b("مديرون", "Admins"), "shield")}${st(susp, b("موقوفون", "Suspended"), "ban")}</div>
      <div class="adm-split ${S.sel ? "has-sel" : ""}"><div class="adm-list">
        <div class="adm-tools"><label class="adm-search">${ic("search", 18)}<input id="q" type="search" autocomplete="off" value="${esc(S.q)}" placeholder="${b("ابحث بالاسم أو البريد أو الهاتف", "Search by name, email or phone")}" aria-label="${b("بحث", "Search")}"></label>
          <select id="f-role" aria-label="${b("تصفية بالدور", "Filter by role")}">${opt("all", b("كل الأدوار", "All roles"), S.role)}${opt("user", b("مستخدم", "User"), S.role)}${opt("learner", b("متدرب", "Learner"), S.role)}${opt("past", b("متدرب سابق", "Former learner"), S.role)}${opt("admin", b("مدير", "Admin"), S.role)}</select>
          <select id="f-status" aria-label="${b("تصفية بالحالة", "Filter by status")}">${opt("all", b("كل الحالات", "All statuses"), S.status)}${opt("active", b("نشط", "Active"), S.status)}${opt("suspended", b("موقوف", "Suspended"), S.status)}</select>
          <select id="f-sort" aria-label="${b("الترتيب", "Sort")}">${opt("new", b("الأحدث", "Newest"), S.sort)}${opt("old", b("الأقدم", "Oldest"), S.sort)}${opt("name", b("الاسم", "Name"), S.sort)}${opt("active", b("الأكثر نشاطًا", "Most active"), S.sort)}</select></div>
        <div id="adm-table"></div></div>${S.sel ? detailsPanel() : ""}</div>${S.sel ? '<div class="adm-backdrop" data-act="close"></div>' : ""}`;
  }
  function refreshTable() {
    const box = $("#adm-table"); if (!box) return;
    const list = visible(), pages = Math.max(1, Math.ceil(list.length / S.per)); if (S.page > pages) S.page = pages;
    const slice = list.slice((S.page - 1) * S.per, S.page * S.per), others = slice.filter((u) => u.id !== C.user.id);
    prunePick("u", list);
    box.innerHTML = slice.length
      ? `${bulkBar("u", list.filter((u) => u.id !== C.user.id))}<div class="adm-tblw"><table class="adm-tbl"><thead><tr>${pickHead("u", others)}<th>${b("رمز المستخدم", "User code")}</th><th>${b("المستخدم", "User")}</th><th class="hide-m">${b("الهاتف", "Phone")}</th><th class="hide-m">${b("الدولة / المدينة", "Country / city")}</th><th>${b("الدور", "Role")}</th><th>${b("حالة الحساب", "Account")}</th><th class="hide-m col-joined">${b("تاريخ التسجيل", "Registered")}</th><th class="col-a">${b("إجراءات", "Actions")}</th></tr></thead><tbody>${slice.map(rowHtml).join("")}</tbody></table></div>
        <div class="adm-pg"><span>${b("عرض", "Showing")} ${N((S.page - 1) * S.per + 1)}–${N(Math.min(S.page * S.per, list.length))} ${b("من", "of")} ${N(list.length)}</span><div><button type="button" class="btn btn-line sm" data-page="${S.page - 1}" ${S.page <= 1 ? "disabled" : ""}>${b("السابق", "Prev")}</button><button type="button" class="btn btn-line sm" data-page="${S.page + 1}" ${S.page >= pages ? "disabled" : ""}>${b("التالي", "Next")}</button></div></div>`
      : `<div class="adm-empty">${ic("users", 32)}<h3>${b("لا يوجد مستخدمون مطابقون", "No matching users")}</h3><p>${b("جرّب تغيير البحث أو التصفية.", "Try changing the search or filters.")}</p></div>`;
  }
  /* اشتراك المستخدم الأساسي: الفعّال ثم المعلّق ثم المنتهي ثم الملغى؛ وعند التساوي الأبعد انتهاءً */
  const RANK = { active: 0, pending: 1, expired: 2, cancelled: 3 };
  const subList = (uid) => S.subs.filter((s) => s.user_id === uid).sort((a, c) => RANK[eff(a)] - RANK[eff(c)] || (c.expires_at ? new Date(c.expires_at).getTime() : Infinity) - (a.expires_at ? new Date(a.expires_at).getTime() : Infinity));
  function subCells(u) {
    const l = u.role === "admin" ? [] : subList(u.id), s = l[0];
    if (!s) return `<td><span class="adm-muted">${u.role === "admin" ? "—" : b("بدون اشتراك", "No subscription")}</span></td><td class="hide-m">—</td><td class="hide-m">—</td>`;
    const p = progOf(s.program_id), e = eff(s), more = l.length > 1 ? ` <small>+${N(l.length - 1)}</small>` : "";
    return `<td>${subBadge(e)}${more}<small class="adm-sub-prog">${esc(p ? p.code.replace(/[®™]/g, "") : s.program_id)}</small></td><td class="hide-m">${s.expires_at ? fmtD(s.expires_at) : b("مفتوح", "Open")}</td><td class="hide-m ${e === "active" && s.expires_at && new Date(s.expires_at) - Date.now() < 7 * 864e5 ? "adm-soon" : ""}">${remain(s)}</td>`;
  }
  function rowHtml(u) {
    const self = u.id === C.user.id;
    return `<tr data-id="${esc(u.id)}" class="${S.sel === u.id ? "sel" : ""}">${self ? `<td class="col-pick"></td>` : pickCell("u", u.id, uname(u))}<td class="adm-code" dir="ltr">${esc(userNo(u) || "—")}</td><td><button type="button" class="adm-ucell" data-id="${esc(u.id)}">${avatar(u)}<span><b>${esc(uname(u))}${self ? ` <em class="you">${b("أنت", "You")}</em>` : ""}</b><small dir="ltr">${esc(u.email || "")}</small></span></button></td>
      <td class="hide-m"><span dir="ltr" class="adm-phone">${u.phone ? esc(u.phone) : `<span class="adm-muted">—</span>`}</span></td><td class="hide-m">${u.country || u.city ? esc([u.country, u.city].filter(Boolean).join(" / ")) : `<span class="adm-muted">—</span>`}</td><td>${roleBadge(u)}</td><td>${statusBadge(u)}</td>
      <td class="hide-m col-joined">${fmtD(u.created_at)}</td>
      <td class="col-a"><div class="adm-qa"><button type="button" class="btn btn-line sm" data-do="view" data-id="${esc(u.id)}" title="${b("عرض التفاصيل", "View details")}" aria-label="${b("عرض التفاصيل", "View details")}">${ic("user", 15)}</button>${self ? "" : `<button type="button" class="btn btn-line sm ${stOf(u) === "active" ? "warn" : "ok"}" data-do="status" data-id="${esc(u.id)}" title="${stOf(u) === "active" ? b("إيقاف الحساب", "Suspend") : b("تفعيل الحساب", "Activate")}" aria-label="${stOf(u) === "active" ? b("إيقاف الحساب", "Suspend") : b("تفعيل الحساب", "Activate")}">${ic(stOf(u) === "active" ? "ban" : "check", 15)}</button><button type="button" class="btn btn-line sm danger" data-do="delete" data-id="${esc(u.id)}" title="${b("حذف المستخدم", "Delete user")}" aria-label="${b("حذف المستخدم", "Delete user")}">${ic("trash", 15)}</button>`}</div><div class="kebab"><button type="button" class="kb" data-menu="${esc(u.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button>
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
    const tabs = [["overview", b("نظرة عامة", "Overview")], ["account", b("بيانات الحساب", "Account")], ["controls", b("التحكم", "Controls")]];
    return `<aside class="adm-panel" aria-label="${b("تفاصيل المستخدم", "User details")}"><header class="adm-ph">${avatar(u, true)}<div class="adm-pt"><h2>${esc(uname(u))}</h2><p dir="ltr">${esc(u.email || "")}</p><div class="badges">${roleBadge(u)}${statusBadge(u)}</div></div><button type="button" class="adm-x" data-act="close" aria-label="${b("إغلاق", "Close")}">${ic("close", 20)}</button></header>
      <div class="adm-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="${S.tab === k ? "on" : ""}" aria-selected="${S.tab === k}" data-tab="${k}">${l}</button>`).join("")}</div>
      <div class="adm-pbody">${panelBody(u)}</div></aside>`;
  }
  function panelBody(u) {
    const self = u.id === C.user.id;
    if (S.tab === "overview") {
      const k = (n, l, i) => `<div class="adm-k"><span>${ic(i, 18)}</span><b>${N(n)}</b><small>${l}</small></div>`;
      return `<div class="adm-ks">${k(lessonsCount(u.id), b("دروس مكتملة", "Lessons done"), "book")}${k(quizzesPassed(u.id), b("اختبارات ناجحة", "Quizzes passed"), "check")}${k(coursesCompleted(u.id), b("وحدات مكتملة", "Units completed"), "trophy")}</div>
        <dl class="adm-dl"><div><dt>${b("رقم المستخدم", "User no.")}</dt><dd dir="ltr">${esc(userNo(u) || "—")}</dd></div><div><dt>${b("أرقام المتدرب", "Trainee numbers")}</dt><dd>${tnBadges(u) || "—"}</dd></div><div><dt>${b("البريد", "Email")}</dt><dd dir="ltr">${esc(u.email || "—")}</dd></div><div><dt>${b("الهاتف", "Phone")}</dt><dd dir="ltr">${esc(u.phone || "—")}</dd></div><div><dt>${b("الدولة / المدينة", "Country / city")}</dt><dd>${esc([u.country, u.city].filter(Boolean).join(" / ") || "—")}</dd></div><div><dt>${b("تاريخ التسجيل", "Joined")}</dt><dd>${fmtD(u.created_at)}</dd></div><div><dt>${b("آخر نشاط", "Last activity")}</dt><dd>${fmtD(S.d.last[u.id])}</dd></div><div><dt>${b("الدور", "Role")}</dt><dd>${roleBadge(u)}</dd></div><div><dt>${b("الحالة", "Status")}</dt><dd>${statusBadge(u)}</dd></div></dl>`;
    }
    if (S.tab === "account") {
      return `<form id="acct" class="adm-form"><label for="ac-n">${b("الاسم الكامل", "Full name")}</label><input id="ac-n" type="text" maxlength="80" dir="ltr" lang="en" value="${esc(u.full_name || "")}">
        <label for="ac-p">${b("رقم الهاتف", "Phone number")}</label><input id="ac-p" type="tel" dir="ltr" maxlength="25" placeholder="+218…" value="${esc(u.phone || "")}">
        <div class="adm-2c"><div><label for="ac-c">${b("الدولة", "Country")}</label><select id="ac-c">${window.countryOptions(u.country || "", isAr())}</select></div><div><label for="ac-ci">${b("المدينة", "City")}</label><input id="ac-ci" type="text" maxlength="60" value="${esc(u.city || "")}"></div></div>
        <label for="ac-e">${b("البريد الإلكتروني", "Email")}</label><input id="ac-e" type="text" dir="ltr" value="${esc(u.email || "")}" readonly><p class="hint">${b("البريد للقراءة فقط.", "Email is read-only.")}</p>
        <label for="ac-d">${b("تاريخ التسجيل", "Registration date")}</label><input id="ac-d" type="date" max="${ymd(new Date())}" value="${u.created_at ? ymd(u.created_at) : ""}"><p class="hint">${b("يمكنك تعديل تاريخ تسجيل المتدرب (للتسجيل اليدوي أو التصحيح).", "You can edit the registration date (for manual registration or corrections).")}</p>
        <label for="ac-id">${b("معرّف الحساب", "Account ID")}</label><input id="ac-id" type="text" dir="ltr" value="${esc(userNo(u) || "—")}" readonly>
        <p id="ac-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-act="reset">${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ التغييرات", "Save changes")}</button></div></form>`;
    }
    if (S.tab === "subs") {
      const list = subList(u.id);
      return `<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-uact="sub-add">${ic("plus", 16)} ${b("إضافة اشتراك", "Add subscription")}</button></div>${list.length ? list.map((s) => { const e = eff(s); return `<article class="adm-subc"><header><b lang="ar">${esc(cTitle(s.program_id))}</b>${subBadge(e)}</header>
        <dl class="adm-dl"><div><dt>${b("رقم المتدرب", "Trainee no.")}</dt><dd>${window.tnBadge(s.program_id, courseNo(s.user_id, s.program_id))}</dd></div><div><dt>${b("الخطة", "Plan")}</dt><dd>${planLbl(s.plan)}</dd></div><div><dt>${b("البدء", "Start")}</dt><dd>${fmtD(s.starts_at)}</dd></div><div><dt>${b("الانتهاء", "Expiry")}</dt><dd>${s.expires_at ? fmtD(s.expires_at) : b("مفتوح", "Open")}</dd></div><div><dt>${b("المتبقي", "Time left")}</dt><dd>${remain(s)}</dd></div></dl>
        <div class="adm-fa"><button type="button" class="btn btn-line sm" data-uact="sub-edit" data-sid="${esc(s.id)}">${ic("edit", 15)} ${b("تعديل", "Edit")}</button>${e === "cancelled" ? `<button type="button" class="btn btn-gold sm" data-uact="sub-reactivate" data-sid="${esc(s.id)}">${b("إعادة التفعيل", "Reactivate")}</button>` : `<button type="button" class="btn btn-gold sm" data-uact="sub-extend" data-sid="${esc(s.id)}">${e === "expired" ? b("تجديد", "Renew") : b("تمديد", "Extend")}</button><button type="button" class="btn btn-line sm" data-uact="sub-cancel" data-sid="${esc(s.id)}">${b("إلغاء", "Cancel")}</button>`}</div></article>`; }).join("") : `<div class="adm-empty sm">${ic("lock", 28)}<p>${b("لا اشتراكات لهذا المستخدم.", "No subscriptions for this user.")}</p></div>`}`;
    }
    const lock = self ? `<p class="hint">${b("هذا حسابك، فبعض الإجراءات معطّلة حمايةً لك من فقدان الوصول.", "This is your account, so some actions are disabled to protect your access.")}</p>` : "";
    return `<div class="adm-ctl"><section><h3>${b("الدور", "Role")}</h3><p>${b("المدير يصل إلى لوحة الإدارة ويدير المستخدمين والمقالات.", "Admins can access this workspace and manage users and articles.")}</p><div class="adm-row"><select id="ct-role" ${self ? "disabled" : ""}><option value="learner" ${u.role === "learner" ? "selected" : ""}>${b("مستخدم", "User")}</option><option value="admin" ${u.role === "admin" ? "selected" : ""}>${b("مدير", "Admin")}</option></select><button type="button" class="btn btn-line sm" data-act="role" ${self ? "disabled" : ""}>${b("تطبيق", "Apply")}</button></div></section>
      <section><h3>${b("حالة الحساب", "Account status")}</h3><p>${stOf(u) === "active" ? b("الحساب نشط. الإيقاف يمنع حفظ التقدم والنتائج.", "Account is active. Suspending blocks saving progress and results.") : b("الحساب موقوف حاليًا.", "Account is currently suspended.")}</p><button type="button" class="btn btn-line sm" data-act="status" ${self ? "disabled" : ""}>${stOf(u) === "active" ? b("إيقاف الحساب", "Suspend account") : b("تفعيل الحساب", "Activate account")}</button></section>
      <section><h3>${b("كلمة المرور", "Password")}</h3><p>${b("لا يمكن عرض كلمة مرور أي مستخدم: تُخزَّن مشفّرة بطريقة أحادية الاتجاه ولا يعرفها أحد، ولا نحتفظ بنسخة قابلة للقراءة. يمكنك إرسال رابط استعادة إلى بريده، أو تعيين كلمة مرور جديدة له وتسليمها إليه.", "A user's password can't be viewed: it is stored as a one-way hash and nobody, including you, can read it. You can email a reset link, or set a new password and hand it over.")}</p>
        <div class="adm-row"><button type="button" class="btn btn-line sm" data-act="pw-reset" ${!u.email ? "disabled" : ""}>${ic("mail", 16)} ${b("إرسال رابط استعادة", "Send reset link")}</button><button type="button" class="btn btn-gold sm" data-act="pw-set" ${u.role === "admin" && !self ? "disabled" : ""}>${ic("lock", 16)} ${b("تعيين كلمة مرور جديدة", "Set new password")}</button></div>${u.role === "admin" && !self ? `<p class="hint">${b("لا يمكن تغيير كلمة مرور مدير آخر من هنا.", "You can't change another admin's password here.")}</p>` : ""}</section>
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
  /* فحص كلمة المرور في التسريبات المعروفة (js/pwned.js): في الإدارة تنبيه فقط ولا يمنع أي إجراء؛ لا يرمي أبدًا */
  const leakCheck = (pw) => (window.pwnedCount ? window.pwnedCount(pw) : Promise.resolve(0));
  /* إنشاء حساب على الخادم عبر Edge Function «admin-create-user» (service role بعد التحقق من أن المستدعي مدير).
     لا يمر بـsignUp من المتصفح، فيبقى يعمل عند تفعيل حماية CAPTCHA في Supabase Auth. يُرجع معرّف المستخدم الجديد. */
  async function createUserFn(body) {
    const cfg = window.SUPABASE_CFG, expired = () => new Error(b("انتهت الجلسة. سجّل الدخول مجددًا.", "Your session expired. Please log in again."));
    const { data: sd } = await db.auth.getSession(); const tok = sd && sd.session && sd.session.access_token;
    if (!tok) throw expired();
    let res;
    try { res = await fetch(cfg.url + "/functions/v1/admin-create-user", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(body) }); }
    catch (z) { throw new Error(b("تعذّر الاتصال بالخادم. تحقق من الاتصال وأعد المحاولة.", "Could not reach the server. Check your connection and try again.")); }
    let j = {}; try { j = await res.json(); } catch (z) { /* ignore */ }
    if (res.ok && j && j.id) { createUserFn.mailFailed = j.email_sent === false; return j.id; }
    if (res.status === 409) throw new Error("already registered");
    if (res.status === 401) throw expired();
    if (res.status === 403) throw new Error(b("هذا الإجراء متاح للمدير فقط.", "Only admins can do this."));
    if (res.status === 429) throw new Error("rate limit");
    if (res.status === 400 && j.error === "invalid email") throw new Error(b("بريد غير صالح.", "Invalid email."));
    if (res.status === 400 && j.error === "invalid password") throw new Error(b("كلمة المرور يجب أن تكون من 8 إلى 72 حرفًا.", "The password must be 8 to 72 characters."));
    throw new Error(b("تعذّر إنشاء المستخدم", "Could not create the user") + " (" + (j.error || "HTTP " + res.status) + ")");
  }
  /* pre (اختياري): تعبئة مسبقة من متدرب الشركة، وpre.done(uid) بعد الإنشاء */
  function addUserDlg(pre) {
    const d = dialog(`<form class="adm-dlgf" id="addf"><h3>${b("إضافة مستخدم", "Add User")}</h3><p>${b("يُنشأ الحساب فورًا ويستطيع صاحبه الدخول بالبريد وكلمة المرور.", "The account is created immediately and can log in with this email and password.")}</p>
      <label for="n-name">${b("الاسم الكامل", "Full name")}</label><input id="n-name" type="text" required maxlength="80" autocomplete="off" dir="ltr" lang="en" placeholder="AHMED MOHAMED ALI"><p class="hint">${b("بالإنجليزية مطابقًا لجواز السفر (يظهر على الشهادة).", "In English, exactly as on the passport (shown on the certificate).")}</p>
      <label for="n-email">${b("البريد الإلكتروني", "Email")}</label><input id="n-email" type="email" required dir="ltr" autocomplete="off">
      <label for="n-phone">${b("رقم الهاتف (اختياري)", "Phone (optional)")}</label><input id="n-phone" type="tel" dir="ltr" maxlength="25" autocomplete="off" placeholder="+218…">
      <div class="adm-2c"><div><label for="n-co">${b("الدولة (اختياري)", "Country (optional)")}</label><select id="n-co">${window.countryOptions("", isAr())}</select></div><div><label for="n-ci">${b("المدينة (اختياري)", "City (optional)")}</label><input id="n-ci" type="text" maxlength="60"></div></div>
      <label for="n-pass">${b("كلمة المرور (10 أحرف فأكثر)", "Password (10+ characters)")}</label><input id="n-pass" type="password" required minlength="10" dir="ltr" autocomplete="new-password">
      <label class="chk"><input type="checkbox" id="n-mail" checked> <span>${b("إرسال البريد والرمز إلى صاحب الحساب", "Email the login details to the account owner")}</span></label>
      <label for="n-role">${b("الدور", "Role")}</label><select id="n-role"><option value="learner">${b("مستخدم", "User")}</option><option value="admin">${b("مدير", "Admin")}</option></select>
      <label for="n-reg">${b("تاريخ التسجيل (اختياري؛ الافتراضي اليوم)", "Registration date (optional; defaults to today)")}</label><input id="n-reg" type="date" max="${ymd(new Date())}">
      <p id="n-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("إنشاء المستخدم", "Create user")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    /* رمز حساب المدير لا يُرسل بالبريد أبدًا */
    $("#n-role", d).onchange = (ev) => { const m = $("#n-mail", d), adm = ev.target.value === "admin"; m.disabled = adm; m.checked = !adm; };
    if (pre) { $("#n-name", d).value = pre.name || ""; $("#n-email", d).value = pre.email || ""; $("#n-phone", d).value = pre.phone || ""; const r = $("#n-role", d); r.value = "learner"; r.disabled = true; }
    $("#addf", d).onsubmit = async (e) => {
      e.preventDefault(); const btn = $("[type=submit]", d), err = $("#n-err", d); err.textContent = ""; btn.disabled = true;
      try {
        const fullName = window.passportName($("#n-name", d).value); if (!fullName) throw new Error(window.passportNameMsg(isAr()));
        const leak = leakCheck($("#n-pass", d).value); /* يعمل بالتوازي مع إنشاء الحساب ولا يؤخّره */
        const uid = await createUserFn({ email: $("#n-email", d).value.trim(), password: $("#n-pass", d).value, full_name: fullName, phone: /^[0-9+() -]{5,25}$/.test($("#n-phone", d).value.trim()) ? $("#n-phone", d).value.trim() : "", country: $("#n-co", d).value, city: $("#n-ci", d).value.trim(), send_login: $("#n-mail", d).checked && $("#n-role", d).value !== "admin" ? "1" : "0" });
        const mailFailed = createUserFn.mailFailed;
        if ($("#n-role", d).value === "admin") await rpc("admin_set_role", { target: uid, new_role: "admin" });
        const regV = $("#n-reg", d).value; let warn = mailFailed ? b("لم تُرسل رسالة بيانات الدخول؛ سلّمه الرمز بنفسك.", "The login email was not sent; give them the password yourself.") : "";
        if (regV) { try { await rpc("admin_set_registration_date", { target: uid, new_date: startISO(regV) }); } catch (z) { warn = (warn ? warn + " · " : "") + errMsg(z); } }
        d.close(); await refresh(); if (pre && pre.done) await pre.done(uid);
        if ((await leak) > 0) warn = (warn ? warn + " · " : "") + b("كلمة المرور ظهرت في تسريبات بيانات معروفة؛ يُنصح بتغييرها.", "the password appeared in known data breaches; changing it is recommended.");
        toast(warn ? b("تم إنشاء المستخدم لكن: ", "User created, but: ") + warn : b("تم إنشاء المستخدم.", "User created."), !!warn);
      } catch (x) { err.textContent = errMsg(x); btn.disabled = false; }
    };
  }
  const genPass = () => { const al = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", a = new Uint32Array(12); crypto.getRandomValues(a); return Array.from(a, (x) => al[x % al.length]).join(""); };
  function passwordDlg(u) {
    const d = dialog(`<form class="adm-dlgf" id="pwf"><h3>${b("تعيين كلمة مرور جديدة", "Set a new password")}</h3><p><b>${esc(uname(u))}</b> · <span dir="ltr">${esc(u.email || "")}</span></p>
      <label for="pw-v">${b("كلمة المرور الجديدة (10 أحرف فأكثر)", "New password (10+ characters)")}</label><div class="adm-row"><input id="pw-v" type="text" dir="ltr" minlength="10" maxlength="72" required autocomplete="off" value="${esc(genPass())}"><button type="button" class="btn btn-line sm" id="pw-gen">${b("توليد", "Generate")}</button></div>
      <p class="hint">${b("سيُنهى تسجيل دخول المستخدم الحالي في أجهزته ويحتاج الدخول بالكلمة الجديدة. سلّمها له بقناة آمنة؛ لن تظهر لك مرة أخرى بعد الحفظ.", "The user's current sessions end and they must log in with the new password. Hand it over securely; it won't be shown again after saving.")}</p>
      <p id="pw-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ كلمة المرور", "Save password")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close(); $("#pw-gen", d).onclick = () => { $("#pw-v", d).value = genPass(); };
    $("#pwf", d).onsubmit = async (e) => {
      e.preventDefault(); const v = $("#pw-v", d).value, err = $("#pw-err", d), btn = $("[type=submit]", d); err.textContent = "";
      if (v.length < 10) { err.textContent = b("كلمة المرور 10 أحرف على الأقل.", "At least 10 characters."); return; }
      btn.disabled = true;
      try {
        const leak = leakCheck(v); /* بالتوازي مع الحفظ؛ تنبيه فقط */
        await rpc("admin_set_user_password", { target: u.id, new_password: v });
        $("#pwf", d).innerHTML = `<h3>${b("تم تعيين كلمة المرور", "Password set")}</h3><p>${b("سلّم هذه الكلمة للمستخدم الآن؛ لن تظهر مرة أخرى:", "Hand this to the user now; it won't be shown again:")}</p><div class="adm-row"><input id="pw-show" type="text" dir="ltr" readonly value="${esc(v)}"><button type="button" class="btn btn-line sm" id="pw-copy">${b("نسخ", "Copy")}</button></div><p id="pw-leak" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-gold sm" data-close>${b("تم", "Done")}</button></div>`;
        $("[data-close]", d).onclick = () => d.close(); $("#pw-copy", d).onclick = () => { try { navigator.clipboard.writeText(v); toast(b("تم النسخ.", "Copied.")); } catch (z) { $("#pw-show", d).select(); } };
        leak.then((n) => { const el = $("#pw-leak", d); if (n > 0 && el) el.textContent = b("تنبيه: كلمة المرور هذه ظهرت في تسريبات بيانات معروفة؛ يُنصح بتعيين غيرها (لم يُمنع الحفظ).", "Warning: this password appeared in known data breaches; consider setting a different one (saving was not blocked)."); });
      } catch (x) { err.textContent = errMsg(x); btn.disabled = false; }
    };
  }
  function articleDlg(x) {
    const ed = !!x, cats = window.KCATS.filter((k) => !k.noArticles), cur = ed ? x.category : (S.kf && S.kf !== "all" ? S.kf : "blog");
    const d = dialog(`<form class="adm-dlgf" id="artf"><h3>${ed ? b("تعديل المحتوى", "Edit content") : b("إضافة محتوى", "Add content")}</h3>
      <label for="a-c">${b("القسم", "Section")}</label><select id="a-c">${cats.map((k) => `<option value="${k.slug}" ${k.slug === cur ? "selected" : ""}>${esc(k.t[isAr() ? "ar" : "en"])}</option>`).join("")}</select>
      <label for="a-t">${b("العنوان (عربي)", "Title (Arabic)")}</label><input id="a-t" type="text" required maxlength="140" value="${esc(ed ? x.title_ar : "")}">
      <label for="a-te">${b("العنوان بالإنجليزية (اختياري)", "English title (optional)")}</label><input id="a-te" type="text" dir="ltr" maxlength="140" value="${esc(ed ? x.title_en || "" : "")}">
      <label for="a-s">${b("المعرّف (slug)", "Slug")}</label><input id="a-s" type="text" required pattern="[a-z0-9\\-]+" dir="ltr" placeholder="my-first-article" value="${esc(ed ? x.slug : "")}" ${ed ? "readonly" : ""}>
      <label for="a-m">${b("ملخص (عربي)", "Summary (Arabic)")}</label><textarea id="a-m" rows="2" maxlength="400">${esc(ed ? x.summary_ar || "" : "")}</textarea>
      <label for="a-me">${b("ملخص بالإنجليزية (اختياري)", "English summary (optional)")}</label><textarea id="a-me" rows="2" dir="ltr" maxlength="400">${esc(ed ? x.summary_en || "" : "")}</textarea>
      <label for="a-au">${b("الكاتب (اختياري)", "Author (optional)")}</label><input id="a-au" type="text" maxlength="120" placeholder="${b("م. أحمد الديب | Eng. Ahmed Aldeib", "Eng. Ahmed Aldeib")}" value="${esc(ed ? x.author_ar || "" : "")}">
      <label for="a-b">${b("نص المقال الكامل (HTML، عربي)", "Full article body (HTML, Arabic)")}</label><textarea id="a-b" rows="8" dir="auto" placeholder="&lt;p&gt;…&lt;/p&gt;">${esc(ed ? x.body_ar || "" : "")}</textarea>
      <label for="a-be">${b("نص المقال بالإنجليزية (HTML، اختياري)", "Article body in English (HTML, optional)")}</label><textarea id="a-be" rows="4" dir="ltr">${esc(ed ? x.body_en || "" : "")}</textarea>
      <label for="a-i">${b("رابط الصورة (اختياري)", "Image URL (optional)")}</label><input id="a-i" type="text" dir="ltr" placeholder="https://…" value="${esc(ed ? x.image_url || "" : "")}">
      <label class="chk"><input id="a-p" type="checkbox" ${ed && x.is_published ? "checked" : ""}> ${ed ? b("منشور للزوار", "Published to visitors") : b("نشر الآن", "Publish now")}</label>
      <p id="a-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${ed ? b("حفظ", "Save") : b("إضافة", "Add")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#artf", d).onsubmit = async (ev) => {
      ev.preventDefault(); const pub = $("#a-p", d).checked, err = $("#a-e", d); err.textContent = "";
      const img = $("#a-i", d).value.trim(); if (img && !/^(https:\/\/|assets\/)/.test(img)) { err.textContent = b("رابط الصورة يجب أن يبدأ بـ https.", "Image link must start with https."); return; }
      const row = { category: $("#a-c", d).value, title_ar: $("#a-t", d).value.trim(), title_en: $("#a-te", d).value.trim() || null, summary_ar: $("#a-m", d).value.trim() || null, summary_en: $("#a-me", d).value.trim() || null, image_url: img || null, author_ar: $("#a-au", d).value.trim() || null, body_ar: $("#a-b", d).value.trim() || null, body_en: $("#a-be", d).value.trim() || null, is_published: pub };
      if (pub && !(ed && x.published_at)) row.published_at = new Date().toISOString(); if (!pub && !ed) row.published_at = null;
      const { error } = ed ? await db.from("articles").update(row).eq("slug", x.slug) : await db.from("articles").insert({ ...row, slug: $("#a-s", d).value.trim() });
      if (error) { err.textContent = errMsg(error); return; }
      d.close(); if (window.CLOUD.loadArticles) await window.CLOUD.loadArticles(); await refresh(); toast(ed ? b("تم حفظ المحتوى.", "Content saved.") : b("تمت إضافة المحتوى.", "Content added."));
    };
  }

  function printSubs() {
    const list = subsVisible();
    if (!list.length) return toast(b("لا يوجد مشتركون للطباعة.", "No subscribers to print."), true);
    const box = document.createElement("div"); box.id = "adm-print";
    box.innerHTML = `<h1>${b("قائمة المشتركين", "Subscribers list")}</h1><p>${fmtD(new Date())} · ${N(list.length)} ${b("اشتراك", "subscriptions")}</p>
      <table><thead><tr><th>#</th><th>${b("رقم المتدرب", "Trainee no.")}</th><th>${b("المشترك", "Subscriber")}</th><th>${b("البريد", "Email")}</th><th>${b("البرنامج", "Program")}</th><th>${b("الخطة", "Plan")}</th><th>${b("الحالة", "Status")}</th><th>${b("البدء", "Start")}</th><th>${b("الانتهاء", "Expiry")}</th><th>${b("المتبقي", "Remaining")}</th></tr></thead>
      <tbody>${list.map((s, i) => { const u = userOf(s.user_id); return `<tr><td>${N(i + 1)}</td><td dir="ltr">${esc(regNo(s))}</td><td>${esc(uname(u))}</td><td dir="ltr">${esc(u.email || "")}</td><td>${esc(cTitle(s.program_id))}</td><td>${planLbl(s.plan)}</td><td>${b(STL[eff(s)][0], STL[eff(s)][1])}</td><td>${fmtD(s.starts_at)}</td><td>${s.expires_at ? fmtD(s.expires_at) : "—"}</td><td>${remain(s)}</td></tr>`; }).join("")}</tbody></table>`;
    document.body.appendChild(box);
    const done = () => { box.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  }

  /* ---------- استيراد / تصدير / طباعة المستخدمين ---------- */
  const csvCell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csvText = (rows) => "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  const downloadCsv = (name, rows) => {
    const url = URL.createObjectURL(new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const downloadXlsx = (name, rows, sheet) => window.XLSXLITE.download(name, window.XLSXLITE.write(rows, { rtl: isAr(), sheet }));
  /* نافذة اختيار صيغة التصدير: Excel أو CSV أو PDF (طباعة → حفظ كـ PDF) */
  function exportChoice(title, base, rows, pdfFn) {
    const d = dialog(`<div class="adm-dlgf"><h3>${title}</h3><p>${N(rows.length - 1)} ${b("صفًا (حسب التصفية الحالية)", "rows (current filter)")}</p>
      <div class="x-expg"><button type="button" class="btn btn-gold" data-f="xlsx">${ic("download", 18)} Excel (.xlsx)</button><button type="button" class="btn btn-line" data-f="csv">${ic("download", 18)} CSV</button><button type="button" class="btn btn-line" data-f="pdf">${ic("printer", 18)} PDF</button></div>
      <p class="hint">${b("PDF: تُفتح نافذة الطباعة؛ اختر منها «حفظ كملف PDF».", "PDF: the print dialog opens; choose “Save as PDF”.")}</p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button></div></div>`);
    $("[data-close]", d).onclick = () => d.close();
    d.addEventListener("click", (e) => { const t = e.target.closest("[data-f]"); if (!t) return; const f = t.dataset.f; d.close();
      if (f === "xlsx") { try { downloadXlsx(base + "-" + today() + ".xlsx", rows); toast(b("تم تصدير ملف Excel.", "Excel file exported.")); } catch (x) { toast(errMsg(x), true); } }
      else if (f === "csv") { downloadCsv(base + "-" + today() + ".csv", rows); toast(b("تم تصدير ملف CSV.", "CSV file exported.")); }
      else pdfFn(); });
  }
  const userRows = () => visible().map((u) => [u.full_name || "", u.email || "", u.phone || "", [u.country, u.city].filter(Boolean).join(" / "), kindOf(u), stOf(u), u.created_at ? String(u.created_at).slice(0, 10) : "", lessonsCount(u.id), coursesCompleted(u.id), userNo(u), courseNos(u).join(" · ")]);
  function exportUsers() {
    const rows = userRows();
    if (!rows.length) return toast(b("لا يوجد مستخدمون للتصدير.", "No users to export."), true);
    exportChoice(b("تصدير المستخدمين", "Export users"), "users", [[b("الاسم", "Name"), b("البريد", "Email"), b("الهاتف", "Phone"), b("الدولة / المدينة", "Country / city"), b("الدور", "Role"), b("حالة الحساب", "Account status"), b("تاريخ التسجيل", "Registered"), b("دروس مكتملة", "Lessons done"), b("وحدات مكتملة", "Units done"), b("رقم المستخدم", "User no."), b("رقم المتدرب", "Trainee no.")], ...rows], printUsers);
  }
  /* ---- الاشتراكات: صفوف التصدير والاستيراد ---- */
  const subRows = () => subsVisible().map((s) => { const u = userOf(s.user_id); return [regNo(s), uname(u), u.email || "", cTitle(s.program_id) + (s.scope === "exams" ? " (" + (isAr() ? "الاختبارات فقط" : "Exams only") + ")" : ""), PLANS[s.plan] ? lang2(PLANS[s.plan]) : s.plan, lang2(STL[eff(s)]), s.starts_at ? String(s.starts_at).slice(0, 10) : "", s.expires_at ? String(s.expires_at).slice(0, 10) : "", s.expires_at ? (eff(s) === "cancelled" ? "" : dayDiff(s.expires_at)) : ""]; });
  const lang2 = (o) => (isAr() ? o[0] : o[1]);
  function exportSubs() {
    const rows = subRows(); if (!rows.length) return toast(b("لا اشتراكات للتصدير.", "No subscriptions to export."), true);
    exportChoice(b("تصدير الاشتراكات", "Export subscriptions"), "subscriptions", [[b("رقم المتدرب", "Trainee no."), b("المشترك", "Subscriber"), b("البريد", "Email"), b("البرنامج", "Program"), b("الخطة", "Plan"), b("الحالة", "Status"), b("تاريخ البدء", "Start date"), b("تاريخ الانتهاء", "Expiry date"), b("الأيام المتبقية", "Days left")], ...rows], printSubs);
  }
  const parseDateCell = (v) => { v = String(v == null ? "" : v).trim(); if (!v) return ""; if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); if (/^\d{5}(\.\d+)?$/.test(v)) { const dt = new Date(Math.round((+v - 25569) * 864e5)); return isNaN(dt) ? null : dt.toISOString().slice(0, 10); } const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(v); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); return null; };
  async function readSheet(f, max) { if (/\.xlsx$/i.test(f.name)) return window.XLSXLITE.read(await f.arrayBuffer(), max); return parseCsv(await f.text()); }
  function importSubsDlg() {
    const d = dialog(`<form class="adm-dlgf" id="isf"><h3>${b("استيراد اشتراكات", "Import subscriptions")}</h3>
      <p>${b("ارفع ملف Excel (.xlsx) أو CSV بالأعمدة: email وprogram (رمز البرنامج مثل pmp أو capm) وstart_date، واختياريًا status (active أو pending) وscope (full أو exams) وnotes. التواريخ بصيغة YYYY-MM-DD، والانتهاء بعد 6 أشهر من البدء تلقائيًا. المشترك يجب أن يكون مسجّلًا مسبقًا. الحد الأقصى ", "Upload an Excel (.xlsx) or CSV file with columns: email, program (program id such as pmp or capm), start_date, optionally status (active or pending), scope (full or exams) and notes. Dates as YYYY-MM-DD; expiry is set 6 months after the start. The subscriber must already be registered. Maximum ")}${N(IMPORT_MAX)}${b(" صفًا.", " rows.")}</p>
      <div class="adm-chips"><button type="button" class="btn btn-line sm" data-tx>${ic("download", 16)} ${b("قالب Excel", "Excel template")}</button><button type="button" class="btn btn-line sm" data-tc>${ic("download", 16)} ${b("قالب CSV", "CSV template")}</button></div>
      <label for="is-file">${b("الملف", "File")}</label><input id="is-file" type="file" accept=".xlsx,.csv,text/csv"><div id="is-prev" class="adm-iprev" aria-live="polite"></div>
      <p id="is-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm" disabled>${b("بدء الاستيراد", "Start import")}</button></div></form>`);
    const tpl = [["email", "program", "start_date", "status", "notes"], ["student@example.com", (allProgs()[0] || { id: "pmp" }).id, today(), "active", ""]];
    let valid = []; $("[data-close]", d).onclick = () => d.close(); $("[data-tx]", d).onclick = () => downloadXlsx("subscriptions-import-template.xlsx", tpl); $("[data-tc]", d).onclick = () => downloadCsv("subscriptions-import-template.csv", tpl);
    $("#is-file", d).onchange = async (ev) => {
      const f = ev.target.files[0], prev = $("#is-prev", d), err = $("#is-err", d), go = $("[type=submit]", d); err.textContent = ""; prev.innerHTML = ""; go.disabled = true; valid = []; if (!f) return;
      if (f.size > 2 * 1024 * 1024) { err.textContent = b("الملف كبير (الحد 2 ميغابايت).", "File too large (2 MB max)."); return; }
      let rows; try { rows = await readSheet(f, IMPORT_MAX + 2); } catch (x) { err.textContent = b("تعذّرت قراءة الملف. تأكد أنه Excel (.xlsx) أو CSV صالح.", "Could not read the file. Make sure it is a valid Excel (.xlsx) or CSV."); return; }
      if (rows.length < 2) { err.textContent = b("الملف فارغ أو بلا صفوف بيانات.", "The file is empty or has no data rows."); return; }
      const head = rows[0].map((h) => String(h).trim().toLowerCase()), col = (...n) => head.findIndex((h) => n.includes(h)), iE = col("email", "البريد"), iP = col("program", "البرنامج"), iS = col("start_date", "start", "البدء", "تاريخ البدء"), iSt = col("status", "الحالة"), iN = col("notes", "ملاحظات"), iSc = col("scope", "type", "النوع", "نوع الاشتراك");
      if (iE < 0 || iP < 0) { err.textContent = b("الأعمدة المطلوبة: email و program.", "Required columns: email and program."); return; }
      const byEmail = new Map(S.users.map((u) => [(u.email || "").toLowerCase(), u])), progs = allProgs(), pm = new Map(); progs.forEach((p) => { pm.set(p.id.toLowerCase(), p.id); pm.set(String(p.code || "").replace(/[®™]/g, "").trim().toLowerCase(), p.id); });
      const seen = new Set(), report = [], body = rows.slice(1, IMPORT_MAX + 1);
      body.forEach((r, i) => {
        const em = String(r[iE] || "").trim().toLowerCase(), u = byEmail.get(em), pid = pm.get(String(r[iP] || "").trim().toLowerCase()), st = iS >= 0 ? parseDateCell(r[iS]) : "", stat = iSt >= 0 ? String(r[iSt] || "").trim().toLowerCase() : "";
        let why = "";
        if (!u) why = b("المستخدم غير مسجّل", "User not registered"); else if (u.role === "admin") why = b("حساب مدير", "Admin account");
        else if (!pid) why = b("برنامج غير معروف", "Unknown program"); else if (st === null) why = b("تاريخ غير صالح", "Invalid date");
        else if (stat && !["active", "pending", "نشط", "معلق", "معلّق"].includes(stat)) why = b("حالة غير صالحة", "Invalid status");
        else if (S.subs.some((x) => x.user_id === u.id && x.program_id === pid && x.status !== "cancelled")) why = b("له اشتراك قائم في البرنامج", "Already subscribed to the program");
        else if (seen.has(u.id + ":" + pid)) why = b("مكرر في الملف", "Duplicate in file");
        else { const ce = window.KADM ? KADM.checkEnroll(pid) : ""; if (ce) why = ce; }
        if (why) report.push([i + 2, em || "—", why]); else { seen.add(u.id + ":" + pid); valid.push({ uid: u.id, pid, start: st || today(), exp: subEnd(u.id, st || today()), plan: "semi", status: /pending|معل/.test(stat) ? "pending" : "active", notes: iN >= 0 ? String(r[iN] || "").slice(0, 500) : "", scope: iSc >= 0 && /exam|اختبار/i.test(String(r[iSc] || "")) ? "exams" : "full", row: i + 2 }); }
      });
      prev.innerHTML = `<p><b>${N(valid.length)}</b> ${b("صالح للاستيراد", "ready to import")} · <b>${N(report.length)}</b> ${b("مرفوض", "rejected")}${rows.length - 1 > IMPORT_MAX ? " · " + N(rows.length - 1 - IMPORT_MAX) + b(" صفوف تتجاوز الحد", " rows over the limit") : ""}</p>${report.length ? `<ul class="adm-mini">${report.slice(0, 8).map((x) => `<li>${b("سطر", "Row")} ${N(x[0])}: <span dir="ltr">${esc(x[1])}</span> — ${x[2]}</li>`).join("")}${report.length > 8 ? "<li>…</li>" : ""}</ul>` : ""}`; go.disabled = !valid.length;
    };
    $("#isf", d).onsubmit = async (ev) => {
      ev.preventDefault(); const go = $("[type=submit]", d), prev = $("#is-prev", d); go.disabled = true; let ok = 0; const bad = [];
      for (const v of valid) { try { await rpc("admin_add_subscription", { p_user: v.uid, p_program: v.pid, p_plan: v.plan, p_starts: startISO(v.start), p_expires: v.exp ? endISO(v.exp) : null, p_status: v.status, p_notes: v.notes, p_scope: v.scope }); ok++; } catch (x) { bad.push([v.row, serr(x)]); } prev.innerHTML = `<p aria-live="polite">${N(ok + bad.length)} / ${N(valid.length)}…</p>`; }
      await refresh(); prev.innerHTML = `<p><b>${N(ok)}</b> ${b("اشتراك أُضيف", "subscriptions added")}${bad.length ? " · <b>" + N(bad.length) + "</b> " + b("فشل", "failed") : ""}</p>${bad.length ? `<ul class="adm-mini">${bad.slice(0, 8).map((x) => `<li>${b("سطر", "Row")} ${N(x[0])}: ${esc(x[1])}</li>`).join("")}</ul>` : ""}`; toast(N(ok) + b(" اشتراك أُضيف.", " subscriptions added."));
    };
  }
  function printUsers() {
    const rows = userRows();
    if (!rows.length) return toast(b("لا يوجد مستخدمون للطباعة.", "No users to print."), true);
    const box = document.createElement("div"); box.id = "adm-print";
    const stL = (s) => (s === "active" ? b("نشط", "Active") : b("موقوف", "Suspended"));
    box.innerHTML = `<h1>${b("قائمة المستخدمين", "Users list")}</h1><p>${fmtD(new Date())} · ${N(rows.length)} ${b("مستخدم", "users")}</p>
      <table><thead><tr><th>#</th><th>${b("رقم المستخدم", "User no.")}</th><th>${b("رقم المتدرب", "Trainee no.")}</th><th>${b("الاسم", "Name")}</th><th>${b("البريد", "Email")}</th><th>${b("الهاتف", "Phone")}</th><th>${b("الدولة / المدينة", "Country / city")}</th><th>${b("الدور", "Role")}</th><th>${b("الحالة", "Status")}</th><th>${b("التسجيل", "Joined")}</th><th>${b("دروس", "Lessons")}</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr><td>${N(i + 1)}</td><td dir="ltr">${esc(r[9])}</td><td dir="ltr">${esc(r[10] || "—")}</td><td>${esc(r[0] || "—")}</td><td dir="ltr">${esc(r[1])}</td><td dir="ltr">${esc(r[2])}</td><td>${esc(r[3])}</td><td>${kindLabel(r[4])}</td><td>${stL(r[5])}</td><td>${esc(r[6])}</td><td>${N(r[7])}</td></tr>`).join("")}</tbody></table>`;
    document.body.appendChild(box);
    const done = () => { box.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  }
  function parseCsv(t) {
    t = t.replace(/^\ufeff/, ""); const first = t.split(/\r?\n/)[0] || "", d = first.includes(";") && !first.includes(",") ? ";" : ",";
    const rows = []; let row = [], cur = "", q = false;
    const push = () => { row.push(cur); cur = ""; if (row.some((x) => x.trim() !== "")) rows.push(row); row = []; };
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === d) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; push(); }
      else cur += c;
    }
    if (cur !== "" || row.length) push();
    return rows;
  }
  const IMPORT_MAX = 200;
  function importDlg() {
    const d = dialog(`<form class="adm-dlgf" id="impf"><h3>${b("استيراد مستخدمين", "Import users")}</h3>
      <p>${b("ارفع ملف Excel (.xlsx) أو CSV بالأعمدة: full_name, email, password (الاسم بالإنجليزية كما في جواز السفر). تُنشأ الحسابات بدور «مستخدم»، وكلمة المرور 10 أحرف فأكثر. الحد الأقصى ", "Upload an Excel (.xlsx) or CSV file with columns: full_name, email, password (name in English, as on the passport). Accounts are created as users; passwords need 8+ characters. Maximum ")}${N(IMPORT_MAX)}${b(" صفًا.", " rows.")}</p>
      <div class="adm-chips"><button type="button" class="btn btn-line sm" data-tplx>${ic("download", 16)} ${b("قالب Excel", "Excel template")}</button><button type="button" class="btn btn-line sm" data-tpl>${ic("download", 16)} ${b("قالب CSV", "CSV template")}</button></div>
      <label for="i-file">${b("ملف Excel أو CSV", "Excel or CSV file")}</label><input id="i-file" type="file" accept=".xlsx,.csv,text/csv">
      <div id="i-prev" class="adm-iprev" aria-live="polite"></div>
      <p id="i-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm" disabled>${b("بدء الاستيراد", "Start import")}</button></div></form>`);
    let valid = [];
    $("[data-close]", d).onclick = () => d.close();
    $("[data-tpl]", d).onclick = () => downloadCsv("users-import-template.csv", [["full_name", "email", "password"], ["Example User", "example@domain.com", "ChangeMe123"]]);
    $("[data-tplx]", d).onclick = () => downloadXlsx("users-import-template.xlsx", [["full_name", "email", "password"], ["Example User", "example@domain.com", "ChangeMe123"]]);
    $("#i-file", d).onchange = async (e) => {
      const f = e.target.files[0], prev = $("#i-prev", d), err = $("#i-err", d), go = $("[type=submit]", d); err.textContent = ""; prev.innerHTML = ""; go.disabled = true; valid = [];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { err.textContent = b("الملف كبير (الحد 2 ميغابايت).", "File too large (2 MB max)."); return; }
      let rows; try { rows = /\.xlsx$/i.test(f.name) ? await window.XLSXLITE.read(await f.arrayBuffer(), IMPORT_MAX + 2) : parseCsv(await f.text()); } catch (x) { err.textContent = b("تعذّرت قراءة الملف. تأكد أنه Excel (.xlsx) أو CSV صالح.", "Could not read the file. Make sure it is a valid Excel (.xlsx) or CSV."); return; }
      if (rows.length < 2) { err.textContent = b("الملف فارغ أو بلا صفوف بيانات.", "The file is empty or has no data rows."); return; }
      const head = rows[0].map((h) => h.trim().toLowerCase()), col = (...n) => head.findIndex((h) => n.includes(h));
      const iN = col("full_name", "name", "الاسم"), iE = col("email", "البريد"), iP = col("password", "كلمة المرور");
      if (iE < 0 || iP < 0) { err.textContent = b("الأعمدة المطلوبة: email و password (و full_name لكل صف).", "Required columns: email and password (full_name per row)."); return; }
      const existing = new Set(S.users.map((u) => (u.email || "").toLowerCase())), seen = new Set(), report = [];
      rows.slice(1, IMPORT_MAX + 1).forEach((r, i) => {
        const email = (r[iE] || "").trim().toLowerCase(), pass = r[iP] || "", raw = iN >= 0 ? (r[iN] || "").trim().slice(0, 80) : "", name = window.passportName(raw);
        let why = "";
        if (!name) why = b("الاسم ليس بالإنجليزية كما في جواز السفر", "Name is not in English as on the passport");
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) why = b("بريد غير صالح", "Invalid email");
        else if (existing.has(email)) why = b("مسجّل مسبقًا", "Already registered");
        else if (seen.has(email)) why = b("مكرر في الملف", "Duplicate in file");
        else if (pass.length < 10) why = b("كلمة المرور أقل من 10 أحرف", "Password under 10 characters");
        if (why) report.push([i + 2, email || "—", why]); else { seen.add(email); valid.push({ name, email, pass, row: i + 2 }); }
      });
      const skipped = rows.length - 1 > IMPORT_MAX ? rows.length - 1 - IMPORT_MAX : 0;
      prev.innerHTML = `<p><b>${N(valid.length)}</b> ${b("صالح للاستيراد", "ready to import")} · <b>${N(report.length)}</b> ${b("مرفوض", "rejected")}${skipped ? " · " + N(skipped) + b(" صفوف تتجاوز الحد", " rows over the limit") : ""}</p>
        ${report.length ? `<ul class="adm-mini">${report.slice(0, 8).map((x) => `<li>${b("سطر", "Row")} ${N(x[0])}: <span dir="ltr">${esc(x[1])}</span> — ${x[2]}</li>`).join("")}${report.length > 8 ? `<li>…</li>` : ""}</ul>` : ""}`;
      go.disabled = !valid.length;
    };
    $("#impf", d).onsubmit = async (e) => {
      e.preventDefault(); const go = $("[type=submit]", d), prev = $("#i-prev", d), file = $("#i-file", d); go.disabled = true; file.disabled = true;
      let ok = 0; const fail = [], lks = [], seenPw = new Map(); /* lks: فحص التسريب لكل حساب أُنشئ (تنبيه فقط)، وكلمة المرور المكررة تُفحص مرة واحدة */
      for (let i = 0; i < valid.length; i++) {
        const v = valid[i]; prev.innerHTML = `<p aria-busy="true"><span class="spin"></span> ${b("جارٍ الاستيراد…", "Importing…")} ${N(i + 1)} / ${N(valid.length)}</p>`;
        try {
          await createUserFn({ email: v.email, password: v.pass, full_name: v.name, send_login: "1" }); /* طلب واحد لكل مستخدم، بالتتابع مع مهلة قصيرة */
          ok++; if (createUserFn.mailFailed) fail.push([v.row, v.email, b("أُنشئ الحساب لكن لم تُرسل الرسالة", "Account created, email not sent")]);
          if (!seenPw.has(v.pass)) seenPw.set(v.pass, leakCheck(v.pass));
          lks.push(seenPw.get(v.pass));
        } catch (x) { fail.push([v.row, v.email, errMsg(x)]); }
        await new Promise((r) => setTimeout(r, 350));
      }
      valid = []; await refresh();
      const leaked = (await Promise.all(lks)).filter((n) => n > 0).length;
      prev.innerHTML = `<p><b>${N(ok)}</b> ${b("حساب أُنشئ", "accounts created")} · <b>${N(fail.length)}</b> ${b("فشل", "failed")}</p>${leaked ? `<p class="adm-err" role="alert">${b(`تنبيه: ${N(leaked)} من الحسابات المُنشأة بكلمة مرور ظهرت في تسريبات بيانات معروفة؛ يُنصح بتغييرها.`, `Warning: ${N(leaked)} of the created accounts use a password that appeared in known data breaches; changing it is recommended.`)}</p>` : ""}${fail.length ? `<ul class="adm-mini">${fail.slice(0, 8).map((x) => `<li>${b("سطر", "Row")} ${N(x[0])}: <span dir="ltr">${esc(x[1])}</span> — ${esc(x[2])}</li>`).join("")}</ul>` : ""}`;
      toast(b("اكتمل الاستيراد.", "Import finished."), fail.length > 0 && ok === 0);
    };
  }

  /* ---------- المقالات ---------- */
  const kLabel = (slug) => { const k = window.KCATS.find((x) => x.slug === slug); return k ? k.t[isAr() ? "ar" : "en"] : slug; };
  /* تقرير التطوير: يعرض ما تغيّر وأين وصل العمل والخطوة القادمة (مصدره js/devlog.js).
     يظهر الآن في «إدارة النظام ← تقارير التطوير ← سجل الإصدارات» (emb = بلا عنوان رئيسي لأن الصفحة الحاضنة تعرضه)؛ زر PDF يعالجه view.onclick أدناه */
  function devlogView(emb) {
    const L = window.DEVLOG; if (!L) return `<div class="adm-empty"><h3>${b("لا يوجد تقرير.", "No report.")}</h3></div>`;
    const ul = (a, cls) => `<ul class="dl-list ${cls || ""}">${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const rel = L.releases.map((r) => `<article class="dl-rel"><div class="dl-rh"><span class="dl-date">${esc(r.date)}</span><code class="dl-c">${esc(r.commit)}</code></div><h4>${esc(r.title)}</h4>${ul(r.changes)}<p class="dl-f"><b>${b("أين:", "Where:")}</b> ${(r.files || []).map((f) => `<code>${esc(f)}</code>`).join(" ")}</p></article>`).join("");
    return `<div class="adm-head${emb ? " sy-emb" : ""}">${emb ? "" : `<h1>${b("تقرير التطوير", "Development report")}</h1>`}<p class="adm-sub">${b("آخر تحديث", "Last updated")}: ${esc(L.updated)} · ${b("آخر إصدار", "Latest commit")}: <code>${esc(L.lastCommit)}</code></p><button type="button" class="btn btn-gold sm" data-dlpdf>${ic("download", 16)} ${b("تحميل التقرير PDF", "Download report as PDF")}</button></div>
      <div class="dl-grid"><section class="dl-card"><h3>${b("ما هذا المشروع؟", "About the project")}</h3><p>${esc(L.summary)}</p><h3>${b("البنية التقنية", "Tech stack")}</h3>${ul(L.stack)}</section>
      <section class="dl-card dl-next"><h3>${b("🚩 الخطوات القادمة", "🚩 Next steps")}</h3>${ul(L.next, "ol")}</section>
      <section class="dl-card"><h3>${b("أين أجد الأشياء في الموقع؟", "Where things are")}</h3>${ul(L.where)}<h3>${b("قواعد العمل (للمتابعة من أي حساب Claude)", "Working rules (to continue from any Claude account)")}</h3>${ul(L.rules)}</section></div>
      <h2 class="dl-h2">${b("سجل الإصدارات (الأحدث أولًا)", "Release log (newest first)")}</h2><div class="dl-rels">${rel}</div>`;
  }
  /* تحميل تقرير التطوير كملف PDF منسّق: يفتح نافذة الطباعة بتصميم تقرير، واختر «حفظ كـ PDF» */
  function devlogPdf() {
    const L = window.DEVLOG; if (!L) return;
    const ul = (a, ol) => `<${ol ? "ol" : "ul"}>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</${ol ? "ol" : "ul"}>`;
    const box = document.createElement("div"); box.id = "adm-print"; box.className = "dl-pdf";
    box.innerHTML = `<div class="dlp-cover"><h1>${b("تقرير تطوير منصة أحمد الديب التعليمية", "Ahmed Aldeib LMS — Development report")}</h1><p>${b("آخر تحديث", "Last updated")}: ${esc(L.updated)} · ${b("آخر إصدار", "Latest commit")}: ${esc(L.lastCommit)} · ahmedaldeib.ly</p></div>
      <h2>${b("نبذة عن المشروع", "About the project")}</h2><p>${esc(L.summary)}</p>
      <h2>${b("أين وصلنا والخطوات القادمة", "Where we are and next steps")}</h2>${ul(L.next, true)}
      <h2>${b("البنية التقنية", "Tech stack")}</h2>${ul(L.stack)}
      <h2>${b("أين أجد الأشياء في الموقع", "Where things are")}</h2>${ul(L.where)}
      <h2>${b("قواعد العمل (للمتابعة من أي حساب Claude)", "Working rules (to continue from any Claude account)")}</h2>${ul(L.rules)}
      <h2>${b("سجل الإصدارات (الأحدث أولًا)", "Release log (newest first)")}</h2>
      ${L.releases.map((r) => `<div class="dlp-rel"><div class="dlp-rh"><b>${esc(r.title)}</b><span>${esc(r.date)} · ${esc(r.commit)}</span></div>${ul(r.changes)}<p class="dlp-f">${b("أين:", "Where:")} ${esc((r.files || []).join(" ، "))}</p></div>`).join("")}`;
    document.body.appendChild(box);
    const prevTitle = document.title; document.title = "تقرير-تطوير-" + L.updated;
    const done = () => { box.remove(); document.title = prevTitle; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  }
  function articlesView() {
    const cats = window.KCATS.filter((k) => !k.noArticles), f = S.kf || "all", cnt = { all: S.arts.length }; S.arts.forEach((x) => (cnt[x.category] = (cnt[x.category] || 0) + 1));
    if (window.AGLOSS) { cnt.glossary = AGLOSS.count(); if (!AGLOSS.loaded()) AGLOSS.load(); }
    const arts = S.arts.filter((x) => f === "all" || x.category === f).sort((p, q) => String(q.published_at || "9").localeCompare(String(p.published_at || "9")));
    const chip = (k, l) => `<button type="button" class="btn ${f === k ? "btn-gold" : "btn-line"} sm" data-akf="${esc(k)}">${l} (${N(cnt[k] || 0)})</button>`;
    return `<header class="adm-head"><div><h1>${b("مركز المعرفة", "Knowledge Center")}</h1><p>${b("أدر محتوى مركز المعرفة الذي يراه كل زوار الموقع: المدونة والنماذج والقوالب والمصطلحات المهنية. أضف المحتوى وعدّله وانشره أو احذفه من هنا.", "Manage the Knowledge Center content every site visitor sees: blog, templates and glossary. Add, edit, publish or delete it here.")}</p></div>${f === "trial" ? "" : `<button type="button" class="btn btn-gold" data-act="add-art">${ic("plus", 18)} ${b("إضافة محتوى", "Add content")}</button>`}</header>
      <div class="adm-hbtns kc-tb">${chip("all", b("الكل", "All"))}${cats.map((k) => chip(k.slug, esc(k.t[isAr() ? "ar" : "en"]))).join("")}${window.ATRIAL ? `<button type="button" class="btn ${f === "trial" ? "btn-gold" : "btn-line"} sm" data-akf="trial">${b("الاختبار التجريبي", "Trial exam")}</button>` : ""}</div>
      <div class="adm-list">${f === "trial" && window.ATRIAL ? ATRIAL.view() : f === "glossary" && window.AGLOSS ? AGLOSS.view() : arts.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("العنوان", "Title")}</th><th class="hide-m">${b("القسم", "Section")}</th><th class="hide-m">${b("تاريخ النشر", "Published")}</th><th>${b("الحالة", "Status")}</th><th class="col-a">${b("إجراءات", "Actions")}</th></tr></thead><tbody>${arts.map((x) => `<tr><td><b lang="ar">${esc(x.title_ar)}</b>${x.title_en ? `<small dir="ltr" class="adm-sub-prog">${esc(x.title_en)}</small>` : ""}</td><td class="hide-m"><span class="abadge">${esc(kLabel(x.category))}</span></td><td class="hide-m">${x.published_at ? fmtD(x.published_at) : "—"}</td><td><span class="abadge ${x.is_published ? "st-active" : "st-suspended"}"><i></i>${x.is_published ? b("منشور", "Published") : b("مسودة", "Draft")}</span></td>
        <td class="col-a"><div class="adm-qa"><button type="button" class="btn btn-line sm" data-art="edit" data-slug="${esc(x.slug)}" title="${b("تعديل", "Edit")}" aria-label="${b("تعديل", "Edit")}">${ic("edit", 15)}</button><button type="button" class="btn btn-line sm ${x.is_published ? "warn" : "ok"}" data-art="toggle" data-slug="${esc(x.slug)}" data-pub="${x.is_published ? 1 : 0}" title="${x.is_published ? b("إلغاء النشر", "Unpublish") : b("نشر", "Publish")}" aria-label="${x.is_published ? b("إلغاء النشر", "Unpublish") : b("نشر", "Publish")}">${ic(x.is_published ? "ban" : "check", 15)}</button><button type="button" class="btn btn-line sm danger" data-art="del" data-slug="${esc(x.slug)}" title="${b("حذف", "Delete")}" aria-label="${b("حذف", "Delete")}">${ic("trash", 15)}</button></div></td></tr>`).join("")}</tbody></table></div>` : `<div class="adm-empty">${ic("file", 32)}<h3>${b("لا يوجد محتوى في هذا القسم بعد", "No content in this section yet")}</h3><p>${b("أضف أول محتوى ليظهر في مركز المعرفة بعد نشره.", "Add the first item; it appears in the Knowledge Center once published.")}</p></div>`}</div>
`;
  }

  /* ---------- الاشتراكات ---------- */
  const PLANS = { monthly: ["شهري", "Monthly"], quarterly: ["ربع سنوي", "Quarterly"], semi: ["نصف سنوي", "6 months"], yearly: ["سنوي", "Yearly"], lifetime: ["بلا انتهاء", "No expiry"], custom: ["مخصص", "Custom"], manual: ["يدوي", "Manual"] };
  const planLbl = (p) => (PLANS[p] ? b(PLANS[p][0], PLANS[p][1]) : esc(p));
  const STL = { active: ["نشط", "Active"], pending: ["معلّق", "Pending"], expired: ["منتهٍ", "Expired"], cancelled: ["ملغى", "Cancelled"] };
  const userOf = (id) => S.users.find((u) => u.id === id) || { id, full_name: null, email: null, role: "learner" };
  const allProgs = () => (window.KADM && KADM.list().length ? KADM.list().filter((p) => p.status !== "archived") : window.PROGRAMS);
  const progOf = (id) => (window.KADM && KADM.list().find((x) => x.id === id)) || window.PROGRAMS.find((x) => x.id === id);
  /* رقم المتدرب في دورة الاشتراك (PMP-0001) */
  const regNo = (s) => courseNo(s.user_id, s.program_id) || "—";
  const cTitle = (id) => { const p = progOf(id); return p ? p.code.replace(/[®™]/g, "") + " — " + (isAr() ? p.name.ar : p.name.en) : id; };
  const progCourseList = (id) => { const p = progOf(id); return p ? p.courses.map((c) => courses().find((x) => x.id === c)).filter(Boolean) : []; };
  const eff = (s) => {
    if (s.status === "cancelled") return "cancelled";
    const now = Date.now();
    if (s.status === "pending" || new Date(s.starts_at).getTime() > now) return "pending";
    if (s.expires_at && new Date(s.expires_at).getTime() <= now) return "expired";
    return "active";
  };
  const subBadge = (e) => `<span class="abadge ss-${e}"><i></i>${b(STL[e][0], STL[e][1])}</span>`;
  /* المتبقي بفرق أيام التقويم (بلا عدّ يوم اليوم)، لا بتقريب الساعات للأعلى */
  const dayDiff = (d) => { const a = new Date(d), z = new Date(); return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(z.getFullYear(), z.getMonth(), z.getDate())) / 864e5); };
  const remain = (s) => {
    if (eff(s) === "cancelled") return "—";
    if (!s.expires_at) return b("بلا انتهاء", "No expiry");
    const d = dayDiff(s.expires_at);
    if (d === 0) return b("ينتهي اليوم", "Ends today");
    return d > 0 ? N(d) + " " + b("يوم", "days") : b("منذ ", "") + N(-d) + b(" يوم", " days ago");
  };
  const ymd = (d) => { d = new Date(d); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const startISO = (v) => new Date(v + "T00:00:00").toISOString();
  const endISO = (v) => new Date(v + "T23:59:59").toISOString();
  const addMonths = (v, n) => { const d = new Date(v + "T00:00:00"), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return ymd(d); };
  /* مدة اشتراك المتدرب ثابتة: 6 أشهر. حساب المدير وحده بلا انتهاء. */
  const SUB_MONTHS = 6;
  const subEnd = (uid, start) => (userOf(uid).role === "admin" ? "" : addMonths(start, SUB_MONTHS));
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return ymd(x); };
  /* مدد تمديد الاشتراك الساري: أسبوع أو أسبوعان أو شهر فقط (المنتهي يُجدَّد 6 أشهر) */
  const EXT = [["7d", "أسبوع", "1 week"], ["14d", "أسبوعان", "2 weeks"], ["1m", "شهر", "1 month"]];
  const extTo = (from, k) => (k === "1m" ? addMonths(ymd(from), 1) : addDays(from, parseInt(k, 10)));
  /* اسم مدة التمديد في السجل، من تاريخي الحدث */
  const extName = (from, to) => { const n = Math.round((new Date(to) - new Date(from)) / 864e5); return n === 7 ? b("أسبوع", "1 week") : n === 14 ? b("أسبوعان", "2 weeks") : n >= 28 && n <= 31 ? b("شهر", "1 month") : N(n) + " " + b("يوم", "days"); };
  const serr = (e) => {
    const m = String((e && e.message) || e).toLowerCase();
    const k = [["duplicate subscription", b("لهذا المشترك اشتراك قائم في هذه الدورة. عدّله أو مدّده بدل إنشاء اشتراك جديد.", "This subscriber already has a subscription for this course. Edit or extend it instead.")],
      ["expiry must be after start", b("تاريخ الانتهاء يجب أن يكون بعد تاريخ البدء.", "Expiry must be after the start date.")],
      ["new expiry must be later", b("تاريخ الانتهاء الجديد يجب أن يكون لاحقًا.", "The new expiry must be later.")],
      ["subscription is cancelled", b("الاشتراك ملغى. أعد تفعيله أولًا.", "The subscription is cancelled. Reactivate it first.")],
      ["not authorized", b("غير مصرّح لك بهذا الإجراء.", "You are not authorized.")], ["user not found", b("المشترك غير موجود.", "Subscriber not found.")]].find(([x]) => m.includes(x));
    return k ? k[1] : errMsg(e);
  };

  function subsVisible() {
    const q = S.sq.trim().toLowerCase();
    const r = subsOfTab().filter((s) => {
      const u = userOf(s.user_id), e = eff(s);
      if (S.sst !== "all" && e !== S.sst) return false;
      if (S.scr !== "all" && s.program_id !== S.scr) return false;
      if (S.sfrom && new Date(s.starts_at) < new Date(startISO(S.sfrom))) return false;
      if (S.sto && (!s.expires_at || new Date(s.expires_at) > new Date(endISO(S.sto)))) return false;
      return !q || ((u.full_name || "") + " " + (u.email || "") + " " + cTitle(s.program_id) + " " + regNo(s)).toLowerCase().includes(q);
    });
    const cmp = {
      new: (a, c) => String(c.created_at).localeCompare(String(a.created_at)),
      exp: (a, c) => (a.expires_at ? new Date(a.expires_at).getTime() : 9e15) - (c.expires_at ? new Date(c.expires_at).getTime() : 9e15),
      name: (a, c) => uname(userOf(a.user_id)).localeCompare(uname(userOf(c.user_id))),
      course: (a, c) => cTitle(a.program_id).localeCompare(cTitle(c.program_id))
    }[S.ssort];
    return r.sort(cmp);
  }
  /* اشتراكات حساب المدير منفصلة عن اشتراكات المتدربين: لكل منها تبويب وأعداده وتصديره */
  const subsOfTab = () => S.subs.filter((x) => (userOf(x.user_id).role === "admin") === (S.subsTab === "admin"));
  const subsTabs = () => { const adm = S.subs.filter((x) => userOf(x.user_id).role === "admin").length; const tab = (k, label, extra) => { const on = (S.subsTab || "list") === k; return `<button type="button" role="tab" class="${on ? "on" : ""}" aria-selected="${on}" data-subtab="${k}">${label}${extra || ""}</button>`; }; return `<div class="adm-tabs" role="tablist">${tab("list", b("اشتراكات المتدربين", "Learner subscriptions"), ` (${N(S.subs.length - adm)})`)}${tab("admin", b("اشتراكات المدير", "Admin subscriptions"), ` (${N(adm)})`)}${tab("requests", b("طلبات الاشتراك", "Requests"), ' <span class="adm-bdg" id="sr-badge" hidden></span>')}</div>`; };
  function subsView() {
    if (S.subsTab === "requests" && window.ASUBREQ) return `<header class="adm-head"><div><h1>${b("الاشتراكات", "Subscriptions")}</h1><p>${b("أدر اشتراكات المتدربين وطلبات الاشتراك الواردة من الموقع ومن الشركة.", "Manage learner subscriptions and the requests coming from the website and the company.")}</p></div></header>${subsTabs()}<div id="sr-host">${window.ASUBREQ.view({ embedded: true })}</div>`;
    const cnt = { active: 0, pending: 0, expired: 0, cancelled: 0 }; const mine = subsOfTab(); mine.forEach((s) => cnt[eff(s)]++);
    const st = (n, l, i) => `<div class="adm-stat"><span class="si">${ic(i, 18)}</span><div><b>${N(n)}</b><small>${l}</small></div></div>`;
    const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`;
    return `<header class="adm-head"><div><h1>${b("الاشتراكات", "Subscriptions")}</h1><p>${b("أدر اشتراكات المتدربين في البرامج: التسجيل اليدوي والتجديد والإلغاء، ويُفرض الوصول من قاعدة البيانات.", "Manage learner subscriptions to programs: manual enrollment, renewal and cancellation. Access is enforced by the database.")}</p></div>
      <div class="adm-hbtns"><button type="button" class="btn btn-line" data-sact="import">${ic("upload", 18)} ${b("استيراد", "Import")}</button><button type="button" class="btn btn-line" data-sact="export">${ic("download", 18)} ${b("تصدير", "Export")}</button><button type="button" class="btn btn-line" data-sact="print">${ic("printer", 18)} ${b("طباعة", "Print")}</button><button type="button" class="btn btn-line" data-sact="access">${ic("shield", 18)} ${b("إعدادات الوصول", "Program access")}</button><button type="button" class="btn btn-gold" data-sact="add">${ic("plus", 18)} ${b("إضافة اشتراك", "Add Subscription")}</button></div></header>
      ${window.ASUBREQ ? subsTabs() : ""}
      <div class="adm-stats">${st(mine.length, b("إجمالي الاشتراكات", "Total"), "users")}${st(cnt.active, b("نشطة", "Active"), "check")}${st(cnt.pending, b("معلّقة", "Pending"), "book")}${st(cnt.expired, b("منتهية", "Expired"), "lock")}${st(cnt.cancelled, b("ملغاة", "Cancelled"), "ban")}</div>
      <div class="adm-split ${S.ssel ? "has-sel" : ""}"><div class="adm-list">
        <div class="adm-tools"><label class="adm-search">${ic("search", 18)}<input id="sq" type="search" autocomplete="off" value="${esc(S.sq)}" placeholder="${b("ابحث بالاسم أو البريد أو البرنامج", "Search name, email or program")}" aria-label="${b("بحث", "Search")}"></label>
          <select id="sf-status" aria-label="${b("الحالة", "Status")}">${opt("all", b("كل الحالات", "All statuses"), S.sst)}${Object.keys(STL).map((k) => opt(k, b(STL[k][0], STL[k][1]), S.sst)).join("")}</select>
          <select id="sf-course" aria-label="${b("البرنامج", "Program")}">${opt("all", b("كل البرامج", "All programs"), S.scr)}${allProgs().map((p) => opt(p.id, esc(cTitle(p.id)), S.scr)).join("")}</select>
          <label class="adm-date"><span>${b("يبدأ من", "Starts from")}</span><input id="sf-from" type="date" value="${esc(S.sfrom)}"></label>
          <label class="adm-date"><span>${b("ينتهي قبل", "Expires by")}</span><input id="sf-to" type="date" value="${esc(S.sto)}"></label>
          <select id="sf-sort" aria-label="${b("الترتيب", "Sort")}">${opt("new", b("الأحدث", "Newest"), S.ssort)}${opt("exp", b("الأقرب انتهاءً", "Expiring soonest"), S.ssort)}${opt("name", b("الاسم", "Name"), S.ssort)}${opt("course", b("الدورة", "Course"), S.ssort)}</select></div>
        <div id="sub-table"></div></div>${S.ssel ? subPanel() : ""}</div>${S.ssel ? '<div class="adm-backdrop" data-sact="close"></div>' : ""}`;
  }
  function refreshSubs() {
    const box = $("#sub-table"); if (!box) return;
    const list = subsVisible(), pages = Math.max(1, Math.ceil(list.length / S.per)); if (S.spage > pages) S.spage = pages;
    const slice = list.slice((S.spage - 1) * S.per, S.spage * S.per);
    prunePick("s", list);
    box.innerHTML = slice.length
      ? `${bulkBar("s", list)}<div class="adm-tblw"><table class="adm-tbl adm-subs"><thead><tr>${pickHead("s", slice)}<th>${b("رقم المستخدم", "User no.")}</th><th>${b("رقم المتدرب", "Trainee no.")}</th><th>${b("المشترك", "Subscriber")}</th><th>${b("البرنامج", "Program")}</th><th class="hide-m">${b("الخطة", "Plan")}</th><th>${b("الحالة", "Status")}</th><th class="hide-m col-joined">${b("البدء", "Start")}</th><th>${b("الانتهاء", "Expiry")}</th><th class="hide-m">${b("المتبقي", "Remaining")}</th><th class="col-a"><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${slice.map(subRow).join("")}</tbody></table></div>
        <div class="adm-pg"><span>${b("عرض", "Showing")} ${N((S.spage - 1) * S.per + 1)}–${N(Math.min(S.spage * S.per, list.length))} ${b("من", "of")} ${N(list.length)}</span><div><button type="button" class="btn btn-line sm" data-spage="${S.spage - 1}" ${S.spage <= 1 ? "disabled" : ""}>${b("السابق", "Prev")}</button><button type="button" class="btn btn-line sm" data-spage="${S.spage + 1}" ${S.spage >= pages ? "disabled" : ""}>${b("التالي", "Next")}</button></div></div>`
      : `<div class="adm-empty">${ic("lock", 32)}<h3>${subsOfTab().length ? b("لا توجد اشتراكات مطابقة", "No matching subscriptions") : b("لا توجد اشتراكات بعد", "No subscriptions yet")}</h3><p>${subsOfTab().length ? b("جرّب تغيير البحث أو التصفية.", "Try changing the search or filters.") : b("أضف أول اشتراك يدويًا لتسجيل متدرب في دورة.", "Add the first subscription to enroll a learner in a course.")}</p></div>`;
  }
  const progCell = (id) => { const p = progOf(id); if (!p) return esc(id); const nm = isAr() ? p.name.ar : p.name.en; return `<b class="adm-pcode"><bdi dir="ltr">${esc(p.code.replace(/[®™]/g, ""))}</bdi></b><small class="adm-pname" title="${esc(nm)}">${esc(nm)}</small>`; };
  function subRow(s) {
    const u = userOf(s.user_id), e = eff(s), id = esc(s.id), can = e !== "cancelled";
    return `<tr class="${S.ssel === s.id ? "sel" : ""}">${pickCell("s", s.id, uname(u))}<td class="adm-code" dir="ltr">${esc(userNo(u) || "—")}</td><td class="adm-code">${window.tnBadge(s.program_id, courseNo(s.user_id, s.program_id))}</td><td><button type="button" class="adm-ucell" data-ss="${id}">${avatar(u)}<span><b>${esc(uname(u))}</b><small dir="ltr">${esc(u.email || "")}</small></span></button></td>
      <td>${progCell(s.program_id)}${s.scope === "exams" ? `<small class="adm-scope">${b("الاختبارات فقط", "Exams only")}</small>` : ""}</td><td class="hide-m">${planLbl(s.plan)}</td><td>${subBadge(e)}</td><td class="hide-m col-joined">${fmtD(s.starts_at)}</td><td>${s.expires_at ? fmtD(s.expires_at) : "—"}</td><td class="hide-m">${remain(s)}</td>
      <td class="col-a"><div class="kebab"><button type="button" class="kb" data-menu="s-${id}" aria-haspopup="menu" aria-expanded="false" aria-label="${b("إجراءات", "Actions")}">${ic("dots", 18)}</button>
        <ul class="kmenu" role="menu" hidden>
          <li><button type="button" role="menuitem" data-sdo="view" data-sid="${id}">${ic("user", 16)} ${b("عرض التفاصيل", "View details")}</button></li>
          ${tnoRec(s) ? `<li><button type="button" role="menuitem" data-sdo="tno" data-sid="${id}">${ic("edit", 16)} ${b("تعديل رقم المتدرب", "Edit trainee number")}</button></li>` : ""}
          ${can ? `<li><button type="button" role="menuitem" data-sdo="edit" data-sid="${id}">${ic("edit", 16)} ${b("تعديل", "Edit")}</button></li>
          ${s.expires_at ? `<li><button type="button" role="menuitem" data-sdo="extend" data-sid="${id}">${ic("plus", 16)} ${e === "expired" ? b("تجديد", "Renew") : b("تمديد", "Extend")}</button></li>` : ""}
          <li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-sdo="cancel" data-sid="${id}">${ic("ban", 16)} ${b("إلغاء الاشتراك", "Cancel subscription")}</button></li>`
        : `<li><button type="button" role="menuitem" data-sdo="reactivate" data-sid="${id}">${ic("check", 16)} ${b("إعادة التفعيل", "Reactivate")}</button></li>`}
          <li class="sep"></li><li><button type="button" role="menuitem" class="danger" data-sdo="delete" data-sid="${id}">${ic("trash", 16)} ${b("حذف الاشتراك", "Delete subscription")}</button></li>
        </ul></div></td></tr>`;
  }
  function subPanel() {
    const s = S.subs.find((x) => x.id === S.ssel); if (!s) return "";
    const u = userOf(s.user_id);
    const tabs = [["overview", b("نظرة عامة", "Overview")], ["subscriber", b("المشترك", "Subscriber")], ["course", b("البرنامج", "Program")], ["progress", b("التقدم", "Progress")], ["history", b("السجل", "History")]];
    return `<aside class="adm-panel" aria-label="${b("تفاصيل الاشتراك", "Subscription details")}"><header class="adm-ph">${avatar(u, true)}<div class="adm-pt"><h2>${esc(uname(u))}</h2><p>${esc(cTitle(s.program_id))}</p><div class="badges">${subBadge(eff(s))}</div></div><button type="button" class="adm-x" data-sact="close" aria-label="${b("إغلاق", "Close")}">${ic("close", 20)}</button></header>
      <div class="adm-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="${S.stab === k ? "on" : ""}" aria-selected="${S.stab === k}" data-stab="${k}">${l}</button>`).join("")}</div>
      <div class="adm-pbody">${subBody(s, u)}</div></aside>`;
  }
  /* مدد التمديد بعد انتهاء الاشتراك الأول، من سجل الأحداث. التجديد بعد الانقطاع تُحسب مدته من يوم التجديد */
  function extRows(s) {
    const x = S.events.filter((e) => e.subscription_id === s.id && (e.action === "extended" || e.action === "renewed") && e.details && e.details.from && e.details.to).sort((a, c) => String(a.created_at).localeCompare(String(c.created_at)));
    if (!x.length) return "";
    let total = 0;
    const items = x.map((e) => { const from = e.action === "renewed" && new Date(e.created_at) > new Date(e.details.from) ? e.created_at : e.details.from, n = Math.max(0, Math.round((new Date(e.details.to) - new Date(from)) / 864e5)); total += n; return `<small class="adm-ext">${N(n)} ${b("يوم", "days")} · ${b("من", "from")} ${fmtD(from)} ${b("إلى", "to")} ${fmtD(e.details.to)}</small>`; });
    return `<div><dt>${b("انتهاء الاشتراك الأول", "First term ended")}</dt><dd>${fmtD(x[0].details.from)}</dd></div><div><dt>${b("مدة التمديد", "Extension")}</dt><dd><b>${N(total)} ${b("يوم", "days")}</b>${items.join("")}</dd></div>`;
  }
  function subBody(s, u) {
    const e = eff(s), c = courses().find((x) => x.id === s.program_id);
    if (S.stab === "overview") {
      const by = s.created_by ? uname(userOf(s.created_by)) : "—";
      return `<dl class="adm-dl"><div><dt>${b("رقم المتدرب", "Trainee no.")}</dt><dd>${window.tnBadge(s.program_id, courseNo(s.user_id, s.program_id))}${tnoRec(s) ? ` <button type="button" class="btn btn-line sm" data-sact="tno">${ic("edit", 14)} ${b("تعديل", "Edit")}</button>` : ""}</dd></div><div><dt>${b("الحالة", "Status")}</dt><dd>${subBadge(e)}</dd></div><div><dt>${b("الخطة", "Plan")}</dt><dd>${planLbl(s.plan)}</dd></div><div><dt>${b("تاريخ البدء", "Start")}</dt><dd>${fmtD(s.starts_at)}</dd></div><div><dt>${b("تاريخ الانتهاء", "Expiry")}</dt><dd>${s.expires_at ? fmtD(s.expires_at) : b("بلا انتهاء", "No expiry")}</dd></div>${extRows(s)}<div><dt>${b("المتبقي", "Remaining")}</dt><dd>${remain(s)}</dd></div><div><dt>${b("أُنشئ بواسطة", "Created by")}</dt><dd>${esc(by)}</dd></div><div><dt>${b("تاريخ الإنشاء", "Created")}</dt><dd>${fmtD(s.created_at)}</dd></div></dl>
        ${s.notes ? `<div class="adm-note"><h3>${b("ملاحظات", "Notes")}</h3><p>${esc(s.notes)}</p></div>` : ""}
        <div class="adm-qa">${e !== "cancelled" ? `<button type="button" class="btn btn-line sm" data-sact="edit">${ic("edit", 16)} ${b("تعديل", "Edit")}</button>${s.expires_at ? `<button type="button" class="btn btn-gold sm" data-sact="extend">${e === "expired" ? b("تجديد", "Renew") : b("تمديد", "Extend")}</button>` : ""}<button type="button" class="btn btn-danger sm" data-sact="cancel">${b("إلغاء الاشتراك", "Cancel")}</button>` : `<button type="button" class="btn btn-gold sm" data-sact="reactivate">${b("إعادة التفعيل", "Reactivate")}</button>`}<button type="button" class="btn btn-danger sm" data-sact="delete">${ic("trash", 16)} ${b("حذف الاشتراك", "Delete subscription")}</button></div>`;
    }
    if (S.stab === "subscriber") {
      return `<dl class="adm-dl"><div><dt>${b("الاسم", "Name")}</dt><dd>${esc(uname(u))}</dd></div><div><dt>${b("البريد", "Email")}</dt><dd dir="ltr">${esc(u.email || "—")}</dd></div><div><dt>${b("الدور", "Role")}</dt><dd>${roleBadge(u)}</dd></div><div><dt>${b("حالة الحساب", "Account")}</dt><dd>${statusBadge(u)}</dd></div><div><dt>${b("تاريخ التسجيل", "Joined")}</dt><dd>${fmtD(u.created_at)}</dd></div><div><dt>${b("اشتراكات المشترك", "Subscriptions")}</dt><dd>${N(S.subs.filter((x) => x.user_id === u.id).length)}</dd></div></dl>
        <div class="adm-qa"><button type="button" class="btn btn-line sm" data-sact="openuser">${ic("users", 16)} ${b("فتح في المستخدمين", "Open in Users")}</button></div>`;
    }
    if (S.stab === "course") {
      const acc = S.access.find((a) => a.program_id === s.program_id), n = S.subs.filter((x) => x.program_id === s.program_id && eff(x) === "active").length, cl = progCourseList(s.program_id);
      return `<dl class="adm-dl"><div><dt>${b("البرنامج", "Program")}</dt><dd>${esc(cTitle(s.program_id))}</dd></div><div><dt>${b("الوحدات المتضمنة", "Included units")}</dt><dd>${N(cl.length)}</dd></div><div><dt>${b("عدد الدروس", "Lessons")}</dt><dd>${N(cl.reduce((t, x) => t + x.lessons.length, 0))}</dd></div><div><dt>${b("الوصول", "Access")}</dt><dd>${acc && acc.requires_subscription ? b("يتطلب اشتراكًا", "Subscription required") : b("مفتوح للجميع", "Open to everyone")}</dd></div><div><dt>${b("مشتركون نشطون", "Active subscribers")}</dt><dd>${N(n)}</dd></div></dl>
        ${cl.length ? `<ul class="adm-mini">${cl.map((x) => `<li lang="ar">${esc(x.title)}</li>`).join("")}</ul>` : `<p class="hint">${b("هذا البرنامج قريبًا ولا يتضمن محتوى بعد.", "This program is coming soon and has no content yet.")}</p>`}
        ${acc && acc.requires_subscription ? "" : `<p class="hint">${b("هذا البرنامج غير مقيّد حاليًا، فالاشتراك لا يغيّر وصول أحد حتى تفعّل «يتطلب اشتراكًا» من إعدادات الوصول.", "This program is not gated yet, so subscriptions don't change anyone's access until you enable “Subscription required” in Program access.")}</p>`}`;
    }
    if (S.stab === "progress") {
      const cl = progCourseList(s.program_id);
      if (!cl.length) return `<div class="adm-empty sm"><p>${b("لا يوجد محتوى بعد.", "No content yet.")}</p></div>`;
      return `<div class="adm-courses">${cl.map((c) => { const p = courseStat(u.id, c), pct = Math.round(((p.done + (p.quiz && p.quiz.passed ? 1 : 0)) / (p.total + 1)) * 100); return `<div class="adm-course"><div class="ch"><b lang="ar">${esc(c.title)}</b>${p.complete ? `<span class="abadge is-ok">${ic("trophy", 13)} ${b("مكتملة", "Completed")}</span>` : ""}</div><div class="bar-p"><i style="width:${pct}%"></i></div><small>${N(p.done)}/${N(p.total)} ${b("دروس", "lessons")} · ${p.quiz ? b("الاختبار: ", "Quiz: ") + N(p.quiz.best_score) + "%" : b("لم يُجرَ اختبار", "No quiz yet")}</small></div>`; }).join("")}</div>
        <p class="hint">${b("التقدم والشهادات محفوظة دائمًا ولا تتأثر بالتمديد أو الإلغاء أو الانتهاء.", "Progress and certificates are always preserved through extension, cancellation or expiry.")}</p>`;
    }
    const evs = S.events.filter((x) => x.subscription_id === s.id), L = { created: b("أُنشئ الاشتراك", "Created"), updated: b("عُدّل", "Updated"), extended: b("مُدّد", "Extended"), renewed: b("جُدّد", "Renewed"), cancelled: b("أُلغي", "Cancelled"), reactivated: b("أُعيد تفعيله", "Reactivated") };
    const det = (x) => { const d = x.details || {}; if (x.action === "extended") return extName(d.from, d.to) + " · " + fmtD(d.from) + " ← " + fmtD(d.to); if (x.action === "renewed") return fmtD(d.from) + " ← " + fmtD(d.to); if (x.action === "cancelled" && d.reason) return d.reason; if (x.action === "reactivated") return d.expires_at ? fmtD(d.expires_at) : ""; if (x.action === "created") return cTitle(d.program); return ""; };
    return evs.length ? `<ol class="adm-tl">${evs.map((x) => `<li><span class="dot">${ic("check", 14)}</span><div><b>${L[x.action] || esc(x.action)}</b><small>${esc(uname(userOf(x.actor)))}${det(x) ? " · " + esc(det(x)) : ""}</small></div><time>${fmtD(x.created_at)}</time></li>`).join("")}</ol>` : `<div class="adm-empty sm">${ic("book", 28)}<p>${b("لا يوجد سجل.", "No history.")}</p></div>`;
  }

  function subDlg(sub) {
    const edit = !!sub, today = ymd(new Date()), sd = edit ? ymd(sub.starts_at) : today;
    const d = dialog(`<form class="adm-dlgf" id="subf"><h3>${edit ? b("تعديل الاشتراك", "Edit subscription") : b("إضافة اشتراك", "Add Subscription")}</h3>
      ${edit ? `<p><b>${esc(uname(userOf(sub.user_id)))}</b> · <span lang="ar">${esc(cTitle(sub.program_id))}</span></p>` : `<label for="s-uq">${b("المشتركون (يمكن تحديد أكثر من متدرب)", "Subscribers (you can select several)")}</label><input id="s-uq" type="search" autocomplete="off" placeholder="${b("ابحث بالرمز أو الاسم أو البريد", "Search code, name or email")}"><div id="s-users" class="adm-pick" role="group" aria-label="${b("المشتركون", "Subscribers")}"></div><div class="adm-pickbar"><span id="s-count" aria-live="polite"></span><button type="button" class="btn btn-line sm" id="s-all">${b("تحديد الظاهرين", "Select shown")}</button><button type="button" class="btn btn-line sm" id="s-none">${b("إلغاء التحديد", "Clear")}</button></div>
      <label for="s-program">${b("البرنامج", "Program")}</label><select id="s-program" required>${allProgs().map((p) => `<option value="${p.id}">${esc(cTitle(p.id))}</option>`).join("")}</select>`}
      <div class="adm-2c"><div><label for="s-start">${b("تاريخ البدء", "Start date")}</label><input id="s-start" type="date" required value="${sd}"></div>
        <div><label for="s-exp">${b("تاريخ الانتهاء", "Expiry date")}</label><input id="s-exp" type="date" readonly tabindex="-1"></div></div>
      <p class="hint">${b("مدة الاشتراك 6 أشهر من تاريخ البدء. حساب المدير بلا انتهاء.", "A subscription lasts 6 months from its start date. The admin account never expires.")}</p>
      <label for="s-status">${b("الحالة", "Status")}</label><select id="s-status"><option value="active">${b("نشط", "Active")}</option><option value="pending">${b("معلّق (لم يُفعَّل بعد)", "Pending (not activated yet)")}</option></select>
      <label for="s-scope">${b("نوع الاشتراك", "Subscription type")}</label><select id="s-scope"><option value="full">${b("بكج الدورة كاملًا (الدروس والاختبارات)", "Full course package (lessons and exams)")}</option><option value="exams">${b("الاختبارات فقط (بدون الدروس)", "Exams only (no lessons)")}</option></select>
      <label for="s-notes">${b("ملاحظات (اختياري)", "Notes (optional)")}</label><textarea id="s-notes" rows="2" maxlength="500"></textarea>
      <p id="s-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${edit ? b("حفظ التغييرات", "Save changes") : b("إضافة الاشتراك", "Add subscription")}</button></div></form>`);
    const picked = new Set(); /* المتدربون المحددون عند الإضافة */
    if (!edit && S.presetProgram) { $("#s-program", d).value = S.presetProgram; S.presetProgram = null; }
    /* عند التعديل يبقى الانتهاء المخزَّن (قد يكون مجدَّدًا) ما لم يتغير تاريخ البدء */
    const expFor = (uid) => { const st = $("#s-start", d).value; if (edit && sub.expires_at && st === ymd(sub.starts_at) && userOf(uid).role !== "admin") return ymd(sub.expires_at); return st ? subEnd(uid, st) : ""; };
    const syncExp = () => { $("#s-exp", d).value = expFor(edit ? sub.user_id : null); };
    $("#s-start", d).onchange = syncExp;
    if (edit) {
      syncExp(); $("#s-status", d).value = sub.status; $("#s-notes", d).value = sub.notes || ""; $("#s-scope", d).value = sub.scope || "full";
    } else {
      const count = () => { $("#s-count", d).textContent = b("المحددون: ", "Selected: ") + N(picked.size); };
      /* لا يظهر من له اشتراك سارٍ (أو معلّق) في البرنامج المختار؛ المنتهي يبقى ظاهرًا مع تنبيه لتجديده */
      const subOf = (u, pid) => S.subs.filter((x) => x.user_id === u.id && x.program_id === pid && x.status !== "cancelled");
      const running = (u, pid) => subOf(u, pid).some((x) => eff(x) !== "expired");
      const fill = () => { const q = $("#s-uq", d).value.trim().toLowerCase(), pid = $("#s-program", d).value;
        picked.forEach((id) => { if (running({ id }, pid)) picked.delete(id); });
        $("#s-users", d).innerHTML = S.users.filter((u) => !running(u, pid)).filter((u) => !q || ((u.full_name || "") + " " + (u.email || "") + " " + userNo(u) + " " + courseNos(u).join(" ")).toLowerCase().includes(q)).sort((a, c) => uname(a).localeCompare(uname(c))).map((u) => `<label class="chk"><input type="checkbox" value="${esc(u.id)}" ${picked.has(u.id) ? "checked" : ""}> <span dir="auto">${u.member_code ? esc(userNo(u)) + " · " : ""}${esc(uname(u))}</span> <small dir="ltr">${esc(u.email || "")}</small>${subOf(u, pid).length ? ` <em class="you">${b("منتهٍ: استعمل «تجديد»", "Expired: use Renew")}</em>` : ""}</label>`).join("") || `<p class="muted">${b("لا يوجد متدرب مطابق.", "No matching learner.")}</p>`;
        count(); };
      $("#s-users", d).onchange = (e) => { const cb = e.target; if (cb.type !== "checkbox") return; if (cb.checked) picked.add(cb.value); else picked.delete(cb.value); count(); };
      $("#s-all", d).onclick = () => { $$("#s-users input", d).forEach((x) => picked.add(x.value)); fill(); };
      $("#s-none", d).onclick = () => { picked.clear(); fill(); };
      if (S.presetUser) { picked.add(S.presetUser); S.presetUser = null; }
      $("#s-uq", d).oninput = fill; $("#s-program", d).onchange = fill; fill(); syncExp();
    }
    $("[data-close]", d).onclick = () => d.close();
    $("#subf", d).onsubmit = async (e) => {
      e.preventDefault(); const err = $("#s-err", d), btn = $("[type=submit]", d); err.textContent = "";
      const st = $("#s-start", d).value;
      if (!st) { err.textContent = b("حدّد تاريخ البدء.", "Pick a start date."); return; }
      const cid = edit ? sub.program_id : $("#s-program", d).value;
      if (!edit && !picked.size) { err.textContent = b("اختر متدربًا واحدًا على الأقل.", "Select at least one learner."); return; }
      const ce = !edit && window.KADM ? KADM.checkEnroll(cid) : ""; if (ce) { err.textContent = ce; return; }
      btn.disabled = true;
      try {
        const terms = (uid) => { const ex = expFor(uid); return { p_plan: ex ? "semi" : "lifetime", p_expires: ex ? endISO(ex) : null }; };
        const base = { p_status: $("#s-status", d).value, p_notes: $("#s-notes", d).value };
        const starts = edit && st === ymd(sub.starts_at) ? sub.starts_at : startISO(st);
        if (edit) { const t = terms(sub.user_id); if (starts === sub.starts_at && sub.expires_at && t.p_expires) { t.p_plan = sub.plan; t.p_expires = sub.expires_at; } await rpc("admin_update_subscription", { p_id: sub.id, p_plan: t.p_plan, p_starts: starts, p_expires: t.p_expires, p_status: base.p_status, p_notes: base.p_notes, p_scope: $("#s-scope", d).value }); d.close(); await refresh(); toast(b("تم حفظ الاشتراك.", "Subscription saved.")); return; }
        /* إضافة لكل متدرب محدد بالتتابع؛ من له اشتراك قائم في الدورة يُتخطى ويُذكر */
        let ok = 0; const fail = [];
        for (const uid of Array.from(picked)) {
          try {
            if (S.subs.some((x) => x.user_id === uid && x.program_id === cid && x.status !== "cancelled")) throw new Error("duplicate subscription");
            const t = terms(uid);
            await rpc("admin_add_subscription", { p_user: uid, p_program: cid, p_plan: t.p_plan, p_starts: starts, p_expires: t.p_expires, p_status: base.p_status, p_notes: base.p_notes, p_scope: $("#s-scope", d).value });
            ok++; picked.delete(uid);
          } catch (x) { fail.push(uname(userOf(uid)) + ": " + serr(x)); }
        }
        if (ok) await refresh();
        if (!fail.length) { d.close(); toast(ok === 1 ? b("تمت إضافة الاشتراك.", "Subscription added.") : b("تمت إضافة الاشتراكات: ", "Subscriptions added: ") + N(ok)); return; }
        /* تبقى النافذة وفيها من تعذّرت إضافتهم فقط */
        $$("#s-users input", d).forEach((x) => (x.checked = picked.has(x.value))); $("#s-count", d).textContent = b("المحددون: ", "Selected: ") + N(picked.size);
        err.textContent = (ok ? b("أُضيف ", "Added ") + N(ok) + " · " : "") + b("لم يُضف: ", "Not added: ") + fail.join(" — "); btn.disabled = false;
      } catch (x) { err.textContent = serr(x); btn.disabled = false; }
    };
    return d;
  }
  function extendDlg(s, reactivate) {
    const cur = s.expires_at ? new Date(s.expires_at) : null, base = cur && cur.getTime() > Date.now() ? cur : new Date(), expired = !(cur && cur.getTime() > Date.now());
    const d = dialog(`<form class="adm-dlgf" id="extf"><h3>${reactivate ? b("إعادة التفعيل بتاريخ جديد", "Reactivate with new expiry") : expired ? b("تجديد الاشتراك", "Renew subscription") : b("تمديد الاشتراك", "Extend subscription")}</h3>
      <p>${esc(uname(userOf(s.user_id)))} · <span>${esc(cTitle(s.program_id))}</span></p>
      <dl class="adm-dl"><div><dt>${b("الانتهاء الحالي", "Current expiry")}</dt><dd>${cur ? fmtD(cur) : "—"}</dd></div></dl>
      ${expired ? "" : `<div class="adm-chips" role="group" aria-label="${b("مدة التمديد", "Extension period")}">${EXT.map(([k, a, e], i) => `<button type="button" class="btn sm ${i ? "btn-line" : "btn-gold"}" data-ext="${k}" aria-pressed="${!i}">${b(a, e)}</button>`).join("")}</div>`}
      <label for="x-exp">${expired ? b("تاريخ الانتهاء الجديد (6 أشهر)", "New expiry date (6 months)") : b("تاريخ الانتهاء الجديد", "New expiry date")}</label><input id="x-exp" type="date" readonly tabindex="-1">
      <p id="x-prev" class="adm-prev" aria-live="polite"></p>
      <p class="hint">${b("يُحدَّث السجل نفسه (بلا اشتراك مكرر) ويبقى تقدّم المتدرب كما هو.", "The same record is updated (no duplicate) and the learner's progress is kept.")}</p>
      <p id="x-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("تأكيد", "Confirm")}</button></div></form>`);
    const prev = () => { const v = $("#x-exp", d).value; $("#x-prev", d).textContent = v ? b("الانتهاء الجديد: ", "New expiry: ") + fmtD(endISO(v)) + " (" + (cur && !expired ? "+" + N(Math.round((new Date(endISO(v)) - cur) / 864e5)) + b(" يوم عن الحالي", " days vs current") : N(Math.ceil((new Date(endISO(v)) - Date.now()) / 864e5)) + b(" يوم من اليوم", " days from today")) + ")" : ""; };
    $("#x-exp", d).value = expired ? addMonths(ymd(base), SUB_MONTHS) : extTo(base, EXT[0][0]); prev();
    $$("[data-ext]", d).forEach((x) => (x.onclick = () => { $$("[data-ext]", d).forEach((y) => { const on = y === x; y.classList.toggle("btn-gold", on); y.classList.toggle("btn-line", !on); y.setAttribute("aria-pressed", on); }); $("#x-exp", d).value = extTo(base, x.dataset.ext); prev(); }));
    $("[data-close]", d).onclick = () => d.close();
    $("#extf", d).onsubmit = async (e) => {
      e.preventDefault(); const v = $("#x-exp", d).value, err = $("#x-err", d); err.textContent = "";
      if (!v || new Date(endISO(v)) <= Date.now() || (!expired && !reactivate && new Date(endISO(v)) <= cur)) { err.textContent = serr("new expiry must be later"); return; }
      const btn = $("[type=submit]", d); btn.disabled = true;
      try {
        if (reactivate) await rpc("admin_reactivate_subscription", { p_id: s.id, p_expires: endISO(v) }); else await rpc("admin_extend_subscription", { p_id: s.id, p_new_expires: endISO(v) });
        d.close(); await refresh(); toast(reactivate ? b("تمت إعادة التفعيل.", "Subscription reactivated.") : expired ? b("تم تجديد الاشتراك.", "Subscription renewed.") : b("تم تمديد الاشتراك.", "Subscription extended."));
      } catch (x) { err.textContent = serr(x); btn.disabled = false; }
    };
  }
  function accessDlg() {
    const d = dialog(`<form class="adm-dlgf" id="accf"><h3>${b("إعدادات وصول البرامج", "Program access settings")}</h3>
      <p>${b("عند تفعيل «يتطلب اشتراكًا» لا يستطيع المتدرب حفظ تقدمه ونتائجه في البرنامج إلا باشتراك نشط، ويُقفل الدخول لها في الواجهة. المديرون مستثنون. البرامج غير المقيّدة مفتوحة للجميع كما هي الآن.", "When “Subscription required” is on, learners can't save progress or results in the course without an active subscription, and the course is locked in the UI. Admins are exempt. Ungated courses stay open to everyone as today.")}</p>
      <div class="adm-acc">${allProgs().map((c) => { const a = S.access.find((x) => x.program_id === c.id), n = S.subs.filter((x) => x.program_id === c.id && eff(x) === "active").length; return `<label class="chk"><input type="checkbox" data-cid="${c.id}" ${a && a.requires_subscription ? "checked" : ""}> <span>${esc(cTitle(c.id))}</span> <small>${N(n)} ${b("نشط", "active")}</small></label>`; }).join("")}</div>
      <p id="c-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#accf", d).onsubmit = async (e) => {
      e.preventDefault(); const btn = $("[type=submit]", d); btn.disabled = true;
      try {
        for (const cb of $$("[data-cid]", d)) { const a = S.access.find((x) => x.program_id === cb.dataset.cid); if (!a || a.requires_subscription !== cb.checked) await rpc("admin_set_program_access", { p_program: cb.dataset.cid, p_required: cb.checked }); }
        d.close(); await refresh(); toast(b("تم حفظ إعدادات الوصول.", "Access settings saved."));
      } catch (x) { $("#c-err", d).textContent = serr(x); btn.disabled = false; }
    };
  }
  /* تعديل رقم المتدرب لدورة اشتراكه (المدير فقط، عبر admin_set_trainee_no) */
  const tnoRec = (s) => (userOf(s.user_id).role === "admin" ? null : S.ctr.find((x) => x.user_id === s.user_id && x.program_id === s.program_id));
  function tnoDlg(s) {
    const r = tnoRec(s); if (!r) return;
    const d = dialog(`<form class="adm-dlgf" id="tnof"><h3>${b("تعديل رقم المتدرب", "Edit trainee number")}</h3><p><b>${esc(uname(userOf(s.user_id)))}</b> · <span lang="ar">${esc(cTitle(s.program_id))}</span></p>
      <p>${b("الرقم الحالي: ", "Current: ")}${window.tnBadge(s.program_id, courseNo(s.user_id, s.program_id))}</p>
      <label for="tno-n">${b("الرقم الجديد (أرقام فقط)", "New number (digits only)")}</label><input id="tno-n" type="number" min="1" max="999999" step="1" required dir="ltr" value="${esc(r.trainee_no)}">
      <p id="tno-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#tnof", d).onsubmit = async (e) => {
      e.preventDefault(); const n = Number($("#tno-n", d).value), err = $("#tno-err", d), btn = $("[type=submit]", d); err.textContent = "";
      if (!Number.isInteger(n) || n < 1 || n > 999999) { err.textContent = b("اكتب رقمًا من 1 إلى 999999.", "Enter a number from 1 to 999999."); return; }
      btn.disabled = true;
      try { await rpc("admin_set_trainee_no", { p_user: s.user_id, p_program: s.program_id, p_no: n }); d.close(); await refresh(); toast(b("تم تعديل رقم المتدرب.", "Trainee number updated.")); }
      catch (x) { const m = String((x && x.message) || x); err.textContent = m.includes("taken") ? b("هذا الرقم خُصّص من قبل لمتدرب آخر في نفس الدورة، ولا يُعاد استخدامه.", "This number was already issued to another trainee in this course and cannot be reused.") : errMsg(x); btn.disabled = false; }
    };
  }
  async function subAction(act, s) {
    try {
      if (act === "edit") return subDlg(s);
      if (act === "tno") return tnoDlg(s);
      if (act === "extend") return extendDlg(s, false);
      if (act === "cancel") {
        if (!(await confirmDlg(b("إلغاء الاشتراك؟", "Cancel subscription?"), esc(uname(userOf(s.user_id))) + b(" سيفقد الوصول إلى ", " will lose access to ") + esc(cTitle(s.program_id)) + b(" فورًا (إن كانت مقيّدة). يبقى تقدّمه وشهاداته وحسابه كما هي، ويمكنك إعادة التفعيل لاحقًا.", " immediately if it is gated. Progress, certificates and the account are kept, and you can reactivate later."), b("إلغاء الاشتراك", "Cancel subscription"), true))) return;
        await rpc("admin_cancel_subscription", { p_id: s.id, p_reason: null }); await refresh(); toast(b("تم إلغاء الاشتراك.", "Subscription cancelled."));
      } else if (act === "delete") {
        if (!(await confirmDlg(b("حذف الاشتراك نهائيًا؟", "Delete subscription permanently?"), esc(uname(userOf(s.user_id))) + b(" — اشتراكه في ", " — subscription to ") + esc(cTitle(s.program_id)) + b(" سيُحذف نهائيًا مع سجل أحداثه ولا يمكن التراجع. حساب المتدرب وتقدّمه وشهاداته تبقى كما هي. للإيقاف المؤقت استعمل «إلغاء الاشتراك».", " will be deleted permanently with its event log and cannot be undone. The learner's account, progress and certificates are kept. To pause access use “Cancel subscription”."), b("حذف نهائيًا", "Delete permanently"), true))) return;
        await rpc("admin_delete_subscription", { p_id: s.id }); if (S.ssel === s.id) S.ssel = null; await refresh(); toast(b("تم حذف الاشتراك.", "Subscription deleted."));
      } else if (act === "reactivate") {
        if (s.expires_at && new Date(s.expires_at).getTime() <= Date.now()) return extendDlg(s, true);
        if (!(await confirmDlg(b("إعادة تفعيل الاشتراك؟", "Reactivate subscription?"), esc(uname(userOf(s.user_id))) + b(" سيستعيد الوصول إلى ", " will regain access to ") + esc(cTitle(s.program_id)) + ".", b("إعادة التفعيل", "Reactivate")))) return;
        await rpc("admin_reactivate_subscription", { p_id: s.id, p_expires: null }); await refresh(); toast(b("تمت إعادة التفعيل.", "Subscription reactivated."));
      }
    } catch (x) { toast(serr(x), true); }
  }

  /* ---------- التحديد المتعدد والإجراءات الجماعية (المستخدمون: u، الاشتراكات: s) ---------- */
  const pickSet = (k) => (k === "u" ? (S.pick = S.pick || new Set()) : (S.spick = S.spick || new Set()));
  /* المحدد لا يتعدى المعروض بعد البحث والتصفية، حتى لا يُنفَّذ إجراء على صف مخفي */
  const prunePick = (k, list) => { const set = pickSet(k), ok = new Set(list.map((x) => x.id)); set.forEach((id) => { if (!ok.has(id)) set.delete(id); }); return set; };
  const pickCell = (k, id, label) => `<td class="col-pick"><input type="checkbox" data-pk="${k}" value="${esc(id)}" ${pickSet(k).has(id) ? "checked" : ""} aria-label="${esc(b("تحديد ", "Select ") + label)}"></td>`;
  const pickHead = (k, page) => `<th class="col-pick"><input type="checkbox" data-pkall="${k}" ${page.length && page.every((x) => pickSet(k).has(x.id)) ? "checked" : ""} aria-label="${b("تحديد كل الصفحة", "Select the whole page")}"></th>`;
  function bulkBar(k, list) {
    const n = pickSet(k).size; if (!n) return "";
    const btn = (act, label, cls) => `<button type="button" class="btn ${cls || "btn-line"} sm" data-bulk="${k}:${act}">${label}</button>`;
    const acts = k === "u"
      ? btn("activate", b("تفعيل", "Activate")) + btn("suspend", b("إيقاف", "Suspend")) + btn("export", b("تصدير المحدد", "Export selected")) + btn("delete", b("حذف", "Delete"), "btn-danger")
      : btn("extend", b("تمديد", "Extend")) + btn("reactivate", b("إعادة تفعيل", "Reactivate")) + btn("cancel", b("إلغاء الاشتراك", "Cancel")) + btn("export", b("تصدير المحدد", "Export selected")) + btn("delete", b("حذف", "Delete"), "btn-danger");
    return `<div class="adm-bulk" role="region" aria-label="${b("إجراءات المحدد", "Selected actions")}"><b>${b("المحدد: ", "Selected: ")}${N(n)}</b>${n < list.length ? btn("all", b("تحديد الكل", "Select all") + " (" + N(list.length) + ")") : ""}${btn("none", b("إلغاء التحديد", "Clear"))}<span class="adm-bulk-acts">${acts}</span></div>`;
  }
  /* تأكيد يعرض الأسماء؛ وفي الحذف يُطلب كتابة العدد */
  function bulkConfirm(title, names, note, label, danger, typeCount) {
    return new Promise((res) => {
      let ok = false;
      const d = dialog(`<form class="adm-dlgf" id="bkf"><h3>${title}</h3><p>${note}</p><ul class="adm-bulk-names">${names.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${typeCount ? `<label for="bk-n">${b("للتأكيد اكتب العدد ", "To confirm, type the count ")}<b dir="ltr">${names.length}</b></label><input id="bk-n" type="text" inputmode="numeric" dir="ltr" autocomplete="off">` : ""}<div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn ${danger ? "btn-danger" : "btn-gold"} sm" ${typeCount ? "disabled" : ""}>${label}</button></div></form>`);
      const go = $("[type=submit]", d), inp = $("#bk-n", d);
      if (inp) inp.oninput = () => { go.disabled = inp.value.trim() !== String(names.length); };
      $("[data-close]", d).onclick = () => d.close();
      $("#bkf", d).onsubmit = (e) => { e.preventDefault(); ok = true; d.close(); };
      d.addEventListener("close", () => res(ok));
    });
  }
  /* تنفيذ متتابع: فشل عنصر لا يوقف البقية، ثم ملخص واحد */
  async function bulkRun(k, items, one) {
    if (S.busy) return; S.busy = true;
    let done = 0, failed = 0, why = "";
    toast(b("جارٍ التنفيذ…", "Working…"));
    for (const it of items) { try { await one(it); done++; } catch (x) { failed++; why = why || (k === "u" ? errMsg(x) : serr(x)); } }
    pickSet(k).clear(); S.busy = false;
    try { await refresh(); } catch (x) { /* التحديث اللاحق يعيد المحاولة */ }
    toast(b("تم: ", "Done: ") + N(done) + (failed ? " · " + b("تعذّر: ", "Failed: ") + N(failed) + " (" + why + ")" : ""), !!failed);
  }
  async function userBulk(act) {
    const list = visible(), picked = list.filter((u) => pickSet("u").has(u.id));
    if (!picked.length) return;
    if (act === "export") return downloadCsv("users-selected.csv", [["name", "email", "phone", "country", "city", "role", "status"], ...picked.map((u) => [uname(u), u.email || "", u.phone || "", u.country || "", u.city || "", u.role, stOf(u)])]);
    /* لا حسابك ولا حسابات المديرين في الإيقاف والحذف الجماعي */
    const todo = picked.filter((u) => u.id !== C.user.id && (act === "activate" || u.role !== "admin")), skip = picked.length - todo.length;
    if (!todo.length) return toast(b("لا يمكن تنفيذ الإجراء على المحدد (حسابات مديرين).", "This action can't be applied to the selection (admin accounts)."), true);
    const names = todo.map((u) => uname(u) + (u.email ? " · " + u.email : "")), sk = skip ? " " + b("استُثني من المديرين: ", "Admins skipped: ") + N(skip) + "." : "";
    const [title, note, label, danger] = act === "delete" ? [b("حذف المستخدمين نهائيًا؟", "Delete users permanently?"), b("سيُحذفون مع كل تقدمهم ونتائجهم، ولا يمكن التراجع.", "They are deleted with all progress and results. This cannot be undone."), b("حذف نهائي", "Delete permanently"), true]
      : act === "suspend" ? [b("إيقاف الحسابات؟", "Suspend accounts?"), b("لن يتمكنوا من حفظ تقدمهم حتى تُعاد تفعيلها.", "They can't save progress until reactivated."), b("إيقاف", "Suspend"), true]
        : [b("تفعيل الحسابات؟", "Activate accounts?"), "", b("تفعيل", "Activate"), false];
    if (!(await bulkConfirm(title, names, note + sk, label, danger, act === "delete"))) return;
    await bulkRun("u", todo, (u) => (act === "delete" ? rpc("admin_delete_user", { target: u.id }) : rpc("admin_set_status", { target: u.id, new_status: act === "suspend" ? "suspended" : "active" })));
    if (S.sel && !S.users.some((u) => u.id === S.sel)) { S.sel = null; draw(); }
  }
  const live = (s) => s.expires_at && new Date(s.expires_at).getTime() > Date.now();
  async function subBulk(act) {
    const list = subsVisible(), picked = list.filter((s) => pickSet("s").has(s.id));
    if (!picked.length) return;
    const nameOf = (s) => uname(userOf(s.user_id)) + " · " + cTitle(s.program_id);
    if (act === "export") return downloadCsv("subscriptions-selected.csv", [["trainee_no", "name", "email", "program", "status", "start", "expiry"], ...picked.map((s) => [regNo(s), uname(userOf(s.user_id)), userOf(s.user_id).email || "", cTitle(s.program_id), eff(s), String(s.starts_at || "").slice(0, 10), String(s.expires_at || "").slice(0, 10)])]);
    const fits = act === "cancel" ? (s) => eff(s) !== "cancelled" : act === "reactivate" ? (s) => eff(s) === "cancelled" && (!s.expires_at || live(s)) : act === "extend" ? (s) => eff(s) !== "cancelled" && live(s) : () => true;
    const todo = picked.filter(fits), skip = picked.length - todo.length;
    if (!todo.length) return toast(act === "reactivate" ? b("لا اشتراك ملغى وغير منتهٍ في المحدد. المنتهي يُجدَّد بالتمديد.", "No cancelled, unexpired subscription selected.") : b("لا يوجد في المحدد ما ينطبق عليه الإجراء.", "Nothing in the selection fits this action."), true);
    const sk = skip ? " " + b("استُثني ما لا ينطبق عليه: ", "Skipped (not applicable): ") + N(skip) + "." : "";
    if (act === "extend") {
      let k = "";
      const d = dialog(`<div class="adm-dlgf"><h3>${b("تمديد المحدد", "Extend selected")} (${N(todo.length)})</h3><p>${b("تُضاف المدة إلى تاريخ الانتهاء الحالي. المنتهي يُجدَّد من قائمة النقاط.", "Added to the current expiry. Renew expired ones from the row menu.")}${sk}</p><div class="adm-chips">${EXT.map(([x, a, e]) => `<button type="button" class="btn btn-line sm" data-ext="${x}">${b(a, e)}</button>`).join("")}</div><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button></div></div>`);
      await new Promise((res) => { $$("[data-ext]", d).forEach((x) => (x.onclick = () => { k = x.dataset.ext; d.close(); })); $("[data-close]", d).onclick = () => d.close(); d.addEventListener("close", res); });
      if (!k) return;
      return bulkRun("s", todo, (s) => rpc("admin_extend_subscription", { p_id: s.id, p_new_expires: endISO(extTo(new Date(s.expires_at), k)) }));
    }
    const [title, note, label, danger, fn] = act === "delete" ? [b("حذف الاشتراكات نهائيًا؟", "Delete subscriptions permanently?"), b("تُحذف مع سجل أحداثها ولا يمكن التراجع. حسابات المتدربين وتقدمهم تبقى.", "Deleted with their event log. Accounts and progress are kept."), b("حذف نهائي", "Delete permanently"), true, (s) => rpc("admin_delete_subscription", { p_id: s.id })]
      : act === "cancel" ? [b("إلغاء الاشتراكات؟", "Cancel subscriptions?"), b("يفقدون الوصول فورًا، ويمكن إعادة التفعيل لاحقًا.", "Access is lost immediately; you can reactivate later."), b("إلغاء الاشتراك", "Cancel subscriptions"), true, (s) => rpc("admin_cancel_subscription", { p_id: s.id, p_reason: null })]
        : [b("إعادة تفعيل الاشتراكات؟", "Reactivate subscriptions?"), "", b("إعادة التفعيل", "Reactivate"), false, (s) => rpc("admin_reactivate_subscription", { p_id: s.id, p_expires: null })];
    if (!(await bulkConfirm(title, todo.map(nameOf), note + sk, label, danger, act === "delete"))) return;
    await bulkRun("s", todo, fn);
    if (S.ssel && !S.subs.some((s) => s.id === S.ssel)) { S.ssel = null; draw(); }
  }
  function bulkClick(v) {
    const [k, act] = v.split(":"), redraw = k === "u" ? refreshTable : refreshSubs;
    if (act === "none") { pickSet(k).clear(); return redraw(); }
    if (act === "all") { (k === "u" ? visible() : subsVisible()).forEach((x) => pickSet(k).add(x.id)); return redraw(); }
    return k === "u" ? userBulk(act) : subBulk(act);
  }
  function pickChange(el) {
    const k = el.dataset.pk || el.dataset.pkall, set = pickSet(k), per = S.per, page = k === "u" ? S.page : S.spage, list = k === "u" ? visible() : subsVisible();
    const ids = el.dataset.pk ? [el.value] : list.slice((page - 1) * per, page * per).map((x) => x.id);
    ids.forEach((id) => { if (k === "u" && id === C.user.id) return; if (el.checked) set.add(id); else set.delete(id); });
    return k === "u" ? refreshTable() : refreshSubs();
  }

  /* ---------- الأحداث ---------- */
  /* قوائم ⋮ تُعرض فوق الجدول ولا يقصّها إطار التمرير؛ وتنقلب للأعلى إن لم يتسع أسفلها (كل صفحات الإدارة) */
  const placeMenu = (m) => {
    const btn = m.previousElementSibling; m.removeAttribute("style"); if (!btn) return;
    Object.assign(m.style, { position: "fixed", animation: "none", left: "0", top: "0", right: "auto", insetInlineEnd: "auto", zIndex: "1000", maxHeight: (innerHeight - 16) + "px", overflowY: "auto" });
    m.style.left = "0"; m.style.right = "auto"; m.style.top = "0";
    const o = m.getBoundingClientRect(), r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    const x = Math.max(8, Math.min(getComputedStyle(m).direction === "rtl" ? r.left : r.right - w, document.documentElement.clientWidth - w - 8));
    const y = r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4;
    m.style.left = (x - o.left) + "px"; m.style.top = (y - o.top) + "px";
  };
  new MutationObserver((list) => list.forEach((x) => { const m = x.target; if (m.classList && m.classList.contains("kmenu") && !m.hidden) placeMenu(m); })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  const hideMenus = (e) => { if (e && e.target.closest && e.target.closest(".kmenu")) return; document.querySelectorAll(".kmenu:not([hidden])").forEach((m) => { m.hidden = true; const k = m.previousElementSibling; if (k) k.setAttribute("aria-expanded", "false"); }); };
  addEventListener("scroll", hideMenus, { capture: true, passive: true }); addEventListener("resize", () => hideMenus());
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
        if (!(await confirmDlg(b("تغيير الدور؟", "Change role?"), esc(uname(u)) + b(" سيصبح ", " will become ") + (role === "admin" ? b("مديرًا", "an admin") : b("مستخدمًا عاديًا", "a regular user")) + ".", b("تأكيد", "Confirm"), role === "admin"))) return;
        await rpc("admin_set_role", { target: u.id, new_role: role }); await refresh(); toast(b("تم تحديث الدور.", "Role updated."));
      }
    } catch (x) { toast(errMsg(x), true); }
  }
  function bind() {
    if (bound) return; bound = true;
    document.addEventListener("click", (e) => { if (view && !e.target.closest(".kebab")) closeMenus(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && view && view.querySelector(".adm-panel") && !document.querySelector("dialog[open]")) { S.sel = null; S.ssel = null; draw(); } });
  }
  function wire() {
    view.onclick = async (e) => {
      if (window.KADM && (KADM.click(e) || KADM.tabClick(e))) return;
      const t = e.target.closest("[data-sec],[data-akf],[data-dlpdf],[data-bc],[data-uact],[data-act],[data-id],[data-tab],[data-menu],[data-do],[data-page],[data-art],[data-ss],[data-sdo],[data-spage],[data-stab],[data-subtab],[data-sact],[data-bulk]"); if (!t) return;
      if (t.dataset.bulk) return bulkClick(t.dataset.bulk);
      if (t.dataset.dlpdf !== undefined) return devlogPdf();
      if (t.dataset.bc) { const c = t.dataset.bc; if (c.startsWith("sec:")) { S.section = c.slice(4); if (window.KADM) KADM.resetWorkspace(); return draw(); } if (c.startsWith("kadm:") && window.KADM) return KADM.go(c.slice(5)); return; }
      if (t.dataset.akf) { S.kf = t.dataset.akf; return draw(); }
      if (t.dataset.uact) { if (t.dataset.uact === "sub-add") { S.presetUser = S.sel; return subDlg(null); } const ss = S.subs.find((x) => x.id === t.dataset.sid); if (ss) return subAction(t.dataset.uact.slice(4), ss); return; }
      if (t.dataset.subtab) { S.subsTab = t.dataset.subtab; S.ssel = null; S.spage = 1; pickSet("s").clear(); return draw(); }
      if (t.dataset.sdo || t.dataset.ss || t.dataset.spage || t.dataset.stab || t.dataset.sact) {
        if (t.dataset.spage) { S.spage = +t.dataset.spage; return refreshSubs(); }
        if (t.dataset.stab) { S.stab = t.dataset.stab; return draw(); }
        if (t.dataset.ss) { S.stab = S.ssel === t.dataset.ss ? S.stab : "overview"; S.ssel = t.dataset.ss; return draw(); }
        if (t.dataset.sdo) { closeMenus(); const s = S.subs.find((x) => x.id === t.dataset.sid); if (!s) return; if (t.dataset.sdo === "view") { S.ssel = s.id; S.stab = "overview"; return draw(); } return subAction(t.dataset.sdo, s); }
        const a = t.dataset.sact, s = S.subs.find((x) => x.id === S.ssel);
        if (a === "add") return subDlg(null);
        if (a === "print") return printSubs();
        if (a === "export") return exportSubs();
        if (a === "import") return importSubsDlg();
        if (a === "access") return accessDlg();
        if (a === "close") { S.ssel = null; return draw(); }
        if (a === "openuser" && s) { S.section = "users"; S.sel = s.user_id; S.tab = "overview"; S.ssel = null; return draw(); }
        if (s) return subAction(a, s);
        return;
      }
      if (t.dataset.menu) { e.stopPropagation(); const m = t.nextElementSibling, open = m.hidden; closeMenus(); m.hidden = !open; t.setAttribute("aria-expanded", String(open)); return; }
      if (t.dataset.do) { closeMenus(); const u = S.users.find((x) => x.id === t.dataset.id); if (!u) return; if (t.dataset.do === "view") return select(u.id, "overview"); if (t.dataset.do === "edit") return select(u.id, "account"); if (t.dataset.do === "subs") return select(u.id, "subs"); if (t.dataset.do === "extend") { const ps = subList(u.id)[0]; if (!ps || eff(ps) === "cancelled") return select(u.id, "subs"); return extendDlg(ps, false); } return userAction(t.dataset.do, u); }
      if (t.dataset.art === "edit") { closeMenus(); const ax = S.arts.find((y) => y.slug === t.dataset.slug); if (ax) articleDlg(ax); return; }
      if (t.dataset.art) { closeMenus(); const slug = t.dataset.slug; try { if (t.dataset.art === "del") { if (!(await confirmDlg(b("حذف المقال؟", "Delete article?"), b("سيُحذف المقال نهائيًا.", "The article will be deleted permanently."), b("حذف", "Delete"), true))) return; await db.from("articles").delete().eq("slug", slug); } else { const on = t.dataset.pub !== "1"; await db.from("articles").update({ is_published: on, published_at: on ? new Date().toISOString() : null }).eq("slug", slug); } if (window.CLOUD.loadArticles) await window.CLOUD.loadArticles(); await refresh(); } catch (x) { toast(errMsg(x), true); } return; }
      if (t.dataset.sec) { S.section = t.dataset.sec; S.sel = null; S.ssel = null; return draw(); }
      if (t.dataset.page) { S.page = +t.dataset.page; return refreshTable(); }
      if (t.dataset.tab) { S.tab = t.dataset.tab; return draw(); }
      if (t.dataset.id && t.classList.contains("adm-ucell")) return select(t.dataset.id, S.sel === t.dataset.id ? S.tab : "overview");
      const act = t.dataset.act, u = S.users.find((x) => x.id === S.sel);
      if (act === "add") return addUserDlg();
      if (act === "import") return importDlg();
      if (act === "export") return exportUsers();
      if (act === "print") return printUsers();
      if (act === "add-art") return S.kf === "glossary" && window.AGLOSS ? AGLOSS.edit(null) : articleDlg(null);
      if (act === "close") { S.sel = null; return draw(); }
      if (act === "reset") return draw();
      if (u && act === "pw-set") return passwordDlg(u);
      if (u && act === "pw-reset") {
        /* طلب الاستعادة يمر بـSupabase Auth (/recover) فيحتاج رمز Turnstile عند تفعيل CAPTCHA: widget مؤقت بجوار الزر يُزال بعد الإرسال */
        const row = t.closest(".adm-row") || t, box = document.createElement("div"); row.after(box); t.disabled = true;
        const h = window.TS ? window.TS.mount(box, { lang: isAr() ? "ar" : "en" }) : null;
        try { const r = await C.resetPassword(u.email, h ? await h.getToken() : null); if (r.error) throw r.error; toast(b("أُرسل رابط الاستعادة إلى ", "Reset link sent to ") + u.email); }
        catch (x) { toast(errMsg(x), true); }
        finally { if (h) h.remove(); box.remove(); t.disabled = false; }
        return;
      }
      if (u && ["status", "delete", "role"].includes(act)) return userAction(act, u);
    };
    const clearDrag = () => { S.dragNav = null; $$(".adm-nav").forEach((x) => x.classList.remove("drag", "over-b", "over-a")); };
    const moveNav = (key, target, after) => { if (!key || !target || key === target) return; const o = navOrder().filter((k) => k !== key), i = o.indexOf(target); o.splice(i + (after ? 1 : 0), 0, key); saveNav(o); draw(); };
    view.ondragstart = (e) => { const n = e.target.closest && e.target.closest(".adm-nav"); if (!n) return; S.dragNav = n.dataset.sec; try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", S.dragNav); } catch (z) {} n.classList.add("drag"); };
    view.ondragover = (e) => { if (!S.dragNav) return; const n = e.target.closest(".adm-nav[draggable]"); if (!n || n.dataset.sec === S.dragNav) return; e.preventDefault(); const r = n.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2; $$(".adm-nav").forEach((x) => x.classList.remove("over-b", "over-a")); n.classList.add(after ? "over-a" : "over-b"); };
    view.ondrop = (e) => { if (!S.dragNav) return; const n = e.target.closest(".adm-nav[draggable]"); if (!n) return clearDrag(); e.preventDefault(); const r = n.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2, key = S.dragNav; clearDrag(); moveNav(key, n.dataset.sec, after); };
    view.ondragend = clearDrag;
    view.onkeydown = (e) => { const n = e.target.closest && e.target.closest(".adm-nav[draggable]"); if (!n || !e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return; e.preventDefault(); const o = navOrder(), i = o.indexOf(n.dataset.sec), j = e.key === "ArrowUp" ? i - 1 : i + 1; if (j < 0 || j >= o.length) return; moveNav(n.dataset.sec, o[j], e.key === "ArrowDown"); const nb = $('.adm-nav[data-sec="' + n.dataset.sec + '"]'); if (nb) nb.focus(); };
    view.oninput = (e) => { if (window.KADM && KADM.input(e)) return; if (e.target.id === "q") { S.q = e.target.value; S.page = 1; refreshTable(); } if (e.target.id === "sq") { S.sq = e.target.value; S.spage = 1; refreshSubs(); } };
    view.onchange = (e) => {
      if (window.KADM && KADM.change(e)) return;
      if (e.target.dataset && (e.target.dataset.pk || e.target.dataset.pkall)) return pickChange(e.target);
      const sm = { "sf-status": "sst", "sf-course": "scr", "sf-from": "sfrom", "sf-to": "sto", "sf-sort": "ssort" }[e.target.id]; if (sm) { S[sm] = e.target.value; S.spage = 1; refreshSubs(); return; }
      const m = { "f-course": "course", "f-role": "role", "f-status": "status", "f-sort": "sort" }[e.target.id]; if (m) { S[m] = e.target.value; S.page = 1; refreshTable(); }
    };
    view.onsubmit = async (e) => {
      if (window.KADM && KADM.submit(e)) return;
      if (e.target.id !== "acct") return; e.preventDefault();
      const u = S.users.find((x) => x.id === S.sel), err = $("#ac-err"); err.textContent = "";
      try { let newName = $("#ac-n").value; if (newName.trim() !== (u.full_name || "").trim()) { newName = window.passportName(newName); if (!newName) throw new Error(window.passportNameMsg(isAr())); } await rpc("admin_update_profile", { target: u.id, new_name: newName }); const phV = $("#ac-p").value.trim(); if (phV !== (u.phone || "")) { if (phV && !/^[0-9+() -]{5,25}$/.test(phV)) throw new Error(b("رقم الهاتف غير صالح (أرقام و + و - فقط).", "Invalid phone number.")); await rpc("admin_set_phone", { target: u.id, new_phone: phV }); } const coV = $("#ac-c").value, ciV = $("#ac-ci").value.trim(); if (coV !== (u.country || "") || ciV !== (u.city || "")) await rpc("admin_set_location", { target: u.id, new_country: coV, new_city: ciV }); const dv = $("#ac-d").value; if (dv && dv !== (u.created_at ? ymd(u.created_at) : "")) await rpc("admin_set_registration_date", { target: u.id, new_date: startISO(dv) }); await refresh(); toast(b("تم حفظ التغييرات.", "Changes saved.")); } catch (x) { err.textContent = errMsg(x); }
    };
  }

  /* ---------- المصادقة الثنائية للمدير ---------- */
  function mfaChallenge(factorId, title) {
    return new Promise((res) => {
      view.innerHTML = U.pageHead(title, "") + `<section class="sec"><div class="wrap"><form class="adm-mfa-box" id="mfa-f" autocomplete="off"><span class="adm-mfa-ic">${ic("lock", 28)}</span><h3>${b("التحقق بخطوتين", "Two-step verification")}</h3><p>${b("أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة (Google Authenticator أو ما يماثله).", "Enter the 6-digit code from your authenticator app.")}</p><input id="mfa-c" type="text" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" dir="ltr" autocomplete="one-time-code" required autofocus><div class="adm-err" id="mfa-e" role="alert"></div><button class="btn btn-gold" id="mfa-b" type="submit">${b("تأكيد", "Verify")}</button><a href="#/" class="adm-mfa-out" id="mfa-x">${b("تسجيل الخروج", "Sign out")}</a></form></div></section>`;
      const f = $("#mfa-f", view), inp = $("#mfa-c", view), er = $("#mfa-e", view); inp.focus();
      $("#mfa-x", view).onclick = async (e) => { e.preventDefault(); try { await C.client.auth.signOut(); } catch (x) {} location.hash = "#/"; location.reload(); };
      f.onsubmit = async (e) => {
        e.preventDefault(); er.textContent = ""; const bt = $("#mfa-b", view); bt.disabled = true;
        const r = await C.mfa.verify(factorId, inp.value);
        if (r.error) { er.textContent = b("الرمز غير صحيح أو منتهٍ. حاول مرة أخرى.", "Invalid or expired code. Try again."); bt.disabled = false; inp.select(); return; }
        res(true);
      };
    });
  }
  async function mfaEnrollDlg() {
    const r = await C.mfa.enroll();
    if (r.error || !r.data) { toast(b("تعذّر بدء التفعيل: ", "Could not start: ") + errMsg(r.error), true); return; }
    const t = r.data.totp, fid = r.data.id;
    const d = dialog(`<form class="adm-dlgf" id="mfae" autocomplete="off"><h3>${b("تفعيل التحقق بخطوتين", "Enable two-step verification")}</h3><p>${b("1) افتح تطبيق المصادقة وامسح الرمز، أو أدخل المفتاح يدويًا. 2) اكتب الرمز الظاهر في التطبيق للتأكيد.", "1) Scan the code in your authenticator app, or enter the key manually. 2) Type the code it shows to confirm.")}</p><div class="adm-mfa-qr"><img src="${esc(t.qr_code)}" alt="QR" width="176" height="176"></div><p class="adm-mfa-key" dir="ltr">${esc(t.secret)}</p><label for="mfa-v">${b("رمز التأكيد (6 أرقام)", "Confirmation code (6 digits)")}</label><input id="mfa-v" type="text" inputmode="numeric" maxlength="7" dir="ltr" autocomplete="one-time-code" required><div class="adm-err" id="mfa-ee" role="alert"></div><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button class="btn btn-gold sm" type="submit">${b("تفعيل", "Enable")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    d.addEventListener("close", async () => { if (!d.dataset.ok) { try { await C.client.auth.mfa.unenroll({ factorId: fid }); } catch (x) {} } });
    $("#mfae", d).onsubmit = async (e) => {
      e.preventDefault(); const er = $("#mfa-ee", d); er.textContent = "";
      const v = await C.mfa.verify(fid, $("#mfa-v", d).value);
      if (v.error) { er.textContent = b("الرمز غير صحيح. تأكد من ساعة الجهاز وأعد المحاولة.", "Wrong code. Check your device clock and retry."); return; }
      d.dataset.ok = "1"; d.close(); const bar = $("#adm-mfa-bar"); if (bar) bar.remove();
      toast(b("تم تفعيل التحقق بخطوتين. سيُطلب الرمز عند كل دخول.", "Two-step verification enabled. A code will be asked at every sign-in."));
    };
  }
  function mfaBar() {
    if ($("#adm-mfa-bar")) return;
    const el = document.createElement("div"); el.id = "adm-mfa-bar"; el.className = "adm-mfa-bar";
    el.innerHTML = `<span>${ic("lock", 16)} ${b("حسابك بلا تحقق بخطوتين. فعّله لحماية لوحة الإدارة.", "Your account has no two-step verification. Enable it to protect the admin panel.")}</span><button class="btn btn-gold sm" type="button">${b("تفعيل الآن", "Enable now")}</button>`;
    $("button", el).onclick = () => mfaEnrollDlg();
    document.body.appendChild(el);
    const off = () => { if (!/^#\/admin/.test(location.hash)) { el.remove(); window.removeEventListener("hashchange", off); } };
    window.addEventListener("hashchange", off);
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
    db = C.client;
    /* المصادقة الثنائية: من فعّلها يُطلب رمزه قبل أي بيانات إدارية؛ ومن لم يفعّلها يظهر له شريط تفعيل */
    let mst = null; try { mst = C.mfa ? await C.mfa.state() : null; } catch (e) { mst = null; }
    if (mst && mst.enrolled && mst.aal !== "aal2") { const ok = await mfaChallenge(mst.factorId, title); if (!ok) return; }
    bind(); wire();
    if (window.KADM) KADM.init({ addUser: addUserDlg, courseNo, S, b, esc, ic, N, fmtD, $, $$, isAr, dialog, confirmDlg, toast, rpc, db, C, draw, serr, subDlg, closeMenus, initials, uname, userOf, eff, subBadge, downloadCsv,
      rpcv: async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw error; return data; },
      reload: async () => { C.clearContent(); await C.loadCatalog(); await refresh(); }, reloadQuiet: async () => { await KADM.load(); } }, view);
    const ax = { subDlg, S, b, esc, ic, N, fmtD, $, $$, isAr, dialog, confirmDlg, toast, rpc, db, C, draw, downloadCsv, devlogView };
    if (window.AGLOSS) AGLOSS.init(ax); if (window.AOV) AOV.init(ax); if (window.ACERT) ACERT.init(ax); if (window.ADIAG) ADIAG.init(ax); if (window.ASEB) ASEB.init(ax); if (window.ATRIAL) ATRIAL.init(ax);
    /* إدارة النظام: #/admin/system/<page>[/<tab>] يفتح الصفحة (والتبويب) مباشرة؛ #/admin العادي يخرج من أقسامها */
    if (window.ASYS) { ASYS.init(ax); const hs = ASYS.fromHash(); if (hs) S.section = hs; else if (ASYS.isSys(S.section)) S.section = "overview"; }
    /* إدارة المساعد الذكي: #/admin/ai/<tab> (بعد ASYS لأنها تستخدم أدواته المشتركة) */
    if (window.AAI) { AAI.init(ax); const ha = AAI.fromHash(); if (ha) S.section = ha; else if (AAI.isAi(S.section)) S.section = "overview"; }
    await load(); draw();
    if (mst && !mst.enrolled) mfaBar();
  }
  window.ADMIN = { render };
})();
