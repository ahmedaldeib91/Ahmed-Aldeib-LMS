-- خريطة ذهنية: PMP — مجال بيئة العمل (المصدر: ملف المجال 3). تُنشر مباشرة؛ غير مطلوبة لفتح الاختبارات.
insert into public.unit_resources (unit_id, kind, title, map, required, status, sort)
values ('uf790f376', 'mindmap', 'الخريطة الذهنية — مجال بيئة العمل', $json$
{"v":1,
 "center":{"ar":"بيئة العمل","en":"Business Environment","sub_ar":"المجال 3 · 26% من الامتحان","sub_en":"Domain 3 · 26% of the exam"},
 "branches":[
  {"n":"1.3","icon":"gov","ar":"تحديد وإرساء الحوكمة","en":"Define and establish project governance","items":[
    {"ar":"أساسيات حوكمة المنظمة والمشاريع","en":"Organizational & project governance fundamentals"},
    {"ar":"إطار الحوكمة ومكوناته وآلياته","en":"Governance framework, components & mechanisms"},
    {"ar":"تطبيق الحوكمة عبر دورة حياة المشروع","en":"Applying governance across the project life cycle"},
    {"ar":"دور مدير المشروع في دعم الحوكمة","en":"The project manager's role in supporting governance"},
    {"ar":"تعزيز الشفافية والامتثال","en":"Strengthening transparency & compliance"}]},
  {"n":"2.3","icon":"shield","ar":"تخطيط وإدارة امتثال المشروع","en":"Plan and manage project compliance","items":[
    {"ar":"أساسيات الامتثال ومتطلباته","en":"Compliance fundamentals & requirements"},
    {"ar":"تخطيط وإعداد إدارة الامتثال","en":"Planning & establishing compliance management"},
    {"ar":"تحديد تهديدات ومخاطر عدم الامتثال","en":"Identifying & analyzing compliance threats and risks"},
    {"ar":"تنفيذ ومراقبة وقياس الامتثال","en":"Implementing, monitoring & measuring compliance"},
    {"ar":"ربط الامتثال بالحوكمة والقيمة الاستراتيجية","en":"Linking compliance to governance & strategic value"}]},
  {"n":"5.3","icon":"risk","ar":"تخطيط وإدارة المخاطر","en":"Plan and manage risk","items":[
    {"ar":"أساسيات المخاطر في النهجين التنبؤي والتكيفي","en":"Risk fundamentals: predictive vs. adaptive"},
    {"ar":"شهية المخاطر وعتبتها ومصفوفة ستايسي","en":"Risk appetite, threshold & the Stacey matrix"},
    {"ar":"تخطيط إدارة المخاطر وتحديدها وتحليلها","en":"Plan risk management, identify & analyze risks"},
    {"ar":"تخطيط الاستجابات وتنفيذها","en":"Plan & implement risk responses"},
    {"ar":"مراقبة المخاطر","en":"Monitor risks"}]},
  {"n":"4.3","icon":"issue","ar":"إزالة العوائق وإدارة المشاكل","en":"Remove impediments and manage issues","items":[
    {"ar":"التمييز بين العوائق والمشاكل والمخاطر","en":"Impediments vs. issues vs. risks"},
    {"ar":"تحديد المشاكل وتحليلها وترتيب أولوياتها","en":"Identify, analyze & prioritize issues"},
    {"ar":"استراتيجية التدخل وتنفيذ الحلول","en":"Intervention strategy & implementing solutions"},
    {"ar":"التعاون مع أصحاب المصلحة: MCDA والتصويت والتوافق","en":"Stakeholder collaboration: MCDA, voting, consensus"},
    {"ar":"سجل المشاكل ومراقبتها وإغلاقها","en":"Issue log, monitoring & closure"}]},
  {"n":"3.3","icon":"change","ar":"التخطيط والتحكم في التغييرات","en":"Manage and control changes","items":[
    {"ar":"أساسيات إدارة التغيير وأسبابه","en":"Change management fundamentals & causes"},
    {"ar":"أنواع طلبات التغيير الأربعة ولجنة CCB","en":"Four change-request types & the CCB"},
    {"ar":"تطبيق عملية التحكم في التغيير ومراقبتها","en":"Implementing the change control process"},
    {"ar":"التغييرات التعاقدية وحل النزاعات","en":"Contract changes & dispute resolution"},
    {"ar":"الإبلاغ عن التغييرات وتحديث خطة المشروع","en":"Reporting changes & updating the plan"}]},
  {"n":"6.3","icon":"improve","ar":"التحسين المستمر","en":"Continuous improvement","items":[
    {"ar":"مفهوم التحسين المستمر ودوره","en":"Understanding continuous improvement"},
    {"ar":"إدارة الدروس المستفادة","en":"Managing lessons learned"},
    {"ar":"تحسين العمليات ومعالجة أوجه القصور","en":"Improving processes & closing gaps"},
    {"ar":"تحديث أصول العمليات التنظيمية OPAs","en":"Updating organizational process assets (OPAs)"}]},
  {"n":"7.3","icon":"org","ar":"دعم التغيير التنظيمي","en":"Support organizational change","items":[
    {"ar":"الثقافة التنظيمية وإدارة التغيير","en":"Organizational culture & change management"},
    {"ar":"تحليل تأثيرات التغيير التنظيمي","en":"Analyzing organizational change impacts"},
    {"ar":"تخطيط التغيير التنظيمي","en":"Planning organizational change"},
    {"ar":"نموذج كوتر ذو الخطوات الثمانية","en":"Kotter's 8-step change model"},
    {"ar":"دعم التغيير وتعزيز تبنّيه","en":"Supporting change & strengthening adoption"}]},
  {"n":"8.3","icon":"globe","ar":"تقييم التغييرات في بيئة الأعمال الخارجية","en":"Evaluate external business environment changes","items":[
    {"ar":"تقييم التغييرات الخارجية وملاحظات أصحاب المصلحة","en":"Evaluating external changes & stakeholder input"},
    {"ar":"أطر التحليل: PESTLE وTECOP وVUCA وSWOT","en":"Analysis frameworks: PESTLE, TECOP, VUCA, SWOT"},
    {"ar":"تحليل بيئة الأعمال الداخلية","en":"Analyzing the internal business environment"},
    {"ar":"أثر التغييرات على القيمة والتسليمات والأولويات","en":"Impact on value, deliverables & priorities"}]}
 ]}
$json$::jsonb, false, 'published', 1)
on conflict (unit_id, kind) do update set title = excluded.title, map = excluded.map, status = excluded.status, updated_at = now();
