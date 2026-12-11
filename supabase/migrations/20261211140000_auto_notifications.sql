-- Automatic in-app notifications (the learner's bell) for key events:
--   * a certificate is issued (certificates INSERT with status 'valid')
--   * a subscription becomes active (INSERT as 'active', or status changed to 'active')
-- Generic text only (no scores, serials or course content). Each trigger swallows its own errors:
-- a notification problem can never block issuing a certificate or changing a subscription.
-- Rollback: drop trigger notif_certificate on public.certificates; drop trigger notif_subscription_ins on public.subscriptions;
--           drop trigger notif_subscription_upd on public.subscriptions; drop function public._notif_certificate(), public._notif_subscription();
create or replace function public._notif_certificate()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if new.status = 'valid' and new.user_id is not null then
      insert into public.user_notifications (user_id, title, body, url)
      values (new.user_id, 'تم إصدار شهادتك', 'شهادتك جاهزة، يمكنك الاطلاع عليها وتنزيلها من لوحتك.', '#/dashboard');
    end if;
  exception when others then
    raise warning 'notif: certificate trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

create or replace function public._notif_subscription()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if new.status = 'active' and new.user_id is not null
       and (tg_op = 'INSERT' or old.status is distinct from 'active') then
      insert into public.user_notifications (user_id, title, body, url)
      values (new.user_id, 'تم تفعيل اشتراكك', 'أصبح محتوى دورتك متاحًا لك من لوحتك.', '#/dashboard');
    end if;
  exception when others then
    raise warning 'notif: subscription trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

revoke all on function public._notif_certificate() from public, anon, authenticated;
revoke all on function public._notif_subscription() from public, anon, authenticated;

drop trigger if exists notif_certificate on public.certificates;
create trigger notif_certificate after insert on public.certificates
  for each row execute function public._notif_certificate();

drop trigger if exists notif_subscription_ins on public.subscriptions;
create trigger notif_subscription_ins after insert on public.subscriptions
  for each row execute function public._notif_subscription();

drop trigger if exists notif_subscription_upd on public.subscriptions;
create trigger notif_subscription_upd after update of status on public.subscriptions
  for each row execute function public._notif_subscription();
