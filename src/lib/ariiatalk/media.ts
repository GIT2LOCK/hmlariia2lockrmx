import { talk, TalkError } from "./api";
import { MAX_UPLOAD_BYTES } from "../../../supabase/functions/_shared/ariiatalkMedia";

export { MAX_UPLOAD_BYTES };

export function fileSizeLabel(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/**
 * Uploads a file straight to the server's MinIO with a temporary address and returns what the
 * message needs. The file never passes through Supabase.
 */
export async function uploadAttachment(conversationId: string, file: File): Promise<{ chave: string; nome: string; mime: string }> {
  if (file.size > MAX_UPLOAD_BYTES) throw new TalkError("file_too_large");
  const mime = file.type || "application/octet-stream";
  const target = await talk<{ chave: string; url: string }>("mensagens", { action: "upload_url", conversa_id: conversationId, nome: file.name, mime, tamanho: file.size });
  let response: Response;
  try {
    response = await fetch(target.url, { method: "PUT", body: file, headers: { "Content-Type": mime } });
  } catch {
    throw new TalkError("upload_failed");
  }
  if (!response.ok) throw new TalkError("upload_failed");
  return { chave: target.chave, nome: file.name, mime };
}
