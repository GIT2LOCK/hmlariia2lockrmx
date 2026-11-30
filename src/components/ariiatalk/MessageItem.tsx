import { AlertCircle, Check, CheckCheck, Clock, Flag, Paperclip, RotateCw, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import MessageActions from "./MessageActions";
import { canEditMessage } from "../../../supabase/functions/_shared/ariiatalkMessageActions";
import { attachmentLabel, canRetryMessage } from "../../../supabase/functions/_shared/ariiatalkLifecycle";
import type { Message } from "@/lib/ariiatalk/types";

type Props = {
  message: Message;
  userId: number | undefined;
  isGroup: boolean;
  highlighted: boolean;
  busy: boolean;
  onReply: (m: Message) => void;
  onEdit: (m: Message) => void;
  onFlag: (m: Message) => void;
  onNote: (m: Message) => void;
  onRetry: (m: Message) => void;
  onJump: (messageId: string) => void;
};

const FAILURE: Record<string, string> = {
  instance_disconnected: "Não enviada: número desconectado",
  whatsapp_delivery_failed: "O WhatsApp não entregou",
};

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function Delivery({ status }: { status: string }) {
  if (status === "pendente") return <Clock className="h-3.5 w-3.5" aria-label="Enviando" />;
  if (status === "erro") return <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-label="Falha no envio" />;
  if (status === "enviada") return <Check className="h-3.5 w-3.5" aria-label="Enviada" />;
  if (status === "entregue") return <CheckCheck className="h-3.5 w-3.5" aria-label="Entregue" />;
  if (status === "lida") return <CheckCheck className="h-3.5 w-3.5 text-primary" aria-label="Lida" />;
  return null;
}

export default function MessageItem({ message: m, userId, isGroup, highlighted, busy, onReply, onEdit, onFlag, onNote, onRetry, onJump }: Props) {
  const mine = m.anotacoes?.find((a) => a.usuario_id === userId);
  const flaggedBy = (m.anotacoes ?? []).filter((a) => a.sinalizada);
  const notes = (m.anotacoes ?? []).filter((a) => a.nota || a.marcacao);

  // Internal note: its own look, never sent to WhatsApp.
  if (m.direcao === "interna") {
    return (
      <div id={`msg-${m.id}`} className="flex justify-center px-2">
        <div data-stage-color="ambar" className={cn("w-full max-w-[85%] rounded-md border border-dashed border-[hsl(var(--stage-color)/0.5)] bg-[hsl(var(--stage-color)/0.1)] px-3 py-2 text-sm", highlighted && "ring-2 ring-ring")}>
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--stage-color))] dark:text-foreground">
            <StickyNote className="h-3.5 w-3.5" />Nota interna · {m.autor_nome ?? "Equipe"}
            <span className="ml-auto font-normal normal-case tracking-normal text-muted-foreground">{time(m.criado_em)}</span>
          </p>
          <p className="whitespace-pre-wrap break-words">{m.conteudo}</p>
        </div>
      </div>
    );
  }

  const outgoing = m.direcao === "saida";
  const author = outgoing ? m.autor_nome ?? "WhatsApp / dispositivo" : isGroup ? m.remetente_nome : null;
  const copy = () => { void navigator.clipboard?.writeText(m.conteudo ?? ""); };

  return (
    <div id={`msg-${m.id}`} className={cn("group flex flex-col px-2", outgoing ? "items-end" : "items-start")}>
      {flaggedBy.length > 0 && (
        <span className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-destructive">
          <Flag className="h-3 w-3" />Sinalizada por {flaggedBy.map((a) => (a.usuario_id === userId ? "você" : a.usuarios?.nome ?? "equipe")).join(", ")}
        </span>
      )}
      <div className={cn("relative max-w-[78%] rounded-lg border px-3 py-2 pr-9 text-sm shadow-sm", outgoing ? "border-primary/20 bg-primary/10" : "bg-card", m.status === "erro" && "border-destructive/40", highlighted && "ring-2 ring-ring")}>
        <div className="absolute right-1 top-1">
          <MessageActions
            canReply={!!m.evolution_message_id}
            canEdit={canEditMessage(m, userId)}
            flagged={!!mine?.sinalizada}
            disabled={busy}
            onReply={() => onReply(m)}
            onEdit={() => onEdit(m)}
            onCopy={copy}
            onFlag={() => onFlag(m)}
            onNote={() => onNote(m)}
          />
        </div>
        {author && <p className="mb-0.5 text-[11px] font-semibold text-primary dark:text-foreground">{author}</p>}
        {m.resposta_snapshot && (
          <button type="button" onClick={() => m.resposta_snapshot?.id && onJump(m.resposta_snapshot.id)} className="mb-1.5 block w-full rounded border-l-2 border-primary/50 bg-muted/70 px-2 py-1 text-left text-xs">
            <span className="block font-medium">{m.resposta_snapshot.autor_nome ?? "Mensagem citada"}</span>
            <span className="line-clamp-2 text-muted-foreground">{m.resposta_snapshot.conteudo}</span>
          </button>
        )}
        {m.anexo_tipo && (
          <p className="flex items-center gap-1.5 rounded border border-dashed bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">
            <Paperclip className="h-3.5 w-3.5 shrink-0" />
            <span className="break-all">{attachmentLabel(m.anexo_tipo, m.anexo_nome)}</span>
          </p>
        )}
        {m.conteudo && <p className={cn("whitespace-pre-wrap break-words", m.anexo_tipo && "mt-1.5")}>{m.conteudo}</p>}
        <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
          {m.editada_em && <span>editada ·</span>}
          <span className="tabular-nums">{time(m.enviada_em ?? m.criado_em)}</span>
          {outgoing && <Delivery status={m.status} />}
        </p>
      </div>
      {(m.status === "erro" || canRetryMessage(m)) && (
        <p className="mt-1 flex items-center gap-2 text-xs text-destructive">
          {m.status === "erro" ? `${FAILURE[m.erro_codigo ?? ""] ?? "Não enviada"} (${m.tentativas} de 3 tentativas)` : "Envio não confirmado"}
          {canRetryMessage(m) && (
            <button type="button" disabled={busy} onClick={() => onRetry(m)} className="inline-flex items-center gap-1 font-medium underline underline-offset-2 disabled:opacity-50">
              <RotateCw className="h-3 w-3" />Tentar de novo
            </button>
          )}
        </p>
      )}
      {notes.map((a) => (
        <p key={a.usuario_id} className="mt-1 max-w-[78%] rounded border border-dashed bg-muted/50 px-2 py-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{a.usuario_id === userId ? "Você" : a.usuarios?.nome ?? "Equipe"}</span>
          {a.marcacao && <span className="ml-1 rounded bg-secondary/30 px-1 text-foreground">{a.marcacao}</span>}
          {a.nota && <span className="ml-1 whitespace-pre-wrap break-words">{a.nota}</span>}
        </p>
      ))}
    </div>
  );
}
