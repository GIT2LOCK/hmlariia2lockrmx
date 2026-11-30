import type { ConversationPriority, ConversationStatus, IndicatorFilters, ListFilters, QueueKey, TalkEvent } from "./types";
import { PERIOD_LABELS, type PeriodKey } from "../../../supabase/functions/_shared/ariiatalkIndicators";

export const QUEUE_LABELS: Record<QueueKey, string> = {
  todas: "Todas",
  minhas: "Minhas",
  nao_atribuidas: "Não atribuídas",
  nao_lidas: "Não lidas",
  em_atendimento: "Em atendimento",
  pendentes: "Pendentes",
  resolvidas: "Resolvidas",
  favoritas: "Favoritas",
};
export const QUEUE_ORDER = Object.keys(QUEUE_LABELS) as QueueKey[];

export const STATUS_LABELS: Record<ConversationStatus, string> = {
  aberta: "Aberta", em_atendimento: "Em atendimento", pendente: "Pendente", resolvida: "Resolvida",
};
export const STATUS_ORDER = Object.keys(STATUS_LABELS) as ConversationStatus[];

export const PRIORITY_LABELS: Record<ConversationPriority, string> = {
  baixa: "Baixa", normal: "Normal", alta: "Alta", urgente: "Urgente",
};
export const PRIORITY_ORDER = Object.keys(PRIORITY_LABELS) as ConversationPriority[];

export const EMPTY_LIST_FILTERS: ListFilters = {
  fila: "todas", equipe_id: null, pasta_id: null, instancia_id: null, etiqueta_id: null, prioridade: null, busca: "",
};

/** URL -> filters. Unknown values fall back to the default queue instead of an empty list. */
export function filtersFromParams(params: URLSearchParams): ListFilters {
  const fila = params.get("fila") as QueueKey | null;
  const prioridade = params.get("prioridade") as ConversationPriority | null;
  const equipe = Number(params.get("equipe"));
  return {
    fila: fila && fila in QUEUE_LABELS ? fila : "todas",
    equipe_id: Number.isInteger(equipe) && equipe > 0 ? equipe : null,
    pasta_id: params.get("pasta") || null,
    instancia_id: params.get("instancia") || null,
    etiqueta_id: params.get("etiqueta") || null,
    prioridade: prioridade && prioridade in PRIORITY_LABELS ? prioridade : null,
    busca: params.get("q") ?? "",
  };
}

/** What goes to the server: a search looks through every conversation, resolved ones included. */
export function listRequest(filters: ListFilters) {
  const busca = filters.busca.trim();
  return {
    fila: busca.length >= 2 ? "tudo" : filters.fila,
    equipe_id: filters.equipe_id,
    pasta_id: filters.pasta_id,
    instancia_id: filters.instancia_id,
    etiqueta_id: filters.etiqueta_id,
    prioridade: filters.prioridade,
    busca: busca.length >= 2 ? busca : null,
  };
}

const name = (v: unknown) => (typeof v === "string" && v ? v : null);

/** One readable line for a history event (assignee, team, status, priority, ticket). */
export function eventText(event: TalkEvent): string {
  const who = event.usuarios?.nome ?? "Sistema";
  const d = event.dados ?? {};
  switch (event.tipo) {
    case "responsavel":
      if (d.para == null) return `${who} removeu o responsável`;
      return d.para === event.usuario_id ? `${who} assumiu a conversa` : `${who} atribuiu a conversa a ${name(d.para_nome) ?? "outro atendente"}`;
    case "equipe":
      return d.para == null ? `${who} removeu a equipe` : `${who} moveu para a equipe ${name(d.para_nome) ?? ""}`.trim();
    case "status":
      return `${who} mudou o status para ${STATUS_LABELS[d.para as ConversationStatus] ?? String(d.para ?? "")}`;
    case "prioridade":
      return `${who} mudou a prioridade para ${PRIORITY_LABELS[d.para as ConversationPriority] ?? String(d.para ?? "")}`;
    case "reabertura":
      return "Conversa reaberta por nova mensagem do contato";
    case "chamado": {
      const code = name(d.codigo) ?? "";
      const verb = d.acao === "criado" ? "abriu" : d.acao === "desvinculado" ? "desvinculou" : "vinculou";
      return `${who} ${verb} o chamado ${code}`.trim();
    }
    default:
      return `${who} atualizou a conversa`;
  }
}

export function phoneLabel(jid: string | null | undefined) {
  const d = String(jid ?? "").replace(/@.*/, "").replace(/\D/g, "");
  if (d.length === 13) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 12) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  return d || String(jid ?? "");
}

export function conversationName(c: { nome_contato: string | null; remote_jid: string; contato?: { nome: string } | null }) {
  return c.contato?.nome || c.nome_contato || phoneLabel(c.remote_jid);
}

export function shortTime(iso: string | null | undefined, now = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? v[0] ?? null : v ?? null;
}

/** Ticket to open from a history event; a removed link has nothing to open. */
export function eventTicketId(event: TalkEvent): number | null {
  const id = event.dados?.ticket_id;
  return event.tipo === "chamado" && event.dados?.acao !== "desvinculado" && typeof id === "number" && id > 0 ? id : null;
}

/** URL names of the Indicadores filters (prefixed so they never mix with the conversation list filters). */
export const INDICATOR_PARAMS: Record<keyof IndicatorFilters, string> = {
  periodo: "periodo", de: "de", ate: "ate", equipe_id: "i_equipe", responsavel_id: "i_tecnico",
  instancia_id: "i_numero", status: "i_status", prioridade: "i_prioridade",
};

/** URL -> indicator filters. Anything unknown falls back to the last 7 days without filters. */
export function indicatorFiltersFromParams(params: URLSearchParams): IndicatorFilters {
  const id = (key: string) => { const n = Number(params.get(key)); return Number.isInteger(n) && n > 0 ? n : null; };
  const day = (key: string) => { const v = params.get(key) ?? ""; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
  const periodo = params.get(INDICATOR_PARAMS.periodo) as PeriodKey | null;
  const status = params.get(INDICATOR_PARAMS.status) as ConversationStatus | null;
  const prioridade = params.get(INDICATOR_PARAMS.prioridade) as ConversationPriority | null;
  return {
    periodo: periodo && periodo in PERIOD_LABELS ? periodo : "7d",
    de: day(INDICATOR_PARAMS.de), ate: day(INDICATOR_PARAMS.ate),
    equipe_id: id(INDICATOR_PARAMS.equipe_id), responsavel_id: id(INDICATOR_PARAMS.responsavel_id),
    instancia_id: params.get(INDICATOR_PARAMS.instancia_id) || null,
    status: status && status in STATUS_LABELS ? status : null,
    prioridade: prioridade && prioridade in PRIORITY_LABELS ? prioridade : null,
  };
}
