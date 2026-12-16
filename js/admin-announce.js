/* الإشعارات والإعلانات (إدارة النظام): إرسال إشعار عام أو لمتدربين محدّدين (يظهر في جرس المتدرب + دفع للأجهزة المفعِّلة)،
   مع حالة منظومة الإشعارات. الإرسال عبر Edge Function «push-send» (تتحقق من is_admin وتحفظ الإشعار وترسل الدفع).
   النص عام بطبيعته: لا درجات ولا أسئلة ولا إجابات. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const R = { aud: "all", q: "", sel: new Set(), title: "", body: "", url: "#/dashboard", busy: false, res: null, err: "", st: null, stErr: "", stLoading: false, log: null, logErr: "", logLoading: false };
  const LINKS = [["#/dashboard", "لوحتي", "My dashboard"], ["#/", "الصفحة الرئيسية", "Home"], ["#/programs", "البرامج", "Programs"]];
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const uname = (u) => u.full_name || u.email || "—";

  async function loadStats() {
    R.stLoading = true; R.stErr = ""; paint();
    try {
      const r = await X.db.from("push_subscriptions").select("user_id");
      if (r.error) throw r.error;
      const rows = r.data || [];
      R.st = { devices: rows.length, users: new Set(rows.map((x) => x.user_id)).size };
    } catch (e) { R.stErr = H.err(e); }
    R.stLoading = false; paint();
  }

  async function loadLog() {
    R.logLoading = true; R.logErr = ""; paint();
    try { R.log = await H.rpcv("admin_notifications_recent", { p_limit: 30 }); } catch (e) { R.logErr = H.err(e); }
    R.logLoading = false; paint();
  }
  function logHtml() {
    if (R.logLoading) return H.loading();
    if (R.logErr) return H.errBox(R.logErr, "log");
    if (!R.log) return "";
    if (!R.log.length) return `<p class="an-note">${b("لا إشعارات مرسلة بعد.", "No notifications sent yet.")}</p>`;
    return `<div class="an-tw"><table class="an-tb"><thead><tr><th>${b("الوقت", "Time")}</th><th>${b("الإشعار", "Notification")}</th><th>${b("النوع", "Type")}</th><th>${b("المستلمون", "Recipients")}</th><th>${b("قرأوه", "Read")}</th><th>${b("دُفع للجهاز", "Pushed")}</th></tr></thead><tbody>${R.log.map((r) => `<tr><td>${esc(H.dt(r.at))}</td><td><b>${esc(r.title)}</b><small>${esc(r.body)}</small></td><td>${r.auto ? b("تلقائي", "Automatic") : b("يدوي", "Manual")}</td><td>${N(r.recipients)}</td><td>${N(r.read_count)}</td><td>${N(r.pushed)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function swState() {
    const sw = "serviceWorker" in navigator, pm = "PushManager" in window, P = window.PUSH;
    return [
      [b("خدمة الإشعارات مهيّأة (مفتاح VAPID)", "Push configured (VAPID key)"), !!(P && P.enabled && P.enabled())],
      [b("المتصفح الحالي يدعم Service Worker", "Browser supports service workers"), sw],
      [b("المتصفح الحالي يدعم الدفع", "Browser supports push"), pm],
      [b("الموقع يعمل كتطبيق مثبّت الآن", "Running as installed app now"), !!(window.PWA && window.PWA.isStandalone && window.PWA.isStandalone())]
    ];
  }

  function targets() {
    const q = R.q.trim().toLowerCase();
    return X.S.users.filter((u) => !q || (uname(u) + " " + (u.email || "")).toLowerCase().includes(q)).slice(0, 40);
  }
  const count = () => (R.aud === "all" ? X.S.users.length : R.sel.size);

  function view(o) {
    const emb = !!(o && o.embedded);
    const sts = swState().map(([t, ok]) => `<li class="an-st ${ok ? "ok" : "no"}"><i></i>${esc(t)}</li>`).join("");
    const stat = R.stLoading ? H.loading() : R.stErr ? H.errBox(R.stErr, "stats")
      : R.st ? `<div class="an-nums"><div><b>${N(R.st.devices)}</b><small>${b("جهاز مشترك بالدفع", "Subscribed devices")}</small></div><div><b>${N(R.st.users)}</b><small>${b("متدرب فعّل الدفع", "Learners with push on")}</small></div><div><b>${N(X.S.users.length)}</b><small>${b("إجمالي الحسابات (يصلهم الجرس)", "Total accounts (get the bell)")}</small></div></div>` : "";
    return `<header class="adm-head${emb ? " sy-emb" : ""}"><div>${emb ? "" : `<h1>${b("الإشعارات والإعلانات", "Notifications & Announcements")}</h1>`}<p>${b("أرسل إشعارًا يظهر في جرس المتدرب ويصل جهازه إن فعّل الإشعارات.", "Send a notification that shows in the learner's bell and reaches their device if push is on.")}</p></div></header>
      <div class="an-grid"><section class="sy-card an-form"><h2>${b("إشعار جديد", "New notification")}</h2><div id="an-form"></div></section>
      <section class="sy-card"><h2>${b("حالة المنظومة", "System status")}</h2><div id="an-stat">${stat}</div><ul class="an-sts">${sts}</ul><p class="an-note">${b("الصفان الأخيران يخصّان متصفحك الحالي لا متصفحات المتدربين.", "The last two rows describe your current browser, not learners' browsers.")}</p></section></div>
      <section class="sy-card an-logc"><div class="an-logh"><h2>${b("سجل الإشعارات المرسلة", "Sent notifications log")}</h2><button type="button" class="btn btn-line sm" data-an="log">${b("تحديث", "Refresh")}</button></div><div id="an-log">${logHtml()}</div></section>`;
  }

  function form() {
    const L = LINKS.map(([v, a, e]) => `<option value="${v}" ${R.url === v ? "selected" : ""}>${esc(b(a, e))}</option>`).join("");
    const list = R.aud === "pick" ? `<input id="an-q" type="search" autocomplete="off" value="${esc(R.q)}" placeholder="${esc(b("ابحث بالاسم أو البريد", "Search name or email"))}"><div class="an-list">${targets().map((u) => `<label><input type="checkbox" data-uid="${esc(u.id)}" ${R.sel.has(u.id) ? "checked" : ""}><span>${esc(uname(u))}<small>${esc(u.email || "")}</small></span></label>`).join("") || `<p class="an-note">${b("لا نتائج.", "No results.")}</p>`}</div><p class="an-note">${b("المحدّدون:", "Selected:")} ${N(R.sel.size)} / 500</p>` : "";
    const res = R.res ? `<div class="an-ok" role="status">${b("تم الإرسال: حُفظ لـ", "Sent: stored for")} ${N(R.res.notified)} ${b("حساب، ودُفع إلى", "accounts, pushed to")} ${N(R.res.sent)} ${b("جهاز", "devices")}${R.res.failed ? ` (${N(R.res.failed)} ${b("تعذّر", "failed")})` : ""}.</div>` : "";
    const err = R.err ? `<div class="sy-errbox" role="alert"><p>${esc(R.err)}</p></div>` : "";
    return `<label class="an-l">${b("العنوان", "Title")} <small id="an-tc">${R.title.length}/80</small><input id="an-t" maxlength="80" value="${esc(R.title)}" autocomplete="off"></label>
      <label class="an-l">${b("النص", "Message")} <small id="an-bc">${R.body.length}/200</small><textarea id="an-b" maxlength="200" rows="3">${esc(R.body)}</textarea></label>
      <label class="an-l">${b("عند الضغط يفتح", "Opens")}<select id="an-u">${L}</select></label>
      <fieldset class="an-aud"><legend>${b("المستلمون", "Recipients")}</legend><label><input type="radio" name="an-a" value="all" ${R.aud === "all" ? "checked" : ""}> ${b("كل الحسابات", "All accounts")}</label><label><input type="radio" name="an-a" value="pick" ${R.aud === "pick" ? "checked" : ""}> ${b("متدربون محدّدون", "Selected learners")}</label></fieldset>${list}
      <div class="an-prev" aria-label="${esc(b("معاينة", "Preview"))}"><b>${esc(R.title || b("العنوان", "Title"))}</b><span>${esc(R.body || b("نص الإشعار", "Message text"))}</span></div>
      <p class="an-note">${b("لا تضع درجات أو أسئلة أو بيانات شخصية؛ النص يظهر على شاشة قفل الجهاز.", "Do not include scores, questions or personal data; the text shows on the device lock screen.")}</p>${err}${res}
      <div class="an-act"><button type="button" class="btn btn-line sm" data-an="self" ${R.busy ? "disabled" : ""}>${b("تجربة لي فقط", "Test to me only")}</button><button type="button" class="btn btn-gold sm" data-an="send" ${R.busy ? "disabled" : ""}>${R.busy ? b("جارٍ الإرسال…", "Sending…") : b("إرسال", "Send")}</button></div>`;
  }

  function paint() {
    if (!root) return;
    const f = root.querySelector("#an-form"); if (f && !f.dataset.keep) f.innerHTML = form();
    const lg = root.querySelector("#an-log"); if (lg) lg.innerHTML = logHtml();
    const s = root.querySelector("#an-stat"); if (s) s.innerHTML = R.stLoading ? H.loading() : R.stErr ? H.errBox(R.stErr, "stats") : R.st ? `<div class="an-nums"><div><b>${N(R.st.devices)}</b><small>${b("جهاز مشترك بالدفع", "Subscribed devices")}</small></div><div><b>${N(R.st.users)}</b><small>${b("متدرب فعّل الدفع", "Learners with push on")}</small></div><div><b>${N(X.S.users.length)}</b><small>${b("إجمالي الحسابات (يصلهم الجرس)", "Total accounts (get the bell)")}</small></div></div>` : "";
  }

  async function send(self) {
    R.err = ""; R.res = null;
    const title = R.title.trim(), body = R.body.trim();
    if (!title || !body) { R.err = b("اكتب العنوان والنص.", "Enter a title and a message."); return paint(); }
    let ids = null, who;
    if (self) { ids = [X.C.user.id]; who = b("حسابك فقط", "your account only"); }
    else if (R.aud === "pick") { ids = [...R.sel]; if (!ids.length) { R.err = b("اختر متدربًا واحدًا على الأقل.", "Select at least one learner."); return paint(); } who = N(ids.length) + " " + b("متدرب", "learners"); }
    else who = N(X.S.users.length) + " " + b("حسابًا (الجميع)", "accounts (everyone)");
    if (!self && !(await X.confirmDlg(b("تأكيد الإرسال", "Confirm send"), `${esc(b("سيصل هذا الإشعار إلى", "This will reach"))} <b>${esc(who)}</b>: «${esc(title)}». ${esc(b("لا يمكن سحبه بعد الإرسال.", "It cannot be recalled."))}`, b("إرسال الآن", "Send now"), false))) return;
    R.busy = true; paint();
    try {
      const body2 = { title, body, url: R.url }; if (ids) body2.user_ids = ids;
      const r = await H.edge("push-send", body2);
      R.res = r; if (!self) { R.title = ""; R.body = ""; }
      loadStats(); loadLog();
    } catch (e) { R.err = H.err(e); }
    R.busy = false; paint();
  }

  function wire(el) {
    root = el; paint(); if (!R.st && !R.stLoading) loadStats(); if (!R.log && !R.logLoading) loadLog();
    el.addEventListener("input", (e) => {
      const t = e.target;
      if (t.id === "an-t") { R.title = t.value; const c = el.querySelector("#an-tc"); if (c) c.textContent = t.value.length + "/80"; const p = el.querySelector(".an-prev b"); if (p) p.textContent = t.value || b("العنوان", "Title"); }
      else if (t.id === "an-b") { R.body = t.value; const c = el.querySelector("#an-bc"); if (c) c.textContent = t.value.length + "/200"; const p = el.querySelector(".an-prev span"); if (p) p.textContent = t.value || b("نص الإشعار", "Message text"); }
      else if (t.id === "an-q") { R.q = t.value; const f = el.querySelector("#an-form"), pos = t.selectionStart; f.innerHTML = form(); const n = f.querySelector("#an-q"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
    });
    el.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "an-u") R.url = t.value;
      else if (t.name === "an-a") { R.aud = t.value; R.q = ""; paint(); }
      else if (t.dataset && t.dataset.uid) { if (t.checked) { if (R.sel.size >= 500) { t.checked = false; return; } R.sel.add(t.dataset.uid); } else R.sel.delete(t.dataset.uid); const n = el.querySelector(".an-list + .an-note"); if (n) n.textContent = b("المحدّدون:", "Selected:") + " " + N(R.sel.size) + " / 500"; }
    });
    el.addEventListener("click", (e) => {
      const a = e.target.closest("[data-an]"); if (a && a.dataset.an === "log") loadLog(); else if (a && !R.busy) send(a.dataset.an === "self");
      const s = e.target.closest("[data-sy='stats']"); if (s) loadStats();
      const l = e.target.closest("[data-sy='log']"); if (l) loadLog();
    });
  }

  window.ANNOUNCE = { init(ctx, h) { X = ctx; H = h; }, view, wire };
})();
