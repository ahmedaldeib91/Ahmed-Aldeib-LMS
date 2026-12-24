/* روابط تهمك | Useful Links: تبويبة في لوحة المتدرب المشترك (روابط معهد إدارة المشاريع PMI الرسمية). */
(function () {
  "use strict";
  const ic = (n, s) => (window.ic ? window.ic(n, s) : "");
  const P = "https://www.pmi.org";
  const cert = (code, name, path) => ["award", code + " – " + name, "", P + "/certifications/" + path, true];
  /* [العنوان، الأيقونة، الروابط: [أيقونة، اسم، سطر توضيحي، رابط، اسم إنجليزي؟]] */
  const GROUPS = [
    ["الموقع والحساب", "globe", [
      ["globe", "الموقع الرسمي لمعهد PMI", "pmi.org", P + "/"],
      ["userplus", "إنشاء حساب جديد في PMI", "idp.pmi.org", "https://idp.pmi.org/register?clientId=sitecore_4198dfcaff804e55a7b91ec01f0c962a&returnUrl=https%3a%2f%2fwww.pmi.org%2fidp-redirect"],
      ["users", "الاشتراك في عضوية PMI", "PMI Membership", P + "/shop/tc/p-/membership/pmi-membership/memb-b-01"]
    ]],
    ["الشهادات المهنية", "award", [
      cert("PMP®", "Project Management Professional", "project-management-pmp"),
      cert("CAPM®", "Certified Associate in Project Management", "certified-associate-capm"),
      cert("PMI-RMP®", "Risk Management Professional", "risk-management-rmp"),
      cert("PMI-ACP®", "Agile Certified Practitioner", "agile-acp"),
      cert("PMI-CP™", "Construction Professional", "construction"),
      cert("PMI-PMOCP™", "PMO Certified Professional", "pmo-certified-professional-pmi-pmocp")
    ]],
    ["التحقق من الشهادات", "shield", [
      ["shield", "التحقق من الشهادات المهنية", "Certification Registry", P + "/certifications/certification-resources/registry"]
    ]],
    ["الدعم الفني", "wa", [
      ["wa", "الدعم الفني لمعهد PMI عبر WhatsApp", "+1 (855) 643-1873", "https://wa.me/18556431873?text=Hello%20PMI"]
    ]]
  ];
  const row = (l) => `<li class="ul-row"><span class="ul-ic" aria-hidden="true">${ic(l[0], 22)}</span><div class="ul-t"><b${l[4] ? ' dir="ltr"' : ""}>${l[1]}</b>${l[2] ? `<small dir="ltr">${l[2]}</small>` : ""}</div><a class="btn btn-line sm" href="${l[3]}" target="_blank" rel="noopener noreferrer" aria-label="فتح الرابط: ${l[1]} (في تبويب جديد)">فتح الرابط</a></li>`;
  const html = () => `<div class="ul">
    <header class="ul-intro"><h2>روابط تهمك <span dir="ltr">Useful Links</span></h2><p>كل الروابط التي تحتاجها للوصول إلى خدمات معهد إدارة المشاريع (PMI)، وإنشاء حسابك، والاشتراك في العضوية، والتقديم على الشهادات المهنية والتحقق منها.</p>
      <p class="ul-note" role="note">${ic("shield", 20)}<span>جميع الروابط توجه إلى خدمات معهد PMI الرسمية، وتفتح في تبويب جديد.</span></p></header>
    ${GROUPS.map((g) => `<section class="ul-sec"><h3>${ic(g[1], 20)}<span>${g[0]}</span></h3><ul>${g[2].map(row).join("")}</ul></section>`).join("")}</div>`;
  window.ULINKS = { html };
})();
