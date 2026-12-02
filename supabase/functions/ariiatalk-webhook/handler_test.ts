// Rules of receiving WhatsApp events, run against an in-memory database: access, duplicates and failures.
// deno-lint-ignore-file no-explicit-any
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ariiatalkFakeDb } from "../_shared/ariiatalkFakeDb.ts";
import { WEBHOOK_TOKEN_HEADER } from "../_shared/ariiatalkEvolution.ts";
import { handleWebhook } from "./handler.ts";

const SECRET = "segredo-de-teste";
Deno.env.set("ARIIATALK_WEBHOOK_SECRET", SECRET);
Deno.env.delete("EVOLUTION_API_URL"); // no call to WhatsApp may leave a test

const INSTANCE = { id: "11111111-1111-4111-8111-111111111111", evolution_instance_name: "suporte", equipe_id: 4, status: "connected", telefone: null };
const PHONE = "5511999990001@s.whatsapp.net";
const db0 = (extra: Record<string, any[]> = {}) => ariiatalkFakeDb({ ariiatalk_instancias: [INSTANCE], ariiatalk_conversas: [], ariiatalk_mensagens: [], ariiatalk_eventos: [], contatos: [], ...extra });

function request(body: unknown, init: { token?: string | null; method?: string; tokenInUrl?: boolean } = {}) {
  const token = init.token === undefined ? SECRET : init.token;
  const url = `https://x.test/functions/v1/ariiatalk-webhook${init.tokenInUrl && token ? `?token=${token}` : ""}`;
  return new Request(url, {
    method: init.method ?? "POST",
    headers: { "Content-Type": "application/json", ...(token && !init.tokenInUrl ? { [WEBHOOK_TOKEN_HEADER]: token } : {}) },
    ...(init.method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
}
const upsert = (id: string, message: any, key: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  event: "messages.upsert", instance: "suporte",
  data: { key: { id, remoteJid: PHONE, fromMe: false, ...key }, pushName: "Marcos", messageTimestamp: 1796000000, message, ...extra },
});
const text = (id: string, body: string, key: Record<string, unknown> = {}) => upsert(id, { conversation: body }, key);
async function send(db: any, body: unknown, init?: Parameters<typeof request>[1]) {
  const response = await handleWebhook(request(body, init), db);
  return { status: response.status, body: await response.json() };
}

Deno.test("acesso: sem o segredo, com segredo errado ou por GET nada é aceito nem gravado", async () => {
  const db = db0();
  assertEquals((await send(db, text("A1", "Oi"), { token: null })).status, 401);
  assertEquals((await send(db, text("A1", "Oi"), { token: "errado" })).status, 401);
  assertEquals((await send(db, text("A1", "Oi"), { token: SECRET + "x" })).status, 401);
  assertEquals((await send(db, null, { method: "GET" })).status, 405);
  assertEquals(db.tables.ariiatalk_mensagens.length, 0);
  assertEquals(db.log.length, 0, "nenhuma consulta ao banco antes de conferir o segredo");
});

Deno.test("acesso: o segredo vale no cabeçalho e também no endereço", async () => {
  const db = db0();
  assertEquals((await send(db, text("A1", "Oi"))).body.processed, 1);
  assertEquals((await send(db, text("A2", "Oi de novo"), { tokenInUrl: true })).body.processed, 1);
});

Deno.test("número que o Ariia não gerencia: responde 2xx e não grava nada", async () => {
  const db = db0();
  const result = await send(db, { ...text("A1", "Oi"), instance: "numero-de-outro-sistema" });
  assertEquals([result.status, result.body.ignored], [200, true]);
  assertEquals(db.tables.ariiatalk_conversas.length + db.tables.ariiatalk_mensagens.length, 0);
});

Deno.test("mensagem nova cria a conversa na equipe do número e guarda a mensagem", async () => {
  const db = db0();
  assertEquals((await send(db, text("A1", "Bom dia"))).body, { received: true, processed: 1, ignored: 0 });
  const [conversation] = db.tables.ariiatalk_conversas;
  assertEquals([conversation.remote_jid, conversation.equipe_id, conversation.nome_contato, conversation.ultima_mensagem], [PHONE, 4, "Marcos", "Bom dia"]);
  assertEquals(db.tables.ariiatalk_mensagens.map((m) => [m.direcao, m.status, m.conteudo]), [["entrada", "recebida", "Bom dia"]]);
});

Deno.test("duplicidade: o mesmo evento entregue duas vezes vira uma mensagem só e não mexe de novo na conversa", async () => {
  const db = db0();
  await send(db, text("A1", "Bom dia"));
  const before = structuredClone(db.tables.ariiatalk_conversas[0]);
  assertEquals((await send(db, text("A1", "Bom dia"))).body, { received: true, processed: 0, ignored: 1 });
  assertEquals((await send(db, text("A1", "Bom dia"))).body.ignored, 1);
  assertEquals(db.tables.ariiatalk_mensagens.length, 1);
  assertEquals(db.tables.ariiatalk_conversas, [before]);
});

Deno.test("duplicidade: duas entregas simultâneas do mesmo evento guardam uma mensagem só", async () => {
  const db = db0();
  const results = await Promise.all([send(db, text("A1", "Bom dia")), send(db, text("A1", "Bom dia"))]);
  assert(results.every((r) => r.status === 200));
  assertEquals(db.tables.ariiatalk_mensagens.length, 1);
  assertEquals(db.tables.ariiatalk_conversas.length, 1);
});

Deno.test("duplicidade: várias mensagens da mesma pessoa ficam em uma conversa só, mesmo com o endereço interno (@lid)", async () => {
  const db = db0();
  await send(db, text("A1", "Bom dia"));
  await send(db, text("A2", "Tudo bem?"));
  await send(db, text("A3", "Alô", { remoteJid: "99887766554433@lid", remoteJidAlt: PHONE }));
  assertEquals(db.tables.ariiatalk_conversas.length, 1);
  assertEquals(db.tables.ariiatalk_mensagens.length, 3);
  assertEquals(db.tables.ariiatalk_conversas[0].ultima_mensagem, "Alô");
});

Deno.test("mensagem em conversa resolvida reabre a mesma conversa, com registro no histórico", async () => {
  const db = db0();
  await send(db, text("A1", "Bom dia"));
  const id = db.tables.ariiatalk_conversas[0].id;
  Object.assign(db.tables.ariiatalk_conversas[0], { status: "resolvida", resolvida_em: "2026-11-30T10:00:00Z", resolvida_por: 7 });
  await send(db, text("A2", "Voltou a dar problema"));
  assertEquals(db.tables.ariiatalk_conversas.length, 1);
  assertEquals([db.tables.ariiatalk_conversas[0].id, db.tables.ariiatalk_conversas[0].status, db.tables.ariiatalk_conversas[0].resolvida_em], [id, "aberta", null]);
  assertEquals(db.tables.ariiatalk_eventos.map((e) => e.tipo), ["reabertura"]);
});

Deno.test("duplicidade: o eco de uma mensagem enviada pelo Ariia se junta à mensagem já guardada, com texto limpo e autor", async () => {
  const db = db0();
  await send(db, text("A1", "Bom dia"));
  const conversation = db.tables.ariiatalk_conversas[0];
  db.tables.ariiatalk_mensagens.push({
    id: "m-saida", conversa_id: conversation.id, instancia_id: INSTANCE.id, direcao: "saida", tipo: "texto", conteudo: "Já vejo", texto_whatsapp: "Ana:\n\nJá vejo",
    assinatura: "Ana", status: "pendente", enviado_por: 7, autor_nome: "Ana Admin", evolution_message_id: null, tentativas: 0, criado_em: new Date().toISOString(),
  });
  const result = await send(db, text("B1", "Ana:\n\nJá vejo", { fromMe: true }));
  assertEquals(result.body.processed, 1);
  assertEquals(db.tables.ariiatalk_mensagens.length, 2, "o eco não vira uma terceira mensagem");
  const sent = db.tables.ariiatalk_mensagens.find((m) => m.id === "m-saida")!;
  assertEquals([sent.evolution_message_id, sent.status, sent.conteudo, sent.autor_nome], ["B1", "enviada", "Já vejo", "Ana Admin"]);
});

Deno.test("mensagem digitada direto no celular do número entra como enviada, sem autor do Ariia", async () => {
  const db = db0();
  await send(db, text("A1", "Bom dia"));
  await send(db, text("B9", "Respondi pelo celular", { fromMe: true }));
  const message = db.tables.ariiatalk_mensagens.find((m) => m.evolution_message_id === "B9")!;
  assertEquals([message.direcao, message.status, message.enviado_por], ["saida", "enviada", null]);
});

Deno.test("situação de entrega só avança: \"entregue\" atrasado não desfaz \"lida\", e falha tardia não derruba mensagem confirmada", async () => {
  const db = db0({ ariiatalk_mensagens: [{ id: "m1", instancia_id: INSTANCE.id, conversa_id: "c1", direcao: "saida", status: "enviada", evolution_message_id: "B1" }] });
  const update = (status: string) => send(db, { event: "messages.update", instance: "suporte", data: { key: { id: "B1" }, update: { status } } });
  await update("READ");
  assertEquals(db.tables.ariiatalk_mensagens[0].status, "lida");
  await update("DELIVERY_ACK");
  await update("SERVER_ACK");
  await update("ERROR");
  assertEquals(db.tables.ariiatalk_mensagens[0].status, "lida");
});

Deno.test("anexo: guarda só o tipo e o nome, nunca o arquivo", async () => {
  const db = db0();
  await send(db, upsert("A1", { imageMessage: { caption: "Foto do leitor", mimetype: "image/jpeg", fileLength: 2048, fileName: "leitor.jpg", jpegThumbnail: "AAAA", url: "https://mmg.whatsapp.net/x" } }, {}, { base64: "QUJDRA==" }));
  const [message] = db.tables.ariiatalk_mensagens;
  assertEquals([message.tipo, message.anexo_tipo, message.anexo_nome, message.conteudo], ["anexo", "foto", "leitor.jpg", "Foto do leitor"]);
  const stored = JSON.stringify({ ...message, evolution_key: undefined });
  assert(!stored.includes("QUJDRA==") && !stored.includes("AAAA") && !stored.includes("mmg.whatsapp.net"), "nenhum conteúdo de mídia guardado");
});

Deno.test("reações, avisos do WhatsApp e status não viram mensagem", async () => {
  const db = db0();
  assertEquals((await send(db, upsert("A1", { reactionMessage: { text: "👍" } }))).body.ignored, 1);
  assertEquals((await send(db, text("A2", "story", { remoteJid: "status@broadcast" }))).body.ignored, 1);
  assertEquals((await send(db, { event: "presence.update", instance: "suporte", data: {} })).body.ignored, true);
  assertEquals(db.tables.ariiatalk_mensagens.length, 0);
});

Deno.test("grupo: uma conversa por grupo, com o nome de quem escreveu, e o grupo vira contato uma vez só", async () => {
  const db = db0();
  const group = "120363000000000001@g.us";
  await send(db, text("G1", "Alguém confirma a visita?", { remoteJid: group, participant: "5511988887777@s.whatsapp.net" }));
  await send(db, text("G2", "Confirmo", { remoteJid: group, participant: "5511977776666@s.whatsapp.net" }));
  assertEquals(db.tables.ariiatalk_conversas.length, 1);
  assertEquals(db.tables.ariiatalk_conversas[0].is_grupo, true);
  assertEquals(db.tables.ariiatalk_mensagens.map((m) => m.remetente_jid), ["5511988887777@s.whatsapp.net", "5511977776666@s.whatsapp.net"]);
  assertEquals(db.tables.contatos.filter((c) => c.whatsapp_grupo_jid === group).length, 1);
});

Deno.test("falha: banco indisponível responde erro (o WhatsApp reenvia) e a nova entrega não duplica nada", async () => {
  const db = db0();
  db.failNext("insert", "ariiatalk_mensagens");
  const failed = await send(db, text("A1", "Bom dia"));
  assertEquals([failed.status, failed.body.error], [500, "message_insert_failed"]);
  assertEquals(db.tables.ariiatalk_mensagens.length, 0);
  assertEquals(db.tables.ariiatalk_conversas[0].ultima_mensagem, null, "a prévia só muda depois que a mensagem é guardada");
  assertEquals((await send(db, text("A1", "Bom dia"))).body.processed, 1);
  assertEquals([db.tables.ariiatalk_conversas.length, db.tables.ariiatalk_mensagens.length], [1, 1]);
  assertEquals(db.tables.ariiatalk_conversas[0].ultima_mensagem, "Bom dia");
});

Deno.test("falha: corpo inválido responde erro sem gravar nada", async () => {
  const db = db0();
  const response = await handleWebhook(new Request("https://x.test/", { method: "POST", headers: { [WEBHOOK_TOKEN_HEADER]: SECRET }, body: "Olá, isto não é JSON" }), db as any);
  assertEquals(response.status, 500);
  assertEquals((await response.json()).error, "internal_error");
  assertEquals(db.log.length, 0);
});

Deno.test("conexão do número: abrir e fechar atualizam a situação e o telefone", async () => {
  const db = db0();
  await send(db, { event: "connection.update", instance: "suporte", data: { state: "open", wuid: "5511999990000:12@s.whatsapp.net" } });
  assertEquals([db.tables.ariiatalk_instancias[0].status, db.tables.ariiatalk_instancias[0].telefone], ["connected", "5511999990000"]);
  await send(db, { event: "connection.update", instance: "suporte", data: { state: "close" } });
  assertEquals([db.tables.ariiatalk_instancias[0].status, db.tables.ariiatalk_instancias[0].telefone], ["disconnected", "5511999990000"]);
});

// ---- Files kept in the server's MinIO ----
const MINIO = { MINIO_ENDPOINT: "https://s3.teste.com.br", MINIO_BUCKET: "evolution", MINIO_ACCESS_KEY: "chave", MINIO_SECRET_KEY: "segredo" };
function withMinio<T>(run: () => Promise<T>): Promise<T> {
  for (const [k, v] of Object.entries(MINIO)) Deno.env.set(k, v);
  return run().finally(() => { for (const k of Object.keys(MINIO)) Deno.env.delete(k); });
}
const photo = (id: string, mediaUrl?: string, key: Record<string, unknown> = {}) =>
  upsert(id, { imageMessage: { mimetype: "image/jpeg", caption: "Veja", fileLength: 2048 }, ...(mediaUrl ? { mediaUrl } : {}) }, key);

Deno.test("arquivo recebido: guarda só o caminho no MinIO, nunca o arquivo nem o endereço temporário", async () => {
  await withMinio(async () => {
    const db = db0();
    const calls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = ((input: any) => { calls.push(String(input)); return Promise.resolve(new Response("x")); }) as typeof fetch;
    try {
      await send(db, photo("F1", "http://minio:9000/evolution/inst-1/5511999990001%40s.whatsapp.net/imageMessage/F1.jpeg?X-Amz-Signature=abc"));
    } finally { globalThis.fetch = original; }
    const [message] = db.tables.ariiatalk_mensagens;
    assertEquals([message.tipo, message.anexo_tipo, message.anexo_mime, message.anexo_tamanho, message.conteudo], ["anexo", "foto", "image/jpeg", 2048, "Veja"]);
    assertEquals(message.anexo_chave, "inst-1/5511999990001@s.whatsapp.net/imageMessage/F1.jpeg");
    assert(!JSON.stringify(message).includes("X-Amz-Signature"));
    assertEquals(calls.length, 0, "receber um arquivo não baixa nada");
  });
});

Deno.test("arquivo recebido de outro lugar ou sem MinIO configurado: fica só o aviso, sem caminho", async () => {
  const semMinio = db0();
  await send(semMinio, photo("F1", "http://minio:9000/evolution/inst-1/x/imageMessage/F1.jpeg"));
  assertEquals(semMinio.tables.ariiatalk_mensagens[0].anexo_chave, null);
  await withMinio(async () => {
    const db = db0();
    await send(db, photo("F2", "https://outro-servidor.com/outro/F2.jpeg"));
    await send(db, photo("F3"));
    assertEquals(db.tables.ariiatalk_mensagens.map((m: any) => m.anexo_chave), [null, null]);
  });
});

Deno.test("arquivo enviado pelo Ariia: o eco do WhatsApp confirma a mesma mensagem, sem duplicar", async () => {
  const conversation = { id: "22222222-2222-4222-8222-222222222222", instancia_id: INSTANCE.id, remote_jid: PHONE, status: "em_atendimento", nome_contato: "Marcos", contato_id: null };
  const pending = {
    id: "33333333-3333-4333-8333-333333333333", conversa_id: conversation.id, instancia_id: INSTANCE.id, direcao: "saida", tipo: "anexo",
    anexo_tipo: "foto", anexo_chave: "ariiatalk/envios/c/u/foto.jpg", status: "pendente", enviado_por: 7, evolution_message_id: null, criado_em: new Date().toISOString(),
  };
  const db = db0({ ariiatalk_conversas: [conversation], ariiatalk_mensagens: [pending] });
  assertEquals((await send(db, photo("ECO1", undefined, { fromMe: true }))).body.processed, 1);
  assertEquals(db.tables.ariiatalk_mensagens.length, 1);
  const [message] = db.tables.ariiatalk_mensagens;
  assertEquals([message.status, message.evolution_message_id, message.anexo_chave], ["enviada", "ECO1", "ariiatalk/envios/c/u/foto.jpg"]);
});
