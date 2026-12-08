// Storing and handing out WhatsApp files in the private Storage bucket. The database client is passed in
// so the rules run in tests against the in-memory database. Nothing here logs file content.
// deno-lint-ignore-file no-explicit-any
import { evolutionRequest, logFailure, type Db } from "./ariiatalkCore.ts";
import { ATTACHMENTS_BUCKET, MAX_UPLOAD_BYTES, base64ToBytes, hexOf, importClaimable, isSafeKey, receivedKey } from "./ariiatalkMedia.ts";

const SCOPE = "ariiatalk-anexos";
// Files never change once stored, so every copy downloaded may be kept for a year.
const CACHE_SECONDS = "31536000";

const bucket = (db: Db) => (db as any).storage.from(ATTACHMENTS_BUCKET);
const alreadyStored = (error: any) => String(error?.statusCode ?? error?.status ?? "") === "409" || /exists|duplicate/i.test(String(error?.message ?? ""));

/** Stores a file once: a path that already exists is left as it is. */
export async function storeOnce(db: Db, key: string, bytes: Uint8Array, mime: string): Promise<boolean> {
  if (!isSafeKey(key)) return false;
  const { error } = await bucket(db).upload(key, bytes, { contentType: mime, cacheControl: CACHE_SECONDS, upsert: false });
  if (error && !alreadyStored(error)) { logFailure(SCOPE, "storage_upload_failed", { message: error.message }); return false; }
  return true;
}

export async function signedUrl(db: Db, key: string, seconds: number): Promise<string | null> {
  if (!isSafeKey(key)) return null;
  const { data, error } = await bucket(db).createSignedUrl(key, seconds);
  if (error || !data?.signedUrl) { logFailure(SCOPE, "storage_sign_failed", { message: error?.message }); return null; }
  return data.signedUrl;
}

/** One request for the addresses of many small previews. */
export async function signedUrls(db: Db, keys: string[], seconds: number): Promise<Record<string, string>> {
  const safe = keys.filter(isSafeKey);
  if (!safe.length) return {};
  const { data, error } = await bucket(db).createSignedUrls(safe, seconds);
  if (error) { logFailure(SCOPE, "storage_sign_failed", { message: error.message }); return {}; }
  return Object.fromEntries((data ?? []).filter((d: any) => d?.signedUrl && d?.path).map((d: any) => [d.path, d.signedUrl]));
}

export async function signedUpload(db: Db, key: string): Promise<{ chave: string; token: string } | null> {
  const { data, error } = await bucket(db).createSignedUploadUrl(key);
  if (error || !data?.token) { logFailure(SCOPE, "storage_upload_sign_failed", { message: error?.message }); return null; }
  return { chave: key, token: data.token };
}

/** Size of a stored file, asked to Storage without transferring it. `null` = not there; `undefined` = Storage did not answer. */
export async function storedSize(db: Db, key: string): Promise<number | null | undefined> {
  const cut = key.lastIndexOf("/");
  const { data, error } = await bucket(db).list(key.slice(0, cut), { search: key.slice(cut + 1), limit: 10 });
  if (error) { logFailure(SCOPE, "storage_check_failed", { message: error.message }); return undefined; }
  const found = (data ?? []).find((f: any) => f?.name === key.slice(cut + 1));
  return found ? Number(found.metadata?.size ?? NaN) : null;
}

export type ImportResult = "guardado" | "grande" | "falha" | "ocupado";

/**
 * Brings one received file from WhatsApp into Storage, once. The row is claimed first, so two requests
 * (the arrival and an attendant's click) never fetch the same file twice. A content already stored for
 * another message is reused without fetching anything.
 */
export async function importAttachment(db: Db, messageId: string, instanceName: string | null | undefined): Promise<ImportResult> {
  const { data: row } = await db.from("ariiatalk_mensagens")
    .select("id, evolution_key, anexo_tipo, anexo_mime, anexo_tamanho, anexo_chave, anexo_hash, anexo_estado, anexo_estado_em").eq("id", messageId).maybeSingle();
  if (!row?.anexo_tipo) return "falha";
  if (row.anexo_estado === "guardado" && row.anexo_chave) return "guardado";
  if (row.anexo_estado === "grande") return "grande";
  if (!importClaimable(row)) return "ocupado";

  const { data: claimed, error: claimError } = await db.rpc("fn_ariiatalk_claim_attachment", { _id: row.id });
  if (claimError) { logFailure(SCOPE, "attachment_claim_failed", claimError); return "falha"; }
  if (!claimed) return "ocupado";

  const finish = async (state: ImportResult, extra: Record<string, unknown> = {}) => {
    const { error } = await db.from("ariiatalk_mensagens").update({ anexo_estado: state, anexo_estado_em: new Date().toISOString(), ...extra })
      .eq("id", row.id).eq("anexo_estado", "importando");
    if (error) { logFailure(SCOPE, "attachment_state_update_failed", error); return "falha" as const; }
    return state;
  };

  try {
    if (Number(row.anexo_tamanho) > MAX_UPLOAD_BYTES) return await finish("grande");

    if (row.anexo_hash) {
      const { data: same } = await db.from("ariiatalk_mensagens").select("anexo_chave")
        .eq("anexo_hash", row.anexo_hash).not("anexo_chave", "is", null).limit(1);
      if (same?.[0]?.anexo_chave) return await finish("guardado", { anexo_chave: same[0].anexo_chave });
    }

    if (!instanceName || !row.evolution_key) return await finish("falha");
    const answer = await evolutionRequest(`/chat/getBase64FromMediaMessage/${encodeURIComponent(instanceName)}`, "POST", { message: { key: row.evolution_key }, convertToMp4: false }, 60000);
    const encoded = answer.data?.base64 ?? answer.data?.data?.base64;
    if (!answer.ok || typeof encoded !== "string" || !encoded) {
      logFailure(SCOPE, `media_fetch_failed_${answer.status}`, { ref: row.id });
      return await finish("falha");
    }
    // Bound allocation even when Evolution did not supply a file size in the webhook.
    if (encoded.length > Math.ceil(MAX_UPLOAD_BYTES / 3) * 4 + 256) return await finish("grande");
    const bytes = base64ToBytes(encoded);
    if (!bytes?.length) { logFailure(SCOPE, "media_decode_failed", { ref: row.id }); return await finish("falha"); }
    if (bytes.length > MAX_UPLOAD_BYTES) return await finish("grande", { anexo_tamanho: bytes.length });

    const hash = row.anexo_hash ?? hexOf(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer)));
    const key = receivedKey(hash);
    const mime = row.anexo_mime ?? (typeof answer.data?.mimetype === "string" ? answer.data.mimetype.slice(0, 100) : "application/octet-stream");
    if (!(await storeOnce(db, key, bytes, mime))) return await finish("falha");
    return await finish("guardado", { anexo_chave: key, anexo_hash: hash, anexo_tamanho: bytes.length, anexo_mime: mime });
  } catch (error) {
    logFailure(SCOPE, "attachment_import_failed", { message: (error as Error)?.message, ref: row.id });
    return await finish("falha");
  }
}
