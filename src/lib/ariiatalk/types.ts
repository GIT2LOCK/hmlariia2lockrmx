import type { ContactRecord } from "@/lib/ariiatalkContacts";
import type { PeriodKey } from "../../../supabase/functions/_shared/ariiatalkIndicators";

export type ConversationStatus = "aberta" | "em_atendimento" | "pendente" | "resolvida";
export type ConversationPriority = "baixa" | "normal" | "alta" | "urgente";
export type QueueKey = "todas" | "minhas" | "nao_atribuidas" | "nao_lidas" | "em_atendimento" | "pendentes" | "resolvidas" | "favoritas";

export type EmpresaRef = { nome_fantasia: string; cor?: string | null };
export type TalkContact = ContactRecord & {
  empresas?: EmpresaRef | EmpresaRef[] | null;
  unidades?: { nome_unidade: string } | { nome_unidade: string }[] | null;
};

export type Conversation = {
  id: string;
  instancia_id: string;
  instancia_nome: string | null;
  remote_jid: string;
  is_grupo: boolean;
  contato_id: number | null;
  nome_contato: string | null;
  foto_url: string | null;
  /** When the WhatsApp photo was last looked up; within 24 h the screen does not ask again. */
  foto_consultada_em?: string | null;
  status: ConversationStatus;
  prioridade: ConversationPriority;
  responsavel_id: number | null;
  responsavel_nome: string | null;
  equipe_id: number | null;
  equipe_nome: string | null;
  ultima_mensagem: string | null;
  ultima_mensagem_em: string | null;
  ordem: string;
  criado_em: string;
  /** Last change of the conversation row: tells whether the screen already has this version. */
  atualizado_em?: string | null;
  favorita: boolean;
  nao_lidas: number;
  contato: TalkContact | null;
  pasta_ids: string[];
  etiqueta_ids: string[];
};

export type Cursor = { em: string; id: string } | null;
export type MessageAnnotation = { mensagem_id?: string; usuario_id: number; sinalizada: boolean; nota: string; marcacao: string; usuarios?: { nome: string } | null };
export type Message = {
  id: string;
  conversa_id: string;
  evolution_message_id: string | null;
  direcao: "entrada" | "saida" | "interna";
  tipo: string;
  conteudo: string | null;
  anexo_tipo: string | null;
  anexo_nome: string | null;
  anexo_mime?: string | null;
  anexo_tamanho?: number | null;
  /** Availability only; addresses are requested separately on demand. */
  anexo_estado?: string | null;
  tem_miniatura?: boolean;
  status: string;
  tentativas: number;
  erro_codigo: string | null;
  enviado_por: number | null;
  autor_nome: string | null;
  remetente_nome: string | null;
  remetente_jid: string | null;
  resposta_mensagem_id: string | null;
  resposta_snapshot: { id?: string; autor_nome?: string; conteudo?: string } | null;
  editada_em: string | null;
  enviada_em: string | null;
  criado_em: string;
  anotacoes?: MessageAnnotation[];
};
export type TalkEvent = { id: number; tipo: string; dados: Record<string, unknown>; criado_em: string; usuario_id: number | null; usuarios?: { nome: string } | null };

export type Staff = { id: number; nome: string };
export type Team = { id: number; nome: string };
export type Instance = {
  id: string; nome: string; telefone: string | null; status: string; equipe_id?: number | null; evolution_instance_name?: string;
  recebimento_ok?: boolean; ultima_sincronizacao_em?: string | null;
};
export type Tag = { id: string; nome: string; cor: string | null };
export type Folder = { id: string; nome: string; cor: string | null };
export type Counters = Partial<Record<QueueKey, number>> & {
  equipes?: Record<string, number>; instancias?: Record<string, number>; pastas?: Record<string, number>;
};
export type Bootstrap = { staff: Staff[]; equipes: Team[]; instancias: Instance[]; etiquetas: Tag[]; pastas: Folder[]; contadores: Counters };

export type ListFilters = {
  fila: QueueKey;
  equipe_id: number | null;
  pasta_id: string | null;
  instancia_id: string | null;
  etiqueta_id: string | null;
  prioridade: ConversationPriority | null;
  busca: string;
};

/** The few ticket fields AriiaTalk shows; the ticket itself lives in Chamados. */
export type TicketCard = {
  id: number; codigo: string; titulo: string; status: string; prioridade: string; data_abertura: string;
  solicitante_nome: string | null; tecnico_nome: string | null; unidade_nome: string | null;
};
export type LinkedTicket = TicketCard & { tipo: "criado" | "vinculado"; vinculado_em: string };
export type TicketSearchResult = TicketCard & { vinculado: boolean };
export type ContactConversation = {
  id: string; status: ConversationStatus; is_grupo: boolean; ultima_mensagem_em: string | null; criado_em: string;
  instancia_nome: string | null; responsavel_nome: string | null;
};
export type ContactHistory = { conversations: ContactConversation[]; tickets: TicketCard[] };
export type TicketConversation = {
  id: string; nome_contato: string | null; remote_jid: string; is_grupo: boolean; status: ConversationStatus;
  ultima_mensagem_em: string | null; responsavel_nome: string | null; tipo: "criado" | "vinculado"; vinculado_em: string;
};

/** Filters of the Indicadores area; they live in the URL. */
export type IndicatorFilters = {
  periodo: PeriodKey; de: string | null; ate: string | null;
  equipe_id: number | null; responsavel_id: number | null; instancia_id: string | null;
  status: ConversationStatus | null; prioridade: ConversationPriority | null;
};
type TimeStat = { n: number; media: number | null; mediana: number | null };
export type Indicators = {
  resumo: {
    conversas: number; novas: number; resolvidas: number; em_aberto: number; sem_responsavel: number;
    mensagens_recebidas: number; mensagens_enviadas: number; chamados_criados: number; chamados_vinculados: number;
    primeira_resposta: TimeStat; resolucao: TimeStat;
  };
  por_status: Partial<Record<ConversationStatus, number>>;
  por_prioridade: Partial<Record<ConversationPriority, number>>;
  por_tecnico: Array<{ id: number; nome: string | null; conversas: number; resolvidas: number; mensagens: number }>;
  por_equipe: Array<{ id: number | null; nome: string | null; conversas: number; resolvidas: number }>;
  por_instancia: Array<{ id: string | null; nome: string | null; conversas: number; recebidas: number; enviadas: number }>;
  por_dia: Array<{ dia: string; novas: number; resolvidas: number }>;
};
