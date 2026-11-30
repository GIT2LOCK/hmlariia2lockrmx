import { describe, expect, it } from "vitest";
import { detectNotifications, type NotifiableConversation } from "./ariiatalkNotifications";

const base: NotifiableConversation = { id: "a", nome_contato: "Ana", ultima_mensagem: "oi", ultima_mensagem_em: "1", nao_lidas: 0, status: "aberta", responsavel_id: null };

describe("detectNotifications", () => {
  it("does nothing on first load", () => expect(detectNotifications(null, [base], 1)).toEqual([]));
  it("alerts new message when unread grows", () => expect(detectNotifications([base], [{ ...base, nao_lidas: 1 }], 1).map(n => n.kind)).toEqual(["message"]));
  it("alerts when assigned to me", () => expect(detectNotifications([base], [{ ...base, responsavel_id: 1 }], 1).map(n => n.kind)).toEqual(["assigned"]));
  it("ignores self-assignment", () => expect(detectNotifications([base], [{ ...base, responsavel_id: 1 }], 1, new Set(["a"]))).toEqual([]));
  it("ignores assignment to others", () => expect(detectNotifications([base], [{ ...base, responsavel_id: 2 }], 1)).toEqual([]));
  it("alerts new or reopened conversation", () => {
    expect(detectNotifications([], [base], 1).map(n => n.kind)).toEqual(["opened"]);
    expect(detectNotifications([{ ...base, status: "resolvida" }], [base], 1).map(n => n.kind)).toEqual(["opened"]);
  });
  it("ignores an older conversation that only moved into the page", () => {
    const seen = { ...base, id: "b", ordem: "2026-11-30T10:00:00Z" };
    expect(detectNotifications([seen], [seen, { ...base, id: "c", ordem: "2026-11-29T10:00:00Z" }], 1)).toEqual([]);
    expect(detectNotifications([seen], [{ ...base, id: "d", ordem: "2026-11-30T11:00:00Z", nao_lidas: 1 }, seen], 1).map(n => n.kind)).toEqual(["message"]);
  });
});
