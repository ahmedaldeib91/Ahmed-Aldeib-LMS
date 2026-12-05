import { DeliveryError, type FileMeta, type FileRef, type StorageAdapter } from "./types.ts";

// Google Drive adapter (read-only service account). Secret GDRIVE_SERVICE_ACCOUNT_JSON = the service-account key JSON;
// the Drive file/folder must be SHARED with the service account's client_email. The key never leaves this function.
const SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const ID_RE = /^[A-Za-z0-9_-]{10,100}$/;
let cached: { token: string; exp: number } | null = null;

const b64u = (b: ArrayBuffer | string) => {
  const u = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = ""; u.forEach((c) => (s += String.fromCharCode(c)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
function creds(): { client_email: string; private_key: string } {
  const raw = (Deno.env.get("GDRIVE_SERVICE_ACCOUNT_JSON") ?? "").trim();
  if (!raw) throw new DeliveryError("drive_not_configured", 503);
  try { const j = JSON.parse(raw); if (!j.client_email || !j.private_key) throw 0; return j; } catch { throw new DeliveryError("drive_not_configured", 503); }
}
async function token(signal: AbortSignal): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const c = creds();
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })), claim = b64u(JSON.stringify({ iss: c.client_email, scope: SCOPE, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = c.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (x) => x.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  } catch { throw new DeliveryError("drive_not_configured", 503); }
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", signal, headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + claim + "." + b64u(sig) }),
  });
  if (!r.ok) throw new DeliveryError("drive_auth_failed", 502);
  const j = await r.json();
  cached = { token: String(j.access_token), exp: now + Math.min(3500, Number(j.expires_in) || 3000) };
  return cached.token;
}
function idOf(ref: FileRef): string {
  const id = String(ref.externalId || "");
  if (!ID_RE.test(id)) throw new DeliveryError("file_not_found", 404);
  return id;
}
function mapStatus(s: number): never {
  if (s === 401) { cached = null; throw new DeliveryError("drive_auth_failed", 502); }
  if (s === 403) throw new DeliveryError("drive_access_denied", 502);
  if (s === 404) throw new DeliveryError("file_not_found", 404);
  if (s === 429) throw new DeliveryError("drive_rate_limited", 503);
  throw new DeliveryError("drive_error", 502);
}

export const gdriveAdapter: StorageAdapter = {
  id: "gdrive",
  async probe(ref, signal): Promise<FileMeta> {
    const id = idOf(ref), t = await token(signal);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=name,mimeType,size,trashed&supportsAllDrives=true`, { signal, headers: { authorization: "Bearer " + t } });
    if (!r.ok) mapStatus(r.status);
    const j = await r.json();
    if (j.trashed) throw new DeliveryError("file_not_found", 404);
    if (String(j.mimeType || "").startsWith("application/vnd.google-apps")) throw new DeliveryError("unsupported_drive_type", 415); // Docs/Sheets: export to PDF first
    return { name: String(j.name || "file"), mime: String(j.mimeType || "application/octet-stream"), size: Number(j.size || 0) };
  },
  async fetch(ref, signal, maxBytes): Promise<Uint8Array> {
    const id = idOf(ref), t = await token(signal);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { signal, headers: { authorization: "Bearer " + t } });
    if (!r.ok) mapStatus(r.status);
    const len = Number(r.headers.get("content-length") || 0);
    if (len > maxBytes) throw new DeliveryError("file_too_large", 413);
    const rd = r.body!.getReader(), parts: Uint8Array[] = []; let n = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      n += value.length; if (n > maxBytes) { await rd.cancel(); throw new DeliveryError("file_too_large", 413); }
      parts.push(value);
    }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  },
};
