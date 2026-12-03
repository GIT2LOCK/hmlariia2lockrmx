import { matchesOutboundEcho } from "../_shared/ariiatalkSignature.ts";
import { quotedContext, editedContent, cleanEditedText } from "../_shared/ariiatalkWebhookActions.ts";
import { attachmentLabel, incomingConversationUpdate } from "../_shared/ariiatalkLifecycle.ts";
import { connectionStatus, deliveryStatusChange, parseMessage } from "../_shared/ariiatalkWebhookParse.ts";
import { json, logFailure, logEvent, evolutionConfig, type Db } from "../_shared/ariiatalkCore.ts";
import { receivedInfo, receivedThumbKey } from "../_shared/ariiatalkMedia.ts";
import { importAttachment, storeOnce } from "../_shared/ariiatalkMediaStore.ts";
import { WEBHOOK_TOKEN_HEADER, phoneFromJid, resolveRemoteJid, safeEqual } from "../_shared/ariiatalkEvolution.ts";
import { createTtlCache } from "../_shared/ariiatalkSync.ts";

const SCOPE = "ariiatalk-webhook";
// Every delivery names its number: a known one is remembered for a minute instead of queried each time.
// Unknown names are never remembered, so a number just registered starts receiving at once.
const knownInstances = createTtlCache<{ id: string; equipe_id: number | null }>(60_000);

function textValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getItems(data: any): any[] {
  if (Array.isArray(data)) return data;
  return data && typeof data === "object" ? [data] : [];
}

function messageDate(item: Record<string, any>): string {
  const timestamp = Number(item.messageTimestamp);
  return Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp * 1000).toISOString() : new Date().toISOString();
}

async function groupSubject(instanceName: string, groupJid: string): Promise<string | null> {
  const evo = evolutionConfig();
  if (!evo) return null;
  try {
    const res = await fetch(`${evo.apiUrl}/group/findGroupInfos/${encodeURIComponent(instanceName)}?groupJid=${encodeURIComponent(groupJid)}`, { headers: { apikey: evo.apiKey }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = await res.json();
    const subject = String((Array.isArray(data) ? data[0] : data)?.subject ?? "").trim();
    return subject ? subject.slice(0, 120) : null;
  } catch {
    return null;
  }
}

/** One webhook delivery from Evolution. The database client is passed in so the rules can be tested without a real database. */
/** `defer` receives the file storing that may finish after the answer; without it the answer waits for it. */
export async function handleWebhook(req: Request, db: Db, defer?: (work: Promise<unknown>) => void): Promise<Response> {
  const background: Promise<unknown>[] = [];
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // Called by Evolution, not by a signed-in user: the shared secret is the caller check.
  const expectedToken = Deno.env.get("ARIIATALK_WEBHOOK_SECRET");
  const suppliedToken = req.headers.get(WEBHOOK_TOKEN_HEADER) ?? new URL(req.url).searchParams.get("token");
  if (!safeEqual(suppliedToken, expectedToken)) return json({ error: "unauthorized" }, 401);

  try {
    const body = await req.json();
    const event = String(body.event ?? body.type ?? "").trim().toUpperCase().replace(/[.-]/g, "_");
    const instanceName = textValue(body.instance);
    if (!instanceName) return json({ error: "missing_instance" }, 400);

    let instance = knownInstances.get(instanceName);
    if (!instance) {
      const { data, error: instanceError } = await db.from("ariiatalk_instancias")
        .select("id, equipe_id").eq("evolution_instance_name", instanceName).maybeSingle();
      if (instanceError) { logFailure(SCOPE, "instance_lookup_failed", instanceError); return json({ error: "instance_lookup_failed" }, 500); }
      // A number Ariia does not manage: answering 2xx stops Evolution from resending it.
      if (!data) return json({ received: true, ignored: true });
      instance = data as { id: string; equipe_id: number | null };
      knownInstances.set(instanceName, instance);
    }

    if (event === "CONNECTION_UPDATE") {
      const status = connectionStatus(body.data?.state ?? body.data?.instance?.state);
      if (status) {
        const now = new Date().toISOString();
        const phone = status === "connected" ? phoneFromJid(body.data?.wuid ?? body.data?.ownerJid ?? body.sender) : null;
        const { error } = await db.from("ariiatalk_instancias").update({ status, ultima_sincronizacao_em: now, ...(phone ? { telefone: phone } : {}) }).eq("id", instance.id);
        if (error) { logFailure(SCOPE, "instance_status_update_failed", error); return json({ error: "instance_status_update_failed" }, 500); }
      }
      return json({ received: true });
    }

    if (event === "MESSAGES_UPDATE") {
      for (const item of getItems(body.data)) {
        const messageId = textValue(item?.key?.id ?? item?.keyId ?? item?.id);
        const change = deliveryStatusChange(item?.update?.status ?? item?.status);
        if (!messageId || !change) continue;
        const { error } = await db.from("ariiatalk_mensagens").update({ status: change.status, ...(change.status === "erro" ? { erro_codigo: "whatsapp_delivery_failed" } : {}) })
          .eq("instancia_id", instance.id).eq("evolution_message_id", messageId).eq("direcao", "saida").in("status", change.from);
        if (error) { logFailure(SCOPE, "message_status_update_failed", error); return json({ error: "message_status_update_failed" }, 500); }
      }
      return json({ received: true });
    }

    if (!["MESSAGES_UPSERT", "SEND_MESSAGE"].includes(event)) return json({ received: true, ignored: true });

    let processed = 0;
    let ignored = 0;

    for (const item of getItems(body.data)) {
      const key = item?.key ?? item?.data?.key ?? {};
      const remoteJid = resolveRemoteJid(key, item);
      if (!remoteJid || remoteJid === "status@broadcast") { ignored++; continue; }
      const messageId = textValue(key.id ?? item?.messageId);

      const { data: conversation, error: lookupError } = await db.from("ariiatalk_conversas")
        .select("id, status, nome_contato, contato_id").eq("instancia_id", instance.id).eq("remote_jid", remoteJid).maybeSingle();
      if (lookupError) { logFailure(SCOPE, "conversation_lookup_failed", lookupError); return json({ error: "conversation_lookup_failed" }, 500); }

      // Edits made on WhatsApp update the stored message; they are not new messages.
      const edit = editedContent(item?.message);
      if (edit) {
        if (conversation) {
          const { data: original } = await db.from("ariiatalk_mensagens").select("id, assinatura")
            .eq("conversa_id", conversation.id).eq("evolution_message_id", edit.evolutionId).maybeSingle();
          if (original) {
            const { error } = await db.from("ariiatalk_mensagens")
              .update({ conteudo: cleanEditedText(edit.text, original.assinatura), texto_whatsapp: edit.text, editada_em: new Date().toISOString() }).eq("id", original.id);
            if (error) { logFailure(SCOPE, "message_edit_update_failed", error); return json({ error: "message_edit_update_failed" }, 500); }
          }
        }
        processed++;
        continue;
      }

      const parsed = parseMessage(item?.message);
      if (!parsed) { ignored++; continue; }

      // Repeated deliveries of the same event are ignored by the provider id.
      if (messageId) {
        const { data: existing, error } = await db.from("ariiatalk_mensagens").select("id")
          .eq("instancia_id", instance.id).eq("evolution_message_id", messageId).maybeSingle();
        if (error) { logFailure(SCOPE, "message_lookup_failed", error); return json({ error: "message_lookup_failed" }, 500); }
        if (existing) { ignored++; continue; }
      }

      const fromMe = key.fromMe === true;
      const direction = fromMe ? "saida" : "entrada";
      const isGroup = remoteJid.endsWith("@g.us");
      const participantJid = isGroup ? textValue(key.participant ?? item?.participant) : null;
      const senderName = textValue(item.pushName) ?? (participantJid ? participantJid.split("@")[0] : null);
      const fallbackName = remoteJid.split("@")[0];
      const date = messageDate(item);
      const body_ = parsed.conteudo ?? attachmentLabel(parsed.anexo?.tipo, parsed.anexo?.nome);
      const preview = (isGroup && !fromMe && senderName ? `${senderName}: ${body_}` : body_).slice(0, 300);

      // The echo of a message sent from Ariia attaches to its pending row, keeping clean text and author.
      if (fromMe && conversation && messageId && parsed.tipo === "texto") {
        const { data: pending, error: pendingError } = await db.from("ariiatalk_mensagens")
          .select("id, texto_whatsapp, direcao, enviado_por")
          .eq("conversa_id", conversation.id).eq("direcao", "saida").not("enviado_por", "is", null)
          .is("evolution_message_id", null).eq("texto_whatsapp", parsed.conteudo)
          .gte("criado_em", new Date(Date.now() - 120000).toISOString())
          .order("criado_em", { ascending: true }).limit(1).maybeSingle();
        if (pendingError) { logFailure(SCOPE, "pending_echo_query_failed", pendingError); return json({ error: "pending_echo_query_failed" }, 500); }
        if (pending && matchesOutboundEcho(pending, parsed.conteudo)) {
          const { error } = await db.from("ariiatalk_mensagens").update({ evolution_message_id: messageId, evolution_key: key }).eq("id", pending.id);
          if (error && error.code !== "23505") { logFailure(SCOPE, "pending_echo_update_failed", error); return json({ error: "pending_echo_update_failed" }, 500); }
          // WhatsApp confirmed it: a send whose answer was lost no longer looks pending or failed.
          if (!error) await db.from("ariiatalk_mensagens").update({ status: "enviada", enviada_em: date, erro_codigo: null }).eq("id", pending.id).in("status", ["pendente", "erro"]);
          processed++;
          continue;
        }
      }

      // The echo of a file sent from Ariia attaches to its pending row instead of becoming a second message.
      if (fromMe && conversation && messageId && parsed.tipo === "anexo") {
        const { data: pendingFile, error: pendingFileError } = await db.from("ariiatalk_mensagens").select("id")
          .eq("conversa_id", conversation.id).eq("direcao", "saida").eq("tipo", "anexo").not("enviado_por", "is", null)
          .is("evolution_message_id", null).in("status", ["pendente", "erro"])
          .gte("criado_em", new Date(Date.now() - 120000).toISOString())
          .order("criado_em", { ascending: true }).limit(1).maybeSingle();
        if (pendingFileError) { logFailure(SCOPE, "pending_echo_query_failed", pendingFileError); return json({ error: "pending_echo_query_failed" }, 500); }
        if (pendingFile) {
          const { error } = await db.from("ariiatalk_mensagens").update({ evolution_message_id: messageId, evolution_key: key }).eq("id", pendingFile.id);
          if (error && error.code !== "23505") { logFailure(SCOPE, "pending_echo_update_failed", error); return json({ error: "pending_echo_update_failed" }, 500); }
          if (!error) await db.from("ariiatalk_mensagens").update({ status: "enviada", enviada_em: date, erro_codigo: null }).eq("id", pendingFile.id).in("status", ["pendente", "erro"]);
          processed++;
          continue;
        }
      }

      let conversationId = conversation?.id as string | undefined;
      let currentStatus = conversation?.status ?? "aberta";
      if (!conversationId) {
        const { data: created, error } = await db.from("ariiatalk_conversas").insert({
          instancia_id: instance.id, remote_jid: remoteJid, is_grupo: isGroup, equipe_id: instance.equipe_id ?? null,
          nome_contato: isGroup ? ((await groupSubject(instanceName, remoteJid)) ?? "Grupo") : fromMe ? fallbackName : (senderName ?? fallbackName),
        }).select("id, status").single();
        if (error?.code === "23505") {
          // Another delivery created it at the same time: use that one.
          const { data: raced } = await db.from("ariiatalk_conversas").select("id, status").eq("instancia_id", instance.id).eq("remote_jid", remoteJid).maybeSingle();
          if (!raced) { logFailure(SCOPE, "conversation_creation_failed", error); return json({ error: "conversation_creation_failed" }, 500); }
          conversationId = raced.id; currentStatus = raced.status;
        } else if (error || !created) {
          logFailure(SCOPE, "conversation_creation_failed", error);
          return json({ error: "conversation_creation_failed" }, 500);
        } else {
          conversationId = created.id; currentStatus = created.status;
        }
      }

      const quote = quotedContext(item?.message);
      let quoteId = null;
      let snapshot: any = quote?.snapshot ?? null;
      if (quote) {
        const { data: quoted } = await db.from("ariiatalk_mensagens").select("id, conteudo, autor_nome, direcao, anexo_tipo")
          .eq("conversa_id", conversationId).eq("evolution_message_id", quote.evolutionId).maybeSingle();
        if (quoted) {
          quoteId = quoted.id;
          snapshot = { id: quoted.id, autor_nome: quoted.autor_nome || (quoted.direcao === "entrada" ? (senderName ?? "Contato") : "WhatsApp / dispositivo"), conteudo: quoted.conteudo || attachmentLabel(quoted.anexo_tipo) || "Mensagem" };
        }
      }

      // The small preview WhatsApp sends with photos and videos is stored as a file (a few KB), never in the database.
      const fileInfo = parsed.anexo ? receivedInfo(item?.message) : null;
      let thumbKey: string | null = null;
      if (fileInfo?.thumb && messageId && (parsed.anexo?.tipo === "foto" || parsed.anexo?.tipo === "vídeo")) {
        const candidate = receivedThumbKey(fileInfo.hash ?? `${instance.id}-${messageId}`);
        if (await storeOnce(db, candidate, fileInfo.thumb, "image/jpeg")) thumbKey = candidate;
      }

      const { data: inserted, error: insertError } = await db.from("ariiatalk_mensagens").insert({
        conversa_id: conversationId, instancia_id: instance.id, evolution_message_id: messageId, evolution_key: key,
        direcao: direction, tipo: parsed.tipo, conteudo: parsed.conteudo,
        anexo_tipo: parsed.anexo?.tipo ?? null, anexo_nome: parsed.anexo?.nome ?? null,
        anexo_mime: parsed.anexo?.mime ?? null, anexo_tamanho: parsed.anexo?.tamanho ?? null,
        anexo_estado: parsed.anexo && messageId ? "pendente" : null, anexo_hash: fileInfo?.hash ?? null, anexo_miniatura: thumbKey,
        status: fromMe ? "enviada" : "recebida", enviada_em: date,
        resposta_mensagem_id: quoteId, resposta_snapshot: snapshot,
        remetente_nome: isGroup && !fromMe ? senderName : null,
        remetente_jid: isGroup && !fromMe ? participantJid : null,
      }).select("id").single();
      if (insertError?.code === "23505") { ignored++; continue; }
      if (insertError) { logFailure(SCOPE, "message_insert_failed", insertError); return json({ error: "message_insert_failed" }, 500); }
      // The file itself is stored once, after the answer to WhatsApp, so a large file never delays the delivery.
      if (parsed.anexo && messageId && inserted?.id) background.push(importAttachment(db, inserted.id, instanceName));

      // The conversation summary changes only after the message is stored, so a repeated event changes nothing.
      const currentName = String(conversation?.nome_contato ?? "").trim();
      const rename = conversation && !isGroup && !fromMe && senderName && (!currentName || currentName === fallbackName) ? { nome_contato: senderName } : {};
      const update = fromMe
        ? { ultima_mensagem: preview, ultima_mensagem_em: date, atualizado_em: date }
        : { ...incomingConversationUpdate(currentStatus, preview, date), ...rename };
      const { error: updateError } = await db.from("ariiatalk_conversas").update(update).eq("id", conversationId);
      if (updateError) { logFailure(SCOPE, "conversation_update_failed", updateError); return json({ error: "conversation_update_failed" }, 500); }
      if (!fromMe && currentStatus === "resolvida") await logEvent(db, conversationId!, "reabertura", null, { de: "resolvida", para: "aberta" });

      // Groups are kept as contacts (without phone) so they can be reopened from the contact list.
      if (isGroup && !conversation?.contato_id) {
        const { data: groupContact } = await db.from("contatos").select("id").eq("whatsapp_grupo_jid", remoteJid).maybeSingle();
        let groupContactId = groupContact?.id ?? null;
        if (!groupContactId) {
          const { data: conv } = await db.from("ariiatalk_conversas").select("nome_contato").eq("id", conversationId).maybeSingle();
          const { data: createdContact, error: groupError } = await db.from("contatos")
            .insert({ nome: String(conv?.nome_contato ?? "").trim() || "Grupo", tipo: "contato", categoria: "Grupo", whatsapp_grupo_jid: remoteJid })
            .select("id").single();
          if (groupError) logFailure(SCOPE, "group_contact_creation_failed", groupError);
          groupContactId = createdContact?.id ?? null;
        }
        if (groupContactId) await db.from("ariiatalk_conversas").update({ contato_id: groupContactId }).eq("id", conversationId).is("contato_id", null);
      }
      processed++;
    }

    const pending = Promise.allSettled(background);
    if (defer) defer(pending); else await pending;
    return json({ received: true, processed, ignored });
  } catch (error) {
    logFailure(SCOPE, "unhandled", error as { message?: unknown; code?: unknown });
    return json({ error: "internal_error" }, 500);
  }
}
