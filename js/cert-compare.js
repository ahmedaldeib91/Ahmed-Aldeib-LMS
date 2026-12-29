/* قسم «قارن بين الشهادات» في صفحة «عن المعهد».
   المصدر pmi.org: الست الأولى من أدلة js/cert-guide.js (ديسمبر 2026)، والبقية من صفحات وأدلة pmi.org (29/12/2026).
   رسوم CPMAI من مواقع تدريبية (لم تظهر على pmi.org) بموافقة المالك.
   ما لم يُتحقق منه يبقى فارغًا ويظهر «راجع pmi.org» — لا تكتب رقمًا دون مصدر. راجِع الأرقام دوريًا. */
(function () {
  "use strict";
  const MAX = 3;
  const U = "https://www.pmi.org/certifications";
  /* كل حقل [عربي, إنجليزي]. p = معرّف البرنامج في المنصة إن وُجد */
  const CERTS = [
    { id: "capm", code: "CAPM®", p: "capm", url: U + "/certified-associate-capm",
      who: ["المبتدئون والخريجون\nأعضاء فرق المشاريع\nمن ليست لديهم خبرة في المشاريع", "Beginners and graduates\nProject team members\nPeople with no project experience"], elig: ["ثانوية أو ما يعادلها، دون خبرة", "Secondary diploma; no experience"],
      train: ["23 ساعة", "23 hours"], exam: ["150 سؤالًا، 3 ساعات", "150 questions, 3 hours"], arabic: true, fee: ["$158", "$210"], renew: ["15 وحدة PDU كل 3 سنوات", "15 PDUs every 3 years"] },
    { id: "pmp", code: "PMP®", p: "pmp", url: U + "/project-management-pmp",
      who: ["مديرو المشاريع وقادة الفرق\nأكثر من 1.7 مليون حامل", "Project managers and team leads\nOver 1.7 million holders"], elig: ["خبرة 3 سنوات (بكالوريوس)، 4 (دبلوم متوسط)، 5 (ثانوية)", "3 years' experience (bachelor's), 4 (associate), 5 (secondary)"],
      train: ["35 ساعة (أو CAPM سارية)", "35 hours (or an active CAPM)"], exam: ["180 سؤالًا، 4 ساعات", "180 questions, 4 hours"], arabic: true, fee: ["$284", "$575"], renew: ["60 وحدة PDU كل 3 سنوات", "60 PDUs every 3 years"] },
    { id: "pgmp", code: "PgMP®", url: U + "/program-management-pgmp",
      who: ["مديرو البرامج\nمن يشرفون على عدة مشاريع مترابطة", "Program managers\nPeople overseeing multiple related projects"], elig: ["بكالوريوس: 4 سنوات مشاريع (أو PMP) و4 سنوات برامج. دونه: 7 سنوات برامج", "Bachelor's: 4 years project (or PMP) and 4 years program. Without: 7 years program"],
      exam: ["170 سؤالًا، 4 ساعات (بعد مراجعة لجنة)", "170 questions, 4 hours (after panel review)"], arabic: false, fee: ["$560", "$700"], renew: ["60 وحدة PDU كل 3 سنوات", "60 PDUs every 3 years"] },
    { id: "pfmp", code: "PfMP®", url: U + "/portfolio-management-pfmp",
      who: ["مديرو المحافظ\nمن يوزعون الموارد حسب أولويات المؤسسة", "Portfolio managers\nPeople allocating resources to organizational priorities"], elig: ["خبرة مهنية 8 سنوات، منها في المحافظ 4 (بكالوريوس) أو 7 (ثانوية)، خلال آخر 15 سنة", "8 years' business experience, 4 in portfolios (bachelor's) or 7 (secondary), within the last 15 years"],
      train: ["لا يشترط", "Not required"], fee: ["$800", "$1,000"],
      exam: ["170 سؤالًا، 4 ساعات (بعد مراجعة لجنة)", "170 questions, 4 hours (after panel review)"], arabic: false, renew: ["60 وحدة PDU كل 3 سنوات", "60 PDUs every 3 years"] },
    { id: "acp", code: "PMI-ACP®", p: "acp", url: U + "/agile-acp",
      who: ["أعضاء وقادة فرق Agile\nمن لديهم خبرة أو تدريب في Agile", "Agile team members and leads\nPeople with agile experience or training"], elig: ["ثانوية فأعلى، وخبرة سنتين في Agile (أو سنة مع شهادة Agile)", "Secondary diploma or higher, 2 years agile (or 1 with an agile certification)"],
      train: ["21 ساعة", "21 hours"], exam: ["120 سؤالًا، 3 ساعات", "120 questions, 3 hours"], arabic: true, fee: ["$305", "$347"], renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "pmocp", code: "PMI-PMOCP™", p: "pmocp", url: U + "/pmo-certified-professional-pmi-pmocp",
      who: ["قادة وأعضاء مكاتب إدارة المشاريع\nمديرو ومنسقو المشاريع", "PMO leaders and team members\nProject managers and coordinators"], elig: ["ثانوية، و3 سنوات خبرة متعلقة بالمشاريع أو PMP سارية", "Secondary diploma and 3 years project-related experience, or an active PMP"],
      train: ["10 ساعات", "10 hours"], exam: ["120 سؤالًا، 165 دقيقة", "120 questions, 165 minutes"], arabic: true, fee: ["$333", "$459"], renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "rmp", code: "PMI-RMP®", p: "rmp", url: U + "/risk-management-rmp",
      who: ["مختصو مخاطر المشاريع\nمن يحددون المخاطر ويقيّمونها", "Project risk specialists\nPeople who identify and assess risks"], elig: ["خبرة مخاطر 24 شهرًا (بكالوريوس) أو 36 (ثانوية)", "24 months of risk experience (bachelor's) or 36 (secondary)"],
      train: ["30–40 ساعة", "30–40 hours"], exam: ["115 سؤالًا، 150 دقيقة", "115 questions, 150 minutes"], arabic: true, fee: ["$364", "$670"], renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "pmicp", code: "PMI-CP™", p: "pmicp", url: U + "/construction",
      who: ["مديرو مشاريع البناء", "Construction project managers"], elig: ["3 سنوات خبرة في الإنشاءات", "3 years on construction projects"],
      train: ["4 مقررات تأسيسية", "4 foundation modules"], exam: ["120 سؤالًا، 230 دقيقة", "120 questions, 230 minutes"], arabic: true, fee: ["$279", "$349"], renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "pba", code: "PMI-PBA®", url: U + "/business-analysis-pba",
      who: ["محللو الأعمال\nمن يحددون متطلبات العمل مع أصحاب المصلحة", "Business analysts\nPeople who define requirements with stakeholders"], elig: ["خبرة تحليل أعمال 36 شهرًا (بكالوريوس) أو 60 (ثانوية)، خلال آخر 8 سنوات", "36 months of business analysis (bachelor's) or 60 (secondary), within the last 8 years"],
      train: ["35 ساعة", "35 hours"], exam: ["200 سؤال، 4 ساعات", "200 questions, 4 hours"], arabic: false, fee: ["$405", "$555"], renew: ["60 وحدة PDU كل 3 سنوات", "60 PDUs every 3 years"] },
    { id: "sp", code: "PMI-SP®", url: U + "/scheduling-sp",
      who: ["مختصو الجدولة الزمنية\nمن يعدّون جداول المشاريع ويتابعونها", "Scheduling specialists\nPeople who build and maintain project schedules"],
      elig: ["خبرة في الجدولة خلال آخر 5 سنوات:\nبكالوريوس: 24 شهرًا\nثانوية: 40 شهرًا\nبرنامج معتمد GAC: 12 شهرًا", "Scheduling experience in the past 5 years:\nBachelor's: 24 months\nSecondary: 40 months\nGAC program: 12 months"],
      train: ["تعليم في الجدولة:\nبكالوريوس: 30 ساعة\nثانوية: 40 ساعة\nبرنامج معتمد GAC: 30 ساعة", "Scheduling education:\nBachelor's: 30 hours\nSecondary: 40 hours\nGAC program: 30 hours"],
      exam: ["170 سؤالًا، 3.5 ساعات", "170 questions, 3.5 hours"], arabic: false, fee: ["$364", "$670"], renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "cpmai", code: "PMI-CPMAI™", url: U + "/ai-project-management-cpmai",
      who: ["مديرو المشاريع وقادة المنتجات\nالتقنيون وخبراء البيانات\nالاستشاريون في مبادرات الذكاء الاصطناعي", "Project managers and product leaders\nTechnologists and data experts\nConsultants on AI initiatives"], elig: ["لا تشترط خبرة", "No experience required"],
      train: ["دورة التحضير من PMI (إلزامية)، وسعرها ضمن الرسم", "PMI's exam prep course (required), included in the fee"], exam: ["120 سؤالًا، 160 دقيقة", "120 questions, 160 minutes"], arabic: true, fee: ["$490", "$630"], renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "cspp", code: "CSPP™", url: U + "/sustainability-cspp",
      who: ["قادة المشاريع\nمن يحوّلون أولويات الاستدامة إلى نتائج في مشاريعهم", "Project leaders\nPeople who turn sustainability priorities into project outcomes"],
      elig: ["مسار الممارسين: CAPM أو PMP أو PgMP أو PfMP سارية، أو شهادة إدارة مشاريع من جهة معتمدة أخرى (مثل IPMA أو PRINCE2)، أو ماجستير إدارة مشاريع أو برامج\nالمسار المفتوح: عمر 18 سنة فأكثر وشهادة ثانوية أو ما يعادلها", "Practitioners: an active CAPM, PMP, PgMP or PfMP, another accredited project management certification (such as IPMA or PRINCE2), or a master's in project or program management\nOpen path: age 18+ with a secondary diploma or equivalent"],
      train: ["الممارسون: 12 ساعة في الاستدامة\nالمفتوح: 20 ساعة", "Practitioners: 12 hours in sustainability\nOpen path: 20 hours"],
      exam: ["الممارسون: 100 سؤال، 120 دقيقة\nالمفتوح: 145 سؤالًا، 175 دقيقة", "Practitioners: 100 questions, 120 minutes\nOpen path: 145 questions, 175 minutes"],
      arabic: true, feeBy: [["الممارسون: $279\nالمفتوح: $349", "Practitioners: $279\nOpen path: $349"], ["الممارسون: $368\nالمفتوح: $473", "Practitioners: $368\nOpen path: $473"]],
      renew: ["30 وحدة PDU كل 3 سنوات", "30 PDUs every 3 years"] },
    { id: "apl", code: "APL™", url: U + "/advanced-project-leader-apl",
      who: ["محترفو المشاريع المتمرّسون\nمن يقودون مشاريع معقدة وعالية الأهمية", "Experienced project professionals\nPeople leading complex, high-stakes projects"],
      elig: ["شهادة PMP أو PgMP أو PfMP سارية\nمتاحة حاليًا عبر المؤسسات المعتمدة من PMI فقط، وللأفراد من خارجها في الربع الثاني 2027", "An active PMP, PgMP or PfMP\nCurrently only through PMI-accredited organisations; open to others in Q2 2027"],
      train: ["برنامج تقييم APL لدى مؤسسة معتمدة", "An APL evaluation program at an accredited organisation"],
      exam: ["60 سؤالًا، 120 دقيقة\nحتى 3 محاولات خلال سنة", "60 questions, 120 minutes\nUp to 3 attempts within one year"], arabic: true,
      renew: ["60 وحدة PDU كل 3 سنوات مع رسم تجديد", "60 PDUs every 3 years plus a renewal fee"] },
  ];
  const ROWS = [["who", "لمن؟", "Who is it for?"], ["elig", "الشروط", "Eligibility"], ["train", "التدريب", "Training"], ["exam", "الامتحان", "Exam"],
    ["arabic", "الامتحان بالعربية", "Exam in Arabic"], ["fee0", "رسم العضو", "Member fee"], ["fee1", "رسم غير العضو", "Non-member fee"], ["renew", "التجديد", "Renewal"]];
  const COLOR = { capm: "#0f766e", pmp: "#1d4ed8", pgmp: "#6d28d9", pfmp: "#9d174d", acp: "#b45309", pmocp: "#0e7490", rmp: "#b91c1c", pmicp: "#92400e", pba: "#4338ca", sp: "#047857", cpmai: "#7e22ce", cspp: "#15803d", apl: "#475569" };
  const ICON = {
    who: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    elig: '<path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/>',
    train: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 3 9 3 12 0v-5"/>',
    exam: '<path d="M7 3h10v18H7z"/><path d="M10 8h4M10 12h4M10 16h2"/>',
    arabic: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    fee0: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/>',
    fee1: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/>',
    renew: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const tint = (c) => `style="--c:${COLOR[c.id]}"`;
  let picked = ["capm", "pmp"], lang = "ar";

  function body() {
    const i = lang === "en" ? 1 : 0, b = (a, e) => (i ? e : a);
    const list = picked.map((id) => CERTS.find((c) => c.id === id));
    const none = `<span class="cmp-na">${b("راجع pmi.org", "See pmi.org")}</span>`;
    const val = (c, k) => {
      if (k === "arabic") return c.arabic === undefined ? none : `<em class="cmp-tag ${c.arabic ? "yes" : "no"}">${c.arabic ? "✓ " + b("متاح", "Available") : "✕ " + b("غير متاح", "Not available")}</em>`;
      if ((k === "fee0" || k === "fee1") && c.feeBy) return `<b class="cmp-price two">${c.feeBy[k === "fee0" ? 0 : 1][i]}</b>`;
      if (k === "fee0" || k === "fee1") return c.fee ? `<b class="cmp-price" dir="ltr">${c.fee[k === "fee0" ? 0 : 1]}</b>` : c.feeNote ? `<span class="cmp-na">${c.feeNote[i]}</span>` : none;
      if (!c[k]) return none;
      if (k !== "who") return c[k][i];
      const [first, ...rest] = c[k][i].split("\n");
      return `<strong>${first}</strong>${rest.length ? `<span>${rest.join("\n")}</span>` : ""}`;
    };
    return `<div class="cmp-chips" role="group" aria-label="${b("اختر الشهادات", "Choose certifications")}">${CERTS.map((c) => {
      const on = picked.includes(c.id);
      return `<button type="button" class="cmp-chip" dir="ltr" ${tint(c)} data-cmp="${c.id}" aria-pressed="${on}"${!on && picked.length >= MAX ? " disabled" : ""}>${c.code}</button>`;
    }).join("")}</div>
    <p class="cmp-hint">${b("اختر شهادتين أو ثلاثًا. لتبديل شهادة ألغِ اختيار أخرى أولًا.", "Choose two or three. To swap one, unselect another first.")}</p>
    ${list.length < 2 ? `<p class="cmp-empty">${b("اختر شهادتين على الأقل لتظهر المقارنة.", "Choose at least two to compare.")}</p>` : `
    <div class="cmp" role="table" aria-label="${b("مقارنة الشهادات", "Certification comparison")}" style="--n:${list.length}">
      <div class="cmp-head" role="row">${list.map((c) => `<b role="columnheader" dir="ltr" ${tint(c)}>${c.code}</b>`).join("")}</div>
      ${ROWS.map((r) => `<div class="cmp-row r-${r[0]}" role="row"><span class="cmp-k" role="rowheader"><i>${icon(r[0])}${b(r[1], r[2])}</i></span>${list.map((c) => `<span role="cell" ${tint(c)}>${val(c, r[0])}</span>`).join("")}</div>`).join("")}
      <div class="cmp-row cmp-go" role="row">${list.map((c) => `<span role="cell" ${tint(c)}>${c.p ? `<a class="btn sm cmp-btn" href="#/program/${c.p}">${b("تفاصيل البرنامج", "Program details")}</a>` : ""}<a href="${c.url}" target="_blank" rel="noopener noreferrer">pmi.org ↗</a></span>`).join("")}</div>
    </div>`}`;
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("[data-cmp-jump]")) { const s = document.getElementById("cmp"); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const btn = e.target.closest && e.target.closest("[data-cmp]");
    if (!btn) return;
    const box = btn.closest("#cmp-box"), id = btn.dataset.cmp;
    if (!box) return;
    if (picked.includes(id)) picked = picked.filter((x) => x !== id);
    else if (picked.length < MAX) picked = picked.concat(id);
    box.innerHTML = body();
    const again = box.querySelector(`[data-cmp="${id}"]`);
    if (again) again.focus({ preventScroll: true });
  });

  window.CERT_COMPARE = {
    html(l) {
      lang = l;
      const b = (a, e) => (l === "en" ? e : a);
      return `<section class="sec" id="cmp"><div class="wrap"><header class="sec-h rv"><p class="eyebrow">${b("الشهادات", "Certifications")}</p><h2>${b("قارن بين الشهادات", "Compare certifications")}</h2><p class="lead">${b("ضع الشهادات جنبًا إلى جنب لتعرف أيها يناسبك.", "Put certifications side by side to see which one suits you.")}</p></header>
        <div id="cmp-box">${body()}</div>
        <p class="note">${b("المعلومات من pmi.org في ديسمبر 2026، عدا رسوم PfMP وPMI-PBA فمن مصادر تدريبية. الرسوم والشروط تتغير وتختلف حسب المنطقة، فتأكد منها على pmi.org قبل التسجيل.", "Information from pmi.org as of December 2026, except PfMP and PMI-PBA fees, which come from training providers. Fees and requirements change and vary by region; confirm on pmi.org before registering.")}</p>
      </div></section>`;
    },
  };
})();
