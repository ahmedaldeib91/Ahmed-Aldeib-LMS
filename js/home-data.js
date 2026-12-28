/* بيانات الصفحة العامة. مفصولة عن العرض لتُستبدل لاحقًا بجداول Supabase:
   programs ← جدول programs، articles ← جدول articles، faqs ← جدول faqs.
   كل حقل نصي بصيغة { ar, en }. لا تضف هنا إلا معلومات موثّقة. */
window.SITE_CFG = {
  brand: "Ahmed Aldeib",
  /* شريط أعلى الهيدر: اضبط enabled على false لإخفائه */
  maintenance: { enabled: true },
  /* بيانات التواصل والروابط الاجتماعية: اتركها فارغة حتى تُعتمد، وستظهر تلقائيًا عند تعبئتها */
  contact: { email: "", phone: "", whatsapp: "", address: "" },
  social: {
    whatsapp: "https://wa.me/message/WFY6JB3E3WVLL1",
    linkedin: "https://www.linkedin.com/in/ahmed-aldeib",
    facebook: "https://www.facebook.com/share/1BmbRpiUu9/",
    instagram: "https://www.instagram.com/ahmedaldeibpmp",
    tiktok: "https://www.tiktok.com/@ahmed.aldeib",
    youtube: "https://youtube.com/@ahmedaldeibpmp"
  },
  /* شارة الشراكة: اضبط enabled على false لإخفائها من كل المواضع */
  partner: {
    enabled: true, year: 2026, badge: "assets/pmi-atp-2026.png",
    verify: "https://www.credly.com/badges/f364fefd-ff14-4868-bf99-52a0725adaf8", /* رابط التحقق من الشارة على Credly؛ اتركه فارغًا لإلغاء الربط */
    name: { ar: "شريك تدريب معتمد من معهد إدارة المشاريع (PMI®)", en: "Authorized Training Partner of the Project Management Institute (PMI®)" }
  },
  trainer: {
    name: { ar: "م. أحمد الديب", en: "Eng. Ahmed Aldeib" },
    photo: "assets/hero-7.webp",              /* صورة المدرب (تُقصّ تلقائيًا) */
    credentials: [                          /* المؤهلات الموثّقة: مجموعات، وكل عنصر [الرمز، الاسم] */
      { t: { ar: "المؤهل الأكاديمي", en: "Academic Qualification" }, items: [{ ar: "بكالوريوس الهندسة المدنية – جامعة طرابلس", en: "B.Sc. Civil Engineering – University of Tripoli", sub: "B.Sc. Civil Engineering" }] },
      { t: { ar: "الشهادات المهنية الدولية", en: "International Professional Certifications" }, items: [["PMP®", "Project Management Professional"], ["PMI-RMP®", "Risk Management Professional"], ["PMI-ACP®", "Agile Certified Practitioner"], ["PMI-CAPM®", "Certified Associate in Project Management"], ["PMI-CP™", "Construction Professional"], ["PMI-PMOCP™", "PMO Certified Professional"], ["AMI", "Certified PM Professional"]] },
      { t: { ar: "العضويات والاعتمادات المهنية", en: "Professional Memberships" }, items: [["PMI", "Project Management Institute Member"], ["PMOGA", "PMO Global Alliance Member"]] }
    ],
    areas: [
      { ar: "الهندسة المدنية", en: "Civil Engineering", icon: "building" },
      { ar: "إدارة المشاريع", en: "Project Management", icon: "clipboard" },
      { ar: "التدريب المهني", en: "Professional Training", icon: "users" },
      { ar: "إدارة المخاطر", en: "Risk Management", icon: "shield" },
      { ar: "إدارة الإنشاءات", en: "Construction Management", icon: "layers" },
      { ar: "مكاتب المشاريع والحوكمة", en: "PMO & Governance", icon: "flag" },
      { ar: "العقود والامتثال", en: "Contracts & Compliance", icon: "scale" }
    ]
  }
};

window.PROGRAMS = [
  { id: "pmp", code: "PMP®", art: "roadmap", courses: ["pm101", "pm201", "pm301", "pm401"],
    name: { ar: "محترف إدارة المشاريع", en: "Project Management Professional" },
    desc: { ar: "شهادة لمديري المشاريع ذوي الخبرة تغطي الجوانب البشرية والعمليات وبيئة الأعمال، بمنهجيات تنبؤية ورشيقة وهجينة.", en: "A credential for experienced project managers covering people, process and business environment across predictive, agile and hybrid approaches." },
    audience: { ar: "مديرو المشاريع الذين يقودون فرقًا ومشاريع بخبرة عملية.", en: "Project managers who lead teams and projects with practical experience." } },
  { id: "capm", code: "CAPM®", art: "steps", courses: ["pm101", "pm201"],
    name: { ar: "مساعد إدارة المشاريع المعتمد", en: "Certified Associate in Project Management" },
    desc: { ar: "مدخل معتمد لمن يبدأ مسيرته في إدارة المشاريع، يؤسس للمفاهيم والمصطلحات والعمليات الأساسية.", en: "An entry-level credential that builds the core concepts, terminology and processes of project management." },
    audience: { ar: "المبتدئون والخريجون الجدد ومن ينتقل إلى إدارة المشاريع.", en: "Beginners, new graduates and those moving into project management." } },
  { id: "rmp", code: "PMI-RMP®", art: "shield", soon: true, courses: [],
    name: { ar: "محترف إدارة المخاطر", en: "Risk Management Professional" },
    desc: { ar: "تخصص في إدارة المخاطر: تحديدها وتحليلها وتخطيط الاستجابة لها ومتابعتها على مستوى المشروع.", en: "A specialization in risk management: identifying, analyzing, planning responses to and monitoring project risks." },
    audience: { ar: "مديرو المخاطر ومديرو المشاريع المعنيون بالمخاطر.", en: "Risk managers and project managers responsible for risk." } },
  { id: "acp", code: "PMI-ACP®", art: "cycle", soon: true, courses: [],
    name: { ar: "ممارس رشيق معتمد", en: "Agile Certified Practitioner" },
    desc: { ar: "تغطي الأساليب الرشيقة مثل Scrum وKanban والتفكير الرشيق عبر دورة حياة المنتج.", en: "Covers agile approaches such as Scrum, Kanban and agile thinking across the product life cycle." },
    audience: { ar: "أعضاء الفرق الرشيقة ومديرو المشاريع المنتقلون إلى Agile.", en: "Agile team members and project managers moving to Agile." } },
  { id: "pmicp", code: "PMI-CP™", art: "crane", soon: true, courses: [],
    name: { ar: "محترف مشاريع البناء", en: "Construction Professional" },
    desc: { ar: "برنامج موجّه لمحترفي مشاريع الإنشاء والبناء: التخطيط والتكلفة والجودة والمخاطر في بيئة المواقع.", en: "A program for construction project professionals: planning, cost, quality and risk in a site environment." },
    audience: { ar: "مهندسو المواقع ومديرو مشاريع الإنشاءات.", en: "Site engineers and construction project managers." } },
  { id: "pmocp", code: "PMI-PMOCP™", art: "hub", soon: true, courses: [],
    name: { ar: "محترف مكاتب إدارة المشاريع", en: "PMO Certified Professional" },
    desc: { ar: "تخصص في مكاتب إدارة المشاريع: الحوكمة ودعم التنفيذ ومواءمة المشاريع مع الأهداف الاستراتيجية.", en: "A specialization in project management offices: governance, delivery support and alignment of projects with strategy." },
    audience: { ar: "العاملون في مكاتب المشاريع وقيادات الحوكمة.", en: "PMO staff and governance leaders." } }
];

window.BENEFITS = [
  { icon: "target", t: { ar: "تعلّم متخصص", en: "Specialized Learning" }, d: { ar: "محتوى يركّز على إدارة المشاريع دون تشتيت.", en: "Content focused on project management, without distraction." } },
  { icon: "award", t: { ar: "تدريب احترافي", en: "Professional Training" }, d: { ar: "مادة علمية يعدّها مدرّب متخصص في المجال.", en: "Learning material prepared by a specialized trainer." } },
  { icon: "check", t: { ar: "تقييمات تفاعلية", en: "Interactive Assessments" }, d: { ar: "اختبارات بنتيجة فورية وشرح لكل إجابة.", en: "Quizzes with instant results and an explanation for every answer." } },
  { icon: "book", t: { ar: "مصادر تعلم", en: "Learning Resources" }, d: { ar: "دروس منظمة وأدوات حساب مثل القيمة المكتسبة وPERT.", en: "Structured lessons and calculators such as earned value and PERT." } },
  { icon: "chart", t: { ar: "متابعة الأداء", en: "Performance Tracking" }, d: { ar: "تتبّع تقدمك في الدروس ونتائج اختباراتك.", en: "Track your lesson progress and quiz results." } },
  { icon: "phone", t: { ar: "تعلّم مرن", en: "Flexible Learning" }, d: { ar: "تصميم متجاوب يعمل على الحاسوب والجوال.", en: "A responsive design that works on desktop and mobile." } }
];

window.STEPS = [
  { icon: "user", t: { ar: "أنشئ حسابك", en: "Create Your Account" }, d: { ar: "أنشئ حسابك على المنصة لتتمكن من التسجيل، والوصول إلى محتواك التعليمي، ومتابعة تقدمك ونتائجك.", en: "Create your account on the platform so you can enroll, access your learning content, and track your progress and results." } },
  { icon: "layers", t: { ar: "اختر برنامجك واشترك", en: "Choose & Enroll" }, d: { ar: "تصفّح البرامج التدريبية، واختر الدورة المناسبة لأهدافك المهنية، ثم اضغط على «اشترك الآن» وتواصل معنا لاستكمال إجراءات الاشتراك وتحديد طريقة التدريب.", en: "Browse the training programs, choose the course that fits your professional goals, then press “Subscribe Now” and contact us to complete enrollment and choose your training method." } },
  { icon: "play", t: { ar: "تعلّم وتدرّب", en: "Learn & Practice" }, d: { ar: "بحسب البرنامج الذي اخترته، ستلتحق بالتدريب الحضوري أو الافتراضي. ومن خلال حسابك على المنصة، يمكنك متابعة الدروس التعليمية، والاستفادة من المحتوى المنظم، والتدرب عبر الاختبارات المحاكية للامتحان الدولي.", en: "Depending on the program you chose, you will join in-person or virtual training. Through your platform account you can follow the lessons, use the structured content, and practice with exams that simulate the international exam." } },
  { icon: "chart", t: { ar: "أكمل تأهيلك", en: "Complete Your Preparation" }, d: { ar: "أكمل متطلبات الدورة التحضيرية، وقيّم مستواك من خلال الاختبارات المحاكية. عند إتمام البرنامج، تحصل على شهادة إتمام الدورة التحضيرية التي تؤكد إتمامك البرنامج التدريبي وتساهم في استيفاء متطلبات الأهلية للتقدم إلى الشهادة الدولية، وفق متطلبات الجهة المانحة.", en: "Complete the preparation course requirements and assess your level through the simulated exams. When you finish the program, you receive a preparation-course completion certificate that confirms you completed the training and helps you meet the eligibility requirements to apply for the international certification, according to the awarding body's requirements." } }
];

window.KCATS = [
  { slug: "blog", icon: "file", href: "#/blog", t: { ar: "المدونة", en: "Blog" } },
  { slug: "templates", icon: "clipboard", t: { ar: "النماذج والقوالب", en: "Templates & Forms" } },
  { slug: "glossary", icon: "book", t: { ar: "المصطلحات المهنية", en: "Professional Glossary" } }
];

/* المقالات: فارغة عمدًا. الشكل المتوقع لكل مقال:
   { slug, category (من KCATS), title:{ar,en}, summary:{ar,en}, date:"2026-01-31", image:"url" } */
window.ARTICLES = [];

window.FAQS = [
  { q: { ar: "ما هي منصة Ahmed Aldeib؟", en: "What is Ahmed Aldeib?" }, a: { ar: "منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع بإشراف م. أحمد الديب. تضم دورات منظمة ودروسًا واختبارات تفاعلية واختبارات تجريبية وخطة دراسة وشهادات إتمام يمكن التحقق منها.", en: "A learning platform specialized in preparing project management professionals, led by Eng. Ahmed Aldeib. It offers structured courses, lessons, interactive quizzes, practice exams, a study plan and verifiable completion certificates." } },
  { q: { ar: "ما البرامج التدريبية المتاحة؟", en: "Which training programs are available?" }, a: { ar: "نعرض ستة برامج، وكل برنامج هو دورة واحدة: PMP وCAPM متاحان الآن، أما PMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP فقريبًا.", en: "Six programs are presented: PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP. Each program is a single course: PMP and CAPM are available now, while PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are coming soon." } },
  { q: { ar: "كيف أنشئ حسابًا؟", en: "How can I create an account?" }, a: { ar: "اضغط «دخول / إنشاء حساب» وأدخل اسمك وبريدك الإلكتروني وكلمة مرور، مع الهاتف والدولة والمدينة، أو ادخل بحساب Google. وإن نسيت كلمة المرور فاستعدها برابط يصلك على بريدك.", en: "Select “Login / Sign up” and enter your name, email and a password, plus your phone, country and city, or continue with your Google account. If you forget your password, reset it with a link sent to your email." } },
  { q: { ar: "كيف أسجّل في دورة؟", en: "How can I enroll in a course?" }, a: { ar: "أنشئ حسابك ثم افتح صفحة البرنامج (PMP أو CAPM) واضغط «اشترك الآن» وأرسل اسمك وهاتفك، فتُفتح محادثة واتساب معنا. بعد تفعيل اشتراكك تظهر لك دروس الدورة واختباراتها في لوحتك. البرامج الأخرى قريبًا.", en: "Create your account, open a program page (PMP or CAPM), select “Subscribe now” and send your name and phone; a WhatsApp chat with us opens. Once your subscription is activated, the course lessons and quizzes appear in your dashboard. The other programs are coming soon." } },
  { q: { ar: "ماذا أجد داخل الدورة؟", en: "What will I find inside a course?" }, a: { ar: "دروس منظمة واختبارات بعد كل وحدة، واختبارات تجريبية بتصحيح ومراجعة لإجاباتك، وخطة دراسة تساعدك على متابعة تقدمك، ومساعد ذكي للمشتركين. ويُحفظ تقدمك في حسابك.", en: "Structured lessons, quizzes after each unit, practice exams with scoring and answer review, a study plan to track your progress, and an AI assistant for subscribers. Your progress is saved in your account." } },
  { q: { ar: "هل أحصل على شهادة؟", en: "Will I receive a certificate?" }, a: { ar: "نعم، تُصدر المنصة شهادة إتمام عند إنهاء الدورة، ولها رقم تسلسلي يتحقق منه أي شخص من صفحة التحقق. وهي شهادة المنصة وليست شهادة PMI؛ فاختبارات PMI الرسمية وشروطها تُراجع على موقع المعهد.", en: "Yes. The platform issues a completion certificate when you finish a course, with a serial number anyone can check on the verification page. It is the platform’s certificate, not a PMI credential; official PMI exams and requirements are listed on the Institute’s site." } },
  { q: { ar: "هل يمكنني التعلم من الجوال؟", en: "Can I access courses on mobile?" }, a: { ar: "نعم، الموقع متجاوب ويعمل على الهواتف والأجهزة اللوحية وأجهزة الحاسوب، ويمكنك تثبيته كتطبيق على جهازك من رابط «ثبّت التطبيق». ويدعم الوضعين الفاتح والداكن والعربية والإنجليزية.", en: "Yes. The site is responsive and works on phones, tablets and computers, and you can install it as an app from the “Install app” link. It supports light and dark modes, in Arabic and English." } },
  { q: { ar: "كيف أتواصل مع الدعم؟", en: "How can I contact support?" }, a: { ar: "من صفحة «تواصل معنا» أو مباشرة عبر واتساب أو حسابات المنصة على مواقع التواصل.", en: "Through the “Contact” page, directly on WhatsApp, or via the platform’s social accounts." } }
];

/* شارات الشهادات (من PMI) لكل برنامج */
(function () {
  const B = { pmp: "pmp.png", capm: "capm.webp", rmp: "rmp.webp", acp: "acp.png", pmicp: "cp.png", pmocp: "pmocp.png" };
  window.PROGRAMS.forEach((p) => { if (B[p.id]) p.badge = "assets/badges/" + B[p.id]; });
})();

/* الدول للتسجيل والملف الشخصي: [العربي، English]. القيمة المخزنة هي الاسم العربي. */
window.COUNTRIES = [["ليبيا", "Libya"], ["مصر", "Egypt"], ["تونس", "Tunisia"], ["الجزائر", "Algeria"], ["المغرب", "Morocco"], ["السودان", "Sudan"], ["موريتانيا", "Mauritania"], ["السعودية", "Saudi Arabia"], ["الإمارات", "United Arab Emirates"], ["قطر", "Qatar"], ["الكويت", "Kuwait"], ["البحرين", "Bahrain"], ["عُمان", "Oman"], ["اليمن", "Yemen"], ["العراق", "Iraq"], ["سوريا", "Syria"], ["لبنان", "Lebanon"], ["الأردن", "Jordan"], ["فلسطين", "Palestine"], ["الصومال", "Somalia"], ["جيبوتي", "Djibouti"], ["جزر القمر", "Comoros"], ["تركيا", "Türkiye"], ["إيران", "Iran"], ["باكستان", "Pakistan"], ["الهند", "India"], ["بنغلاديش", "Bangladesh"], ["إندونيسيا", "Indonesia"], ["ماليزيا", "Malaysia"], ["نيجيريا", "Nigeria"], ["كينيا", "Kenya"], ["إثيوبيا", "Ethiopia"], ["جنوب أفريقيا", "South Africa"], ["بريطانيا", "United Kingdom"], ["ألمانيا", "Germany"], ["فرنسا", "France"], ["إيطاليا", "Italy"], ["إسبانيا", "Spain"], ["هولندا", "Netherlands"], ["السويد", "Sweden"], ["مالطا", "Malta"], ["الولايات المتحدة", "United States"], ["كندا", "Canada"], ["أستراليا", "Australia"], ["الصين", "China"], ["أخرى", "Other"]];
window.countryOptions = (sel, ar) => '<option value="">' + (ar ? "اختر الدولة" : "Select country") + "</option>" + window.COUNTRIES.map((c) => '<option value="' + c[0] + '"' + (sel === c[0] ? " selected" : "") + ">" + (ar ? c[0] : c[1]) + "</option>").join("") + (sel && !window.COUNTRIES.some((c) => c[0] === sel) ? '<option value="' + String(sel).replace(/[&<>"']/g, "") + '" selected>' + String(sel).replace(/[&<>"']/g, "") + "</option>" : "");
/* الاسم يُكتب بالإنجليزية مطابقًا لجواز السفر (يظهر على الشهادة): يُرجع الاسم منظَّفًا، أو "" إن لم يصلح (أحرف لاتينية، اسمان على الأقل). */
window.passportName = (v) => { const n = String(v || "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim(); return /^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/.test(n) && n.indexOf(" ") > 0 ? n : ""; };
window.passportNameMsg = (ar) => ar === false ? "Enter your name in English exactly as on your passport (Latin letters, first and family name at least)." : "اكتب الاسم بالإنجليزية مطابقًا لجواز السفر (أحرف إنجليزية، الاسم واللقب على الأقل).";
/* المعرّفات: رقم المستخدم «USR-0001» ثابت لكل حساب؛ رقم المتدرب لكل دورة بتسلسل مستقل «PMP-0001» (جدول course_trainees). */
window.pad4 = (n) => String(n).padStart(4, "0");
window.userNo = (p) => (p && p.role === "admin" ? "ADMIN" : p && p.member_code ? "USR-" + window.pad4(parseInt(String(p.member_code).replace(/^\D+/, ""), 10)) : "");
/* رقم التسجيل المعتمد «REG-CAPM-A-0001» (A رمز المدرب أحمد الديب)؛ المدير «CAPM-ADMIN» خارج التسلسل. */
window.courseNo = (code, n) => { if (!n) return ""; const c = String(code).replace(/[®™\s]/g, "").toUpperCase().replace(/^PMI-/, ""); return n === "ADMIN" ? c + "-ADMIN" : "REG-" + c + "-A-" + window.pad4(n); };
/* شارة رقم المتدرب بلون دورته (--cc من js/course-colors.js) */
window.tnBadge = (pid, text) => (text ? '<bdi class="tn-badge" dir="ltr" data-pid="' + String(pid).replace(/[&<>"']/g, "") + '">' + String(text).replace(/[&<>"']/g, "") + "</bdi>" : "—");
