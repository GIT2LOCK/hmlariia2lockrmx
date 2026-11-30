import { describe, expect, it } from "vitest";
import {
  CREATED_LINK_WINDOW_MS, contactTicketFilter, linkKind, requesterPhones, ticketCard,
  ticketSearchFilter, ticketSearchTerm, ticketStatusFilter,
} from "../../supabase/functions/_shared/ariiatalkTickets";
import { eventText, eventTicketId } from "./ariiatalk/labels";
import type { TalkEvent } from "./ariiatalk/types";

const now = Date.parse("2026-11-30T17:00:00Z");
const fresh = { criado_por: 7, origem: "CHAT", criado_em: "2026-11-30T16:59:30Z" };
const event = (dados: Record<string, unknown>): TalkEvent => ({ id: 1, tipo: "chamado", dados, criado_em: "2026-11-30T17:00:00Z", usuario_id: 7, usuarios: { nome: "Ana Admin" } });

describe("vínculo entre conversa e chamado", () => {
  it("só registra 'criado' para o chamado que o próprio atendente acabou de abrir pelo chat", () => {
    expect(linkKind("criado", fresh, 7, now)).toBe("criado");
  });
  it("chamado de outra pessoa, de outra origem ou antigo vira 'vinculado' mesmo que a tela peça 'criado'", () => {
    expect(linkKind("criado", { ...fresh, criado_por: 9 }, 7, now)).toBe("vinculado");
    expect(linkKind("criado", { ...fresh, origem: "MANUAL" }, 7, now)).toBe("vinculado");
    expect(linkKind("criado", { ...fresh, criado_em: new Date(now - CREATED_LINK_WINDOW_MS - 1000).toISOString() }, 7, now)).toBe("vinculado");
    expect(linkKind("vinculado", fresh, 7, now)).toBe("vinculado");
  });
});

describe("busca de chamados para vincular", () => {
  it("procura em número, título e solicitante, e em unidade e técnico pelos nomes encontrados", () => {
    const filter = ticketSearchFilter("link caiu", [4, 8], [7]);
    for (const column of ["codigo", "titulo", "solicitante_nome", "solicitante_email", "solicitante_telefone"]) {
      expect(filter).toContain(`${column}.ilike."*link caiu*"`);
    }
    expect(filter).toContain("unidade_id.in.(4,8)");
    expect(filter).toContain("tecnico_id.in.(7)");
  });
  it("sem unidade ou técnico com esse nome, não inclui esses campos", () => {
    expect(ticketSearchFilter("2LT26110077", [], [])).not.toMatch(/unidade_id|tecnico_id/);
  });
  it("remove do texto tudo que poderia alterar o filtro", () => {
    expect(ticketSearchTerm('a",id.gt.0,(x)*%\\')).toBe("a id.gt.0 x");
    expect(ticketSearchTerm("  maria@empresa.com.br ")).toBe("maria@empresa.com.br");
    expect(ticketSearchTerm("a")).toBeNull();
  });
  it("'abertos' deixa de fora resolvidos, fechados e cancelados; um status filtra só por ele", () => {
    const open = ticketStatusFilter("abertos")!;
    expect(open).toHaveLength(7);
    expect(open).not.toEqual(expect.arrayContaining(["RESOLVIDO", "FECHADO", "CANCELADO"]));
    expect(ticketStatusFilter("FECHADO")).toEqual(["FECHADO"]);
    expect(ticketStatusFilter("qualquer")).toBeNull();
    expect(ticketStatusFilter(null)).toBeNull();
  });
});

describe("histórico do contato", () => {
  it("considera o telefone com e sem o código do país", () => {
    expect(requesterPhones("5511988887777@s.whatsapp.net")).toEqual(["5511988887777", "11988887777"]);
    expect(requesterPhones("(11) 98888-7777")).toEqual(["11988887777", "5511988887777"]);
    expect(requesterPhones("123")).toEqual([]);
  });
  it("junta chamados vinculados às conversas com os abertos pelo telefone ou e-mail do contato", () => {
    expect(contactTicketFilter([12, 15], ["5511988887777", "11988887777"], "Maria@Empresa.com"))
      .toBe('id.in.(12,15),solicitante_telefone.in.(5511988887777,11988887777),solicitante_email.ilike."maria@empresa.com"');
  });
  it("sem vínculo, telefone ou e-mail válidos não busca nada", () => {
    expect(contactTicketFilter([], [], null)).toBeNull();
    expect(contactTicketFilter([], ["abc"], 'x",id.gt.0')).toBeNull();
  });
  it("o cartão do chamado leva só o resumo, nunca a descrição", () => {
    const card = ticketCard({ id: 1, codigo: "2LT1", titulo: "Link", status: "NOVO", prioridade: "ALTO", data_abertura: "2026-11-30", usuarios: [{ nome: "Bruno" }], unidades: { nome_unidade: "CENTRO" }, descricao: "segredo" } as never);
    expect(card).toEqual({ id: 1, codigo: "2LT1", titulo: "Link", status: "NOVO", prioridade: "ALTO", data_abertura: "2026-11-30", solicitante_nome: null, tecnico_nome: "Bruno", unidade_nome: "CENTRO" });
  });
});

describe("chamado na linha do tempo da conversa", () => {
  it("descreve abertura, vínculo e desvínculo", () => {
    expect(eventText(event({ acao: "criado", ticket_id: 5, codigo: "2LT26110077" }))).toBe("Ana Admin abriu o chamado 2LT26110077");
    expect(eventText(event({ acao: "vinculado", ticket_id: 5, codigo: "2LT26110077" }))).toBe("Ana Admin vinculou o chamado 2LT26110077");
    expect(eventText(event({ acao: "desvinculado", ticket_id: 5, codigo: "2LT26110077" }))).toBe("Ana Admin desvinculou o chamado 2LT26110077");
  });
  it("oferece o atalho para o chamado, menos quando o vínculo foi removido", () => {
    expect(eventTicketId(event({ acao: "criado", ticket_id: 5 }))).toBe(5);
    expect(eventTicketId(event({ acao: "desvinculado", ticket_id: 5 }))).toBeNull();
    expect(eventTicketId({ ...event({ ticket_id: 5 }), tipo: "status" })).toBeNull();
  });
});
