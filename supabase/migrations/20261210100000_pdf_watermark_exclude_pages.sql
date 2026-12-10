-- Extra pages excluded from the trainee e-mail stamp (besides the optional cover), e.g. '5,8-10'.
-- Additive: new column defaults to '' (no extra exclusions), so every existing approved setting behaves exactly as before.
-- Rollback: restore admin_pdf_watermark_save from 20261206100000_pdf_watermark_config.sql; alter table public.pdf_watermark_configs drop column if exists exclude_pages;

alter table public.pdf_watermark_configs add column if not exists exclude_pages text not null default '' check (char_length(exclude_pages) <= 200);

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
  insert into public.pdf_watermark_configs as c (file_id, mode, x_pct, y_pct, box_height_pt, gap_pt, margin_pt, font_size, color, opacity, align, rotation, exclude_cover, exclude_pages, preview_page, ref_width_pt, ref_height_pt, approved, approved_at, approved_by, updated_at, updated_by)
  values (v_id, coalesce(p ->> 'mode', 'default'), coalesce((p ->> 'x_pct')::numeric, 4), coalesce((p ->> 'y_pct')::numeric, 8),
          coalesce((p ->> 'box_height_pt')::numeric, 56), coalesce((p ->> 'gap_pt')::numeric, 4), coalesce((p ->> 'margin_pt')::numeric, 24),
          coalesce((p ->> 'font_size')::numeric, 7.5), coalesce(p ->> 'color', '#9aa3b2'), coalesce((p ->> 'opacity')::numeric, 0.7),
          coalesce(p ->> 'align', 'left'), coalesce((p ->> 'rotation')::numeric, 0), coalesce((p ->> 'exclude_cover')::boolean, true),
          left(regexp_replace(coalesce(p ->> 'exclude_pages', ''), '[^0-9,\-]', '', 'g'), 200), coalesce((p ->> 'preview_page')::int, 2), (p ->> 'ref_width_pt')::numeric, (p ->> 'ref_height_pt')::numeric,
          v_appr, case when v_appr then now() end, case when v_appr then auth.uid() end, now(), auth.uid())
  on conflict (file_id) do update set mode = excluded.mode, x_pct = excluded.x_pct, y_pct = excluded.y_pct, box_height_pt = excluded.box_height_pt,
    gap_pt = excluded.gap_pt, margin_pt = excluded.margin_pt, font_size = excluded.font_size, color = excluded.color, opacity = excluded.opacity,
    align = excluded.align, rotation = excluded.rotation, exclude_cover = excluded.exclude_cover, exclude_pages = excluded.exclude_pages, preview_page = excluded.preview_page,
    ref_width_pt = excluded.ref_width_pt, ref_height_pt = excluded.ref_height_pt, approved = excluded.approved,
    approved_at = case when excluded.approved then now() else null end, approved_by = case when excluded.approved then auth.uid() else null end,
    updated_at = now(), updated_by = auth.uid()
  returning * into r;
  perform public._audit(case when v_appr then 'pdf_watermark_approve' else 'pdf_watermark_draft' end, 'settings', 'pdf_watermark', v_id::text, null, jsonb_build_object('mode', r.mode, 'approved', r.approved));
  return to_jsonb(r);
end $$;
revoke execute on function public.admin_pdf_watermark_save(jsonb) from public, anon, service_role;
grant execute on function public.admin_pdf_watermark_save(jsonb) to authenticated;

