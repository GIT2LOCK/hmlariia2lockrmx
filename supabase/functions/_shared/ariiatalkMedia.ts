// Pure rules for WhatsApp files kept in the private Supabase Storage bucket.
// A file is stored once (by the fingerprint of its content), the database keeps only its path and
// description, and the chat receives a file only when the attendant asks for it.
// No Deno or npm imports here: also imported by the app and its tests.

export const ATTACHMENTS_BUCKET = "ariiatalk-attachments";
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
/** A preview is a few KB; anything larger is not a preview and is ignored. */
export const MAX_THUMB_BYTES = 200 * 1024;
/** How long an address to view a file is valid; the screen reuses it until then. */
export const VIEW_EXPIRES_S = 60 * 60;
/** Long enough for Evolution to fetch the file being sent, including a slow retry. */
export const SEND_EXPIRES_S = 15 * 60;
/** A storing attempt that did not finish in this time may be started again. */
export const IMPORT_STALE_MS = 2 * 60 * 1000;
export const UPLOAD_PREFIX = "envios";
export const RECEIVED_PREFIX = "recebidos";
export const THUMB_PREFIX = "miniaturas";

export type AttachmentState = "pendente" | "importando" | "guardado" | "falha" | "grande";

/** A stored path is only accepted when it is a plain relative path (no "..", no control characters). */
export function isSafeKey(key: unknown): key is string {
  return typeof key === "string" && key.length > 0 && key.length <= 600 && !key.startsWith("/") &&
    // deno-lint-ignore no-control-regex
    !/[\u0000-\u001f\\]/.test(key) && !key.split("/").some((part) => part === ".." || part === "." || part === "");
}

/** Kind shown in the chat, from the file type. */
export function mediaKind(mime: unknown): "foto" | "vídeo" | "áudio" | "documento" {
  const type = String(mime ?? "").toLowerCase();
  if (type.startsWith("image/")) return "foto";
  if (type.startsWith("video/")) return "vídeo";
  if (type.startsWith("audio/")) return "áudio";
  return "documento";
}

/** File name safe for a path and for WhatsApp: no folders, no odd characters, at most 120 characters. */
export function safeFileName(name: unknown): string {
  const base = String(name ?? "").split(/[\\/]/).pop() ?? "";
  const clean = base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._]+/, "").slice(-120);
  return clean || "arquivo";
}

/** Where a file sent from Ariia is stored: always inside the folder of its own conversation. */
export function uploadKey(conversationId: string, uniqueId: string, name: unknown): string {
  return `${UPLOAD_PREFIX}/${conversationId}/${uniqueId}/${safeFileName(name)}`;
}

/** A file can only be sent in the conversation it was uploaded for. */
export function isUploadKeyOf(key: unknown, conversationId: string): key is string {
  return isSafeKey(key) && key.startsWith(`${UPLOAD_PREFIX}/${conversationId}/`) && key.split("/").length === 4;
}

/** The preview of a file sent from Ariia sits beside it, derived from its path (never chosen by the screen). */
export function uploadThumbKey(key: string): string {
  return `${THUMB_PREFIX}/${key.slice(0, key.lastIndexOf("/"))}.jpg`;
}

/** One stored file per content: the same photo received twice (or forwarded) uses the same path. */
export function receivedKey(hash: string): string {
  return `${RECEIVED_PREFIX}/${hash.slice(0, 2)}/${hash}`;
}
export function receivedThumbKey(id: string): string {
  return `${THUMB_PREFIX}/${RECEIVED_PREFIX}/${id.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 150)}.jpg`;
}

export function uploadProblem(size: unknown, mime: unknown): "file_too_large" | "invalid_file" | null {
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return "invalid_file";
  if (bytes > MAX_UPLOAD_BYTES) return "file_too_large";
  return /^[\w.+-]+\/[\w.+-]+$/.test(String(mime ?? "")) ? null : "invalid_file";
}

/** Evolution call for a file: voice-style audio without caption, everything else as media. */
export function evolutionMediaRequest(
  input: { number: string; url: string; mime: string | null; name: string | null; caption: string | null; quoted?: unknown },
): { path: "sendMedia" | "sendWhatsAppAudio"; body: Record<string, unknown> } {
  const kind = mediaKind(input.mime);
  const quoted = input.quoted ? { quoted: input.quoted } : {};
  if (kind === "áudio" && !input.caption) return { path: "sendWhatsAppAudio", body: { number: input.number, audio: input.url, ...quoted } };
  const mediatype = kind === "foto" ? "image" : kind === "vídeo" ? "video" : "document";
  return {
    path: "sendMedia",
    body: {
      number: input.number, mediatype, media: input.url,
      ...(input.mime ? { mimetype: input.mime } : {}),
      ...(input.name ? { fileName: input.name } : {}),
      ...(input.caption ? { caption: input.caption } : {}),
      ...quoted,
    },
  };
}

export function base64ToBytes(value: string): Uint8Array | null {
  try {
    const binary = atob(value.replace(/^data:[^,]*,/, "").replace(/\s+/g, ""));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** WhatsApp sends small binary fields as base64 text, as a list of numbers or as a numbered object. */
export function bytesFrom(value: unknown): Uint8Array | null {
  if (!value) return null;
  if (typeof value === "string") { const bytes = base64ToBytes(value); return bytes?.length ? bytes : null; }
  if (typeof value !== "object") return null;
  const data = (value as { data?: unknown }).data;
  const list = Array.isArray(value) ? value : Array.isArray(data) ? data : Object.keys(value).every((k) => /^\d+$/.test(k)) ? Object.values(value) : null;
  if (!list?.length || list.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return Uint8Array.from(list as number[]);
}

export const hexOf = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

const MEDIA_KEYS = ["imageMessage", "videoMessage", "audioMessage", "documentMessage", "stickerMessage"];

/** What a received message says about its file before anything is downloaded: its fingerprint and its small preview. */
export function receivedInfo(raw: any): { hash: string | null; thumb: Uint8Array | null } {
  let m = raw ?? {};
  m = m.ephemeralMessage?.message ?? m.viewOnceMessage?.message ?? m.viewOnceMessageV2?.message ?? m.documentWithCaptionMessage?.message ?? m;
  const item = MEDIA_KEYS.map((k) => m[k]).find(Boolean);
  if (!item) return { hash: null, thumb: null };
  const sha = bytesFrom(item.fileSha256);
  const thumb = bytesFrom(item.jpegThumbnail);
  // A preview is only kept when it really is a small JPEG.
  const isJpeg = !!thumb && thumb.length > 100 && thumb.length <= MAX_THUMB_BYTES && thumb[0] === 0xff && thumb[1] === 0xd8;
  return { hash: sha?.length === 32 ? hexOf(sha) : null, thumb: isJpeg ? thumb : null };
}

/** Storing may start for a file never tried, one that failed, or one whose attempt was interrupted. */
export function importClaimable(row: { anexo_estado?: string | null; anexo_estado_em?: string | null }, now = Date.now()): boolean {
  if (row.anexo_estado === "pendente" || row.anexo_estado === "falha") return true;
  if (row.anexo_estado !== "importando") return false;
  const since = Date.parse(String(row.anexo_estado_em ?? ""));
  return Number.isNaN(since) || now - since > IMPORT_STALE_MS;
}

/** What the chat receives about a file: its description and whether it has a preview. Never a path or an address. */
export function publicAttachment<T extends Record<string, any>>(row: T): Omit<T, "anexo_chave" | "anexo_miniatura" | "anexo_hash" | "anexo_estado_em"> & { tem_miniatura: boolean; anexo_estado: string | null } {
  const { anexo_chave: key, anexo_miniatura: thumb, anexo_hash: _hash, anexo_estado_em: _since, ...rest } = row;
  const state = row.anexo_tipo ? (row.anexo_estado ?? (key ? "guardado" : null)) : null;
  return { ...rest, anexo_estado: state, tem_miniatura: !!thumb && !!row.anexo_tipo } as any;
}
