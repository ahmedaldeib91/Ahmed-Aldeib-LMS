/* الصفحة العامة: الأيقونات، الرسوم، الترويسة والتذييل، أقسام الرئيسية والصفحات التعريفية.
   يعتمد على window.LMS الذي يوفّره app.js (الحالة والمسارات القديمة للدورات). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const CFG = window.SITE_CFG;
  let lang = (function () { try { return localStorage.getItem("pmlms.lang") || "ar"; } catch (e) { return "ar"; } })();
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
    yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.5v5l4.5-2.5z"/>'
  };
  const ic = (n, s = 22, cls = "") => `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[n] || ""}</svg>`;
  window.ic = ic;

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
    window.COURSES.forEach((c) => {
      items.push({ type: "course", icon: "book", title: c.title, sub: b("دورة", "Course"), href: "#/course/" + c.id, hay: norm(c.title + " " + c.summary) });
      c.lessons.forEach((l, i) => items.push({ type: "lesson", icon: "play", title: l.title, sub: c.title, href: "#/lesson/" + c.id + "/" + i, hay: norm(l.title + " " + c.title) }));
    });
    window.KCATS.forEach((k) => items.push({ type: "cat", icon: k.icon, title: L(k.t), sub: b("مركز المعرفة", "Knowledge Center"), href: "#/knowledge/" + k.slug, hay: norm(k.t.ar + " " + k.t.en) }));
    return items;
  }
  function runSearch(q) {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return searchIndex().filter((it) => terms.every((t) => it.hay.includes(t)));
  }

  /* ---------- مواقع التواصل ---------- */
  const SOC = { whatsapp: ["wa", "WhatsApp"], linkedin: ["in", "LinkedIn"], facebook: ["fb", "Facebook"], instagram: ["ig", "Instagram"], tiktok: ["tt", "TikTok"], youtube: ["yt", "YouTube"] };
  const socList = () => Object.entries(CFG.social).filter(([k, v]) => v && SOC[k]);

  /* ---------- الترويسة والتذييل ---------- */
  const PMETA = { pmp: { track: "core", level: "pro" }, capm: { track: "core", level: "entry" }, rmp: { track: "risk", level: "spec" }, acp: { track: "agile", level: "spec" }, pmicp: { track: "construction", level: "spec" }, pmocp: { track: "pmo", level: "spec" } };
  const TRACKS = () => [
    { id: "core", icon: "clipboard", t: b("إدارة المشاريع", "Project Management") },
    { id: "risk", icon: "shield", t: b("إدارة المخاطر", "Risk Management") },
    { id: "agile", icon: "loop", t: b("الإدارة الرشيقة", "Agile") },
    { id: "construction", icon: "building", t: b("الإنشاءات", "Construction") },
    { id: "pmo", icon: "layers", t: b("مكاتب المشاريع", "PMO") }
  ];
  const LEVEL = (k) => ({ entry: b("تمهيدي", "Foundation"), pro: b("احترافي", "Professional"), spec: b("تخصصي", "Specialist") }[k]);
  const progByTrack = (t) => window.PROGRAMS.filter((p) => PMETA[p.id].track === t);
  const navModel = () => [
    { r: "paths", href: "#/paths", l: b("مسارات التعلم", "Learning Paths") },
    { r: "exams", href: "#/exams", l: b("الاختبارات التجريبية", "Practice Exams") },
    { r: "knowledge", href: "#/knowledge", l: b("مركز المعرفة", "Knowledge Center"), mega: "knowledge", dd: window.KCATS.map((c) => ({ href: "#/knowledge/" + c.slug, l: L(c.t), i: c.icon })) },
    { r: "more", href: "#/about", l: b("المزيد", "More"), mega: "more", dd: [{ href: "#/", l: b("الرئيسية", "Home"), i: "globe" }, { href: "#/blog", l: b("المدونة", "Blog"), i: "file" }, { href: "#/about", l: b("من نحن", "About"), i: "users" }, { href: "#/contact", l: b("تواصل معنا", "Contact"), i: "mail" }] }
  ];
  const allPrograms = () => `<div class="dd allp"><button class="allp-btn btn btn-blue sm dd-t2" type="button" aria-expanded="false" aria-haspopup="true">${ic("layers", 18)}<span>${b("كل البرامج", "All Programs")}</span>${ic("chevron", 16)}</button>
    <div class="mega allpm"><div class="am"><ul class="am-tabs">${TRACKS().map((t, i) => `<li><button type="button" class="am-tab ${i ? "" : "on"}" data-track="${t.id}">${ic(t.icon, 18)}<span>${t.t}</span>${ic("chevron", 14, "flip")}</button></li>`).join("")}</ul>
    <div class="am-panels">${TRACKS().map((t, i) => `<div class="am-p ${i ? "" : "on"}" data-p="${t.id}"><h4>${t.t}</h4><ul class="mega-grid">${progByTrack(t.id).map((p) => `<li><a href="#/program/${p.id}"><span class="mi mb">${p.badge ? `<img src="${esc(p.badge)}" width="40" height="40" alt="" loading="lazy">` : ic("award", 20)}</span><span class="mt"><b>${p.code}</b><small>${L(p.name)}</small></span></a></li>`).join("")}</ul></div>`).join("")}</div></div>
    <a class="mega-all" href="#/programs">${b("عرض جميع البرامج", "View all programs")} ${ic("arrow", 16, "flip")}</a></div></div>`;
  const brandHtml = (cls = "") => `<a class="brand ${cls}" href="#/" aria-label="Ahmed Aldeib"><span class="bmark"><img src="assets/logo-256.jpg" width="46" height="46" alt="" decoding="async"></span><span class="brand-name" dir="ltr">Ahmed <b>Aldeib</b></span></a>`;

  function renderShell() {
    const S = window.LMS.S, nav = navModel();
    document.documentElement.lang = lang; document.documentElement.dir = dir();
    $("#top").innerHTML = `<div class="wrap hdr">${brandHtml()}
      <button class="burger" id="burger" type="button" aria-label="${b("القائمة", "Menu")}" aria-expanded="false" aria-controls="menu">${ic("menu", 24)}</button>
      <div class="menu" id="menu">
        ${allPrograms()}
        <nav class="mainnav" aria-label="${b("التنقل الرئيسي", "Main navigation")}">
          ${nav.map((n) => n.dd ? `<div class="dd"><a href="${n.href}" data-r="${n.r}">${n.l}</a><button class="dd-t" type="button" aria-expanded="false" aria-label="${b("القائمة الفرعية: ", "Submenu: ")}${n.l}">${ic("chevron", 16)}</button>
            <div class="mega ${n.mega}"><ul class="mega-grid">${n.dd.map((d) => `<li><a href="${d.href}"><span class="mi">${ic(d.i, 20)}</span><span class="mt"><b>${d.l}</b>${d.s ? `<small>${d.s}</small>` : ""}</span></a></li>`).join("")}</ul>
            ${n.mega === "knowledge" ? `<a class="mega-all" href="${n.href}">${b("عرض الكل", "View all")} ${ic("arrow", 16, "flip")}</a>` : ""}</div></div>` : `<a href="${n.href}" data-r="${n.r}">${n.l}</a>`).join("")}
        </nav>
        <div class="actions">
          <button class="lang" id="lang" type="button" lang="${lang === "ar" ? "en" : "ar"}" aria-label="${b("Switch to English", "التبديل إلى العربية")}">${ic("globe", 18)}${lang === "ar" ? "EN" : "ع"}</button>
          ${S.name ? `${window.CLOUD && window.CLOUD.isAdmin && window.CLOUD.isAdmin() ? `<a class="btn btn-gold sm" href="#/admin">${ic("shield", 18)} ${b("لوحة الإدارة", "Admin")}</a>` : ""}<a class="btn btn-glass sm" href="#/dashboard">${ic("user", 18)} ${esc(S.name)}</a>` : `<a class="btn btn-gold sm auth-btn" href="#/login">${ic("user", 18)} ${b("دخول / إنشاء حساب", "Login / Sign up")}</a>`}
        </div>
      </div>
    </div><i class="prog" id="prog"></i>`;
    const soc = socList().map(([k, v]) => `<a class="soc-a" href="${esc(v)}" rel="noopener noreferrer" target="_blank" aria-label="${SOC[k][1]}" title="${SOC[k][1]}">${ic(SOC[k][0], 20)}</a>`).join("");
    $("#foot").innerHTML = `<div class="wrap fgrid">
      <div class="fcol fabout">${brandHtml("light")}<p>${b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع.", "A learning platform specialized in preparing and qualifying project management professionals.")}</p>${atpOn() ? atpImg(104, "ft") : ""}${soc ? `<div class="soc">${soc}</div>` : ""}</div>
      <nav class="fcol" aria-label="${b("روابط الموقع", "Site links")}"><h2>${b("التنقل", "Navigation")}</h2>${["#/|" + b("الرئيسية", "Home"), "#/paths|" + b("مسارات التعلم", "Learning Paths"), "#/exams|" + b("الاختبارات التجريبية", "Practice Exams"), "#/blog|" + b("المدونة", "Blog")].map((x) => `<a href="${x.split("|")[0]}">${x.split("|")[1]}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("البرامج التدريبية", "Training programs")}"><h2>${b("البرامج التدريبية", "Training Programs")}</h2>${window.PROGRAMS.map((p) => `<a href="#/program/${p.id}">${p.code}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("مركز المعرفة", "Knowledge center")}"><h2>${b("مركز المعرفة", "Knowledge Center")}</h2>${window.KCATS.slice(0, 5).map((c) => `<a href="#/knowledge/${c.slug}">${L(c.t)}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("عن المنصة", "About")}"><h2>${b("عن المنصة", "About")}</h2><a href="#/about">${b("من نحن", "About")}</a><a href="#/contact">${b("تواصل معنا", "Contact")}</a><a href="#/privacy">${b("سياسة الخصوصية", "Privacy Policy")}</a><a href="#/terms">${b("شروط الاستخدام", "Terms of Use")}</a></nav>
    </div>
    <div class="wrap fcopy"><span>© ${new Date().getFullYear()} Ahmed Aldeib</span><span>${b("PMP وCAPM وPMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP علامات تجارية مملوكة لأصحابها.", "PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are trademarks of their respective owners.")}</span></div>`;
    if (CFG.social.whatsapp) $("#foot").insertAdjacentHTML("beforeend", `<a class="wa-float" href="${esc(CFG.social.whatsapp)}" rel="noopener noreferrer" target="_blank" aria-label="${b("تواصل عبر واتساب", "Chat on WhatsApp")}">${ic("wa", 28)}</a>`);
    bindShell();
  }

  function closeAll() {
    document.querySelectorAll(".dd.open").forEach((d) => { d.classList.remove("open"); $(".dd-t", d).setAttribute("aria-expanded", "false"); });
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
    const map = { program: "", programs: "", search: "", about: "more", blog: "more", contact: "more", "": "" };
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
    const date = a.date ? new Date(a.date).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { year: "numeric", month: "long", day: "numeric" }) : "";
    return `<article class="acard rv">${a.image ? `<img src="${esc(a.image)}" alt="${esc(L(a.title))}" loading="lazy" width="400" height="220">` : `<div class="acard-ph">${ic("file", 32)}</div>`}
      <div class="acard-b">${cat ? `<span class="code">${L(cat.t)}</span>` : ""}<h3>${esc(L(a.title))}</h3><p>${esc(L(a.summary))}</p><div class="meta"><time datetime="${esc(a.date || "")}">${date}</time><a class="more" href="#/blog/${esc(a.slug)}">${b("اقرأ المقال", "Read article")} ${arrow()}</a></div></div></article>`;
  }
  const emptyState = (icon, t, d, href, label) => `<div class="empty rv">${ic(icon, 34)}<h3>${t}</h3><p>${d}</p>${href ? `<a class="btn btn-line sm" href="${href}">${label}</a>` : ""}</div>`;
  const pageHead = (title, lead) => `<section class="phead"><div class="wrap"><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div></section>`;
  const trademark = () => `<p class="note">${b("PMP وCAPM وPMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP علامات تجارية مملوكة لأصحابها، وتُذكر هنا للتعريف بالبرامج فقط.", "PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are trademarks of their respective owners and are mentioned here to describe the programs only.")}</p>`;

  /* ---------- شارات الشهادات ---------- */
  const badgeImg = (p, w, cls = "") => p.badge ? `<img class="pbd ${cls}" src="${esc(p.badge)}" width="${w}" height="${w}" alt="" loading="lazy" decoding="async">` : "";

  /* ---------- شارة الشراكة ---------- */
  const atpOn = () => !!(CFG.partner && CFG.partner.enabled);
  const atpImg = (w, cls = "") => `<img class="atp-badge ${cls}" src="${esc(CFG.partner.badge)}" width="${w}" height="${Math.round(w * 0.992)}" alt="${b("شارة شريك تدريب معتمد من PMI لعام ", "PMI Authorized Training Partner badge ")}${CFG.partner.year}" loading="lazy" decoding="async">`;
  const atpChip = () => atpOn() ? `<div class="atp-chip">${atpImg(68)}<span><b>${b("شريك تدريب معتمد", "Authorized Training Partner")}</b><small>${b("معهد إدارة المشاريع ", "Project Management Institute ")}<bdi dir="ltr">PMI® · ${CFG.partner.year}</bdi></small></span></div>` : "";
  const sPartner = () => atpOn() ? `<section class="partner" aria-labelledby="atp-t"><div class="wrap partner-in"><div class="pbadge rv">${atpImg(210)}</div>
    <div class="ptext rv" style="--d:.1s"><p class="eyebrow">${b("الاعتماد", "Accreditation")}</p><h2 id="atp-t">${L(CFG.partner.name).replace("PMI®", '<bdi dir="ltr">PMI®</bdi>')}</h2>
    <p class="lead">${b("نقدّم برامجنا التدريبية بصفتنا شريك تدريب معتمدًا من معهد إدارة المشاريع لعام " + CFG.partner.year + ".", "We deliver our training programs as an authorized training partner of the Project Management Institute for " + CFG.partner.year + ".")}</p>
    <div class="btn-row"><a class="btn btn-blue" href="#/programs">${b("استكشف البرامج", "Explore programs")} ${arrow()}</a></div></div></div></section>` : "";

  /* ---------- أقسام الرئيسية ---------- */
  const sHero = () => {
    const C = window.COURSES, lessons = C.reduce((a, c) => a + c.lessons.length, 0), qn = C.reduce((a, c) => a + c.quiz.length, 0);
    const stat = (n, t) => `<li><b class="cnt" data-count="${n}">0</b><span>${t}</span></li>`;
    return `<section class="hero2" aria-labelledby="h-title">
      <img class="hero2-img" src="assets/hero-3.webp" alt="${esc(L(CFG.trainer.name))}" width="1659" height="948" fetchpriority="high" decoding="async">
      <div class="hero2-glow" aria-hidden="true"></div><div class="hero2-grid" aria-hidden="true"></div>
      <div class="wrap hero2-in"><div class="hero2-copy">
        <p class="badge"><span class="dot"></span>${b("منصة تعلّم إدارة المشاريع", "Project Management Learning Platform")}</p>
        <h1 id="h-title"><span class="ln">${b("طوّر خبرتك المهنية.", "Develop your professional expertise.")}</span> <span class="ln grad">${b("وارتقِ بمسيرتك في إدارة المشاريع.", "Advance your project management career.")}</span></h1>
        <p class="lead">${b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع، من خلال برامج تدريبية احترافية، ومحتوى تعليمي منظم، واختبارات محاكاة تفاعلية.", "A specialized learning platform preparing and qualifying project management professionals through professional training programs, structured learning content, and interactive practice exams.")}</p>
        <ul class="checks hero-checks">${[b("برامج تدريبية متخصصة في إدارة المشاريع", "Training programs specialized in project management"), b("دروس واختبارات تفاعلية بالعربية", "Interactive lessons and quizzes in Arabic"), b("شهادة إتمام لكل دورة", "A completion certificate for every course")].map((t) => `<li>${ic("check", 18)}${t}</li>`).join("")}</ul>
        <div class="btn-row"><a class="btn btn-gold lg" href="#/programs">${b("استكشف البرامج التدريبية", "Explore Training Programs")} ${arrow()}</a><a class="btn btn-ghost lg" href="#/register">${b("ابدأ رحلتك التعليمية", "Start Your Learning Journey")}</a></div>
        ${atpChip()}
        <ul class="hero-stats">${stat(window.PROGRAMS.length, b("برامج تدريبية", "Training programs"))}${stat(C.length, b("دورات متاحة الآن", "Courses available now"))}${stat(lessons, b("درسًا", "Lessons"))}${stat(qn, b("سؤال تقييم", "Assessment questions"))}</ul>
      </div></div></section>
      <div class="marquee" aria-hidden="true"><div class="mq-track">${[0, 1].map(() => window.PROGRAMS.map((p) => `<span>${p.badge ? `<img class="mq-b" src="${esc(p.badge)}" width="34" height="34" alt="" loading="lazy">` : ""}${p.code}<i></i>${L(p.name)}</span>`).join("")).join("")}</div></div>`;
  };
  function programCard(p, i = 0) {
    const m = PMETA[p.id], n = p.courses.length;
    return `<article class="pcard spot rv" data-track="${m.track}" style="--d:${(i % 3) * 0.08}s"><a class="pcard-art ${p.badge ? "has-badge" : ""}" href="#/program/${p.id}" tabindex="-1" aria-hidden="true">${progArt(p.art)}${badgeImg(p, 150)}</a>
      <div class="pcard-b"><div class="tags"><span class="code">${p.code}</span><span class="lvl">${LEVEL(m.level)}</span></div><h3>${L(p.name)}</h3><p class="clamp">${L(p.desc)}</p>
      <ul class="pmeta"><li>${ic("book", 16)}${b(n + " دورات تمهيدية متاحة", n + " foundation course" + (n > 1 ? "s" : "") + " available")}</li><li>${ic("calendar", 16)}${b("التحضير الكامل قيد الإعداد", "Full preparation in development")}</li></ul>
      <a class="btn btn-line sm block" href="#/program/${p.id}" aria-label="${b("عرض البرنامج", "View program")} ${p.code}">${b("عرض البرنامج", "View Program")} ${arrow()}</a></div></article>`;
  }
  const pills = () => `<div class="pills" role="group" aria-label="${b("تصفية البرامج", "Filter programs")}"><button type="button" class="pill on" data-f="all">${b("الكل", "All")}</button>${TRACKS().map((t) => `<button type="button" class="pill" data-f="${t.id}">${t.t}</button>`).join("")}</div>`;
  const sPrograms = () => `<section class="sec dk" id="programs"><div class="wrap">${secHead(b("البرامج التدريبية", "Training Programs"), b("استكشف برامجنا الأبرز", "Explore our top programs"), b("اختر البرنامج الأقرب لهدفك المهني وتعرّف على تفاصيله.", "Choose the program closest to your career goal and explore its details."))}
    ${pills()}<div class="grid3" id="pgrid">${window.PROGRAMS.map(programCard).join("")}</div>${trademark()}</div></section>`;
  const sCourses = () => {
    const C = window.COURSES;
    return `<section class="sec"><div class="wrap">${secHead(b("ابدأ الآن", "Start Now"), b("دورات تأسيسية متاحة اليوم", "Foundation courses available today"), b("أربع دورات كاملة بدروس واختبارات وشهادة إتمام، بالعربية.", "Four complete courses with lessons, quizzes and a completion certificate, in Arabic."))}
    <div class="grid4">${C.map((c, i) => { const p = window.LMS.pct(c); return `<a class="ccard spot rv" style="--d:${i * 0.07}s;--c:${c.color}" href="#/course/${c.id}"><span class="cic">${ic({ pm101: "clipboard", pm201: "calendar", pm301: "shield", pm401: "loop" }[c.id] || "book", 26)}</span><span class="tags"><span class="lvl" lang="ar">${c.level}</span></span><h3 lang="ar" dir="rtl">${c.title}</h3><p class="clamp" lang="ar" dir="rtl">${c.summary}</p>
      <ul class="pmeta"><li>${ic("play", 16)}${b(c.lessons.length + " دروس", c.lessons.length + " lessons")}</li><li>${ic("check", 16)}${b(c.quiz.length + " أسئلة", c.quiz.length + " questions")}</li></ul>
      ${p ? `<div class="bar-p"><i style="width:${p}%"></i></div>` : ""}<span class="more">${p ? b("تابع التعلم", "Continue") : b("ابدأ الدورة", "Start course")} <span class="go">${arrow()}</span></span></a>`; }).join("")}</div></div></section>`;
  };
  const ROLES = () => [
    { i: "users", t: b("مبتدئ في إدارة المشاريع", "New to project management"), d: b("ابدأ بالأساسيات والمصطلحات والعمليات.", "Start with the basics, terminology and processes."), p: "capm" },
    { i: "clipboard", t: b("مدير مشاريع", "Project manager"), d: b("طوّر قيادتك لمشاريع بمنهجيات متنوعة.", "Advance your leadership across varied delivery approaches."), p: "pmp" },
    { i: "shield", t: b("مدير مخاطر", "Risk manager"), d: b("تحديد المخاطر وتحليلها وتخطيط الاستجابة.", "Identify, analyze and plan responses to risk."), p: "rmp" },
    { i: "loop", t: b("ممارس رشيق", "Agile practitioner"), d: b("Scrum وKanban والتفكير الرشيق.", "Scrum, Kanban and agile thinking."), p: "acp" },
    { i: "building", t: b("مدير مشاريع إنشائية", "Construction project manager"), d: b("تخطيط وتكلفة وجودة في بيئة المواقع.", "Planning, cost and quality in a site environment."), p: "pmicp" },
    { i: "layers", t: b("مكتب إدارة المشاريع", "PMO professional"), d: b("الحوكمة ودعم التنفيذ ومواءمة الاستراتيجية.", "Governance, delivery support and strategic alignment."), p: "pmocp" }
  ];
  const sRoles = () => `<section class="sec tint"><div class="wrap">${secHead(b("مسارك المهني", "Your Career Path"), b("اختر المسار المناسب لدورك", "Choose the path that suits your role"), b("حدّد دورك الحالي أو الذي تطمح إليه لنقترح عليك البرنامج الأنسب.", "Pick your current or target role and we'll point you to the right program."))}
    <div class="grid3">${ROLES().map((r, i) => { const p = window.PROGRAMS.find((x) => x.id === r.p); return `<a class="role spot rv" style="--d:${(i % 3) * 0.07}s" href="#/program/${p.id}"><span class="bico">${ic(r.i, 26)}</span><span class="rt"><b>${r.t}</b><small>${r.d}</small></span><span class="code">${p.code}</span><span class="go2">${arrow()}</span></a>`; }).join("")}</div></div></section>`;
  const sBenefits = () => `<section class="sec"><div class="wrap">${secHead(b("لماذا تختارنا", "Why Choose Us"), b("تعلّم منظّم يخدم هدفك المهني", "Structured learning that serves your career goal"))}
    <div class="bento">${window.BENEFITS.map((x, i) => `<article class="benefit spot rv" style="--d:${(i % 3) * 0.08}s"><span class="bn">0${i + 1}</span><span class="bico">${ic(x.icon, 28)}</span><h3>${L(x.t)}</h3><p>${L(x.d)}</p></article>`).join("")}</div></div></section>`;
  const sJourney = () => `<section class="sec dk journey"><div class="wrap">${secHead(b("رحلة التعلم", "Learning Journey"), b("أربع خطوات نحو التميّز", "Four steps to excellence"))}
    <ol class="steps4 rv">${window.STEPS.map((x, i) => `<li><span class="sico">${ic(x.icon, 28)}<em>${i + 1}</em></span><h3>${L(x.t)}</h3><p>${L(x.d)}</p></li>`).join("")}</ol></div></section>`;
  function trainerBlock() {
    const T = CFG.trainer, nm = L(T.name);
    return `<div class="trainer"><figure class="tphoto rv" id="tphoto"><img src="${esc(T.photo)}" alt="${esc(nm)}" width="640" height="800" loading="lazy" decoding="async"><div class="tph-ph" hidden>${ic("camera", 36)}<span>${b("صورة المدرب", "Trainer photo")}</span></div></figure>
      <div class="tbody rv" style="--d:.1s"><h3>${nm}</h3><p class="tlead">${b("مهندس مدني ومدرّب متخصص في إدارة المشاريع.", "Civil engineer and specialized project management trainer.")}</p>
      <h4>${b("مجالات الخبرة", "Areas of Expertise")}</h4><ul class="areas">${T.areas.map((a) => `<li>${ic(a.icon, 18)}${L(a)}</li>`).join("")}</ul>
      <h4>${b("المؤهلات والشهادات", "Qualifications & Credentials")}</h4>
      ${T.credentials.length ? `<ul class="creds">${T.credentials.map((c) => `<li>${ic("check", 18)}${L(c)}</li>`).join("")}</ul>` : `<p class="muted">${b("ستُعرض هنا المؤهلات والشهادات الموثّقة فور اعتمادها.", "Verified qualifications and credentials will be listed here once confirmed.")}</p>`}</div></div>`;
  }
  const sTrainer = () => `<section class="sec dk trainer-sec"><div class="wrap">${secHead(b("عن المدرّب", "About the Trainer"), b("تعرّف على مدرّبك", "Meet your trainer"))}${trainerBlock()}</div></section>`;
  const sKnowledge = () => `<section class="sec"><div class="wrap">${secHead(b("مركز المعرفة", "Knowledge Center"), b("مصادر ومقالات في كل مجال", "Resources and articles across every field"))}
    <div class="grid4">${window.KCATS.map((c, i) => `<a class="kcat spot rv" style="--d:${(i % 4) * 0.06}s" href="#/knowledge/${c.slug}"><span class="bico">${ic(c.icon, 24)}</span><span>${L(c.t)}</span>${arrow()}</a>`).join("")}</div></div></section>`;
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
    const fmt = (n) => Number(n).toLocaleString(lang === "ar" ? "ar-EG" : "en-US");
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
    const h = $(".hero2"); if (h) requestAnimationFrame(() => h.classList.add("go"));
  }

  function bindPage(root) {
    root.querySelectorAll(".faq-q").forEach((q) => q.onclick = () => { const o = q.getAttribute("aria-expanded") !== "true"; q.setAttribute("aria-expanded", o); q.closest(".faq-i").classList.toggle("open", o); $("#" + q.getAttribute("aria-controls")).hidden = !o; });
    const img = $("#tphoto img", root);
    if (img) { const fail = () => { img.hidden = true; $(".tph-ph", root).hidden = false; }; img.addEventListener("error", fail); if (img.complete && img.naturalWidth === 0) fail(); }
    root.querySelectorAll(".pills .pill").forEach((p) => p.onclick = () => {
      root.querySelectorAll(".pills .pill").forEach((x) => x.classList.toggle("on", x === p));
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
    return `<form id="authf" data-cloud="${on ? 1 : 0}" data-reg="${reg ? 1 : 0}">${reg || !on ? `<label for="an">${b("الاسم الكامل", "Full name")}</label><input id="an" type="text" maxlength="60" required autocomplete="name">` : ""}${on ? `<label for="ae">${b("البريد الإلكتروني", "Email")}</label><input id="ae" type="email" required autocomplete="email" dir="ltr"><label for="ap">${b("كلمة المرور", "Password")}</label><input id="ap" type="password" minlength="8" required autocomplete="${reg ? "new-password" : "current-password"}" dir="ltr">` : ""}<p class="muted" id="aerr" role="alert"></p><button class="btn btn-gold" type="submit">${title}</button></form>`;
  }

  /* ---------- الصفحات ---------- */
  function page(name, arg, view) {
    if (name === "admin") { adminPage(view); return true; }
    const LMS = window.LMS, S = LMS.S;
    let html = "", title = "", desc = "";
    switch (name) {
      case "": case "home":
        html = sHero() + sPartner() + sPrograms() + sCourses() + sRoles() + sBenefits() + sJourney() + sTrainer() + sKnowledge() + sArticles() + sFaq() + sCta();
        desc = b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع: برامج تدريبية، محتوى منظم، واختبارات محاكاة تفاعلية.", "A learning platform for project management professionals: training programs, structured content and interactive practice exams.");
        break;
      case "programs":
        title = b("البرامج التدريبية", "Training Programs");
        html = pageHead(title, b("ستة برامج تغطي المسارات الرئيسية لمحترفي إدارة المشاريع.", "Six programs covering the main paths for project management professionals.")) + `<section class="sec"><div class="wrap">${pills()}<div class="grid3" id="pgrid">${window.PROGRAMS.map(programCard).join("")}</div>${trademark()}</div></section>`;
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
        const m = PMETA[p.id], cs = p.courses.map((id) => LMS.course(id)).filter(Boolean);
        const skills = [...new Set(cs.flatMap((c) => c.outcomes))];
        const feats = [b("دروس منظمة بالعربية بأمثلة وجداول ومعادلات", "Structured Arabic lessons with examples, tables and formulas"), b("اختبارات تفاعلية بنتيجة فورية وشرح لكل إجابة", "Interactive quizzes with instant results and explanations"), b("أدوات حساب: القيمة المكتسبة وPERT ودرجة الخطر", "Calculators: earned value, PERT and risk score"), b("تتبّع التقدم وشهادة إتمام لكل دورة", "Progress tracking and a completion certificate per course")];
        const first = cs[0];
        html = `<section class="phead dark pdhero"><div class="wrap"><nav class="crumbs" aria-label="breadcrumb"><a href="#/">${b("الرئيسية", "Home")}</a><span>/</span><a href="#/programs">${b("البرامج", "Programs")}</a><span>/</span><span>${p.code}</span></nav>
          <div class="pd"><div><div class="tags"><span class="code">${p.code}</span><span class="lvl">${LEVEL(m.level)}</span></div><h1>${L(p.name)}</h1><p class="lead">${L(p.desc)}</p>${atpChip()}
          <ul class="checks">${feats.map((f) => `<li>${ic("check", 18)}${f}</li>`).join("")}</ul>
          <div class="btn-row"><a class="btn btn-gold lg" href="#/course/${first.id}">${b("ابدأ بالدورات التأسيسية", "Start foundation courses")} ${arrow()}</a><a class="btn btn-ghost lg" href="#/register">${b("إنشاء حساب", "Create Account")}</a></div></div>
          <div class="pd-art ${p.badge ? "has-badge" : ""}" role="img" aria-label="${p.code} ${b("شارة الشهادة", "certification badge")}">${progArt(p.art)}${badgeImg(p, 260)}</div></div></div></section>
        <nav class="subnav" aria-label="${b("أقسام الصفحة", "Page sections")}"><div class="wrap">${[["ov", b("نظرة عامة", "Overview")], ["sk", b("المهارات", "Skills")], ["cu", b("المنهج", "Curriculum")], ["ex", b("الامتحان والشهادة", "Exam & Certification")], ["fq", b("الأسئلة", "FAQ")]].map(([id, l], i) => `<button type="button" class="${i ? "" : "on"}" data-go="pd-${id}">${l}</button>`).join("")}</div></nav>
        <section class="sec pdbody"><div class="wrap pdgrid"><div class="pdmain">
          <div id="pd-ov" class="pds"><h2>${b("نظرة عامة", "Overview")}</h2><p>${L(p.desc)}</p><h3>${b("لمن هذا البرنامج؟", "Who is it for?")}</h3><p>${L(p.audience)}</p></div>
          <div id="pd-sk" class="pds"><h2>${b("المهارات التي ستكتسبها", "Skills you will gain")}</h2><p class="muted">${b("من الدورات التأسيسية المتاحة حاليًا.", "From the foundation courses available now.")}</p><ul class="chips2">${skills.map((s) => `<li lang="ar" dir="rtl">${ic("check", 16)}${s}</li>`).join("")}</ul></div>
          <div id="pd-cu" class="pds"><h2>${b("المنهج المتاح الآن", "Curriculum available now")}</h2>${cs.map((c, ci) => `<details class="cur" ${ci === 0 ? "open" : ""}><summary><span class="cic sm" style="--c:${c.color}">${ic("book", 18)}</span><span lang="ar" dir="rtl"><b>${c.title}</b><small>${c.level} · ${c.lessons.length} دروس · ${LMS.N(c.hours)} ساعات</small></span>${ic("chevron", 18)}</summary><ol lang="ar" dir="rtl">${c.lessons.map((l, i) => `<li><a href="#/lesson/${c.id}/${i}">${l.title}<small>${LMS.N(l.mins)} دقيقة</small></a></li>`).join("")}<li><a href="#/quiz/${c.id}">الاختبار النهائي<small>${c.quiz.length} أسئلة</small></a></li></ol></details>`).join("")}</div>
          <div id="pd-ex" class="pds"><h2>${b("الامتحان والشهادة", "Exam & Certification")}</h2><p>${b("شروط الأهلية وتفاصيل الامتحان تحددها الجهة المانحة للشهادة. سنضيف هنا ملخصًا موثّقًا فور اعتماده، وستحصل على شهادة إتمام عن كل دورة تُكملها على المنصة.", "Eligibility and exam details are set by the credential's issuing body. A verified summary will be added here once confirmed; you earn a completion certificate for every course you finish on the platform.")}</p>${trademark()}</div>
          <div id="pd-fq" class="pds"><h2>${b("الأسئلة الشائعة", "FAQ")}</h2><div class="faq">${[1, 3, 5].map((k, i) => { const f = window.FAQS[k]; return `<div class="faq-i open"><h3><button type="button" class="faq-q" id="pq${i}" aria-expanded="true" aria-controls="pa${i}"><span>${L(f.q)}</span>${ic("plus", 20)}</button></h3><div class="faq-a" id="pa${i}" role="region" aria-labelledby="pq${i}"><p>${L(f.a)}</p></div></div>`; }).join("")}</div></div>
        </div>
        <aside class="pdaside"><div class="sidecard"><h3>${b("ابدأ رحلتك", "Begin your journey")}</h3><ul class="facts"><li>${ic("award", 18)}<span>${LEVEL(m.level)}</span></li><li>${ic("book", 18)}<span>${b(cs.length + " دورات تمهيدية متاحة", cs.length + " foundation course(s) available")}</span></li><li>${ic("calendar", 18)}<span>${b("التحضير الكامل قيد الإعداد", "Full preparation in development")}</span></li></ul>
          <a class="btn btn-gold block" href="#/course/${first.id}">${b("ابدأ الآن", "Start now")} ${arrow()}</a><a class="btn btn-line block" href="#/paths">${b("مسارات التعلم", "Learning paths")}</a></div>
          <div class="sidecard alt"><h3>${b("برامج أخرى", "Other programs")}</h3><ul class="olist">${window.PROGRAMS.filter((x) => x.id !== p.id).slice(0, 4).map((x) => `<li><a href="#/program/${x.id}"><b>${x.code}</b><small>${L(x.name)}</small></a></li>`).join("")}</ul></div></aside></div></section>`;
        break;
      }
      case "paths": {
        title = b("مسارات التعلم", "Learning Paths");
        html = pageHead(title, b("مسار تأسيسي متدرج في إدارة المشاريع: أربع دورات متاحة الآن للبدء بها بالترتيب.", "A progressive foundation path in project management: four courses available now, to follow in order.")) + `<section class="sec"><div class="wrap narrow"><ol class="path">${LMS.COURSES.map((c, i) => `<li><span class="num">${i + 1}</span><div><h3>${c.title}</h3><p lang="ar" dir="rtl">${c.summary}</p><p class="meta" lang="ar" dir="rtl">${c.level} · ${c.lessons.length} دروس · ${LMS.N(c.hours)} ساعات${LMS.pct(c) ? " · " + LMS.N(LMS.pct(c)) + "٪" : ""}</p><a class="more" href="#/course/${c.id}">${b("ابدأ الدورة", "Open course")} ${arrow()}</a></div></li>`).join("")}</ol></div></section>`;
        break;
      }
      case "exams":
        title = b("الاختبارات التجريبية", "Practice Exams");
        html = pageHead(title, b("اختبارات تفاعلية بنتيجة فورية وشرح لكل إجابة. اختبارات محاكاة الشهادات الكاملة قيد الإعداد.", "Interactive quizzes with instant results and explanations. Full certification simulations are in development.")) + `<section class="sec"><div class="wrap narrow"><ul class="clist">${LMS.COURSES.map((c) => { const q = S.quiz[c.id]; return `<li><a href="#/quiz/${c.id}"><span class="bico">${ic("check", 22)}</span><span><b>${c.title}</b><small lang="ar" dir="rtl">${c.quiz.length} أسئلة${q ? " · أفضل نتيجة " + LMS.N(q.score) + "٪" : ""}</small></span>${arrow()}</a></li>`; }).join("")}</ul></div></section>`;
        break;
      case "knowledge": {
        const cat = window.KCATS.find((c) => c.slug === arg);
        title = cat ? L(cat.t) : b("مركز المعرفة", "Knowledge Center");
        const list = window.ARTICLES.filter((a) => !cat || a.category === cat.slug);
        html = pageHead(title, b("مصادر ومقالات في إدارة المشاريع وما يتصل بها.", "Resources and articles on project management and related fields.")) + `<section class="sec"><div class="wrap"><div class="grid4 cats">${window.KCATS.map((c) => `<a class="kcat ${cat && cat.slug === c.slug ? "on" : ""}" href="#/knowledge/${c.slug}"><span class="bico">${ic(c.icon, 24)}</span><span>${L(c.t)}</span></a>`).join("")}</div>
          <div class="gap">${list.length ? `<div class="grid3">${list.map(articleCard).join("")}</div>` : emptyState("file", b("لا توجد مقالات في هذا القسم بعد", "No articles in this category yet"), b("سيظهر المحتوى هنا فور نشره.", "Content will appear here once published."))}</div></div></section>`;
        break;
      }
      case "blog":
        title = b("المدونة", "Blog");
        html = pageHead(title, b("آخر ما نُشر.", "Latest publications.")) + `<section class="sec"><div class="wrap">${window.ARTICLES.length ? `<div class="grid3">${window.ARTICLES.map(articleCard).join("")}</div>` : emptyState("file", b("لا توجد مقالات منشورة بعد", "No articles published yet"), b("سنعلن عن المقالات هنا فور نشرها.", "Articles will be announced here as soon as they are published."), "#/knowledge", b("تصفّح مركز المعرفة", "Browse the Knowledge Center"))}</div></section>`;
        break;
      case "about":
        title = b("من نحن", "About");
        html = pageHead(title, b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع.", "A learning platform specialized in preparing and qualifying project management professionals.")) + `<section class="sec"><div class="wrap">${trainerBlock()}</div></section>`;
        break;
      case "contact": {
        title = b("تواصل معنا", "Contact");
        const c = CFG.contact, rows = [["mail", b("البريد الإلكتروني", "Email"), c.email, "mailto:" + c.email], ["phone", b("الهاتف", "Phone"), c.phone, "tel:" + c.phone], ["phone", "WhatsApp", c.whatsapp, "https://wa.me/" + String(c.whatsapp).replace(/\D/g, "")], ["globe", b("العنوان", "Address"), c.address, ""]].filter((r) => r[2]).concat(socList().map(([k, v]) => [SOC[k][0], SOC[k][1], v.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), v]));
        html = pageHead(title, b("يسعدنا تواصلك.", "We would be glad to hear from you.")) + `<section class="sec"><div class="wrap narrow">${rows.length ? `<ul class="clist">${rows.map((r) => `<li>${r[3] ? `<a href="${esc(r[3])}">` : "<div>"}<span class="bico">${ic(r[0], 22)}</span><span><b>${r[1]}</b><small dir="ltr">${esc(r[2])}</small></span>${r[3] ? "</a>" : "</div>"}</li>`).join("")}</ul>` : emptyState("mail", b("قنوات التواصل قيد الاعتماد", "Contact channels are being confirmed"), b("ستظهر بيانات التواصل الرسمية هنا فور اعتمادها. يمكنك في الأثناء الاطلاع على الأسئلة الشائعة.", "Official contact details will appear here as soon as they are confirmed. Meanwhile, see the FAQ."), "#/", b("العودة للرئيسية", "Back to home"))}</div></section>`;
        break;
      }
      case "privacy": case "terms": {
        const pv = name === "privacy";
        title = pv ? b("سياسة الخصوصية", "Privacy Policy") : b("شروط الاستخدام", "Terms of Use");
        html = pageHead(title, b("نسخة مبدئية تصف الوضع الحالي للمنصة.", "An interim version describing the platform's current state.")) + `<section class="sec"><div class="wrap narrow prose">${pv
          ? `<p>${b("يحفظ الموقع اسمك وتقدمك ونتائج اختباراتك داخل متصفحك على جهازك فقط، ولا يرسلها إلى خادم. يمكنك حذفها من لوحتك في أي وقت.", "The site stores your name, progress and quiz results in your own browser on your device only, and does not send them to a server. You can delete them from your dashboard at any time.")}</p><p>${b("يُحمَّل الخطان من خدمة Google Fonts، وقد تتلقى تلك الخدمة عنوان IP الخاص بك عند التحميل.", "The fonts are loaded from Google Fonts, which may receive your IP address when loading.")}</p><p class="muted">${b("ستُحدَّث هذه السياسة عند إضافة الحسابات والتخزين السحابي.", "This policy will be updated when accounts and cloud storage are added.")}</p>`
          : `<p>${b("المحتوى التعليمي مقدَّم لأغراض التعلم العام، ولا يضمن اجتياز أي اختبار شهادة.", "Learning content is provided for general education and does not guarantee passing any certification exam.")}</p><p>${b("العلامات التجارية المذكورة مملوكة لأصحابها. تُعرض شارة شريك التدريب المعتمد لـPMI بصفة الاعتماد المذكورة فقط، ولا تعني أي تمثيل رسمي آخر.", "Trademarks mentioned belong to their owners. The PMI Authorized Training Partner badge is shown for the stated accreditation only and implies no other official representation.")}</p><p class="muted">${b("ستُنشر الشروط الكاملة قبل إطلاق الحسابات والتسجيل في البرامج.", "Full terms will be published before accounts and program enrollment launch.")}</p>`}</div></section>`;
        break;
      }
      case "login": case "register": {
        const reg = name === "register";
        title = reg ? b("إنشاء حساب", "Create Account") : b("تسجيل الدخول", "Login");
        html = `<section class="sec auth"><div class="wrap"><div class="authbox"><div class="authtabs" role="tablist"><a role="tab" href="#/register" aria-selected="${reg}">${b("إنشاء حساب", "Create Account")}</a><a role="tab" href="#/login" aria-selected="${!reg}">${b("تسجيل الدخول", "Login")}</a></div><h1>${title}</h1>${S.name ? `<p>${b("أنت مسجّل باسم", "You are signed in as")} <b>${esc(S.name)}</b>.</p><div class="btn-row"><a class="btn btn-gold" href="#/dashboard">${b("لوحتي", "My dashboard")}</a></div>` : `<p class="muted">${window.CLOUD && window.CLOUD.enabled ? (reg ? b("أنشئ حسابك بالبريد الإلكتروني ليُحفظ تقدمك ونتائجك على حسابك.", "Create your account with email so your progress and results are saved to it.") : b("ادخل ببريدك الإلكتروني لمتابعة تقدمك من أي جهاز.", "Log in with your email to continue your progress on any device.")) : b("أدخل اسمك للبدء. يُحفظ تقدمك على جهازك حاليًا.", "Enter your name to begin. Your progress is stored on your device for now.")}</p>
          ${cloudForm(reg, title)}`}</div></div></section>`;
        break;
      }
      default: return false;
    }
    view.innerHTML = html;
    setMeta(title, desc);
    faqLd(name === "" || name === "home");
    bindPage(view);
    const f = $("#authf", view);
    if (f) {
      ($("#an") || $("#ae")).focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const nm = $("#an") ? $("#an").value.trim() : "";
        if (f.dataset.cloud !== "1") { if (nm) LMS.setName(nm); return; }
        const err = $("#aerr"), btn = f.querySelector("button"); err.textContent = ""; btn.disabled = true;
        try {
          const em = $("#ae").value.trim(), pw = $("#ap").value;
          const r = f.dataset.reg === "1" ? await window.CLOUD.signUp(em, pw, nm) : await window.CLOUD.signIn(em, pw);
          if (r.error) throw r.error;
          if (!r.data.session) { err.textContent = b("تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول.", "Check your email to confirm your account, then log in."); btn.disabled = false; return; }
          await LMS.afterAuth(r.data.session.user);
        } catch (x) {
          const m = String((x && x.message) || x), low = m.toLowerCase();
          err.textContent = low.includes("rate limit") ? b("تم تجاوز الحد المؤقت لرسائل التأكيد. انتظر قليلًا ثم أعد المحاولة، أو تواصل معنا عبر واتساب.", "The temporary limit for confirmation emails was reached. Please wait a bit and try again, or contact us on WhatsApp.")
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


  /* ---------- لوحة الإدارة (للمدير فقط، والأمان الفعلي في سياسات RLS) ---------- */
  async function adminPage(view) {
    const C = window.CLOUD, title = b("لوحة الإدارة", "Admin Dashboard");
    setMeta(title); faqLd(false);
    const wrapSec = (inner) => pageHead(title, b("إدارة المتعلمين والمقالات.", "Manage learners and articles.")) + '<section class="sec"><div class="wrap">' + inner + "</div></section>";
    if (!(C && C.enabled && C.user)) { view.innerHTML = wrapSec(emptyState("lock", b("سجّل الدخول أولًا", "Please log in first"), b("هذه الصفحة للمدير فقط.", "This page is for the administrator only."), "#/login", b("تسجيل الدخول", "Login"))); return; }
    view.innerHTML = wrapSec('<p class="muted">' + b("جارٍ التحميل…", "Loading…") + "</p>");
    await C.loadProfile();
    if (!C.isAdmin()) { view.innerHTML = wrapSec(emptyState("lock", b("صلاحية غير كافية", "Not authorized"), b("هذا الحساب ليس مديرًا.", "This account is not an administrator."), "#/", b("الرئيسية", "Home"))); return; }
    const db = C.client;
    const [pr, lp, qr, ar] = await Promise.all([
      db.from("profiles").select("id,full_name,email,role,created_at").order("created_at", { ascending: false }),
      db.from("lesson_progress").select("user_id"),
      db.from("quiz_results").select("user_id,passed"),
      db.from("articles").select("slug,category,title_ar,is_published,published_at").order("published_at", { ascending: false, nullsFirst: true })
    ]);
    const users = pr.data || [], lessons = {}, passed = {};
    (lp.data || []).forEach((r) => { lessons[r.user_id] = (lessons[r.user_id] || 0) + 1; });
    (qr.data || []).forEach((r) => { if (r.passed) passed[r.user_id] = (passed[r.user_id] || 0) + 1; });
    const arts = ar.data || [], fmt = (d) => d ? new Date(d).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB") : "—";
    const stat = (n, t) => '<div class="astat"><b>' + n + "</b><span>" + t + "</span></div>";
    const html = '<div class="astats">' + stat(users.length, b("متعلمون مسجَّلون", "Registered learners")) + stat((lp.data || []).length, b("دروس مكتملة", "Lessons completed")) + stat((qr.data || []).filter((r) => r.passed).length, b("اختبارات ناجحة", "Quizzes passed")) + stat(arts.length, b("مقالات", "Articles")) + "</div>" +
      "<h2>" + b("المتعلمون", "Learners") + '</h2><div class="tblw"><table class="tbl"><thead><tr><th>' + b("الاسم", "Name") + "</th><th>" + b("البريد", "Email") + "</th><th>" + b("الدور", "Role") + "</th><th>" + b("الدروس", "Lessons") + "</th><th>" + b("الاختبارات", "Quizzes") + "</th><th>" + b("التسجيل", "Joined") + "</th></tr></thead><tbody>" +
      (users.length ? users.map((u) => "<tr><td>" + esc(u.full_name || "—") + '</td><td dir="ltr">' + esc(u.email || "—") + "</td><td>" + (u.role === "admin" ? '<span class="code">admin</span>' : esc(u.role)) + "</td><td>" + (lessons[u.id] || 0) + "</td><td>" + (passed[u.id] || 0) + "</td><td>" + fmt(u.created_at) + "</td></tr>").join("") : '<tr><td colspan="6">' + b("لا يوجد متعلمون بعد.", "No learners yet.") + "</td></tr>") + "</tbody></table></div>" +
      '<h2 style="margin-top:44px">' + b("المقالات", "Articles") + '</h2><form id="artf" class="artf"><div class="fgrid3">' +
      '<div><label for="a-t">' + b("العنوان (عربي)", "Title (Arabic)") + '</label><input id="a-t" type="text" required maxlength="140"></div>' +
      '<div><label for="a-s">' + b("المعرّف (slug)", "Slug") + '</label><input id="a-s" type="text" required pattern="[a-z0-9-]+" dir="ltr" placeholder="my-first-article"></div>' +
      '<div><label for="a-c">' + b("القسم", "Category") + '</label><select id="a-c">' + window.KCATS.map((k) => '<option value="' + k.slug + '">' + esc(L(k.t)) + "</option>").join("") + "</select></div></div>" +
      '<label for="a-m" style="margin-top:12px">' + b("ملخص", "Summary") + '</label><input id="a-m" type="text" maxlength="300">' +
      '<label for="a-i" style="margin-top:12px">' + b("رابط الصورة (اختياري)", "Image URL (optional)") + '</label><input id="a-i" type="text" dir="ltr" placeholder="https://…">' +
      '<label class="chk"><input id="a-p" type="checkbox"> ' + b("نشر الآن", "Publish now") + '</label><p id="a-e" class="muted" role="alert"></p><button class="btn btn-gold" type="submit">' + b("إضافة المقال", "Add article") + "</button></form>" +
      '<div class="tblw"><table class="tbl"><thead><tr><th>' + b("العنوان", "Title") + "</th><th>" + b("القسم", "Category") + "</th><th>" + b("الحالة", "Status") + "</th><th></th></tr></thead><tbody>" +
      (arts.length ? arts.map((x) => "<tr><td>" + esc(x.title_ar) + "</td><td>" + esc(x.category) + "</td><td>" + (x.is_published ? b("منشور", "Published") : b("مسودة", "Draft")) + '</td><td class="acts"><button class="btn btn-line sm" data-act="toggle" data-slug="' + esc(x.slug) + '" data-pub="' + (x.is_published ? 1 : 0) + '">' + (x.is_published ? b("إلغاء النشر", "Unpublish") : b("نشر", "Publish")) + '</button> <button class="btn btn-line sm" data-act="del" data-slug="' + esc(x.slug) + '">' + b("حذف", "Delete") + "</button></td></tr>").join("") : '<tr><td colspan="4">' + b("لا توجد مقالات.", "No articles.") + "</td></tr>") + "</tbody></table></div>";
    view.innerHTML = wrapSec(html);
    const reload = () => adminPage(view);
    $("#artf", view).onsubmit = async (e) => {
      e.preventDefault(); const err = $("#a-e", view); err.textContent = "";
      const pub = $("#a-p", view).checked;
      const { error } = await db.from("articles").insert({ slug: $("#a-s", view).value.trim(), category: $("#a-c", view).value, title_ar: $("#a-t", view).value.trim(), summary_ar: $("#a-m", view).value.trim() || null, image_url: $("#a-i", view).value.trim() || null, is_published: pub, published_at: pub ? new Date().toISOString() : null });
      if (error) { err.textContent = error.message; return; }
      await C.loadArticles(); reload();
    };
    view.querySelectorAll("[data-act]").forEach((bt) => bt.onclick = async () => {
      const slug = bt.dataset.slug;
      if (bt.dataset.act === "del") { if (!confirm(b("حذف هذا المقال نهائيًا؟", "Delete this article permanently?"))) return; await db.from("articles").delete().eq("slug", slug); }
      else { const on = bt.dataset.pub !== "1"; await db.from("articles").update({ is_published: on, published_at: on ? new Date().toISOString() : null }).eq("slug", slug); }
      await C.loadArticles(); reload();
    });
  }

  window.HOME = { renderShell, setActive, page, lang: () => lang, dir };
})();
