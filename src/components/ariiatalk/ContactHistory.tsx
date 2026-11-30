import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, LoaderCircle, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { talk } from "@/lib/ariiatalk/api";
import { talkKeys } from "@/hooks/useAriiaTalk";
import { STATUS_LABELS } from "@/lib/ariiatalk/labels";
import type { ContactHistory as History } from "@/lib/ariiatalk/types";
import TicketCardLink from "./TicketCardLink";

type Props = { contactId: number; currentConversationId: string; onOpenConversation: (id: string) => void };
const label = "text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "sem mensagens");

/** Other conversations and tickets of the same contact. Loaded only when the attendant opens it. */
export default function ContactHistory({ contactId, currentConversationId, onOpenConversation }: Props) {
  const [open, setOpen] = useState(false);
  const history = useQuery({
    queryKey: talkKeys.contactHistory(contactId),
    enabled: open,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: () => talk<History>("conversas", { action: "contact_history", contact_id: contactId }),
  });
  const others = (history.data?.conversations ?? []).filter((c) => c.id !== currentConversationId);

  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${label} flex w-full items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}Histórico do contato
      </button>
      {open && (history.isLoading ? <p className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Carregando histórico...</p>
        : history.isError ? (
          <div className="space-y-2 text-xs">
            <p className="text-destructive">Não foi possível carregar o histórico.</p>
            <Button size="sm" variant="outline" onClick={() => void history.refetch()}>Tentar novamente</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium">Outras conversas</p>
              {others.length === 0 ? <p className="text-xs text-muted-foreground">Este contato não tem outras conversas.</p>
                : <ul aria-label="Outras conversas do contato" className="space-y-1">{others.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => onOpenConversation(c.id)} className="flex w-full items-start gap-2 rounded-md border px-2 py-1.5 text-left text-xs hover:bg-muted">
                    <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.instancia_nome ?? "Número removido"} · {STATUS_LABELS[c.status] ?? c.status}</span>
                      <span className="block truncate text-muted-foreground">Última mensagem: {day(c.ultima_mensagem_em)}{c.responsavel_nome ? ` · ${c.responsavel_nome}` : ""}</span>
                    </span>
                  </button></li>
                ))}</ul>}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium">Chamados do contato</p>
              {(history.data?.tickets ?? []).length === 0 ? <p className="text-xs text-muted-foreground">Nenhum chamado ligado a este contato, pelo telefone, e-mail ou conversas.</p>
                : <ul aria-label="Chamados do contato" className="space-y-2">{history.data!.tickets.map((t) => <li key={t.id}><TicketCardLink ticket={t} /></li>)}</ul>}
            </div>
          </div>
        ))}
    </div>
  );
}
