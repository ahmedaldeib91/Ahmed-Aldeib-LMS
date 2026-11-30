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
    name: { ar: "شريك تدريب معتمد من معهد إدارة المشاريع (PMI®)", en: "Authorized Training Partner of the Project Management Institute (PMI®)" }
  },
  trainer: {
    name: { ar: "م. أحمد الديب", en: "Eng. Ahmed Aldeib" },
    photo: "assets/hero-3.webp",              /* صورة المدرب (تُقصّ تلقائيًا) */
    credentials: [],                        /* أضف المؤهلات الموثّقة فقط: [{ ar:"", en:"" }] */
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
  { icon: "user", t: { ar: "أنشئ حسابك", en: "Create Your Account" }, d: { ar: "سجّل اسمك لتبدأ وتُحفظ نتائجك.", en: "Register your name to begin and keep your results." } },
  { icon: "layers", t: { ar: "اختر برنامجك", en: "Choose Your Program" }, d: { ar: "تصفّح البرامج واختر ما يناسب هدفك المهني.", en: "Browse programs and choose what fits your career goal." } },
  { icon: "play", t: { ar: "ابدأ التعلم", en: "Start Learning" }, d: { ar: "تابع الدروس بالترتيب وأكملها بوتيرتك.", en: "Follow the lessons in order at your own pace." } },
  { icon: "chart", t: { ar: "قيّم تقدمك", en: "Assess Your Progress" }, d: { ar: "اختبر فهمك واحصل على شهادة إتمام الدورة.", en: "Test your understanding and earn a course completion certificate." } }
];

window.KCATS = [
  { slug: "blog", icon: "file", href: "#/blog", t: { ar: "المدونة", en: "Blog" } },
  { slug: "exams", icon: "check", href: "#/exams", noArticles: true, t: { ar: "الاختبارات التجريبية", en: "Practice Exams" } },
  { slug: "templates", icon: "clipboard", t: { ar: "النماذج والقوالب", en: "Templates & Forms" } },
  { slug: "case-studies", icon: "chart", t: { ar: "دراسات الحالة", en: "Case Studies" } },
  { slug: "glossary", icon: "book", t: { ar: "المصطلحات المهنية", en: "Professional Glossary" } }
];

/* المقالات: فارغة عمدًا. الشكل المتوقع لكل مقال:
   { slug, category (من KCATS), title:{ar,en}, summary:{ar,en}, date:"2026-01-31", image:"url" } */
window.ARTICLES = [];

window.FAQS = [
  { q: { ar: "ما هي منصة Ahmed Aldeib؟", en: "What is Ahmed Aldeib?" }, a: { ar: "منصة تعليمية متخصصة في إعداد وتأهيل محترفي إدارة المشاريع من خلال دورات منظمة ودروس واختبارات تفاعلية.", en: "A learning platform specialized in preparing project management professionals through structured courses, lessons and interactive quizzes." } },
  { q: { ar: "ما البرامج التدريبية المتاحة؟", en: "Which training programs are available?" }, a: { ar: "نعرض ستة برامج، وكل برنامج هو دورة واحدة: PMP وCAPM متاحان الآن، أما PMI-RMP وPMI-ACP وPMI-CP وPMI-PMOCP فقريبًا.", en: "Six programs are presented: PMP, CAPM, PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP. Each program is a single course: PMP and CAPM are available now, while PMI-RMP, PMI-ACP, PMI-CP and PMI-PMOCP are coming soon." } },
  { q: { ar: "كيف أنشئ حسابًا؟", en: "How can I create an account?" }, a: { ar: "اضغط «إنشاء حساب» وأدخل اسمك. يُحفظ تقدمك على جهازك حاليًا، وسيُضاف التسجيل بالبريد الإلكتروني لاحقًا.", en: "Select “Create Account” and enter your name. Your progress is stored on your device for now; email sign-up will be added later." } },
  { q: { ar: "كيف أسجّل في دورة؟", en: "How can I enroll in a course?" }, a: { ar: "افتح صفحة البرنامج (PMP أو CAPM) وابدأ دروسه مباشرة. البرامج الأخرى قريبًا.", en: "Open a program page (PMP or CAPM) and start its lessons right away. The other programs are coming soon." } },
  { q: { ar: "هل يمكنني التعلم من الجوال؟", en: "Can I access courses on mobile?" }, a: { ar: "نعم، الموقع متجاوب ويعمل على الهواتف والأجهزة اللوحية وأجهزة الحاسوب.", en: "Yes. The site is responsive and works on phones, tablets and computers." } },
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
