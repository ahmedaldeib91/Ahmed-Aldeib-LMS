// push-send — sends a Web Push notification (admin only).
// POST { "title": "...", "body": "...", "url": "#/dashboard" (optional), "user_ids": ["uuid", ...] (optional; omitted = all subscribed devices) }
// Secrets (set by the owner in Supabase → Edge Functions → Secrets, never in the repo): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. mailto:contact@ahmedaldeib.ly).
// Payload is generic by design: no scores, names, answers or questions. Expired endpoints (404/410) are deleted.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
/* only genuine Web Push services may be called (defence in depth: the DB also enforces this at write time) */
const HOSTS = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)?push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/, /^([a-z0-9-]+\.)?push\.apple\.com$/];
const allowed = (ep: string) => { try { const u = new URL(ep); return u.protocol === "https:" && !u.username && !u.password && !u.port && HOSTS.some((r) => r.test(u.hostname)); } catch { return false; } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), svc = env("SUPABASE_SERVICE_ROLE_KEY");
  const pub = env("VAPID_PUBLIC_KEY"), priv = env("VAPID_PRIVATE_KEY"), subj = env("VAPID_SUBJECT");
  if (!pub || !priv || !subj) return json({ error: "push not configured" }, 503);

  // 1) caller must be a signed-in admin (checked with the caller's own JWT, through RLS-safe RPC)
  const authz = req.headers.get("Authorization") ?? "";
  const asUser = createClient(url, anon, { global: { headers: { Authorization: authz } } });
  const { data: isAdmin, error: ae } = await asUser.rpc("is_admin");
  if (ae || isAdmin !== true) return json({ error: "forbidden" }, 403);

  // 2) validate input
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const title = String(b.title ?? "").trim().slice(0, 80), body = String(b.body ?? "").trim().slice(0, 200);
  const target = typeof b.url === "string" && b.url.startsWith("#/") ? b.url.slice(0, 120) : "#/dashboard";
  const ids: string[] | null = Array.isArray(b.user_ids) ? b.user_ids.filter((x: unknown) => typeof x === "string" && UUID.test(x)).slice(0, 500) : null;
  if (!title || !body) return json({ error: "title and body required" }, 400);

  // 3) recipients: the given users, or every learner profile (broadcast)
  const db = createClient(url, svc);
  let rec: string[] | null = ids;
  // (service_role has no privilege on profiles by design, so the learner list is read as the verified admin caller, in pages)
  if (!rec) {
    rec = [];
    for (let from = 0; from < 5000; from += 1000) {
      const { data: ps, error: pe } = await asUser.from("profiles").select("id").order("id").range(from, from + 999);
      if (pe) return json({ error: "read failed" }, 500);
      rec.push(...(ps ?? []).map((p: any) => p.id));
      if ((ps ?? []).length < 1000) break;
    }
  }

  // 4) store the notification for the in-app bell (works even when the learner has no push subscription)
  let notified = 0;
  for (let i = 0; i < rec.length; i += 500) {
    const rows = rec.slice(i, i + 500).map((uid) => ({ user_id: uid, title, body, url: target }));
    const { error: ie } = await db.from("user_notifications").insert(rows);
    if (ie) return json({ error: "store failed" }, 500); notified += rows.length;
  }

  // 5) push to subscribed devices, prune dead endpoints
  let q = db.from("push_subscriptions").select("id,endpoint,p256dh,auth,lang").limit(2000);
  if (ids) q = q.in("user_id", ids);
  const { data: subs, error } = await q;
  if (error) return json({ error: "read failed", notified }, 500);
  webpush.setVapidDetails(subj, pub, priv);
  const payload = JSON.stringify({ title, body, url: target });
  let sent = 0, gone = 0, failed = 0;
  await Promise.all((subs ?? []).map(async (s: any) => {
    if (!allowed(s.endpoint)) { failed++; return; }
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) { gone++; await db.from("push_subscriptions").delete().eq("id", s.id); } else failed++; }
  }));
  console.log(JSON.stringify({ evt: "push_send", notified, total: subs?.length ?? 0, sent, gone, failed }));
  return json({ ok: true, notified, total: subs?.length ?? 0, sent, removed: gone, failed });
});
