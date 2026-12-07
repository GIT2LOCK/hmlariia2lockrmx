import { supabase } from "@/integrations/supabase/client";
import { edgeErrorCode } from "@/lib/edgeFunctionError";

/** Error from an AriiaTalk server call: `code` is the server's code, `data` its response body. */
export class TalkError extends Error {
  code: string;
  data: Record<string, unknown> | null;
  constructor(code: string, data: Record<string, unknown> | null = null) {
    super(code);
    this.code = code;
    this.data = data;
  }
}

type Fn = "conversas" | "mensagens" | "instancias";

export async function talk<T = Record<string, any>>(fn: Fn, body?: Record<string, unknown>, method: "POST" | "GET" = "POST"): Promise<T> {
  const result = await supabase.functions.invoke(`ariiatalk-${fn}`, method === "GET" ? { method } : { method, body });
  if (!result.error && !(result.data as { error?: unknown } | null)?.error) return result.data as T;
  // supabase-js returns data: null on non-2xx; the body is in the error context.
  const code = (await edgeErrorCode(result)) ?? "request_failed";
  let data = (result.data as Record<string, unknown> | null) ?? null;
  const context = (result.error as { context?: unknown } | null)?.context;
  if (!data && context instanceof Response) {
    try { data = await context.clone().json(); } catch { data = null; }
  }
  throw new TalkError(code, data);
}

const MESSAGES: Record<string, string> = {
  forbidden: "Seu perfil não tem acesso ao AriiaTalk.",
  media_not_configured: "O armazenamento de arquivos ainda não está configurado.",
  media_unreachable: "O armazenamento de arquivos não respondeu. Tente de novo.",
  media_not_found: "Este arquivo não está mais disponível.",
  media_processing: "Este arquivo ainda está sendo preparado. Tente novamente em instantes.",
  media_import_failed: "Não foi possível recuperar o arquivo do WhatsApp. Tente novamente.",
  media_too_large: "Este anexo ultrapassa o limite de 20 MB.",
  file_too_large: "O arquivo passa do limite de 20 MB.",
  invalid_file: "Este arquivo não pode ser enviado.",
  file_not_uploaded: "O arquivo não chegou ao armazenamento. Tente de novo.",
  upload_failed: "Não foi possível enviar o arquivo ao armazenamento. Tente de novo.",
  missing_auth: "Sessão expirada. Entre novamente.",
  invalid_auth: "Sessão expirada. Entre novamente.",
  conversation_not_found: "Esta conversa não existe mais.",
  invalid_responsavel: "Este usuário não pode atender no AriiaTalk.",
  conversation_instance_not_found: "O número de WhatsApp desta conversa não está mais cadastrado.",
  evolution_secrets_not_configured: "A conexão com o WhatsApp não está configurada.",
  evolution_request_failed: "O WhatsApp não respondeu. A mensagem ficou marcada com falha; tente de novo.",
  invalid_reply_target: "Não é possível responder a esta mensagem.",
  retry_not_allowed: "Esta mensagem já atingiu o limite de 3 tentativas.",
  message_not_editable: "Só é possível editar um texto que você enviou.",
  evolution_edit_failed: "O WhatsApp não aceitou a edição.",
  folder_exists: "Você já tem uma pasta com esse nome.",
  tag_exists: "Já existe uma etiqueta com esse nome.",
  duplicate_phone: "Este telefone já pertence a outro contato.",
  invalid_phone: "Informe um telefone válido com DDD.",
  invalid_name: "Informe um nome válido.",
  no_instance: "Cadastre e conecte um número de WhatsApp antes de iniciar conversas.",
  contact_without_valid_phone: "Este contato não tem um telefone válido.",
  group_conversation_not_found: "Este grupo ainda não tem conversa registrada.",
  contact_in_use: "Este contato está em uso em outro cadastro e não pode ser excluído.",
  invalid_period: "Escolha um período válido, de até um ano.",
  indicators_failed: "Não foi possível calcular os indicadores agora.",
  ticket_not_found: "Este chamado não existe mais.",
  ticket_link_failed: "Não foi possível vincular o chamado. Tente de novo.",
  ticket_unlink_failed: "Não foi possível desvincular o chamado. Tente de novo.",
  ticket_search_failed: "Não foi possível buscar os chamados agora.",
  contact_not_found: "Este contato não existe mais.",
  instance_already_exists: "Já existe um número com esse nome.",
  evolution_instance_creation_failed: "O WhatsApp não aceitou criar este número. Tente de novo.",
  evolution_connect_failed: "Não foi possível gerar o QR Code. Tente de novo.",
  evolution_status_failed: "Não foi possível consultar a conexão deste número agora.",
  evolution_instance_deletion_failed: "Não foi possível excluir este número no WhatsApp.",
  instance_disconnected: "O número de WhatsApp desta conversa está desconectado. Reconecte em Números e tente de novo.",
  instance_name_taken: "Já existe um número com esse nome no WhatsApp. Escolha outro nome.",
  instance_missing_in_evolution: "Este número não existe mais no serviço do WhatsApp. Exclua e cadastre de novo.",
  instance_not_found: "Este número não existe mais.",
  invalid_team: "Esta equipe não está mais ativa.",
  webhook_set_failed: "Não foi possível ativar o recebimento de mensagens. Tente de novo.",
  evolution_disconnect_failed: "Não foi possível desconectar este número agora.",
  whatsapp_delivery_failed: "O WhatsApp não conseguiu entregar a mensagem.",
};

/** Friendly text for the user; never the raw technical error. */
export function talkErrorMessage(error: unknown, fallback = "Não foi possível concluir. Tente novamente.") {
  const code = error instanceof TalkError ? error.code : "";
  if (code.startsWith("evolution_send_failed")) return "O WhatsApp recusou a mensagem. Ela ficou marcada com falha; tente de novo.";
  return MESSAGES[code] ?? fallback;
}
