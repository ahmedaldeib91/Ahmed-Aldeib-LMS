-- صفحة «إدارة الإشعارات» كانت تُرفض: للجدول سياسات للمدير لكن بلا صلاحية جدول لدور authenticated.
-- السياسات (is_admin) تبقى هي التي تقصر القراءة والكتابة على المدير.
grant select, insert, update on public.admin_alert_prefs to authenticated;
