import { z } from "npm:zod@3.25.76";
import { normalizeSignature, outgoingText } from "../_shared/ariiatalkSignature.ts";
import { MESSAGE_PAGE, canRetryMessage, pageWithCursor, sentAttachmentLabel, sentConversationUpdate } from "../_shared/ariiatalkLifecycle.ts";
import { SEND_EXPIRES_S, UPLOAD_EXPIRES_S, evolutionMediaRequest, isSafeKey, isUploadKeyOf, mediaKind, presignUrl, safeFileName, uploadKey, uploadProblem } from "../_shared/ariiatalkMedia.ts";
import { buildQuoted, quoteSnapshot } from "../_shared/ariiatalkMessageActions.ts";
import { sendFailureCode } from "../_shared/ariiatalkEvolution.ts";
import { json, zUuid, logFailure, logEvent, evolutionConfig, mediaConfig, withMediaUrl, type Db } from "../_shared/ariiatalkCore.ts";
import { annotateMessage, editMessage } from "./messageActions.ts";

const SCOPE = "ariiatalk-mensagens";
// Only the fields the chat renders: no raw provider payloads.
const FIELDS = "id, conversa_id, evolution_message_id, direcao, tipo, conteudo, anexo_tipo, anexo_nome, anexo_mime, anexo_tamanho, anexo_chave, status, tentativas, erro_codigo, enviado_por, autor_nome, remetente_nome, remetente_jid, resposta_mensagem_id, resposta_snapshot, editada_em, enviada_em, criado_em";
export type Caller = { id: number; nome?: string | null };

const zCursor = z.object({ em: z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v))), id: zUuid });

async function withAnnotations(db: Db, messages: any[]) {
  if (!messages.length) return messages;
  const { data, error } = await db.from("ariiatalk_mensagem_anotacoes")
    .select("mensagem_id, usuario_id, sinalizada, nota, marcacao, usuarios(nome)").in("mensagem_id", messages.map((m) => m.id));
  if (error) throw error;
  return messages.map((m) => ({ ...m, anotacoes: (data ?? []).filter((a) => a.mensagem_id === m.id) }));
}

/** Sends one stored outgoing message through Evolution and records the result on the same row. */
async function deliver(db: Db, caller: Caller, message: any) {
  const { data: conversation, error: conversationError } = await db.from("ariiatalk_conversas")
    .select("id, remote_jid, status, responsavel_id, primeira_resposta_em, ariiatalk_instancias(evolution_instance_name, status)")
    .eq("id", message.conversa_id).maybeSingle();
  if (conversationError || !conversation) return json({ error: "conversation_not_found" }, 404);
  const instanceData = conversation.ariiatalk_instancias as any;
  const instanceRow = Array.isArray(instanceData) ? instanceData[0] : instanceData;
  const instanceName = instanceRow?.evolution_instance_name;
  const evo = evolutionConfig();

  const fail = async (rawCode: string, status: number) => {
    const code = sendFailureCode(rawCode, instanceRow?.status);
    const failed = { status: "erro", erro_codigo: code, tentativas: message.tentativas + 1, enviada_em: null };
    // Only a send still waiting becomes a failure: if WhatsApp already confirmed it, it stays sent.
    const { data: marked } = await db.from("ariiatalk_mensagens").update(failed).eq("id", message.id).eq("status", "pendente").select("id");
    if (!marked?.length) {
      const { data: current } = await db.from("ariiatalk_mensagens").select(FIELDS).eq("id", message.id).maybeSingle();
      if (current && current.status !== "erro" && current.status !== "pendente") return json({ success: true, message: await withMediaUrl({ ...message, ...current }) });
    }
    logFailure(SCOPE, code, { ref: message.id });
    return json({ error: code, message: await withMediaUrl({ ...message, ...failed }) }, status);
  };
  if (!instanceName) return await fail("conversation_instance_not_found", 404);
  if (!evo) return await fail("evolution_secrets_not_configured", 503);

  let quoted;
  if (message.resposta_mensagem_id) {
    const { data: target } = await db.from("ariiatalk_mensagens")
      .select("id, conversa_id, evolution_message_id, direcao, tipo, conteudo, texto_whatsapp, enviado_por, status")
      .eq("id", message.resposta_mensagem_id).eq("conversa_id", conversation.id).maybeSingle();
    if (target?.evolution_message_id) quoted = buildQuoted(target, conversation.id, conversation.remote_jid);
  }

  const number = String(conversation.remote_jid).replace(/@s\.whatsapp\.net$/i, "");
  let request: { path: string; body: Record<string, unknown> } = {
    path: "sendText", body: { number, text: message.texto_whatsapp, ...(quoted ? { quoted } : {}) },
  };
  if (message.anexo_chave) {
    // Evolution fetches the file straight from MinIO with a temporary address: the file never passes through here.
    const media = mediaConfig();
    if (!media || !isSafeKey(message.anexo_chave)) return await fail("media_not_configured", 503);
    const url = await presignUrl(media, { key: message.anexo_chave, method: "GET", expires: SEND_EXPIRES_S });
    request = evolutionMediaRequest({ number, url, mime: message.anexo_mime, name: message.anexo_nome, caption: message.texto_whatsapp, quoted });
  }

  let evoData: Record<string, any> = {};
  try {
    const response = await fetch(`${evo.apiUrl}/message/${request.path}/${encodeURIComponent(instanceName)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: evo.apiKey },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(message.anexo_chave ? 45000 : 20000),
    });
    if (!response.ok) return await fail(`evolution_send_failed_${response.status}`, 502);
    evoData = await response.json().catch(() => ({}));
  } catch {
    return await fail("evolution_request_failed", 502);
  }

  const key = evoData?.key ?? evoData?.data?.key ?? evoData?.message?.key ?? null;
  const sentAt = new Date().toISOString();
  const meta = { enviada_em: sentAt, erro_codigo: null, tentativas: message.tentativas + 1 };
  const provider = key?.id ? { evolution_message_id: key.id, evolution_key: key } : {};
  // The webhook may already have confirmed (or even delivered) this message: status never goes backwards.
  let { data: marked, error: updateError } = await db.from("ariiatalk_mensagens")
    .update({ ...meta, ...provider, status: "enviada" }).eq("id", message.id).in("status", ["pendente", "erro"]).select("id, status");
  if (updateError?.code === "23505") {
    ({ data: marked, error: updateError } = await db.from("ariiatalk_mensagens")
      .update({ ...meta, status: "enviada" }).eq("id", message.id).in("status", ["pendente", "erro"]).select("id, status"));
  }
  if (updateError) logFailure(SCOPE, "sent_message_update_failed", updateError);
  let finalStatus = "enviada";
  if (!updateError && !marked?.length) {
    const { data: current } = await db.from("ariiatalk_mensagens").update({ tentativas: meta.tentativas, erro_codigo: null }).eq("id", message.id).select("status").maybeSingle();
    finalStatus = current?.status ?? "enviada";
  }
  const sent = { ...meta, status: finalStatus };

  const update = sentConversationUpdate(conversation, message.conteudo ?? sentAttachmentLabel(message.anexo_tipo, message.anexo_nome), sentAt, caller.id);
  const { error: conversationUpdateError } = await db.from("ariiatalk_conversas").update(update).eq("id", conversation.id);
  if (conversationUpdateError) logFailure(SCOPE, "conversation_update_failed", conversationUpdateError);
  if ("status" in update && conversation.status !== update.status) await logEvent(db, conversation.id, "status", caller.id, { de: conversation.status, para: update.status });
  if ("responsavel_id" in update) await logEvent(db, conversation.id, "responsavel", caller.id, { de: null, para: caller.id, para_nome: caller.nome ?? null });
  await db.from("ariiatalk_leituras").upsert({ conversa_id: conversation.id, usuario_id: caller.id, lido_em: sentAt }, { onConflict: "conversa_id,usuario_id" });

  return json({ success: true, message: await withMediaUrl({ ...message, ...sent, evolution_message_id: key?.id ?? message.evolution_message_id ?? null }) });
}

/** Every action of the function, after the caller was checked. The database client is passed in so the rules can be tested. */
export async function handleMessages(db: Db, caller: Caller, body: any): Promise<Response> {
  const action = String(body?.action ?? "");

  if (action === "annotate" || action === "edit") {
    const result = action === "annotate" ? await annotateMessage(db, body, caller.id) : await editMessage(db, body, caller.id);
    return json(result.data, result.status);
  }

  if (action === "get_signature") {
    const { data, error } = await db.from("ariiatalk_assinaturas").select("assinatura").eq("usuario_id", caller.id).maybeSingle();
    if (error) return json({ error: "signature_query_failed" }, 500);
    return json({ assinatura: data?.assinatura ?? "" });
  }
  if (action === "save_signature") {
    let signature: string;
    try { signature = normalizeSignature(body.assinatura); }
    catch { return json({ error: "invalid_signature" }, 400); }
    const { error } = await db.from("ariiatalk_assinaturas").upsert({ usuario_id: caller.id, assinatura: signature });
    if (error) return json({ error: "signature_save_failed" }, 500);
    return json({ assinatura: signature });
  }

  // 40 messages per page, newest first; older pages on demand with a cursor.
  if (action === "history") {
    const parsed = z.object({ conversa_id: zUuid, cursor: zCursor.nullish() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { conversa_id, cursor } = parsed.data;
    let query = db.from("ariiatalk_mensagens").select(FIELDS).eq("conversa_id", conversa_id);
    if (cursor) query = query.or(`criado_em.lt."${cursor.em}",and(criado_em.eq."${cursor.em}",id.lt.${cursor.id})`);
    const { data, error } = await query.order("criado_em", { ascending: false }).order("id", { ascending: false }).limit(MESSAGE_PAGE + 1);
    if (error) { logFailure(SCOPE, "message_history_query_failed", error); return json({ error: "message_history_query_failed" }, 500); }
    const page = pageWithCursor(data ?? [], MESSAGE_PAGE, (m: any) => ({ em: m.criado_em, id: m.id }));

    let eventos: unknown[] = [];
    if (!cursor) {
      const [{ data: events }, { error: readError }] = await Promise.all([
        db.from("ariiatalk_eventos").select("id, tipo, dados, criado_em, usuario_id, usuarios(nome)")
          .eq("conversa_id", conversa_id).order("criado_em", { ascending: false }).limit(50),
        // Opening the conversation marks it read for this attendant only (favourite is kept).
        db.from("ariiatalk_leituras").upsert({ conversa_id, usuario_id: caller.id, lido_em: new Date().toISOString() }, { onConflict: "conversa_id,usuario_id" }),
      ]);
      if (readError?.code === "23503") return json({ error: "conversation_not_found" }, 404);
      eventos = (events ?? []).reverse();
    }
    // Files get a temporary address straight to MinIO, signed here without any request.
    const media = mediaConfig();
    const rows = await Promise.all(page.rows.reverse().map((m: any) => withMediaUrl(m, media)));
    return json({ messages: await withAnnotations(db, rows), next_cursor: page.next_cursor, eventos });
  }

  // Internal note: stays in Ariia, never reaches WhatsApp and does not change the list preview.
  if (action === "note") {
    const parsed = z.object({ conversa_id: zUuid, texto: z.string().trim().min(1).max(4000) }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_note" }, 400);
    const { data: conversation } = await db.from("ariiatalk_conversas").select("id, instancia_id").eq("id", parsed.data.conversa_id).maybeSingle();
    if (!conversation) return json({ error: "conversation_not_found" }, 404);
    const { data, error } = await db.from("ariiatalk_mensagens").insert({
      conversa_id: conversation.id, instancia_id: conversation.instancia_id, direcao: "interna", tipo: "nota",
      conteudo: parsed.data.texto, status: "enviada", enviado_por: caller.id, autor_nome: caller.nome ?? null,
    }).select(FIELDS).single();
    if (error) { logFailure(SCOPE, "note_save_failed", error); return json({ error: "note_save_failed" }, 500); }
    return json({ success: true, message: { ...(await withMediaUrl(data)), anotacoes: [] } });
  }

  if (action === "retry") {
    const parsed = z.object({ conversa_id: zUuid, mensagem_id: zUuid }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { data: message } = await db.from("ariiatalk_mensagens").select(`${FIELDS}, texto_whatsapp`)
      .eq("id", parsed.data.mensagem_id).eq("conversa_id", parsed.data.conversa_id).maybeSingle();
    if (!message) return json({ error: "message_not_found" }, 404);
    if (!canRetryMessage(message)) return json({ error: "retry_not_allowed" }, 409);
    // Claims the row so two clicks cannot send the same message twice.
    // The attempt start is stamped so an interrupted send can be told apart from one in progress.
    let claim = db.from("ariiatalk_mensagens").update({ status: "pendente", enviada_em: new Date().toISOString() })
      .eq("id", message.id).eq("status", message.status).eq("tentativas", message.tentativas);
    claim = message.enviada_em ? claim.eq("enviada_em", message.enviada_em) : claim.is("enviada_em", null);
    const { data: claimed } = await claim.select("id");
    if (!claimed?.length) return json({ error: "retry_not_allowed" }, 409);
    return await deliver(db, caller, message);
  }

  // A fresh temporary address for one stored file (the one sent with the history expires after a while).
  if (action === "media_url") {
    const parsed = z.object({ conversa_id: zUuid, mensagem_id: zUuid }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const media = mediaConfig();
    if (!media) return json({ error: "media_not_configured" }, 503);
    const { data: message } = await db.from("ariiatalk_mensagens").select("id, anexo_tipo, anexo_nome, anexo_mime, anexo_chave")
      .eq("id", parsed.data.mensagem_id).eq("conversa_id", parsed.data.conversa_id).maybeSingle();
    if (!message?.anexo_chave) return json({ error: "media_not_found" }, 404);
    return json({ url: (await withMediaUrl(message, media)).anexo_url });
  }

  // Where the browser uploads a file to be sent: directly to MinIO, inside this conversation's folder.
  if (action === "upload_url") {
    const parsed = z.object({ conversa_id: zUuid, nome: z.string().trim().min(1).max(200), mime: z.string().trim().max(100), tamanho: z.number() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_file" }, 400);
    const problem = uploadProblem(parsed.data.tamanho, parsed.data.mime);
    if (problem) return json({ error: problem }, 400);
    const media = mediaConfig();
    if (!media) return json({ error: "media_not_configured" }, 503);
    const { data: conversation } = await db.from("ariiatalk_conversas").select("id").eq("id", parsed.data.conversa_id).maybeSingle();
    if (!conversation) return json({ error: "conversation_not_found" }, 404);
    const chave = uploadKey(conversation.id, crypto.randomUUID(), parsed.data.nome);
    return json({ chave, url: await presignUrl(media, { key: chave, method: "PUT", expires: UPLOAD_EXPIRES_S }) });
  }

  if (action !== "send") return json({ error: "unknown_action" }, 400);

  const zFile = z.object({ chave: z.string().max(600), nome: z.string().trim().min(1).max(200), mime: z.string().trim().max(100) });
  const parsed = z.object({ conversa_id: zUuid, texto: z.string().trim().max(4000).default(""), resposta_mensagem_id: zUuid.nullish(), anexo: zFile.nullish() })
    .refine((v) => v.texto.length > 0 || !!v.anexo).safeParse(body);
  if (!parsed.success) return json({ error: "invalid_message" }, 400);
  const { conversa_id, texto, resposta_mensagem_id, anexo } = parsed.data;

  // The file must already be in MinIO, in this conversation's folder, within the size limit.
  // Asking MinIO for its size is a tiny request: the file itself is not transferred.
  let file: { anexo_chave: string; anexo_nome: string; anexo_mime: string; anexo_tipo: string; anexo_tamanho: number } | null = null;
  if (anexo) {
    const media = mediaConfig();
    if (!media) return json({ error: "media_not_configured" }, 503);
    if (!isUploadKeyOf(anexo.chave, conversa_id)) return json({ error: "invalid_file" }, 400);
    let size = NaN;
    try {
      const head = await fetch(await presignUrl(media, { key: anexo.chave, method: "HEAD", expires: 60 }), { method: "HEAD", signal: AbortSignal.timeout(8000) });
      if (head.status === 404) return json({ error: "file_not_uploaded" }, 400);
      if (!head.ok) { logFailure(SCOPE, `media_check_failed_${head.status}`); return json({ error: "media_unreachable" }, 502); }
      size = Number(head.headers.get("content-length"));
    } catch {
      logFailure(SCOPE, "media_unreachable");
      return json({ error: "media_unreachable" }, 502);
    }
    const problem = uploadProblem(size, anexo.mime);
    if (problem) return json({ error: problem }, 400);
    file = { anexo_chave: anexo.chave, anexo_nome: safeFileName(anexo.nome), anexo_mime: anexo.mime, anexo_tipo: mediaKind(anexo.mime), anexo_tamanho: size };
  }

  const { data: conversation, error: conversationError } = await db.from("ariiatalk_conversas")
    .select("id, instancia_id").eq("id", conversa_id).maybeSingle();
  if (conversationError) { logFailure(SCOPE, "conversation_query_failed", conversationError); return json({ error: "conversation_query_failed" }, 500); }
  if (!conversation) return json({ error: "conversation_not_found" }, 404);

  const { data: signatureData, error: signatureError } = await db.from("ariiatalk_assinaturas").select("assinatura").eq("usuario_id", caller.id).maybeSingle();
  if (signatureError) return json({ error: "signature_query_failed" }, 500);
  const signature = signatureData?.assinatura ?? "";

  let snapshot = null;
  if (resposta_mensagem_id) {
    const { data: target, error: replyError } = await db.from("ariiatalk_mensagens")
      .select("id, conversa_id, evolution_message_id, direcao, tipo, conteudo, enviado_por, autor_nome, status")
      .eq("id", resposta_mensagem_id).eq("conversa_id", conversation.id).maybeSingle();
    if (replyError) return json({ error: "reply_query_failed" }, 500);
    if (!target?.evolution_message_id) return json({ error: "invalid_reply_target" }, 400);
    snapshot = quoteSnapshot(target);
  }

  // Clean text is stored apart from the signed text that goes to WhatsApp.
  const { data: pending, error: pendingError } = await db.from("ariiatalk_mensagens").insert({
    conversa_id: conversation.id, instancia_id: conversation.instancia_id, direcao: "saida", tipo: file ? "anexo" : "texto",
    // A file without caption carries no text at all (and no signature on its own).
    conteudo: texto || null, texto_whatsapp: texto ? outgoingText(texto, signature) : null, assinatura: signature, status: "pendente",
    ...(file ?? {}),
    enviado_por: caller.id, autor_nome: caller.nome ?? null,
    resposta_mensagem_id: resposta_mensagem_id ?? null, resposta_snapshot: snapshot,
  }).select(`${FIELDS}, texto_whatsapp`).single();
  if (pendingError || !pending) { logFailure(SCOPE, "message_save_failed", pendingError); return json({ error: "message_save_failed" }, 500); }

  return await deliver(db, caller, pending);
}
