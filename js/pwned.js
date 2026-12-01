/* فحص كلمات المرور المسرَّبة (Pwned Passwords) بأسلوب k-anonymity: تُحسب بصمة SHA-1 لكلمة المرور داخل المتصفح،
   ولا يُرسل إلى api.pwnedpasswords.com إلا أول 5 خانات منها، وتُطابَق بقية البصمة محليًا؛ فلا تغادر كلمة المرور
   ولا بصمتها الكاملة الجهاز، ولا يُسجَّل أيٌّ منهما. الإخفاق «مفتوح» (fail-open): عند انقطاع الشبكة أو تجاوز المهلة (4 ثوانٍ)
   أو غياب crypto.subtle يُرجع 0 ويُكمل المستخدم دون حجب (تحذير واحد فقط في الـconsole). */
(function () {
  "use strict";
  const API = "https://api.pwnedpasswords.com/range/", TIMEOUT_MS = 4000;
  let warned = false;
  const warnOnce = () => { if (!warned) { warned = true; console.warn("Leaked-password check unavailable; continuing without it."); } };

  /* عدد مرات ظهور كلمة المرور في التسريبات المعروفة؛ 0 = لم تظهر أو تعذّر الفحص. لا ترمي أبدًا. */
  async function pwnedCount(password) {
    try {
      const pw = password == null ? "" : String(password);
      if (!pw) return 0;
      if (typeof crypto === "undefined" || !crypto.subtle || typeof fetch !== "function") throw new Error("unsupported");
      const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(pw));
      const sha = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
      const prefix = sha.slice(0, 5), suffix = sha.slice(5);
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(API + prefix, { headers: { "Add-Padding": "true" }, signal: ctl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
        if (!res.ok) throw new Error("http " + res.status);
        for (const line of (await res.text()).split("\n")) {
          const i = line.indexOf(":");
          /* الأسطر المبطَّنة (Add-Padding) عدّادها 0 فتُعدّ «غير موجودة» تلقائيًا */
          if (i > 0 && line.slice(0, i).trim().toUpperCase() === suffix) return parseInt(line.slice(i + 1), 10) || 0;
        }
        return 0;
      } finally { clearTimeout(timer); }
    } catch (e) { warnOnce(); return 0; }
  }

  /* رسالة الحجب للمتعلّم بلغة الواجهة الحالية (نفس نمط b(ar,en) في بقية الموقع) */
  const pwnedMsg = () => (window.HOME && window.HOME.lang && window.HOME.lang() === "en"
    ? "This password appeared in known data breaches. Please choose a different one."
    : "كلمة المرور هذه ظهرت في تسريبات بيانات معروفة، اختر كلمة مرور أخرى.");

  window.pwnedCount = pwnedCount;
  window.pwnedMsg = pwnedMsg;
})();
