import { supabase } from '@/integrations/supabase/client';
import { talk, TalkError } from './api';
import { ATTACHMENTS_BUCKET, MAX_UPLOAD_BYTES } from '../../../supabase/functions/_shared/ariiatalkMedia';
export { MAX_UPLOAD_BYTES };
export function fileSizeLabel(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
/** Generate a light JPEG locally before upload; originals remain untouched. */
async function thumbnail(file: File): Promise<Blob | null> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return null;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.65));
  } catch { return null; } finally { bitmap?.close(); }
}
type Upload = { chave: string; token: string };
/** Browser uploads directly to the private bucket using a one-path upload token, never an admin key. */
export async function uploadAttachment(conversationId: string, file: File): Promise<{ chave: string; nome: string; mime: string; miniatura: boolean }> {
  if (file.size > MAX_UPLOAD_BYTES) throw new TalkError('file_too_large');
  const mime = file.type || 'application/octet-stream';
  const preview = await thumbnail(file);
  const target = await talk<Upload & { miniatura: Upload | null }>('mensagens', {
    action: 'upload_url', conversa_id: conversationId, nome: file.name, mime, tamanho: file.size, miniatura: !!preview,
  });
  const storage = supabase.storage.from(ATTACHMENTS_BUCKET);
  const { error } = await storage.uploadToSignedUrl(target.chave, target.token, file, { contentType: mime, cacheControl: '31536000' });
  if (error) throw new TalkError('upload_failed');
  let miniatura = false;
  if (preview && target.miniatura) {
    const result = await storage.uploadToSignedUrl(target.miniatura.chave, target.miniatura.token, preview, { contentType: 'image/jpeg', cacheControl: '31536000' });
    miniatura = !result.error;
  }
  return { chave: target.chave, nome: file.name, mime, miniatura };
}
