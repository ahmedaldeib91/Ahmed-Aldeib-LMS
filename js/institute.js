/* صفحة «عن المعهد» (PMI). المصدر: pmi.org/about و/membership و/certifications — راجعها دوريًا.
   الشارات ملفات في assets (قدّمها المالك)، وما لا ملف له رمز نصي. */
(function () {
  "use strict";
  window.INSTITUTE = {
    html(lang, ic) {
      const b = (a, e) => (lang === "en" ? e : a);
      const P = window.PROGRAMS || [], C = window.SITE_CFG && window.SITE_CFG.partner;
      const head = (eyebrow, title, lead) => `<header class="sec-h rv"><p class="eyebrow">${eyebrow}</p><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ""}</header>`;
      const vm = [["vision", "compass", b("الرؤية", "Vision"), b("عالم يحقق فيه كل مشروع كامل إمكاناته لإحداث أثر إيجابي.", "A world where every project lives up to its full potential for positive impact.")],
        ["mission", "flag", b("الرسالة", "Mission"), b("نحن مجتمع يبتكر المنتجات والخدمات والتجارب التي تقود نجاح المشاريع.", "We are a community creating the products, services and experiences that power project success.")]];
      const goals = [["target", b("تعظيم نجاح المشاريع", "Maximize project success"), b("الغاية التي يقوم عليها عمل المعهد، مع تعريف موحّد لنجاح المشروع.", "The aim behind the institute's work, with a unified definition of project success.")],
        ["award", b("تأهيل المحترفين", "Qualify professionals"), b("شهادات معترف بها عالميًا لمختلف المستويات والقطاعات والمنهجيات.", "Globally recognised certifications for every level, industry and way of working.")],
        ["book", b("وضع المعايير ونشر المعرفة", "Set standards, share knowledge"), b("معايير ومراجع مثل دليل PMBOK® وأدلة الممارسة.", "Standards and references such as the PMBOK® Guide and practice guides.")],
        ["users", b("بناء المجتمع المهني", "Build the community"), b("فروع محلية ومتطوعون وفعاليات تصل محترفي المشاريع ببعضهم.", "Local chapters, volunteers and events connecting project professionals.")],
        ["globe", b("سد فجوة المهارات", "Close the talent gap"), b("يقدّر المعهد الحاجة إلى 30 مليون محترف مشاريع جديد بحلول 2030.", "PMI estimates 30 million new project professionals are needed by 2030.")],
        ["shield", b("الأثر الاجتماعي", "Social impact"), b("توظيف إدارة المشاريع في خدمة المجتمع.", "Using project management for social good.")]];
      const perks = [["award", b("خصومات حتى 30%", "Up to 30% off"), b("على الشهادات وتجديدها، ومواد الدراسة والتعلّم الإلكتروني، والتسجيل في الفعاليات.", "On certifications and renewals, study resources, eLearning and event registration.")],
        ["book", b("دليل PMBOK® ومعايير مجانية", "Free PMBOK® Guide and standards"), b("نسخ رقمية من معايير المعهد وأدلته، بقيمة تصل إلى 640 دولارًا.", "Digital editions of PMI standards and guides, worth up to $640.")],
        ["compass", b("المدرب الذكي PMI Infinity™", "PMI Infinity™ AI coach"), b("تقييم المخاطر وتصحيح المسار وتحديد الخطوات التالية.", "Evaluate risks, course-correct and identify next steps.")],
        ["play", b("ندوات ودورات", "Webinars and courses"), b("ندوات مباشرة ومسجلة تكسبك وحدات PDU، ودورات إلكترونية مجانية.", "Live and on-demand sessions that earn PDUs, plus free eLearning.")],
        ["search", b("الأولوية في الوظائف", "Early job access"), b("وصول مبكر إلى لوحة وظائف PMI، وأداة استطلاع الرواتب.", "Early access to the PMI Job Board and the salary survey tool.")],
        ["users", b("الفروع والمجتمع", "Chapters and community"), b("لقاءات الفروع وفرص التطوع وشبكة عالمية من المحترفين.", "Chapter meetings, volunteering and a global network.")]];
      const core = [["CAPM®", "Certified Associate in Project Management", b("مساعد معتمد في إدارة المشاريع", "Certified Associate"), b("لا تشترط خبرة", "No experience required"), "capm"],
        ["PMP®", "Project Management Professional", b("محترف إدارة المشاريع", "Project Management Professional"), b("خبرة 3 سنوات فأكثر", "3+ years of experience"), "pmp"],
        ["PgMP®", "Program Management Professional", b("محترف إدارة البرامج", "Program Management Professional"), b("خبرة 4–7 سنوات", "4–7 years of experience")],
        ["PfMP®", "Portfolio Management Professional", b("محترف إدارة المحافظ", "Portfolio Management Professional"), b("خبرة 8 سنوات فأكثر", "8+ years of experience")],
        ["APL™", "Advanced Project Leader", b("قائد المشاريع المتقدم", "Advanced Project Leader"), b("تقدير يقوم على تقييم الأقران", "Recognition based on peer review")]];
      const spec = [["PMI-PMOCP™", "PMO Certified Professional", b("محترف مكاتب إدارة المشاريع", "PMO Certified Professional"), b("خبرة 3 سنوات فأكثر", "3+ years of experience"), "pmocp"],
        ["PMI-ACP®", "Agile Certified Practitioner", b("ممارس رشيق معتمد", "Agile Certified Practitioner"), b("خبرة سنتين فأكثر", "2+ years of experience"), "acp"],
        ["PMI-RMP®", "Risk Management Professional", b("محترف إدارة المخاطر", "Risk Management Professional"), b("خبرة 3–5 سنوات", "3–5 years of experience"), "rmp"],
        ["PMI-CP™", "Construction Professional", b("محترف مشاريع البناء", "Construction Professional"), b("خبرة 3 سنوات فأكثر", "3+ years of experience"), "pmicp"],
        ["PMI-PBA®", "Professional in Business Analysis", b("محترف تحليل الأعمال", "Professional in Business Analysis"), b("خبرة 3–5 سنوات", "3–5 years of experience")],
        ["PMI-SP®", "Scheduling Professional", b("محترف الجدولة الزمنية", "Scheduling Professional"), b("خبرة 2–3 سنوات", "2–3 years of experience")],
        ["PMI-CPMAI™", "Certified Professional in Managing AI", b("إدارة مشاريع الذكاء الاصطناعي", "Managing AI projects"), b("لا تشترط خبرة", "No experience required")],
        ["CSPP™", "Certified Sustainable Project Professional", b("محترف المشاريع المستدامة", "Sustainable Project Professional"), b("لا تشترط خبرة", "No experience required")]];
      const cert = (c) => {
        const p = c[4] && P.find((x) => x.id === c[4]);
        const file = { "PgMP®": "pgmp", "PfMP®": "pfmp", "PMI-PBA®": "pba", "PMI-SP®": "sp", "PMI-CPMAI™": "cpmai", "CSPP™": "cspp" }[c[0]];
        const src = p && p.badge ? p.badge : file ? `assets/badges/${file}.png` : "";
        const mark = src ? `<img src="${src}" width="72" height="72" alt="${b("شارة", "Badge")} ${c[0]}" loading="lazy" decoding="async">` : `<span class="in-mark" aria-hidden="true">${c[0].replace(/[®™]/g, "").replace("PMI-", "")}</span>`;
        const inner = `${mark}<span class="in-t"><b dir="ltr">${c[0]}</b><strong>${c[2]}</strong>${lang === "en" ? "" : `<small dir="ltr">${c[1]}</small>`}<em>${c[3]}</em>${p ? `<u>${b("تفاصيل البرنامج", "Program details")} ${ic("arrow", 14, "flip")}</u>` : ""}</span>`;
        return p ? `<a class="in-cert rv" href="#/program/${p.id}">${inner}</a>` : `<div class="in-cert rv">${inner}</div>`;
      };
      const facts = [["1969", b("سنة التأسيس", "Founded")], ["800K+", b("عضو", "Members")], ["1.7M+", b("حامل شهادة", "Certification holders")]];
      facts.push([String(core.length + spec.length), b("شهادة واعتمادًا هنا", "Credentials listed here")]);
      return `<section class="phead"><div class="wrap"><h1>${b("عن المعهد", "About the Institute")}</h1><p class="lead">${b("معهد إدارة المشاريع (Project Management Institute – PMI): أكبر جمعية مهنية في العالم لمحترفي المشاريع.", "Project Management Institute (PMI): the world's largest professional association for project professionals.")}</p></div></section>
      <section class="sec"><div class="wrap">
        <div class="in-intro rv"><span class="in-logo"><img src="assets/pmi-logo.png" width="390" height="219" alt="${b("شعار معهد إدارة المشاريع PMI", "Project Management Institute (PMI) logo")}"></span>${C && C.enabled ? `<figure><img src="${C.badge}" width="150" height="149" alt="${b("شارة شريك التدريب المعتمد من PMI", "PMI Authorized Training Partner badge")}" loading="lazy"><figcaption>${b("شريك تدريب معتمد", "Authorized Training Partner")} ${C.year}</figcaption></figure>` : ""}
          <p>${b("يقود المعهد المهنة منذ عام 1969، فيضع معايير إدارة المشاريع، ويمنح شهادات مهنية معترفًا بها عالميًا، ويجمع محترفي المشاريع في مجتمع واحد عبر عضويته وفروعه.", "PMI has led the profession since 1969: it sets project management standards, awards globally recognised certifications and brings project professionals together through membership and chapters.")}</p></div>
        <div class="cg-facts">${facts.map((f) => `<div><b dir="ltr">${f[0]}</b><small>${f[1]}</small></div>`).join("")}</div>
      </div></section>
      <section class="sec ab-vmg"><div class="wrap">${head(b("توجّه المعهد", "Direction"), b("الرؤية والرسالة والأهداف", "Vision, Mission & Goals"))}
        <div class="ab-vm">${vm.map((x, i) => `<article class="ab-card ab-${x[0]} rv" style="--d:${i * 0.1}s"><span class="ab-ic">${ic(x[1], 28)}</span><h3>${x[2]}</h3><p>${x[3]}</p></article>`).join("")}</div>
        <div class="ab-gh rv"><span class="ab-ic sm">${ic("target", 22)}</span><h3>${b("أبرز الأهداف", "Key goals")}</h3></div>
        <ol class="ab-goals">${goals.map((g, i) => `<li class="rv" style="--d:${(i % 3) * 0.08}s"><span class="ab-n">${i + 1}</span><span class="ab-gi">${ic(g[0], 22)}</span><div><h4>${g[1]}</h4><p>${g[2]}</p></div></li>`).join("")}</ol>
      </div></section>
      <section class="sec"><div class="wrap">${head(b("العضوية", "Membership"), b("مزايا عضوية المعهد", "PMI membership benefits"), b("العضوية ليست شرطًا للحصول على الشهادات، لكنها تخفّض الرسوم وتفتح موارد إضافية.", "Membership is not required to get certified, but it lowers fees and opens extra resources."))}
        <div class="in-mbadge rv"><img src="assets/badges/member.png" width="170" height="170" alt="${b("شارة عضوية معهد إدارة المشاريع", "PMI Member badge")}" loading="lazy" decoding="async"></div>
        <div class="in-perks">${perks.map((x, i) => `<article class="rv" style="--d:${(i % 3) * 0.08}s"><span class="ab-gi">${ic(x[0], 22)}</span><h3>${x[1]}</h3><p>${x[2]}</p></article>`).join("")}</div>
        <p class="in-btns rv"><a class="btn btn-blue" href="https://www.pmi.org/membership" target="_blank" rel="noopener noreferrer">${b("الانضمام عبر pmi.org", "Join on pmi.org")}</a></p>
      </div></section>
      <section class="sec"><div class="wrap">${head(b("الشهادات", "Certifications"), b("الشهادات الأساسية", "Core certifications"))}
        <div class="in-certs">${core.map(cert).join("")}</div>
        <h3 class="in-h3">${b("الشهادات التخصصية", "Specialized certifications")}</h3>
        <div class="in-certs">${spec.map(cert).join("")}</div>
        <p class="in-btns rv"><a class="btn btn-line" href="https://www.pmi.org/certifications" target="_blank" rel="noopener noreferrer">${b("كل الشهادات على pmi.org", "All certifications on pmi.org")}</a></p>
        <p class="note">${b("المعلومات من موقع pmi.org وقد تتغير. PMI وPMBOK وأسماء الشهادات علامات تجارية مملوكة لمعهد إدارة المشاريع.", "Information from pmi.org and subject to change. PMI, PMBOK and certification names are marks of the Project Management Institute.")}</p>
      </div></section>`;
    }
  };
})();
