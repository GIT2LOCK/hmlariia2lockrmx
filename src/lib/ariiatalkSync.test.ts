import { describe, expect, it } from "vitest";
import {
  CHANGES_MAX, activitySignature, compareConversations, createLogThrottle, createTtlCache, failureLine,
  isPhotoFresh, latestCheck, mergeChanges, sameVersion, sinceWithOverlap,
} from "../../supabase/functions/_shared/ariiatalkSync";

const row = (id: string, minute: number, extra: Record<string, unknown> = {}) => ({ id, ordem: `2026-11-30T16:${String(minute).padStart(2, "0")}:00+00:00`, ...extra });
const ids = (pages: Array<{ conversations: Array<{ id: string }> }>) => pages.map((p) => p.conversations.map((c) => c.id));

describe("atualização da lista sem recarregar as páginas", () => {
  const pages = [
    { conversations: [row("a", 50), row("b", 40)], next_cursor: { em: "x", id: "b" } },
    { conversations: [row("c", 30), row("d", 20)], next_cursor: { em: "y", id: "d" } },
  ];

  it("conversa com mensagem nova sobe para o topo e não fica duplicada", () => {
    const merged = mergeChanges(pages, ["d"], [row("d", 55)]);
    expect(ids(merged)).toEqual([["d", "a", "b"], ["c"]]);
  });
  it("conversa nova entra no topo", () => {
    expect(ids(mergeChanges(pages, ["n"], [row("n", 59)]))).toEqual([["n", "a", "b"], ["c", "d"]]);
  });
  it("conversa que mudou e não pertence mais ao filtro sai da lista", () => {
    expect(ids(mergeChanges(pages, ["b"], []))).toEqual([["a"], ["c", "d"]]);
  });
  it("conversa alterada no lugar mantém a posição e recebe os dados novos", () => {
    const merged = mergeChanges(pages, ["b"], [row("b", 40, { status: "pendente" })]);
    expect(ids(merged)).toEqual([["a", "b"], ["c", "d"]]);
    expect(merged[0].conversations.find((c) => c.id === "b")).toMatchObject({ status: "pendente" });
  });
  it("conversa mais antiga que tudo o que foi carregado espera a página dela quando há mais páginas", () => {
    expect(ids(mergeChanges(pages, ["z"], [row("z", 5)]))).toEqual([["a", "b"], ["c", "d"]]);
  });
  it("sem mais páginas, a conversa antiga entra na ordem certa", () => {
    const single = [{ conversations: [row("a", 50), row("b", 40)], next_cursor: null }];
    expect(ids(mergeChanges(single, ["z"], [row("z", 5)]))).toEqual([["a", "b", "z"]]);
  });
  it("nada mudou: as páginas ficam intactas", () => {
    expect(mergeChanges(pages, [], [])).toBe(pages);
  });
  it("ordena como o servidor: mais recente primeiro, com frações de segundo", () => {
    const rows = [{ id: "1", ordem: "2026-11-30T16:00:00+00:00" }, { id: "2", ordem: "2026-11-30T16:00:00.5+00:00" }, { id: "3", ordem: "2026-11-30T16:00:00.25+00:00" }];
    expect(rows.sort(compareConversations).map((r) => r.id)).toEqual(["2", "3", "1"]);
  });
});

describe("pedidos evitados", () => {
  it("aviso ao vivo da versão que a tela já tem não gera pedido", () => {
    expect(sameVersion({ atualizado_em: "2026-11-30T16:00:00.123+00:00" }, { atualizado_em: "2026-11-30T16:00:00.123Z" })).toBe(true);
    expect(sameVersion({ atualizado_em: "2026-11-30T16:00:00.123+00:00" }, { atualizado_em: "2026-11-30T16:00:01Z" })).toBe(false);
    expect(sameVersion(undefined, { atualizado_em: "2026-11-30T16:00:01Z" })).toBe(false);
    expect(sameVersion({ atualizado_em: null }, { atualizado_em: null })).toBe(false);
  });
  it("o chat só é buscado de novo com mensagem, status, responsável, equipe ou prioridade novos", () => {
    const base = { ordem: "t1", status: "aberta", responsavel_id: null, equipe_id: 2, prioridade: "normal", foto_url: null as string | null, atualizado_em: "a" };
    const photoOnly = { ...base, foto_url: "https://x/y.jpg", atualizado_em: "b" };
    expect(activitySignature(photoOnly)).toBe(activitySignature(base));
    expect(activitySignature({ ...base, ordem: "t2" })).not.toBe(activitySignature(base));
    expect(activitySignature({ ...base, responsavel_id: 7 })).not.toBe(activitySignature(base));
    expect(activitySignature({ ...base, status: "pendente" })).not.toBe(activitySignature(base));
    expect(activitySignature(null)).toBe("");
  });
  it("foto consultada há menos de 24 h não é pedida de novo", () => {
    const now = Date.parse("2026-11-30T16:00:00Z");
    expect(isPhotoFresh("2026-11-30T01:00:00Z", now)).toBe(true);
    expect(isPhotoFresh("2026-11-29T15:00:00Z", now)).toBe(false);
    expect(isPhotoFresh(null, now)).toBe(false);
  });
  it("a consulta por período volta 10 segundos e recusa data inválida", () => {
    expect(sinceWithOverlap("2026-11-30T16:00:30.000Z")).toBe("2026-11-30T16:00:20.000Z");
    expect(sinceWithOverlap("ontem")).toBeNull();
    expect(latestCheck("2026-11-30T16:00:00.000Z", "2026-11-30T16:05:00.000Z")).toBe("2026-11-30T16:05:00.000Z");
    expect(latestCheck(undefined, "2026-11-30T16:05:00.000Z")).toBe("2026-11-30T16:05:00.000Z");
    expect(latestCheck(undefined, undefined)).toBeNull();
    expect(CHANGES_MAX).toBe(50);
  });
});

describe("registros do servidor", () => {
  it("erro que não é do banco nunca leva o texto para o registro", () => {
    const parseError = new SyntaxError('Unexpected token O, "Olá, minha senha é 1234" is not valid JSON');
    expect(failureLine("ariiatalk-webhook", "unhandled", parseError)).toBe("[ariiatalk-webhook] unhandled");
    expect(failureLine("ariiatalk-mensagens", "evolution_request_failed", { message: "texto da conversa" })).toBe("[ariiatalk-mensagens] evolution_request_failed");
  });
  it("erro do banco leva o código e a mensagem curta do banco", () => {
    expect(failureLine("ariiatalk-conversas", "assign_failed", { code: "23503", message: "violates foreign key\n constraint" }))
      .toBe("[ariiatalk-conversas] assign_failed (23503): violates foreign key constraint");
    expect(failureLine("s", "c", { code: "PGRST116", message: "m".repeat(400) })).toHaveLength("[s] c (PGRST116): ".length + 160);
  });
  it("aceita só um identificador simples como referência", () => {
    expect(failureLine("s", "c", { ref: "0b0e7c1e-1111-4222-8333-444455556666" })).toBe("[s] c [0b0e7c1e-1111-4222-8333-444455556666]");
    expect(failureLine("s", "c", { ref: "Olá, tudo bem?" })).toBe("[s] c");
  });
  it("a mesma falha repetida é registrada uma vez por minuto, com a contagem das omitidas", () => {
    const throttle = createLogThrottle(60_000);
    expect(throttle("a", 0)).toEqual({ log: true, skipped: 0 });
    expect(throttle("a", 1_000).log).toBe(false);
    expect(throttle("a", 59_000).log).toBe(false);
    expect(throttle("b", 2_000)).toEqual({ log: true, skipped: 0 });
    expect(throttle("a", 61_000)).toEqual({ log: true, skipped: 2 });
  });
  it("o número conhecido é lembrado por um minuto e depois consultado de novo", () => {
    const cache = createTtlCache<{ id: string }>(60_000);
    expect(cache.get("n1", 0)).toBeUndefined();
    cache.set("n1", { id: "x" }, 0);
    expect(cache.get("n1", 59_000)).toEqual({ id: "x" });
    expect(cache.get("n1", 60_000)).toBeUndefined();
  });
});
