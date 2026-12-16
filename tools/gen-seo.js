/* مولّد الصفحات العامة للفهرسة (SEO). التشغيل من جذر المشروع:  node tools/gen-seo.js
   يقرأ js/home-data.js (مصدر البيانات نفسه الذي يعرضه الموقع) ويكتب صفحات HTML ثابتة + sitemap.xml.
   لا يغيّر التطبيق. الصفحات المولّدة: /trainer/ و/program/<id>/ للبرامج المفعّلة في LIVE. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://ahmedaldeib.ly";
const LIVE = ["pmp", "capm"]; /* أضف معرّف برنامج هنا ليُولَّد له صفحة */
const PMI = {
  pmp: "https://www.pmi.org/certifications/project-management-pmp",
  capm: "https://www.pmi.org/certifications/certified-associate-capm"
};
const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/home-data.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/markets-data.js"), "utf8"), ctx);
const MK = ctx.window.MARKETS.items;
const CFG = ctx.window.SITE_CFG, PROGS = ctx.window.PROGRAMS;
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const today = new Date().toISOString().slice(0, 10);
const CREDLY = "https://www.credly.com/badges/f364fefd-ff14-4868-bf99-52a0725adaf8"; /* رابط التحقق من شارة PMI Authorized Training Partner (قدّمه المالك) */
const PUBLISHED = "2026-12-16"; /* تاريخ أول نشر للصفحات الثابتة */
const AUTHOR = { "@id": "https://ahmedaldeib.ly/#ahmed-aldeib" };
const wc = (t) => t.trim().split(/\s+/).length;
/* ملخص متطلبات الأهلية كما تعرضها PMI وقت الكتابة (تتغير؛ المرجع الرسمي هو الرابط) */
const ELIG = {
  pmp: ["خبرة في قيادة المشاريع تختلف مدتها بحسب المؤهل الدراسي.", "35 ساعة تدريب في إدارة المشاريع، أو شهادة CAPM فعّالة."],
  capm: ["شهادة ثانوية أو ما يعادلها.", "23 ساعة تعليم في إدارة المشاريع قبل الاختبار."]
};
const IDS = { org: ORIGIN + "/#organization", person: ORIGIN + "/#ahmed-aldeib", site: ORIGIN + "/#website" };

const CSS = `*{box-sizing:border-box}body{margin:0;background:#050B1A;color:#eef2fb;font-family:Tahoma,"IBM Plex Sans Arabic",Arial,sans-serif;line-height:1.9}
.w{max-width:820px;margin:0 auto;padding:20px}header{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid #1d2b4d}
header img{border-radius:10px}header a{color:#F0CC7A;text-decoration:none;font-weight:700}nav.bc{font-size:.85rem;color:#9fb0d3;margin:14px 0}nav.bc a{color:#9fb0d3}
h1{font-size:1.7rem;line-height:1.5;margin:.4rem 0}h2{font-size:1.25rem;color:#F0CC7A;margin:1.8rem 0 .4rem}.lead{font-size:1.08rem;color:#dbe4f7}
.en{color:#9fb0d3;font-size:.95rem}.card{background:#0B1B3A;border:1px solid #1d2b4d;border-radius:14px;padding:16px 18px;margin:12px 0}
.cta{display:inline-block;padding:.75rem 1.6rem;border-radius:999px;background:#D5A64A;color:#0B1B3A;font-weight:700;text-decoration:none;margin:.6rem .4rem .6rem 0}
.cta.alt{background:transparent;color:#F0CC7A;border:1px solid #D5A64A}a:focus-visible{outline:3px solid #fff;outline-offset:3px}
.sum{border-inline-start:4px solid #D5A64A}.sum p{margin:.3rem 0 0}.meta{color:#9fb0d3;font-size:.85rem;margin:.2rem 0 1rem}dt{font-weight:700;color:#F0CC7A;margin-top:.8rem}dd{margin:.1rem 0 0}.bd{float:left;margin:0 0 8px 16px;border-radius:12px;background:#fff;padding:6px}ul{padding-inline-start:1.2rem}footer{margin:2.4rem 0 1rem;color:#9fb0d3;font-size:.85rem;border-top:1px solid #1d2b4d;padding-top:14px}`;

function page({ url, title, desc, h1, crumbs, body, ld, image, locale }) {
  ld.forEach((n) => { if (["WebPage", "ProfilePage"].includes(n["@type"])) Object.assign(n, { datePublished: PUBLISHED, dateModified: today, author: AUTHOR }); });
  const graph = JSON.stringify({ "@context": "https://schema.org", "@graph": ld.concat([{
    "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c[0], item: ORIGIN + c[1] })) }]) });
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${ORIGIN}${url}">${locale ? `
<link rel="alternate" hreflang="${locale}" href="${ORIGIN}${url}">` : ""}
<meta name="theme-color" content="#050B1A">
<meta property="og:type" content="website"><meta property="og:site_name" content="Ahmed Aldeib"><meta property="og:locale" content="${locale ? locale.replace("-", "_") : "ar_AR"}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${ORIGIN}${url}">
<meta property="og:image" content="${ORIGIN}${image}"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${ORIGIN}${image}">
<link rel="icon" href="/favicon.ico" sizes="any">
<style>${CSS}</style>
<script type="application/ld+json">${graph}</script>
</head>
<body>
<div class="w">
<header><img src="/assets/logo-64.jpg" width="40" height="40" alt="شعار Ahmed Aldeib"><a href="/">Ahmed Aldeib</a></header>
<nav class="bc" aria-label="مسار التنقل">${crumbs.map((c, i) => i < crumbs.length - 1 ? `<a href="${c[1]}">${esc(c[0])}</a>` : `<span aria-current="page">${esc(c[0])}</span>`).join(" › ")}</nav>
<main>
<h1>${esc(h1)}</h1>
<p class="meta">الكاتب: م. أحمد الديب · نُشر: ${PUBLISHED} · آخر تحديث: ${today}</p>
${body}
</main>
<footer>© Ahmed Aldeib · <a href="/" style="color:#9fb0d3">ahmedaldeib.ly</a> · آخر تحديث: ${today}</footer>
</div>
</body>
</html>
`;
}

function write(rel, html) { const f = path.join(ROOT, rel, "index.html"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); }
const urls = [{ loc: "/", pri: "1.0" }];
const social = Object.values(CFG.social).filter((u) => !/wa\.me/.test(u));
const T = CFG.trainer;

/* صفحات البرامج */
for (const id of LIVE) {
  const p = PROGS.find((x) => x.id === id); if (!p) throw new Error("program not found: " + id);
  const code = p.code.replace(/[®™]/g, ""), url = `/program/${id}/`, app = `/#/program/${id}`;
  const title = `${p.name.ar} (${code}) — دورة ${code} أونلاين | Ahmed Aldeib`;
  const desc = `${p.desc.ar} تدريب عربي أونلاين على منصة Ahmed Aldeib بإشراف ${T.name.ar}.`.slice(0, 300);
  const SUM = `${code} (${p.name.ar}): ${p.desc.ar} تقدّم منصة Ahmed Aldeib برنامجًا عربيًا أونلاين لهذه الشهادة بإشراف ${T.name.ar}، ويضم دروسًا منظمة واختبارات تجريبية وخطة دراسة. الفئة المستهدفة: ${p.audience.ar}`;
  if (wc(SUM) < 40 || wc(SUM) > 80) throw new Error(`summary words for ${id}: ${wc(SUM)}`);
  const body = `<p class="lead">${esc(p.desc.ar)}</p>
<div class="card sum"><b>باختصار</b><p>${esc(SUM)}</p></div>
<p class="en" dir="ltr" lang="en">${esc(p.name.en)} (${esc(code)}). ${esc(p.desc.en)}</p>
<p><a class="cta" href="${app}">ابدأ من المنصة · Open the course</a></p>
<h2>لمن هذا البرنامج؟</h2><p>${esc(p.audience.ar)}</p>
<h2>أسئلة شائعة</h2>
<div class="card"><h3>ما هي شهادة ${esc(code)}؟</h3><p>${esc(p.desc.ar)}</p></div>
<div class="card"><h3>من المستفيد من برنامج ${esc(code)}؟</h3><p>${esc(p.audience.ar)}</p></div>
<div class="card"><h3>كيف أبدأ؟</h3><p>افتح البرنامج داخل المنصة وابدأ دروسه. يتطلب بعض المحتوى اشتراكًا، وتظهر تفاصيل الاشتراك داخل المنصة.</p></div>
<h2>تعريفات سريعة</h2>
<dl><dt>PMI</dt><dd>معهد إدارة المشاريع (Project Management Institute)، جهة مهنية دولية تمنح شهادات في إدارة المشاريع.</dd>
<dt>${esc(code)}</dt><dd>${esc(p.name.ar)} (${esc(p.name.en)}): ${esc(p.desc.ar)}</dd>
<dt>الاختبار التجريبي</dt><dd>اختبار تدريبي على المنصة لقياس جاهزيتك، ولا يغني عن الاختبار الرسمي الذي تقدمه PMI.</dd></dl>
${ELIG[id] ? `<h2>ملخص متطلبات الأهلية</h2><ul>${ELIG[id].map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="en">وفق صفحة PMI وقت الكتابة؛ المتطلبات قد تتغير فراجع الصفحة الرسمية قبل التسجيل.</p>` : ""}
<h2>المصدر الرسمي</h2><p>لمتطلبات الأهلية والاختبار الحالية راجع صفحة المعهد الرسمية: <a href="${PMI[id]}" rel="noopener" style="color:#F0CC7A">PMI — ${esc(code)}</a>.</p>
<h2>المدرب</h2><p><a href="/trainer/" style="color:#F0CC7A">${esc(T.name.ar)}</a> — مدرب إدارة المشاريع على منصة Ahmed Aldeib.</p>
<h2>للمتدربين في ليبيا</h2><p>تفاصيل التدريب أونلاين والتواصل للمتدربين في ليبيا: <a href="/ly/" style="color:#F0CC7A">التدريب في ليبيا</a>.</p>
<h2>الخلاصة</h2><p>${esc(code)} هي ${esc(p.name.ar)}. ابدأ من المنصة بالدروس والاختبارات التجريبية، وراجع متطلبات الأهلية على موقع PMI قبل التسجيل في الاختبار الرسمي.</p>`;
  write(`program/${id}`, page({
    url, title, desc, body, h1: `دورة ${code} — ${p.name.ar}`, image: "/" + (p.badge || "assets/logo-256.jpg"),
    crumbs: [["الرئيسية", "/"], ["البرامج", "/#/programs"], [`${code}`, url]],
    ld: [{ "@type": "Course", "@id": ORIGIN + url + "#course", name: `${p.name.ar} (${code})`, alternateName: p.name.en, description: p.desc.ar, inLanguage: "ar",
      provider: { "@id": IDS.org }, url: ORIGIN + url, audience: { "@type": "Audience", audienceType: p.audience.ar }, instructor: { "@id": IDS.person } },
      { "@type": "WebPage", "@id": ORIGIN + url, url: ORIGIN + url, name: title, description: desc, inLanguage: "ar", isPartOf: { "@id": IDS.site }, about: { "@id": ORIGIN + url + "#course" } }]
  }));
  urls.push({ loc: url, pri: "0.9" });
}

/* صفحة المدرب */
{
  const url = "/trainer/", title = `${T.name.ar} (${T.name.en}) — مدرب إدارة المشاريع | Ahmed Aldeib`;
  const desc = `${T.name.ar}: مهندس مدني ومدرب في إدارة المشاريع والمخاطر والإنشاءات ومكاتب المشاريع. برامج PMP وCAPM على منصة Ahmed Aldeib.`;
  const progs = LIVE.map((id) => PROGS.find((x) => x.id === id));
  const TSUM = `${T.name.ar} (${T.name.en}) مهندس ومدرب في إدارة المشاريع على منصة Ahmed Aldeib. تشمل مجالات عمله ${T.areas.map((a) => a.ar).join("، ")}. يقدّم برنامجي PMP وCAPM أونلاين، مع دورات حضورية في طرابلس، وتعرض المنصة شارة شريك تدريب معتمد من PMI يمكن التحقق منها عبر Credly.`;
  if (wc(TSUM) < 40 || wc(TSUM) > 80) throw new Error("TSUM " + wc(TSUM));
  const body = `<p class="lead">${esc(T.name.ar)} (${esc(T.name.en)}) مدرب في إدارة المشاريع على منصة Ahmed Aldeib، ومجالات عمله: ${T.areas.map((a) => esc(a.ar)).join("، ")}.</p>
<div class="card sum"><b>باختصار</b><p>${esc(TSUM)}</p></div>
<p><img class="bd" src="/${esc(T.photo)}" width="160" height="200" alt="${esc(T.name.ar)}" loading="lazy" style="float:none;display:block;margin:12px 0;object-fit:cover;background:none;padding:0;border-radius:14px"></p>
${CFG.partner && CFG.partner.enabled ? `<h2>شراكة PMI</h2><p>${esc(CFG.partner.name.ar)} — كما تعرضه المنصة لعام ${CFG.partner.year}. رابط التحقق من الشارة: <a href="${CREDLY}" rel="noopener" style="color:#F0CC7A">Credly — PMI Authorized Training Partner</a>. الموقع الرسمي للمعهد: <a href="https://www.pmi.org" rel="noopener" style="color:#F0CC7A">pmi.org</a>.</p>` : ""}
<h2>البرامج التي يقدمها</h2>
${progs.map((p) => `<div class="card"><h3><a href="/program/${p.id}/" style="color:#F0CC7A">${esc(p.name.ar)} (${esc(p.code.replace(/[®™]/g, ""))})</a></h3><p>${esc(p.desc.ar)}</p></div>`).join("\n")}
<h2>الحسابات الرسمية</h2><ul>${social.map((u) => `<li><a href="${esc(u)}" rel="noopener me" style="color:#F0CC7A">${esc(u.replace(/^https?:\/\/(www\.)?/, ""))}</a></li>`).join("")}</ul>
<p><a class="cta" href="/#/programs">تصفّح البرامج · Browse programs</a></p>`;
  write("trainer", page({
    url, title, desc, body, h1: `${T.name.ar} — مدرب إدارة المشاريع`, image: "/" + T.photo,
    crumbs: [["الرئيسية", "/"], ["المدرب", url]],
    ld: [{ "@type": "ProfilePage", "@id": ORIGIN + url, url: ORIGIN + url, name: title, description: desc, inLanguage: "ar", isPartOf: { "@id": IDS.site }, mainEntity: { "@id": IDS.person } },
      { "@type": "Person", "@id": IDS.person, name: T.name.en, alternateName: T.name.ar, url: ORIGIN + url, image: ORIGIN + "/" + T.photo,
        knowsAbout: T.areas.map((a) => a.en), worksFor: { "@id": IDS.org }, sameAs: social, hasCredential: [{ "@type": "EducationalOccupationalCredential", name: CFG.partner.name.en, url: CREDLY }] }]
  }));
  urls.push({ loc: url, pri: "0.8" });
}


/* صفحات الأسواق المفعّلة (js/markets-data.js). المحتوى أصلي لكل سوق ولا يُنسخ مع تبديل اسم الدولة. */
const WA = CFG.social.whatsapp;
const waBtn = (t) => WA ? `<p><a class="cta alt" href="${esc(WA)}" rel="noopener noreferrer" target="_blank">${t}</a></p>` : "";
const progCards = () => LIVE.map((id) => PROGS.find((x) => x.id === id)).map((p) => `<div class="card"><h3><a href="/program/${p.id}/" style="color:#F0CC7A">${esc(p.name.ar)} (${esc(p.code.replace(/[®™]/g, ""))})</a></h3><p>${esc(p.desc.ar)}</p></div>`).join("\n");
const ly = MK.find((m) => m.id === "ly" && m.enabled);
if (ly) {
  const url = "/ly/", city = ly.cities.find((c) => c.id === "tripoli" && c.enabled);
  const title = "دورات إدارة المشاريع في ليبيا — PMP وCAPM أونلاين | Ahmed Aldeib";
  const desc = "تدريب عربي أونلاين لشهادتي PMP وCAPM للمتدربين في ليبيا، مع دورات حضورية في طرابلس، بإشراف م. أحمد الديب على منصة Ahmed Aldeib.";
  const LYSUM = "يمكنك التدريب في ليبيا بطريقتين: دورات أونلاين على منصة Ahmed Aldeib من أي مدينة، أو دورات حضورية في طرابلس. البرامج المتاحة الآن هي PMP وCAPM بإشراف م. أحمد الديب، وتشمل دروسًا منظمة واختبارات تجريبية وخطة دراسة. للتسجيل أو الاستفسار عن الدورات الحضورية تواصل معنا عبر واتساب.";
  if (wc(LYSUM) < 40 || wc(LYSUM) > 80) throw new Error("LYSUM " + wc(LYSUM));
  const body = `<p class="lead">تقدّم منصة Ahmed Aldeib تدريبًا عربيًا أونلاين على شهادات معهد إدارة المشاريع (PMI) للمتدربين في ليبيا، مع دورات حضورية في طرابلس.</p>
<div class="card sum"><b>باختصار</b><p>${esc(LYSUM)}</p></div>
<p><a class="cta" href="/#/programs">تصفّح البرامج · Browse programs</a></p>
<h2>كيف يتم التدريب؟</h2>
<ul><li><b>أونلاين:</b> دروس واختبارات تجريبية على المنصة تتعلم منها في الوقت المناسب لك.</li>
<li><b>حضوريًا في طرابلس:</b> دورات حضورية، وللاستفسار عن المكان والمواعيد تواصل معنا.</li>
<li><b>الدعم:</b> التواصل المباشر عبر واتساب للاستفسار عن البرامج والتسجيل.</li></ul>
<h2>البرامج المتاحة</h2>
${progCards()}
<h2>أسئلة يسأل عنها المتدربون في ليبيا</h2>
<div class="card"><h3>هل التدريب أونلاين أم حضوري؟</h3><p>تتوفر دورات أونلاين على المنصة، ودورات حضورية في طرابلس. للاطلاع على التفاصيل الحالية تواصل معنا عبر واتساب.</p></div>
<div class="card"><h3>هل يمكنني البدء من خارج طرابلس؟</h3><p>نعم، التعلم عبر المنصة متاح أونلاين من أي مدينة في ليبيا، والدورات الحضورية في طرابلس.</p></div>
<div class="card"><h3>كيف أعرف متطلبات الاختبار الرسمي؟</h3><p>شروط الأهلية والتسجيل في الاختبار يحددها المعهد وحده، راجع <a href="${PMI.pmp}" rel="noopener" style="color:#F0CC7A">صفحة PMP</a> و<a href="${PMI.capm}" rel="noopener" style="color:#F0CC7A">صفحة CAPM</a> على موقع PMI.</p></div>
${city ? `<p>التدريب الحضوري: <a href="/ly/tripoli/" style="color:#F0CC7A">دورة PMP في طرابلس</a>.</p>` : ""}
<h2>الخلاصة</h2><p>التدريب في ليبيا متاح أونلاين وحضوريًا في طرابلس، والبرنامجان المتاحان الآن هما PMP وCAPM. ابدأ بالتواصل معنا لاختيار الأنسب لك.</p>
<h2>تواصل</h2><p>للاستفسار عن البرامج والتسجيل للمتدربين في ليبيا:</p>${waBtn("تواصل عبر واتساب")}`;
  write("ly", page({ url, title, desc, body, h1: "دورات إدارة المشاريع في ليبيا", image: "/assets/logo-256.jpg", locale: ly.locale,
    crumbs: [["الرئيسية", "/"], ["ليبيا", url]],
    ld: [{ "@type": "WebPage", "@id": ORIGIN + url, url: ORIGIN + url, name: title, description: desc, inLanguage: ly.locale, isPartOf: { "@id": IDS.site }, about: { "@id": ORIGIN + url + "#service" } },
      { "@type": "Service", "@id": ORIGIN + url + "#service", name: "تدريب إدارة المشاريع أونلاين وحضوري", serviceType: "Project management training", provider: { "@id": IDS.org }, areaServed: { "@type": "Country", name: ly.name.en } }]
  }));
  urls.push({ loc: url, pri: "0.8" });
  if (city) {
    const u2 = "/ly/tripoli/", t2 = "دورة PMP في طرابلس — دورات حضورية وأونلاين | Ahmed Aldeib";
    const d2 = "دورات حضورية في طرابلس إلى جانب الدورات أونلاين لشهادتي PMP وCAPM بإشراف م. أحمد الديب. للمكان والمواعيد تواصل معنا.";
    const SUM2 = "إذا كنت في طرابلس فيمكنك اختيار دورة حضورية مع م. أحمد الديب، أو التعلم أونلاين على منصة Ahmed Aldeib لشهادتي PMP وCAPM. للاستفسار عن الدورات الحضورية الحالية ومكانها وموعدها تواصل معنا عبر واتساب، وتجد معلومات الاختبار الرسمي لدى معهد PMI على موقعه.";
    if (wc(SUM2) < 40 || wc(SUM2) > 80) throw new Error("SUM2 " + wc(SUM2));
    const b2 = `<p class="lead">للمتدربين في طرابلس: دورات حضورية في المدينة، إلى جانب الدورات أونلاين على منصة Ahmed Aldeib.</p>
<div class="card sum"><b>باختصار</b><p>${esc(SUM2)}</p></div>
<h2>ما الذي يتوفر في طرابلس؟</h2>
<ul><li>دورات حضورية مع المدرب في طرابلس.</li>
<li>دورات أونلاين على المنصة لمن يفضّل التعلم عن بُعد.</li></ul>
<p>للاستفسار عن المكان والمواعيد تواصل معنا.</p>${waBtn("اسأل عن الدورات الحضورية في طرابلس")}
<h2>البرامج</h2>
${progCards()}
<h2>أسئلة شائعة</h2>
<div class="card"><h3>هل يلزمني الحضور في طرابلس؟</h3><p>تتوفر لدينا دورات حضورية ودورات أونلاين، فتختار ما يناسبك. للاستفسار عن الدورات الحضورية الحالية في طرابلس تواصل معنا عبر واتساب.</p></div>
<div class="card"><h3>أين أجد معلومات الاختبار الرسمي؟</h3><p>على موقع PMI: <a href="${PMI.pmp}" rel="noopener" style="color:#F0CC7A">PMP</a> و<a href="${PMI.capm}" rel="noopener" style="color:#F0CC7A">CAPM</a>.</p></div>
<h2>الخلاصة</h2><p>في طرابلس تتوفر دورات حضورية وأخرى أونلاين، ويمكنك اختيار ما يناسبك والتواصل معنا لمعرفة التفاصيل.</p>
<p>صفحة أعم: <a href="/ly/" style="color:#F0CC7A">التدريب في ليبيا</a>.</p>`;
    write("ly/tripoli", page({ url: u2, title: t2, desc: d2, body: b2, h1: "دورة PMP في طرابلس", image: "/assets/logo-256.jpg", locale: ly.locale,
      crumbs: [["الرئيسية", "/"], ["ليبيا", url], ["طرابلس", u2]],
      ld: [{ "@type": "WebPage", "@id": ORIGIN + u2, url: ORIGIN + u2, name: t2, description: d2, inLanguage: ly.locale, isPartOf: { "@id": IDS.site }, about: { "@id": ORIGIN + u2 + "#service" } },
        { "@type": "Service", "@id": ORIGIN + u2 + "#service", name: "دورات تدريب إدارة المشاريع الحضورية في طرابلس", serviceType: "Project management training", provider: { "@id": IDS.org }, areaServed: { "@type": "City", name: city.name.en, containedInPlace: { "@type": "Country", name: ly.name.en } } }]
    }));
    urls.push({ loc: u2, pri: "0.7" });
  }
}

fs.writeFileSync(path.join(ROOT, "llms.txt"), [
  "# Ahmed Aldeib",
  "> منصة تعليمية عربية لتأهيل محترفي إدارة المشاريع (PMP وCAPM وغيرها) بإشراف م. أحمد الديب، أونلاين مع دورات حضورية في طرابلس، ليبيا. Arabic project management training platform (PMI certifications).",
  "",
  "## الصفحات الرئيسية",
  ...urls.map((u) => "- " + ORIGIN + u.loc),
  "",
  "## ملاحظات",
  "- المصدر الرسمي لشروط الشهادات واختباراتها هو موقع PMI: https://www.pmi.org",
  "- شهادة الإتمام الصادرة من المنصة ليست شهادة PMI.",
  "- آخر تحديث: " + today,
  ""
].join("\n"));
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}${u.loc}</loc><lastmod>${today}</lastmod><priority>${u.pri}</priority></url>`).join("\n")}\n</urlset>\n`);
console.log("generated:", urls.map((u) => u.loc).join(" "));
