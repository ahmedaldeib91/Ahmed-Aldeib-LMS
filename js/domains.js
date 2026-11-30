/* مجالات اختبارات الشهادات حسب مراجع PMI (Exam Content Outline) وتصنيف الأسئلة تلقائيًا إلى المجال المناسب.
   CAPM (تحديث 2023): أربعة مجالات بنسبها. التصنيف بكلمات مفتاحية موزونة (عربي وإنجليزي) من نص السؤال وخياراته وشرحه؛ تقريبي ويمكن للمدير تعديل مجال أي سؤال. */
(function (root) {
  "use strict";
  const kw = (str) => str.split("|").map((x) => { const m = /^(.*?)(?:\^(\d+(?:\.\d+)?))?$/.exec(x.trim()); return [m[1].trim(), m[2] ? +m[2] : 1]; }).filter((x) => x[0]);
  const SETS = {
    capm: {
      source: "PMI CAPM Examination Content Outline (2023 exam update)",
      domains: [
        { key: "d1", name: "أساسيات ومفاهيم إدارة المشاريع", en: "Project Management Fundamentals and Core Concepts", short: "المجال 1", pct: 36, kw: kw("project life cycle^4|life cycle^2|portfolio^3|operations^2|issue^1|assumption^2|constraint^2|code of ethics^4|ethics^3|professional conduct^3|sponsor^2|project manager^2|roles and responsibilities^2|leadership^3|emotional intelligence^4|negotiat^2|facilitat^2|coach^2|communication^1|risk register^3|stakeholder register^3|closure^2|project charter^2|problem-solving^3|problem solving^3|focus group^3|brainstorm^3|meeting^2|conflict^2|milestone^2|vehicle for change^4|project, program^3|program and portfolio^3|دورة حياة المشروع^4|دورة حياة^3|محفظة^3|اخلاقيات^4|قواعد السلوك^3|راعي المشروع^3|راعي^2|مدير المشروع^2|الادوار والمسؤوليات^2|قيادة^3|الذكاء العاطفي^4|ذكاء عاطفي^4|تفاوض^2|تيسير^2|سجل المخاطر^3|سجل اصحاب المصلحة^3|اغلاق المشروع^3|ميثاق المشروع^3|حل المشكلات^3|مجموعات التركيز^3|عصف ذهني^3|اجتماع^2|نزاع^2|صراع^2|معلم^2|وسيلة للتغيير^4|افتراضات^2|قيود^2|مشروع وعمليات^3|بين المشروع والبرنامج^4|المشروع والبرنامج والمحفظة^4") },
        { key: "d2", name: "المنهجيات التنبؤية المعتمدة على الخطة", en: "Predictive, Plan-Based Methodologies", short: "المجال 2", pct: 17, kw: kw("predictive^4|plan-based^4|plan based^4|waterfall^4|critical path^5|cpm^3|float^3|slack^3|schedule variance^4|cost variance^4|spi^3|cpi^3|earned value^4|planned value^3|actual cost^3|bac^3|eac^3|work breakdown^5|wbs^5|work package^5|quality management plan^4|integration management^4|baseline^3|change control^3|dependenc^2|precedence^3|gantt^3|network diagram^4|crashing^4|fast tracking^4|fast-tracking^4|colocation^3|co-location^3|virtual team^2|matrix structure^3|hierarchical^2|process group^3|monitoring and controlling^3|lead and lag^4|lag^2|estimat^2|triple constraint^2|تنبؤي^4|تنبوي^4|تقليدي^2|قائم على الخطة^4|الشلال^4|شلالي^4|المسار الحرج^5|الفترة الزمنية الفائضة^3|فلوت^3|انحراف الجدول^4|انحراف التكلفة^4|القيمة المكتسبة^4|القيمة المخططة^3|التكلفة الفعلية^3|هيكل تجزئة العمل^5|حزمة العمل^5|خطة ادارة الجودة^4|خطة ادارة التكامل^4|خط الاساس^3|التحكم في التغيير^3|الاعتمادية^2|مخطط جانت^3|مخطط الشبكة^4|الضغط على الجدول^4|التنفيذ السريع^4|التقدير^2|مجموعات العمليات^3|الفرق الافتراضية^2|الهيكل المصفوفي^3|مصفوفي^3") },
        { key: "d3", name: "أطر ومنهجيات الرشيقة", en: "Agile Frameworks/Methodologies", short: "المجال 3", pct: 20, kw: kw("agile^5|adaptive^4|scrum^5|kanban^5|extreme programming^5|xp^3|safe^3|scaled agile^5|iteration^4|sprint^5|backlog^3|user story^3|story point^4|velocity^4|burndown^4|burnup^3|retrospective^4|daily standup^3|daily scrum^4|scrum master^5|increment^3|timebox^4|time-box^4|wip^3|work in progress^3|lean^3|epic^3|definition of done^3|iteration planning^5|sprint planning^5|sprint review^5|self-organizing^3|servant leader^3|information radiator^4|task board^3|pair programming^4|test-driven^3|continuous integration^3|minimum viable^3|incremental^3|cumulative flow^4|cycle time^3|رشيق^5|اجايل^5|أجايل^5|تكيفي^4|سكرم^5|كانبان^5|سبرنت^5|تكرار^2|قائمة المنتج المتراكمة^4|قصة المستخدم^3|قصص المستخدم^3|نقاط القصة^4|السرعة^2|مخطط الاحتراق^4|الاستعادية^4|اجتماع يومي^3|سكرم ماستر^5|اطار زمني ثابت^3|ذاتية التنظيم^3|لوحة المهام^3") },
        { key: "d4", name: "أطر تحليل الأعمال", en: "Business Analysis Frameworks", short: "المجال 4", pct: 27, kw: kw("business analysis^5|business analyst^5|requirement^4|elicitation^5|interview^3|survey^3|workshop^3|use case^4|requirements traceability^5|traceability matrix^5|rtm^4|product roadmap^5|roadmap^4|release^2|acceptance criteria^4|validate requirements^4|process owner^5|process manager^4|product manager^4|product owner^2|swot^3|gap analysis^4|business case^3|business need^3|feature^2|moscow^4|prioritiz^2|communication channel^3|internal and external^2|needs assessment^4|kano^4|persona^3|wireframe^3|prototype^3|data flow^3|bpmn^4|process model^3|تحليل الاعمال^5|تحليل الأعمال^5|محلل الاعمال^5|محلل الأعمال^5|المتطلبات^4|متطلبات^4|استنباط^5|مقابلات^3|استبيان^3|ورش عمل^3|حالات الاستخدام^4|مصفوفة تتبع المتطلبات^5|خارطة طريق المنتج^5|خريطة طريق المنتج^5|خارطة الطريق^4|الاصدار^2|معايير القبول^4|التحقق من صحة المتطلبات^4|مالك العملية^5|مدير العملية^4|مدير المنتج^4|مالك المنتج^2|تحليل الفجوة^4|حالة العمل^3|حاجة العمل^3|الميزات^2|قناة الاتصال^3|نموذج اولي^3|مخطط تدفق^3") }
      ]
    }
  };
  /* توحيد النص العربي والإنجليزي للمطابقة */
  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[‌‍‎‏]/g, "");
  const cache = {};
  function prepared(course) { if (cache[course]) return cache[course]; const set = SETS[course]; if (!set) return null; return (cache[course] = set.domains.map((d) => ({ d, kw: d.kw.map(([w, wt]) => { const n = norm(w), latin = /^[a-z0-9 \-,.\/]+$/.test(n); return { n, wt, re: latin && n.length <= 4 ? new RegExp("(^|[^a-z0-9])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)") : null }; }) }))); }
  /* يعيد {domain, score, scores} أو null إن لم يتوفر مجموعة مجالات للدورة أو لم يتطابق شيء بدرجة كافية */
  function classify(course, q, force) {
    const P = prepared(course); if (!P) return null;
    const opts = Array.isArray(q.options) ? q.options.map((o) => (o && typeof o === "object" ? o.text || "" : o)).join(" ") : q.options && typeof q.options === "object" ? [...(q.options.left || []), ...(q.options.right || [])].join(" ") : "";
    const stem = norm(q.stem), rest = norm(opts + " " + (q.explanation || "") + " " + (q.topic || "") + " " + (q.subtopic || ""));
    const scores = P.map((p) => { let s = 0; p.kw.forEach((k) => { const hit = (t) => (k.re ? k.re.test(t) : t.includes(k.n)); if (hit(stem)) s += k.wt * 2; if (hit(rest)) s += k.wt; }); return s; });
    let bi = 0; scores.forEach((s, i) => { if (s > scores[bi]) bi = i; });
    if (scores[bi] < 3) { if (!force) return null; return { domain: P[bi].d.name, score: scores[bi], forced: true, scores: scores.map((s, i) => [P[i].d.name, s]) }; }
    return { domain: P[bi].d.name, score: scores[bi], scores: scores.map((s, i) => [P[i].d.name, s]) };
  }
  /* توزيع أسئلة البنك على اختبارات شاملة بحجم الامتحان الحقيقي (مثلًا CAPM: 150 سؤالًا في 180 دقيقة).
     كل اختبار يأخذ حصص المجالات بحسب نسب المرجع قدر الإمكان، وما يتبقى (≤ الحجم) يُوضع في الاختبار الأخير. */
  function splitFull(course, questions, size) {
    const set = SETS[course], W = {}; if (set) set.domains.forEach((d) => (W[d.name] = d.pct));
    const key = (q) => (W[q.domain] ? q.domain : "_"), by = {};
    questions.slice().sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || ""))).forEach((q) => (by[key(q)] = by[key(q)] || []).push(q));
    const exams = []; let rem = questions.length;
    while (rem > 0) {
      const take = Math.min(size, rem), pick = [];
      if (rem <= size) Object.keys(by).forEach((k) => pick.push(...by[k].splice(0)));
      else {
        Object.keys(W).forEach((d) => { const n = Math.min((by[d] || []).length, Math.round((take * W[d]) / 100)); if (n) pick.push(...by[d].splice(0, n)); });
        while (pick.length < take) { const ks = Object.keys(by).filter((k) => by[k].length).sort((a, b) => by[b].length - by[a].length); if (!ks.length) break; pick.push(by[ks[0]].shift()); }
        pick.splice(take).forEach((q) => (by[key(q)] = by[key(q)] || []).unshift(q));
      }
      if (!pick.length) break; exams.push(pick); rem -= pick.length;
    }
    return exams;
  }
  const api = { SETS, classify, splitFull, domainsOf: (course) => (SETS[course] ? SETS[course].domains.map((d) => d.name) : []), norm };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else { root.DOMAIN_SETS = SETS; root.DOMAINS = api; }
})(typeof window !== "undefined" ? window : globalThis);
