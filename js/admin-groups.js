/* المجموعات التدريبية لكل دورة (لوحة المدير): إنشاء مجموعة برمز خاص وتاريخ بداية ونهاية وسعة، وإدارة متدربيها.
   الكتابة مباشرة على course_groups / group_members (سياسات RLS للمدير فقط) مع قيود في قاعدة البيانات:
   رمز فريد لكل دورة، النهاية بعد البداية، السعة، ومجموعة واحدة فقط للمتدرب في الدورة الواحدة. */
(function () {
  "use strict";
  let X = null;
  const G = { cid: null, groups: [], members: [], ext: [], loaded: false, f: "all", q: "", err: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), ic = (...a) => X.ic(...a), N = (n) => X.N(n), $ = (s, r) => X.$(s, r), $$ = (s, r) => X.$$(s, r);
  const today = () => new Date().toISOString().slice(0, 10);
  const fd = (d) => (d ? X.fmtD(d + "T00:00:00") : "—");
  const ST = { running: ["جارية", "Running", "ss-active"], upcoming: ["لم تبدأ", "Upcoming", "ss-pending"], ended: ["منتهية", "Ended", "ss-expired"], archived: ["مؤرشفة", "Archived", "ss-cancelled"] };
  const stOf = (g) => (g.status === "archived" ? "archived" : g.starts_at && g.starts_at > today() ? "upcoming" : g.ends_at && g.ends_at < today() ? "ended" : "running");
  const badge = (s) => `<span class="abadge ${ST[s][2]}"><i></i>${b(ST[s][0], ST[s][1])}</span>`;
  const mem = (gid) => G.members.filter((m) => m.group_id === gid);
  const errT = (e) => {
    const m = String((e && (e.message || e.details)) || e);
    if (/duplicate key|23505/.test(m) && /code/.test(m)) return b("رمز المجموعة مستخدم في هذه الدورة.", "This group code is already used in this course.");
    if (/duplicate key/.test(m)) return b("المتدرب موجود في المجموعة.", "Learner is already in the group.");
    if (/group full/.test(m)) return b("المجموعة وصلت سعتها القصوى.", "The group is full.");
    if (/another group/.test(m)) return b("المتدرب في مجموعة أخرى من هذه الدورة.", "Learner is already in another group of this course.");
    if (/check/.test(m)) return b("تاريخ النهاية يجب أن يكون بعد البداية.", "End date must be on or after the start date.");
    return X.serr ? X.serr(e) : m;
  };

  async function ensure(cid) {
    G.cid = cid; G.loaded = false; G.err = "";
    const { data: gs, error } = await X.db.from("course_groups").select("*").eq("course_id", cid).order("created_at", { ascending: false });
    if (error) { G.err = errT(error); G.groups = []; G.members = []; G.ext = []; G.loaded = true; return; }
    G.groups = gs || []; G.members = []; G.ext = [];
    const cg = G.groups.filter((g) => g.source === "company").map((g) => g.id);
    if (cg.length) { const { data: es, error: ee } = await X.db.from("group_external_trainees").select("*").in("group_id", cg).order("name").limit(5000); G.ext = es || []; if (ee) G.err = errT(ee); }
    if (G.groups.length) { const { data: ms } = await X.db.from("group_members").select("group_id,user_id,added_at").in("group_id", G.groups.map((g) => g.id)); G.members = ms || []; }
    G.loaded = true;
  }
  const ext = (gid) => G.ext.filter((x) => x.group_id === gid);
  const repaint = () => { const r = $("#g-root"); if (r) { r.innerHTML = view(); } };

  function card(g) {
    const s = stOf(g), co = g.source === "company", ms = co ? ext(g.id) : mem(g.id), cap = g.capacity, pct = cap ? Math.min(100, Math.round((ms.length / cap) * 100)) : 0, id = esc(g.id);
    const days = g.starts_at && g.ends_at ? Math.round((new Date(g.ends_at) - new Date(g.starts_at)) / 864e5) + 1 : null;
    const av = (co ? [] : ms.slice(0, 4)).map((m) => `<span class="av sm" data-av="${esc(m.user_id)}" aria-hidden="true">${esc(X.initials(X.userOf(m.user_id)))}</span>`).join("");
    return `<article class="kg kg-${s}"><header><span class="kg-code" dir="ltr">${esc(g.code)}</span>${co ? `<span class="abadge ss-pending">${b("واردة من الشركة", "From company")}</span>` : ""}${badge(s)}</header><h3>${esc(g.name)}</h3>
      <ul class="kg-dates"><li>${ic("calendar", 15)} <span><small>${b("البداية", "Start")}</small><b>${fd(g.starts_at)}</b></span></li><li>${ic("calendar", 15)} <span><small>${b("النهاية", "End")}</small><b>${fd(g.ends_at)}</b></span></li>${days ? `<li>${ic("layers", 15)} <span><small>${b("المدة", "Length")}</small><b>${N(days)} ${b("يوم", "days")}</b></span></li>` : ""}</ul>
      <div class="kg-mem"><div class="kg-av">${av}${!co && ms.length > 4 ? `<span class="av sm more">+${N(ms.length - 4)}</span>` : ""}<b>${N(ms.length)}${cap ? " / " + N(cap) : ""}</b> <small>${b("متدرب", "learners")}</small></div>${cap ? `<div class="bar-p"><i style="width:${pct}%"></i></div>` : ""}</div>
      ${g.notes ? `<p class="kg-notes">${esc(g.notes)}</p>` : ""}
      <div class="kg-act"><button type="button" class="btn btn-gold sm" data-k="g_members" data-a="${id}">${ic("users", 15)} ${b("المتدربون", "Learners")}</button><button type="button" class="btn btn-line sm" data-k="g_edit" data-a="${id}">${ic("edit", 15)} ${b("تعديل", "Edit")}</button>
        <button type="button" class="btn btn-line sm" data-k="g_arch" data-a="${id}">${g.status === "archived" ? b("استعادة", "Restore") : b("أرشفة", "Archive")}</button><button type="button" class="btn btn-line sm danger" data-k="g_del" data-a="${id}" aria-label="${b("حذف", "Delete")}">${ic("trash", 15)}</button></div></article>`;
  }
  function view() {
    if (!G.loaded) return `<div class="adm-load"><span class="spin"></span></div>`;
    const q = G.q.trim().toLowerCase(), cnt = { all: G.groups.length, running: 0, upcoming: 0, ended: 0, archived: 0 }; G.groups.forEach((g) => cnt[stOf(g)]++);
    const list = G.groups.filter((g) => (G.f === "all" || stOf(g) === G.f) && (!q || (g.name + " " + g.code).toLowerCase().includes(q)));
    const chip = (k, ar, en) => `<button type="button" class="btn ${G.f === k ? "btn-gold" : "btn-line"} sm" data-k="g_f" data-a="${k}">${b(ar, en)} (${N(cnt[k])})</button>`;
    return `${G.err ? `<p class="adm-err" role="alert">${esc(G.err)}</p>` : ""}<div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-k="g_new">${ic("plus", 16)} ${b("إنشاء مجموعة جديدة", "New group")}</button>${chip("all", "الكل", "All")}${chip("running", "جارية", "Running")}${chip("upcoming", "لم تبدأ", "Upcoming")}${chip("ended", "منتهية", "Ended")}${chip("archived", "مؤرشفة", "Archived")}
      <label class="adm-search">${ic("search", 16)}<input id="g-q" type="search" autocomplete="off" value="${esc(G.q)}" placeholder="${b("ابحث بالاسم أو الرمز", "Search name or code")}"></label></div>
      ${list.length ? `<div class="kg-grid">${list.map(card).join("")}</div>` : `<div class="adm-empty">${ic("users", 32)}<h3>${G.groups.length ? b("لا توجد مجموعات مطابقة", "No matching groups") : b("لا توجد مجموعات تدريبية بعد", "No training groups yet")}</h3><p>${b("أنشئ مجموعة بتاريخ بداية ونهاية وأضف إليها متدربي الدورة.", "Create a group with start and end dates and add the course learners.")}</p></div>`}
      <p class="hint">${b("المجموعة تنظيم إداري للمتدربين (دفعة بتاريخ ورمز). لا تغيّر صلاحية الوصول للدورة؛ الوصول يظل بالاشتراكات. المتدرب في مجموعة واحدة فقط لكل دورة.", "A group is an administrative cohort (code and dates). It does not change course access, which stays subscription-based. A learner can be in one group per course.")}</p>`;
  }

  function groupDlg(g) {
    const d = X.dialog(`<form class="adm-dlgf" id="gf"><h3>${g ? b("تعديل المجموعة", "Edit group") : b("إنشاء مجموعة جديدة", "New training group")}</h3>
      <label for="gf-n">${b("اسم المجموعة *", "Group name *")}</label><input id="gf-n" type="text" maxlength="200" required value="${esc(g ? g.name : "")}">
      <label for="gf-c">${b("رمز المجموعة (اتركه فارغًا لتوليد رمز تلقائي)", "Group code (leave blank to auto-generate)")}</label><input id="gf-c" type="text" dir="ltr" maxlength="30" value="${esc(g ? g.code : "")}" placeholder="${esc(String(G.cid || "").toUpperCase())}-G01">
      <div class="adm-2c"><div><label for="gf-s">${b("تاريخ بداية الدورة للمجموعة", "Start date")}</label><input id="gf-s" type="date" value="${esc(g && g.starts_at ? g.starts_at : "")}"></div><div><label for="gf-e">${b("تاريخ الانتهاء", "End date")}</label><input id="gf-e" type="date" value="${esc(g && g.ends_at ? g.ends_at : "")}"></div></div>
      <label for="gf-k">${b("السعة القصوى (اختياري)", "Capacity (optional)")}</label><input id="gf-k" type="number" min="1" value="${esc(g && g.capacity ? g.capacity : "")}">
      <label for="gf-t">${b("ملاحظات", "Notes")}</label><textarea id="gf-t" rows="3" maxlength="1000">${esc(g ? g.notes : "")}</textarea>
      <p id="gf-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${g ? b("حفظ", "Save") : b("إنشاء", "Create")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    $("#gf", d).onsubmit = async (e) => {
      e.preventDefault(); const err = $("#gf-err", d), v = (id) => $("#" + id, d).value.trim(); err.textContent = "";
      const row = { name: v("gf-n"), code: v("gf-c"), starts_at: v("gf-s") || null, ends_at: v("gf-e") || null, capacity: v("gf-k") ? Math.max(1, parseInt(v("gf-k"), 10) || 0) || null : null, notes: v("gf-t") };
      if (!row.name) { err.textContent = b("اسم المجموعة مطلوب.", "Group name is required."); return; }
      if (row.starts_at && row.ends_at && row.ends_at < row.starts_at) { err.textContent = b("تاريخ الانتهاء يجب أن يكون بعد البداية.", "End date must be on or after the start date."); return; }
      if (g && row.capacity && row.capacity < mem(g.id).length) { err.textContent = b("السعة أقل من عدد المتدربين الحاليين.", "Capacity is below the current number of learners."); return; }
      const btn = $("[type=submit]", d); btn.disabled = true;
      const res = g ? await X.db.from("course_groups").update({ ...row, code: row.code || g.code }).eq("id", g.id).select().single() : await X.db.from("course_groups").insert({ ...row, course_id: G.cid }).select().single();
      if (res.error) { err.textContent = errT(res.error); btn.disabled = false; return; }
      G.groups = g ? G.groups.map((x) => (x.id === g.id ? res.data : x)) : [res.data, ...G.groups]; d.close(); repaint(); X.toast(g ? b("تم حفظ المجموعة.", "Group saved.") : b("تم إنشاء المجموعة برمز ", "Group created with code ") + res.data.code);
    };
  }

  const WARN = { not_added_to_group: ["لم يُضف لأعضاء المجموعة (قد يكون في مجموعة أخرى).", "Not added to group members (may be in another group)."], user_has_other_number: ["للحساب رقم متدرب آخر في هذه الدورة، فبقي كما هو.", "The account already has another trainee number; kept."], number_already_used: ["رقم الشركة مستخدم لمتدرب آخر.", "The company number is used by another learner."] };
  /* متدربو مجموعة واردة من الشركة: من له حساب، ومن يُنشأ له حساب (يُربط به رقم الشركة) */
  function companyDlg(g) {
    const d = X.dialog(`<div class="adm-dlgf wide kg-dlg"></div>`); d.classList.add("wide"); const root = $(".kg-dlg", d); let msg = "";
    const byEmail = (x) => (x.email ? X.S.users.find((u) => String(u.email || "").toLowerCase() === x.email.toLowerCase()) : null);
    /* الاشتراك لصاحب الحساب المربوط في دورة المجموعة */
    const subCell = (x, i) => {
      if (!x.linked_user) return "—";
      const s = X.S.subs.find((v) => v.user_id === x.linked_user && v.program_id === g.course_id && v.status !== "cancelled");
      return s ? X.subBadge(X.eff(s)) : `<button type="button" class="btn btn-gold sm" data-sub="${i}">${b("إضافة اشتراك", "Add subscription")}</button>`;
    };
    const addSub = (x) => {
      X.S.presetUser = x.linked_user; X.S.presetProgram = g.course_id;
      const form = X.subDlg(null), find = $("#s-uq", form), u = X.userOf(x.linked_user);
      if (find && u.email) { find.value = u.email; find.oninput(); }
      form.addEventListener("close", () => { paint(); repaint(); });
    };
    const paint = () => {
      const list = ext(g.id);
      root.innerHTML = `<h3>${esc(g.name)} <small dir="ltr">${esc(g.code)}</small></h3><p>${badge(stOf(g))} · ${fd(g.starts_at)} → ${fd(g.ends_at)} · <b>${N(list.length)}</b> ${b("متدرب", "learners")}${g.external_course_name ? " · " + esc(g.external_course_name) : ""}</p>${msg ? `<p class="adm-err" role="alert">${esc(msg)}</p>` : ""}
      <div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("رقم المتدرب", "Trainee no.")}</th><th>${b("الاسم", "Name")}</th><th>${b("البريد", "Email")}</th><th>${b("الهاتف", "Phone")}</th><th>${b("الحساب", "Account")}</th><th>${b("الاشتراك", "Subscription")}</th></tr></thead><tbody>${list.map((x, i) => { const u = x.linked_user ? null : byEmail(x); return `<tr><td dir="ltr">${esc(x.trainee_ref)}</td><td><b>${esc(x.name)}</b></td><td dir="ltr">${esc(x.email || "—")}</td><td dir="ltr">${esc(x.phone || "—")}</td><td>${x.linked_user ? `<span class="abadge ss-active"><i></i>${b("مسجل", "Registered")}</span>` : u ? `<button type="button" class="btn btn-line sm" data-link="${i}">${b("ربط بحسابه", "Link account")}</button>` : `<button type="button" class="btn btn-gold sm" data-mk="${i}">${b("إنشاء حساب", "Create account")}</button>`}</td><td>${subCell(x, i)}</td></tr>`; }).join("") || `<tr><td colspan="6">${b("لا متدربين في هذه المجموعة.", "No learners in this group.")}</td></tr>`}</tbody></table></div>
      <p class="hint">${b("إنشاء الحساب لا يمنح الوصول للدروس؛ أضف اشتراك المتدرب من عمود «الاشتراك».", "Creating an account does not grant access; add the subscription from the Subscription column.")}</p>
      <div class="adm-fa"><button type="button" class="btn btn-line sm" data-exp>${ic("download", 15)} ${b("تصدير CSV", "Export CSV")}</button><button type="button" class="btn btn-gold sm" data-close>${b("تم", "Done")}</button></div>`;
    };
    const link = async (x, uid) => {
      const { data, error } = await X.db.rpc("admin_link_company_trainee", { p_group: g.id, p_ref: x.trainee_ref, p_user: uid });
      if (error) { msg = errT(error); paint(); return; }
      x.linked_user = uid; msg = ((data && data.warnings) || []).map((w) => b(...(WARN[w] || [w, w]))).join(" ");
      const { data: ms } = await X.db.from("group_members").select("group_id,user_id,added_at").eq("group_id", g.id);
      G.members = G.members.filter((m) => m.group_id !== g.id).concat(ms || []); paint(); repaint(); X.toast(b("تم ربط المتدرب بحسابه.", "Learner linked."));
    };
    root.onclick = (e) => {
      const t = e.target.closest("button"); if (!t) return;
      const list = ext(g.id);
      if (t.hasAttribute("data-close")) d.close();
      else if (t.dataset.mk) { const x = list[+t.dataset.mk]; X.addUser({ name: x.name, email: x.email, phone: x.phone, done: (uid) => link(x, uid) }); }
      else if (t.dataset.link) { const x = list[+t.dataset.link], u = byEmail(x); if (u) link(x, u.id); }
      else if (t.dataset.sub) addSub(list[+t.dataset.sub]);
      else if (t.hasAttribute("data-exp")) X.downloadCsv("group-" + g.code + ".csv", [["trainee_number", "name", "email", "phone", "registered"], ...list.map((x) => [x.trainee_ref, x.name, x.email, x.phone, x.linked_user ? "yes" : "no"])]);
    };
    paint();
  }

  function membersDlg(gid) {
    const g = G.groups.find((x) => x.id === gid); if (!g) return;
    if (g.source === "company") return companyDlg(g);
    const d = X.dialog(`<div class="adm-dlgf wide kg-dlg"></div>`); d.classList.add("wide"); const root = $(".kg-dlg", d); let q = "", sel = new Set(), msg = "";
    const subOf = (uid) => X.S.subs.find((s) => s.user_id === uid && s.program_id === G.cid && s.status !== "cancelled");
    const otherGroup = (uid) => { const m = G.members.find((x) => x.user_id === uid && x.group_id !== gid && G.groups.some((y) => y.id === x.group_id)); return m ? G.groups.find((y) => y.id === m.group_id) : null; };
    const paint = () => {
      const ms = mem(gid), inG = new Set(ms.map((m) => m.user_id)), full = g.capacity && ms.length >= g.capacity, left = g.capacity ? g.capacity - ms.length : Infinity;
      const needle = q.trim().toLowerCase();
      const cands = X.S.users.filter((u) => !inG.has(u.id) && (!needle || ((u.full_name || "") + " " + (u.email || "")).toLowerCase().includes(needle))).map((u) => ({ u, s: subOf(u.id), og: otherGroup(u.id) })).sort((a, c) => (c.s ? 1 : 0) - (a.s ? 1 : 0) || X.uname(a.u).localeCompare(X.uname(c.u))).slice(0, 60);
      root.innerHTML = `<h3>${esc(g.name)} <small dir="ltr">${esc(g.code)}</small></h3><p>${badge(stOf(g))} · ${fd(g.starts_at)} → ${fd(g.ends_at)} · <b>${N(ms.length)}${g.capacity ? " / " + N(g.capacity) : ""}</b> ${b("متدرب", "learners")}</p>${msg ? `<p class="adm-err" role="alert">${esc(msg)}</p>` : ""}
      <div class="kg-two"><section><h4>${b("متدربو المجموعة", "Group learners")}</h4>${ms.length ? `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المتدرب", "Learner")}</th><th>${b("الاشتراك", "Subscription")}</th><th class="col-a"></th></tr></thead><tbody>${ms.map((m) => { const u = X.userOf(m.user_id), s = subOf(m.user_id); return `<tr><td><b>${esc(X.uname(u))}</b><br><small dir="ltr">${esc(u.email || "")}</small></td><td>${s ? X.subBadge(X.eff(s)) : `<span class="abadge ss-expired"><i></i>${b("بدون اشتراك", "No subscription")}</span>`}</td><td class="col-a"><button type="button" class="btn btn-line sm" data-rm="${esc(m.user_id)}" aria-label="${b("إزالة", "Remove")}">${ic("close", 14)}</button></td></tr>`; }).join("")}</tbody></table></div>` : `<p class="hint">${b("لا متدربين في المجموعة بعد.", "No learners yet.")}</p>`}
        <div class="adm-hbtns kc-tb"><button type="button" class="btn btn-line sm" data-exp>${ic("download", 15)} ${b("تصدير CSV", "Export CSV")}</button></div></section>
        <section><h4>${b("إضافة متدربين", "Add learners")}</h4>${full ? `<p class="adm-err">${b("المجموعة مكتملة السعة.", "The group is full.")}</p>` : ""}
          <label class="adm-search">${ic("search", 16)}<input id="gm-q" type="search" autocomplete="off" value="${esc(q)}" placeholder="${b("ابحث بالاسم أو البريد", "Search name or email")}"></label>
          <ul class="kg-cands">${cands.map((c) => `<li class="${c.og ? "off" : ""}"><label><input type="checkbox" data-pick="${esc(c.u.id)}" ${sel.has(c.u.id) ? "checked" : ""} ${c.og || full ? "disabled" : ""}> <span><b>${esc(X.uname(c.u))}</b><small dir="ltr">${esc(c.u.email || "")}</small></span></label>${c.og ? `<em>${b("في مجموعة ", "In group ")}${esc(c.og.code)}</em>` : c.s ? `<em class="ok">${b("مشترك", "Subscribed")}</em>` : ""}</li>`).join("") || `<li class="off">${b("لا نتائج.", "No results.")}</li>`}</ul>
          <div class="adm-hbtns kc-tb"><button type="button" class="btn btn-gold sm" data-addsel ${sel.size && !full ? "" : "disabled"}>${b("إضافة المحدد", "Add selected")} (${N(sel.size)})</button><button type="button" class="btn btn-line sm" data-addsubs ${full ? "disabled" : ""}>${b("إضافة كل مشتركي الدورة", "Add all course subscribers")}</button></div></section></div>
      <div class="adm-fa"><button type="button" class="btn btn-gold sm" data-close>${b("تم", "Done")}</button></div>`;
      const qi = $("#gm-q", root); if (qi) qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; paint(); const n = $("#gm-q", root); n.focus(); try { n.setSelectionRange(pos, pos); } catch (z) {} };
    };
    const add = async (ids) => {
      msg = ""; const ms = mem(gid), have = new Set(ms.map((m) => m.user_id)); let list = ids.filter((id) => !have.has(id) && !otherGroup(id));
      if (g.capacity) { const room = g.capacity - ms.length; if (list.length > room) { msg = b("المتاح في السعة ", "Capacity left: ") + N(room) + b(" فقط؛ أُضيف بقدرها.", " only; adding what fits."); list = list.slice(0, Math.max(0, room)); } }
      if (!list.length) { if (!msg) msg = b("لا متدربين صالحين للإضافة.", "No eligible learners to add."); paint(); return; }
      const { data, error } = await X.db.from("group_members").insert(list.map((user_id) => ({ group_id: gid, user_id }))).select("group_id,user_id,added_at");
      if (error) { msg = errT(error); paint(); return; }
      G.members.push(...(data || [])); sel = new Set(); paint(); repaint(); X.toast(N((data || []).length) + b(" متدرب أُضيف.", " added."));
    };
    root.onclick = async (e) => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.hasAttribute("data-close")) d.close();
      else if (t.dataset.rm) { const { error } = await X.db.from("group_members").delete().eq("group_id", gid).eq("user_id", t.dataset.rm); if (error) { msg = errT(error); } else { G.members = G.members.filter((m) => !(m.group_id === gid && m.user_id === t.dataset.rm)); msg = ""; repaint(); } paint(); }
      else if (t.hasAttribute("data-addsel")) add([...sel]);
      else if (t.hasAttribute("data-addsubs")) add(X.S.subs.filter((s) => s.program_id === G.cid && s.status !== "cancelled").map((s) => s.user_id).filter((v, i, a) => a.indexOf(v) === i));
      else if (t.hasAttribute("data-exp")) X.downloadCsv("group-" + g.code + ".csv", [["name", "email", "subscription", "added"], ...mem(gid).map((m) => { const u = X.userOf(m.user_id), s = subOf(m.user_id); return [X.uname(u), u.email || "", s ? X.eff(s) : "none", String(m.added_at || "").slice(0, 10)]; })]);
    };
    root.onchange = (e) => { const c = e.target.closest("[data-pick]"); if (!c) return; if (c.checked) sel.add(c.dataset.pick); else sel.delete(c.dataset.pick); paint(); };
    paint();
  }

  function render(cid) {
    if (G.cid !== cid || !G.loaded) { if (G.cid !== cid) { G.groups = []; G.members = []; G.f = "all"; G.q = ""; } G.cid = cid; G.loaded = false; ensure(cid).then(repaint); }
    return `<div id="g-root">${view()}</div>`;
  }
  function click(e, t) {
    const k = t.dataset.k, a = t.dataset.a;
    if (k === "g_new") groupDlg(null);
    else if (k === "g_edit") groupDlg(G.groups.find((x) => x.id === a));
    else if (k === "g_members") membersDlg(a);
    else if (k === "g_f") { G.f = a; repaint(); }
    else if (k === "g_arch") { const g = G.groups.find((x) => x.id === a), st = g.status === "archived" ? "active" : "archived"; X.db.from("course_groups").update({ status: st }).eq("id", a).select().single().then(({ data, error }) => { if (error) return X.toast(errT(error), true); G.groups = G.groups.map((x) => (x.id === a ? data : x)); repaint(); }); }
    else if (k === "g_del") { const g = G.groups.find((x) => x.id === a); X.confirmDlg(b("حذف المجموعة؟", "Delete group?"), esc(g.name) + b(` — تُحذف المجموعة وقائمة أعضائها (${mem(a).length}) فقط. حسابات المتدربين واشتراكاتهم وتقدمهم لا تتأثر.`, ` — only the group and its member list (${mem(a).length}) are removed. Learner accounts, subscriptions and progress are untouched.`), b("حذف", "Delete"), true).then(async (ok) => { if (!ok) return; const { error } = await X.db.from("course_groups").delete().eq("id", a); if (error) return X.toast(errT(error), true); G.groups = G.groups.filter((x) => x.id !== a); G.members = G.members.filter((m) => m.group_id !== a); repaint(); X.toast(b("تم حذف المجموعة.", "Group deleted.")); }); }
    else return false;
    return true;
  }
  function input(e) { if (e.target.id === "g-q") { G.q = e.target.value; const pos = e.target.selectionStart; repaint(); const n = $("#g-q"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (z) {} } return true; } return false; }
  const groupsOf = (cid, uid) => (G.cid !== cid || !G.loaded ? null : G.members.filter((m) => m.user_id === uid).map((m) => G.groups.find((g) => g.id === m.group_id)).filter(Boolean).map((g) => g.name));
  function load(cid) { if (G.cid === cid && G.loaded) return Promise.resolve(); if (G.cid !== cid) { G.groups = []; G.members = []; G.f = "all"; G.q = ""; } return ensure(cid); }
  window.KGRP = { init: (ctx) => { X = ctx; }, groupsOf, load, render, click, input, reset: () => { G.cid = null; G.loaded = false; } };
})();
