import * as PDFLib from "npm:pdf-lib@1.17.1";
import "./wm-core.js"; // sets globalThis.PDFWMCore — the SAME engine file the browser uses (js/pdf-wm-core.js)
import { DeliveryError } from "./adapters/types.ts";

// Centralized PDF Watermarking Service. Input: original bytes + the admin's approved per-file config + the trainee e-mail.
// Independent of where the bytes came from. Fails closed (throws) — the caller never falls back to the original.
// deno-lint-ignore no-explicit-any
const core = (globalThis as any).PDFWMCore;

export async function watermark(bytes: Uint8Array, cfgRow: Record<string, unknown> | null, email: string): Promise<Uint8Array> {
  if (!email) throw new DeliveryError("no_email", 403);
  try {
    return await core.stamp(PDFLib, bytes, cfgRow, email);
  } catch (_e) {
    throw new DeliveryError("watermark_failed", 500);
  }
}
export const isPdfBytes = (b: Uint8Array) => b.length > 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
