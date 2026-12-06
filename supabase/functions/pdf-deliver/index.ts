// pdf-deliver — central secure delivery of lesson files (and the ONLY path to PDF originals for trainees).
//
// POST { "file_id": "<uuid>" }                       → the file (watermarked when mandatory) as an attachment
// POST { "lesson": { "unit": "<course id>", "idx": <n> } }   → the PDF of a lesson linked via a shared Google Drive URL (authorized by has_course_access + lesson_visible; watermarked)
// POST { "action": "probe", "source": "gdrive", "ref": "<drive id>" }   (admins) → { ok, name, mime, size }  (validates a linked file)
// Pipeline: authorize (caller JWT + RLS) → log begin (dup/rate guard) → adapter.fetch (original, unchanged) → watermark (central)
//           → deliver (no-store attachment) → log end. Any failure when a watermark is required = error; the original is NEVER sent.
// Adapters (adapters/*.ts) only fetch bytes; adding S3/R2 needs a new adapter + one registry line, nothing else.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { adapterFor } from "./adapters/index.ts";
import { DeliveryError } from "./adapters/types.ts";
import { authorize, requireAdmin } from "./authorize.ts";
import { fileResponse, json, CORS } from "./delivery.ts";
import { begin, end } from "./logger.ts";
import { isPdfBytes, watermark } from "./watermark.ts";

const MAX_BYTES = 100 * 1024 * 1024;   // same cap as lesson-files uploads
const TIMEOUT_MS = 45_000;            // whole request (fetch + stamp)
const MAX_CONCURRENT = 4;             // per isolate; more → 429 with Retry-After
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let running = 0;

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const withTimeout = <T>(p: Promise<T>, ms: number, ac: AbortController) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => { ac.abort(); rej(new DeliveryError("timeout", 504)); }, ms))]);
const fail = (e: unknown) => {
  const d = e instanceof DeliveryError ? e : new DeliveryError("internal_error", 500);
  return json({ ok: false, code: d.code }, d.status, d.status === 429 ? { "retry-after": "5" } : {});
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, code: "method" }, 405);
  const url = env("SUPABASE_URL"), anon = env("SUPABASE_ANON_KEY"), svc = env("SUPABASE_SERVICE_ROLE_KEY"), auth = req.headers.get("authorization") || "";
  if (!url || !anon || !svc) return json({ ok: false, code: "not_configured" }, 503);
  if (!auth.toLowerCase().startsWith("bearer ")) return json({ ok: false, code: "unauthenticated" }, 401);
  let body: Record<string, unknown>;
  try { const t = await req.text(); if (t.length > 4096) return json({ ok: false, code: "too_large" }, 413); body = JSON.parse(t || "{}"); } catch { return json({ ok: false, code: "bad_request" }, 400); }
  const admin = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } });

  /* ---- admin: validate a linked external file (name/type/size) ---- */
  if (body.action === "probe") {
    const ac = new AbortController();
    try {
      await requireAdmin(url, anon, auth);
      const src = String(body.source || ""), ref = String(body.ref || "");
      const m = await withTimeout(adapterFor(src, admin).probe(src === "gdrive" ? { externalId: ref } : { path: ref }, ac.signal), 20_000, ac);
      return json({ ok: true, ...m });
    } catch (e) { return fail(e); }
  }

  /* ---- trainee/admin: a lesson whose file is a shared Google Drive link (lesson_content.link_url) — same protection pipeline, no storage row needed ---- */
  if (body.lesson && typeof body.lesson === "object") {
    const L = body.lesson as Record<string, unknown>, unit = String(L.unit || ""), idx = Number(L.idx);
    if (!/^[\w-]{1,80}$/.test(unit) || !Number.isInteger(idx) || idx < 0) return json({ ok: false, code: "bad_request" }, 400);
    if (running >= MAX_CONCURRENT) return json({ ok: false, code: "busy" }, 429, { "retry-after": "5" });
    running++;
    const ac = new AbortController();
    try {
      const user = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
      const { data: u, error: ue } = await user.auth.getUser();
      if (ue || !u?.user?.id || !u.user.email) throw new DeliveryError("unauthenticated", 401);
      const email = u.user.email;
      const [{ data: adm }, { data: acc }, { data: vis }, { data: prot }] = await Promise.all([
        user.rpc("is_admin"), user.rpc("has_course_access", { p_course: unit }), user.rpc("lesson_visible", { p_unit: unit, p_idx: idx }), user.rpc("content_protection_config")]);
      if (adm !== true && !(acc === true && vis === true)) throw new DeliveryError("forbidden", 403);
      const { data: lc } = await admin.from("lesson_content").select("title,link_url").eq("course_id", unit).eq("lesson_idx", idx).maybeSingle();
      const m = /^https:\/\/drive\.google\.com\/file\/d\/([\w-]{10,100})/.exec(String(lc?.link_url || ""));
      if (!m) throw new DeliveryError("file_not_found", 404);
      const p = (prot || {}) as Record<string, unknown>;
      const exempt = adm === true && (p.apply_to_admins !== true || body.raw === true);
      const mandatory = p.enabled !== false && p.watermark !== false && !exempt;
      const work = (async () => {
        const r = await fetch(`https://drive.usercontent.google.com/download?id=${m[1]}&export=download&confirm=t`, { signal: ac.signal, redirect: "follow" });
        if (!r.ok) throw new DeliveryError("drive_access_denied", 502);
        if (Number(r.headers.get("content-length") || 0) > MAX_BYTES) throw new DeliveryError("file_too_large", 413);
        const rd = r.body!.getReader(), parts: Uint8Array[] = []; let n = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX_BYTES) { await rd.cancel(); throw new DeliveryError("file_too_large", 413); } parts.push(value); }
        const bytes = new Uint8Array(n); let o = 0; for (const x of parts) { bytes.set(x, o); o += x.length; }
        if (!isPdfBytes(bytes)) throw new DeliveryError("unsupported_file", 415);
        if (!mandatory) return { bytes, wm: false };
        return { bytes: await watermark(bytes, null, email), wm: true };
      })();
      const out = await withTimeout(work, TIMEOUT_MS, ac);
      const nm = String(lc?.title || "file").replace(/[\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "file";
      return fileResponse(out.bytes, nm + ".pdf", "application/pdf", out.wm);
    } catch (e) { return fail(e); } finally { running--; }
  }

  /* ---- trainee/admin download ---- */
  const fileId = String(body.file_id || "");
  if (!UUID.test(fileId)) return json({ ok: false, code: "bad_request" }, 400);
  if (running >= MAX_CONCURRENT) return json({ ok: false, code: "busy" }, 429, { "retry-after": "5" });
  running++;
  const t0 = Date.now(), ac = new AbortController();
  let logId = 0, status: "ok" | "failed" = "failed", code: string | null = null, size = 0, wm = false, source = "unknown";
  try {
    const a = await authorize(url, anon, auth, fileId);
    source = a.file.source || "supabase";
    logId = await begin(admin, a.userId, fileId, source, a.email);
    const isPdf = a.file.mime_type === "application/pdf" || /\.pdf$/i.test(a.file.file_name);
    // watermark is MANDATORY for PDFs whenever protection+watermark are enabled (admins exempt unless apply_to_admins)
    // admins: exempt unless "apply to admins" is on; the admin PDF editor may ask for the raw original ({raw:true}, admins only)
    const exempt = a.isAdmin && (!a.protection.apply_to_admins || body.raw === true);
    const mandatory = isPdf && a.protection.enabled && a.protection.watermark && !exempt;
    const work = (async () => {
      const adapter = adapterFor(source, admin);
      const ref = { path: a.file.storage_path, externalId: a.file.external_id };
      if (a.file.size_bytes > MAX_BYTES) throw new DeliveryError("file_too_large", 413);
      const original = await adapter.fetch(ref, ac.signal, MAX_BYTES);
      if (!mandatory) return { bytes: original, wm: false };
      if (!isPdfBytes(original)) throw new DeliveryError("watermark_failed", 500);
      return { bytes: await watermark(original, a.wmConfig, a.email), wm: true };
    })();
    const out = await withTimeout(work, TIMEOUT_MS, ac);
    size = out.bytes.length; wm = out.wm; status = "ok";
    return fileResponse(out.bytes, a.file.file_name, a.file.mime_type, wm);
  } catch (e) {
    code = e instanceof DeliveryError ? e.code : "internal_error";
    return fail(e);
  } finally {
    running--;
    if (logId) await end(admin, logId, status, code, size, Date.now() - t0, wm);
  }
});
