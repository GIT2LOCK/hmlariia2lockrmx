// Rules of sending messages, run against an in-memory database and a pretend WhatsApp service: failures, retries and duplicates.
// deno-lint-ignore-file no-explicit-any
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ariiatalkFakeDb } from "../_shared/ariiatalkFakeDb.ts";
import { handleMessages } from "./handler.ts";

Deno.env.set("EVOLUTION_API_URL", "https://whatsapp.test");
Deno.env.set("EVOLUTION_API_KEY", "chave-de-teste");

const INSTANCE = "11111111-1111-4111-8111-111111111111";
const CONVERSATION = "22222222-2222-4222-8222-222222222222";
const MESSAGE = "33333333-3333-4333-8333-333333333333";
const ana = { id: 7, nome: "Ana Admin" };
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

function db0(conversation: Record<string, unknown> = {}, messages: any[] = [], instanceStatus = "connected") {
  return ariiatalkFakeDb({
    ariiatalk_instancias: [{ id: INSTANCE, evolution_instance_name: "suporte", status: instanceStatus }],
    ariiatalk_conversas: [{ id: CONVERSATION, instancia_id: INSTANCE, remote_jid: "5511999990001@s.whatsapp.net", status: "aberta", responsavel_id: null, primeira_resposta_em: null, ultima_mensagem: "Bom dia", ultima_mensagem_em: minutesAgo(5), ...conversation }],
    ariiatalk_mensagens: messages,
    ariiatalk_assinaturas: [{ usuario_id: 7, assinatura: "Ana" }],
    ariiatalk_eventos: [], ariiatalk_leituras: [], ariiatalk_mensagem_anotacoes: [],
  });
}
const failed = (extra: Record<string, unknown> = {}) => ({
  id: MESSAGE, conversa_id: CONVERSATION, instancia_id: INSTANCE, direcao: "saida", tipo: "texto", conteudo: "Já vejo", texto_whatsapp: "Ana:\n\nJá vejo",
  status: "erro", tentativas: 1, erro_codigo: "evolution_request_failed", enviado_por: 7, autor_nome: "Ana Admin", evolution_message_id: null, enviada_em: null, criado_em: minutesAgo(4), ...extra,
});

/** Replaces the WhatsApp service for one test; returns what was sent to it. */
function whatsapp(answer: (call: { url: string; body: any }) => Response | Promise<Response>) {
  const calls: Array<{ url: string; body: any }> = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const call = { url: String(input), body: init?.body ? JSON.parse(init.body) : null };
    calls.push(call);
    return await answer(call);
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}
const accepted = (id = "B1") => () => Response.json({ key: { id, remoteJid: "5511999990001@s.whatsapp.net", fromMe: true } });
async function act(db: any, body: Record<string, unknown>, caller = ana) {
  const response = await handleMessages(db, caller, body);
  return { status: response.status, body: await response.json() };
}

Deno.test("envio aceito: vai ao WhatsApp com assinatura, fica guardado sem ela, e quem enviou assume a conversa", async () => {
  const db = db0();
  const wa = whatsapp(accepted());
  try {
    const result = await act(db, { action: "send", conversa_id: CONVERSATION, texto: "Já vejo" });
    assertEquals(result.status, 200);
    assertEquals(wa.calls.length, 1);
    assert(wa.calls[0].url.endsWith("/message/sendText/suporte"));
    assertEquals(wa.calls[0].body, { number: "5511999990001", text: "Ana:\n\nJá vejo" });
    const [message] = db.tables.ariiatalk_mensagens;
    assertEquals([message.status, message.tentativas, message.conteudo, message.evolution_message_id, message.autor_nome], ["enviada", 1, "Já vejo", "B1", "Ana Admin"]);
    const [conversation] = db.tables.ariiatalk_conversas;
    assertEquals([conversation.status, conversation.responsavel_id, conversation.ultima_mensagem], ["em_atendimento", 7, "Já vejo"]);
    assert(conversation.primeira_resposta_em);
    assertEquals(db.tables.ariiatalk_eventos.map((e) => e.tipo).sort(), ["responsavel", "status"]);
  } finally { wa.restore(); }
});

Deno.test("falha: o WhatsApp recusa — a mensagem fica marcada com falha e a conversa não muda", async () => {
  const db = db0();
  const wa = whatsapp(() => new Response("erro", { status: 500 }));
  try {
    const result = await act(db, { action: "send", conversa_id: CONVERSATION, texto: "Já vejo" });
    assertEquals([result.status, result.body.error], [502, "evolution_send_failed_500"]);
    const [message] = db.tables.ariiatalk_mensagens;
    assertEquals([message.status, message.tentativas, message.erro_codigo], ["erro", 1, "evolution_send_failed_500"]);
    assertEquals(result.body.message.id, message.id, "a tela recebe a mensagem com falha para oferecer nova tentativa");
    const [conversation] = db.tables.ariiatalk_conversas;
    assertEquals([conversation.status, conversation.responsavel_id, conversation.ultima_mensagem, conversation.primeira_resposta_em], ["aberta", null, "Bom dia", null]);
  } finally { wa.restore(); }
});

Deno.test("falha: o WhatsApp não responde e o número está desconectado — o motivo informado é o número desconectado", async () => {
  const db = db0({}, [], "disconnected");
  const wa = whatsapp(() => { throw new TypeError("network down"); });
  try {
    const result = await act(db, { action: "send", conversa_id: CONVERSATION, texto: "Já vejo" });
    assertEquals([result.status, result.body.error], [502, "instance_disconnected"]);
    assertEquals(db.tables.ariiatalk_mensagens[0].erro_codigo, "instance_disconnected");
  } finally { wa.restore(); }
});

Deno.test("falha: serviço do WhatsApp sem configuração não tenta enviar e marca a falha", async () => {
  const db = db0();
  const url = Deno.env.get("EVOLUTION_API_URL")!;
  Deno.env.delete("EVOLUTION_API_URL");
  const wa = whatsapp(accepted());
  try {
    const result = await act(db, { action: "send", conversa_id: CONVERSATION, texto: "Já vejo" });
    assertEquals([result.status, result.body.error, wa.calls.length], [503, "evolution_secrets_not_configured", 0]);
    assertEquals(db.tables.ariiatalk_mensagens[0].status, "erro");
  } finally { wa.restore(); Deno.env.set("EVOLUTION_API_URL", url); }
});

Deno.test("falha tardia não derruba mensagem que o WhatsApp já confirmou", async () => {
  const db = db0();
  // While the send call is still waiting, the webhook confirms delivery; then the call itself fails.
  const wa = whatsapp(() => {
    Object.assign(db.tables.ariiatalk_mensagens[0], { status: "entregue", evolution_message_id: "B1" });
    return new Response("timeout", { status: 504 });
  });
  try {
    const result = await act(db, { action: "send", conversa_id: CONVERSATION, texto: "Já vejo" });
    assertEquals([result.status, result.body.success, result.body.message.status], [200, true, "entregue"]);
    assertEquals(db.tables.ariiatalk_mensagens[0].status, "entregue");
  } finally { wa.restore(); }
});

Deno.test("nova tentativa: reenvia a mesma mensagem, sem criar outra, e conta a tentativa", async () => {
  const db = db0({}, [failed()]);
  const wa = whatsapp(accepted("B2"));
  try {
    const result = await act(db, { action: "retry", conversa_id: CONVERSATION, mensagem_id: MESSAGE });
    assertEquals(result.status, 200);
    assertEquals(db.tables.ariiatalk_mensagens.length, 1);
    const [message] = db.tables.ariiatalk_mensagens;
    assertEquals([message.status, message.tentativas, message.erro_codigo, message.evolution_message_id], ["enviada", 2, null, "B2"]);
    assertEquals(wa.calls[0].body.text, "Ana:\n\nJá vejo");
  } finally { wa.restore(); }
});

Deno.test("nova tentativa: no máximo 3 — a quarta é recusada sem chamar o WhatsApp", async () => {
  const db = db0({}, [failed({ tentativas: 3 })]);
  const wa = whatsapp(accepted());
  try {
    const result = await act(db, { action: "retry", conversa_id: CONVERSATION, mensagem_id: MESSAGE });
    assertEquals([result.status, result.body.error, wa.calls.length], [409, "retry_not_allowed", 0]);
    assertEquals(db.tables.ariiatalk_mensagens[0].tentativas, 3);
  } finally { wa.restore(); }
});

Deno.test("duplicidade: dois cliques em \"Tentar de novo\" enviam uma vez só", async () => {
  const db = db0({}, [failed()]);
  const wa = whatsapp(accepted("B2"));
  try {
    const body = { action: "retry", conversa_id: CONVERSATION, mensagem_id: MESSAGE };
    const results = await Promise.all([act(db, body), act(db, body)]);
    assertEquals(results.map((r) => r.status).sort(), [200, 409]);
    assertEquals(wa.calls.length, 1);
    assertEquals(db.tables.ariiatalk_mensagens[0].tentativas, 2);
  } finally { wa.restore(); }
});

Deno.test("duplicidade: mensagem já enviada ou ainda em envio não pode ser reenviada; envio interrompido há mais de 2 minutos pode", async () => {
  const wa = whatsapp(accepted("B3"));
  try {
    const body = { action: "retry", conversa_id: CONVERSATION, mensagem_id: MESSAGE };
    const sent = db0({}, [failed({ status: "enviada", erro_codigo: null, evolution_message_id: "B1" })]);
    assertEquals((await act(sent, body)).status, 409);
    const sending = db0({}, [failed({ status: "pendente", erro_codigo: null, tentativas: 0, enviada_em: minutesAgo(0.2) })]);
    assertEquals((await act(sending, body)).status, 409);
    assertEquals(wa.calls.length, 0);
    const interrupted = db0({}, [failed({ status: "pendente", erro_codigo: null, tentativas: 0, enviada_em: minutesAgo(3) })]);
    assertEquals((await act(interrupted, body)).status, 200);
    assertEquals([wa.calls.length, interrupted.tables.ariiatalk_mensagens[0].status], [1, "enviada"]);
  } finally { wa.restore(); }
});

Deno.test("nova tentativa só vale para mensagem da própria conversa", async () => {
  const db = db0({}, [failed()]);
  const wa = whatsapp(accepted());
  try {
    const result = await act(db, { action: "retry", conversa_id: "44444444-4444-4444-8444-444444444444", mensagem_id: MESSAGE });
    assertEquals([result.status, wa.calls.length], [404, 0]);
  } finally { wa.restore(); }
});

Deno.test("nota interna: nunca vai ao WhatsApp e não muda a prévia nem o responsável da conversa", async () => {
  const db = db0();
  const wa = whatsapp(accepted());
  try {
    const result = await act(db, { action: "note", conversa_id: CONVERSATION, texto: "Cliente já reiniciou o equipamento" });
    assertEquals([result.status, wa.calls.length], [200, 0]);
    const [note] = db.tables.ariiatalk_mensagens;
    assertEquals([note.direcao, note.tipo, note.enviado_por], ["interna", "nota", 7]);
    const [conversation] = db.tables.ariiatalk_conversas;
    assertEquals([conversation.ultima_mensagem, conversation.responsavel_id, conversation.status], ["Bom dia", null, "aberta"]);
  } finally { wa.restore(); }
});

Deno.test("entradas inválidas são recusadas sem gravar nem enviar", async () => {
  const db = db0();
  const wa = whatsapp(accepted());
  try {
    assertEquals((await act(db, { action: "send", conversa_id: CONVERSATION, texto: "   " })).status, 400);
    assertEquals((await act(db, { action: "send", conversa_id: "não-é-id", texto: "Oi" })).status, 400);
    assertEquals((await act(db, { action: "send", conversa_id: CONVERSATION, texto: "x".repeat(4001) })).status, 400);
    assertEquals((await act(db, { action: "send", conversa_id: "44444444-4444-4444-8444-444444444444", texto: "Oi" })).status, 404);
    assertEquals((await act(db, { action: "apagar_tudo" })).status, 400);
    assertEquals([db.tables.ariiatalk_mensagens.length, wa.calls.length], [0, 0]);
  } finally { wa.restore(); }
});

Deno.test("abrir a conversa marca como lida só para quem abriu e preserva a favorita", async () => {
  const db = db0();
  db.tables.ariiatalk_leituras.push({ conversa_id: CONVERSATION, usuario_id: 7, favorita: true, lido_em: null }, { conversa_id: CONVERSATION, usuario_id: 8, favorita: false, lido_em: null });
  const result = await act(db, { action: "history", conversa_id: CONVERSATION });
  assertEquals(result.status, 200);
  const mine = db.tables.ariiatalk_leituras.find((l) => l.usuario_id === 7)!;
  const other = db.tables.ariiatalk_leituras.find((l) => l.usuario_id === 8)!;
  assert(mine.lido_em && mine.favorita === true);
  assertEquals(other.lido_em, null);
});

// ---- Files kept in the server's MinIO ----
// ---- Files kept in the private Storage bucket ----
const FILE_KEY = `envios/${CONVERSATION}/u-1/foto.jpg`;
const fileBody = (extra: Record<string, unknown> = {}) => ({ action: "send", conversa_id: CONVERSATION, texto: "Segue a foto", anexo: { chave: FILE_KEY, nome: "foto.jpg", mime: "image/jpeg" }, ...extra });
const put = (db: any, key: string, size: number) => db.files.set(key, { bytes: new Uint8Array(size), contentType: "image/jpeg" });

Deno.test("anexo: o envio vai para a pasta da própria conversa no Storage, com limite de 20 MB", async () => {
  const db = db0();
  const ok = await act(db, { action: "upload_url", conversa_id: CONVERSATION, nome: "Foto da loja.jpg", mime: "image/jpeg", tamanho: 1000, miniatura: true });
  assertEquals(ok.status, 200);
  assert(ok.body.chave.startsWith(`envios/${CONVERSATION}/`) && ok.body.chave.endsWith("/Foto_da_loja.jpg"));
  assert(ok.body.token && ok.body.miniatura.chave.startsWith(`miniaturas/envios/${CONVERSATION}/`) && ok.body.miniatura.chave.endsWith(".jpg"));
  assertEquals((await act(db, { action: "upload_url", conversa_id: CONVERSATION, nome: "a.pdf", mime: "application/pdf", tamanho: 10 })).body.miniatura, null);
  assertEquals((await act(db, { action: "upload_url", conversa_id: CONVERSATION, nome: "v.mp4", mime: "video/mp4", tamanho: 20 * 1024 * 1024 + 1 })).body.error, "file_too_large");
  assertEquals((await act(db, { action: "upload_url", conversa_id: "99999999-9999-4999-8999-999999999999", nome: "a.jpg", mime: "image/jpeg", tamanho: 10 })).status, 404);
});

Deno.test("anexo: o WhatsApp recebe um endereço temporário do arquivo e a legenda assinada; a tela não recebe caminho nem endereço", async () => {
  const db = db0();
  put(db, FILE_KEY, 2048);
  const wa = whatsapp(accepted("M1"));
  try {
    const result = await act(db, fileBody({ anexo: { chave: FILE_KEY, nome: "foto.jpg", mime: "image/jpeg", miniatura: true } }));
    assertEquals(result.status, 200);
    assertEquals(wa.calls.length, 1, "só o pedido ao WhatsApp");
    const sent = wa.calls[0];
    assert(sent.url.endsWith("/message/sendMedia/suporte"));
    assertEquals([sent.body.mediatype, sent.body.caption, sent.body.fileName, sent.body.mimetype], ["image", "Ana:\n\nSegue a foto", "foto.jpg", "image/jpeg"]);
    assert(sent.body.media.startsWith(`https://storage.test/object/sign/ariiatalk-attachments/${FILE_KEY}?token=`));
    const [message] = db.tables.ariiatalk_mensagens;
    assertEquals([message.tipo, message.anexo_tipo, message.anexo_chave, message.anexo_tamanho, message.anexo_estado, message.conteudo, message.status],
      ["anexo", "foto", FILE_KEY, 2048, "guardado", "Segue a foto", "enviada"]);
    assertEquals(message.anexo_miniatura, `miniaturas/envios/${CONVERSATION}/u-1.jpg`);
    const shown = result.body.message;
    assertEquals([shown.anexo_chave, shown.anexo_miniatura, shown.anexo_url, shown.tem_miniatura, shown.anexo_estado], [undefined, undefined, undefined, true, "guardado"]);
  } finally { wa.restore(); }
});

Deno.test("anexo sem legenda: vai sem texto e sem assinatura, e a lista mostra o aviso de anexo", async () => {
  const db = db0();
  put(db, FILE_KEY, 500);
  const wa = whatsapp(accepted("M1"));
  try {
    assertEquals((await act(db, fileBody({ texto: "" }))).status, 200);
    assertEquals("caption" in wa.calls[0].body, false);
    assertEquals(db.tables.ariiatalk_mensagens[0].conteudo, null);
    assertEquals(db.tables.ariiatalk_conversas[0].ultima_mensagem, "Anexo enviado (foto): foto.jpg");
  } finally { wa.restore(); }
});

Deno.test("anexo: arquivo de outra conversa, de outra pasta, ausente ou acima de 20 MB não é enviado", async () => {
  const db = db0();
  const wa = whatsapp(accepted("M1"));
  try {
    const other = await act(db, fileBody({ anexo: { chave: "envios/44444444-4444-4444-8444-444444444444/u/foto.jpg", nome: "foto.jpg", mime: "image/jpeg" } }));
    assertEquals(other.body.error, "invalid_file");
    assertEquals((await act(db, fileBody({ anexo: { chave: `recebidos/01/${"01".repeat(32)}`, nome: "a.jpg", mime: "image/jpeg" } }))).body.error, "invalid_file");
    assertEquals((await act(db, fileBody())).body.error, "file_not_uploaded");
    put(db, FILE_KEY, 20 * 1024 * 1024 + 1);
    assertEquals((await act(db, fileBody())).body.error, "file_too_large");
    db.setStorageDown(true);
    assertEquals((await act(db, fileBody())).body.error, "media_unreachable");
    assertEquals([db.tables.ariiatalk_mensagens.length, wa.calls.length], [0, 0]);
  } finally { wa.restore(); }
});

Deno.test("anexo com falha: nova tentativa reenvia o mesmo arquivo, sem novo upload", async () => {
  const db = db0();
  put(db, FILE_KEY, 500);
  let wa = whatsapp(() => new Response("erro", { status: 500 }));
  try { assertEquals((await act(db, fileBody())).status, 502); } finally { wa.restore(); }
  const [message] = db.tables.ariiatalk_mensagens;
  assertEquals([message.status, message.tentativas], ["erro", 1]);
  wa = whatsapp(accepted("M1"));
  try {
    assertEquals((await act(db, { action: "retry", conversa_id: CONVERSATION, mensagem_id: message.id })).status, 200);
    assert(wa.calls[0].body.media.includes(FILE_KEY));
    assertEquals([message.status, message.tentativas, db.files.size], ["enviada", 2, 1]);
  } finally { wa.restore(); }
});

const stored = (id: string, extra: Record<string, unknown>) => ({
  id, conversa_id: CONVERSATION, instancia_id: INSTANCE, direcao: "entrada", tipo: "anexo", conteudo: null, status: "recebida", tentativas: 0,
  anexo_tipo: "foto", anexo_nome: null, anexo_mime: "image/jpeg", criado_em: minutesAgo(3), evolution_key: { id, remoteJid: "5511999990001@s.whatsapp.net" }, ...extra,
});
const P1 = "55555555-5555-4555-8555-555555555551", P2 = "55555555-5555-4555-8555-555555555552", P3 = "55555555-5555-4555-8555-555555555553", P4 = "55555555-5555-4555-8555-555555555554";

Deno.test("histórico: traz só a descrição dos arquivos — nenhum endereço é criado e nada é baixado ao abrir a conversa", async () => {
  const db = db0({}, [
    stored(P1, { anexo_chave: "recebidos/aa/a", anexo_estado: "guardado", anexo_miniatura: "miniaturas/recebidos/a.jpg" }),
    stored(P2, { anexo_estado: "falha", criado_em: minutesAgo(2) }),
    stored(P3, { anexo_estado: null, criado_em: minutesAgo(1) }),
  ]);
  const wa = whatsapp(accepted());
  try {
    const { body } = await act(db, { action: "history", conversa_id: CONVERSATION });
    assertEquals(body.messages.map((m: any) => [m.anexo_estado, m.tem_miniatura, m.anexo_chave, m.anexo_miniatura, m.anexo_url]),
      [["guardado", true, undefined, undefined, undefined], ["falha", false, undefined, undefined, undefined], [null, false, undefined, undefined, undefined]]);
    assertEquals([db.storageLog.length, wa.calls.length], [0, 0]);
  } finally { wa.restore(); }
});

Deno.test("miniaturas: um pedido só para todas as da tela, apenas da própria conversa", async () => {
  const db = db0({}, [
    stored(P1, { anexo_chave: "recebidos/aa/a", anexo_estado: "guardado", anexo_miniatura: "miniaturas/recebidos/a.jpg" }),
    stored(P2, { anexo_chave: "recebidos/bb/b", anexo_estado: "guardado", anexo_miniatura: "miniaturas/recebidos/b.jpg" }),
    stored(P3, { anexo_chave: "recebidos/cc/c", anexo_estado: "guardado" }),
    stored(P4, { conversa_id: "44444444-4444-4444-8444-444444444444", anexo_miniatura: "miniaturas/recebidos/outra.jpg" }),
  ]);
  for (const k of ["a", "b", "outra"]) put(db, `miniaturas/recebidos/${k}.jpg`, 300);
  const { body } = await act(db, { action: "thumb_urls", conversa_id: CONVERSATION, mensagem_ids: [P1, P2, P3, P4] });
  assertEquals(Object.keys(body.urls).sort(), [P1, P2]);
  assert(body.urls[P1].includes("miniaturas/recebidos/a.jpg") && body.validade_s === 3600);
  assertEquals(db.storageLog, ["sign-many:2"]);
});

Deno.test("abrir arquivo: endereço temporário só a pedido; dois atendentes abrem o mesmo arquivo sem buscá-lo de novo no WhatsApp", async () => {
  const db = db0({}, [stored(P1, { anexo_chave: "recebidos/aa/a", anexo_estado: "guardado" }), stored(P3, { anexo_estado: null })]);
  put(db, "recebidos/aa/a", 900);
  const wa = whatsapp(accepted());
  try {
    const ana1 = await act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P1 });
    const bia = await act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P1 }, { id: 8, nome: "Bia Admin" });
    assert(ana1.body.url.includes("ariiatalk-attachments/recebidos/aa/a?token=") && bia.body.url.includes("recebidos/aa/a?token="));
    assertEquals([ana1.body.validade_s, wa.calls.length, db.files.size], [3600, 0, 1]);
    assertEquals((await act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P3 })).status, 404);
    assertEquals((await act(db, { action: "media_url", conversa_id: "44444444-4444-4444-8444-444444444444", mensagem_id: P1 })).status, 404);
  } finally { wa.restore(); }
});

Deno.test("abrir arquivo que não foi guardado na chegada: é buscado no WhatsApp uma única vez, mesmo com dois pedidos ao mesmo tempo", async () => {
  const db = db0({}, [stored(P2, { anexo_estado: "falha", anexo_estado_em: minutesAgo(1) })]);
  const wa = whatsapp((call) => call.url.includes("getBase64FromMediaMessage") ? Response.json({ base64: btoa("arquivo"), mimetype: "image/jpeg" }) : new Response("x", { status: 500 }));
  try {
    const [a, b] = await Promise.all([
      act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P2 }),
      act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P2 }, { id: 8, nome: "Bia Admin" }),
    ]);
    assertEquals([a.status, b.status].sort(), [200, 409]);
    assertEquals([a.body.error ?? b.body.error], ["media_processing"]);
    assertEquals(wa.calls.length, 1);
    assertEquals((await act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P2 })).status, 200);
    assertEquals([wa.calls.length, db.files.size, db.tables.ariiatalk_mensagens[0].anexo_estado], [1, 1, "guardado"]);
  } finally { wa.restore(); }
});

Deno.test("abrir arquivo: acima de 20 MB e falha do WhatsApp respondem o motivo, sem endereço", async () => {
  const db = db0({}, [stored(P1, { anexo_estado: "grande" }), stored(P2, { anexo_estado: "pendente" })]);
  const wa = whatsapp(() => new Response("erro", { status: 500 }));
  try {
    assertEquals((await act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P1 })).body.error, "media_too_large");
    assertEquals((await act(db, { action: "media_url", conversa_id: CONVERSATION, mensagem_id: P2 })).body.error, "media_import_failed");
  } finally { wa.restore(); }
});
