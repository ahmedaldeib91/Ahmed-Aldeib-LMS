/* دليل الشهادة في صفحة البرنامج (نظرة عامة، شروط، رسوم، امتحان، محاور، خطوات، أسئلة).
   المحتوى لكل برنامج في DATA بصيغة [عربي، إنجليزي]. الأرقام قد تغيّرها PMI: راجعها دوريًا. */
(function () {
  "use strict";
  const DATA = {
    capm: {
      url: "https://www.pmi.org/certifications/certified-associate-capm",
      intro: ["شهادة PMI لمستوى البداية في إدارة المشاريع. تثبّت أساسيات إدارة المشاريع ومصطلحاتها، وهي نقطة الانطلاق نحو شهادات PMI الكبرى ومنها PMP.", "PMI's entry-level project management certification. It establishes the fundamentals and vocabulary of project management and is a starting point towards PMI's senior certifications, including the PMP."],
      who: [["الخريجون الجدد ومن يبدؤون مسارهم في إدارة المشاريع.", "New graduates and people starting out in project management."],
        ["من لا تتوفر لديهم خبرة كافية لشهادة PMP.", "Those without enough experience yet for the PMP."],
        ["أعضاء فرق المشاريع الراغبون في التدرج إلى مدير مشروع.", "Project team members who want to grow into project managers."],
        ["المهندسون والفنيون الذين يريدون أساسًا معتمدًا في المنهجيات.", "Engineers and technicians who want a recognised grounding in methods."]],
      roles: ["أدوار شائعة بعدها: منسق مشروع، ومدير مشروع مبتدئ.", "Common roles afterwards: project coordinator and junior project manager."],
      benefits: [["لغة مهنية مشتركة", "A shared professional language", "أساس معتمد من PMI.", "A PMI-recognised foundation."],
        ["تغني عن 35 ساعة PMP", "Covers the PMP 35 hours", "تغطي شرط الساعات التدريبية لامتحان PMP.", "Meets the training-hours requirement for the PMP exam."],
        ["بلا خبرة عملية", "No work experience", "لا تشترط خبرة عملية.", "No project experience required."],
        ["امتحان بالعربية", "Exam in Arabic", "الامتحان متاح باللغة العربية.", "The exam is available in Arabic."]],
      facts: [["150", "سؤالًا", "questions"], ["3", "ساعات", "hours"], ["23", "ساعة تعليمية", "education hours"], ["3", "محاولات", "attempts"]],
      eligibility: [["المؤهل", "Qualification", "شهادة ثانوية أو ما يعادلها", "Secondary diploma or equivalent"],
        ["العمر", "Age", "18 سنة فأكثر", "18 or older"],
        ["التعليم", "Education", "23 ساعة على الأقل في إدارة المشاريع قبل الامتحان", "At least 23 hours of project management education before the exam"],
        ["العضوية", "Membership", "ليست شرطًا", "Not required"],
        ["التدقيق", "Audit", "قد يُطلب تدقيق على الطلب", "Your application may be audited"]],
      fees: [["الامتحان للأعضاء", "Exam, PMI members", "$158"], ["الامتحان لغير الأعضاء", "Exam, non-members", "$210"]],
      feesNote: ["الأسعار تتبع حالة العضوية والمنطقة وقد تتغير. راجع pmi.org قبل التسجيل.", "Fees depend on membership and region and may change. Check pmi.org before registering."],
      exam: [["عدد الأسئلة", "Questions", "150 (منها 15 تجريبية غير محتسبة)", "150 (15 of them unscored pretest)"],
        ["المدة", "Duration", "3 ساعات", "3 hours"],
        ["نوع الأسئلة", "Question types", "اختيار من متعدد، وسحب وإفلات، وأسئلة مصوّرة، ونقاط ساخنة", "Multiple choice, drag and drop, graphic-based and hotspot"],
        ["مكان الامتحان", "Where", "مركز Pearson VUE أو عن بُعد", "Pearson VUE centre or online"],
        ["فترة الأهلية", "Eligibility period", "سنة واحدة", "One year"],
        ["المحاولات", "Attempts", "حتى 3 مرات خلال فترة الأهلية", "Up to 3 within the eligibility period"]],
      domains: [["أساسيات إدارة المشاريع والمفاهيم الرئيسية", "Project management fundamentals and core concepts", 36],
        ["أطر تحليل الأعمال", "Business analysis frameworks", 27],
        ["أطر ومنهجيات Agile", "Agile frameworks and methodologies", 20],
        ["المنهجيات التنبؤية (المبنية على الخطة)", "Predictive, plan-based methodologies", 17]],
      steps: [["تأكد من استيفاء الشروط.", "Check that you meet the requirements."],
        ["أكمل 23 ساعة تعليمية.", "Complete 23 hours of education."],
        ["قدّم طلبك على pmi.org.", "Apply on pmi.org."],
        ["ادفع الرسوم.", "Pay the fee."],
        ["احجز موعد الامتحان.", "Schedule your exam."],
        ["اجتز الامتحان خلال سنة.", "Pass the exam within one year."],
        ["حافظ على الشهادة: 15 وحدة PDU كل 3 سنوات.", "Maintain it: 15 PDUs every three years."]],
      faq: [["هل أحتاج خبرة عملية؟", "Do I need work experience?", "لا، يكفي 23 ساعة تعليمية.", "No. 23 hours of education are enough."],
        ["ما الفرق بينها وبين PMP؟", "How is it different from the PMP?", "CAPM للمبتدئين، وPMP لمن قادوا مشاريع فعلًا.", "CAPM is for beginners; PMP is for people who have already led projects."],
        ["هل أحتاج عضوية PMI؟", "Do I need PMI membership?", "لا، لكنها تخفّض رسم الامتحان.", "No, but it lowers the exam fee."],
        ["هل تنتهي صلاحيتها؟", "Does it expire?", "تحتاج 15 وحدة PDU كل 3 سنوات للتجديد.", "You need 15 PDUs every three years to renew."]]
    },
    pmp: {
      url: "https://www.pmi.org/certifications/project-management-pmp",
      intro: ["شهادة PMI لمن يقودون المشاريع. تُثبت قدرتك على إدارة الأفراد والعمليات وأولويات بيئة الأعمال، بأي أسلوب عمل: تنبؤي أو هجين أو Agile، ودون ارتباط بمنهجية أو قطاع أو بلد بعينه.", "PMI's certification for people who lead projects. It shows you can manage people, processes and business priorities in any way of working (predictive, hybrid or agile), without being tied to a methodology, industry or geography."],
      who: [["من يقودون المشاريع ويتحملون مسؤولية التخطيط والقرارات والتسليم.", "People who lead projects and own planning, decisions and delivery."],
        ["مديرو المشاريع أصحاب الخبرة (3 سنوات فأكثر بحسب المؤهل).", "Experienced project managers (3 or more years, depending on education)."],
        ["من يريدون اعترافًا مهنيًا عالميًا يفتح فرصًا وظيفية أوسع.", "Those who want globally recognised credentials and wider career options."]],
      roles: ["يحمل شهادة PMP أكثر من 1.7 مليون شخص حول العالم (بحسب PMI).", "Over 1.7 million people hold the PMP worldwide (per PMI)."],
      benefits: [["دخل أعلى", "Higher pay", "يذكر حاملوها وسيط دخل أعلى بنحو 17% مقارنة بغيرهم (بيانات PMI).", "Holders report median salaries about 17% higher than non-holders (PMI data)."],
        ["اعتراف عالمي", "Global recognition", "يعدّها أصحاب العمل المعيار الذهبي لمحترفي المشاريع.", "Employers treat it as the gold standard for project professionals."],
        ["غير مرتبطة بمنهجية", "Method-agnostic", "تغطي العمل التنبؤي والهجين والرشيق.", "Covers predictive, hybrid and agile work."],
        ["امتحان بالعربية", "Exam in Arabic", "الامتحان متاح بالعربية ولغات أخرى.", "The exam is offered in Arabic and other languages."]],
      facts: [["180", "سؤالًا", "questions"], ["4", "ساعات", "hours"], ["35", "ساعة تدريبية", "training hours"], ["3", "محاولات بالسنة", "attempts per year"]],
      eligTitle: ["شروط الخبرة (واحد من التالي)", "Experience requirements (one of)"],
      eligibility: [["الثانوية أو ما يعادلها", "High school diploma", "5 سنوات خبرة في إدارة المشاريع", "5 years managing projects"],
        ["دبلوم متوسط أو مهني", "Associate or vocational diploma", "4 سنوات خبرة", "4 years managing projects"],
        ["بكالوريوس أو أعلى", "Bachelor's or higher", "3 سنوات خبرة", "3 years managing projects"],
        ["برنامج معتمد من PMI GAC", "PMI GAC programme", "سنتان خبرة (بكالوريوس أو دراسات عليا)", "2 years managing projects"]],
      eligNote: ["تُحتسب الخبرة خلال آخر 10 سنوات، ولا تُحسب المدد المتداخلة مرتين، ويُدرج كل مشروع منفصلًا في الطلب.", "Experience must fall within the last 10 years; overlapping periods are not counted twice and each project is listed separately."],
      extraTitle: ["التدريب المطلوب (35 ساعة) عبر أحد التالي", "Required training (35 hours) via one of"],
      extra: [["دورة ذاتية عبر الإنترنت (Online, on-demand).", "An online, on-demand course."],
        ["دورة مباشرة مع مدرّب (حضورية أو عن بُعد)، ومنذ 1 ديسمبر 2026 تُقبل فقط من شريك تدريب معتمد (ATP) أو مزوّد REP في الصين أو برنامج تعليم عالٍ مؤهل ومعتمد.", "A live instructor-led class. From 1 December 2026 these count only if delivered by a PMI Authorized Training Partner, a China REP or an eligible accredited higher-education programme."],
        ["شهادة CAPM سارية تغني عن شرط التدريب.", "An active CAPM certification also meets the training requirement."]],
      fees: [["رسم الامتحان للأعضاء", "Exam fee, PMI members", "$284"], ["رسم الامتحان الكامل", "Full exam fee", "$575"]],
      feesNote: ["تُدفع الرسوم بعد قبول طلبك وقبل حجز الموعد. الأسعار كما ظهرت في صفحة PMI وقد تختلف حسب المنطقة أو تتغير.", "The fee is due only after your application is accepted. Prices are as shown on PMI's page and may vary by region or change."],
      exam: [["عدد الأسئلة", "Questions", "180", "180"], ["المدة", "Duration", "240 دقيقة (4 ساعات)", "240 minutes (4 hours)"],
        ["الاستراحات", "Breaks", "استراحتان، كل منهما 10 دقائق", "Two 10-minute breaks"],
        ["مكان الامتحان", "Where", "مركز Pearson VUE (المفضّل) أو عن بُعد بأمان", "Pearson VUE test centre (recommended) or securely online"],
        ["اللغات", "Languages", "العربية والإنجليزية وغيرهما", "Arabic, English and others"],
        ["إعادة الامتحان", "Retakes", "حتى 3 مرات خلال سنة", "Up to three times in one year"]],
      domains: [["العمليات (Process)", "Process", 41], ["الأفراد (People)", "People", 33], ["بيئة الأعمال (Business Environment)", "Business Environment", 26]],
      steps: [["تأكد من استيفاء شرط الخبرة.", "Confirm you meet the experience requirement."],
        ["أكمل 35 ساعة تدريبية.", "Complete 35 hours of training."],
        ["قدّم طلبك على pmi.org.", "Apply on pmi.org."],
        ["بعد قبول الطلب ادفع الرسوم واحجز الموعد.", "Once accepted, pay the fee and schedule your exam."],
        ["ذاكر وتدرّب باختبارات تجريبية ثم اجتز الامتحان.", "Study, take practice tests, then pass the exam."],
        ["حافظ على الشهادة: 60 وحدة PDU كل 3 سنوات.", "Maintain it: 60 PDUs every three years."]],
      faq: [["هل تكفي شهادة CAPM بدل 35 ساعة؟", "Does a CAPM replace the 35 hours?", "نعم، إن كانت سارية.", "Yes, if it is active."],
        ["متى أدفع رسم الامتحان؟", "When do I pay?", "بعد قبول طلبك وعندما تكون جاهزًا للحجز.", "After your application is accepted and you are ready to schedule."],
        ["أين أؤدي الامتحان؟", "Where do I sit the exam?", "في مركز Pearson VUE أو عن بُعد، ومع هوية مصوّرة سارية.", "At a Pearson VUE centre or online, with a valid photo ID."],
        ["ماذا لو لم أنجح؟", "What if I fail?", "يمكنك إعادة الامتحان حتى 3 مرات خلال السنة.", "You may retake it, up to three times in one year."],
        ["هل تنتهي صلاحيتها؟", "Does it expire?", "تحتاج 60 وحدة تطوير مهني (PDU) كل 3 سنوات للتجديد.", "You need 60 PDUs every three years to renew."]]
    },
    acp: {
      url: "https://www.pmi.org/certifications/agile-acp",
      intro: ["شهادة PMI لممارسي Agile. تُثبت خبرتك في الأساليب الرشيقة على اختلافها (Scrum وLean وKanban وغيرها)، وامتحانها محايد تجاه الأطر ومعتمد وفق ISO.", "PMI's certification for agile practitioners. It demonstrates expertise across agile ways of working (Scrum, Lean, Kanban and more) with a framework-agnostic, ISO-accredited exam."],
      who: [["مالكو المنتج (Product Owner) ومدراء المنتجات.", "Product owners and product managers."], ["Scrum Master وقادة الفرق الرشيقة ومدربو Agile.", "Scrum masters, agile team leads and agile coaches."], ["المطورون ومديرو المشاريع العاملون في بيئات رشيقة.", "Developers and project managers working in agile environments."]],
      roles: ["مناسبة لمختلف الأدوار داخل الفرق الرشيقة.", "Relevant to a wide range of roles in agile teams."],
      benefits: [["فرص جديدة", "New opportunities", "86% من حامليها تأهلوا لفرص جديدة (بيانات PMI).", "86% of holders qualified for new opportunities (PMI data)."], ["تقدير مهني", "Recognition", "84% حصلوا على تقدير يدعم تقدمهم المهني (بيانات PMI).", "84% gained recognition for career advancement (PMI data)."], ["محايدة تجاه الأطر", "Framework-agnostic", "لا ترتبط بإطار رشيق واحد.", "Not tied to a single agile framework."], ["امتحان بالعربية", "Exam in Arabic", "العربية ضمن لغات الامتحان.", "Arabic is among the exam languages."]],
      facts: [["120", "سؤالًا", "questions"], ["3", "ساعات", "hours"], ["21", "ساعة تدريبية", "training hours"], ["3", "محاولات بالسنة", "attempts per year"]],
      eligTitle: ["الخبرة الرشيقة (واحد من التالي)، مع شهادة ثانوية أو أعلى", "Agile experience (one of), plus a secondary diploma or higher"],
      eligibility: [["الخيار 1", "Option 1", "سنتان خبرة في Agile خلال آخر 5 سنوات", "2 years of agile experience in the past 5 years"], ["الخيار 2", "Option 2", "درجة من برنامج معتمد من GAC + سنة خبرة", "Degree from a GAC-accredited programme + 1 year"], ["الخيار 3", "Option 3", "شهادة Agile من جهة أخرى + سنة خبرة", "A third-party agile certification + 1 year"], ["الخيار 4", "Option 4", "حمل شهادة PMP®", "Holding the PMP®"]],
      extraTitle: ["التدريب المطلوب (21 ساعة في Agile) عبر أحد التالي", "Required training (21 hours in agile) via one of"],
      extra: [["دورة PMI الرسمية للتحضير لامتحان ACP.", "PMI's authorized ACP exam prep course."], ["دورة تحضير لدى شريك تدريب معتمد (ATP).", "A prep course from an Authorized Training Partner."], ["دورات تدريبية من جهات أخرى.", "Third-party training courses."]],
      fees: [["رسم الامتحان للأعضاء", "Exam fee, PMI members", "$305"], ["رسم الامتحان الكامل", "Full exam fee", "$347"]],
      feesNote: ["تُدفع الرسوم بعد قبول طلبك وقبل حجز الموعد. الأسعار كما ظهرت في صفحة PMI وقد تختلف حسب المنطقة أو تتغير.", "The fee is due only after your application is accepted. Prices are as shown on PMI's page and may vary by region or change."],
      exam: [["عدد الأسئلة", "Questions", "120 سؤال اختيار من متعدد", "120 multiple-choice"], ["المدة", "Duration", "180 دقيقة (3 ساعات)", "180 minutes (3 hours)"], ["الاستراحات", "Breaks", "استراحة واحدة 10 دقائق", "One 10-minute break"], ["مكان الامتحان", "Where", "مركز Pearson VUE (المفضّل) أو عن بُعد بأمان", "Pearson VUE test centre (recommended) or securely online"], ["اللغات", "Languages", "العربية والإنجليزية وغيرهما", "Arabic, English and others"], ["إعادة الامتحان", "Retakes", "حتى 3 مرات خلال سنة", "Up to three times in one year"]],
      domains: [["العقلية الرشيقة (Mindset)", "Mindset", 28], ["التسليم (Delivery)", "Delivery", 28], ["القيادة (Leadership)", "Leadership", 25], ["المنتج (Product)", "Product", 19]],
      steps: [["تأكد من استيفاء شروط الخبرة.", "Check the experience requirements."], ["أكمل 21 ساعة تدريبية.", "Complete 21 hours of training."], ["قدّم طلبك على pmi.org.", "Apply on pmi.org."], ["بعد قبول الطلب ادفع الرسوم واحجز الموعد.", "Once accepted, pay and schedule."], ["اجتز الامتحان.", "Pass the exam."], ["حافظ على الشهادة: 30 وحدة PDU كل 3 سنوات.", "Maintain it: 30 PDUs every three years."]],
      faq: [["هل أحتاج شهادة PMP أولًا؟", "Do I need the PMP first?", "لا، لكنها أحد طرق استيفاء شرط الخبرة.", "No, but it is one way to meet the experience requirement."], ["متى أدفع رسم الامتحان؟", "When do I pay?", "بعد قبول طلبك وعندما تكون جاهزًا للحجز.", "After your application is accepted and you are ready to schedule."], ["ماذا لو لم أنجح؟", "What if I fail?", "يمكنك إعادة الامتحان حتى 3 مرات خلال السنة.", "You may retake it up to three times in one year."], ["هل تنتهي صلاحيتها؟", "Does it expire?", "تحتاج 30 وحدة PDU كل 3 سنوات للتجديد.", "You need 30 PDUs every three years to renew."]]
    },
    pmicp: {
      url: "https://www.pmi.org/certifications/construction",
      intro: ["شهادة PMI Construction Professional متخصصة في قطاع الإنشاءات، تُعدّ مديري مشاريع البناء لقيادة العقود وتخطيطها وإدارتها ومواجهة تحديات القطاع. تقدمها PMI على أنها الشهادة الدولية الوحيدة بمنهج متعمق في الإنشاءات.", "PMI Construction Professional is specialised for construction: it prepares construction project managers to lead, plan and manage contracts and handle industry challenges. PMI presents it as the only internationally recognised certification with an in-depth construction curriculum."],
      who: [["مديرو مشاريع البناء والبنية العمرانية.", "Construction and built-environment project managers."], ["المهندسون ومديرو العقود في مشاريع الإنشاءات.", "Engineers and contract managers on construction projects."], ["من لديهم 3 سنوات خبرة ميدانية في مشاريع إنشائية.", "Those with 3 years of on-the-job construction experience."]],
      roles: ["مسار متقدم بعدها: PMI Senior Construction Professional (PMI-SCP).", "Next step: PMI Senior Construction Professional (PMI-SCP)."],
      benefits: [["قيادة أقوى", "Stronger leadership", "تنمّي التواصل والإصغاء والإدارة القائمة على الالتزام.", "Builds communication, listening and commitment-based management."], ["ابتكار واستدامة", "Innovation and sustainability", "مهارات للتكيف مع متغيرات القطاع ومتطلبات الاستدامة.", "Skills to adapt to industry change and sustainability demands."], ["مهارات للمستقبل", "Future-ready skills", "تساعدك على التميز في قطاع متغير.", "Helps you excel in a changing industry."], ["متخصصة بالإنشاءات", "Construction-specific", "منهج متعمق لقطاع البناء.", "An in-depth construction curriculum."]],
      facts: [["120", "سؤالًا", "questions"], ["230", "دقيقة", "minutes"], ["4", "مقررات تأسيسية", "foundation modules"], ["3", "محاولات بالسنة", "attempts per year"]],
      eligTitle: ["شروط الأهلية (كلها مطلوبة)", "Eligibility (all required)"],
      eligibility: [["المقررات", "Modules", "إكمال المقررات التأسيسية الأربعة", "Complete the four foundation course modules"], ["الخبرة", "Experience", "3 سنوات خبرة في مشاريع الإنشاءات أو البيئة المبنية خلال آخر 10 سنوات", "3 years on construction or built-environment projects within the past 10 years"], ["التدقيق", "Audit", "قد يُطلب إثبات الخبرة عند التدقيق", "You may be audited and asked for proof of experience"]],
      extraTitle: ["المقررات الأربعة (كل منها 14 وحدة PDU، بنحو 6–10 ساعات)", "The four modules (14 PDUs each, about 6–10 hours)"],
      extra: [["اتصالات المشروع (Project Communications).", "Project Communications."], ["إدارة الواجهات (Interface Management).", "Interface Management."], ["إدارة النطاق وأوامر التغيير (Scope & Change Order).", "Scope and Change Order Management."], ["إدارة العقود والمخاطر (Contract & Risk).", "Contract and Risk Management."]],
      fees: [["رسم الامتحان للأعضاء", "Exam fee, PMI members", "$279"], ["رسم الامتحان الكامل", "Full exam fee", "$349"], ["اتصالات المشروع (للأعضاء / كامل)", "Project Communications (member / full)", "$139 / $174"], ["كل مقرر من الثلاثة الأخرى (للأعضاء / كامل)", "Each of the other three (member / full)", "$69 / $104"]],
      feesNote: ["المقررات تُشترى منفصلة عن رسم الامتحان، ويوجد خصم 5% عند شرائها معًا. الأسعار كما ظهرت في صفحة PMI وقد تختلف أو تتغير.", "Course modules are bought separately from the exam fee, with 5% off when bought together. Prices are as shown on PMI's page and may vary or change."],
      exam: [["عدد الأسئلة", "Questions", "120", "120"], ["المدة", "Duration", "230 دقيقة", "230 minutes"], ["مكان الامتحان", "Where", "مركز Pearson VUE (المفضّل) أو عن بُعد بأمان", "Pearson VUE test centre (recommended) or securely online"], ["اللغات", "Languages", "تذكر PMI العربية ضمن اللغات؛ تأكد من التوفر عند الحجز", "PMI lists Arabic among languages; confirm availability when booking"], ["إعادة الامتحان", "Retakes", "حتى 3 مرات خلال سنة", "Up to three times in one year"]],
      domains: [["إدارة العقود", "Contracts Management", 50], ["إشراك أصحاب المصلحة", "Stakeholder Engagement", 30], ["إدارة الاستراتيجية والنطاق", "Strategy and Scope Management", 15], ["حوكمة المشروع", "Project Governance", 5]],
      steps: [["تأكد من خبرة 3 سنوات وأكمل المقررات الأربعة.", "Confirm 3 years' experience and complete the four modules."], ["أنشئ حسابًا في PMI.org وقدّم الطلب (يُحفظ أثناء التعبئة).", "Create a PMI.org account and apply (it saves as you go)."], ["بعد قبول الطلب ادفع رسم الامتحان.", "Once accepted, pay the exam fee."], ["احجز الموعد.", "Schedule your exam."], ["ذاكر واجتز الامتحان.", "Study and pass."], ["حافظ على الشهادة: 30 وحدة PDU كل 3 سنوات.", "Maintain it: 30 PDUs every three years."]],
      faq: [["هل المقررات الأربعة إلزامية؟", "Are the four modules mandatory?", "نعم، تكملها قبل التقديم، ويمكن أخذها بأي ترتيب.", "Yes, complete them before applying; any order."], ["هل توجد دورات مع مدرّب؟", "Are there instructor-led options?", "نعم، عبر شركاء التدريب المعتمدين (ATP) حضوريًا أو عن بُعد.", "Yes, through Authorized Training Partners, online or in person."], ["ماذا لو لم أنجح؟", "What if I fail?", "يمكنك إعادة الامتحان حتى 3 مرات خلال السنة.", "You may retake it up to three times in one year."], ["هل تنتهي صلاحيتها؟", "Does it expire?", "تحتاج 30 وحدة PDU كل 3 سنوات للتجديد.", "You need 30 PDUs every three years to renew."]]
    },
    rmp: {
      url: "https://www.pmi.org/certifications/risk-management-rmp",
      intro: ["شهادة PMI المتخصصة في إدارة المخاطر. تُثبت خبرتك في رصد المشكلات مبكرًا وإتقان أساسيات المخاطر، حتى في المشاريع الكبيرة ضمن بيئات معقدة، لتجنب التأخير والتكاليف الإضافية وفشل المشاريع.", "PMI's specialist certification in risk management. It demonstrates advanced knowledge and experience in spotting problems early and managing risk, even on large projects in complex environments, to avoid delays, extra costs and failures."],
      who: [["مديرو المشاريع.", "Project managers."], ["مديرو المخاطر.", "Risk managers."], ["المدراء الوظيفيون.", "Functional managers."], ["القيادات التنفيذية العليا.", "C-suite executives."]],
      roles: ["شهادة متقدمة لمن لديهم خبرة فعلية في مخاطر المشاريع.", "An advanced credential for people with real project risk experience."],
      benefits: [["ميزة تنافسية", "Competitive edge", "تميّزك بإثبات خبرة متقدمة في المخاطر.", "Sets you apart by proving advanced risk expertise."], ["دخل أعلى", "Higher pay", "يقول خبراء إن الشهادات المناسبة قد ترفع الراتب حتى 20% (مصدر PMI: Fortune).", "Experts say relevant certifications can raise salary by up to 20% (PMI cites Fortune)."], ["طلب متزايد", "Growing demand", "36% زيادة مخططة في استثمار المؤسسات بإدارة المخاطر خلال عامين (PMI).", "36% planned increase in risk management investment within two years (PMI)."], ["امتحان بالعربية", "Exam in Arabic", "متاح بالعربية والإنجليزية والصينية المبسطة.", "Offered in Arabic, English and Simplified Chinese."]],
      facts: [["115", "سؤالًا", "questions"], ["150", "دقيقة", "minutes"], ["30–40", "ساعة تعليمية", "education hours"], ["3", "محاولات بالسنة", "attempts per year"]],
      eligTitle: ["شروط الأهلية (واحدة من المجموعات الثلاث)", "Eligibility (one of three sets)"],
      eligibility: [["المجموعة أ: ثانوية", "Set A: secondary diploma", "36 شهر خبرة في مخاطر المشاريع خلال آخر 5 سنوات + 40 ساعة تعليمية في إدارة المخاطر", "36 months of project risk experience in the past 5 years + 40 hours of risk education"], ["المجموعة ب: بكالوريوس أو أعلى", "Set B: bachelor's or higher", "24 شهر خبرة خلال آخر 5 سنوات + 30 ساعة تعليمية", "24 months of experience in the past 5 years + 30 hours of education"], ["المجموعة ج: برنامج معتمد من GAC", "Set C: GAC-accredited degree", "12 شهر خبرة خلال آخر 5 سنوات + 30 ساعة تعليمية", "12 months of experience in the past 5 years + 30 hours of education"]],
      eligNote: ["عند التدقيق قد يُطلب نسخة من المؤهل، وإثبات خبرة موقّع من المشرف، وإثبات خبرة أو شهادة إدارة المشاريع. ويلزم إثبات الهوية بهوية حكومية سارية بأحرف إنجليزية أو ترجمتها.", "If audited you may need your degree, supervisor-signed experience verification and proof of experience or certification. Identity is verified with a valid government ID in English characters or translation."],
      fees: [["رسم الامتحان للأعضاء", "Exam fee, PMI members", "$364"], ["رسم الامتحان الكامل", "Full exam fee", "$670"]],
      feesNote: ["تُدفع الرسوم بعد قبول طلبك وقبل حجز الموعد. الأسعار كما ظهرت في صفحة PMI وقد تختلف حسب المنطقة أو تتغير.", "The fee is due only after your application is accepted. Prices are as shown on PMI's page and may vary by region or change."],
      exam: [["عدد الأسئلة", "Questions", "115", "115"], ["المدة", "Duration", "150 دقيقة", "150 minutes"], ["اللغات", "Languages", "العربية والإنجليزية والصينية المبسطة", "Arabic, English and Simplified Chinese"], ["مكان الامتحان", "Where", "مركز Pearson VUE (المفضّل) أو عن بُعد بأمان", "Pearson VUE test centre (recommended) or securely online"], ["إعادة الامتحان", "Retakes", "حتى 3 مرات خلال سنة", "Up to three times in one year"]],
      domains: [["تحديد المخاطر", "Risk Identification", 23], ["تحليل المخاطر", "Risk Analysis", 23], ["استراتيجية وتخطيط المخاطر", "Risk Strategy and Planning", 22], ["مراقبة المخاطر وإغلاقها", "Monitor and Close Risk", 19], ["الاستجابة للمخاطر", "Risk Response", 13]],
      steps: [["تأكد من استيفاء إحدى المجموعات الثلاث.", "Check you meet one of the three sets."], ["قدّم طلبك (يُحفظ أثناء التعبئة).", "Apply (it saves as you go)."], ["بعد قبول الطلب ادفع رسم الامتحان.", "Once accepted, pay the exam fee."], ["تحقق من هويتك واحجز الموعد.", "Verify your identity and schedule."], ["ذاكر واجتز الامتحان.", "Study and pass."], ["حافظ على الشهادة: 30 وحدة PDU كل 3 سنوات.", "Maintain it: 30 PDUs every three years."]],
      faq: [["هل تكفي الخبرة العامة في المشاريع؟", "Is general project experience enough?", "الشرط خبرة في إدارة مخاطر المشاريع تحديدًا.", "The requirement is project risk management experience specifically."], ["ماذا لو لم أنجح؟", "What if I fail?", "يمكنك إعادة الامتحان حتى 3 مرات خلال السنة.", "You may retake it up to three times in one year."], ["متى أدفع رسم الامتحان؟", "When do I pay?", "بعد قبول طلبك وعندما تكون جاهزًا للحجز.", "After your application is accepted and you are ready to schedule."], ["هل تنتهي صلاحيتها؟", "Does it expire?", "تحتاج 30 وحدة PDU كل 3 سنوات للتجديد.", "You need 30 PDUs every three years to renew."]]
    },
    pmocp: {
      url: "https://www.pmi.org/certifications/pmo-certified-professional-pmi-pmocp",
      intro: ["شهادة PMI لمحترفي مكتب إدارة المشاريع (PMO). تُثبت قدرتك على دعم المكتب وإنشائه وقيادته وتصميم هيكل يناسب احتياجات كل منظمة وثقافتها، مع التركيز على القيمة الاستراتيجية بدلًا من نموذج واحد للجميع.", "PMI's certification for PMO professionals. It shows you can support, create and lead a PMO and shape a structure that fits each organisation's needs and culture, focusing on strategic value rather than one-size-fits-all."],
      who: [["قادة مكاتب إدارة المشاريع.", "PMO leaders."], ["أعضاء فرق الـ PMO.", "PMO team members."], ["مديرو المشاريع والمنسقون الطامحون لأدوار في الـ PMO.", "Project managers and coordinators moving into PMO roles."]],
      roles: ["مناسبة للعاملين في الـ PMO والطامحين إليه.", "For current and aspiring PMO professionals."],
      benefits: [["قيمة استراتيجية", "Strategic value", "تُظهر دور المكتب في تحقيق القيمة.", "Shows how a PMO delivers value."], ["تصميم مخصص", "Tailored design", "بناء المكتب حسب واقع المنظمة.", "Build the PMO around the organisation's real needs."], ["تطوير مهاراتك", "Grow your skills", "تعزز أثرك ودورك في نمو المنظمة.", "Increases your impact and role in organisational growth."], ["امتحان بالعربية", "Exam in Arabic", "العربية ضمن لغات الامتحان.", "Arabic is among the exam languages."]],
      facts: [["120", "سؤالًا", "questions"], ["165", "دقيقة", "minutes"], ["10", "ساعات تعليم PMO", "PMO education hours"], ["3", "محاولات بالسنة", "attempts per year"]],
      eligTitle: ["شروط الأهلية (كلها مطلوبة)", "Eligibility (all required)"],
      eligibility: [["المؤهل", "Qualification", "شهادة ثانوية أو ما يعادلها", "Secondary diploma or equivalent"], ["الخبرة", "Experience", "3 سنوات خبرة متعلقة بالمشاريع خلال آخر 8 سنوات، أو شهادة PMP سارية", "3 years of project-related experience in the past 8 years, or a PMP in good standing"], ["التعليم", "Education", "10 ساعات تعليم في الـ PMO (تحققها دورة التحضير PMI-PMOCP)", "10 hours of PMO education (met by the PMI-PMOCP exam prep course)"]],
      fees: [["رسم الامتحان للأعضاء", "Exam fee, PMI members", "$333"], ["رسم الامتحان الكامل", "Full exam fee", "$459"]],
      feesNote: ["تُدفع الرسوم بعد قبول طلبك وقبل حجز الموعد. الأسعار كما ظهرت في صفحة PMI وقد تختلف حسب المنطقة أو تتغير.", "The fee is due only after your application is accepted. Prices are as shown on PMI's page and may vary by region or change."],
      exam: [["عدد الأسئلة", "Questions", "120", "120"], ["المدة", "Duration", "165 دقيقة", "165 minutes"], ["اللغات", "Languages", "العربية والإنجليزية وغيرهما؛ تأكد من التوفر عند الحجز", "Arabic, English and others; confirm availability when booking"], ["مكان الامتحان", "Where", "مركز Pearson VUE (المفضّل) أو عن بُعد بأمان", "Pearson VUE test centre (recommended) or securely online"], ["إعادة الامتحان", "Retakes", "حتى 3 مرات خلال سنة", "Up to three times in one year"]],
      domains: [["العناصر الاستراتيجية للمكتب", "PMO Strategic Elements", 18], ["تصميم المكتب وهيكلته", "PMO Design and Structuring", 18], ["تحسين المكتب وفاعليته", "PMO Enhancement and Effectiveness", 18], ["التطوير والمواءمة التنظيمية", "Organizational Development and Alignment", 16], ["تشغيل المكتب وأداؤه", "PMO Operation and Performance", 15], ["الأفراد", "People", 15]],
      steps: [["تأكد من الخبرة أو حمل PMP.", "Confirm your experience or PMP."], ["أكمل 10 ساعات تعليم PMO.", "Complete 10 hours of PMO education."], ["قدّم طلبك (يُحفظ أثناء التعبئة).", "Apply (it saves as you go)."], ["بعد قبول الطلب ادفع رسم الامتحان واحجز.", "Once accepted, pay and schedule."], ["ذاكر واجتز الامتحان.", "Study and pass."], ["حافظ على الشهادة: 30 وحدة PDU كل 3 سنوات.", "Maintain it: 30 PDUs every three years."]],
      faq: [["هل تغني PMP عن شرط الخبرة؟", "Does a PMP replace the experience requirement?", "نعم، إن كانت سارية.", "Yes, if it is in good standing."], ["ماذا لو لم أنجح؟", "What if I fail?", "يمكنك إعادة الامتحان حتى 3 مرات خلال السنة.", "You may retake it up to three times in one year."], ["متى أدفع رسم الامتحان؟", "When do I pay?", "بعد قبول طلبك وعندما تكون جاهزًا للحجز.", "After your application is accepted and you are ready to schedule."], ["هل تنتهي صلاحيتها؟", "Does it expire?", "تحتاج 30 وحدة PDU كل 3 سنوات للتجديد.", "You need 30 PDUs every three years to renew."]]
    }
  };

  window.CERT_GUIDE = function (id, lang) {
    const d = DATA[id]; if (!d) return null;
    const t = (a, e) => (lang === "en" ? e : a), i = lang === "en" ? 1 : 0;
    const rows = (list) => `<div class="cg-tw"><table class="cg-tb"><tbody>${list.map((r) => `<tr><th scope="row">${t(r[0], r[1])}</th><td>${r.length > 3 ? t(r[2], r[3]) : `<b dir="ltr">${r[2]}</b>`}</td></tr>`).join("")}</tbody></table></div>`;
    const ov = `<p>${d.intro[i]}</p>
      <h3>${t("لمن هذه الشهادة؟", "Who is it for?")}</h3><ul class="chips2">${d.who.map((w) => `<li>${w[i]}</li>`).join("")}</ul><p class="muted">${d.roles[i]}</p>
      <h3>${t("فوائد الشهادة", "Why earn it")}</h3><div class="cg-cards">${d.benefits.map((x) => `<div class="cg-card"><b>${t(x[0], x[1])}</b><span>${t(x[2], x[3])}</span></div>`).join("")}</div>`;
    const ex = `<div class="cg-facts">${d.facts.map((f) => `<div><b>${f[0]}</b><small>${t(f[1], f[2])}</small></div>`).join("")}</div>
      <h3>${d.eligTitle ? d.eligTitle[i] : t("شروط الأهلية", "Eligibility")}</h3>${rows(d.eligibility)}${d.eligNote ? `<p class="muted cg-note">${d.eligNote[i]}</p>` : ""}${d.extra ? `<h3>${d.extraTitle[i]}</h3><ul class="chips2">${d.extra.map((x) => `<li>${x[i]}</li>`).join("")}</ul>` : ""}
      <h3>${t("الرسوم", "Fees")}</h3>${rows(d.fees)}<p class="muted cg-note">${d.feesNote[i]}</p>
      <h3>${t("تفاصيل الامتحان", "Exam details")}</h3>${rows(d.exam)}
      <h3>${t("محتوى الامتحان", "Exam content")}</h3><ul class="cg-dom">${d.domains.map((x) => `<li><div><span>${t(x[0], x[1])}</span><b>${x[2]}%</b></div><i><u style="width:${x[2]}%"></u></i></li>`).join("")}</ul>
      <h3>${t("خطوات الحصول على الشهادة", "How to get certified")}</h3><ol class="cg-steps">${d.steps.map((s) => `<li>${s[i]}</li>`).join("")}</ol>
      <p class="cg-link"><a class="btn btn-line sm" href="${d.url}" target="_blank" rel="noopener noreferrer">${t("صفحة الشهادة على pmi.org", "Certification page on pmi.org")}</a></p>`;
    return { ov, ex, faq: d.faq.map((f) => ({ q: t(f[0], f[1]), a: t(f[2], f[3]) })) };
  };
})();
