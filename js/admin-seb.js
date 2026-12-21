/* صفحة «اختبارات آمنة SEB / Safe Exam Browser» في إدارة النظام (لوحة الإدارة): تفعيل الحماية لكل الاختبارات، ربط ملف الإعداد والمفاتيح، وفحص المتصفح الحالي. */
(function () {
  "use strict";
  let X = null;
  const M = { row: null, loaded: false, loading: false, err: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const lines = (v) => String(v || "").split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
  async function load() {
    if (M.loading) return; M.loading = true;
    try { const { data, error } = await X.db.from("seb_settings").select("*").eq("id", 1).maybeSingle(); if (error) throw error; M.row = data || { id: 1, enabled: false, config_keys: [], exam_keys: [] }; M.err = ""; } catch (e) { M.err = (e && e.message) || String(e); }
    M.loaded = true; M.loading = false; X.draw();
  }
  function view() {
    if (!M.loaded && !M.loading) setTimeout(load, 0);
    const r = M.row || {}, sb = window.SEB, keys = (r.config_keys || []).length + (r.exam_keys || []).length, cfg = r.config_url || sb.DEFAULT_CONFIG();
    const level = !r.enabled ? ["off", b("الحماية معطّلة لكل الاختبارات (يمكن تفعيلها لاختبار واحد من إعدادات الاختبار).", "Protection is off globally (you can still enable it per exam).")] : keys ? ["strong", b("مستوى قوي: يتحقق الخادم من مفتاح SEB المطابق لإعدادك قبل بدء أي اختبار.", "Strong: the server verifies the SEB key matching your configuration before any exam starts.")] : ["basic", b("مستوى أساسي: يُشترط أن يكون المتصفح SEB (بعلامته)، لكن مستخدمًا متمكنًا قد يزوّر العلامة. للحماية الكاملة أدخل مفتاح الإعداد أدناه.", "Basic: the browser must identify as SEB, but a skilled user could fake that. Enter the Config Key below for full protection.")];
    return `<div class="adm-head"><h1>Safe Exam Browser</h1><p class="adm-sub">${b("حماية محتوى الأسئلة: يفتح المتدرب الاختبار عبر المتصفح المقفل المجاني Safe Exam Browser الذي يمنع النوافذ والبرامج الأخرى أثناء الاختبار.", "Protect question content: learners take exams in the free lockdown browser Safe Exam Browser.")}</p></div>
      ${!M.loaded ? `<div class="adm-load"><span class="spin"></span></div>` : M.err ? `<p class="adm-err">${esc(M.err)}</p>` : `<div class="seb-lvl seb-${level[0]}">${esc(level[1])}</div>
      <div class="ct-grid two"><form id="seb-f" class="ct-card"><h3>${b("الإعدادات", "Settings")}</h3>
        <label class="ct-chk"><input id="sb-en" type="checkbox" ${r.enabled ? "checked" : ""}> <span>${b("تفعيل Safe Exam Browser لكل الاختبارات (وكل متدرب يفتح اختبارًا يُحوَّل إليه)", "Require Safe Exam Browser for all exams")}</span></label>
        <label for="sb-url">${b("رابط ملف الإعداد (.seb)", "Config file URL (.seb)")}</label><input id="sb-url" type="text" dir="ltr" placeholder="${esc(sb.DEFAULT_CONFIG())}" value="${esc(r.config_url || "")}">
        <label for="sb-ck">${b("مفاتيح الإعداد Config Key (واحد في كل سطر)", "Config Keys (one per line)")}</label><textarea id="sb-ck" rows="3" dir="ltr" placeholder="64 hex characters">${esc((r.config_keys || []).join("\n"))}</textarea>
        <label for="sb-bk">${b("مفاتيح المتصفح Browser Exam Key (اختياري، واحد في كل سطر)", "Browser Exam Keys (optional)")}</label><textarea id="sb-bk" rows="2" dir="ltr">${esc((r.exam_keys || []).join("\n"))}</textarea>
        <label for="sb-nt">${b("ملاحظة داخلية", "Internal note")}</label><input id="sb-nt" type="text" maxlength="300" value="${esc(r.note || "")}">
        <p id="sb-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>
      <div><section class="ct-card"><h3>${b("هذا المتصفح", "This browser")}</h3><p>${sb.inSEB() ? "✅ " + b("أنت داخل Safe Exam Browser.", "You are inside Safe Exam Browser.") : "ℹ️ " + b("متصفح عادي (ليس SEB). المدير معفى من شرط SEB لتجربة الاختبارات.", "Regular browser. Admins are exempt so you can test exams.")}</p><button type="button" class="btn btn-line sm" data-seb-check>${b("فحص هذا الجهاز", "Check this device")}</button></section>
      <section class="ct-card" style="margin-top:14px"><h3>${b("خطوات الربط", "Setup steps")}</h3><ol class="seb-steps">
        <li>${b("ثبّت", "Install")} <a href="${sb.DOWNLOAD}" target="_blank" rel="noopener noreferrer">Safe Exam Browser</a> ${b("و SEB Config Tool (Windows/macOS).", "and the SEB Config Tool (Windows/macOS).")}</li>
        <li>${b("نزّل ملف الإعداد الجاهز", "Download the ready config file")}: <a href="${esc(cfg)}" download>ahmedaldeib-exam.seb</a> ${b("(الصفحة الابتدائية وقائمة المواقع المسموحة: الموقع وSupabase والخطوط والترجمة).", "(start page and allowed sites).")}</li>
        <li>${b("افتحه في SEB Config Tool، عدّل ما تريد (مثل الحظر والنوافذ)، ثم من تبويب Exam انسخ Config Key والصقه في الحقل.", "Open it in the SEB Config Tool, adjust settings, then copy the Config Key from the Exam tab and paste it here.")}</li>
        <li>${b("إن حفظتَ ملفًا معدّلًا فارفعه إلى مجلد seb/ في المستودع وضع رابطه أعلاه.", "If you save a modified file, upload it to the repo's seb/ folder and put its URL above.")}</li>
        <li>${b("فعّل الخيار أعلاه، أو فعّله لاختبار واحد من «إعدادات الأسئلة ← الحماية».", "Enable the option above, or per exam under Question settings → Protection.")}</li></ol>
        <p class="hint">${b("يعمل SEB على Windows وmacOS وiPad وiPhone، ولا يعمل على Android وLinux؛ يمكنك استثناء اختبار بجعله «غير مطلوب».", "SEB works on Windows, macOS, iPad and iPhone, not Android/Linux; exempt an exam by setting it to Not required.")}</p></section></div></div>`}`;
  }
  async function submit(e) {
    if (e.target.id !== "seb-f") return false; e.preventDefault();
    const g = (id) => e.target.querySelector("#" + id), row = { id: 1, enabled: g("sb-en").checked, config_url: g("sb-url").value.trim() || null, config_keys: lines(g("sb-ck").value), exam_keys: lines(g("sb-bk").value), note: g("sb-nt").value.trim() || null, updated_at: new Date().toISOString() };
    const bad = [...row.config_keys, ...row.exam_keys].find((k) => !/^[0-9a-f]{64}$/i.test(k));
    if (bad) { g("sb-e").textContent = b("المفتاح يجب أن يكون 64 حرفًا سداسيًا (0-9 a-f): ", "A key must be 64 hex characters: ") + bad.slice(0, 20) + "…"; return true; }
    if (row.config_url && !/^https:\/\//i.test(row.config_url)) { g("sb-e").textContent = b("رابط الملف يجب أن يبدأ بـ https.", "The URL must start with https."); return true; }
    const { data, error } = await X.db.from("seb_settings").upsert(row).select().single(); if (error) { g("sb-e").textContent = error.message; return true; }
    M.row = data; X.toast(b("حُفظت إعدادات Safe Exam Browser.", "Saved.")); X.draw(); return true;
  }
  /* ---------- SEB لدورة واحدة (إدارة الدورة ← الاختبارات ← متصفح آمن SEB) ---------- */
  async function mountCourse(host, cid) {
    if (!host) return;
    host.innerHTML = '<div class="adm-load"><span class="spin"></span></div>';
    const db = X.db, ok = (r) => { if (r.error) throw r.error; return r.data || []; };
    let cfg, ex, log, people;
    try {
      const [c, e, d, s, g] = await Promise.all([db.from("seb_course").select("*").eq("course_id", cid), db.from("seb_exemptions").select("*").eq("course_id", cid).order("created_at", { ascending: false }), db.from("seb_denials").select("*").eq("course_id", cid).order("created_at", { ascending: false }).limit(30), db.from("subscriptions").select("user_id").eq("program_id", cid), db.from("seb_settings").select("enabled,config_keys,exam_keys").eq("id", 1)]);
      cfg = ok(c)[0] || { start_mode: null, review_on: false }; ex = ok(e); log = ok(d);
      const glob = ok(g)[0] || {}, ids = [...new Set(ok(s).map((r) => r.user_id).concat(ex.map((r) => r.user_id), log.map((r) => r.user_id)))];
      people = ids.length ? ok(await db.from("profiles").select("id,full_name,email").in("id", ids)) : [];
      cfg.glob = !!glob.enabled; cfg.keys = (glob.config_keys || []).length + (glob.exam_keys || []).length;
    } catch (e) { host.innerHTML = '<p class="adm-err" role="alert">' + esc(b("تعذّر تحميل إعدادات SEB: ", "Could not load SEB settings: ") + ((e && e.message) || e)) + "</p>"; return; }
    if (!host.isConnected) return;
    const who = (id) => { const p = people.find((x) => x.id === id); return p ? (p.full_name || "") + (p.email ? " — " + p.email : "") : id; };
    const sc = (s) => (s === "review" ? b("المراجعة", "Review") : b("بدء الاختبار", "Exam start"));
    const day = (t) => (t ? new Date(t).toLocaleDateString(X.isAr() ? "ar-u-nu-latn" : "en-GB") : "");
    const opt = (v, t) => '<option value="' + v + '" ' + ((cfg.start_mode || "") === v ? "selected" : "") + ">" + t + "</option>";
    host.innerHTML = `<div class="ct-grid two"><section class="ct-card"><h3>${b("إعدادات الدورة", "Course settings")}</h3>
        <label for="sbc-start">${b("المتصفح الآمن عند بدء الاختبار", "Secure browser to start an exam")}</label>
        <select id="sbc-start">${opt("", b("حسب الإعداد العام", "Follow the global setting") + " (" + (cfg.glob ? b("مفعّل", "on") : b("معطّل", "off")) + ")")}${opt("on", b("مفعّل لهذه الدورة", "On for this course"))}${opt("off", b("معطّل لهذه الدورة", "Off for this course"))}</select>
        <label class="ct-chk"><input id="sbc-rev" type="checkbox" ${cfg.review_on ? "checked" : ""}> <span>${b("مراجعة الأسئلة والإجابات عبر المتصفح الآمن فقط", "Review questions and answers only in the secure browser")}</span></label>
        <div class="adm-fa"><button type="button" class="btn btn-gold sm" data-sbc="save">${b("حفظ", "Save")}</button></div>
        <p class="hint">${b("إعداد الاختبار نفسه (مطلوب / غير مطلوب) يسبق إعداد الدورة. SEB لا يعمل على Android وLinux: استثنِ أصحابها.", "A per-exam setting overrides the course setting. SEB does not run on Android or Linux: exempt those trainees.")}</p>
        <p class="hint">${cfg.keys ? b("التحقق بمفتاح SEB مفعّل.", "SEB key verification is on.") : b("لم يُدخل Config Key بعد، فالتحقق يعتمد على تعريف المتصفح فقط ويمكن تزويره.", "No Config Key yet, so only the browser identification is checked and it can be faked.")} <a href="#/admin/seb">${b("ملف الإعداد والمفاتيح", "Config file and keys")}</a></p></section>
      <section class="ct-card"><h3>${b("استثناء متدرب", "Exempt a trainee")}</h3>
        <label for="sbc-user">${b("المتدرب (مشتركو الدورة)", "Trainee (course subscribers)")}</label><select id="sbc-user"><option value="">${b("اختر…", "Choose…")}</option>${people.slice().sort((x, y) => String(x.full_name).localeCompare(String(y.full_name))).map((p) => '<option value="' + esc(p.id) + '">' + esc(who(p.id)) + "</option>").join("")}</select>
        <label class="ct-chk"><input id="sbc-s1" type="checkbox" checked> <span>${b("من بدء الاختبار", "From exam start")}</span></label>
        <label class="ct-chk"><input id="sbc-s2" type="checkbox"> <span>${b("من المراجعة", "From review")}</span></label>
        <label for="sbc-until">${b("ينتهي الاستثناء في (اختياري)", "Exemption ends on (optional)")}</label><input id="sbc-until" type="date">
        <div class="adm-fa"><button type="button" class="btn btn-gold sm" data-sbc="add">${b("إضافة استثناء", "Add exemption")}</button></div></section></div>
      <section class="ct-card" style="margin-top:14px"><h3>${b("المستثنون", "Exempted")}</h3>${ex.length ? `<div class="ov-tw"><table class="ov-tbl"><thead><tr><th>${b("المتدرب", "Trainee")}</th><th>${b("من", "From")}</th><th>${b("حتى", "Until")}</th><th></th></tr></thead><tbody>${ex.map((r) => `<tr><td dir="auto">${esc(who(r.user_id))}</td><td>${sc(r.scope)}</td><td>${r.until ? esc(day(r.until)) + (new Date(r.until) < new Date() ? " (" + b("انتهى", "expired") + ")" : "") : b("دائم", "Always")}</td><td><button type="button" class="btn btn-line sm" data-sbc="del" data-id="${esc(r.id)}">${b("إلغاء", "Remove")}</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="hint">${b("لا استثناءات.", "No exemptions.")}</p>`}</section>
      <section class="ct-card" style="margin-top:14px"><h3>${b("من مُنع لعدم استخدامه SEB (آخر 30)", "Blocked for not using SEB (last 30)")}</h3>${log.length ? `<div class="ov-tw"><table class="ov-tbl"><thead><tr><th>${b("المتدرب", "Trainee")}</th><th>${b("عند", "At")}</th><th>${b("الاختبار", "Exam")}</th><th>${b("التاريخ", "Date")}</th><th>${b("الجهاز", "Device")}</th></tr></thead><tbody>${log.map((r) => `<tr><td dir="auto">${esc(who(r.user_id))}</td><td>${sc(r.scope)}</td><td dir="auto">${esc(r.exam_title || "")}</td><td>${esc(day(r.created_at))}</td><td>${/Android/i.test(r.ua) ? "Android" : /iPhone|iPad/i.test(r.ua) ? "iOS" : /Windows/i.test(r.ua) ? "Windows" : /Mac/i.test(r.ua) ? "macOS" : /Linux/i.test(r.ua) ? "Linux" : "—"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="hint">${b("لا محاولات مسجّلة.", "Nothing recorded.")}</p>`}</section>`;
    host.onclick = async (e) => {
      const t = e.target.closest("[data-sbc]"); if (!t || t.disabled) return; const g = (id) => host.querySelector("#" + id), k = t.dataset.sbc; let r;
      t.disabled = true;
      if (k === "save") r = await db.from("seb_course").upsert({ course_id: cid, start_mode: g("sbc-start").value || null, review_on: g("sbc-rev").checked, updated_at: new Date().toISOString() });
      else if (k === "add") {
        const u = g("sbc-user").value, scopes = [g("sbc-s1").checked && "start", g("sbc-s2").checked && "review"].filter(Boolean), d = g("sbc-until").value;
        if (!u || !scopes.length) { t.disabled = false; X.toast(b("اختر المتدرب ونوع الاستثناء.", "Choose a trainee and a type."), true); return; }
        r = await db.from("seb_exemptions").upsert(scopes.map((scope) => ({ course_id: cid, user_id: u, scope, until: d ? new Date(d + "T23:59:59").toISOString() : null })), { onConflict: "course_id,user_id,scope" });
      } else r = await db.from("seb_exemptions").delete().eq("id", t.dataset.id);
      if (r.error) { t.disabled = false; X.toast(r.error.message, true); return; }
      X.toast(b("تم الحفظ.", "Saved.")); mountCourse(host, cid);
    };
  }
  function wire(root) { const el = root.querySelector(".adm-main") || root; el.onsubmit = submit; }
  window.ASEB = { init(ctx) { X = ctx; }, view, wire, mountCourse, reset: () => { M.loaded = false; } };
})();
