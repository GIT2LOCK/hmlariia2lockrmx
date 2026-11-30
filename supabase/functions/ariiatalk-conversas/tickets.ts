// Conversation ↔ ticket links and the contact's history. Tickets are still created only by save-ticket.
import { z } from "npm:zod@3.25.76";
import { json, zUuid, zId, logFailure, logEvent, type Db } from "../_shared/ariiatalkCore.ts";
import {
  CONTACT_HISTORY_LIMIT, TICKET_SEARCH_LIMIT, contactTicketFilter, linkKind, requesterPhones,
  ticketCard, ticketSearchFilter, ticketSearchTerm, ticketStatusFilter, type TicketRow,
} from "../_shared/ariiatalkTickets.ts";

const SCOPE = "ariiatalk-conversas";
type Ctx = { db: Db; caller: { id: number }; body: Record<string, unknown> };
type Handler = (ctx: Ctx) => Promise<Response>;

const TICKET_SELECT = "id, codigo, titulo, status, prioridade, data_abertura, solicitante_nome, usuarios:tecnico_id(nome), unidades:unidade_id(nome_unidade)";
const Link = z.object({ conversation_id: zUuid, ticket_id: zId });
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

async function linkedTickets(db: Db, conversationId: string) {
  const { data, error } = await db.from("ariiatalk_conversa_chamados")
    .select(`tipo, criado_em, tickets(${TICKET_SELECT})`)
    .eq("conversa_id", conversationId).order("criado_em", { ascending: false }).limit(50);
  if (error) throw error;
  return (data ?? []).flatMap((row: Record<string, any>) => {
    const ticket = one(row.tickets) as TicketRow | null;
    return ticket ? [{ ...ticketCard(ticket), tipo: row.tipo, vinculado_em: row.criado_em }] : [];
  });
}

export const ticketHandlers: Record<string, Handler> = {
  async list_tickets({ db, body }) {
    const parsed = z.object({ conversation_id: zUuid }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_conversation_id" }, 400);
    return json({ tickets: await linkedTickets(db, parsed.data.conversation_id) });
  },

  // Search by number, title, requester, unit, status and technician; 20 results at most.
  async search_tickets({ db, body }) {
    const parsed = z.object({ conversation_id: zUuid, busca: z.string().max(80).nullish(), status: z.string().max(30).nullish() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_search" }, 400);
    const term = ticketSearchTerm(parsed.data.busca);
    const statuses = ticketStatusFilter(parsed.data.status);
    if (!term && !statuses) return json({ tickets: [] });

    let query = db.from("tickets").select(TICKET_SELECT).order("data_abertura", { ascending: false }).limit(TICKET_SEARCH_LIMIT);
    if (statuses) query = query.in("status", statuses);
    if (term) {
      const [unidades, tecnicos] = await Promise.all([
        db.from("unidades").select("id").ilike("nome_unidade", `%${term}%`).limit(50),
        db.from("usuarios").select("id").ilike("nome", `%${term}%`).limit(50),
      ]);
      query = query.or(ticketSearchFilter(term, (unidades.data ?? []).map((u) => u.id), (tecnicos.data ?? []).map((u) => u.id)));
    }
    const [{ data, error }, links] = await Promise.all([
      query,
      db.from("ariiatalk_conversa_chamados").select("ticket_id").eq("conversa_id", parsed.data.conversation_id),
    ]);
    if (error) { logFailure(SCOPE, "ticket_search_failed", error); return json({ error: "ticket_search_failed" }, 500); }
    const linked = new Set((links.data ?? []).map((l) => l.ticket_id));
    return json({ tickets: (data ?? []).map((t) => ({ ...ticketCard(t as TicketRow), vinculado: linked.has(t.id) })) });
  },

  async link_ticket({ db, caller, body }) {
    const parsed = Link.extend({ tipo: z.enum(["criado", "vinculado"]).default("vinculado") }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_ticket_link" }, 400);
    const { conversation_id, ticket_id } = parsed.data;
    const [conversation, ticket] = await Promise.all([
      db.from("ariiatalk_conversas").select("id").eq("id", conversation_id).maybeSingle(),
      db.from("tickets").select("id, codigo, criado_por, origem, criado_em").eq("id", ticket_id).maybeSingle(),
    ]);
    if (conversation.error || ticket.error) { logFailure(SCOPE, "ticket_link_lookup_failed", conversation.error ?? ticket.error); return json({ error: "ticket_link_failed" }, 500); }
    if (!conversation.data) return json({ error: "conversation_not_found" }, 404);
    if (!ticket.data) return json({ error: "ticket_not_found" }, 404);

    const tipo = linkKind(parsed.data.tipo, ticket.data, caller.id, Date.now());
    // Linking the same ticket twice changes nothing and logs nothing.
    const { data: inserted, error } = await db.from("ariiatalk_conversa_chamados")
      .upsert({ conversa_id: conversation_id, ticket_id, tipo, criado_por: caller.id }, { onConflict: "conversa_id,ticket_id", ignoreDuplicates: true })
      .select("ticket_id");
    if (error) { logFailure(SCOPE, "ticket_link_failed", error); return json({ error: "ticket_link_failed" }, 500); }
    if (inserted?.length) await logEvent(db, conversation_id, "chamado", caller.id, { acao: tipo, ticket_id, codigo: ticket.data.codigo });
    return json({ tickets: await linkedTickets(db, conversation_id) });
  },

  // Removes only the link; the ticket itself is never touched.
  async unlink_ticket({ db, caller, body }) {
    const parsed = Link.safeParse(body);
    if (!parsed.success) return json({ error: "invalid_ticket_link" }, 400);
    const { conversation_id, ticket_id } = parsed.data;
    const { data: removed, error } = await db.from("ariiatalk_conversa_chamados")
      .delete().eq("conversa_id", conversation_id).eq("ticket_id", ticket_id).select("ticket_id");
    if (error) { logFailure(SCOPE, "ticket_unlink_failed", error); return json({ error: "ticket_unlink_failed" }, 500); }
    if (removed?.length) {
      const { data: ticket } = await db.from("tickets").select("codigo").eq("id", ticket_id).maybeSingle();
      await logEvent(db, conversation_id, "chamado", caller.id, { acao: "desvinculado", ticket_id, codigo: ticket?.codigo ?? null });
    }
    return json({ tickets: await linkedTickets(db, conversation_id) });
  },

  // For the ticket screen: which conversations point to this ticket. No message text.
  async ticket_conversations({ db, body }) {
    const parsed = z.object({ ticket_id: zId }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_ticket_id" }, 400);
    const { data, error } = await db.from("ariiatalk_conversa_chamados")
      .select("tipo, criado_em, ariiatalk_conversas(id, nome_contato, remote_jid, is_grupo, status, ultima_mensagem_em, contatos(nome), responsavel:responsavel_id(nome))")
      .eq("ticket_id", parsed.data.ticket_id).order("criado_em", { ascending: false }).limit(20);
    if (error) { logFailure(SCOPE, "ticket_conversations_failed", error); return json({ error: "ticket_conversations_failed" }, 500); }
    return json({
      conversations: (data ?? []).flatMap((row: Record<string, any>) => {
        const c = one(row.ariiatalk_conversas) as Record<string, any> | null;
        return c ? [{
          id: c.id, nome_contato: one(c.contatos as { nome: string } | null)?.nome ?? c.nome_contato, remote_jid: c.remote_jid, is_grupo: c.is_grupo,
          status: c.status, ultima_mensagem_em: c.ultima_mensagem_em, responsavel_nome: one(c.responsavel as { nome: string } | null)?.nome ?? null,
          tipo: row.tipo, vinculado_em: row.criado_em,
        }] : [];
      }),
    });
  },

  // The contact's other conversations and its tickets (linked, or opened with its phone or e-mail).
  async contact_history({ db, body }) {
    const parsed = z.object({ contact_id: zId }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_contact_id" }, 400);
    const [contact, conversations] = await Promise.all([
      db.from("contatos").select("id, telefone, email").eq("id", parsed.data.contact_id).maybeSingle(),
      db.from("ariiatalk_conversas")
        .select("id, status, is_grupo, ultima_mensagem_em, criado_em, instancia:instancia_id(nome), responsavel:responsavel_id(nome)")
        .eq("contato_id", parsed.data.contact_id).order("ultima_mensagem_em", { ascending: false, nullsFirst: false }).limit(CONTACT_HISTORY_LIMIT),
    ]);
    if (contact.error || conversations.error) { logFailure(SCOPE, "contact_history_failed", contact.error ?? conversations.error); return json({ error: "contact_history_failed" }, 500); }
    if (!contact.data) return json({ error: "contact_not_found" }, 404);

    const rows = (conversations.data ?? []) as Array<Record<string, any>>;
    const links = rows.length
      ? await db.from("ariiatalk_conversa_chamados").select("ticket_id").in("conversa_id", rows.map((c) => c.id)).limit(200)
      : { data: [] as Array<{ ticket_id: number }>, error: null };
    const filter = contactTicketFilter((links.data ?? []).map((l) => l.ticket_id), requesterPhones(contact.data.telefone), contact.data.email);
    let tickets: ReturnType<typeof ticketCard>[] = [];
    if (filter) {
      const { data, error } = await db.from("tickets").select(TICKET_SELECT).or(filter)
        .order("data_abertura", { ascending: false }).limit(CONTACT_HISTORY_LIMIT);
      if (error) { logFailure(SCOPE, "contact_tickets_failed", error); return json({ error: "contact_history_failed" }, 500); }
      tickets = (data ?? []).map((t) => ticketCard(t as TicketRow));
    }
    return json({
      conversations: rows.map((c) => ({
        id: c.id, status: c.status, is_grupo: c.is_grupo, ultima_mensagem_em: c.ultima_mensagem_em, criado_em: c.criado_em,
        instancia_nome: one(c.instancia as { nome: string } | null)?.nome ?? null, responsavel_nome: one(c.responsavel as { nome: string } | null)?.nome ?? null,
      })),
      tickets,
    });
  },
};
