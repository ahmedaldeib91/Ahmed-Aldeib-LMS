-- التغذية الراجعة: توصيات ونصائح المتدرب لتحسين كل دورة، ويردّ عليها المدير ويضع عليها ردّ فعل (إيموجي).
-- الكتابة عبر دوال فقط (لا منح كتابة مباشر على الجدول).
create table if not exists public.course_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id text not null references public.course_access(program_id) on delete cascade,
  body text not null check (char_length(body) between 5 and 1500),
  status text not null default 'new' check (status in ('new', 'reviewing', 'done')),
  reaction text check (reaction is null or reaction in ('like', 'heart', 'clap', 'idea', 'star', 'pray')),
  reply text check (reply is null or char_length(reply) <= 1500),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists course_feedback_prog_idx on public.course_feedback (program_id, created_at desc);
create index if not exists course_feedback_user_idx on public.course_feedback (user_id, created_at desc);
alter table public.course_feedback enable row level security;

revoke all on public.course_feedback from anon, authenticated;
grant select on public.course_feedback to authenticated;
grant select, insert, update, delete on public.course_feedback to service_role;

create policy course_feedback_own_select on public.course_feedback for select to authenticated
  using (user_id = (select auth.uid()));
create policy course_feedback_admin_select on public.course_feedback for select to authenticated
  using ((select public.is_admin()));

-- المتدرب المشترك بدورة يرسل توصية (حد أقصى 5 يوميًا لكل دورة)
create or replace function public.submit_course_feedback(p_program text, p_body text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_b text := btrim(coalesce(p_body, '')); v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if char_length(v_b) < 5 or char_length(v_b) > 1500 then raise exception 'invalid body' using errcode = '22023'; end if;
  if not exists (select 1 from public.subscriptions s where s.user_id = v_uid and s.program_id = p_program and s.scope = 'full') then
    raise exception 'not subscribed' using errcode = '42501'; end if;
  if (select count(*) from public.course_feedback where user_id = v_uid and program_id = p_program and created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate limit' using errcode = '54000'; end if;
  insert into public.course_feedback (user_id, program_id, body) values (v_uid, p_program, v_b) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.submit_course_feedback(text, text) from public, anon;
grant execute on function public.submit_course_feedback(text, text) to authenticated;

-- المدير: كل التوصيات
create or replace function public.admin_course_feedback()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select f.id, f.program_id, f.body, f.status, f.reaction, f.reply, f.replied_at, f.created_at, p.full_name, p.email
    from public.course_feedback f left join public.profiles p on p.id = f.user_id) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_course_feedback() from public, anon;
grant execute on function public.admin_course_feedback() to authenticated;

-- المدير: رد وردّ فعل وحالة (القيمة الفارغة للرد/الردّ فعل تمسحه)
create or replace function public.admin_respond_feedback(p_id uuid, p_reply text, p_reaction text, p_status text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_r text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_r is not null and char_length(v_r) > 1500 then raise exception 'reply too long' using errcode = '22023'; end if;
  if p_status not in ('new', 'reviewing', 'done') then raise exception 'invalid status' using errcode = '22023'; end if;
  if p_reaction is not null and p_reaction not in ('like', 'heart', 'clap', 'idea', 'star', 'pray') then raise exception 'invalid reaction' using errcode = '22023'; end if;
  update public.course_feedback
     set reply = v_r, reaction = p_reaction, status = p_status,
         replied_at = case when v_r is null then null when v_r is distinct from reply then now() else replied_at end
   where id = p_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;
revoke all on function public.admin_respond_feedback(uuid, text, text, text) from public, anon;
grant execute on function public.admin_respond_feedback(uuid, text, text, text) to authenticated;
