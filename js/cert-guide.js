/* دليل الشهادة في صفحة البرنامج (نظرة عامة، شروط، رسوم، امتحان، محاور، خطوات، أسئلة).
   المحتوى لكل برنامج في DATA بصيغة [عربي، إنجليزي]. الأرقام قد تغيّرها PMI: راجعها دوريًا. */
(function () {
  "use strict";
  const DATA = {
    capm: {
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
        ["اجتز الامتحان خلال سنة.", "Pass the exam within one year."]],
      faq: [["هل أحتاج خبرة عملية؟", "Do I need work experience?", "لا، يكفي 23 ساعة تعليمية.", "No. 23 hours of education are enough."],
        ["ما الفرق بينها وبين PMP؟", "How is it different from the PMP?", "CAPM للمبتدئين، وPMP لمن قادوا مشاريع فعلًا.", "CAPM is for beginners; PMP is for people who have already led projects."],
        ["هل أحتاج عضوية PMI؟", "Do I need PMI membership?", "لا، لكنها تخفّض رسم الامتحان.", "No, but it lowers the exam fee."],
        ["هل تنتهي صلاحيتها؟", "Does it expire?", "نعم، ما لم تُجدَّد كل 3 سنوات.", "Yes, unless renewed every 3 years."]]
    }
  };

  window.CERT_GUIDE = function (id, lang) {
    const d = DATA[id]; if (!d) return null;
    const t = (a, e) => (lang === "en" ? e : a), i = lang === "en" ? 1 : 0;
    const rows = (list) => `<div class="cg-tw"><table class="cg-tb"><tbody>${list.map((r) => `<tr><th scope="row">${t(r[0], r[1])}</th><td>${r.length > 3 ? t(r[2], r[3]) : `<b dir="ltr">${r[2]}</b>`}</td></tr>`).join("")}</tbody></table></div>`;
    const ov = `<p>${t("شهادة PMI لمستوى البداية في إدارة المشاريع. تثبّت أساسيات إدارة المشاريع ومصطلحاتها، وهي نقطة الانطلاق نحو شهادات PMI الكبرى ومنها PMP.", "PMI's entry-level project management certification. It establishes the fundamentals and vocabulary of project management and is a starting point towards PMI's senior certifications, including the PMP.")}</p>
      <h3>${t("لمن هذه الشهادة؟", "Who is it for?")}</h3><ul class="chips2">${d.who.map((w) => `<li>${w[i]}</li>`).join("")}</ul><p class="muted">${d.roles[i]}</p>
      <h3>${t("فوائد الشهادة", "Why earn it")}</h3><div class="cg-cards">${d.benefits.map((x) => `<div class="cg-card"><b>${t(x[0], x[1])}</b><span>${t(x[2], x[3])}</span></div>`).join("")}</div>`;
    const ex = `<div class="cg-facts">${d.facts.map((f) => `<div><b>${f[0]}</b><small>${t(f[1], f[2])}</small></div>`).join("")}</div>
      <h3>${t("شروط الأهلية", "Eligibility")}</h3>${rows(d.eligibility)}
      <h3>${t("الرسوم", "Fees")}</h3>${rows(d.fees)}<p class="muted cg-note">${d.feesNote[i]}</p>
      <h3>${t("تفاصيل الامتحان", "Exam details")}</h3>${rows(d.exam)}
      <h3>${t("محتوى الامتحان", "Exam content")}</h3><ul class="cg-dom">${d.domains.map((x) => `<li><div><span>${t(x[0], x[1])}</span><b>${x[2]}%</b></div><i><u style="width:${x[2]}%"></u></i></li>`).join("")}</ul>
      <h3>${t("خطوات الحصول على الشهادة", "How to get certified")}</h3><ol class="cg-steps">${d.steps.map((s) => `<li>${s[i]}</li>`).join("")}</ol>
      <p class="cg-link"><a class="btn btn-line sm" href="https://www.pmi.org/certifications/certified-associate-capm" target="_blank" rel="noopener noreferrer">${t("صفحة الشهادة على pmi.org", "Certification page on pmi.org")}</a></p>`;
    return { ov, ex, faq: d.faq.map((f) => ({ q: t(f[0], f[1]), a: t(f[2], f[3]) })) };
  };
})();
