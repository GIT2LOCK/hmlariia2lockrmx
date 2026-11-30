// Pure parsing of Evolution webhook items. Media is never downloaded: only type and name are kept.

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const ATTACHMENTS: Array<[string, string]> = [
  ["imageMessage", "foto"], ["videoMessage", "vídeo"], ["audioMessage", "áudio"],
  ["documentMessage", "documento"], ["stickerMessage", "figurinha"],
];

export type ParsedMessage = {
  tipo: "texto" | "anexo" | "outro";
  conteudo: string | null;
  anexo: { tipo: string; nome: string | null; mime: string | null; tamanho: number | null } | null;
};

/** Returns null for items that are not chat content (reactions, protocol notices, empty). */
export function parseMessage(raw: any): ParsedMessage | null {
  let m = raw ?? {};
  m = m.ephemeralMessage?.message ?? m.viewOnceMessage?.message ?? m.viewOnceMessageV2?.message ?? m.documentWithCaptionMessage?.message ?? m;
  const plain = text(m.conversation) ?? text(m.extendedTextMessage?.text);
  if (plain) return { tipo: "texto", conteudo: plain, anexo: null };
  for (const [key, kind] of ATTACHMENTS) {
    const item = m[key];
    if (!item) continue;
    const size = Number(item.fileLength?.low ?? item.fileLength);
    return {
      tipo: "anexo",
      conteudo: text(item.caption),
      anexo: {
        tipo: kind,
        nome: text(item.fileName)?.slice(0, 200) ?? null,
        mime: text(item.mimetype)?.slice(0, 100) ?? null,
        tamanho: Number.isFinite(size) && size > 0 ? size : null,
      },
    };
  }
  if (m.locationMessage || m.liveLocationMessage) return { tipo: "outro", conteudo: "[Localização]", anexo: null };
  if (m.contactMessage || m.contactsArrayMessage) return { tipo: "outro", conteudo: `[Contato] ${text(m.contactMessage?.displayName) ?? ""}`.trim(), anexo: null };
  if (m.pollCreationMessage || m.pollCreationMessageV3) return { tipo: "outro", conteudo: "[Enquete]", anexo: null };
  return null;
}

const STATUS_RANK: Record<string, number> = { pendente: 0, erro: 0, enviada: 1, entregue: 2, lida: 3 };
const EVOLUTION_STATUS: Record<string, string> = {
  PENDING: "pendente", SERVER_ACK: "enviada", DELIVERY_ACK: "entregue", READ: "lida", PLAYED: "lida", ERROR: "erro",
};

/** Delivery status never goes backwards (a late "delivered" cannot overwrite "read"). */
export function deliveryStatusChange(raw: unknown): { status: string; from: string[] } | null {
  const status = EVOLUTION_STATUS[String(raw ?? "").toUpperCase()];
  if (!status || status === "pendente") return null;
  if (status === "erro") return { status, from: ["pendente"] };
  return { status, from: Object.keys(STATUS_RANK).filter((s) => STATUS_RANK[s] < STATUS_RANK[status]) };
}

export function connectionStatus(state: unknown): string | null {
  const value = String(state ?? "").toLowerCase();
  if (["open", "connected"].includes(value)) return "connected";
  if (["close", "closed", "disconnected"].includes(value)) return "disconnected";
  if (["connecting", "refused"].includes(value)) return "connecting";
  return null;
}
