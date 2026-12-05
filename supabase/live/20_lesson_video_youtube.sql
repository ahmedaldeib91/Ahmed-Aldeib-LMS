-- Lesson video URL: server-side YouTube validation + normalisation (reuses lesson_content.video_url).
-- Accepts watch / youtu.be / shorts / live / embed (youtube.com, m., www., youtube-nocookie.com, youtu.be).
-- Stores https://www.youtube-nocookie.com/embed/<ID>. Unchanged legacy values on UPDATE are left alone.
create or replace function public.yt_normalize(p text) returns text
language plpgsql immutable set search_path = public as $$
declare u text := btrim(coalesce(p, '')); host text; path text; q text; vid text;
begin
  if u = '' then return ''; end if;
  if length(u) > 500 or u ~ '[\s<>"''\]' then raise exception 'invalid_video_url' using errcode = '22023'; end if;
  if u !~* '^https?://' then raise exception 'invalid_video_url' using errcode = '22023'; end if;
  host := lower(substring(u from '^https?://([^/?#:@]+)(?::\d+)?(?:[/?#]|$)'));
  if host is null then raise exception 'invalid_video_url' using errcode = '22023'; end if;
  path := coalesce(substring(u from '^https?://[^/?#]+(/[^?#]*)'), '');
  q := coalesce(substring(u from '\?([^#]*)'), '');
  if host in ('youtu.be') then
    vid := substring(path from '^/([A-Za-z0-9_-]{11})(?:/|$)');
  elsif host in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com') then
    if path = '/watch' then vid := substring('&' || q from '[&]v=([A-Za-z0-9_-]{11})(?:&|$)');
    else vid := substring(path from '^/(?:shorts|live|embed|v)/([A-Za-z0-9_-]{11})(?:/|$)'); end if;
  else
    raise exception 'external_video_domain' using errcode = '22023';
  end if;
  if vid is null then raise exception 'invalid_video_id' using errcode = '22023'; end if;
  return 'https://www.youtube-nocookie.com/embed/' || vid;
end $$;

create or replace function public.lesson_content_video_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(new.video_url, '') = '' then new.video_url := ''; return new; end if;
  if tg_op = 'UPDATE' and new.video_url is not distinct from old.video_url then return new; end if;
  new.video_url := public.yt_normalize(new.video_url);
  return new;
end $$;

drop trigger if exists lesson_content_video_guard on public.lesson_content;
create trigger lesson_content_video_guard before insert or update of video_url on public.lesson_content
  for each row execute function public.lesson_content_video_guard();
