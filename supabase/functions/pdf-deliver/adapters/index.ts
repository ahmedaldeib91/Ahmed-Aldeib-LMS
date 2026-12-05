import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { supabaseAdapter } from "./supabase.ts";
import { gdriveAdapter } from "./gdrive.ts";
import { DeliveryError, type StorageAdapter } from "./types.ts";

// Registry: add a provider (s3, r2, …) by writing one adapter file and one line here. The watermark engine never changes.
export function adapterFor(source: string, admin: SupabaseClient): StorageAdapter {
  switch (source) {
    case "supabase": return supabaseAdapter(admin);
    case "gdrive": return gdriveAdapter;
    default: throw new DeliveryError("unknown_storage_source", 400);
  }
}
