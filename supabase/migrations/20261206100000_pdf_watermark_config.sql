-- Per-PDF watermark placement (trainee e-mail stamp on downloaded lesson PDFs).
-- One row per lesson_files.id. A row is ACTIVE for trainee downloads only when approved = true;
-- with no row, or an unapproved draft, the platform defaults apply (bottom-left, just above the name/signature box).
-- Writes only through admin_pdf_watermark_save / admin_pdf_watermark_reset (is_admin()); trainees may read approved rows of files they can see.
-- Rollback: drop function if exists public.admin_pdf_watermark_save(jsonb); drop function if exists public.admin_pdf_watermark_reset(uuid); drop table if exists public.pdf_watermark_configs;

create table if not exists public.pdf_watermark_configs (
  file_id uuid primary key references public.lesson_files(id) on delete cascade,
  mode text not null default 'default' check (mode in ('default', 'custom')),
  x_pct numeric(6,3) not null default 4 check (x_pct between 0 and 100),
  y_pct numeric(6,3) not null default 8 check (y_pct between 0 and 100),
  box_height_pt numeric(6,2) not null default 56 check (box_height_pt between 0 and 400),
  gap_pt numeric(6,2) not null default 4 check (gap_pt between 0 and 200),
  margin_pt numeric(6,2) not null default 24 check (margin_pt between 0 and 200),
  font_size numeric(5,2) not null default 7.5 check (font_size between 4 and 40),
  color text not null default '#9aa3b2' check (color ~ '^#[0-9a-fA-F]{6}$'),
  opacity numeric(4,2) not null default 0.70 check (opacity between 0.1 and 1),
  align text not null default 'left' check (align in ('left', 'center', 'right')),
  rotation numeric(6,2) not null default 0 check (rotation between -180 and 180),
  exclude_cover boolean not null default true,
  preview_page int not null default 2 check (preview_page >= 1),
  ref_width_pt numeric(8,2), ref_height_pt numeric(8,2),
  approved boolean not null default false,
  approved_at timestamptz, approved_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id) on delete set null
);
alter table public.pdf_watermark_configs enable row level security;
revoke all on public.pdf_watermark_configs from public, anon, authenticated;
grant select on public.pdf_watermark_configs to authenticated;
drop policy if exists pdf_wm_read on public.pdf_watermark_configs;
create policy pdf_wm_read on public.pdf_watermark_configs for select to authenticated
  using (is_admin() or (approved and exists (select 1 from public.lesson_files f where f.id = file_id)));

create or replace function public.admin_pdf_watermark_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid; v_appr boolean; r public.pdf_watermark_configs;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  begin v_id := (p ->> 'file_id')::uuid; exception when others then raise exception 'invalid file_id' using errcode = '22023'; end;
  if not exists (select 1 from public.lesson_files f where f.id = v_id and f.mime_type = 'application/pdf') then
    raise exception 'file is not a PDF lesson file' using errcode = '22023';
  end if;
  v_appr := coalesce((p ->> 'approve')::boolean, false);
  insert into public.pdf_watermark_configs as c (file_id, mode, x_pct, y_pct, box_height_pt, gap_pt, margin_pt, font_size, color, opacity, align, rotation, exclude_cover, preview_page, ref_width_pt, ref_height_pt, approved, approved_at, approved_by, updated_at, updated_by)
  values (v_id, coalesce(p ->> 'mode', 'default'), coalesce((p ->> 'x_pct')::numeric, 4), coalesce((p ->> 'y_pct')::numeric, 8),
          coalesce((p ->> 'box_height_pt')::numeric, 56), coalesce((p ->> 'gap_pt')::numeric, 4), coalesce((p ->> 'margin_pt')::numeric, 24),
          coalesce((p ->> 'font_size')::numeric, 7.5), coalesce(p ->> 'color', '#9aa3b2'), coalesce((p ->> 'opacity')::numeric, 0.7),
          coalesce(p ->> 'align', 'left'), coalesce((p ->> 'rotation')::numeric, 0), coalesce((p ->> 'exclude_cover')::boolean, true),
          coalesce((p ->> 'preview_page')::int, 2), (p ->> 'ref_width_pt')::numeric, (p ->> 'ref_height_pt')::numeric,
          v_appr, case when v_appr then now() end, case when v_appr then auth.uid() end, now(), auth.uid())
  on conflict (file_id) do update set mode = excluded.mode, x_pct = excluded.x_pct, y_pct = excluded.y_pct, box_height_pt = excluded.box_height_pt,
    gap_pt = excluded.gap_pt, margin_pt = excluded.margin_pt, font_size = excluded.font_size, color = excluded.color, opacity = excluded.opacity,
    align = excluded.align, rotation = excluded.rotation, exclude_cover = excluded.exclude_cover, preview_page = excluded.preview_page,
    ref_width_pt = excluded.ref_width_pt, ref_height_pt = excluded.ref_height_pt, approved = excluded.approved,
    approved_at = case when excluded.approved then now() else null end, approved_by = case when excluded.approved then auth.uid() else null end,
    updated_at = now(), updated_by = auth.uid()
  returning * into r;
  perform public._audit(case when v_appr then 'pdf_watermark_approve' else 'pdf_watermark_draft' end, 'settings', 'pdf_watermark', v_id::text, null, jsonb_build_object('mode', r.mode, 'approved', r.approved));
  return to_jsonb(r);
end $$;
revoke execute on function public.admin_pdf_watermark_save(jsonb) from public, anon, service_role;
grant execute on function public.admin_pdf_watermark_save(jsonb) to authenticated;

create or replace function public.admin_pdf_watermark_reset(p_file uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.pdf_watermark_configs where file_id = p_file;
  perform public._audit('pdf_watermark_reset', 'settings', 'pdf_watermark', p_file::text);
end $$;
revoke execute on function public.admin_pdf_watermark_reset(uuid) from public, anon, service_role;
grant execute on function public.admin_pdf_watermark_reset(uuid) to authenticated;
