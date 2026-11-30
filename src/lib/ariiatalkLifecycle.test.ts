import { describe, expect, it } from "vitest";
import {
  assignmentConflict, assignmentUpdate, attachmentLabel, canRetryMessage, incomingConversationUpdate,
  likeTerm, pageWithCursor, sentConversationUpdate, statusUpdate,
} from "../../supabase/functions/_shared/ariiatalkLifecycle";
import { connectionStatus, deliveryStatusChange, parseMessage } from "../../supabase/functions/_shared/ariiatalkWebhookParse";
import { eventText, filtersFromParams, listRequest } from "./ariiatalk/labels";

const now = "2026-11-30T16:00:00Z";

describe("status da conversa", () => {
  it("resolver registra quem e quando; outro status limpa", () => {
    expect(statusUpdate("resolvida", 7, now)).toMatchObject({ status: "resolvida", resolvida_em: now, resolvida_por: 7 });
    expect(statusUpdate("pendente", 7, now)).toMatchObject({ status: "pendente", resolvida_em: null, resolvida_por: null });
  });
  it("mensagem nova do contato reabre a mesma conversa resolvida", () => {
    expect(incomingConversationUpdate("resolvida", "Oi", now)).toMatchObject({ status: "aberta", resolvida_em: null, ultima_entrada_em: now });
    expect(incomingConversationUpdate("pendente", "Oi", now)).not.toHaveProperty("status");
  });
  it("envio inicia o atendimento, assume conversa sem responsável e marca a primeira resposta", () => {
    const update = sentConversationUpdate({ status: "aberta", responsavel_id: null, primeira_resposta_em: null }, "Olá", now, 7);
    expect(update).toMatchObject({ status: "em_atendimento", responsavel_id: 7, primeira_resposta_em: now, ultima_mensagem: "Olá" });
  });
  it("envio não tira a conversa de outro responsável nem muda status pendente", () => {
    const update = sentConversationUpdate({ status: "pendente", responsavel_id: 3, primeira_resposta_em: "2026-11-01T00:00:00Z" }, "Olá", now, 7);
    expect(update).not.toHaveProperty("responsavel_id");
    expect(update).not.toHaveProperty("status");
    expect(update).not.toHaveProperty("primeira_resposta_em");
  });
});

describe("atribuição com trava", () => {
  it("assumir conversa aberta inicia o atendimento", () => {
    expect(assignmentUpdate({ status: "aberta" }, 7, 7, now)).toMatchObject({ responsavel_id: 7, atribuido_por: 7, status: "em_atendimento" });
  });
  it("remover responsável ou atribuir conversa pendente não muda o status", () => {
    expect(assignmentUpdate({ status: "aberta" }, null, 7, now)).not.toHaveProperty("status");
    expect(assignmentUpdate({ status: "pendente" }, 7, 7, now)).not.toHaveProperty("status");
  });
  it("há conflito quando o responsável mudou depois do que a tela mostrava", () => {
    expect(assignmentConflict(null, 9)).toBe(true);
    expect(assignmentConflict(3, 9)).toBe(true);
    expect(assignmentConflict(null, null)).toBe(false);
    expect(assignmentConflict(3, 3)).toBe(false);
  });
});

describe("envio e tentativas", () => {
  it("permite tentar de novo só mensagens com falha e até 3 tentativas", () => {
    expect(canRetryMessage({ direcao: "saida", status: "erro", tentativas: 2 })).toBe(true);
    expect(canRetryMessage({ direcao: "saida", status: "erro", tentativas: 3 })).toBe(false);
    expect(canRetryMessage({ direcao: "saida", status: "enviada", tentativas: 1 })).toBe(false);
    expect(canRetryMessage({ direcao: "entrada", status: "erro", tentativas: 0 })).toBe(false);
  });
  it("status de entrega nunca volta atrás", () => {
    expect(deliveryStatusChange("READ")).toEqual({ status: "lida", from: ["pendente", "erro", "enviada", "entregue"] });
    expect(deliveryStatusChange("DELIVERY_ACK")?.from).not.toContain("lida");
    expect(deliveryStatusChange("PENDING")).toBeNull();
    expect(deliveryStatusChange("QUALQUER")).toBeNull();
  });
});

describe("mensagens recebidas", () => {
  it("texto é guardado como texto", () => {
    expect(parseMessage({ conversation: " Bom dia " })).toEqual({ tipo: "texto", conteudo: "Bom dia", anexo: null });
    expect(parseMessage({ extendedTextMessage: { text: "Oi" } })?.conteudo).toBe("Oi");
  });
  it("anexo guarda só tipo, nome e legenda, nunca o endereço do arquivo", () => {
    const parsed = parseMessage({ imageMessage: { url: "https://mmg.whatsapp.net/x", caption: "Fachada", mimetype: "image/jpeg", fileLength: "2048" } });
    expect(parsed).toEqual({ tipo: "anexo", conteudo: "Fachada", anexo: { tipo: "foto", nome: null, mime: "image/jpeg", tamanho: 2048 } });
    expect(JSON.stringify(parsed)).not.toContain("mmg.whatsapp.net");
    expect(parseMessage({ documentMessage: { fileName: "nota.pdf" } })?.anexo).toMatchObject({ tipo: "documento", nome: "nota.pdf" });
    expect(attachmentLabel("foto")).toBe("Anexo recebido (foto)");
    expect(attachmentLabel("documento", "nota.pdf")).toBe("Anexo recebido (documento): nota.pdf");
  });
  it("reações e avisos do WhatsApp não viram mensagem", () => {
    expect(parseMessage({ reactionMessage: { text: "👍" } })).toBeNull();
    expect(parseMessage({ protocolMessage: { type: 0 } })).toBeNull();
    expect(parseMessage(undefined)).toBeNull();
  });
  it("traduz o estado da conexão do número", () => {
    expect(connectionStatus("open")).toBe("connected");
    expect(connectionStatus("close")).toBe("disconnected");
    expect(connectionStatus("???")).toBeNull();
  });
});

describe("lista paginada", () => {
  it("entrega 30 por página e o cursor da próxima", () => {
    const rows = Array.from({ length: 31 }, (_, i) => ({ id: `c${i}`, ordem: `t${i}` }));
    const page = pageWithCursor(rows, 30, (r) => ({ em: r.ordem, id: r.id }));
    expect(page.rows).toHaveLength(30);
    expect(page.next_cursor).toEqual({ em: "t29", id: "c29" });
  });
  it("última página não tem cursor", () => {
    expect(pageWithCursor([{ id: "a", ordem: "t" }], 30, (r) => ({ em: r.ordem, id: r.id })).next_cursor).toBeNull();
  });
  it("busca ignora termo curto e protege caracteres especiais", () => {
    expect(likeTerm("a")).toBeNull();
    expect(likeTerm(" 50%_off ")).toBe("50\\%\\_off");
  });
  it("fila vem do endereço; valor desconhecido cai em Todas", () => {
    expect(filtersFromParams(new URLSearchParams("fila=minhas&equipe=3&prioridade=urgente")).fila).toBe("minhas");
    expect(filtersFromParams(new URLSearchParams("fila=minhas&equipe=3")).equipe_id).toBe(3);
    expect(filtersFromParams(new URLSearchParams("fila=xyz&prioridade=xyz"))).toMatchObject({ fila: "todas", prioridade: null });
  });
  it("busca procura em todas as conversas, inclusive resolvidas", () => {
    const filters = filtersFromParams(new URLSearchParams("fila=minhas&q=maria"));
    expect(listRequest(filters)).toMatchObject({ fila: "tudo", busca: "maria" });
    expect(listRequest({ ...filters, busca: "m" })).toMatchObject({ fila: "minhas", busca: null });
  });
});

describe("histórico da conversa", () => {
  const base = { id: 1, criado_em: now, usuario_id: 7, usuarios: { nome: "Ana" } };
  it("descreve quem assumiu, atribuiu e mudou status", () => {
    expect(eventText({ ...base, tipo: "responsavel", dados: { para: 7 } })).toBe("Ana assumiu a conversa");
    expect(eventText({ ...base, tipo: "responsavel", dados: { para: 9, para_nome: "Bruno" } })).toBe("Ana atribuiu a conversa a Bruno");
    expect(eventText({ ...base, tipo: "status", dados: { para: "resolvida" } })).toBe("Ana mudou o status para Resolvida");
    expect(eventText({ ...base, tipo: "prioridade", dados: { para: "urgente" } })).toBe("Ana mudou a prioridade para Urgente");
  });
});
