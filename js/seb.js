/* ربط Safe Exam Browser (SEB): يطلب المتصفح المقفل لحماية محتوى الاختبارات.
   - الكشف: وكيل المستخدم SEB/… أو الكائن SafeExamBrowser (واجهة SEB JS).
   - التحقق في الخادم عند بدء الاختبار (exam_start): إن أدخل المدير مفاتيح SEB (Config Key / Browser Exam Key) يُتحقق من تجزئتها بالرابط؛ وإلا يُكتفى بعلامة SEB.
   - الإعداد العام والمفاتيح من لوحة الإدارة ← إدارة النظام ← اختبارات آمنة SEB؛ ولكل اختبار خيار: حسب العام / مطلوب / غير مطلوب. */
(function () {
  "use strict";
  const DOWNLOAD = "https://safeexambrowser.org/download_en.html", SITE = "https://safeexambrowser.org";
  const DEFAULT_CONFIG = () => location.origin + location.pathname.replace(/[^/]*$/, "") + "seb/ahmedaldeib-exam.seb";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ua = () => navigator.userAgent || "";
  const inSEB = () => /SEB[\/_ ]/i.test(ua()) || !!window.SafeExamBrowser;
  const isAndroid = () => /Android/i.test(ua()), isLinux = () => /Linux/i.test(ua()) && !isAndroid();
  const supported = () => !isAndroid() && !isLinux();
  const sebLink = (url) => "sebs://" + String(url || DEFAULT_CONFIG()).replace(/^https?:\/\//i, "");

  /* بيانات SEB المرسلة للخادم عند بدء الاختبار */
  async function payload() {
    const p = { ua: ua(), api: !!window.SafeExamBrowser, url: location.href.split("#")[0] };
    try {
      const sec = window.SafeExamBrowser && window.SafeExamBrowser.security;
      if (sec) {
        if (typeof sec.updateKeys === "function") await Promise.race([new Promise((res) => sec.updateKeys(res)), new Promise((res) => setTimeout(res, 1500))]);
        p.config = sec.configKey || ""; p.bek = sec.browserExamKey || "";
      }
    } catch (e) {}
    return p;
  }
  const cache = {};
  async function requirement(examId) {
    if (cache[examId]) return cache[examId];
    try { const { data, error } = await window.CLOUD.client.rpc("seb_requirement", { p_exam: examId }); if (error) throw error; return (cache[examId] = data || { required: false }); } catch (e) { return { required: false }; }
  }

  /* بطاقة «يُفتح في Safe Exam Browser» */
  function gateHtml(info, why) {
    const cfg = (info && info.config_url) || DEFAULT_CONFIG();
    return `<section class="seb-card" role="alert"><h2>هذا الاختبار يُفتح في Safe Exam Browser</h2>
      <p>لبدء الاختبار أو متابعته استخدم برنامج Safe Exam Browser المجاني، وهو متصفح مخصص للاختبارات يمنع فتح نوافذ وبرامج أخرى أثناءها وحماية محتوى الأسئلة.</p>
      ${why ? `<p class="seb-why">${esc(why)}</p>` : ""}
      <div class="seb-warn">⚠ شاشة واحدة فقط: إن كانت لديك شاشة خارجية فافصلها، أو اضغط في Windows على مفتاحي <b dir="ltr">Windows + P</b> واختر «شاشة الكمبيوتر فقط» (PC screen only) قبل فتح البرنامج، وإلا ظهرت رسالة <b dir="ltr">Prohibited Display Configuration</b> وأُغلق.</div>
      <ol class="seb-steps"><li>ثبّت البرنامج (مرة واحدة) من موقعه الرسمي: <a href="${DOWNLOAD}" target="_blank" rel="noopener noreferrer" dir="ltr">safeexambrowser.org</a></li><li>اضغط «فتح في Safe Exam Browser»، أو نزّل ملف الإعداد وافتحه.</li><li>داخل البرنامج سجّل الدخول بحسابك ثم افتح الاختبار.</li></ol>
      <div class="seb-btns"><a class="btn seb-open" href="${esc(sebLink(cfg))}">فتح في Safe Exam Browser</a><a class="btn alt" href="${esc(cfg)}" download>تنزيل ملف الإعداد</a></div>
      <p class="seb-note">يعمل على Windows وmacOS وiPad وiPhone. لا يعمل على أجهزة Android وLinux.${!supported() ? ' <b>جهازك الحالي غير مدعوم.</b>' : ""}</p>
      <button type="button" class="seb-check" data-seb-check>فحص هذا الجهاز</button></section>`;
  }
  async function checkDialog() {
    const p = await payload(), sec = window.SafeExamBrowser && window.SafeExamBrowser.security, rows = [
      ["هل هذا المتصفح هو Safe Exam Browser؟", inSEB() ? "✅ نعم" : "❌ لا (متصفح عادي)"], ["وكيل المستخدم", ua()], ["واجهة SEB JavaScript", window.SafeExamBrowser ? "✅ موجودة" + (window.SafeExamBrowser.version ? " (v" + window.SafeExamBrowser.version + ")" : "") : "❌ غير موجودة"],
      ["مفتاح الإعداد (Config Key)", p.config ? "✅ متاح" : "—"], ["مفتاح المتصفح (Browser Exam Key)", p.bek ? "✅ متاح" : "—"], ["نظام الجهاز", supported() ? "✅ مدعوم" : "❌ غير مدعوم (Android/Linux)"], ["الرابط المُرسل للتحقق", p.url]];
    const d = document.createElement("dialog"); d.className = "seb-dlg";
    d.innerHTML = `<h3>فحص هذا الجهاز</h3><table class="seb-tbl">${rows.map((r) => `<tr><th>${esc(r[0])}</th><td dir="auto">${esc(r[1])}</td></tr>`).join("")}</table><p class="hint">${inSEB() ? "المتصفح جاهز للاختبارات المحمية." : "افتح الموقع من داخل Safe Exam Browser لتظهر النتيجة الصحيحة."}</p><button type="button" class="btn" data-close>إغلاق</button>`;
    document.body.appendChild(d); d.querySelector("[data-close]").onclick = () => d.close(); d.addEventListener("close", () => d.remove()); d.showModal();
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-seb-check]")) checkDialog(); });
  window.SEB = { inSEB, payload, requirement, gateHtml, checkDialog, sebLink, DOWNLOAD, SITE, DEFAULT_CONFIG, supported };
})();
