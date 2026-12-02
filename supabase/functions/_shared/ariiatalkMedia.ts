// Pure rules for WhatsApp files kept in the customer's own MinIO (S3-compatible).
// Files never pass through Supabase: the server only signs short-lived addresses and the browser
// (or Evolution) talks to MinIO directly. No Deno or npm imports here: also imported by the app tests.

export type MediaConfig = { endpoint: string; bucket: string; accessKey: string; secretKey: string; region: string };

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const VIEW_EXPIRES_S = 2 * 60 * 60;
export const UPLOAD_EXPIRES_S = 10 * 60;
/** Long enough for Evolution to fetch the file being sent, including a slow retry. */
export const SEND_EXPIRES_S = 15 * 60;
export const UPLOAD_PREFIX = "ariiatalk/envios";

const encoder = new TextEncoder();
const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const rfc3986 = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

async function hmac(key: ArrayBuffer, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data));
}

/** Reads the MinIO settings; null when any is missing or the address is not https. */
export function mediaConfigFrom(env: (name: string) => string | undefined): MediaConfig | null {
  const endpoint = env("MINIO_ENDPOINT")?.trim().replace(/\/+$/, "");
  const bucket = env("MINIO_BUCKET")?.trim();
  const accessKey = env("MINIO_ACCESS_KEY")?.trim();
  const secretKey = env("MINIO_SECRET_KEY")?.trim();
  if (!endpoint || !bucket || !accessKey || !secretKey || !/^https:\/\/[^/]+$/i.test(endpoint)) return null;
  return { endpoint, bucket, accessKey, secretKey, region: env("MINIO_REGION")?.trim() || "us-east-1" };
}

/** A stored path is only accepted when it is a plain relative path (no "..", no control characters). */
export function isSafeKey(key: unknown): key is string {
  return typeof key === "string" && key.length > 0 && key.length <= 600 && !key.startsWith("/") &&
    // deno-lint-ignore no-control-regex
    !/[\u0000-\u001f\\]/.test(key) && !key.split("/").some((part) => part === ".." || part === "." || part === "");
}

/**
 * Evolution announces a stored file by a temporary address. Only the path inside our bucket is kept,
 * so viewing never depends on that address (which expires and may point to an internal host).
 */
export function objectKeyFromUrl(url: unknown, bucket: string): string | null {
  if (typeof url !== "string" || !url) return null;
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  let path: string;
  try { path = decodeURIComponent(parsed.pathname).replace(/^\/+/, ""); } catch { return null; }
  if (path.startsWith(`${bucket}/`)) path = path.slice(bucket.length + 1);
  else if (!parsed.hostname.startsWith(`${bucket}.`)) return null;
  return isSafeKey(path) ? path : null;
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
  return isSafeKey(key) && key.startsWith(`${UPLOAD_PREFIX}/${conversationId}/`);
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

/**
 * Temporary address (AWS Signature V4, path style) for one file and one method.
 * Signing is local arithmetic: no request leaves the server.
 */
export async function presignUrl(
  config: MediaConfig,
  options: { key: string; method: "GET" | "PUT" | "HEAD"; expires: number; downloadName?: string | null; now?: Date },
): Promise<string> {
  const host = new URL(config.endpoint).host;
  const stamp = (options.now ?? new Date()).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = stamp.slice(0, 8);
  const scope = `${day}/${config.region}/s3/aws4_request`;
  const params: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKey}/${scope}`,
    "X-Amz-Date": stamp,
    "X-Amz-Expires": String(options.expires),
    "X-Amz-SignedHeaders": "host",
  };
  if (options.downloadName) params["response-content-disposition"] = `attachment; filename="${safeFileName(options.downloadName)}"`;
  const query = Object.keys(params).sort().map((k) => `${rfc3986(k)}=${rfc3986(params[k])}`).join("&");
  const path = `/${rfc3986(config.bucket)}/${options.key.split("/").map(rfc3986).join("/")}`;
  const canonical = [options.method, path, query, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, hex(await crypto.subtle.digest("SHA-256", encoder.encode(canonical)))].join("\n");
  let key = await hmac(encoder.encode(`AWS4${config.secretKey}`).buffer as ArrayBuffer, day);
  for (const part of [config.region, "s3", "aws4_request"]) key = await hmac(key, part);
  return `${config.endpoint}${path}?${query}&X-Amz-Signature=${hex(await hmac(key, toSign))}`;
}
