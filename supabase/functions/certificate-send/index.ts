// certificate-send — emails a learner their certificate as a PDF attachment (admin only), via Brevo.
// POST { "certificate_id": "<uuid>", "course_title": "CAPM" (optional, display only) }
// The PDF is already in the private bucket `cert-pdfs` (path stored in certificates.pdf_path); this function reads it with the
// service role and attaches it. The learner's address is read server-side from auth (never sent by the browser).
// Brevo key / sender / kill switch come from the same sources as `send-email` (Vault + integrations config, env fallback).
// On success: certificates.pdf_sent_at is set and an in-app notification (bell) is added for the learner.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$/;
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const SITE_URL = (env("SITE_URL") || "https://ahmedaldeib.ly").replace(/\/+$/, "");
const maskEmail = (e: string) => { const [u, d] = e.split("@"); return (u ? u[0] + "***" : "***") + "@" + (d ?? ""); };
const b64 = (buf: ArrayBuffer) => { const a = new Uint8Array(buf); let s = ""; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), svc = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !svc) return json({ error: "not configured" }, 503);

  // 1) the caller must be a signed-in admin (checked with the caller's own JWT)
  const asUser = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: isAdmin, error: ae } = await asUser.rpc("is_admin");
  if (ae || isAdmin !== true) return json({ error: "forbidden" }, 403);

  let b: any; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const id = String(b.certificate_id ?? ""); if (!UUID.test(id)) return json({ error: "invalid certificate_id" }, 400);
  const courseTitle = clean(b.course_title, 120);

  const db = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cert, error: ce } = await db.from("certificates").select("id,serial,user_id,course_id,holder_name,status,pdf_path").eq("id", id).maybeSingle();
  if (ce || !cert) return json({ error: "certificate not found" }, 404);
  if (cert.status !== "valid") return json({ error: "certificate is not valid" }, 409);
  if (!cert.pdf_path || ![cert.user_id + "/", "company/"].some((d) => String(cert.pdf_path).startsWith(d))) return json({ error: "no pdf uploaded" }, 409);

  // 2) Brevo settings (same sources as send-email); nothing is sent while it is switched off
  let apiKey = "", enabled: boolean | null = null, senderEmail = "ahmedaldeib2024@gmail.com", senderName = "Ahmed Aldeib", replyTo = "";
  try { const { data } = await db.rpc("_integration_secret_get", { p_key: "brevo", p_name: "api_key" }); if (typeof data === "string" && data.length >= 8) apiKey = data; } catch { /* env fallback */ }
  try {
    const { data, error } = await db.rpc("_integration_brevo_config");
    if (!error && data && typeof data === "object") {
      if (typeof data.enabled === "boolean") enabled = data.enabled;
      if (typeof data.sender_email === "string" && EMAIL_RE.test(data.sender_email.trim())) senderEmail = data.sender_email.trim();
      if (typeof data.sender_name === "string" && data.sender_name.trim()) senderName = clean(data.sender_name, 80);
      if (typeof data.reply_to_email === "string" && EMAIL_RE.test(data.reply_to_email.trim())) replyTo = data.reply_to_email.trim();
    } else if (!error && data === null) enabled = true;
  } catch { /* enabled stays null */ }
  if (enabled !== true) return json({ error: enabled === false ? "brevo disabled" : "brevo state unknown" }, 503);
  apiKey = apiKey || env("BREVO_API_KEY"); if (!apiKey) return json({ error: "brevo key not set" }, 503);

  // 3) recipient + file
  const { data: u, error: ue } = await db.auth.admin.getUserById(cert.user_id);
  const to = String(u?.user?.email ?? "").trim(); if (ue || !EMAIL_RE.test(to)) return json({ error: "learner has no valid email" }, 422);
  const { data: file, error: fe } = await db.storage.from("cert-pdfs").download(cert.pdf_path);
  if (fe || !file) return json({ error: "pdf not readable" }, 500);
  const buf = await file.arrayBuffer(); if (buf.byteLength < 1000 || buf.byteLength > 3 * 1024 * 1024) return json({ error: "invalid pdf size" }, 422);
  const name = clean(cert.holder_name, 80), serial = clean(cert.serial, 60), verify = `${SITE_URL}/#/verify/${encodeURIComponent(serial)}`;
  const course = courseTitle || String(cert.course_id).toUpperCase();

  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;padding:24px;background:#f4f6fb;font-family:Tahoma,Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#fff;border-radius:14px;overflow:hidden"><div style="background:#0B1B3A;padding:20px;text-align:center;color:#fff;font-size:22px;font-weight:bold" dir="ltr">Ahmed <span style="color:#F0CC7A">Aldeib</span></div><div style="height:4px;background:#D5A64A"></div><div style="padding:28px;line-height:1.9;color:#1f2937;font-size:16px;text-align:right" dir="rtl"><p style="margin:0 0 12px;font-weight:bold;font-size:18px;color:#0B1B3A">مرحبًا ${esc(name)}،</p><p style="margin:0 0 12px">تهانينا! شهادتك في <b>${esc(course)}</b> جاهزة، وهي مرفقة بهذه الرسالة بصيغة PDF.</p><p style="margin:0 0 12px">رقم الشهادة: <b dir="ltr">${esc(serial)}</b></p><p style="margin:0">يمكن لأي جهة التحقق من صحتها عبر: <a href="${esc(verify)}" dir="ltr" style="color:#1F7BFF">${esc(verify)}</a></p></div></div></body></html>`;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: { name: senderName, email: senderEmail }, ...(replyTo ? { replyTo: { email: replyTo } } : {}), to: [{ email: to, name: name || undefined }], subject: `شهادتك في ${course} (PDF)`, htmlContent: html, textContent: `مرحبًا ${name}، شهادتك في ${course} مرفقة بصيغة PDF. رقم الشهادة: ${serial}. التحقق: ${verify}`, attachment: [{ name: `Certificate-${serial.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`, content: b64(buf) }], tags: ["lms", "certificate_pdf"] }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!res || !res.ok) { console.error("certificate-send: brevo", res ? res.status : "network"); return json({ error: "send failed", status: res ? res.status : 0 }, 502); }

  await db.from("certificates").update({ pdf_sent_at: new Date().toISOString() }).eq("id", cert.id);
  try { await db.from("user_notifications").insert({ user_id: cert.user_id, title: "وصلتك شهادتك بصيغة PDF", body: "أُرسلت شهادتك إلى بريدك، ويمكنك تنزيلها أيضًا من لوحتك.", url: "#/dashboard" }); } catch { /* notification is best effort */ }
  return json({ ok: true, to: maskEmail(to) });
});
