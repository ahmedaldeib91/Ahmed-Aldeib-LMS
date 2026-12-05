import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { DeliveryError } from "./adapters/types.ts";

// Download Authorization Service. Uses the CALLER's JWT so the database decides (RLS):
//   lesson_files_read = has_course_access(unit) AND lesson_visible(unit, lesson_idx)  → identity, enrollment/subscription scope, visibility.
// The service-role client is created separately and only AFTER this succeeds.
export interface Authorized {
  userId: string; email: string; isAdmin: boolean;
  file: { id: string; unit: string; lesson_idx: number; storage_path: string | null; file_name: string; mime_type: string; size_bytes: number; source: string; external_id: string | null };
  protection: { enabled: boolean; watermark: boolean; apply_to_admins: boolean };
  wmConfig: Record<string, unknown> | null;
  user: SupabaseClient;
}
export async function authorize(url: string, anon: string, authHeader: string, fileId: string): Promise<Authorized> {
  const user = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: u, error: ue } = await user.auth.getUser();
  if (ue || !u?.user?.id || !u.user.email) throw new DeliveryError("unauthenticated", 401);
  const { data: f } = await user.from("lesson_files").select("id,unit,lesson_idx,storage_path,file_name,mime_type,size_bytes,source,external_id").eq("id", fileId).maybeSingle();
  if (!f) throw new DeliveryError("forbidden", 403); // no row visible = not enrolled / not visible / does not exist (indistinguishable on purpose)
  const [{ data: adm }, { data: prot }, { data: cfg }] = await Promise.all([
    user.rpc("is_admin"), user.rpc("content_protection_config"),
    user.from("pdf_watermark_configs").select("*").eq("file_id", fileId).eq("approved", true).maybeSingle(),
  ]);
  const p = (prot || {}) as Record<string, unknown>;
  return {
    userId: u.user.id, email: u.user.email, isAdmin: adm === true, file: f as Authorized["file"], user,
    protection: { enabled: p.enabled !== false, watermark: p.watermark !== false, apply_to_admins: p.apply_to_admins === true },
    wmConfig: (cfg as Record<string, unknown>) || null,
  };
}
export async function requireAdmin(url: string, anon: string, authHeader: string): Promise<void> {
  const user = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await user.rpc("is_admin");
  if (data !== true) throw new DeliveryError("forbidden", 403);
}
