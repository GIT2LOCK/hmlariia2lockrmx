import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, LoaderCircle, Ticket, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import { talkKeys, useConversationTickets } from "@/hooks/useAriiaTalk";
import type { LinkedTicket, TicketSearchResult } from "@/lib/ariiatalk/types";
import TicketCardLink from "./TicketCardLink";
import LinkTicketDialog from "./LinkTicketDialog";

type Props = { conversationId: string; contactId: number | null; onOpenTicket: () => void };

/** Tickets of this conversation: open a new one, link an existing one, remove a link, jump to the ticket. */
export default function TicketsTab({ conversationId, contactId, onOpenTicket }: Props) {
  const qc = useQueryClient();
  const tickets = useConversationTickets(conversationId);
  const [searching, setSearching] = useState(false);
  const [workingId, setWorkingId] = useState<number | null>(null);

  const change = async (action: "link_ticket" | "unlink_ticket", ticket: { id: number; codigo: string }) => {
    setWorkingId(ticket.id);
    try {
      const data = await talk<{ tickets: LinkedTicket[] }>("conversas", { action, conversation_id: conversationId, ticket_id: ticket.id });
      qc.setQueryData(talkKeys.tickets(conversationId), data.tickets);
      // The chat shows the link as a history line; the contact's history lists the ticket too.
      void qc.invalidateQueries({ queryKey: talkKeys.messages(conversationId) });
      if (contactId) void qc.invalidateQueries({ queryKey: talkKeys.contactHistory(contactId) });
      void qc.invalidateQueries({ queryKey: talkKeys.ticketConversations(ticket.id) });
      void qc.invalidateQueries({ queryKey: ["ariiatalk", "ticket-search", conversationId] });
      toast.success(action === "link_ticket" ? `Chamado ${ticket.codigo} vinculado a esta conversa.` : `Chamado ${ticket.codigo} desvinculado.`);
      return true;
    } catch (error) {
      toast.error(talkErrorMessage(error, action === "link_ticket" ? "Não foi possível vincular o chamado." : "Não foi possível desvincular o chamado."));
      return false;
    } finally {
      setWorkingId(null);
    }
  };
  const link = async (ticket: TicketSearchResult) => { if (await change("link_ticket", ticket)) setSearching(false); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onOpenTicket}><Ticket className="h-4 w-4" />Abrir chamado</Button>
        <Button size="sm" variant="outline" onClick={() => setSearching(true)}><Link2 className="h-4 w-4" />Vincular chamado</Button>
      </div>
      {tickets.isLoading ? <p className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Carregando chamados...</p>
        : tickets.isError ? (
          <div className="space-y-2 text-sm">
            <p className="text-destructive">Não foi possível carregar os chamados desta conversa.</p>
            <Button size="sm" variant="outline" onClick={() => void tickets.refetch()}>Tentar novamente</Button>
          </div>
        ) : (tickets.data ?? []).length === 0 ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Nenhum chamado ligado a esta conversa. Abra um novo ou vincule um que já existe.</p>
        : (
          <ul aria-label="Chamados desta conversa" className="space-y-2">
            {tickets.data!.map((ticket) => (
              <li key={ticket.id}>
                <TicketCardLink
                  ticket={ticket}
                  note={ticket.tipo === "criado" ? "aberto por esta conversa" : "vinculado"}
                  footer={<Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" disabled={workingId !== null} onClick={() => void change("unlink_ticket", ticket)} aria-label={`Desvincular chamado ${ticket.codigo}`}><Unlink className="h-3.5 w-3.5" />Desvincular</Button>}
                />
              </li>
            ))}
          </ul>
        )}
      <LinkTicketDialog open={searching} onOpenChange={setSearching} conversationId={conversationId} linkingId={workingId} onLink={(ticket) => void link(ticket)} />
    </div>
  );
}
