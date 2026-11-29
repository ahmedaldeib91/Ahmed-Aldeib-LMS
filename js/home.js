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
    calc2: '<path d="M4 20V4M4 20h16"/>'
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

  /* ---------- الترويسة والتذييل ---------- */
  const navModel = () => [
    { r: "home", href: "#/", l: b("الرئيسية", "Home") },
    { r: "programs", href: "#/programs", l: b("البرامج التدريبية", "Training Programs"), mega: "programs", dd: window.PROGRAMS.map((p) => ({ href: "#/program/" + p.id, l: p.code, s: L(p.name), i: "award" })) },
    { r: "paths", href: "#/paths", l: b("مسارات التعلم", "Learning Paths") },
    { r: "exams", href: "#/exams", l: b("الاختبارات التجريبية", "Practice Exams") },
    { r: "knowledge", href: "#/knowledge", l: b("مركز المعرفة", "Knowledge Center"), mega: "knowledge", dd: window.KCATS.map((c) => ({ href: "#/knowledge/" + c.slug, l: L(c.t), i: c.icon })) },
    { r: "blog", href: "#/blog", l: b("المدونة", "Blog") },
    { r: "about", href: "#/about", l: b("من نحن", "About") },
    { r: "contact", href: "#/contact", l: b("تواصل معنا", "Contact") }
  ];
  const brandHtml = (cls = "") => `<a class="brand ${cls}" href="#/"><img src="assets/logo.svg" width="42" height="42" alt=""><span class="brand-name" dir="ltr">Ahmed Aldeib <b>LMS</b></span></a>`;

  function renderShell() {
    const S = window.LMS.S, nav = navModel();
    document.documentElement.lang = lang; document.documentElement.dir = dir();
    $("#top").innerHTML = `<div class="wrap hdr">${brandHtml()}
      <button class="burger" id="burger" type="button" aria-label="${b("القائمة", "Menu")}" aria-expanded="false" aria-controls="menu">${ic("menu", 24)}</button>
      <div class="menu" id="menu">
        <nav class="mainnav" aria-label="${b("التنقل الرئيسي", "Main navigation")}">
          ${nav.map((n) => n.dd ? `<div class="dd"><a href="${n.href}" data-r="${n.r}">${n.l}</a><button class="dd-t" type="button" aria-expanded="false" aria-label="${b("القائمة الفرعية: ", "Submenu: ")}${n.l}">${ic("chevron", 16)}</button>
            <div class="mega ${n.mega}"><ul class="mega-grid">${n.dd.map((d) => `<li><a href="${d.href}"><span class="mi">${ic(d.i, 20)}</span><span class="mt"><b>${d.l}</b>${d.s ? `<small>${d.s}</small>` : ""}</span></a></li>`).join("")}</ul>
            <a class="mega-all" href="${n.href}">${b("عرض الكل", "View all")} ${ic("arrow", 16, "flip")}</a></div></div>` : `<a href="${n.href}" data-r="${n.r}">${n.l}</a>`).join("")}
        </nav>
        <div class="actions">
          <button class="lang" id="lang" type="button" lang="${lang === "ar" ? "en" : "ar"}" aria-label="${b("Switch to English", "التبديل إلى العربية")}">${ic("globe", 18)}${lang === "ar" ? "EN" : "ع"}</button>
          ${S.name ? `<a class="btn btn-glass sm" href="#/dashboard">${ic("user", 18)} ${esc(S.name)}</a>` : `<a class="login" href="#/login">${b("تسجيل الدخول", "Login")}</a><a class="btn btn-blue sm" href="#/register">${b("إنشاء حساب", "Create Account")}</a>`}
        </div>
      </div>
    </div><i class="prog" id="prog"></i>`;
    const soc = Object.entries(CFG.social).filter(([, v]) => v).map(([k, v]) => `<a href="${esc(v)}" rel="noopener" target="_blank">${k[0].toUpperCase() + k.slice(1)}</a>`).join("");
    $("#foot").innerHTML = `<div class="wrap fgrid">
      <div class="fcol fabout">${brandHtml("light")}<p>${b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع.", "A learning platform specialized in preparing and qualifying project management professionals.")}</p>${soc ? `<div class="soc">${soc}</div>` : ""}</div>
      <nav class="fcol" aria-label="${b("روابط الموقع", "Site links")}"><h2>${b("التنقل", "Navigation")}</h2>${["#/|" + b("الرئيسية", "Home"), "#/paths|" + b("مسارات التعلم", "Learning Paths"), "#/exams|" + b("الاختبارات التجريبية", "Practice Exams"), "#/blog|" + b("المدونة", "Blog")].map((x) => `<a href="${x.split("|")[0]}">${x.split("|")[1]}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("البرامج التدريبية", "Training programs")}"><h2>${b("البرامج التدريبية", "Training Programs")}</h2>${window.PROGRAMS.map((p) => `<a href="#/program/${p.id}">${p.code}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("مركز المعرفة", "Knowledge center")}"><h2>${b("مركز المعرفة", "Knowledge Center")}</h2>${window.KCATS.slice(0, 5).map((c) => `<a href="#/knowledge/${c.slug}">${L(c.t)}</a>`).join("")}</nav>
      <nav class="fcol" aria-label="${b("عن المنصة", "About")}"><h2>${b("عن المنصة", "About")}</h2><a href="#/about">${b("من نحن", "About")}</a><a href="#/contact">${b("تواصل معنا", "Contact")}</a><a href="#/privacy">${b("سياسة الخصوصية", "Privacy Policy")}</a><a href="#/terms">${b("شروط الاستخدام", "Terms of Use")}</a></nav>
    </div>
    <div class="wrap fcopy"><span>© ${new Date().getFullYear()} Ahmed Aldeib LMS</span><span>${b("PMP وCAPM وPMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP علامات تجارية مملوكة لأصحابها.", "PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are trademarks of their respective owners.")}</span></div>`;
    bindShell();
  }

  function closeAll() {
    document.querySelectorAll(".dd.open").forEach((d) => { d.classList.remove("open"); $(".dd-t", d).setAttribute("aria-expanded", "false"); });
  }
  function bindShell() {
    const menu = $("#menu"), burger = $("#burger");
    burger.onclick = () => { const o = menu.classList.toggle("open"); burger.setAttribute("aria-expanded", o); burger.innerHTML = ic(o ? "close" : "menu", 24); document.body.classList.toggle("noscroll", o); };
    document.querySelectorAll(".dd-t").forEach((t) => t.onclick = (e) => { e.stopPropagation(); const d = t.parentElement, o = !d.classList.contains("open"); closeAll(); d.classList.toggle("open", o); t.setAttribute("aria-expanded", o); });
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
    const map = { program: "programs", "": "home" };
    const r = map[route] || route || "home";
    document.querySelectorAll(".mainnav [data-r]").forEach((a) => { const on = a.dataset.r === r; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    closeAll();
    const m = $("#menu"); if (m && m.classList.contains("open")) $("#burger").click();
  }

  /* ---------- مكوّنات مشتركة ---------- */
  const arrow = () => ic("arrow", 18, "flip");
  const secHead = (eyebrow, title, lead) => `<header class="sec-h rv"><p class="eyebrow">${eyebrow}</p><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ""}</header>`;
  function programCard(p, i = 0) {
    return `<article class="pcard spot rv" style="--d:${(i % 3) * 0.08}s"><a class="pcard-art" href="#/program/${p.id}" tabindex="-1" aria-hidden="true">${progArt(p.art)}</a>
      <div class="pcard-b"><span class="code">${p.code}</span><h3>${L(p.name)}</h3><p>${L(p.desc)}</p><a class="more" href="#/program/${p.id}" aria-label="${b("تفاصيل", "Details")} ${p.code}">${b("التفاصيل", "Details")} <span class="go">${arrow()}</span></a></div></article>`;
  }
  function articleCard(a) {
    const cat = window.KCATS.find((c) => c.slug === a.category);
    const date = a.date ? new Date(a.date).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { year: "numeric", month: "long", day: "numeric" }) : "";
    return `<article class="acard rv">${a.image ? `<img src="${esc(a.image)}" alt="${esc(L(a.title))}" loading="lazy" width="400" height="220">` : `<div class="acard-ph">${ic("file", 32)}</div>`}
      <div class="acard-b">${cat ? `<span class="code">${L(cat.t)}</span>` : ""}<h3>${esc(L(a.title))}</h3><p>${esc(L(a.summary))}</p><div class="meta"><time datetime="${esc(a.date || "")}">${date}</time><a class="more" href="#/blog/${esc(a.slug)}">${b("اقرأ المقال", "Read article")} ${arrow()}</a></div></div></article>`;
  }
  const emptyState = (icon, t, d, href, label) => `<div class="empty rv">${ic(icon, 34)}<h3>${t}</h3><p>${d}</p>${href ? `<a class="btn btn-line sm" href="${href}">${label}</a>` : ""}</div>`;
  const pageHead = (title, lead) => `<section class="phead"><div class="wrap"><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div></section>`;
  const trademark = () => `<p class="note">${b("PMP وCAPM وPMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP علامات تجارية مملوكة لأصحابها، وتُذكر هنا للتعريف بالبرامج فقط.", "PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are trademarks of their respective owners and are mentioned here to describe the programs only.")}</p>`;

  /* ---------- أقسام الرئيسية ---------- */
  const sHero = () => {
    const C = window.COURSES, lessons = C.reduce((a, c) => a + c.lessons.length, 0), qn = C.reduce((a, c) => a + c.quiz.length, 0);
    const stat = (n, t) => `<li><b class="cnt" data-count="${n}">0</b><span>${t}</span></li>`;
    return `<section class="hero2" aria-labelledby="h-title">
      <img class="hero2-img" src="assets/hero.jpg" alt="${esc(L(CFG.trainer.name))}" width="1280" height="659" fetchpriority="high" decoding="async">
      <div class="hero2-glow" aria-hidden="true"></div><div class="hero2-grid" aria-hidden="true"></div>
      <div class="wrap hero2-in"><div class="hero2-copy">
        <p class="badge"><span class="dot"></span>${b("منصة تعلّم إدارة المشاريع", "Project Management Learning Platform")}</p>
        <h1 id="h-title"><span class="ln">${b("طوّر خبرتك المهنية.", "Develop your professional expertise.")}</span> <span class="ln grad">${b("وارتقِ بمسيرتك في إدارة المشاريع.", "Advance your project management career.")}</span></h1>
        <p class="lead">${b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع، من خلال برامج تدريبية احترافية، ومحتوى تعليمي منظم، واختبارات محاكاة تفاعلية.", "A specialized learning platform preparing and qualifying project management professionals through professional training programs, structured learning content, and interactive practice exams.")}</p>
        <div class="btn-row"><a class="btn btn-gold lg" href="#/programs">${b("استكشف البرامج التدريبية", "Explore Training Programs")} ${arrow()}</a><a class="btn btn-ghost lg" href="#/register">${b("ابدأ رحلتك التعليمية", "Start Your Learning Journey")}</a></div>
        <ul class="hero-stats">${stat(window.PROGRAMS.length, b("برامج تدريبية", "Training programs"))}${stat(C.length, b("دورات متاحة الآن", "Courses available now"))}${stat(lessons, b("درسًا", "Lessons"))}${stat(qn, b("سؤال تقييم", "Assessment questions"))}</ul>
      </div></div></section>
      <div class="marquee" aria-hidden="true"><div class="mq-track">${[0, 1].map(() => window.PROGRAMS.map((p) => `<span>${p.code}<i></i>${L(p.name)}</span>`).join("")).join("")}</div></div>`;
  };
  const sPrograms = () => `<section class="sec dk" id="programs"><div class="wrap">${secHead(b("البرامج التدريبية", "Training Programs"), b("برامج لكل مرحلة من مسيرتك المهنية", "Programs for every stage of your career"), b("اختر البرنامج الأقرب لهدفك المهني وتعرّف على تفاصيله.", "Choose the program closest to your career goal and explore its details."))}
    <div class="grid3">${window.PROGRAMS.map(programCard).join("")}</div>${trademark()}</div></section>`;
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
    fx(root);
  }

  /* ---------- مكوّن النموذج ---------- */
  function cloudForm(reg, title) {
    const on = window.CLOUD && window.CLOUD.enabled;
    return `<form id="authf" data-cloud="${on ? 1 : 0}" data-reg="${reg ? 1 : 0}">${reg || !on ? `<label for="an">${b("الاسم الكامل", "Full name")}</label><input id="an" type="text" maxlength="60" required autocomplete="name">` : ""}${on ? `<label for="ae">${b("البريد الإلكتروني", "Email")}</label><input id="ae" type="email" required autocomplete="email" dir="ltr"><label for="ap">${b("كلمة المرور", "Password")}</label><input id="ap" type="password" minlength="8" required autocomplete="${reg ? "new-password" : "current-password"}" dir="ltr">` : ""}<p class="muted" id="aerr" role="alert"></p><button class="btn btn-gold" type="submit">${title}</button></form>`;
  }

  /* ---------- الصفحات ---------- */
  function page(name, arg, view) {
    const LMS = window.LMS, S = LMS.S;
    let html = "", title = "", desc = "";
    switch (name) {
      case "": case "home":
        html = sHero() + sPrograms() + sBenefits() + sJourney() + sTrainer() + sKnowledge() + sArticles() + sFaq() + sCta();
        desc = b("منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع: برامج تدريبية، محتوى منظم، واختبارات محاكاة تفاعلية.", "A learning platform for project management professionals: training programs, structured content and interactive practice exams.");
        break;
      case "programs":
        title = b("البرامج التدريبية", "Training Programs");
        html = pageHead(title, b("ستة برامج تغطي المسارات الرئيسية لمحترفي إدارة المشاريع.", "Six programs covering the main paths for project management professionals.")) + `<section class="sec"><div class="wrap"><div class="grid3">${window.PROGRAMS.map(programCard).join("")}</div>${trademark()}</div></section>`;
        break;
      case "program": {
        const p = window.PROGRAMS.find((x) => x.id === arg); if (!p) return false;
        title = p.code + " · " + L(p.name);
        const cs = p.courses.map((id) => LMS.course(id)).filter(Boolean);
        html = `<section class="phead dark"><div class="wrap pd"><div><p class="eyebrow">${p.code}</p><h1>${L(p.name)}</h1><p class="lead">${L(p.desc)}</p><div class="btn-row"><a class="btn btn-gold" href="#/register">${b("ابدأ رحلتك", "Start your journey")}</a><a class="btn btn-ghost" href="#/programs">${b("كل البرامج", "All programs")}</a></div></div><div class="pd-art">${progArt(p.art)}</div></div></section>
        <section class="sec"><div class="wrap narrow"><h2>${b("لمن هذا البرنامج؟", "Who is it for?")}</h2><p>${L(p.audience)}</p>
        <h2>${b("حالة المحتوى", "Content status")}</h2><p>${b("برنامج التحضير الكامل لهذه الشهادة قيد الإعداد، ولم تُحدَّد مواعيده ورسومه بعد. يمكنك الآن البدء بالدورات التأسيسية ذات الصلة:", "The full preparation program for this credential is in development; dates and fees have not been set. You can start now with related foundation courses:")}</p>
        <ul class="clist">${cs.map((c) => `<li><a href="#/course/${c.id}"><span class="bico">${ic("book", 22)}</span><span><b>${c.title}</b><small lang="ar" dir="rtl">${c.level} · ${c.lessons.length} دروس</small></span>${arrow()}</a></li>`).join("")}</ul>${trademark()}</div></section>`;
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
        const c = CFG.contact, rows = [["mail", b("البريد الإلكتروني", "Email"), c.email, "mailto:" + c.email], ["phone", b("الهاتف", "Phone"), c.phone, "tel:" + c.phone], ["phone", "WhatsApp", c.whatsapp, "https://wa.me/" + String(c.whatsapp).replace(/\D/g, "")], ["globe", b("العنوان", "Address"), c.address, ""]].filter((r) => r[2]);
        html = pageHead(title, b("يسعدنا تواصلك.", "We would be glad to hear from you.")) + `<section class="sec"><div class="wrap narrow">${rows.length ? `<ul class="clist">${rows.map((r) => `<li>${r[3] ? `<a href="${esc(r[3])}">` : "<div>"}<span class="bico">${ic(r[0], 22)}</span><span><b>${r[1]}</b><small dir="ltr">${esc(r[2])}</small></span>${r[3] ? "</a>" : "</div>"}</li>`).join("")}</ul>` : emptyState("mail", b("قنوات التواصل قيد الاعتماد", "Contact channels are being confirmed"), b("ستظهر بيانات التواصل الرسمية هنا فور اعتمادها. يمكنك في الأثناء الاطلاع على الأسئلة الشائعة.", "Official contact details will appear here as soon as they are confirmed. Meanwhile, see the FAQ."), "#/", b("العودة للرئيسية", "Back to home"))}</div></section>`;
        break;
      }
      case "privacy": case "terms": {
        const pv = name === "privacy";
        title = pv ? b("سياسة الخصوصية", "Privacy Policy") : b("شروط الاستخدام", "Terms of Use");
        html = pageHead(title, b("نسخة مبدئية تصف الوضع الحالي للمنصة.", "An interim version describing the platform's current state.")) + `<section class="sec"><div class="wrap narrow prose">${pv
          ? `<p>${b("يحفظ الموقع اسمك وتقدمك ونتائج اختباراتك داخل متصفحك على جهازك فقط، ولا يرسلها إلى خادم. يمكنك حذفها من لوحتك في أي وقت.", "The site stores your name, progress and quiz results in your own browser on your device only, and does not send them to a server. You can delete them from your dashboard at any time.")}</p><p>${b("يُحمَّل الخطان من خدمة Google Fonts، وقد تتلقى تلك الخدمة عنوان IP الخاص بك عند التحميل.", "The fonts are loaded from Google Fonts, which may receive your IP address when loading.")}</p><p class="muted">${b("ستُحدَّث هذه السياسة عند إضافة الحسابات والتخزين السحابي.", "This policy will be updated when accounts and cloud storage are added.")}</p>`
          : `<p>${b("المحتوى التعليمي مقدَّم لأغراض التعلم العام، ولا يضمن اجتياز أي اختبار شهادة.", "Learning content is provided for general education and does not guarantee passing any certification exam.")}</p><p>${b("العلامات التجارية المذكورة مملوكة لأصحابها، والمنصة لا تدّعي تمثيلهم ما لم يُذكر خلاف ذلك صراحة.", "Trademarks mentioned belong to their owners; the platform does not claim to represent them unless explicitly stated.")}</p><p class="muted">${b("ستُنشر الشروط الكاملة قبل إطلاق الحسابات والتسجيل في البرامج.", "Full terms will be published before accounts and program enrollment launch.")}</p>`}</div></section>`;
        break;
      }
      case "login": case "register": {
        const reg = name === "register";
        title = reg ? b("إنشاء حساب", "Create Account") : b("تسجيل الدخول", "Login");
        html = `<section class="sec auth"><div class="wrap"><div class="authbox"><h1>${title}</h1>${S.name ? `<p>${b("أنت مسجّل باسم", "You are signed in as")} <b>${esc(S.name)}</b>.</p><div class="btn-row"><a class="btn btn-gold" href="#/dashboard">${b("لوحتي", "My dashboard")}</a></div>` : `<p class="muted">${b("أدخل اسمك للبدء. يُحفظ تقدمك على جهازك حاليًا، والتسجيل بالبريد الإلكتروني سيُضاف لاحقًا.", "Enter your name to begin. Your progress is stored on your device for now; email sign-up will be added later.")}</p>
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
        } catch (x) { err.textContent = x.message || String(x); btn.disabled = false; }
      };
    }
    return true;
  }

  window.HOME = { renderShell, setActive, page, lang: () => lang, dir };
})();
