import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Link2, LoaderCircle, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/ticketSla";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import type { TicketSearchResult } from "@/lib/ariiatalk/types";
import TicketCardLink from "./TicketCardLink";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string;
  linkingId: number | null;
  onLink: (ticket: TicketSearchResult) => void;
};

/** Finds an existing ticket by number, title, requester, unit or technician, filtered by status. */
export default function LinkTicketDialog({ open, onOpenChange, conversationId, linkingId, onLink }: Props) {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("abertos");

  useEffect(() => { if (open) { setText(""); setTerm(""); setStatus("abertos"); } }, [open]);
  // One search after the attendant stops typing, not one per key.
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(text.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [text]);

  const search = useQuery({
    queryKey: ["ariiatalk", "ticket-search", conversationId, term, status],
    enabled: open && (term.length >= 2 || status !== "todos"),
    staleTime: 30 * 1000,
    queryFn: async () => (await talk<{ tickets: TicketSearchResult[] }>("conversas", {
      action: "search_tickets", conversation_id: conversationId, busca: term.length >= 2 ? term : null, status: status === "todos" ? null : status,
    })).tickets,
  });
  const waitingForText = status === "todos" && term.length < 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-xl flex-col">
        <DialogHeader>
          <DialogTitle>Vincular chamado existente</DialogTitle>
          <DialogDescription>Busque por número, título, solicitante, unidade ou técnico.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border px-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input autoFocus aria-label="Buscar chamado" placeholder="Ex.: 2LT26110077, link caiu, Maria..." maxLength={80} value={text} onChange={(e) => setText(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <select aria-label="Status do chamado" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm">
            <option value="abertos">Em aberto</option>
            <option value="todos">Todos os status</option>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div className="min-h-[8rem] flex-1 space-y-2 overflow-y-auto pr-1">
          {waitingForText ? <p className="py-6 text-center text-sm text-muted-foreground">Digite ao menos 2 letras ou números para buscar em todos os status.</p>
            : search.isLoading ? <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Buscando chamados...</p>
            : search.isError ? <p className="py-6 text-center text-sm text-destructive">{talkErrorMessage(search.error, "Não foi possível buscar os chamados agora.")}</p>
            : (search.data ?? []).length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Nenhum chamado encontrado.</p>
            : <>
              <ul aria-label="Chamados encontrados" className="space-y-2">
                {search.data!.map((ticket) => (
                  <li key={ticket.id}>
                    <TicketCardLink ticket={ticket} footer={ticket.vinculado
                      ? <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5" />Já vinculado a esta conversa</span>
                      : <Button size="sm" disabled={linkingId !== null} onClick={() => onLink(ticket)} aria-label={`Vincular chamado ${ticket.codigo}`}>{linkingId === ticket.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}Vincular</Button>} />
                  </li>
                ))}
              </ul>
              {search.data!.length >= 20 && <p className="text-center text-xs text-muted-foreground">Mostrando os 20 mais recentes. Refine a busca para ver outros.</p>}
            </>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
