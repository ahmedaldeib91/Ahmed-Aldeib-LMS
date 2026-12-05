-- Fix (found while testing phase 2b): ai_sources_list referenced the record variable v_last inside its RETURN expression even
-- when it was never assigned (fewer rows than p_limit, e.g. an empty list), which raises 55000 "record v_last is not assigned
-- yet". The bug existed since 20261202150000 (no source existed in production, so it never surfaced). Same signature and
-- behaviour; the keyset cursor now lives in two scalar variables.
-- Rollback: re-run the ai_sources_list definition from 20261203100000_ai_knowledge_links_large.sql (it has the bug).

create or replace function public.ai_sources_list(p_course text default null, p_assistant uuid default null, p_status text default null,
  p_approved boolean default null, p_q text default null, p_limit int default 50, p_before_at timestamptz default null,
  p_before_id uuid default null, p_scope text default null, p_usable_by uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); pat text; rows jsonb; n int; v_at timestamptz; v_id uuid; v_ucourse text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'processing', 'indexed', 'failed', 'updating') then raise exception 'invalid input: status' using errcode = '22023'; end if;
  if p_scope is not null and p_scope not in ('course_wide', 'assistant') then raise exception 'invalid input: scope' using errcode = '22023'; end if;
  if p_usable_by is not null then
    select course_id into v_ucourse from public.ai_assistants where id = p_usable_by;
    if v_ucourse is null then raise exception 'invalid input: assistant not found' using errcode = '22023'; end if;
  end if;
  pat := case when nullif(btrim(p_q), '') is null then null
              else '%' || replace(replace(replace(left(btrim(p_q), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with x as (
    select s.* from public.ai_knowledge_sources s
     where (p_course is null or s.course_id = p_course)
       and (p_assistant is null or s.assistant_id = p_assistant)
       and (p_usable_by is null or (s.course_id = v_ucourse and (s.assistant_id = p_usable_by or s.assistant_id is null)))
       and (p_scope is null or (p_scope = 'course_wide' and s.assistant_id is null) or (p_scope = 'assistant' and s.assistant_id is not null))
       and (p_status is null or s.status = p_status)
       and (p_approved is null or s.approved = p_approved)
       and (pat is null or s.title ilike pat or s.file_name ilike pat or s.question ilike pat or s.url ilike pat)
       and (p_before_at is null or (s.created_at, s.id) < (p_before_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by s.created_at desc, s.id desc
     limit lim)
  select coalesce(jsonb_agg((to_jsonb(x) - 'body' - 'claim_token' - 'answer') || jsonb_build_object(
           'body_len', length(coalesce(x.body, x.answer, '')),
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en,
           'assistant_name', a.name, 'unit_title', cu.title, 'lecture_title', lo.title,
           'stale', x.status = 'processing' and x.processing_started_at < now() - interval '10 minutes',
           'last_job', (select public._ai_kb_job_json(j) from public.ai_processing_jobs j where j.source_id = x.id and j.action <> 'delete' order by j.created_at desc limit 1))
         order by x.created_at desc, x.id desc), '[]'::jsonb), count(*)
    into rows, n
    from x join public.courses c on c.id = x.course_id
    left join public.ai_assistants a on a.id = x.assistant_id
    left join public.course_units cu on cu.course_id = x.unit_id
    left join public.lesson_outline lo on lo.course_id = x.unit_id and lo.lesson_idx = x.lesson_idx;
  if n = lim then
    select (r ->> 'created_at')::timestamptz, (r ->> 'id')::uuid into v_at, v_id from jsonb_array_elements(rows) r offset n - 1 limit 1;
  end if;
  return jsonb_build_object('rows', rows,
    'next', case when n = lim then jsonb_build_object('before_at', v_at, 'before_id', v_id) end,
    'embedding_model', public._ai_kb_embed_model());
end $$;
revoke execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid) from public, anon, service_role;
grant execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid) to authenticated;
