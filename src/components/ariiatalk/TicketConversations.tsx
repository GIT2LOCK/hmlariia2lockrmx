import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { talk } from "@/lib/ariiatalk/api";
import { talkKeys } from "@/hooks/useAriiaTalk";
import { STATUS_LABELS, phoneLabel } from "@/lib/ariiatalk/labels";
import type { TicketConversation } from "@/lib/ariiatalk/types";

/**
 * Shortcut from a ticket to the AriiaTalk conversations linked to it.
 * Render it only for users who can open AriiaTalk; the server refuses everyone else anyway.
 */
export default function TicketConversations({ ticketId }: { ticketId: number }) {
  const linked = useQuery({
    queryKey: talkKeys.ticketConversations(ticketId),
    enabled: Number.isInteger(ticketId) && ticketId > 0,
    staleTime: 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => (await talk<{ conversations: TicketConversation[] }>("conversas", { action: "ticket_conversations", ticket_id: ticketId })).conversations,
  });
  if (!linked.data?.length) return null;
  return (
    <Card className="overflow-hidden">
      <div className="border-b bg-muted/50 px-4 py-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Conversas no AriiaTalk</h3>
      </div>
      <CardContent className="p-3">
        <ul aria-label="Conversas ligadas a este chamado" className="space-y-2">
          {linked.data.map((c) => {
            const name = c.nome_contato || (c.is_grupo ? "Grupo do WhatsApp" : phoneLabel(c.remote_jid));
            return (
              <li key={c.id}>
                <Link to={`/dashboard/ariiatalk?c=${c.id}`} aria-label={`Abrir conversa com ${name}`} className="flex items-start gap-2 rounded-md border p-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{name}</span>
                    <span className="block break-words text-xs text-muted-foreground">
                      {STATUS_LABELS[c.status] ?? c.status} · {c.tipo === "criado" ? "chamado aberto por esta conversa" : "chamado vinculado"}{c.responsavel_nome ? ` · ${c.responsavel_nome}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
