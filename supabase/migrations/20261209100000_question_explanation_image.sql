-- صورة اختيارية لشرح إجابة السؤال (تظهر للمتدرب في المراجعة مع الشرح فقط).
alter table public.qb_questions add column if not exists explanation_image_url text;

do $$
declare d text; n text;
begin
  -- لقطة السؤال عند بدء المحاولة
  d := pg_get_functiondef('public.exam_start(uuid,jsonb)'::regprocedure);
  n := replace(d, '''explanation'', qr.explanation,', '''explanation'', qr.explanation, ''explanation_image'', qr.explanation_image_url,');
  if n = d then raise exception 'exam_start patch not applied'; end if;
  execute n;

  -- المراجعة: تظهر الصورة حيث يظهر الشرح
  d := pg_get_functiondef('public.exam_review(uuid)'::regprocedure);
  n := replace(d, '''explanation_en'', q ->> ''explanation_en'')', '''explanation_en'', q ->> ''explanation_en'', ''explanation_image'', q ->> ''explanation_image'')');
  if n = d then raise exception 'exam_review patch not applied'; end if;
  execute n;

  -- أثناء الاختبار لا تُرسل صورة الشرح
  d := pg_get_functiondef('public._attempt_payload(public.exam_attempts)'::regprocedure);
  n := replace(d, '- ''explanation_en''', '- ''explanation_en'' - ''explanation_image''');
  if n = d then raise exception '_attempt_payload patch not applied'; end if;
  execute n;
end $$;
