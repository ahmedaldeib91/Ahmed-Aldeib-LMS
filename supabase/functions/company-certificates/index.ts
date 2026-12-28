// استقبال شهادة PDF من منصة الشركة (خادم إلى خادم) بالمفتاح نفسه لدالة company-groups.
// تُحفظ في انتظار قرار المدير؛ لا يصل شيء للمتدرب من هنا.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const MAX = 4_500_000;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

async function readLimited(req: Request): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  return new TextDecoder().decode(all);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });
  const key = Deno.env.get("COMPANY_API_KEY") ?? "";
  if (key.length < 32) return json(503, { ok: false, error: "not_configured" });
  if (!(await same(req.headers.get("x-api-key") ?? "", key))) return json(401, { ok: false, error: "unauthorized" });

  const raw = await readLimited(req);
  if (raw === null) return json(413, { ok: false, error: "too_large" });
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json(400, { ok: false, error: "invalid_json" }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { ok: false, error: "invalid_json" });

  const { pdf_base64, ...fields } = body;
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(String(pdf_base64 ?? "")), (c) => c.charCodeAt(0)); } catch { return json(400, { ok: false, error: "invalid_field", field: "pdf_base64" }); }
  if (bytes.length < 1000 || bytes.length > 3 * 1024 * 1024 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return json(400, { ok: false, error: "invalid_field", field: "pdf_base64" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const path = `company/external-${crypto.randomUUID()}.pdf`;
  const up = await db.storage.from("cert-pdfs").upload(path, bytes, { contentType: "application/pdf" });
  if (up.error) { console.error("company-certificates upload:", up.error.message); return json(500, { ok: false, error: "server_error" }); }
  const { data, error } = await db.rpc("import_company_certificate", { p: { ...fields, pdf_path: path } });
  if (error) {
    await db.storage.from("cert-pdfs").remove([path]);
    const m = String(error.message || "");
    if (/^invalid:[a-z_]+$/.test(m)) return json(400, { ok: false, error: "invalid_field", field: m.slice(8) });
    if (m === "unknown_course") return json(404, { ok: false, error: m });
    if (m === "number_used" || m === "already_delivered") return json(409, { ok: false, error: m });
    console.error("import_company_certificate:", error.code, m);
    return json(500, { ok: false, error: "server_error" });
  }
  const r = data as { id: string; created: boolean; matched_account: boolean; old_path: string | null };
  if (r.old_path) await db.storage.from("cert-pdfs").remove([r.old_path]);
  return json(r.created ? 201 : 200, { ok: true, certificate_id: r.id, created: r.created, matched_account: r.matched_account });
});
