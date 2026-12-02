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
  function wire(root) { const el = root.querySelector(".adm-main") || root; el.onsubmit = submit; }
  window.ASEB = { init(ctx) { X = ctx; }, view, wire, reset: () => { M.loaded = false; } };
})();
