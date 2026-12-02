// Pure AriiaTalk rules, shared by the Edge Functions and the app tests.
// No Deno or npm imports here.
import { isStalePending } from "./ariiatalkEvolution.ts";

export const CONVERSATION_STATUSES = ["aberta", "em_atendimento", "pendente", "resolvida"] as const;
export const CONVERSATION_PRIORITIES = ["baixa", "normal", "alta", "urgente"] as const;
export const QUEUES = ["todas", "minhas", "nao_atribuidas", "nao_lidas", "em_atendimento", "pendentes", "resolvidas", "favoritas", "tudo"] as const;
export const MAX_SEND_ATTEMPTS = 3;
export const CONVERSATION_PAGE = 30;
export const MESSAGE_PAGE = 40;

export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

/** Status change: resolving stamps who/when; any other status clears it. */
export function statusUpdate(status: ConversationStatus, userId: number, now: string) {
  const resolved = status === "resolvida";
  return { status, resolvida_em: resolved ? now : null, resolvida_por: resolved ? userId : null, atualizado_em: now };
}

/** Assignment: taking an open conversation starts the service; nothing else changes status. */
export function assignmentUpdate(current: { status: string }, targetId: number | null, callerId: number, now: string) {
  return {
    responsavel_id: targetId,
    atribuido_por: callerId,
    atribuido_em: now,
    atualizado_em: now,
    ...(targetId !== null && current.status === "aberta" ? { status: "em_atendimento" } : {}),
  };
}

/** True when another attendant changed the assignee after the caller last saw it. */
export function assignmentConflict(expected: number | null, actual: number | null) {
  return (expected ?? null) !== (actual ?? null);
}

/** Only apply after the WhatsApp provider has accepted the outgoing message. */
export function sentConversationUpdate(
  current: { status: string; responsavel_id: number | null; primeira_resposta_em: string | null },
  messageText: string,
  sentAt: string,
  senderId: number,
) {
  const starts = current.status === "aberta" || current.status === "resolvida";
  return {
    ultima_mensagem: messageText,
    ultima_mensagem_em: sentAt,
    atualizado_em: sentAt,
    ...(starts ? { status: "em_atendimento", resolvida_em: null, resolvida_por: null } : {}),
    ...(current.responsavel_id === null ? { responsavel_id: senderId, atribuido_por: senderId, atribuido_em: sentAt } : {}),
    ...(current.primeira_resposta_em ? {} : { primeira_resposta_em: sentAt }),
  };
}

/** A new incoming message reopens the same resolved conversation. */
export function incomingConversationUpdate(currentStatus: string, preview: string | null, receivedAt: string) {
  return {
    ultima_mensagem: preview,
    ultima_mensagem_em: receivedAt,
    ultima_entrada_em: receivedAt,
    atualizado_em: receivedAt,
    ...(currentStatus === "resolvida" ? { status: "aberta", resolvida_em: null, resolvida_por: null } : {}),
  };
}

/** Retry: a failed send, or one interrupted before any answer; never more than 3 attempts. */
export function canRetryMessage(
  m: { direcao: string; status: string; tentativas: number; evolution_message_id?: string | null; enviada_em?: string | null; criado_em?: string | null },
  now = Date.now(),
) {
  if (m.direcao !== "saida" || m.tentativas >= MAX_SEND_ATTEMPTS) return false;
  return m.status === "erro" || isStalePending(m, now);
}

/** Notice with type and name, used in previews and when the file itself cannot be shown. */
export function attachmentLabel(kind: string | null | undefined, name?: string | null) {
  if (!kind) return "";
  return `Anexo recebido (${kind})${name ? `: ${name}` : ""}`;
}

/** List preview of a file sent from Ariia without a caption. */
export function sentAttachmentLabel(kind: string | null | undefined, name?: string | null) {
  return `Anexo enviado (${kind || "arquivo"})${name ? `: ${name}` : ""}`;
}

/** Escapes a user search term for ILIKE. */
export function likeTerm(value: unknown): string | null {
  const term = String(value ?? "").trim().slice(0, 80).replace(/[\\%_]/g, (c) => `\\${c}`);
  return term.length >= 2 ? term : null;
}

/** Splits a page fetched with limit + 1 into rows and the cursor for the next page. */
export function pageWithCursor<T>(rows: T[], limit: number, cursorOf: (row: T) => { em: string; id: string }) {
  const page = rows.slice(0, limit);
  return { rows: page, next_cursor: rows.length > limit && page.length ? cursorOf(page[page.length - 1]) : null };
}
