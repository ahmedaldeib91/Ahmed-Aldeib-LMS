/* طلب اشتراك: نافذة قصيرة (الاسم + الهاتف + البرنامج) تُحفظ في المنصة عبر الدالة submit_subscription_request
   (التحقق ومنع الإزعاج في الخادم)، وفي اللحظة نفسها تُفتح محادثة واتساب كما اعتاد الزائر. يظهر للزائر رقم طلب يذكره في المحادثة.
   إن لم تتوفر السحابة (Supabase) يعمل الزر كرابط واتساب عادي. */
(function () {
  "use strict";
  const ar = () => (document.documentElement.lang || "ar").slice(0, 2) === "ar";
  const t = (a, e) => (ar() ? a : e);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wa = () => (window.SITE_CFG && window.SITE_CFG.social && window.SITE_CFG.social.whatsapp) || "";
  const cloud = () => (window.CLOUD && window.CLOUD.enabled && window.CLOUD.client ? window.CLOUD : null);
  const lbl = (p) => p.code + " — " + (p.name ? (ar() ? p.name.ar : p.name.en) : "");
  let box = null, opener = null;

  function close() {
    if (!box) return; box.remove(); box = null; document.body.classList.remove("noscroll");
    document.removeEventListener("keydown", onKey, true);
    if (opener && opener.isConnected) opener.focus(); opener = null;
  }
  function onKey(e) {
    if (e.key === "Escape") { e.stopPropagation(); close(); return; }
    if (e.key !== "Tab" || !box) return;
    const f = [...box.querySelectorAll("button,input,select,a[href]")].filter((x) => !x.disabled && x.offsetParent !== null && x.tabIndex >= 0);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  const openWa = () => { const u = wa(); if (!u) return null; return window.open(u, "_blank", "noopener,noreferrer"); };

  function form(pid) {
    const progs = (window.PROGRAMS || []);
    const prof = (cloud() && window.CLOUD.profile && window.CLOUD.profile.full_name) || "";
    return '<h2 id="sr-t">' + t("طلب اشتراك", "Subscription request") + '</h2><p class="sr-p">' + t("اترك بياناتك وسنتواصل معك عبر واتساب لإكمال الاشتراك.", "Leave your details and we will contact you on WhatsApp to complete your subscription.") + "</p>" +
      '<form id="sr-f" novalidate><label>' + t("الاسم", "Name") + '<input id="sr-n" name="name" maxlength="80" autocomplete="name" value="' + esc(prof) + '" required></label>' +
      '<label>' + t("رقم الهاتف (مع رمز الدولة)", "Phone (with country code)") + '<input id="sr-ph" name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="22" autocomplete="tel" placeholder="+218…" required></label>' +
      '<label>' + t("البرنامج", "Program") + '<select id="sr-pg">' + progs.map((p) => '<option value="' + esc(p.id) + '" ' + (p.id === pid ? "selected" : "") + ">" + esc(lbl(p)) + "</option>").join("") + "</select></label>" +
      '<div class="sr-hp" aria-hidden="true"><label>Website<input id="sr-hp" name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="sr-err" id="sr-e" role="alert"></p>' +
      '<p class="sr-note">' + t("نستخدم بياناتك للتواصل معك بشأن الاشتراك فقط.", "We use your details only to contact you about your subscription.") + "</p>" +
      '<div class="sr-act"><button type="button" class="btn btn-line sm" id="sr-x">' + t("إلغاء", "Cancel") + '</button><button type="submit" class="btn btn-gold sm" id="sr-s">' + t("متابعة عبر واتساب", "Continue on WhatsApp") + "</button></div></form>";
  }
  function done(code, saved) {
    return '<h2 id="sr-t">' + (saved ? t("تم استلام طلبك", "Request received") : t("تابع عبر واتساب", "Continue on WhatsApp")) + "</h2>" +
      (saved ? '<p class="sr-p">' + t("رقم طلبك:", "Your request number:") + ' <b class="sr-code" dir="ltr">' + esc(code) + "</b></p><p class=\"sr-p\">" + t("اذكر هذا الرقم عند مراسلتنا على واتساب ليسهل علينا الوصول إلى طلبك.", "Quote this number when you message us on WhatsApp so we can find your request quickly.") + "</p>"
        : '<p class="sr-p">' + t("تعذّر حفظ الطلب الآن، لكن يمكنك إكمال الاشتراك مباشرة عبر واتساب.", "We could not save the request right now, but you can complete your subscription directly on WhatsApp.") + "</p>") +
      '<div class="sr-act"><button type="button" class="btn btn-line sm" id="sr-x">' + t("إغلاق", "Close") + '</button><a class="btn btn-gold sm" href="' + esc(wa()) + '" target="_blank" rel="noopener noreferrer">' + t("فتح واتساب", "Open WhatsApp") + "</a></div>";
  }
  const errText = (e) => { const m = String((e && e.message) || e || "").toLowerCase();
    if (m.includes("rate limit") || m.includes("busy")) return t("وصلتَ إلى الحد المسموح من الطلبات. حاول لاحقًا أو راسلنا مباشرة على واتساب.", "Request limit reached. Try later or message us directly on WhatsApp.");
    if (m.includes("invalid phone")) return t("رقم الهاتف غير صحيح.", "Invalid phone number.");
    if (m.includes("invalid name")) return t("اكتب اسمك (حرفان على الأقل).", "Enter your name (at least 2 characters).");
    return ""; };

  function open(pid, from) {
    if (!cloud()) { openWa(); return; }
    close(); opener = from || document.activeElement;
    box = document.createElement("div"); box.className = "sr-ovl";
    box.innerHTML = '<div class="sr-box" role="dialog" aria-modal="true" aria-labelledby="sr-t">' + form(pid) + "</div>";
    document.body.appendChild(box); document.body.classList.add("noscroll");
    document.addEventListener("keydown", onKey, true);
    box.addEventListener("click", (e) => { if (e.target === box || e.target.id === "sr-x") close(); });
    const f = box.querySelector("#sr-f"), n = box.querySelector("#sr-n"); (n.value ? box.querySelector("#sr-ph") : n).focus();
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = n.value.trim(), ph = box.querySelector("#sr-ph").value.replace(/[\s\-().]/g, ""), pg = box.querySelector("#sr-pg").value, er = box.querySelector("#sr-e"), sb = box.querySelector("#sr-s");
      if (name.length < 2) { er.textContent = t("اكتب اسمك (حرفان على الأقل).", "Enter your name (at least 2 characters)."); n.focus(); return; }
      if (!/^(\+|00)?[0-9]{7,15}$/.test(ph)) { er.textContent = t("رقم الهاتف غير صحيح؛ اكتبه مع رمز الدولة.", "Invalid phone; include the country code."); box.querySelector("#sr-ph").focus(); return; }
      er.textContent = ""; sb.disabled = true;
      openWa(); /* داخل نقرة المستخدم حتى لا يحجبها المتصفح */
      const p = (window.PROGRAMS || []).find((x) => x.id === pg);
      let code = "", saved = false;
      try {
        const r = await window.CLOUD.client.rpc("submit_subscription_request", { p_name: name, p_phone: ph, p_program: pg, p_label: p ? lbl(p) : null, p_lang: ar() ? "ar" : "en", p_hp: box.querySelector("#sr-hp").value });
        if (r.error) { const m = errText(r.error); if (m) { er.textContent = m; sb.disabled = false; return; } } else { code = (r.data && r.data.code) || ""; saved = !!code; }
      } catch (z) { /* يُعرض المسار البديل */ }
      if (!box) return; box.querySelector(".sr-box").innerHTML = done(code, saved); const x = box.querySelector("#sr-x"); if (x) x.focus();
    });
  }

  document.addEventListener("click", (e) => { const b = e.target.closest("[data-subreq]"); if (b) { e.preventDefault(); open(b.dataset.subreq, b); } });
  window.SUBREQ = { open, close };
})();
