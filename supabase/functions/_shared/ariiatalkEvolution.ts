// Pure rules for talking to the Evolution API (numbers, webhook, delivery failures).
// No Deno or npm imports here: also imported by the app tests.

/** Only what the chat needs. Media is never requested (base64 off), so payloads stay small. */
export const WEBHOOK_EVENTS = ["MESSAGES_UPSERT", "MESSAGES_UPDATE", "CONNECTION_UPDATE", "SEND_MESSAGE"] as const;
export const WEBHOOK_TOKEN_HEADER = "x-ariiatalk-token";
export const STALE_PENDING_MS = 2 * 60 * 1000;

/** Evolution instance name derived from the display name: lowercase, no accents, dashes. */
export function instanceSlug(name: unknown): string {
  return String(name ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
}

/** Compares secrets without leaking where they differ. */
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Webhook registration sent to Evolution. The token goes in a header, or in the URL when headers are not kept. */
export function webhookPayload(url: string, token: string, tokenInUrl = false) {
  return {
    webhook: {
      enabled: true,
      url: tokenInUrl ? `${url}?token=${encodeURIComponent(token)}` : url,
      ...(tokenInUrl ? {} : { headers: { [WEBHOOK_TOKEN_HEADER]: token } }),
      byEvents: false,
      base64: false,
      events: [...WEBHOOK_EVENTS],
    },
  };
}

/** True when Evolution confirmed it stored our header, so calls will carry the token. */
export function webhookKeepsHeader(response: any, token: string): boolean {
  const saved = response?.webhook ?? response?.data ?? response;
  let headers = saved?.headers;
  if (typeof headers === "string") { try { headers = JSON.parse(headers); } catch { headers = null; } }
  return !!headers && typeof headers === "object" && headers[WEBHOOK_TOKEN_HEADER] === token;
}

function jid(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * WhatsApp may address a person by an internal id (@lid). When Evolution also gives the phone
 * address, use it, so the same person never becomes two conversations.
 */
export function resolveRemoteJid(key: any, item?: any): string | null {
  const remote = jid(key?.remoteJid ?? item?.remoteJid);
  if (!remote || !remote.endsWith("@lid")) return remote;
  const alt = [key?.remoteJidAlt, key?.senderPn, item?.senderPn].map(jid).find((v) => v?.endsWith("@s.whatsapp.net"));
  return alt ?? remote;
}

/** "5511999990000:12@s.whatsapp.net" -> "5511999990000". */
export function phoneFromJid(value: unknown): string | null {
  const digits = String(value ?? "").split("@")[0].split(":")[0].replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function connectionStatus(state: unknown): string | null {
  const value = String(state ?? "").toLowerCase();
  if (["open", "connected"].includes(value)) return "connected";
  if (["close", "closed", "disconnected"].includes(value)) return "disconnected";
  if (["connecting", "refused"].includes(value)) return "connecting";
  return null;
}

/** Reads one entry of Evolution's instance list (v2 flat shape or the older nested one). */
export function instanceSnapshot(item: any): { name: string; status: string; telefone: string | null } | null {
  const data = item?.instance ?? item ?? {};
  const name = jid(data.name ?? data.instanceName);
  if (!name) return null;
  return {
    name,
    status: connectionStatus(data.connectionStatus ?? data.status ?? data.state) ?? "error",
    telefone: phoneFromJid(data.ownerJid ?? data.owner ?? data.number),
  };
}

/** A failed send is explained by the number being offline when we know it is. */
export function sendFailureCode(code: string, instanceStatus: unknown): string {
  return instanceStatus && instanceStatus !== "connected" ? "instance_disconnected" : code;
}

/** A send that never got an answer (interrupted) and was not confirmed by WhatsApp. */
export function isStalePending(
  m: { status: string; evolution_message_id?: string | null; enviada_em?: string | null; criado_em?: string | null },
  now = Date.now(),
): boolean {
  if (m.status !== "pendente" || m.evolution_message_id) return false;
  const started = Date.parse(m.enviada_em ?? m.criado_em ?? "");
  return Number.isFinite(started) && now - started > STALE_PENDING_MS;
}
