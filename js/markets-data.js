/* إعدادات الأسواق (مصدر مركزي). لا تُحمَّل داخل التطبيق؛ يقرؤها tools/gen-seo.js لتوليد صفحات الأسواق.
   لتفعيل سوق: enabled: true ثم أضف محتواه الأصلي في tools/gen-seo.js، وبعدها node tools/gen-seo.js.
   قواعد: لا تُملأ حقول الأسعار/الدفع/العنوان إلا ببيانات حقيقية. سوق بلا خدمة فعلية يبقى enabled: false.
   currency: رمز ISO للعملة المحلية؛ prices: false حتى تُعتمد أسعار فعلية. */
window.MARKETS = {
  defaultLocale: "ar",
  items: [
    { id: "ly", enabled: true, name: { ar: "ليبيا", en: "Libya" }, code: "LY", locale: "ar-LY", langs: ["ar", "en"], currency: "LYD", prices: false, timezone: "Africa/Tripoli",
      payment: [], contact: { whatsapp: true }, service: { online: true, inPerson: true },
      cities: [{ id: "tripoli", name: { ar: "طرابلس", en: "Tripoli" }, enabled: true, inPerson: true }],
      keywords: ["دورة PMP في ليبيا", "دورات إدارة المشاريع في ليبيا", "تدريب PMP أونلاين ليبيا", "دورة PMP في طرابلس", "CAPM ليبيا"] },
    { id: "tn", enabled: false, name: { ar: "تونس", en: "Tunisia" }, code: "TN", locale: "ar-TN", langs: ["ar", "fr"], altLocales: ["fr-TN"], currency: "TND", prices: false, timezone: "Africa/Tunis", payment: [], cities: [], keywords: [] },
    { id: "dz", enabled: false, name: { ar: "الجزائر", en: "Algeria" }, code: "DZ", locale: "ar-DZ", langs: ["ar", "fr"], altLocales: ["fr-DZ"], currency: "DZD", prices: false, timezone: "Africa/Algiers", payment: [], cities: [], keywords: [] },
    { id: "ma", enabled: false, name: { ar: "المغرب", en: "Morocco" }, code: "MA", locale: "ar-MA", langs: ["ar", "fr"], altLocales: ["fr-MA"], currency: "MAD", prices: false, timezone: "Africa/Casablanca", payment: [], cities: [], keywords: [] },
    { id: "om", enabled: false, name: { ar: "عُمان", en: "Oman" }, code: "OM", locale: "ar-OM", langs: ["ar", "en"], currency: "OMR", prices: false, timezone: "Asia/Muscat", payment: [], cities: [], keywords: [] },
    { id: "sy", enabled: false, name: { ar: "سوريا", en: "Syria" }, code: "SY", locale: "ar-SY", langs: ["ar"], currency: "SYP", prices: false, timezone: "Asia/Damascus", payment: [], cities: [], keywords: [] }
  ]
};
