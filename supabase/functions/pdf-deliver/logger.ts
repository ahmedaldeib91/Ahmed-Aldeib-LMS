import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { DeliveryError } from "./adapters/types.ts";

// Download Activity Logger: one row per request in public.file_download_log (RPCs are service_role-only).
// begin() also enforces the duplicate-request guard (same user+file within 20 s) and a per-user rate limit, across isolates.
export async function begin(admin: SupabaseClient, userId: string, fileId: string, source: string, email: string): Promise<number> {
  const { data, error } = await admin.rpc("_file_delivery_begin", { p_user: userId, p_file: fileId, p_source: source, p_email: email });
  if (error) {
    const m = String(error.message || "");
    if (m.includes("duplicate_request")) throw new DeliveryError("duplicate_request", 409);
    if (m.includes("rate_limited")) throw new DeliveryError("rate_limited", 429);
    throw new DeliveryError("log_failed", 500);
  }
  return Number(data);
}
export async function end(admin: SupabaseClient, id: number, status: "ok" | "failed", code: string | null, bytes: number, ms: number, watermarked: boolean) {
  try { await admin.rpc("_file_delivery_end", { p_id: id, p_status: status, p_code: code, p_bytes: bytes, p_ms: ms, p_wm: watermarked }); } catch (_e) { /* logging must never break delivery */ }
}
