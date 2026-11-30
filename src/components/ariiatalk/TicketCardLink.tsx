import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { PRIORITY_LABELS, STATUS_LABELS, isClosed, type TicketPriority, type TicketStatus } from "@/lib/ticketSla";
import type { TicketCard } from "@/lib/ariiatalk/types";

export const ticketStatusLabel = (status: string) => STATUS_LABELS[status as TicketStatus] ?? status;

/** A ticket summary that opens the ticket in Chamados. `footer` holds extra actions (unlink, link). */
export default function TicketCardLink({ ticket, note, footer }: { ticket: TicketCard; note?: string; footer?: ReactNode }) {
  const closed = isClosed(ticket.status as TicketStatus);
  const details = [ticket.unidade_nome, ticket.tecnico_nome ? `Técnico: ${ticket.tecnico_nome}` : "Sem técnico", ticket.solicitante_nome].filter(Boolean).join(" · ");
  return (
    <div className="rounded-md border bg-card p-2.5 text-sm">
      <Link to={`/dashboard/chamados/${ticket.id}`} aria-label={`Abrir chamado ${ticket.codigo}`} className="group block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-foreground">{ticket.codigo}</span>
          <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", closed ? "bg-muted text-muted-foreground" : "border-secondary/50 bg-secondary/15 text-foreground")}>{ticketStatusLabel(ticket.status)}</span>
          <span className="text-[11px] text-muted-foreground">{PRIORITY_LABELS[ticket.prioridade as TicketPriority] ?? ticket.prioridade}</span>
        </span>
        <span className="mt-1.5 block break-words font-medium group-hover:underline">{ticket.titulo}</span>
        <span className="mt-0.5 block break-words text-xs text-muted-foreground">{details}</span>
        <span className="mt-0.5 block text-[11px] text-muted-foreground">
          Aberto em {new Date(ticket.data_abertura).toLocaleDateString("pt-BR")}{note ? ` · ${note}` : ""}
        </span>
      </Link>
      {footer && <div className="mt-2 flex justify-end">{footer}</div>}
    </div>
  );
}
