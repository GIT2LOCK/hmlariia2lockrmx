// Rules of the conversation actions, run against an in-memory database: assignment lock, access to attendants, personal folders.
// deno-lint-ignore-file no-explicit-any
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ariiatalkFakeDb } from "../_shared/ariiatalkFakeDb.ts";
import { handlers } from "./handlers.ts";

const CONVERSATION = "22222222-2222-4222-8222-222222222222";
const FOLDER = "55555555-5555-4555-8555-555555555555";
const ana = { id: 7, nome: "Ana Admin", permissao: "ADMIN" };
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

function db0(conversation: Record<string, unknown> = {}, extra: Record<string, any[]> = {}) {
  const calls: string[] = [];
  const db = ariiatalkFakeDb({
    usuarios: [{ id: 5, nome: "Bruno Tech", ativo: true, permissao: "SUPERADMIN" }, { id: 7, nome: "Ana Admin", ativo: true, permissao: "ADMIN" }, { id: 9, nome: "Vera Viewer", ativo: true, permissao: "VIEWER" }, { id: 10, nome: "Ex Admin", ativo: false, permissao: "ADMIN" }],
    ariiatalk_conversas: [{ id: CONVERSATION, status: "aberta", prioridade: "normal", responsavel_id: null, equipe_id: null, atualizado_em: minutesAgo(30), ...conversation }],
    ariiatalk_eventos: [], ariiatalk_pastas: [{ id: FOLDER, nome: "Do Bruno", criado_por: 5 }], ariiatalk_conversa_pastas: [], ariiatalk_leituras: [],
    ...extra,
  }, {
    fn_ariiatalk_listar: (args, tables) => { calls.push("listar"); return tables.ariiatalk_conversas.filter((c) => (args._conversa_id ? c.id === args._conversa_id : !args._ids || args._ids.includes(c.id))); },
    fn_ariiatalk_contadores: () => { calls.push("contadores"); return { todas: 1 }; },
  });
  return Object.assign(db, { calls });
}
async function act(db: any, action: string, body: Record<string, unknown>, caller = ana) {
  const response = await handlers[action]({ db, caller, body });
  return { status: response.status, body: await response.json() };
}

Deno.test("assumir com trava: se outro atendente assumiu antes, o segundo recebe aviso e nada é sobrescrito", async () => {
  const db = db0({ responsavel_id: 5, status: "em_atendimento" });
  // Ana's screen still showed "sem responsável"
  const result = await act(db, "assign", { conversation_id: CONVERSATION, responsavel_id: 7, esperado: null });
  assertEquals([result.status, result.body.error, result.body.responsavel_id, result.body.responsavel_nome], [409, "assignment_conflict", 5, "Bruno Tech"]);
  assertEquals(db.tables.ariiatalk_conversas[0].responsavel_id, 5);
  assertEquals(db.tables.ariiatalk_eventos.length, 0);
});

Deno.test("assumir com trava: dois atendentes ao mesmo tempo — só um fica com a conversa", async () => {
  const db = db0();
  const results = await Promise.all([
    act(db, "assign", { conversation_id: CONVERSATION, responsavel_id: 7, esperado: null }, ana),
    act(db, "assign", { conversation_id: CONVERSATION, responsavel_id: 5, esperado: null }, { id: 5, nome: "Bruno Tech", permissao: "SUPERADMIN" }),
  ]);
  assertEquals(results.map((r) => r.status).sort(), [200, 409]);
  const winner = db.tables.ariiatalk_conversas[0].responsavel_id;
  assertEquals(db.tables.ariiatalk_eventos.filter((e) => e.tipo === "responsavel").map((e) => e.dados.para), [winner]);
});

Deno.test("assumir conversa aberta inicia o atendimento e registra no histórico", async () => {
  const db = db0();
  const result = await act(db, "assign", { conversation_id: CONVERSATION, responsavel_id: 7, esperado: null });
  assertEquals(result.status, 200);
  assertEquals([db.tables.ariiatalk_conversas[0].responsavel_id, db.tables.ariiatalk_conversas[0].status, db.tables.ariiatalk_conversas[0].atribuido_por], [7, "em_atendimento", 7]);
  assertEquals(db.tables.ariiatalk_eventos.map((e) => [e.tipo, e.usuario_id, e.dados.para_nome]), [["responsavel", 7, "Ana Admin"]]);
});

Deno.test("acesso: conversa só pode ser atribuída a Administrador ou Super Admin ativo", async () => {
  const db = db0();
  for (const target of [9, 10, 999]) {
    const result = await act(db, "assign", { conversation_id: CONVERSATION, responsavel_id: target, esperado: null });
    assertEquals([result.status, result.body.error], [400, "invalid_responsavel"]);
  }
  assertEquals(db.tables.ariiatalk_conversas[0].responsavel_id, null);
  assertEquals((await act(db, "assign", { conversation_id: CONVERSATION, responsavel_id: 5, esperado: null })).status, 200);
});

Deno.test("resolver registra quem e quando; reabrir limpa", async () => {
  const db = db0({ status: "em_atendimento", responsavel_id: 7 });
  await act(db, "set_status", { conversation_id: CONVERSATION, status: "resolvida" });
  assertEquals([db.tables.ariiatalk_conversas[0].status, db.tables.ariiatalk_conversas[0].resolvida_por], ["resolvida", 7]);
  assert(db.tables.ariiatalk_conversas[0].resolvida_em);
  await act(db, "set_status", { conversation_id: CONVERSATION, status: "pendente" });
  assertEquals([db.tables.ariiatalk_conversas[0].resolvida_em, db.tables.ariiatalk_conversas[0].resolvida_por], [null, null]);
  assertEquals(db.tables.ariiatalk_eventos.map((e) => [e.dados.de, e.dados.para]), [["em_atendimento", "resolvida"], ["resolvida", "pendente"]]);
  assertEquals((await act(db, "set_status", { conversation_id: CONVERSATION, status: "apagada" })).status, 400);
});

Deno.test("pastas pessoais: ninguém usa, vê nem exclui a pasta de outro atendente", async () => {
  const db = db0();
  const add = await act(db, "toggle_folder", { conversation_id: CONVERSATION, folder_id: FOLDER, add: true });
  assertEquals([add.status, add.body.error], [404, "folder_not_found"]);
  assertEquals(db.tables.ariiatalk_conversa_pastas.length, 0);
  const remove = await act(db, "delete_folder", { folder_id: FOLDER });
  assertEquals(remove.status, 404);
  assertEquals(db.tables.ariiatalk_pastas.length, 1);
  // the owner can
  const owner = { id: 5, nome: "Bruno Tech", permissao: "SUPERADMIN" };
  assertEquals((await act(db, "toggle_folder", { conversation_id: CONVERSATION, folder_id: FOLDER, add: true }, owner)).status, 200);
  assertEquals(db.tables.ariiatalk_conversa_pastas.length, 1);
});

Deno.test("favorita é de cada atendente", async () => {
  const db = db0();
  await act(db, "toggle_favorite", { conversation_id: CONVERSATION, favorita: true });
  assertEquals(db.tables.ariiatalk_leituras, [{ ...db.tables.ariiatalk_leituras[0], conversa_id: CONVERSATION, usuario_id: 7, favorita: true }]);
  assertEquals(db.tables.ariiatalk_leituras.filter((l) => l.usuario_id !== 7).length, 0);
});

Deno.test("o que mudou: nada mudou não consulta lista nem contadores; mudança demais pede recarga", async () => {
  const quiet = db0();
  const nothing = await act(quiet, "changes", { desde: new Date().toISOString() });
  assertEquals([nothing.status, nothing.body.ids, quiet.calls], [200, [], []]);

  const some = db0({ atualizado_em: minutesAgo(1) });
  const changed = await act(some, "changes", { desde: minutesAgo(5) });
  assertEquals([changed.body.ids, changed.body.conversations.length, some.calls.sort()], [[CONVERSATION], 1, ["contadores", "listar"]]);

  const many = Array.from({ length: 51 }, (_, i) => ({ id: crypto.randomUUID(), status: "aberta", atualizado_em: minutesAgo(1), n: i }));
  const busy = db0({}, { ariiatalk_conversas: many });
  const reset = await act(busy, "changes", { desde: minutesAgo(5) });
  assertEquals([reset.body.reset, busy.calls], [true, []]);

  assertEquals((await act(quiet, "changes", {})).status, 400);
  assertEquals((await act(quiet, "changes", { desde: "ontem" })).status, 400);
  assertEquals((await act(quiet, "changes", { ids: [CONVERSATION], desde: minutesAgo(5) })).status, 400);
});

Deno.test("indicadores: período inválido ou maior que um ano é recusado antes de consultar", async () => {
  const db = db0();
  for (const body of [{ de: "2026-11-30T00:00:00Z", ate: "2026-11-01T00:00:00Z" }, { de: "2024-01-01T00:00:00Z", ate: "2026-11-01T00:00:00Z" }, { de: "ontem", ate: "hoje" }, {}]) {
    const result = await act(db, "indicators", body);
    assertEquals([result.status, result.body.error], [400, "invalid_period"]);
  }
});

Deno.test("chamados: o AriiaTalk só vincula; nenhuma ação cria, altera ou apaga chamado", async () => {
  const dir = new URL(".", import.meta.url);
  for (const file of ["handlers.ts", "tickets.ts"]) {
    const source = (await Deno.readTextFile(new URL(file, dir))).replace(/\s+/g, "");
    for (const write of ["insert", "update", "upsert", "delete"]) {
      assert(!new RegExp(`from\\("tickets"\\)\\.${write}\\(`).test(source), `${file} não pode fazer ${write} em tickets`);
    }
  }
});
