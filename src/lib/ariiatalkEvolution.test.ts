import { describe, expect, it } from "vitest";
import {
  WEBHOOK_TOKEN_HEADER, connectionStatus, instanceSlug, instanceSnapshot, isStalePending, phoneFromJid,
  resolveRemoteJid, safeEqual, sendFailureCode, webhookKeepsHeader, webhookPayload,
} from "../../supabase/functions/_shared/ariiatalkEvolution";
import { canRetryMessage } from "../../supabase/functions/_shared/ariiatalkLifecycle";

const now = Date.parse("2026-11-30T18:00:00Z");
const minutesAgo = (n: number) => new Date(now - n * 60000).toISOString();

describe("recebimento (webhook)", () => {
  it("pede só eventos de conversa e nunca o conteúdo das mídias", () => {
    const { webhook } = webhookPayload("https://x/functions/v1/ariiatalk-webhook", "segredo");
    expect(webhook.base64).toBe(false);
    expect(webhook.events).toEqual(["MESSAGES_UPSERT", "MESSAGES_UPDATE", "CONNECTION_UPDATE", "SEND_MESSAGE"]);
    expect(webhook.url).toBe("https://x/functions/v1/ariiatalk-webhook");
    expect(webhook.headers).toEqual({ [WEBHOOK_TOKEN_HEADER]: "segredo" });
  });
  it("leva o token no endereço só quando o cabeçalho não é guardado", () => {
    const { webhook } = webhookPayload("https://x/hook", "a b", true);
    expect(webhook.url).toBe("https://x/hook?token=a%20b");
    expect("headers" in webhook).toBe(false);
    expect(webhookKeepsHeader({ headers: { [WEBHOOK_TOKEN_HEADER]: "segredo" } }, "segredo")).toBe(true);
    expect(webhookKeepsHeader({ webhook: { headers: JSON.stringify({ [WEBHOOK_TOKEN_HEADER]: "segredo" }) } }, "segredo")).toBe(true);
    expect(webhookKeepsHeader({ url: "https://x/hook" }, "segredo")).toBe(false);
    expect(webhookKeepsHeader({ headers: { [WEBHOOK_TOKEN_HEADER]: "outro" } }, "segredo")).toBe(false);
  });
  it("só aceita o token exato", () => {
    expect(safeEqual("abc123", "abc123")).toBe(true);
    expect(safeEqual("abc124", "abc123")).toBe(false);
    expect(safeEqual("abc", "abc123")).toBe(false);
    expect(safeEqual(null, "abc123")).toBe(false);
    expect(safeEqual("", "")).toBe(false);
  });
});

describe("duplicidade de conversa", () => {
  it("usa o telefone quando o WhatsApp manda o identificador interno", () => {
    expect(resolveRemoteJid({ remoteJid: "123@lid", remoteJidAlt: "5511999990000@s.whatsapp.net" })).toBe("5511999990000@s.whatsapp.net");
    expect(resolveRemoteJid({ remoteJid: "123@lid", senderPn: "5511999990000@s.whatsapp.net" })).toBe("5511999990000@s.whatsapp.net");
    expect(resolveRemoteJid({ remoteJid: "123@lid" })).toBe("123@lid");
    expect(resolveRemoteJid({ remoteJid: "5511999990000@s.whatsapp.net", remoteJidAlt: "123@lid" })).toBe("5511999990000@s.whatsapp.net");
    expect(resolveRemoteJid({ remoteJid: "1203@g.us" })).toBe("1203@g.us");
    expect(resolveRemoteJid({})).toBeNull();
  });
});

describe("números", () => {
  it("gera o nome técnico sem acento nem espaço", () => {
    expect(instanceSlug("  Suporte São Paulo 2 ")).toBe("suporte-sao-paulo-2");
    expect(instanceSlug("!!!")).toBe("");
  });
  it("lê situação e telefone da lista do WhatsApp", () => {
    expect(instanceSnapshot({ name: "suporte", connectionStatus: "open", ownerJid: "5511999990000:7@s.whatsapp.net" }))
      .toEqual({ name: "suporte", status: "connected", telefone: "5511999990000" });
    expect(instanceSnapshot({ instance: { instanceName: "vendas", status: "close" } })).toEqual({ name: "vendas", status: "disconnected", telefone: null });
    expect(instanceSnapshot({ name: "x", connectionStatus: "estranho" })?.status).toBe("error");
    expect(instanceSnapshot({})).toBeNull();
  });
  it("aguardando leitura do código não conta como conectado", () => {
    expect(connectionStatus("connecting")).toBe("connecting");
    expect(connectionStatus("open")).toBe("connected");
    expect(connectionStatus("close")).toBe("disconnected");
    expect(phoneFromJid("123@lid")).toBeNull();
  });
});

describe("falhas e tentativas", () => {
  it("explica a falha pelo número desconectado quando é o caso", () => {
    expect(sendFailureCode("evolution_send_failed_500", "disconnected")).toBe("instance_disconnected");
    expect(sendFailureCode("evolution_send_failed_500", "connected")).toBe("evolution_send_failed_500");
    expect(sendFailureCode("conversation_instance_not_found", undefined)).toBe("conversation_instance_not_found");
  });
  it("envio interrompido há mais de 2 minutos pode ser tentado de novo; em andamento ou confirmado, não", () => {
    const base = { direcao: "saida", status: "pendente", tentativas: 0, evolution_message_id: null, enviada_em: null };
    expect(isStalePending({ ...base, criado_em: minutesAgo(3) }, now)).toBe(true);
    expect(canRetryMessage({ ...base, criado_em: minutesAgo(3) }, now)).toBe(true);
    expect(canRetryMessage({ ...base, criado_em: minutesAgo(1) }, now)).toBe(false);
    expect(canRetryMessage({ ...base, criado_em: minutesAgo(10), enviada_em: minutesAgo(1) }, now)).toBe(false);
    expect(canRetryMessage({ ...base, criado_em: minutesAgo(3), evolution_message_id: "w1" }, now)).toBe(false);
    expect(canRetryMessage({ ...base, criado_em: minutesAgo(3), tentativas: 3 }, now)).toBe(false);
    expect(canRetryMessage({ ...base, status: "enviada", criado_em: minutesAgo(3) }, now)).toBe(false);
  });
});
