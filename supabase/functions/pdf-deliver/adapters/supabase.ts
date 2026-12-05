import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { DeliveryError, type FileMeta, type FileRef, type StorageAdapter } from "./types.ts";

// Supabase Storage adapter: private bucket `lesson-files`, read with the service role AFTER authorization succeeded.
export function supabaseAdapter(admin: SupabaseClient, bucket = "lesson-files"): StorageAdapter {
  return {
    id: "supabase",
    async probe(ref: FileRef): Promise<FileMeta> {
      if (!ref.path) throw new DeliveryError("file_not_found", 404);
      const i = ref.path.lastIndexOf("/"), dir = i >= 0 ? ref.path.slice(0, i) : "", name = i >= 0 ? ref.path.slice(i + 1) : ref.path;
      const { data, error } = await admin.storage.from(bucket).list(dir, { search: name, limit: 5 });
      const o = (data || []).find((x) => x.name === name);
      if (error || !o) throw new DeliveryError("file_not_found", 404);
      const m = (o.metadata || {}) as Record<string, unknown>;
      return { name, mime: String(m.mimetype || "application/octet-stream"), size: Number(m.size || 0) };
    },
    async fetch(ref: FileRef, _signal: AbortSignal, maxBytes: number): Promise<Uint8Array> {
      if (!ref.path) throw new DeliveryError("file_not_found", 404);
      const { data, error } = await admin.storage.from(bucket).download(ref.path);
      if (error || !data) throw new DeliveryError("file_not_found", 404);
      if (data.size > maxBytes) throw new DeliveryError("file_too_large", 413);
      return new Uint8Array(await data.arrayBuffer());
    },
  };
}
