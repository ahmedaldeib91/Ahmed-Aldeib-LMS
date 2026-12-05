// Storage adapter contract. A new provider (S3, R2, …) = ONE new file implementing this + one line in adapters/index.ts.
// Adapters only retrieve ORIGINAL bytes; they never watermark, authorize or log (that is the central pipeline's job).
export interface FileRef { path?: string | null; externalId?: string | null }
export interface FileMeta { name: string; mime: string; size: number }
export class DeliveryError extends Error {
  constructor(public code: string, public status = 500) { super(code); }
}
export interface StorageAdapter {
  readonly id: string;
  /** metadata without downloading the content (used for size validation and for admin linking) */
  probe(ref: FileRef, signal: AbortSignal): Promise<FileMeta>;
  /** the original bytes; MUST reject with DeliveryError("file_too_large") past maxBytes */
  fetch(ref: FileRef, signal: AbortSignal, maxBytes: number): Promise<Uint8Array>;
}
