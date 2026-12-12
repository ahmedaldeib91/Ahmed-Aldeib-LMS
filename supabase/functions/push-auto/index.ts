// push-auto — pushes ONE system notification (user_notifications row with a ref) to that user's devices.
// Called only by the database (pg_net) with header x-hook-secret (same shared secret as send-email: INTERNAL_HOOK_SECRET)
// and body { "notification_id": "<uuid>" }. Title/body/url come from the DB row, never from the request.
// verify_jwt must be false (the database has no user JWT); the hook secret is the authentication.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const HOSTS = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)?push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/, /^([a-z0-9-]+\.)?push\.apple\.com$/];
const allowed = (ep: string) => { try { const u = new URL(ep); return u.protocol === "https:" && !u.username && !u.password && !u.port && HOSTS.some((r) => r.test(u.hostname)); } catch { return false; } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function same(a: string, b: string) { const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b); let d = x.length ^ y.length; for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0); return d === 0; }

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const hook = env("INTERNAL_HOOK_SECRET");
  if (!hook) return json({ error: "not configured" }, 503);
  if (!same(req.headers.get("x-hook-secret") ?? "", hook)) return json({ error: "unauthorized" }, 401);
  const pub = env("VAPID_PUBLIC_KEY"), priv = env("VAPID_PRIVATE_KEY"), subj = env("VAPID_SUBJECT");
  if (!pub || !priv || !subj) return json({ error: "push not configured" }, 503);
  let id = ""; try { const raw = await req.text(); if (raw.length > 512) return json({ error: "too large" }, 413); id = String(JSON.parse(raw)?.notification_id ?? ""); } catch { return json({ error: "bad json" }, 400); }
  if (!UUID.test(id)) return json({ error: "bad id" }, 400);

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  // claim atomically: a notification is pushed at most once
  const { data: n, error: ce } = await db.from("user_notifications").update({ pushed_at: new Date().toISOString() }).eq("id", id).is("pushed_at", null).not("ref", "is", null).select("user_id,title,body,url").maybeSingle();
  if (ce) return json({ error: "claim failed" }, 500);
  if (!n) return json({ ok: true, skipped: true });
  const { data: subs, error: se } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", n.user_id).limit(20);
  if (se) return json({ error: "read failed" }, 500);
  webpush.setVapidDetails(subj, pub, priv);
  const payload = JSON.stringify({ title: n.title, body: n.body, url: String(n.url).startsWith("#/") ? n.url : "#/dashboard" });
  let sent = 0, gone = 0, failed = 0;
  await Promise.all((subs ?? []).map(async (s: any) => {
    if (!allowed(s.endpoint)) { failed++; return; }
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) { gone++; await db.from("push_subscriptions").delete().eq("id", s.id); } else failed++; }
  }));
  console.log(JSON.stringify({ evt: "push_auto", total: subs?.length ?? 0, sent, gone, failed }));
  return json({ ok: true, total: subs?.length ?? 0, sent, removed: gone, failed });
});
