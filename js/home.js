/* الصفحة العامة: الأيقونات، الرسوم، الترويسة والتذييل، أقسام الرئيسية والصفحات التعريفية.
   يعتمد على window.LMS الذي يوفّره app.js (الحالة والمسارات القديمة للدورات). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const CFG = window.SITE_CFG;
  let lang = (function () { try { return localStorage.getItem("pmlms.lang") || (window.SITESET ? window.SITESET.defaultLang() : "ar"); } catch (e) { return "ar"; } })();
  const b = (ar, en) => (lang === "ar" ? ar : en);
  const L = (o) => (o ? o[lang] || o.ar : "");
  const dir = () => (lang === "ar" ? "rtl" : "ltr");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- الأيقونات ---------- */
  const ICONS = {
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5V4.5M9 7h7M9 11h5"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
    calc: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M8 6h8M8 11h2M12 11h2M8 15h2M12 15h2M8 18h2M12 18h4"/>',
    newspaper: '<path d="M4 5h13v14H6a2 2 0 01-2-2z"/><path d="M17 9h3v8a2 2 0 01-2 2h-1"/><path d="M7 8h7v3H7zM7 14h7M7 16.5h5"/>',
    template: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M9 8v13M12 12h5M12 16h5"/>',
    dictionary: '<path d="M5 5a2 2 0 012-2h12v15H7a2 2 0 00-2 2z"/><path d="M5 20a2 2 0 002 1h12v-3"/><path d="M9 14l3-7 3 7M10.2 11.5h3.6"/>',
    examcheck: '<path d="M14 3H6a1 1 0 00-1 1v16a1 1 0 001 1h6"/><path d="M14 3l4 4v4M14 3v4h4M8 9h4M8 13h4"/><circle cx="17" cy="17" r="4.5"/><path d="M15 17l1.5 1.5 2.6-2.8"/>',
    clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    loop: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4.5h-4.5"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16l4-5 3 3 5-7"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c3 0 4.5 2 4.5 5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    building: '<path d="M4 21V7l8-4 8 4v14"/><path d="M9 21v-6h6v6M8 10h2M14 10h2"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14"/><path d="M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18"/>',
    file: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M10 18h4"/>',
    wa: '<path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3z"/><path d="M8.8 8.6c.3 2.9 2.7 5.3 5.6 5.6l1.1-1.2-2-1-.8.8c-.8-.4-1.5-1.1-1.9-1.9l.8-.8-1-2z"/>',
    in: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
    fb: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
    ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/>',
    tt: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.3 2.6 2 4.2 5 4.5"/>',
    yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.5v5l4.5-2.5z"/>',
    dots: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    userplus: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M4 20h16"/>',
    printer: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'
  };
  const ic = (n, s = 22, cls = "") => `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[n] || ""}</svg>`;
  window.ic = ic;
  /* القسم الذي بلا فصول يُعرف من عنوانه؛ القسم ذو الفصول يُعرف من ترتيبه */
  window.isIntroUnit = (t) => /(المقدمة|introduction)/i.test(t || "");
  window.isSectionTitle = (t) => /^\s*(القسم|section)(?=\s|:|\d|$)/i.test(t || "");

  /* ---------- رسوم احترافية بالهوية اللونية ---------- */
  const NAVY = "#142B4A", BLUE = "#176B87", GOLD = "#D5A64A";
  function heroArt() {
    let grid = ""; for (let x = 50; x < 600; x += 50) grid += `<path d="M${x} 0V480"/>`;
    const rows = [[96, 0, 190, BLUE], [128, 40, 150, BLUE], [160, 90, 170, GOLD], [192, 150, 120, GOLD]];
    return `<svg viewBox="0 0 600 480" role="img" aria-label="${b("لوحة جدول مشروع ورافعة بناء ترمز إلى إدارة المشاريع", "Project schedule panel and a construction crane representing project management")}">
      <rect width="600" height="480" rx="22" fill="${NAVY}"/>
      <g stroke="#fff" stroke-opacity=".06">${grid}</g>
      <g fill="#1d3d66"><rect x="30" y="330" width="62" height="150"/><rect x="100" y="372" width="52" height="108"/><rect x="160" y="300" width="74" height="180"/><rect x="244" y="350" width="56" height="130"/><rect x="310" y="318" width="84" height="162"/></g>
      <g fill="#fff" fill-opacity=".18"><rect x="44" y="346" width="10" height="10"/><rect x="64" y="346" width="10" height="10"/><rect x="44" y="370" width="10" height="10"/><rect x="176" y="318" width="10" height="10"/><rect x="198" y="318" width="10" height="10"/><rect x="176" y="344" width="10" height="10"/><rect x="326" y="338" width="10" height="10"/><rect x="350" y="338" width="10" height="10"/></g>
      <g fill="${GOLD}"><rect x="486" y="70" width="12" height="410"/><rect x="380" y="70" width="190" height="9"/><rect x="498" y="52" width="9" height="18"/><rect x="540" y="79" width="26" height="22" rx="3"/></g>
      <path d="M498 52L380 70M498 52l70 27" stroke="${GOLD}" stroke-width="2" fill="none"/>
      <path d="M410 79V150" stroke="${GOLD}" stroke-width="2"/><rect x="398" y="150" width="24" height="16" rx="2" fill="${GOLD}"/>
      <rect x="40" y="44" width="340" height="196" rx="14" fill="#fff"/>
      <g fill="#E4EAF1"><circle cx="62" cy="66" r="4"/><circle cx="76" cy="66" r="4"/><circle cx="90" cy="66" r="4"/></g>
      <g stroke="#EEF2F6">${[150, 200, 250, 300, 350].map((x) => `<path d="M${x} 80V228"/>`).join("")}</g>
      ${rows.map(([y, x, w, c]) => `<rect x="62" y="${y}" width="58" height="8" rx="4" fill="#D5DDE7"/><rect x="${140 + x}" y="${y - 4}" width="${w}" height="16" rx="6" fill="${c}"/>`).join("")}
      <path d="M338 236l12-12 12 12-12 12z" fill="${GOLD}" transform="translate(-8 -34)"/>
      <rect x="40" y="262" width="150" height="122" rx="14" fill="#fff"/>
      <circle cx="88" cy="323" r="30" fill="none" stroke="#E4EAF1" stroke-width="10"/>
      <circle cx="88" cy="323" r="30" fill="none" stroke="${BLUE}" stroke-width="10" stroke-linecap="round" stroke-dasharray="132 188" transform="rotate(-90 88 323)"/>
      <rect x="132" y="304" width="44" height="7" rx="3.5" fill="#D5DDE7"/><rect x="132" y="322" width="32" height="7" rx="3.5" fill="#E4EAF1"/><rect x="132" y="340" width="40" height="7" rx="3.5" fill="#E4EAF1"/>
    </svg>`;
  }
  function progArt(k) {
    const bg = { roadmap: NAVY, steps: BLUE, shield: NAVY, cycle: BLUE, crane: NAVY, hub: BLUE }[k] || NAVY;
    const m = {
      roadmap: `<path d="M20 124C80 124 70 62 130 72S200 132 250 62 292 42 300 40" fill="none" stroke="${GOLD}" stroke-width="4" stroke-linecap="round"/><g fill="#fff"><circle cx="20" cy="124" r="7"/><circle cx="130" cy="72" r="7"/><circle cx="250" cy="62" r="7"/></g><path d="M300 40V12l22 8-22 8" fill="${GOLD}" stroke="${GOLD}" stroke-width="3" stroke-linejoin="round"/>`,
      steps: `<g fill="#fff" fill-opacity=".92"><rect x="40" y="112" width="52" height="38" rx="4"/><rect x="96" y="86" width="52" height="64" rx="4"/><rect x="152" y="60" width="52" height="90" rx="4"/><rect x="208" y="34" width="52" height="116" rx="4"/></g><circle cx="234" cy="20" r="9" fill="${GOLD}"/>`,
      shield: `<path d="M160 22l52 19v40c0 28-21 48-52 58-31-10-52-30-52-58V41z" fill="${BLUE}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><rect x="157" y="56" width="6" height="32" rx="3" fill="${GOLD}"/><circle cx="160" cy="102" r="4.5" fill="${GOLD}"/><g fill="#fff">${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${244 + c * 20}" y="${50 + r * 20}" width="16" height="16" rx="3" fill-opacity="${0.18 + ((r + c) % 3) * 0.22}"/>`).join("")).join("")}</g>`,
      cycle: `<circle cx="160" cy="80" r="44" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="150 130" stroke-linecap="round"/><path d="M204 80l-8-12 18 2z" fill="#fff"/><circle cx="160" cy="80" r="11" fill="${GOLD}"/><g fill="${GOLD}"><circle cx="160" cy="36" r="6"/><circle cx="198" cy="102" r="6"/><circle cx="122" cy="102" r="6"/></g>`,
      crane: `<g fill="#1d3d66"><rect x="30" y="96" width="60" height="64"/><rect x="100" y="116" width="50" height="44"/><rect x="170" y="84" width="64" height="76"/></g><g fill="${GOLD}"><rect x="256" y="14" width="8" height="146"/><rect x="150" y="14" width="150" height="6"/><rect x="264" y="4" width="6" height="10"/></g><path d="M264 4L150 14M264 4l36 10M182 20v48" stroke="${GOLD}" stroke-width="2" fill="none"/><rect x="174" y="68" width="16" height="12" rx="2" fill="${GOLD}"/><rect x="180" y="100" width="40" height="8" fill="#fff" fill-opacity=".25"/>`,
      hub: `<g stroke="#fff" stroke-opacity=".6" stroke-width="2"><path d="M160 80L70 40M160 80L250 40M160 80L60 118M160 80L260 118M160 80V20"/></g><circle cx="160" cy="80" r="18" fill="${GOLD}"/><g fill="#fff"><circle cx="70" cy="40" r="10"/><circle cx="250" cy="40" r="10"/><circle cx="60" cy="118" r="10"/><circle cx="260" cy="118" r="10"/><circle cx="160" cy="20" r="10"/></g>`
    }[k] || "";
    return `<svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="320" height="160" fill="${bg}"/><g stroke="#fff" stroke-opacity=".07">${[40, 80, 120, 160, 200, 240, 280].map((x) => `<path d="M${x} 0V160"/>`).join("")}</g>${m}</svg>`;
  }

  /* ---------- الميتا ---------- */
  function setMeta(title, desc) {
    document.title = title ? title + " | " + CFG.brand : CFG.brand + " | " + b("تعلّم إدارة المشاريع", "Project Management Learning Platform");
    const set = (sel, v) => { const e = $(sel); if (e) e.setAttribute("content", v); };
    if (desc) { set('meta[name="description"]', desc); set('meta[property="og:description"]', desc); }
    set('meta[property="og:title"]', document.title);
    set('meta[property="og:locale"]', lang === "ar" ? "ar_AR" : "en_US");
  }
  function faqLd(on) {
    let s = $("#ld-faq"); if (!on) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement("script"); s.type = "application/ld+json"; s.id = "ld-faq"; document.head.appendChild(s); }
    s.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", inLanguage: lang, mainEntity: window.FAQS.map((f) => ({ "@type": "Question", name: L(f.q), acceptedAnswer: { "@type": "Answer", text: L(f.a) } })) });
  }

  /* ---------- بحث ---------- */
  const norm = (s) => String(s || "").toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  function searchIndex() {
    const items = [];
    window.PROGRAMS.forEach((p) => items.push({ type: "program", icon: "award", title: p.code + " · " + L(p.name), sub: b("برنامج تدريبي", "Training program"), href: "#/program/" + p.id, hay: norm([p.code, p.name.ar, p.name.en, p.desc.ar, p.desc.en].join(" ")) }));
    window.COURSES.forEach((c) => c.lessons.forEach((l, i) => items.push({ type: "lesson", icon: "play", title: l.title, sub: c.title, href: "#/lesson/" + c.id + "/" + l.idx, hay: norm(l.title + " " + c.title) })));
    window.KCATS.forEach((k) => items.push({ type: "cat", icon: k.icon, title: L(k.t), sub: b("مركز المعرفة", "Knowledge Center"), href: k.href || "#/knowledge/" + k.slug, hay: norm(k.t.ar + " " + k.t.en) }));
    return items;
  }
  function runSearch(q) {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return searchIndex().filter((it) => terms.every((t) => it.hay.includes(t)));
  }

  /* ---------- مواقع التواصل ---------- */
  const SOC = { whatsapp: ["wa", "WhatsApp"], linkedin: ["in", "LinkedIn"], facebook: ["fb", "Facebook"], instagram: ["ig", "Instagram"], tiktok: ["tt", "TikTok"], youtube: ["yt", "YouTube"] };
  const socIcons = (cls) => socList().map(([k, v]) => `<a class="soc-a ${cls}" data-n="${k}" href="${esc(v)}" rel="noopener noreferrer" target="_blank" aria-label="${SOC[k][1]}" title="${SOC[k][1]}">${ic(SOC[k][0], 18)}</a>`).join("");
  const socList = () => Object.entries(CFG.social).filter(([k, v]) => v && SOC[k]);

  /* ---------- الترويسة والتذييل ---------- */
  const pmeta = (p) => ({ track: p.track || (PMETA[p.id] || {}).track || "core", level: p.level || (PMETA[p.id] || {}).level || "entry" });
  const PMETA = { pmp: { track: "core", level: "pro" }, capm: { track: "core", level: "entry" }, rmp: { track: "risk", level: "spec" }, acp: { track: "agile", level: "spec" }, pmicp: { track: "construction", level: "spec" }, pmocp: { track: "pmo", level: "spec" } };
  const TRACKS = () => [
    { id: "core", icon: "clipboard", t: b("إدارة المشاريع", "Project Management") },
    { id: "risk", icon: "shield", t: b("إدارة المخاطر", "Risk Management") },
    { id: "agile", icon: "loop", t: b("الإدارة الرشيقة", "Agile") },
    { id: "construction", icon: "building", t: b("الإنشاءات", "Construction") },
    { id: "pmo", icon: "layers", t: b("مكاتب المشاريع", "PMO") }
  ];
  const LEVEL = (k) => ({ entry: b("تمهيدي", "Foundation"), pro: b("احترافي", "Professional"), spec: b("تخصصي", "Specialist") }[k]);
  const waLink = () => (CFG.social && CFG.social.whatsapp) || "";
  const progAccess = (p) => !p.soon && p.courses.length > 0 && (!window.CLOUD || !window.CLOUD.enabled || (!!window.CLOUD.user && !!window.CLOUD.access && p.courses.every((id) => window.CLOUD.hasAccess(id))));
  const waBtn = (label, cls, pid) => `<a class="btn btn-gold ${cls}" href="${esc(waLink())}"${pid ? ` data-subreq="${esc(pid)}"` : ""} target="_blank" rel="noopener noreferrer">${ic("wa", 18)} ${label}</a>`;
  /* شارة «قريبًا» فقط (بطلب المالك): لا تغيّر الإتاحة ولا الوصول للمحتوى */
  const SOON_BADGE = ["capm", "pmp"];
  const soonBadge = (p) => !!p.soon || SOON_BADGE.includes(p.id);
  const progAct = (p, cls) => (p.soon ? waBtn(b("أبدِ اهتمامك", "Register interest"), cls, p.id) : !progAccess(p) && p.regOpen === false ? `<span class="btn btn-line ${cls} is-soon" aria-disabled="true">${b("التسجيل مغلق", "Registration closed")}</span>` : progAccess(p) ? `<a class="btn btn-gold ${cls}" href="#/course/${p.courses[0]}">${b("ابدأ الدورة", "Start the course")} ${arrow()}</a>` : waBtn(soonBadge(p) ? b("سجّل اهتمامك", "Register your interest") : b("اشترك الآن", "Subscribe now"), cls, p.id));
  const unitBody = (c) => {
    const ok = !!(window.CLOUD && window.CLOUD.user && window.CLOUD.access && window.CLOUD.hasAccess(c.id)), N = (n) => window.LMS.N(n);
    if (!ok) return `<div class="cur-b" lang="${lang}" dir="${dir()}">${(() => { const gs = c.lessons.filter((l) => l.group), top = c.lessons.filter((l) => l.lvl === 0), heads = gs.length >= 2 ? gs : top.slice(0, 5); return `<ul class="outline-pub">${heads.map((l) => `<li>${esc(TT(l.title))}</li>`).join("")}${gs.length < 2 && top.length > 5 ? `<li class="more">…</li>` : ""}</ul>`; })()}<p class="lock-note">${ic("lock", 16)} ${b("نعرض هنا العناوين الرئيسية فقط. المنهج التفصيلي والدروس والاختبارات للمشتركين.", "Main headings only. The detailed curriculum, lessons and quizzes are for subscribers.")}</p></div>`;
    return `<div class="cur-b" lang="${lang}" dir="${dir()}"><p dir="auto">${esc(c.summary)}</p><ol class="outline">${c.lessons.map((l) => { const cls = l.group ? "grp" : l.lvl === 1 ? "sub" : ""; const meta = l.group ? "" : `<small>${l.type === "file" ? (l.pages ? N(l.pages) + b(" صفحة", " pages") : b("ملف", "File")) : DUR.text(l, b("دقيقة", "min"))}</small>`; return ok ? `<li class="${cls}"><a href="#/lesson/${c.id}/${l.idx}">${esc(TT(l.title))}${meta}</a></li>` : `<li class="${cls}"><span>${esc(TT(l.title))}${meta}</span></li>`; }).join("")}${ok && c.quiz.length ? `<li><a href="#/quiz/${c.id}">${b("الاختبار النهائي", "Final quiz")}<small>${c.quiz.length} ${b("أسئلة", "questions")}</small></a></li>` : ""}</ol>${ok ? "" : `<p class="lock-note">${ic("lock", 16)} ${b("عناوين المنهج مفتوحة للجميع، أما محتوى الدروس والاختبارات فللمشتركين فقط.", "Curriculum headings are public; lesson content and quizzes are for subscribers only.")}</p>`}</div>`;
  };
  const availProgs = () => window.PROGRAMS.filter((p) => !p.soon);
  const progCourses = (p) => p.courses.map((id) => window.LMS.course(id)).filter(Boolean);
  const progLessons = (p) => progCourses(p).reduce((a, c) => a + c.lessons.filter((l) => !l.group).length, 0);
  /* أرقام محتوى الدورة والمساعد الذكي على صفحتها (تظهر للزائر) */
  const progContent = (p) => `${window.DASH ? window.DASH.courseStats(p, { zeros: false, en: lang !== "ar" }) : ""}${p.aiTutor ? `<div class="pd-ai"><img src="assets/ai-assistant.webp" alt="" width="44" height="44" decoding="async"><div><b>${b("مساعد ذكي للدورة", "AI course assistant")}</b><small><bdi>${esc(p.aiTutor)}</bdi> · ${b("يجيب عن أسئلتك من مادة الدورة، للمشتركين.", "Answers your questions from the course material, for subscribers.")}</small></div></div>` : ""}`;
  const progQuestions = (p) => progCourses(p).reduce((a, c) => a + c.quiz.length, 0);
  const progByTrack = (t) => window.PROGRAMS.filter((p) => pmeta(p).track === t);
  const navModel = () => [
    { r: "home", href: "#/", l: b("الرئيسية", "Home"), pos: "before" },
    { r: "institute", href: "#/institute", l: b("عن المعهد", "About PMI"), pos: "before" },
    { r: "stats", href: "#/stats", l: b("إحصائيات", "Statistics"), pos: "before" },
    { r: "about", href: "#/about", l: b("حول المنصة", "About the Platform"), pos: "before" },
    { r: "knowledge", href: "#/knowledge", l: b("مركز المعرفة", "Knowledge Center"), mega: "knowledge", dd: window.KCATS.map((c) => ({ href: c.href || "#/knowledge/" + c.slug, l: L(c.t), i: c.icon })) },
    { r: "contact", href: "#/contact", l: b("تواصل معنا", "Contact") }
  ];
  const allPrograms = () => `<div class="dd allp"><button class="allp-btn btn btn-blue sm dd-t2" type="button" aria-expanded="false" aria-haspopup="true">${ic("layers", 18)}<span>${b("كل البرامج", "All Programs")}</span>${ic("chevron", 16)}</button>
    <div class="mega allpm"><div class="am2">${[["pmp,capm", b("دورات الشهادات الأساسية", "Core certification courses"), "award"], ["rmp,acp,pmocp,pmicp", b("دورات الشهادات التخصصية", "Specialty certification courses"), "layers"]].map(([ids, h, icn]) => `<section class="am-g"><h4>${ic(icn, 16)}<span>${h}</span></h4><ul class="mega-grid">${ids.split(",").map((id) => window.PROGRAMS.find((x) => x.id === id)).filter(Boolean).map((p) => `<li><a href="#/program/${p.id}"><span class="mi mb">${p.badge ? `<img src="${esc(p.badge)}" width="44" height="44" alt="" loading="lazy">` : ic("award", 22)}</span><span class="mt"><b>${p.code}</b><small>${L(p.name)}</small></span>${p.soon ? `<em class="am-soon">${b("قريبًا", "Soon")}</em>` : ""}</a></li>`).join("")}</ul></section>`).join("")}</div>
    <a class="mega-all" href="#/programs">${b("عرض جميع البرامج", "View all programs")} ${ic("arrow", 16, "flip")}</a></div></div>`;
  const brandHtml = (cls = "") => window.SITESET ? window.SITESET.brandHtml(cls) : `<a class="brand ${cls}" href="#/" aria-label="Ahmed Aldeib"><span class="bmark"><img src="assets/logo-256.jpg?v=3" width="46" height="46" alt="" decoding="async"></span><span class="brand-name" dir="ltr">Ahmed <b>Aldeib</b></span></a>`;

  function renderShell() {
    const S = window.LMS.S, nav = navModel();
    document.documentElement.lang = lang; document.documentElement.dir = dir();
    $("#top").innerHTML = `<div class="topbar ${CFG.maintenance && CFG.maintenance.enabled ? "mtn" : ""}"><div class="topsoc" dir="ltr" aria-label="${b("حسابات التواصل", "Social accounts")}">${socIcons("sm")}</div>${CFG.maintenance && CFG.maintenance.enabled ? `<div class="mtn-bar" role="status">${ic("shield", 16)}<span>${b("الموقع تحت الصيانة", "The site is under maintenance")}</span></div>` : ""}</div><div class="wrap hdr">${brandHtml()}
      <button class="burger" id="burger" type="button" aria-label="${b("القائمة", "Menu")}" aria-expanded="false" aria-controls="menu">${ic("menu", 24)}</button>
      <div class="menu" id="menu">
        ${nav.filter((n) => n.pos === "before").map((n) => `<nav class="mainnav homenav" aria-label="${n.l}"><a href="${n.href}" data-r="${n.r}">${n.l}</a></nav>`).join("")}${allPrograms()}
        <nav class="mainnav" aria-label="${b("التنقل الرئيسي", "Main navigation")}">
          ${nav.filter((n) => n.pos !== "before").map((n) => n.dd ? `<div class="dd"><a href="${n.href}" data-r="${n.r}">${n.l}</a><button class="dd-t" type="button" aria-expanded="false" aria-label="${b("القائمة الفرعية: ", "Submenu: ")}${n.l}">${ic("chevron", 16)}</button>
            <div class="mega ${n.mega}"><ul class="mega-grid">${n.dd.map((d) => `<li><a href="${d.href}"><span class="mi">${ic(d.i, 20)}</span><span class="mt"><b>${d.l}</b>${d.s ? `<small>${d.s}</small>` : ""}</span></a></li>`).join("")}</ul>
            ${n.mega === "knowledge" ? `<a class="mega-all" href="${n.href}">${b("عرض الكل", "View all")} ${ic("arrow", 16, "flip")}</a>` : ""}</div></div>` : `<a href="${n.href}" data-r="${n.r}">${n.l}</a>`).join("")}
        </nav>
        <div class="actions">
          ${window.INSTALL ? window.INSTALL.navBtn(!!S.name) : ""}
          <button class="lang" id="lang" type="button" lang="${lang === "ar" ? "en" : "ar"}" aria-label="${b("Switch to English", "التبديل إلى العربية")}">${ic("globe", 18)}${lang === "ar" ? "EN" : "ع"}</button>
          ${window.THEME ? window.THEME.html(lang === "ar") : ""}
          ${S.name ? `${window.CLOUD && window.CLOUD.isAdmin && window.CLOUD.isAdmin() ? `<a class="btn btn-gold sm" href="#/admin" title="${b("لوحة الإدارة", "Admin")}">${ic("shield", 18)} <span class="lbl">${b("لوحة الإدارة", "Admin")}</span></a>` : ""}<a class="btn btn-glass sm" href="#/dashboard" title="${esc(S.name)}">${ic("user", 18)} <span class="uname">${esc(S.name)}</span></a><button type="button" class="btn btn-glass sm logout-btn" id="logout" title="${b("تسجيل الخروج", "Log out")}" aria-label="${b("تسجيل الخروج", "Log out")}">${ic("arrow", 16)} <span class="lbl">${b("تسجيل الخروج", "Log out")}</span></button>` : `<a class="btn btn-gold sm auth-btn" href="#/login">${ic("user", 18)} ${b("دخول / إنشاء حساب", "Login / Sign up")}</a>`}
        </div>
      </div>
    </div><i class="prog" id="prog"></i>`;
    const soc = socIcons("");
    $("#foot").innerHTML = `<div class="wrap fgrid">
      <div class="fcol fabout">${brandHtml("light")}<p>${window.SITESET ? window.SITESET.tagline() : b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع.", "A learning platform specialized in preparing and qualifying project management professionals.")}</p>${atpOn() ? atpLink(atpImg(104, "ft")) : ""}${soc ? `<div class="soc fsoc" aria-label="${b("تابعنا", "Follow us")}">${soc}</div>` : ""}</div>
      <nav class="fcol" aria-label="${b("روابط الموقع", "Site links")}"><h2>${b("التنقل", "Navigation")}</h2>${["#/|" + b("الرئيسية", "Home"), "#/institute|" + b("عن المعهد", "About PMI"), "#/stats|" + b("إحصائيات", "Statistics"), "#/about|" + b("حول المنصة", "About the Platform"), "#/programs|" + b("البرامج", "Programs"), "#/contact|" + b("تواصل معنا", "Contact")].map((x) => `<a href="${x.split("|")[0]}">${x.split("|")[1]}</a>`).join("")}${window.INSTALL ? window.INSTALL.footLink() : ""}</nav>
      <nav class="fcol" aria-label="${b("البرامج التدريبية", "Training programs")}"><h2>${b("البرامج التدريبية", "Training Programs")}</h2>${window.PROGRAMS.map((p) => `<a href="#/program/${p.id}">${p.code}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("مركز المعرفة", "Knowledge center")}"><h2>${b("مركز المعرفة", "Knowledge Center")}</h2>${window.KCATS.map((c) => `<a href="${c.href || "#/knowledge/" + c.slug}">${L(c.t)}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("السياسات", "Legal")}"><h2>${b("السياسات", "Legal")}</h2><a href="#/privacy">${b("سياسة الخصوصية", "Privacy Policy")}</a><a href="#/terms">${b("شروط الاستخدام", "Terms of Use")}</a></nav>
    </div>
    <div class="fline"><div class="wrap fcopy"><span class="fcr">${window.SITESET ? window.SITESET.footerText() : b("جميع الحقوق محفوظة © 2026 | تطوير وتصميم: م. أحمد الديب", "All rights reserved © 2026 | Developed & designed by Eng. Ahmed Aldeib")}</span><button type="button" class="ftop" id="ftop" aria-label="${b("العودة إلى أعلى الصفحة", "Back to top")}">${ic("arrow", 18)}<span>${b("إلى الأعلى", "Back to top")}</span></button></div></div>`;
    /* زر واتساب العائم للزوار فقط؛ يختفي بعد تسجيل الدخول */
    if (CFG.social.whatsapp && !(window.CLOUD && window.CLOUD.user)) $("#foot").insertAdjacentHTML("beforeend", `<a class="wa-float" href="${esc(CFG.social.whatsapp)}" rel="noopener noreferrer" target="_blank" aria-label="${b("تواصل عبر واتساب", "Chat on WhatsApp")}">${ic("wa", 28)}</a>`);
    bindShell();
  }

  function closeAll() {
    document.querySelectorAll(".dd.open").forEach((d) => { d.classList.remove("open"); const t = $(".dd-t, .dd-t2", d); if (t) t.setAttribute("aria-expanded", "false"); });
  }
  function bindShell() {
    const menu = $("#menu"), burger = $("#burger");
    burger.onclick = () => { const o = menu.classList.toggle("open"); burger.setAttribute("aria-expanded", o); burger.innerHTML = ic(o ? "close" : "menu", 24); document.body.classList.toggle("noscroll", o); };
    document.querySelectorAll(".dd-t").forEach((t) => t.onclick = (e) => { e.stopPropagation(); const d = t.parentElement, o = !d.classList.contains("open"); closeAll(); d.classList.toggle("open", o); t.setAttribute("aria-expanded", o); });
    const ab = $(".allp-btn"); ab.onclick = (e) => { e.stopPropagation(); const d = ab.parentElement, o = !d.classList.contains("open"); closeAll(); d.classList.toggle("open", o); ab.setAttribute("aria-expanded", o); };
    document.querySelectorAll(".am-tab").forEach((t) => {
      const on = () => { document.querySelectorAll(".am-tab").forEach((x) => x.classList.toggle("on", x === t)); document.querySelectorAll(".am-p").forEach((p) => p.classList.toggle("on", p.dataset.p === t.dataset.track)); };
      t.addEventListener("mouseenter", on); t.addEventListener("focus", on); t.addEventListener("click", on);
    });
    const lo = $("#logout"); if (lo) lo.onclick = () => window.LMS.logout();
    if (window.THEME) window.THEME.bind();
    if (window.AVATAR) window.AVATAR.paint();
    const ft = $("#ftop"); if (ft) ft.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
    $("#lang").onclick = () => { lang = lang === "ar" ? "en" : "ar"; try { localStorage.setItem("pmlms.lang", lang); } catch (e) {} renderShell(); window.LMS.route(); };
  }
  document.addEventListener("click", (e) => { if (!e.target.closest(".dd")) closeAll(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeAll(); const m = $("#menu"); if (m && m.classList.contains("open")) { $("#burger").click(); $("#burger").focus(); } } });
  /* حالة الترويسة وشريط التقدم وبارالاكس الهيرو */
  let tick = false;
  window.addEventListener("scroll", () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      const y = window.scrollY, h = document.documentElement;
      const top = $("#top"); if (top) top.classList.toggle("scrolled", y > 8);
      const p = $("#prog"); if (p) p.style.transform = "scaleX(" + (y / Math.max(1, h.scrollHeight - h.clientHeight)) + ")";
      const img = $(".hero2-img"); if (img && y < 900 && window.innerWidth > 900 && !matchMedia("(prefers-reduced-motion: reduce)").matches) img.style.transform = "translate3d(0," + y * 0.12 + "px,0) scale(1.06)";
      tick = false;
    });
  }, { passive: true });

  function setActive(route) {
    const map = { program: "", programs: "", search: "", exams: "knowledge", blog: "knowledge", "": "home" };
    const r = route in map ? map[route] : route;
    document.querySelectorAll(".mainnav [data-r]").forEach((a) => { const on = a.dataset.r === r; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    closeAll();
    const m = $("#menu"); if (m && m.classList.contains("open")) $("#burger").click();
  }

  /* ---------- مكوّنات مشتركة ---------- */
  const arrow = () => ic("arrow", 18, "flip");
  const secHead = (eyebrow, title, lead) => `<header class="sec-h rv"><p class="eyebrow">${eyebrow}</p><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ""}</header>`;
  function articleCard(a) {
    const cat = window.KCATS.find((c) => c.slug === a.category);
    const date = a.date ? new Date(a.date).toLocaleDateString(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "long", day: "numeric" }) : "";
    return `<article class="acard rv">${a.image ? `<img src="${esc(a.image)}" alt="${esc(L(a.title))}" loading="lazy" width="400" height="220">` : `<div class="acard-ph">${ic("file", 32)}</div>`}
      <div class="acard-b">${cat ? `<span class="code">${L(cat.t)}</span>` : ""}<h3>${esc(L(a.title))}</h3><p>${esc(L(a.summary))}</p><div class="meta"><time datetime="${esc(a.date || "")}">${date}</time><a class="more" href="#/blog/${esc(a.slug)}">${b("اقرأ المقال", "Read article")} ${arrow()}</a></div></div></article>`;
  }
  /* المصطلحات المهنية: عرض جذّاب بالبحث والتصنيف ومصطلح اليوم وبطاقات تتوسّع */
  const GCOL = { basics: "#1F7BFF", approach: "#7C5CFF", gov: "#0EA5A4", quality: "#16A34A", scope: "#E0701C", schedule: "#D5A64A", cost: "#C2410C", people: "#DB2777", risk: "#DC2626", agile: "#0891B2" };
  const glossaryHtml = () => {
    const G = window.GLOSSARY || [], GR = window.GLOSS_GROUPS || [], ar = lang === "ar";
    const grp = (k) => GR.find((x) => x.k === k) || { ar: "", en: "" };
    const day = Math.floor(Date.now() / 86400000), tod = G[day % G.length];
    const nm = (t) => { const A = `<span dir="rtl">${esc(t.ar)}</span>`, E = `<span dir="ltr">${esc(t.en)}</span>`; return ar ? A + ` <i class="gl-bar">|</i> ` + E : E + ` <i class="gl-bar">|</i> ` + A; };
    const card = (t, i) => {
      const def = ar ? t.da : t.de;
      return `<article class="gl-card rv" style="--gc:${GCOL[t.g] || "#1F7BFF"};--d:${(i % 6) * 0.05}s" data-g="${t.g}" data-q="${esc((t.ar + " " + t.en + " " + t.da + " " + t.de).toLowerCase())}">
        <span class="gl-chip">${esc(L(grp(t.g)))}</span>
        <h3>${nm(t)}</h3>
        <p class="gl-def">${esc(def)}</p>
        <button type="button" class="gl-more" aria-expanded="false">${b("اقرأ المزيد", "Read more")}</button>
      </article>`;
    };
    return `<section class="gl-hero"><div class="wrap">
        <div class="gl-today rv" style="--gc:${GCOL[tod.g] || "#1F7BFF"}"><span class="gl-tl">${ic("award", 16)} ${b("مصطلح اليوم", "Term of the day")}</span>
          <h2>${nm(tod)}</h2><p class="gl-tdef">${esc(ar ? tod.da : tod.de)}</p></div>
        <div class="gl-tools rv"><label class="gl-search">${ic("search", 20)}<input id="gl-q" type="search" autocomplete="off" placeholder="${b("ابحث في المصطلحات بالعربية أو الإنجليزية…", "Search terms in Arabic or English…")}" aria-label="${b("بحث", "Search")}"></label>
          <div class="gl-pills" role="group" aria-label="${b("التصنيف", "Category")}"><button type="button" class="gl-pill on" data-f="all">${b("الكل", "All")} <i>${G.length}</i></button>${GR.map((x) => `<button type="button" class="gl-pill" data-f="${x.k}" style="--gc:${GCOL[x.k]}">${esc(L(x))} <i>${G.filter((t) => t.g === x.k).length}</i></button>`).join("")}</div>
          <p class="gl-count" id="gl-count" aria-live="polite"></p></div>
        <div class="gl-grid" id="gl-grid">${G.map(card).join("")}</div>
        <div class="empty" id="gl-none" hidden>${ic("search", 34)}<h3>${b("لا توجد نتائج", "No results")}</h3><p>${b("جرّب كلمة أخرى أو اختر «الكل».", "Try another word or pick “All”.")}</p></div>
        <div class="gl-cta rv"><div><h3>${b("فهمت المصطلحات؟ حان وقت التطبيق.", "Got the terms? Now put them into practice.")}</h3><p>${b("تعلّم هذه المفاهيم ضمن دورات تحضيرية عملية للشهادات الدولية (PMP وCAPM وغيرهما) مع اختبارات محاكية وشهادة إتمام.", "Learn these concepts in practical preparation courses for international certifications (PMP, CAPM and more), with mock exams and a completion certificate.")}</p></div><a class="btn amber" href="#/programs">${b("استكشف الدورات", "Explore the courses")}</a></div>
      </div></section>`;
  };
  function bindGlossary(root) {
    const grid = $("#gl-grid", root); if (!grid) return;
    const cards = [...grid.querySelectorAll(".gl-card")], q = $("#gl-q", root), cnt = $("#gl-count", root), none = $("#gl-none", root); let f = "all";
    const norm = (s) => String(s || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
    cards.forEach((c) => (c._q = norm(c.dataset.q)));
    const run = () => {
      const t = norm(q.value.trim()); let n = 0;
      cards.forEach((c) => { const show = (f === "all" || c.dataset.g === f) && (!t || c._q.includes(t)); c.hidden = !show; if (show) { n++; c.classList.add("in"); } });
      cnt.textContent = (lang === "ar" ? "عدد المصطلحات المعروضة: " : "Terms shown: ") + n.toLocaleString("en-US"); none.hidden = n > 0;
    };
    q.addEventListener("input", run);
    root.querySelectorAll(".gl-pill").forEach((p) => p.addEventListener("click", () => { f = p.dataset.f; root.querySelectorAll(".gl-pill").forEach((x) => x.classList.toggle("on", x === p)); run(); }));
    grid.addEventListener("click", (e) => { const bt = e.target.closest(".gl-more"); if (!bt) return; const c = bt.closest(".gl-card"), o = !c.classList.contains("open"); c.classList.toggle("open", o); bt.setAttribute("aria-expanded", o); bt.textContent = o ? (lang === "ar" ? "إخفاء" : "Show less") : (lang === "ar" ? "اقرأ المزيد" : "Read more"); });
    run();
  }
  /* صفحة المقال الكاملة #/blog/<slug>: الهيكل فورًا ثم النص من قاعدة البيانات (المنشور فقط بسياسة RLS) */
  const articleShell = () => `<section class="ar-hero"><div class="ar-prog" id="ar-prog"></div><div class="wrap ar-w"><a class="ar-back" href="#/blog">${arrowBack()} ${b("المدونة", "Blog")}</a><div id="ar-head"></div></div></section><section class="sec ar-sec"><div class="wrap ar-w"><article class="ar-body" id="ar-body"><p class="ar-load">${b("جارٍ تحميل المقال…", "Loading article…")}</p></article><div id="ar-foot"></div></div></section>`;
  const arrowBack = () => ic("arrow", 16, "ar-ba");
  async function mountArticle(root, slug) {
    const head = $("#ar-head", root), body = $("#ar-body", root), foot = $("#ar-foot", root);
    const miss = () => { head.innerHTML = `<h1>${b("المقال غير متاح", "Article not available")}</h1>`; body.innerHTML = emptyState("file", b("لم نجد هذا المقال", "We couldn't find this article"), b("قد يكون غير منشور أو أن الرابط غير صحيح.", "It may be unpublished or the link is incorrect."), "#/blog", b("العودة إلى المدونة", "Back to the blog")); };
    let a = null; try { a = window.CLOUD && window.CLOUD.loadArticle ? await window.CLOUD.loadArticle(slug) : null; } catch (e) { a = null; }
    if (!a) { miss(); return; }
    const ar = lang === "ar", t = ar ? a.title_ar : a.title_en || a.title_ar, sum = ar ? a.summary_ar : a.summary_en || a.summary_ar;
    const raw = (!ar && a.body_en) || a.body_ar || "", htm = window.CLOUD.cleanHtml(raw);
    const words = String(htm).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length, mins = Math.max(1, Math.round(words / (ar ? 170 : 220)));
    const date = a.published_at ? new Date(a.published_at).toLocaleDateString(ar ? "ar-u-nu-latn" : "en-GB", { year: "numeric", month: "long", day: "numeric" }) : "";
    const cat = window.KCATS.find((c) => c.slug === a.category), who = (!ar && a.author_en) || a.author_ar || "م. أحمد الديب | Eng. Ahmed Aldeib";
    head.innerHTML = `${cat ? `<span class="ar-cat">${esc(L(cat.t))}</span>` : ""}<h1>${esc(t)}</h1>${sum ? `<p class="ar-sum">${esc(sum)}</p>` : ""}<div class="ar-meta"><span class="ar-by">${ic("user", 16)} ${esc(who)}</span>${date ? `<span>${ic("calendar", 16)} ${date}</span>` : ""}<span>${ic("play", 16)} ${b("قراءة " + mins.toLocaleString("en-US") + " دقائق", mins.toLocaleString("en-US") + " min read")}</span></div>`;
    body.innerHTML = htm || `<p>${b("لا يوجد نص لهذا المقال بعد.", "This article has no text yet.")}</p>`;
    const more = (window.ARTICLES || []).filter((x) => x.slug !== slug).slice(0, 3);
    foot.innerHTML = `<div class="ar-cta"><div><h3>${b("هل أعجبك المقال؟ ابدأ رحلتك في إدارة المشاريع", "Liked it? Start your project management journey")}</h3><p>${b("دورات تحضيرية عملية للشهادات الدولية (PMP وCAPM وغيرهما) باختبارات محاكية وشهادة إتمام.", "Practical preparation courses for international certifications (PMP, CAPM and more), with mock exams and a completion certificate.")}</p></div><a class="btn amber" href="#/programs">${b("استكشف الدورات", "Explore the courses")}</a></div>
      ${more.length ? `<h3 class="ar-more-h">${b("اقرأ أيضًا", "Keep reading")}</h3><div class="grid3">${more.map(articleCard).join("")}</div>` : ""}`;
    setMeta(t, sum || "");
    const bar = $("#ar-prog", root); if (bar) { const on = () => { const el = document.documentElement, m = el.scrollHeight - el.clientHeight; bar.style.transform = "scaleX(" + (m > 0 ? Math.min(1, window.scrollY / m) : 0) + ")"; }; window.addEventListener("scroll", on, { passive: true }); on(); }
    root.querySelectorAll(".rv").forEach((e) => e.classList.add("in"));
  }
  const emptyState = (icon, t, d, href, label) => `<div class="empty rv">${ic(icon, 34)}<h3>${t}</h3><p>${d}</p>${href ? `<a class="btn btn-line sm" href="${href}">${label}</a>` : ""}</div>`;
  const pageHead = (title, lead) => `<section class="phead"><div class="wrap"><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div></section>`;
  const trademark = () => `<p class="note">${b("PMP وCAPM وPMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP علامات تجارية مملوكة لأصحابها، وتُذكر هنا للتعريف بالبرامج فقط.", "PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are trademarks of their respective owners and are mentioned here to describe the programs only.")}</p>`;

  /* ---------- شارات الشهادات ---------- */
  const badgeImg = (p, w, cls = "") => p.badge ? `<img class="pbd ${cls}" src="${esc(p.badge)}" width="${w}" height="${w}" alt="" loading="lazy" decoding="async">` : "";

  /* ---------- شارة الشراكة ---------- */
  const atpOn = () => !!(CFG.partner && CFG.partner.enabled);
  const atpImg = (w, cls = "") => `<img class="atp-badge ${cls}" src="${esc(CFG.partner.badge)}" width="${w}" height="${Math.round(w * 0.992)}" alt="${b("شارة شريك تدريب معتمد من PMI لعام ", "PMI Authorized Training Partner badge ")}${CFG.partner.year}" loading="lazy" decoding="async">`;
  const atpLink = (img) => CFG.partner.verify ? `<a class="atp-link" href="${esc(CFG.partner.verify)}" target="_blank" rel="noopener noreferrer" title="${b("التحقق من الشارة على Credly", "Verify this badge on Credly")}" aria-label="${b("التحقق من شارة الشراكة على Credly (يفتح في نافذة جديدة)", "Verify the partner badge on Credly (opens in a new tab)")}">${img}</a>` : img;
  const atpChip = () => atpOn() ? `<div class="atp-chip">${atpLink(atpImg(68))}<span><b>${b("شريك تدريب معتمد", "Authorized Training Partner")}</b><small>${b("معهد إدارة المشاريع ", "Project Management Institute ")}<bdi dir="ltr">PMI® · ${CFG.partner.year}</bdi></small></span></div>` : "";
  const sPartner = () => atpOn() ? `<section class="partner" aria-labelledby="atp-t"><div class="wrap partner-in"><div class="pbadge porbit rv">${atpLink(atpImg(210))}${(() => { const ps = window.PROGRAMS.filter((p) => p.badge); return `<ul class="orb">${ps.map((p, i) => `<li style="--a:${Math.round((360 / ps.length) * i)}deg;--d:${(i * 0.7).toFixed(1)}s"><a href="#/program/${p.id}" aria-label="${esc(p.code)}" title="${esc(p.code)}"><img src="${esc(p.badge)}" width="64" height="64" alt="" loading="lazy" decoding="async"></a></li>`).join("")}</ul>`; })()}</div>
    <div class="ptext rv" style="--d:.1s"><p class="eyebrow">${b("الشراكة والاعتماد", "Partnership & Accreditation")}</p><h2 id="atp-t">${L(CFG.partner.name).replace("PMI®", '<bdi dir="ltr">PMI®</bdi>')}</h2>
    <p class="lead">${b("نقدّم برامجنا التدريبية بصفتنا شريك تدريب معتمدًا من معهد إدارة المشاريع لعام " + CFG.partner.year + ".", "We deliver our training programs as an authorized training partner of the Project Management Institute for " + CFG.partner.year + ".")}</p>
    <div class="btn-row"><a class="btn btn-blue" href="#/programs">${b("استكشف البرامج", "Explore programs")} ${arrow()}</a></div></div></div></section>` : "";

  /* ---------- أقسام الرئيسية ---------- */
  const sHero = () => {
    const AP = availProgs(), seen = new Set(), CC = AP.flatMap((p) => progCourses(p)).filter((c) => !seen.has(c.id) && seen.add(c.id)), lessons = CC.reduce((a, c) => a + c.lessons.filter((l) => !l.group).length, 0), qn = CC.reduce((a, c) => a + c.quiz.length, 0);
    const stat = (n, t) => `<li><b class="cnt" data-count="${n}">0</b><span>${t}</span></li>`;
    return `<section class="hero2" aria-labelledby="h-title">
      <img class="hero2-img" src="assets/hero-6.webp" alt="${esc(L(CFG.trainer.name))}" width="1706" height="922" fetchpriority="high" decoding="async">
      <div class="hero2-glow" aria-hidden="true"></div><div class="hero2-grid" aria-hidden="true"></div>
      <div class="wrap hero2-in"><div class="hero2-copy">
        <p class="badge"><span class="dot"></span>${b("منصة تعلّم إدارة المشاريع", "Project Management Learning Platform")}</p>
        <h1 id="h-title"><span class="ln">${b("مستقبلك المهني يبدأ من هنا.", "Your professional future starts here.")}</span> <span class="ln grad">${b("اصنع الفرق في عالم إدارة المشاريع.", "Make a difference in the world of project management.")}</span></h1>
        <p class="lead">${b("ارتقِ بقدراتك المهنية من خلال تجربة تعليمية متكاملة تجمع بين البرامج التدريبية المتخصصة، والتعلم التفاعلي، والتطبيق العملي، لتطوير مهاراتك والاستعداد للشهادات المهنية الدولية في إدارة المشاريع.", "Elevate your professional capabilities through an integrated learning experience that combines specialized training programs, interactive learning and hands-on practice, to develop your skills and prepare for international professional certifications in project management.")}</p>
        <p class="hero-feat-h">${b("مميزات رحلتك التعليمية:", "Your learning journey includes:")}</p><ul class="checks hero-checks">${[b("برامج تدريبية متخصصة وفق المعايير المهنية.", "Specialized training programs aligned with professional standards."), b("امتحانات محاكية تحاكي طبيعة اختبارات الشهادات المهنية.", "Mock exams that simulate the nature of professional certification exams."), b("مساعد ذكي مدعوم بالذكاء الاصطناعي لدعم رحلتك التعليمية والإجابة عن استفساراتك.", "An AI-powered smart assistant to support your learning journey and answer your questions."), b("شهادة إتمام عند استكمال متطلبات الدورة التدريبية.", "A completion certificate once you finish the course requirements.")].map((t) => `<li>${ic("check", 18)}${t}</li>`).join("")}</ul>
        <div class="btn-row"><a class="btn btn-gold lg" href="#/programs">${b("استكشف البرامج التدريبية", "Explore Training Programs")} ${arrow()}</a><a class="btn btn-ghost lg" href="#/register">${b("ابدأ رحلتك التعليمية", "Start Your Learning Journey")}</a></div>
        ${atpChip()}
        <ul class="hero-stats">${stat(window.PROGRAMS.length, b("برامج تدريبية", "Training programs"))}${stat(lessons, b("درسًا", "Lessons"))}${qn ? stat(qn, b("سؤال تقييم", "Assessment questions")) : ""}</ul>
      </div></div></section>
      <div class="marquee" aria-hidden="true"><div class="mq-track">${[0, 1].map(() => window.PROGRAMS.map((p) => `<span>${p.badge ? `<img class="mq-b" src="${esc(p.badge)}" width="34" height="34" alt="" loading="lazy">` : ""}${p.code}<i></i>${L(p.name)}</span>`).join("")).join("")}</div></div>`;
  };
  function programCard(p, i = 0) {
    const m = pmeta(p), soon = !!p.soon;
    return `<article class="pcard spot rv" data-pid="${p.id}" data-track="${m.track}" style="--d:${(i % 3) * 0.08}s"><a class="pcard-art ${p.badge ? "has-badge" : ""}" href="#/program/${p.id}" tabindex="-1" aria-hidden="true">${(p.cover ? `<img class="pcover" src="${esc(p.cover)}" alt="" loading="lazy">` : progArt(p.art))}${badgeImg(p, 150)}</a>
      <div class="pcard-b"><div class="tags"><span class="code">${p.code}</span><span class="lvl">${LEVEL(m.level)}</span>${soonBadge(p) ? `<span class="soon-tag">${b("قريبًا", "Coming soon")}</span>` : `<span class="avail-tag">${b("متاح الآن", "Available now")}</span>`}</div><h3>${L(p.name)}</h3>${lang === "ar" && p.name.en ? `<div class="pcard-en"><bdi dir="ltr" lang="en">${esc(p.name.en)}</bdi></div>` : ""}<p class="clamp">${L(p.desc)}</p>
      <ul class="pmeta">${soon ? `<li>${ic("calendar", 16)}${b("قريبًا", "Coming soon")}</li>` : `<li>${ic("play", 16)}${b(progLessons(p) + " درسًا", progLessons(p) + " lessons")}</li>${progQuestions(p) ? `<li>${ic("check", 16)}${b(progQuestions(p) + " سؤال تقييم", progQuestions(p) + " assessment questions")}</li>` : ""}`}</ul>
      ${progAct(p, "sm block")}<a class="btn btn-line sm block" href="#/program/${p.id}" aria-label="${b("عرض البرنامج", "View program")} ${p.code}">${soon ? b("التفاصيل", "Details") : b("عرض البرنامج", "View Program")} ${arrow()}</a></div></article>`;
  }
  const progGroups = () => ([["core", b("دورات الشهادات الأساسية", "Core certification courses"), b("الأساس المهني لإدارة المشاريع.", "The professional foundation of project management."), ["pmp", "capm"]], ["spec", b("دورات الشهادات التخصصية", "Specialty certification courses"), b("مسارات متخصصة في المخاطر والرشاقة والمكاتب والبناء.", "Specialized paths in risk, agile, PMO and construction."), ["rmp", "acp", "pmocp", "pmicp"]]].map(([g, h, sub, ids], gi) => `<section class="pgroup" data-grp="${g}"><header class="pg-h"><h2>${h}</h2><p>${sub}</p></header><div class="grid3" id="${gi ? "pgrid2" : "pgrid"}">${ids.map((id) => window.PROGRAMS.find((p) => p.id === id)).filter(Boolean).map(programCard).join("")}</div></section>`).join(""));
  const pillsGrp = () => `<div class="pills" role="group" aria-label="${b("تصفية البرامج", "Filter programs")}"><button type="button" class="pill on" data-f="all">${b("الكل", "All")}</button><button type="button" class="pill" data-f="core">${b("الشهادات الأساسية", "Core certifications")}</button><button type="button" class="pill" data-f="spec">${b("الشهادات التخصصية", "Specialty certifications")}</button></div>`;
  const pills = () => `<div class="pills" role="group" aria-label="${b("تصفية البرامج", "Filter programs")}"><button type="button" class="pill on" data-f="all">${b("الكل", "All")}</button>${TRACKS().map((t) => `<button type="button" class="pill" data-f="${t.id}">${t.t}</button>`).join("")}</div>`;
  const sPrograms = () => `<section class="sec dk" id="programs"><div class="wrap">${secHead(b("برامجنا التدريبية", "Our Training Programs"), b("استكشف برامجنا الأبرز", "Explore our top programs"), b("اختر البرنامج الأقرب لهدفك المهني وتعرّف على تفاصيله.", "Choose the program closest to your career goal and explore its details."))}
    ${pillsGrp()}${progGroups()}${trademark()}</div></section>`;
  const sCourses = () => {
    const AP = availProgs(), soonN = window.PROGRAMS.length - AP.length;
    return `<section class="sec"><div class="wrap">${secHead(b("قريبًا", "Coming soon"), b("دورات تنطلق قريبًا", "Courses launching soon"), b("ترقّبوا انطلاق دورتَي " + AP.map((p) => p.code.replace(/[®™]/g, "")).join(" و") + " قريبًا" + (soonN ? "، تليهما بقية البرامج تباعًا." : "."), "Look out for " + AP.map((p) => p.code.replace(/[®™]/g, "")).join(" and ") + ", launching soon" + (soonN ? "; the other programs will follow." : ".")))}
    <div class="grid3 two">${AP.map(programCard).join("")}</div></div></section>`;
  };
  const sBenefits = () => `<section class="sec"><div class="wrap">${secHead(b("لماذا تختارنا؟", "Why Choose Us?"), b("تعلّم منظّم يخدم هدفك المهني", "Structured learning that serves your career goal"))}
    <div class="bento">${window.BENEFITS.map((x, i) => `<article class="benefit spot rv" style="--d:${(i % 3) * 0.08}s"><span class="bn">0${i + 1}</span><span class="bico">${ic(x.icon, 28)}</span><h3>${L(x.t)}</h3><p>${L(x.d)}</p></article>`).join("")}</div></div></section>`;
  const sJourney = () => `<section class="sec dk journey"><div class="wrap">${secHead(b("رحلة التعلّم", "Learning Journey"), b("أربع خطوات نحو التميّز", "Four steps to excellence"), b("من التسجيل إلى التأهيل المهني، رحلة واضحة تساعدك على الاستعداد للحصول على شهادتك الدولية.", "From registration to professional preparation — a clear journey that helps you get ready for your international certification."))}
    <ol class="steps4 rv">${window.STEPS.map((x, i) => `<li><span class="sico">${ic(x.icon, 28)}<em>${i + 1}</em></span><h3>${L(x.t)}</h3><p>${L(x.d)}</p></li>`).join("")}</ol></div></section>`;
  function contactQr() {
    const url = "https://linktr.ee/Ahmed_Aldeib", t = b("تواصل مع المدرّب", "Contact the trainer");
    return `<aside class="tqr"><a class="tqr-code" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="${t}"><img src="assets/qr-contact.png" alt="${b("رمز QR لصفحة تواصل المدرب", "QR code for the trainer's contact page")}" width="492" height="492" loading="lazy" decoding="async"></a>
      <div class="tqr-t"><b>${t}</b><p>${b("امسح الرمز بكاميرا هاتفك للوصول إلى جميع وسائل التواصل: واتساب، لينكدإن، البريد، وقنوات المحتوى.", "Scan the code with your phone camera to reach every channel: WhatsApp, LinkedIn, email and content channels.")}</p>
      <a class="btn btn-gold tqr-btn" href="${url}" target="_blank" rel="noopener noreferrer">${b("فتح صفحة التواصل", "Open contact page")}</a></div></aside>`;
  }
  function credsHtml() {
    return (CFG.trainer.credentials || []).map((g) => `<div class="crg"><h5>${L(g.t)}</h5><ul class="creds">${g.items.map((c) => Array.isArray(c)
      ? `<li>${ic("check", 16)}<span dir="ltr"><b>${esc(c[0])}</b><small>${esc(c[1])}</small></span></li>`
      : `<li class="wide">${ic("award", 18)}<span><b>${L(c)}</b>${lang === "ar" && c.sub ? `<small dir="ltr">${esc(c.sub)}</small>` : ""}</span></li>`).join("")}</ul></div>`).join("");
  }
  function trainerBlock() {
    const T = CFG.trainer, nm = L(T.name);
    return `<div class="trainer"><figure class="tphoto rv" id="tphoto"><img src="${esc(T.photo)}" alt="${esc(nm)}" width="640" height="800" loading="lazy" decoding="async"><div class="tph-ph" hidden>${ic("camera", 36)}<span>${b("صورة المدرب", "Trainer photo")}</span></div></figure>
      <div class="tbody rv" style="--d:.1s"><h3>${nm}</h3><p class="tlead">${b("مهندس مدني ومدرّب متخصص في إدارة المشاريع.", "Civil engineer and specialized project management trainer.")}</p>
      <h4>${b("مجالات الخبرة", "Areas of Expertise")}</h4><ul class="areas">${T.areas.map((a) => `<li>${ic(a.icon, 18)}${L(a)}</li>`).join("")}</ul>
      <h4>${b("المؤهلات والشهادات", "Qualifications & Credentials")}</h4>
      ${credsHtml()}${contactQr()}</div></div>`;
  }

  /* ---------- صفحة «حول المنصة» ---------- */
  function aboutPage() {
    const T = CFG.trainer, nm = b("المهندس أحمد الديب", "Eng. Ahmed Aldeib");
    const vmg = [
      { k: "vision", icon: "compass", h: b("الرؤية", "Vision"), p: b("أن نكون المنصة العربية الموثوقة في تأهيل محترفي إدارة المشاريع وتطوير مهاراتهم المهنية، وأن يكون التعلّم القائم على المعايير الدولية متاحًا لكل طموح يسعى إلى التميّز في عمله ومؤسسته.", "To be the trusted Arabic-language platform for qualifying project management professionals and developing their skills, making learning based on international standards available to everyone who aims for excellence in their work and organization.") },
      { k: "mission", icon: "flag", h: b("الرسالة", "Mission"), p: b("تقديم تجربة تعليمية متكاملة تجمع بين المحتوى المنهجي المنظّم والتطبيق العملي وتحليل الحالات الواقعية والتقييم المحاكي لاختبارات الشهادات، بإشراف مدرّب معتمد ضمن منظومة PMI Authorized Training Partner، بما يحوّل المعرفة إلى أداء مهني ملموس في بيئة العمل.", "To deliver an integrated learning experience that combines structured content, hands-on practice, real-world case analysis and certification-style assessment, led by a trainer within the PMI Authorized Training Partner network, turning knowledge into tangible professional performance at work.") }
    ];
    const goals = [
      ["award", b("التأهيل للشهادات الدولية", "Certification readiness"), b("إعداد المتدربين لاجتياز الشهادات المهنية الدولية بثقة، وفق متطلبات الجهات المانحة.", "Preparing learners to pass international professional certifications with confidence, in line with the awarding bodies' requirements.")],
      ["book", b("ربط النظرية بالتطبيق", "Theory into practice"), b("ربط المعرفة النظرية بتحديات المشاريع والمؤسسات عبر الأمثلة وتحليل الحالات.", "Linking theory to the real challenges of projects and organizations through examples and case analysis.")],
      ["check", b("قياس الجاهزية", "Measuring readiness"), b("بنك أسئلة واختبارات محاكية وتتبّع لتقدّم المتدرب لمعرفة مستوى جاهزيته بدقة.", "A question bank, simulated exams and progress tracking so each learner knows exactly how ready they are.")],
      ["globe", b("المواءمة مع البيئة المحلية", "Local relevance"), b("مواءمة الممارسات الدولية مع طبيعة البيئة المؤسسية والتنفيذية في ليبيا.", "Aligning international practices with the institutional and delivery context in Libya.")],
      ["shield", b("الحوكمة وإدارة المخاطر", "Governance & risk"), b("تعزيز ثقافة الرقابة والحوكمة والامتثال وإدارة المخاطر في المشاريع.", "Strengthening a culture of control, governance, compliance and risk management in projects.")],
      ["users", b("بناء مجتمع مهني", "Professional community"), b("نشر المعرفة وبناء القدرات لدعم مؤسسات أكثر كفاءة ومشاريع أكثر انضباطًا.", "Sharing knowledge and building capability for more efficient organizations and more disciplined projects.")]
    ];
    const bio = [
      b("المهندس أحمد الديب، مهندس مدني ومتخصص في الرقابة على المشاريع وإدارة المشاريع وإدارة المخاطر والحوكمة، يمتلك اهتمامًا وخبرة مهنية في متابعة وتقييم المشاريع، ومراجعة الجوانب الفنية والتعاقدية، وتحليل الأداء، وتعزيز كفاءة الرقابة على تنفيذ المشاريع.", "Eng. Ahmed Aldeib is a civil engineer specialized in project control, project management, risk management and governance, with professional experience in monitoring and evaluating projects, reviewing technical and contractual aspects, analyzing performance and strengthening oversight of project delivery."),
      b("يرتكز اهتمامه المهني على التكامل بين الهندسة وإدارة المشاريع والرقابة المؤسسية، من خلال توظيف الممارسات والمنهجيات الدولية والأطر المهنية ومبادئ الحوكمة والامتثال، بما يسهم في تعزيز كفاءة التنفيذ وتحسين اتخاذ القرار والحد من المخاطر وتحقيق أهداف المشاريع.", "His professional focus is the integration of engineering, project management and institutional control, applying international practices, methodologies, professional frameworks and the principles of governance and compliance to improve delivery efficiency, decision-making, risk reduction and project outcomes."),
      b("يحمل مجموعة من الشهادات المهنية الدولية في إدارة المشاريع وإدارة المخاطر والمنهجيات الرشيقة وإدارة مشاريع البناء ومكاتب إدارة المشاريع، كما يعمل مدرّبًا في إدارة المشاريع ضمن منظومة PMI Authorized Training Partner (ATP).", "He holds a range of international professional certifications in project management, risk management, agile methodologies, construction project management and project management offices, and works as a project management trainer within the PMI Authorized Training Partner (ATP) network."),
      b("ويولي اهتمامًا خاصًا بتطوير المعرفة المهنية في إدارة المشاريع، والرقابة والتدقيق على المشاريع، وإدارة المخاطر، وإدارة العقود، والحوكمة، والامتثال، ومكاتب إدارة المشاريع (PMO)، مع التركيز على مواءمة الممارسات الدولية مع طبيعة البيئة المؤسسية والتنفيذية في ليبيا.", "He pays particular attention to developing professional knowledge in project management, project audit and controls, risk management, contract management, governance, compliance and project management offices (PMO), with a focus on adapting international practices to the institutional and delivery environment in Libya."),
      b("ومن خلال عمله المهني والتدريبي، يسعى إلى نشر المعرفة وتطوير القدرات المهنية وتعزيز الممارسات الفعّالة في إدارة المشاريع والرقابة عليها، بما يدعم بناء مؤسسات أكثر كفاءة، ومشاريع أكثر انضباطًا، وقرارات أكثر استنادًا إلى المعرفة والتحليل.", "Through his professional and training work he aims to spread knowledge, build professional capability and promote effective practices in project management and oversight, supporting more efficient institutions, more disciplined projects and decisions grounded in knowledge and analysis.")
    ];
    const spec = [
      ["search", "الرقابة والتدقيق على المشاريع", "Project Audit & Controls"], ["clipboard", "إدارة المشاريع", "Project Management"], ["shield", "إدارة المخاطر", "Risk Management"],
      ["building", "إدارة مشاريع البناء", "Construction Project Management"], ["scale", "الحوكمة المؤسسية", "Corporate Governance"], ["layers", "مكاتب إدارة المشاريع", "Project Management Offices (PMO)"],
      ["book", "إدارة العقود", "Contract Management"], ["check", "الامتثال", "Compliance"], ["users", "التدريب والتطوير المهني", "Professional Training & Development"]
    ];
    const progs = [
      [b("دورات الشهادات الأساسية", "Core certification courses"), "award", [["PMP®", b("دورة محترف إدارة المشاريع", "Project Management Professional"), "pmp", b("إدارة المشاريع", "Project Management")], ["CAPM®", b("دورة مساعد معتمد في إدارة المشاريع", "Certified Associate in Project Management"), "capm", b("إدارة المشاريع", "Project Management")]]],
      [b("دورات الشهادات التخصصية", "Specialty certification courses"), "layers", [["PMI-RMP®", b("دورة محترف إدارة المخاطر", "Risk Management Professional"), "rmp", b("إدارة المخاطر", "Risk Management")], ["PMI-ACP®", b("دورة محترف الممارسات الرشيقة", "Agile Certified Practitioner"), "acp", b("إدارة المشاريع الرشيقة", "Agile Project Management")], ["PMI-PMOCP™", b("دورة محترف إدارة مكاتب المشاريع", "PMO Certified Professional"), "pmocp", b("مكاتب إدارة المشاريع", "Project Management Offices")], ["PMI-CP™", b("دورة محترف إدارة مشاريع البناء", "Construction Professional"), "pmicp", b("إدارة مشاريع البناء", "Construction Project Management")]]]
    ];
   return pageHead(b("حول المنصة", "About the Platform"), b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع.", "A learning platform specialized in preparing and qualifying project management professionals."))
      + `<section class="sec ab-vmg"><div class="wrap">
        ${secHead(b("من نحن وماذا نقدّم", "Who we are and what we offer"), b("الرؤية والرسالة والأهداف", "Vision, Mission & Goals"))}
        <div class="ab-vm">${vmg.map((x, i) => `<article class="ab-card ab-${x.k} rv" style="--d:${i * 0.1}s"><span class="ab-ic">${ic(x.icon, 28)}</span><h3>${x.h}</h3><p>${x.p}</p></article>`).join("")}</div>
        <div class="ab-gh rv"><span class="ab-ic sm">${ic("target", 22)}</span><h3>${b("الأهداف", "Goals")}</h3></div>
        <ol class="ab-goals">${goals.map((g, i) => `<li class="rv" style="--d:${(i % 3) * 0.08}s"><span class="ab-n">${i + 1}</span><span class="ab-gi">${ic(g[0], 22)}</span><div><h4>${g[1]}</h4><p>${g[2]}</p></div></li>`).join("")}</ol>
      </div></section>`
      + `<section class="sec dk ab-trainer"><div class="wrap">
        ${secHead(b("عن المدرّب", "About the Trainer"), nm, b("مهندس مدني | متخصص في الرقابة على المشاريع وإدارة المشاريع والمخاطر | مدرّب مهني", "Civil Engineer | Project Control, Project & Risk Management Specialist | Professional Trainer"))}
        <div class="trainer"><figure class="tphoto rv" id="tphoto"><img src="${esc(T.photo)}" alt="${esc(nm)}" width="640" height="800" loading="lazy" decoding="async"><div class="tph-ph" hidden>${ic("camera", 36)}<span>${b("صورة المدرب", "Trainer photo")}</span></div></figure>
          <div class="tbody ab-bio rv" style="--d:.1s"><p class="ab-lead">${bio[0]}</p>
            <div class="ab-bgrid">${[["compass", b("التركيز المهني", "Professional Focus"), bio[1]], ["award", b("الشهادات والتدريب", "Credentials & Training"), bio[2]], ["target", b("مجالات الاهتمام", "Areas of Interest"), bio[3]]].map(([icn, h, t]) => `<article class="ab-bc"><span class="ab-bci">${ic(icn, 22)}</span><div><h4>${h}</h4><p>${t}</p></div></article>`).join("")}</div>
            <blockquote class="ab-bq">${bio[4]}</blockquote>
            <span class="ab-atp">${ic("award", 18)} ${b("مدرّب ضمن منظومة PMI Authorized Training Partner (ATP)", "Trainer within the PMI Authorized Training Partner (ATP) network")}</span>${contactQr()}</div></div>
        <h3 class="ab-h3 rv">${b("المؤهلات والشهادات", "Qualifications & Credentials")}</h3>
        <div class="ab-creds rv">${credsHtml()}</div>
        <h3 class="ab-h3 rv">${b("مجالات التخصص", "Areas of Specialization")}</h3>
        <ul class="ab-spec">${spec.map((x, i) => `<li class="rv" style="--d:${(i % 3) * 0.07}s"><span class="ab-gi">${ic(x[0], 20)}</span><span><b>${b(x[1], x[2])}</b>${lang === "ar" ? `<small dir="ltr">${x[2]}</small>` : ""}</span></li>`).join("")}</ul>
        <h3 class="ab-h3 rv">${b("البرامج التدريبية", "Training Programs")}</h3>
        <p class="ab-pl rv">${b("أقدّم برامج تدريبية متخصصة في إدارة المشاريع والتطوير المهني، تستند إلى المعايير والمنهجيات المهنية الدولية، مع التركيز على التطبيق العملي وتحليل الحالات الواقعية وربط المعرفة النظرية بالتحديات التي تواجه المشاريع والمؤسسات.", "I deliver specialized training programs in project management and professional development, based on international professional standards and methodologies, with a focus on practical application, real-world case analysis and linking theory to the challenges projects and organizations face.")}</p>
        <div class="ab-progs">${progs.map(([g, icn, items], i) => `<section class="ab-pg rv" style="--d:${i * 0.1}s"><h4>${ic(icn, 18)}<span>${g}</span></h4><div class="ab-pl2">${items.map(([c, n, id, dom]) => `<a href="#/program/${id}"><b dir="ltr">${c}</b><span>${n}<small>${dom}</small></span>${arrow()}</a>`).join("")}</div></section>`).join("")}</div>
        <p class="ab-note rv">${b("تُصمَّم البرامج التدريبية لتطوير المعرفة وتعزيز المهارات التطبيقية وتهيئة المشاركين للحصول على الشهادات المهنية، بما يتوافق مع متطلبات الجهات المهنية الدولية وسياقات العمل الفعلية.", "The programs are designed to build knowledge, strengthen applied skills and prepare participants for professional certification, in line with the requirements of international professional bodies and real working contexts.")}</p>
      </div></section>`;
  }
  const sTrainer = () => `<section class="sec dk trainer-sec"><div class="wrap">${secHead(b("عن المدرّب", "About the Trainer"), b("تعرّف على مدرّبك", "Meet your trainer"))}${trainerBlock()}</div></section>`;
  const sKnowledge = () => `<section class="sec"><div class="wrap">${secHead(b("مركز المعرفة", "Knowledge Center"), b("مصادر ومقالات في كل مجال", "Resources and articles across every field"))}
    <div class="grid4 kc-stage">${window.KCATS.map((c, i) => `<a class="kcat kcg spot rv" data-k="${c.slug}" style="--d:${(i % 4) * 0.06}s" href="${c.href || "#/knowledge/" + c.slug}"><span class="bico">${ic(c.icon, 24)}</span><span>${L(c.t)}</span>${arrow()}</a>`).join("")}</div></div></section>`;
  const sArticles = () => {
    const list = [...window.ARTICLES].sort((a, b2) => String(b2.date).localeCompare(String(a.date))).slice(0, 3);
    return `<section class="sec tint"><div class="wrap">${secHead(b("أحدث المقالات", "Latest Articles"), b("جديد المعرفة", "What's new"))}
    ${list.length ? `<div class="grid3">${list.map(articleCard).join("")}</div>` : emptyState("file", b("لا توجد مقالات منشورة بعد", "No articles published yet"), b("سنعلن هنا عن المقالات فور نشرها.", "Articles will appear here as soon as they are published."), "#/knowledge", b("تصفّح مركز المعرفة", "Browse the Knowledge Center"))}</div></section>`;
  };
  const sFaq = () => `<section class="sec" id="faq"><div class="wrap narrow">${secHead(b("الأسئلة الشائعة", "FAQ"), b("إجابات سريعة", "Quick answers"))}
    <div class="faq">${window.FAQS.map((f, i) => `<div class="faq-i rv" style="--d:${i * 0.05}s"><h3><button type="button" class="faq-q" id="fq${i}" aria-expanded="false" aria-controls="fa${i}"><span>${L(f.q)}</span>${ic("plus", 20)}</button></h3><div class="faq-a" id="fa${i}" role="region" aria-labelledby="fq${i}" hidden><p>${L(f.a)}</p></div></div>`).join("")}</div></div></section>`;
  const sCta = () => `<section class="cta"><div class="cta-grid" aria-hidden="true"></div><div class="wrap rv"><h2>${b("ابدأ رحلتك نحو تطوير قدراتك المهنية", "Start your journey to developing your professional capabilities")}</h2>
    <div class="btn-row center"><a class="btn btn-gold lg" href="#/programs">${b("استكشف البرامج", "Explore Programs")} ${arrow()}</a><a class="btn btn-ghost lg" href="#/register">${b("إنشاء حساب", "Create Account")}</a></div></div></section>`;

  /* ---------- التفاعلات والحركات ---------- */
  let io = null;
  function fx(root) {
    if (io) io.disconnect();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fmt = (n) => Number(n).toLocaleString("en-US");
    const count = (el) => {
      const to = +el.dataset.count; if (calm) { el.textContent = fmt(to); return; }
      const t0 = performance.now();
      (function step(t) { const p = Math.min(1, (t - t0) / 1500); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - p, 4)))); if (p < 1) requestAnimationFrame(step); })(t0);
    };
    io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      if (e.target.matches(".cnt")) count(e.target);
      e.target.querySelectorAll(".cnt").forEach(count);
      io.unobserve(e.target);
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    root.querySelectorAll(".rv, .cnt").forEach((el) => { if (calm) { el.classList.add("in"); if (el.matches(".cnt")) count(el); } else io.observe(el); });
    root.querySelectorAll(".spot").forEach((el) => el.addEventListener("pointermove", (e) => { const r = el.getBoundingClientRect(); el.style.setProperty("--mx", e.clientX - r.left + "px"); el.style.setProperty("--my", e.clientY - r.top + "px"); }));
    if (!calm && matchMedia("(hover: hover)").matches) root.querySelectorAll(".pcard").forEach((el) => {
      el.addEventListener("pointerenter", () => el.classList.add("live"));
      el.addEventListener("pointermove", (e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; el.style.setProperty("--ry", (x * 10).toFixed(2) + "deg"); el.style.setProperty("--rx", (-y * 8).toFixed(2) + "deg"); });
      el.addEventListener("pointerleave", () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); });
    });
    const h = $(".hero2"); if (h) requestAnimationFrame(() => h.classList.add("go"));
  }

  function bindContact(root) {
    const f = $("#cx-form", root); if (!f) return;
    const t0 = Date.now(), err = $("#cx-err", root), btn = $("#cx-send", root), cnt = $("#cx-cnt", root), ok = $("#cx-ok", root);
    const M = { name: b("اكتب اسمك (حرفان على الأقل).", "Enter your name (2 letters or more)."), email: b("اكتب بريدًا إلكترونيًا صحيحًا.", "Enter a valid email address."), phone: b("رقم الهاتف غير صحيح (أرقام مع رمز الدولة).", "Invalid phone number (digits with country code)."), message: b("اكتب رسالتك (10 أحرف على الأقل).", "Write your message (10 characters or more).") };
    const show = (m) => { err.textContent = m; err.hidden = !m; };
    f.message.addEventListener("input", () => { cnt.textContent = f.message.value.length + " / 2000"; });
    $("#cx-again", root).onclick = () => { f.reset(); cnt.textContent = "0 / 2000"; ok.hidden = true; f.hidden = false; f.name.focus(); };
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); show("");
      const v = { name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.replace(/[\s\-().]/g, "").replace(/^00/, "+"), topic: f.topic.value, message: f.message.value.trim() };
      const bad = v.name.length < 2 ? "name" : !/^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/.test(v.email) ? "email" : v.phone && !/^\+?[0-9]{7,15}$/.test(v.phone) ? "phone" : v.message.length < 10 ? "message" : "";
      if (bad) { show(M[bad]); f[bad].focus(); return; }
      const cfg = window.SUPABASE_CFG || {};
      if (!cfg.url) { show(b("الإرسال غير متاح حاليًا. تواصل معنا عبر القنوات المجاورة.", "Sending is unavailable right now. Please use the channels beside the form.")); return; }
      btn.disabled = true; const lbl = btn.querySelector("span"), old = lbl.textContent; lbl.textContent = b("جارٍ الإرسال…", "Sending…");
      try {
        const res = await fetch(cfg.url + "/functions/v1/contact-submit", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: "Bearer " + cfg.anonKey }, body: JSON.stringify(Object.assign(v, { lang: (document.documentElement.lang || "ar").slice(0, 2), website: f.website.value, t: Date.now() - t0 })), signal: AbortSignal.timeout(25000) });
        let j = {}; try { j = await res.json(); } catch (z) { /* ignore */ }
        if (res.status === 429) show(b("أرسلت عدة رسائل مؤخرًا. حاول لاحقًا أو تواصل معنا عبر واتساب.", "You have sent several messages recently. Please try later or use WhatsApp."));
        else if (!res.ok || !j.ok) show(b("تعذر إرسال الرسالة. حاول مرة أخرى أو تواصل معنا عبر القنوات المجاورة.", "The message could not be sent. Try again or use the channels beside the form."));
        else { f.hidden = true; ok.hidden = false; $(".cx-code", ok).textContent = b("رقم رسالتك: ", "Your reference: ") + (j.code || ""); ok.scrollIntoView({ block: "center", behavior: "smooth" }); }
      } catch (z) { show(b("تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.", "Connection failed. Check your internet and try again.")); }
      btn.disabled = false; lbl.textContent = old;
    });
  }

  function bindPage(root) {
    bindContact(root);
    bindGlossary(root);
    root.querySelectorAll(".faq-q").forEach((q) => q.onclick = () => { const o = q.getAttribute("aria-expanded") !== "true"; q.setAttribute("aria-expanded", o); q.closest(".faq-i").classList.toggle("open", o); $("#" + q.getAttribute("aria-controls")).hidden = !o; });
    const img = $("#tphoto img", root);
    if (img) { const fail = () => { img.hidden = true; $(".tph-ph", root).hidden = false; }; img.addEventListener("error", fail); if (img.complete && img.naturalWidth === 0) fail(); }
    root.querySelectorAll(".pills .pill").forEach((p) => p.onclick = () => {
      root.querySelectorAll(".pills .pill").forEach((x) => x.classList.toggle("on", x === p));
      if (root.querySelector(".pgroup")) { root.querySelectorAll(".pgroup").forEach((g) => { const show = p.dataset.f === "all" || g.dataset.grp === p.dataset.f; g.hidden = !show; g.querySelectorAll(".pcard").forEach((c) => c.classList.add("in")); }); return; }
      root.querySelectorAll("#pgrid .pcard").forEach((c) => { const show = p.dataset.f === "all" || c.dataset.track === p.dataset.f; c.hidden = !show; if (show) c.classList.add("in"); });
    });
    root.querySelectorAll(".subnav button").forEach((bt) => bt.onclick = () => {
      root.querySelectorAll(".subnav button").forEach((x) => x.classList.toggle("on", x === bt));
      const t = document.getElementById(bt.dataset.go); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    fx(root);
  }

  /* ---------- مكوّن النموذج ---------- */
  function cloudForm(reg, title) {
    const on = window.CLOUD && window.CLOUD.enabled;
    return `<form id="authf" data-cloud="${on ? 1 : 0}" data-reg="${reg ? 1 : 0}">${reg || !on ? `<label for="an">${b("الاسم الكامل", "Full name")}</label><input id="an" type="text" maxlength="80" required autocomplete="name" dir="ltr" lang="en" placeholder="AHMED MOHAMED ALI">${reg ? `<small class="muted name-note">${b("يُكتب الاسم بالإنجليزية مطابقًا لجواز السفر تمامًا (يظهر على الشهادة).", "Enter your name in English exactly as it appears on your passport (shown on your certificate).")}</small>` : ""}` : ""}${on ? `<label for="ae">${b("البريد الإلكتروني", "Email")}</label><input id="ae" type="email" required autocomplete="email" dir="ltr">${reg ? `<label for="aph">${b("رقم الهاتف", "Phone number")}</label><input id="aph" type="tel" required minlength="5" maxlength="25" autocomplete="tel" dir="ltr" placeholder="+218 9X XXX XXXX"><div class="auth-2c"><div><label for="aco">${b("الدولة", "Country")}</label><select id="aco" required autocomplete="country-name">${window.countryOptions("", lang === "ar")}</select></div><div><label for="aci">${b("المدينة", "City")}</label><input id="aci" type="text" required maxlength="60" autocomplete="address-level2"></div></div>` : ""}<label for="ap">${b("كلمة المرور", "Password")}${reg ? b(" (10 أحرف فأكثر، حروف وأرقام)", " (10+ characters, letters and digits)") : ""}</label><input id="ap" type="password" minlength="${reg ? 10 : 8}" required autocomplete="${reg ? "new-password" : "current-password"}" dir="ltr"><div id="ats" class="ts-box"></div>` : ""}<p class="muted" id="aerr" role="alert"></p><button class="btn btn-gold" type="submit">${title}</button>${on && !reg ? `<p class="auth-forgot"><a href="#" id="forgot">${b("نسيت كلمة المرور؟", "Forgot your password?")}</a></p>` : ""}</form>`;
  }

  /* ---------- الصفحات ---------- */
  function page(name, arg, view) {
    view.onclick = view.oninput = view.onchange = view.onsubmit = null;
    if (name === "paths") { location.replace("#/programs"); return true; }
    if (name === "admin") { window.ADMIN.render(view, { b, esc, ic, setMeta, faqLd, pageHead, emptyState, lang: () => lang }); return true; }
    const LMS = window.LMS, S = LMS.S;
    let html = "", title = "", desc = "";
    switch (name) {
      case "": case "home":
        html = sHero() + sPartner() + sPrograms() + sCourses() + sBenefits() + sJourney() + (window.REVIEWS ? window.REVIEWS.section() : "") + sTrainer() + sKnowledge() + sArticles() + sFaq() + sCta();
        desc = b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع: برامج تدريبية، محتوى منظم، واختبارات محاكاة تفاعلية.", "A learning platform for project management professionals: training programs, structured content and interactive practice exams.");
        break;
      case "programs":
        title = b("البرامج التدريبية", "Training Programs");
        html = pageHead(title, b("ستة برامج تغطي المسارات الرئيسية لمحترفي إدارة المشاريع.", "Six programs covering the main paths for project management professionals.")) + `<section class="sec"><div class="wrap">${pillsGrp()}${progGroups()}${trademark()}</div></section>`;
        break;
      case "search": {
        const qv = decodeURIComponent((location.hash.split("?q=")[1] || "")).trim();
        title = b("نتائج البحث", "Search results");
        const res = runSearch(qv), groups = [["program", b("البرامج", "Programs")], ["course", b("الدورات", "Courses")], ["lesson", b("الدروس", "Lessons")], ["cat", b("مركز المعرفة", "Knowledge Center")]];
        html = pageHead(title, qv ? b(`${res.length} نتيجة عن «${esc(qv)}»`, `${res.length} result(s) for “${esc(qv)}”`) : b("اكتب كلمة في شريط البحث.", "Type a term in the search bar.")) + `<section class="sec"><div class="wrap narrow">${res.length ? groups.map(([t, lab]) => { const g = res.filter((r) => r.type === t); return g.length ? `<h2 class="rh">${lab}</h2><ul class="clist">${g.map((r) => `<li><a href="${r.href}"><span class="bico">${ic(r.icon, 22)}</span><span><b>${esc(r.title)}</b><small>${esc(r.sub)}</small></span>${arrow()}</a></li>`).join("")}</ul>` : ""; }).join("") : emptyState("search", b("لا توجد نتائج مطابقة", "No matching results"), b("جرّب كلمة أخرى مثل: المخاطر، Agile، WBS.", "Try another term such as risk, Agile or WBS."), "#/programs", b("تصفّح البرامج", "Browse programs"))}</div></section>`;
        break;
      }
      case "program": {
        const p = window.PROGRAMS.find((x) => x.id === arg); if (!p) return false;
        title = p.code + " · " + L(p.name);
        const m = pmeta(p), cs = p.courses.map((id) => LMS.course(id)).filter(Boolean);
        const skills = [...new Set(cs.flatMap((c) => c.outcomes))];
        const fl10 = (n) => (n >= 10 ? Math.floor(n / 10) * 10 : 0), nCards = fl10(p.stats ? p.stats.cards : 0), nQs = fl10(p.stats ? p.stats.questions : 0);
        const feats = p.id === "capm" ? [b("دروس منظمة وواضحة بالعربية، بأمثلة وجداول ومعادلات", "Clear, structured Arabic lessons with examples, tables and formulas"), b("خرائط ذهنية تفاعلية تلخّص كل وحدة وتبرز الكلمات المفتاحية وفخاخ الأسئلة", "Interactive mind maps that summarize each unit and highlight keywords and exam traps"), (nCards ? b("أكثر من " + nCards + " بطاقة تعلّم لتثبيت المفاهيم والمصطلحات", nCards + "+ flashcards to lock in concepts and terms") : b("بطاقات تعلّم لتثبيت المفاهيم والمصطلحات", "Flashcards to lock in concepts and terms")), b("مساعد CAPM الذكي: يشرح المفاهيم ويجيب عن أسئلتك أثناء المذاكرة", "CAPM AI tutor that explains concepts and answers your questions while you study"), (nQs ? b("أكثر من " + nQs + " سؤال بشرح تفصيلي، واختبارات مجالات وشاملة تحاكي الامتحان", nQs + "+ questions with detailed explanations, plus domain and full mock exams") : b("أسئلة بشرح تفصيلي، واختبارات مجالات وشاملة تحاكي الامتحان", "Questions with detailed explanations, plus domain and full mock exams")), b("«اختبر أخطاءك» لتحويل نقاط ضعفك إلى نقاط قوة", "Test Your Mistakes to turn weak points into strengths"), b("خريطة دراسة وتتبّع لتقدمك خطوة بخطوة", "A study map that tracks your progress step by step"), b("شهادة إتمام عند استكمال متطلبات الدورة", "A completion certificate when you finish the course requirements")] : [b("دروس منظمة بالعربية بأمثلة وجداول ومعادلات", "Structured Arabic lessons with examples, tables and formulas"), b("اختبارات مجالات واختبارات شاملة واختبر أخطاءك لتركّز على نقاط ضعفك", "Domain exams, full-length exams and Test Your Mistakes to focus on your weak points"), b("أدوات حساب: القيمة المكتسبة وPERT ودرجة الخطر", "Calculators: earned value, PERT and risk score"), b("تتبّع التقدم وشهادة إتمام لكل دورة", "Progress tracking and a completion certificate per course")];
        const first = cs[0], soon = !!p.soon;
        const guide = window.CERT_GUIDE ? window.CERT_GUIDE(p.id, lang) : null;
        html = `<section class="phead dark pdhero"><div class="wrap"><nav class="crumbs" aria-label="breadcrumb"><a href="#/">${b("الرئيسية", "Home")}</a><span>/</span><a href="#/programs">${b("البرامج", "Programs")}</a><span>/</span><span>${p.code}</span></nav>
          <div class="pd"><div><div class="tags"><span class="code">${p.code}</span><span class="lvl">${LEVEL(m.level)}</span>${soonBadge(p) ? `<span class="soon-tag">${b("قريبًا", "Coming soon")}</span>` : ""}</div><h1>${L(p.name)}</h1>${lang === "ar" && p.name && p.name.en && p.name.en !== p.name.ar ? `<div class="pd-en" dir="ltr" lang="en">${esc(p.name.en)}</div>` : ""}<p class="lead">${L(p.desc)}</p>${p.id === "capm" ? `<div class="pd-rank"><span class="pd-rank-n" dir="ltr" aria-hidden="true">#1</span><span><b>${b("حازت شهادة CAPM على المرتبة الأولى بين «أكثر 9 شهادات مهنية مطلوبة»", "CAPM ranked #1 among the “9 most in-demand professional certifications”")}</b><small>${b("وفقًا لـ ", "According to ")}<bdi dir="ltr">Entrepreneur Media, Inc.</bdi></small><a href="https://www.entrepreneur.com/starting-a-business/the-9-most-in-demand-professional-certifications-you-can/453592" target="_blank" rel="noopener">${b("اقرأ المقال في المصدر", "Read the article at the source")} ↗</a><br><a href="#/blog/capm-most-in-demand">${b("اقرأ المقال في المدونة ←", "Read the article on the blog →")}</a></span></div>` : p.id === "pmp" ? `<div class="pd-rank"><span class="pd-rank-n" dir="ltr" aria-hidden="true">#1</span><span><b>${b("شهادة PMP في المركز الأول بين شهادات إدارة المشاريع الأكثر ذكراً في إعلانات الوظائف الأمريكية 2026", "PMP ranks first among project management certifications mentioned in US job postings, 2026")}</b><small>${b("وفقًا لتصنيف ", "According to ")}<bdi dir="ltr">CertUp</bdi></small><a href="https://certup.com/certifications/project-management/most-in-demand" target="_blank" rel="noopener">${b("اقرأ المقال في المصدر", "Read the article at the source")} ↗</a><br><a href="#/blog/pmp-first-2026">${b("اقرأ المقال في المدونة ←", "Read the article on the blog →")}</a></span></div>` : ""}${atpChip()}
          <ul class="checks">${feats.map((f) => `<li>${ic("check", 18)}${f}</li>`).join("")}</ul>
          <div class="btn-row">${progAct(p, "lg")}<a class="btn btn-ghost lg" href="#/register">${b("إنشاء حساب", "Create Account")}</a></div></div>
          <div class="pd-art ${p.badge ? "has-badge" : ""}" role="img" aria-label="${p.code} ${b("شارة الشهادة", "certification badge")}">${(p.cover ? `<img class="pcover" src="${esc(p.cover)}" alt="" loading="lazy">` : progArt(p.art))}${badgeImg(p, 260)}</div></div></div></section>
        <nav class="subnav" aria-label="${b("أقسام الصفحة", "Page sections")}"><div class="wrap">${[["ov", b("نظرة عامة", "Overview")], ["sk", b("المهارات", "Skills")], ["cu", b("المنهج", "Curriculum")], ["ex", b("الامتحان والشهادة", "Exam & Certification")], ["fq", b("الأسئلة", "FAQ")]].map(([id, l], i) => `<button type="button" class="${i ? "" : "on"}" data-go="pd-${id}">${l}</button>`).join("")}</div></nav>
        <section class="sec pdbody"><div class="wrap pdgrid"><div class="pdmain">
          <div id="pd-ov" class="pds"><h2>${b("نظرة عامة", "Overview")}</h2>${guide ? guide.ov : `<p>${L(p.desc)}</p><h3>${b("لمن هذا البرنامج؟", "Who is it for?")}</h3><p>${L(p.audience)}</p>`}</div>
          <div id="pd-sk" class="pds"><h2>${b("المهارات التي ستكتسبها", "Skills you will gain")}</h2>${soon ? `<p class="muted">${b("ستُعلن المهارات فور إتاحة هذه الدورة. قريبًا.", "Skills will be announced when this course opens. Coming soon.")}</p>` : `<ul class="chips2">${skills.map((s) => `<li lang="ar" dir="rtl">${ic("check", 16)}${s}</li>`).join("")}</ul>`}</div>
          <div id="pd-cu" class="pds"><h2>${soon ? b("المنهج", "Curriculum") : b("المنهج المتاح الآن", "Curriculum available now")}</h2>${soon ? `<p class="muted">${b("المنهج قريبًا.", "The curriculum is coming soon.")}</p>` : cs.map((c, ci) => `<details class="cur" ${ci === 0 ? "open" : ""}><summary><span class="cic sm" style="--c:${c.color}">${ic("book", 18)}</span><span lang="${lang}" dir="${dir()}"><b>${esc(TT(c.title))}</b><small>${b(c.level + " · ", "")}${c.lessons.length} ${b("دروس", "lessons")} · ${DUR.total(c.lessons, b("دقيقة", "min")) || LMS.N(c.hours) + b(" ساعات", " hours")}</small></span>${ic("chevron", 18)}</summary>${unitBody(c)}</details>`).join("")}</div>
          <div id="pd-ex" class="pds"><h2>${b("الامتحان والشهادة", "Exam & Certification")}</h2>${guide ? guide.ex : `<p>${b("شروط الأهلية وتفاصيل الامتحان تحددها الجهة المانحة للشهادة. سنضيف هنا ملخصًا موثّقًا فور اعتماده، وستحصل على شهادة إتمام عن كل دورة تُكملها على المنصة.", "Eligibility and exam details are set by the credential's issuing body. A verified summary will be added here once confirmed; you earn a completion certificate for every course you finish on the platform.")}</p>`}${trademark()}</div>
          <div id="pd-fq" class="pds"><h2>${b("الأسئلة الشائعة", "FAQ")}</h2><div class="faq">${(guide ? guide.faq : [1, 3, 5].map((k) => ({ q: L(window.FAQS[k].q), a: L(window.FAQS[k].a) }))).map((f, i) => { return `<div class="faq-i open"><h3><button type="button" class="faq-q" id="pq${i}" aria-expanded="true" aria-controls="pa${i}"><span>${f.q}</span>${ic("plus", 20)}</button></h3><div class="faq-a" id="pa${i}" role="region" aria-labelledby="pq${i}"><p>${f.a}</p></div></div>`; }).join("")}</div></div>
        </div>
        <aside class="pdaside"><div class="sidecard"><h3>${b("ابدأ رحلتك", "Begin your journey")}</h3><ul class="facts"><li>${ic("award", 18)}<span>${LEVEL(m.level)}</span></li>${soon ? `<li>${ic("calendar", 18)}<span>${b("قريبًا", "Coming soon")}</span></li>` : ""}</ul>${soon ? "" : progContent(p)}
          ${progAct(p, "block")}</div>
          <div class="sidecard alt"><h3>${b("برامج أخرى", "Other programs")}</h3><ul class="olist">${window.PROGRAMS.filter((x) => x.id !== p.id).slice(0, 4).map((x) => `<li><a href="#/program/${x.id}"><b>${x.code}</b><small>${L(x.name)}</small></a></li>`).join("")}</ul></div></aside></div></section>`;
        break;
      }
      case "exams":
        title = b("الاختبارات", "Exams");
        html = pageHead(title, b("لكل دورة ثلاثة أنواع من الاختبارات: اختبارات المجالات، والاختبارات الشاملة (تُفتح بعد اجتياز اختبارات المجالات)، واختبر أخطاءك الذي يجمع كل الأسئلة التي أخطأت فيها لتعيد الإجابة عنها.", "Each course has three kinds of exams: domain exams, full-length exams (unlocked after passing the domain exams), and Test Your Mistakes, which gathers every question you missed so you can retry them."));
        break;
      case "knowledge": {
        const cat = window.KCATS.find((c) => c.slug === arg);
        title = cat ? L(cat.t) : b("مركز المعرفة", "Knowledge Center");
        const list = window.ARTICLES.filter((a) => !cat || a.category === cat.slug);
        html = pageHead(title, b("مصادر ومقالات في إدارة المشاريع وما يتصل بها.", "Resources and articles on project management and related fields.")) + `<section class="sec"><div class="wrap"><div class="grid4 cats kc-stage">${window.KCATS.map((c) => `<a class="kcat kcg spot ${cat && cat.slug === c.slug ? "on" : ""}" data-k="${c.slug}" href="${c.href || "#/knowledge/" + c.slug}"><span class="bico">${ic(c.icon, 24)}</span><span>${L(c.t)}</span></a>`).join("")}</div>
          </div></section>${cat && cat.slug === "glossary" && window.GLOSSARY ? glossaryHtml() : `<section class="sec" style="padding-top:0"><div class="wrap">
          <div class="gap">${list.length ? `<div class="grid3">${list.map(articleCard).join("")}</div>` : emptyState("file", b("لا توجد مقالات في هذا القسم بعد", "No articles in this category yet"), b("سيظهر المحتوى هنا فور نشره.", "Content will appear here once published."))}</div></div></section>`}`;
        break;
      }
      case "blog":
        if (arg) { title = b("المدونة", "Blog"); html = articleShell(); break; }
        title = b("المدونة", "Blog");
        const posts = window.ARTICLES.filter((a) => a.category === "blog");
        html = pageHead(title, b("آخر ما نُشر.", "Latest publications.")) + `<section class="sec"><div class="wrap">${posts.length ? `<div class="grid3">${posts.map(articleCard).join("")}</div>` : emptyState("file", b("لا توجد مقالات منشورة بعد", "No articles published yet"), b("سنعلن عن المقالات هنا فور نشرها.", "Articles will be announced here as soon as they are published."), "#/knowledge", b("تصفّح مركز المعرفة", "Browse the Knowledge Center"))}</div></section>`;
        break;
      case "institute":
        title = b("عن المعهد", "About PMI");
        html = window.INSTITUTE ? window.INSTITUTE.html(lang, ic) : pageHead(title, "");
        break;
      case "stats":
        title = b("إحصائيات شهادات PMI", "PMI Certification Statistics");
        html = window.STATS ? window.STATS.html(lang, ic) : pageHead(title, "");
        break;
      case "about":
        title = b("حول المنصة", "About the Platform");
        html = aboutPage();
        break;
      case "install":
        title = b("ثبّت التطبيق", "Install the App");
        html = window.INSTALL ? window.INSTALL.html(lang) : pageHead(title, "");
        break;
      case "contact": {
        title = b("تواصل معنا", "Contact");
        const c = CFG.contact, rows = [["mail", b("البريد الإلكتروني", "Email"), c.email, "mailto:" + c.email], ["phone", b("الهاتف", "Phone"), c.phone, "tel:" + c.phone], ["phone", "WhatsApp", c.whatsapp, "https://wa.me/" + String(c.whatsapp).replace(/\D/g, "")], ["globe", b("العنوان", "Address"), c.address, ""]].filter((r) => r[2]).concat(socList().map(([k, v]) => [SOC[k][0], SOC[k][1], v.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), v]));
        const chans = rows.filter((r) => r[3]);
        const TOP = [["general", "استفسار عام", "General question"], ["subscription", "الاشتراك في دورة", "Course subscription"], ["pmp", "دورة PMP", "PMP course"], ["capm", "دورة CAPM", "CAPM course"], ["inperson", "الدورات الحضورية", "In-person courses"], ["technical", "مشكلة تقنية", "Technical issue"], ["other", "أخرى", "Other"]];
        html = pageHead(title, b("اكتب لنا وسنرد على بريدك، أو تواصل مباشرة عبر القنوات أدناه.", "Write to us and we will reply by email, or reach us directly through the channels below.")) + `<section class="sec cx"><div class="wrap cx-grid">
          <form id="cx-form" class="cx-card rv" novalidate aria-labelledby="cx-t">
            <h2 id="cx-t">${b("أرسل لنا رسالة", "Send us a message")}</h2><p class="cx-sub">${b("اترك استفسارك وبريدك الإلكتروني، وسنرد عليك عبر البريد.", "Leave your question and email address and we will reply by email.")}</p>
            <div class="cx-row"><label class="cx-f"><span>${b("الاسم", "Name")}</span><input name="name" type="text" maxlength="80" autocomplete="name" required placeholder="${b("اسمك الكامل", "Your full name")}"></label>
            <label class="cx-f"><span>${b("البريد الإلكتروني", "Email")}</span><input name="email" type="email" dir="ltr" maxlength="254" autocomplete="email" required placeholder="name@example.com"></label></div>
            <div class="cx-row"><label class="cx-f"><span>${b("الهاتف (اختياري)", "Phone (optional)")}</span><input name="phone" type="tel" dir="ltr" maxlength="30" autocomplete="tel" placeholder="+218…"></label>
            <label class="cx-f"><span>${b("موضوع الرسالة", "Topic")}</span><select name="topic">${TOP.map((t) => `<option value="${t[0]}">${b(t[1], t[2])}</option>`).join("")}</select></label></div>
            <label class="cx-f"><span>${b("رسالتك", "Your message")}</span><textarea name="message" rows="6" maxlength="2000" required placeholder="${b("اكتب استفسارك هنا…", "Write your question here…")}"></textarea><small class="cx-cnt" id="cx-cnt">0 / 2000</small></label>
            <div class="cx-hp" aria-hidden="true"><label>Website<input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>
            <p class="cx-err" id="cx-err" role="alert" hidden></p>
            <button class="btn btn-gold cx-send" type="submit" id="cx-send">${ic("mail", 18)} <span>${b("إرسال الرسالة", "Send message")}</span></button>
            <p class="cx-note">${b("نستخدم بريدك للرد على استفسارك فقط.", "We use your email only to reply to your enquiry.")}</p>
          </form>
          <div class="cx-ok" id="cx-ok" hidden><span class="cx-okic">${ic("check", 34)}</span><h2>${b("وصلتنا رسالتك", "We received your message")}</h2><p>${b("شكرًا لتواصلك. سنرد عليك على بريدك الإلكتروني.", "Thank you for getting in touch. We will reply to your email.")}</p><p class="cx-code" dir="ltr"></p><button type="button" class="btn ghost" id="cx-again">${b("إرسال رسالة أخرى", "Send another message")}</button></div>
          <aside class="cx-side rv" aria-label="${b("قنوات التواصل", "Contact channels")}"><h2>${b("أو تواصل مباشرة", "Or reach us directly")}</h2>
            ${chans.length ? `<ul class="cx-chans">${chans.map((r) => `<li${/^https?:/.test(r[3]) ? ' class="cx-soc"' : ""}><a href="${esc(r[3])}"${/^https?:/.test(r[3]) ? ' target="_blank" rel="noopener noreferrer" aria-label="' + esc(r[1]) + '"' : ""}><span class="bico">${ic(r[0], 22)}</span><span><b>${r[1]}</b>${/^https?:/.test(r[3]) ? "" : `<small dir="ltr">${esc(r[2])}</small>`}</span></a></li>`).join("")}</ul>` : ""}
            ${rows.filter((r) => !r[3]).map((r) => `<p class="cx-addr">${ic(r[0], 18)} <span>${esc(r[2])}</span></p>`).join("")}
          </aside></div></section>`;
        break;
      }
      case "privacy": case "terms": {
        const pv = name === "privacy";
        title = pv ? b("سياسة الخصوصية", "Privacy Policy") : b("شروط الاستخدام", "Terms of Use");
        html = pageHead(title, b("نسخة مبدئية تصف الوضع الحالي للمنصة.", "An interim version describing the platform's current state.")) + `<section class="sec"><div class="wrap narrow prose">${pv
          ? `<p>${b("يحفظ الموقع اسمك وتقدمك ونتائج اختباراتك داخل متصفحك على جهازك فقط، ولا يرسلها إلى خادم. يمكنك حذفها من لوحتك في أي وقت.", "The site stores your name, progress and quiz results in your own browser on your device only, and does not send them to a server. You can delete them from your dashboard at any time.")}</p><p>${b("يُحمَّل الخطان من خدمة Google Fonts، وقد تتلقى تلك الخدمة عنوان IP الخاص بك عند التحميل.", "The fonts are loaded from Google Fonts, which may receive your IP address when loading.")}</p><p class="muted">${b("ستُحدَّث هذه السياسة عند إضافة الحسابات والتخزين السحابي.", "This policy will be updated when accounts and cloud storage are added.")}</p>`
          : `<p>${b("المحتوى التعليمي مقدَّم لأغراض التعلم العام، ولا يضمن اجتياز أي اختبار شهادة.", "Learning content is provided for general education and does not guarantee passing any certification exam.")}</p><p>${b("العلامات التجارية المذكورة مملوكة لأصحابها. تُعرض شارة شريك التدريب المعتمد لـPMI بصفة الاعتماد المذكورة فقط، ولا تعني أي تمثيل رسمي آخر.", "Trademarks mentioned belong to their owners. The PMI Authorized Training Partner badge is shown for the stated accreditation only and implies no other official representation.")}</p><h2>${b("حقوق الملكية الفكرية وحماية المحتوى العلمي", "Intellectual Property and Protection of Course Content")}</h2><p>${b("جميع المواد والمحتويات العلمية والتدريبية المنشورة على المنصة محمية بموجب حقوق الملكية الفكرية وحقوق النشر والتوزيع، وهي مملوكة لأصحاب الحقوق.", "All scientific and training materials published on the platform are protected by intellectual property, copyright and distribution rights, and belong to their rights holders.")}</p><h3>${b("الاعتماد والشراكة التدريبية مع PMI", "PMI Accreditation and Training Partnership")}</h3><p>${b("تُقدَّم البرامج التدريبية من خلال جهة تدريبية شريكة معتمدة من معهد إدارة المشاريع (Project Management Institute – PMI)، وتُعد المواد التدريبية وفق الأطر والمراجع والمعايير المهنية ذات الصلة ببرامج PMI، مع الالتزام بمتطلبات الشراكة التدريبية المعتمدة.", "The training programs are delivered through a training partner authorized by the Project Management Institute (PMI). Training materials are prepared according to the professional frameworks, references and standards relevant to PMI programs, in compliance with the requirements of the authorized training partnership.")}</p><p>${b("يُحظر منعاً باتاً:", "The following is strictly prohibited:")}</p><ul><li>${b("نسخ أو إعادة إنتاج المحتوى العلمي بأي وسيلة.", "Copying or reproducing the course content by any means.")}</li><li>${b("التقاط صور الشاشة أو تسجيل المحتوى دون تصريح.", "Taking screenshots or recording the content without permission.")}</li><li>${b("تحميل أو توزيع أو مشاركة المواد التدريبية مع الغير دون إذن كتابي مسبق.", "Downloading, distributing or sharing training materials with others without prior written permission.")}</li><li>${b("إعادة نشر المحتوى أو استخدامه لأغراض تجارية أو تدريبية خارج المنصة دون موافقة.", "Republishing the content or using it for commercial or training purposes outside the platform without consent.")}</li></ul><p>${b("تحتفظ إدارة المنصة بكامل حقوقها القانونية في اتخاذ الإجراءات اللازمة تجاه أي انتهاك لهذه الحقوق، وفقاً للتشريعات المعمول بها.", "The platform management reserves all its legal rights to take the necessary action against any violation of these rights, in accordance with applicable legislation.")}</p><p>${b("جميع حقوق النشر والملكية الفكرية والتوزيع محفوظة.", "All copyright, intellectual property and distribution rights reserved.")}</p><p class="muted">${b("ستُنشر الشروط الكاملة قبل إطلاق الحسابات والتسجيل في البرامج.", "Full terms will be published before accounts and program enrollment launch.")}</p>`}</div></section>`;
        break;
      }
      case "login": case "register": {
        const reg = name === "register";
        title = reg ? b("إنشاء حساب", "Create Account") : b("تسجيل الدخول", "Login");
        const welcome = `<aside class="au-side"><div class="au-msg"><p class="au-hi">${reg ? b("انضم إلينا", "Join us") : b("مرحبًا بعودتك", "Welcome back")}</p>
          <h2>${reg ? b("أهلًا بك، رحلتك المهنية تبدأ من هنا", "Welcome, your professional journey starts here") : b("أهلًا بك، يسعدني أن أراك من جديد", "Welcome, it is great to see you again")}</h2>
          <p>${reg ? b("أنشئ حسابك، وسأرافقك خطوة بخطوة نحو الاحتراف في إدارة المشاريع.", "Create your account and I will guide you step by step towards mastering project management.") : b("أكمل من حيث توقفت، فكل درس يقرّبك خطوة من شهادتك.", "Pick up where you left off. Every lesson brings you closer to your certificate.")}</p>
          <ul class="au-codes">${(window.PROGRAMS || []).map((p) => `<li data-pid="${p.id}" dir="ltr">${esc(String(p.code).replace(/[®™]/g, "").replace(/^PMI-/, ""))}</li>`).join("")}</ul></div>
          <div class="au-photo"><img src="assets/hero-6.webp" alt="${esc(L(CFG.trainer.name))}" width="1706" height="922" decoding="async"></div>
          <div class="au-sign"><b>${esc(L(CFG.trainer.name))}</b>${atpOn() ? `<small>${b("شريك تدريب معتمد من", "Authorized Training Partner of")} <bdi dir="ltr">PMI®</bdi></small>` : ""}</div></aside>`;
        html = `<section class="sec auth"><div class="wrap"><div class="au-card"><div class="authbox"><div class="authtabs" role="tablist"><a role="tab" href="#/register" aria-selected="${reg}">${b("إنشاء حساب", "Create Account")}</a><a role="tab" href="#/login" aria-selected="${!reg}">${b("تسجيل الدخول", "Login")}</a></div><h1>${title}</h1>${S.name ? `<p>${b("أنت مسجّل باسم", "You are signed in as")} <b>${esc(S.name)}</b>.</p><div class="btn-row"><a class="btn btn-gold" href="#/dashboard">${b("لوحتي", "My dashboard")}</a></div>` : `<p class="muted">${window.CLOUD && window.CLOUD.enabled ? (reg ? b("أنشئ حسابك بالبريد الإلكتروني ليُحفظ تقدمك ونتائجك على حسابك.", "Create your account with email so your progress and results are saved to it.") : b("ادخل ببريدك الإلكتروني لمتابعة تقدمك من أي جهاز.", "Log in with your email to continue your progress on any device.")) : b("أدخل اسمك للبدء. يُحفظ تقدمك على جهازك حاليًا.", "Enter your name to begin. Your progress is stored on your device for now.")}</p>
          ${cloudForm(reg, title)}${window.CLOUD && window.CLOUD.enabled && window.CLOUD.signInGoogle ? `<div class="auth-or"><span>${b("أو", "or")}</span></div><button type="button" class="btn btn-line auth-g" id="agoogle"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg> ${b("المتابعة بحساب Google", "Continue with Google")}</button>` : ""}`}${window.INSTALL ? window.INSTALL.hint() : ""}</div>${welcome}</div></div></section>`;
        break;
      }
      default: return false;
    }
    view.innerHTML = html;
    setMeta(title, desc);
    faqLd(name === "" || name === "home");
    bindPage(view);
    if ((name === "" || name === "home") && window.REVIEWS) window.REVIEWS.home(view);
    if (name === "blog" && arg) mountArticle(view, arg);
    if (name === "install" && window.INSTALL) window.INSTALL.bind(view);
    if (name === "stats" && window.STATS) window.STATS.mount(view);
    /* التحقق الأمني (Turnstile، js/turnstile.js): يُحمَّل عند ظهور نموذج سحابي فقط؛ الرمز لمحاولة واحدة فيُعاد ضبطه بعد كل محاولة */
    const tsMount = (id) => (window.TS && $(id, view) ? window.TS.mount($(id, view), { lang }) : null);
    const tsToken = async (h) => (h ? await h.getToken() : null);
    let ts = tsMount("#ats");
    const gb = $("#agoogle", view);
    if (gb) gb.onclick = async () => { gb.disabled = true; try { const r = await window.CLOUD.signInGoogle(); if (r && r.error) throw r.error; } catch (x) { gb.disabled = false; const er = $("#aerr", view) || gb; const m = /provider is not enabled|unsupported provider/i.test(String((x && x.message) || x)) ? b("الدخول بحساب Google غير مفعّل بعد.", "Google sign-in is not enabled yet.") : b("تعذّر الدخول بحساب Google. حاول لاحقًا.", "Google sign-in failed. Please try later."); if (er === gb) gb.insertAdjacentHTML("afterend", '<p class="err" role="alert">' + m + "</p>"); else er.textContent = m; } };
    const fg = $("#forgot", view);
    if (fg) fg.onclick = (ev) => {
      ev.preventDefault(); const form = $("#authf", view); if (!form) return;
      if (ts) ts.remove();
      form.innerHTML = `<p class="muted">${b("اكتب بريدك الإلكتروني وسنرسل لك رابطًا لتعيين كلمة مرور جديدة.", "Enter your email and we will send you a link to set a new password.")}</p><label for="fe">${b("البريد الإلكتروني", "Email")}</label><input id="fe" type="email" required autocomplete="email" dir="ltr" value="${esc(($("#ae", view) || {}).value || "")}"><div id="fts" class="ts-box"></div><p class="muted" id="ferr" role="status" aria-live="polite"></p><button class="btn btn-gold" type="submit">${b("إرسال رابط الاستعادة", "Send reset link")}</button><p class="auth-forgot"><a href="#/login">${b("العودة لتسجيل الدخول", "Back to login")}</a></p>`;
      form.dataset.mode = "forgot"; $("#fe", view).focus(); const bk = form.querySelector(".auth-forgot a"); if (bk) bk.onclick = (e3) => { e3.preventDefault(); window.LMS.route(); };
      ts = tsMount("#fts");
      form.onsubmit = async (e2) => {
        e2.preventDefault(); const msg = $("#ferr", view), btn = form.querySelector("button"); btn.disabled = true; msg.textContent = "";
        try {
          const r = await window.CLOUD.resetPassword($("#fe", view).value.trim(), await tsToken(ts));
          if (ts) ts.reset();
          if (r.error && window.TS && window.TS.isCaptchaError(r.error)) { msg.textContent = window.TS.msg(); btn.disabled = false; return; }
          if (r.error && /rate limit/i.test(r.error.message || "")) { msg.textContent = b("تم تجاوز الحد المؤقت للرسائل. انتظر قليلًا ثم أعد المحاولة.", "Temporary email limit reached. Please wait and try again."); btn.disabled = false; return; }
          msg.textContent = b("إن كان البريد مسجّلًا لدينا فسيصلك رابط الاستعادة خلال دقائق. تفقّد البريد المزعج أيضًا.", "If this email is registered, a reset link will arrive within minutes. Check your spam folder too.");
        } catch (x) { if (ts) ts.reset(); msg.textContent = window.TS && window.TS.isCaptchaError(x) ? window.TS.msg() : b("تعذّر الإرسال الآن. حاول لاحقًا.", "Could not send now. Please try later."); btn.disabled = false; }
      };
    };
    const f = $("#authf", view);
    if (f && f.dataset.mode !== "forgot") {
      ($("#an") || $("#ae")).focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        let nm = $("#an") ? $("#an").value.trim() : "";
        if (f.dataset.cloud !== "1") { if (nm) LMS.setName(nm); return; }
        const err = $("#aerr"), btn = f.querySelector("button"); err.textContent = ""; btn.disabled = true;
        try {
          const em = $("#ae").value.trim(), pw = $("#ap").value;
          if (f.dataset.reg === "1") { nm = window.passportName(nm); if (!nm) { err.textContent = window.passportNameMsg(document.documentElement.lang !== "en"); btn.disabled = false; return; } }
          if (f.dataset.reg === "1" && !/^[0-9+() -]{5,25}$/.test($("#aph").value.trim())) { err.textContent = b("رقم الهاتف غير صالح (أرقام و + و - فقط).", "Invalid phone number (digits, + and - only)."); btn.disabled = false; return; }
          if (f.dataset.reg === "1" && window.pwnedCount && (await window.pwnedCount(pw)) > 0) { err.textContent = window.pwnedMsg(); btn.disabled = false; return; }
          const tok = await tsToken(ts);
          const r = f.dataset.reg === "1" ? await window.CLOUD.signUp(em, pw, nm, ($("#aph") ? $("#aph").value.trim() : "").replace(/[^0-9+() -]/g, ""), $("#aco") ? $("#aco").value : "", $("#aci") ? $("#aci").value.trim() : "", tok) : await window.CLOUD.signIn(em, pw, tok);
          if (ts) ts.reset();
          if (r.error) throw r.error;
          if (!r.data.session) { err.textContent = b("تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول.", "Check your email to confirm your account, then log in."); btn.disabled = false; return; }
          await LMS.afterAuth(r.data.session.user);
        } catch (x) {
          const m = String((x && x.message) || x), low = m.toLowerCase();
          if (ts) ts.reset();
          err.textContent = low.includes("captcha") ? (window.TS ? window.TS.msg() : b("تعذّر التحقق الأمني، أعد المحاولة.", "Security check failed, please try again."))
            : low.includes("rate limit") ? b("تم تجاوز الحد المؤقت لرسائل التأكيد. انتظر قليلًا ثم أعد المحاولة، أو تواصل معنا عبر واتساب.", "The temporary limit for confirmation emails was reached. Please wait a bit and try again, or contact us on WhatsApp.")
            : low.includes("already registered") ? b("هذا البريد مسجَّل مسبقًا. جرّب تبويب تسجيل الدخول.", "This email is already registered. Try the Login tab.")
            : low.includes("invalid login") ? b("البريد أو كلمة المرور غير صحيحة.", "Incorrect email or password.")
            : low.includes("email not confirmed") ? b("لم يتم تأكيد بريدك بعد. افتح رسالة التأكيد في بريدك.", "Your email is not confirmed yet. Open the confirmation message in your inbox.")
            : m;
          btn.disabled = false;
        }
      };
    }
    return true;
  }


  window.HOME = { renderShell, setActive, page, lang: () => lang, dir,
    /* اللغة الافتراضية من إعدادات المنصة (js/site-settings.js) لمن لم يختر لغة بعد؛ لا تُحفظ كتفضيل */
    setLang(l) { if ((l === "ar" || l === "en") && l !== lang) { lang = l; renderShell(); if (window.LMS) window.LMS.route(); } } };
})();
