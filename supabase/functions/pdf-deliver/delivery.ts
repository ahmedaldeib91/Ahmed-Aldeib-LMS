// Secure File Delivery Service: the only place that builds the success response. Never cached, never inline, no temp files
// (all processing is in memory; nothing is written to disk or to a bucket, so there is nothing to clean up or leak).
export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-expose-headers": "content-disposition, x-watermarked",
};
export function fileResponse(bytes: Uint8Array, name: string, mime: string, watermarked: boolean): Response {
  const safe = name.replace(/[\r\n"]/g, "_");
  return new Response(bytes, { status: 200, headers: {
    ...CORS, "content-type": mime || "application/octet-stream", "content-length": String(bytes.length),
    "content-disposition": `attachment; filename="${safe.replace(/[^\x20-\x7E]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    "cache-control": "no-store, private", "pragma": "no-cache", "x-content-type-options": "nosniff", "x-watermarked": watermarked ? "1" : "0",
  } });
}
export const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store", ...extra } });
