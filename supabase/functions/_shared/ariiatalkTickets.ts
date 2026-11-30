// Pure AriiaTalk ↔ chamados rules, shared by the Edge Function and the app tests.
// No Deno or npm imports here.

export const TICKET_STATUSES = [
  "NOVO", "TRIAGEM", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE", "AGUARDANDO_OPERADORA",
  "AGUARDANDO_TERCEIRO", "AGENDADO", "RESOLVIDO", "FECHADO", "CANCELADO",
] as const;
export const CLOSED_TICKET_STATUSES = ["RESOLVIDO", "FECHADO", "CANCELADO"] as const;
export const TICKET_SEARCH_LIMIT = 20;
export const CONTACT_HISTORY_LIMIT = 20;
/** A ticket only counts as "opened from this conversation" right after the attendant created it. */
export const CREATED_LINK_WINDOW_MS = 10 * 60 * 1000;

export type LinkKind = "criado" | "vinculado";

/** Search text safe to place inside a quoted PostgREST filter: letters, digits, spaces and @ . - + # only. */
export function ticketSearchTerm(value: unknown): string | null {
  const term = String(value ?? "").replace(/[^\p{L}\p{N} @.\-+#]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return term.length >= 2 ? term : null;
}

/** "abertos" = every status that is not finished; a single status filters by it; anything else means all. */
export function ticketStatusFilter(value: unknown): string[] | null {
  if (value === "abertos") return TICKET_STATUSES.filter((s) => !(CLOSED_TICKET_STATUSES as readonly string[]).includes(s));
  return (TICKET_STATUSES as readonly string[]).includes(String(value)) ? [String(value)] : null;
}

const ids = (values: number[]) => values.filter((v) => Number.isInteger(v) && v > 0).join(",");

/** Number, title and requester match the text; unit and technician match through the ids found by name. */
export function ticketSearchFilter(term: string, unidadeIds: number[], tecnicoIds: number[]): string {
  const like = `"*${term}*"`;
  const parts = ["codigo", "titulo", "solicitante_nome", "solicitante_email", "solicitante_telefone"].map((c) => `${c}.ilike.${like}`);
  if (ids(unidadeIds)) parts.push(`unidade_id.in.(${ids(unidadeIds)})`);
  if (ids(tecnicoIds)) parts.push(`tecnico_id.in.(${ids(tecnicoIds)})`);
  return parts.join(",");
}

/** Phone as stored on tickets: with and without the country code. */
export function requesterPhones(phone: unknown): string[] {
  const digits = String(phone ?? "").replace(/@.*/, "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return [];
  const set = new Set<string>([digits]);
  if (digits.startsWith("55") && digits.length >= 12) set.add(digits.slice(2));
  else if (digits.length <= 11) set.add(`55${digits}`);
  return [...set];
}

/** Tickets of a contact: linked to any of its conversations, or opened with its phone or e-mail. Null when nothing identifies it. */
export function contactTicketFilter(ticketIds: number[], phones: string[], email: string | null | undefined): string | null {
  const parts: string[] = [];
  if (ids(ticketIds)) parts.push(`id.in.(${ids(ticketIds)})`);
  const cleanPhones = phones.filter((p) => /^\d{10,15}$/.test(p));
  if (cleanPhones.length) parts.push(`solicitante_telefone.in.(${cleanPhones.join(",")})`);
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  if (/^[a-z0-9._+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(cleanEmail)) parts.push(`solicitante_email.ilike."${cleanEmail.replace(/_/g, "\\_")}"`);
  return parts.length ? parts.join(",") : null;
}

/**
 * "criado" is only kept when the caller really just opened that ticket from the chat;
 * any other ticket is recorded as "vinculado", whatever the screen asked for.
 */
export function linkKind(
  requested: unknown,
  ticket: { criado_por: number | null; origem: string | null; criado_em: string | null },
  callerId: number,
  now: number,
): LinkKind {
  if (requested !== "criado") return "vinculado";
  const createdAt = Date.parse(ticket.criado_em ?? "");
  const recent = !Number.isNaN(createdAt) && now - createdAt >= -60_000 && now - createdAt <= CREATED_LINK_WINDOW_MS;
  return ticket.criado_por === callerId && ticket.origem === "CHAT" && recent ? "criado" : "vinculado";
}

type Named = { nome?: string | null } | { nome?: string | null }[] | null | undefined;
type Unit = { nome_unidade?: string | null } | { nome_unidade?: string | null }[] | null | undefined;
const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

export type TicketRow = {
  id: number; codigo: string; titulo: string; status: string; prioridade: string; data_abertura: string;
  solicitante_nome?: string | null; usuarios?: Named; unidades?: Unit;
};

/** The few ticket fields the chat shows: never the description or the comments. */
export function ticketCard(row: TicketRow) {
  return {
    id: row.id, codigo: row.codigo, titulo: row.titulo, status: row.status, prioridade: row.prioridade,
    data_abertura: row.data_abertura, solicitante_nome: row.solicitante_nome ?? null,
    tecnico_nome: first(row.usuarios)?.nome ?? null, unidade_nome: first(row.unidades)?.nome_unidade ?? null,
  };
}
