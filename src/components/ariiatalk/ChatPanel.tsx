import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, CheckCircle2, LoaderCircle, PanelRight, Paperclip, Reply, RotateCcw, Send, Star, StickyNote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import ContactAvatar from "./ContactAvatar";
import ConversationAssignee from "./ConversationAssignee";
import MessageItem from "./MessageItem";
import { Link } from "react-router-dom";
import { STATUS_LABELS, STATUS_ORDER, conversationName, eventText, eventTicketId, phoneLabel } from "@/lib/ariiatalk/labels";
import { toast } from "sonner";
import { MAX_UPLOAD_BYTES, fileSizeLabel } from "@/lib/ariiatalk/media";
import type { Conversation, ConversationStatus, Message, Staff, TalkEvent } from "@/lib/ariiatalk/types";

type Props = {
  conversation: Conversation;
  messages: Message[];
  events: TalkEvent[];
  loading: boolean;
  error: boolean;
  hasOlder: boolean;
  loadingOlder: boolean;
  staff: Staff[];
  userId: number | undefined;
  draft: string;
  busy: boolean;
  highlightId: string | null;
  detailsOpen: boolean;
  onDraft: (text: string) => void;
  onLoadOlder: () => void;
  onRetryLoad: () => void;
  onBack: () => void;
  onToggleDetails: () => void;
  onAssign: (responsavelId: number | null) => void;
  onStatus: (status: ConversationStatus) => void;
  onFavorite: (favorita: boolean) => void;
  onSend: (text: string, replyTo: Message | null, file: File | null) => Promise<boolean>;
  onNote: (text: string) => Promise<boolean>;
  onEdit: (message: Message, text: string) => Promise<boolean>;
  onAnnotate: (message: Message, values: { sinalizada: boolean; nota: string; marcacao: string }) => Promise<boolean>;
  onRetry: (message: Message) => void;
  onJump: (messageId: string) => void;
};

type TimelineRow = { kind: "message"; at: string; message: Message } | { kind: "event"; at: string; event: TalkEvent } | { kind: "day"; at: string; label: string };

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86400000);
  if (d.toDateString() === today.toDateString()) return "Hoje";
  if (d.toDateString() === yesterday.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

export default function ChatPanel(p: Props) {
  const c = p.conversation;
  const name = conversationName(c);
  const scroller = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"mensagem" | "nota">("mensagem");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<{ message: Message; text: string } | null>(null);
  const [annotating, setAnnotating] = useState<{ message: Message; nota: string; marcacao: string; sinalizada: boolean } | null>(null);

  // Events older than the loaded messages wait until those messages are loaded.
  const rows = useMemo<TimelineRow[]>(() => {
    const oldest = p.messages[0]?.criado_em;
    const items: TimelineRow[] = [
      ...p.messages.map((message) => ({ kind: "message" as const, at: message.criado_em, message })),
      ...p.events.filter((e) => !p.hasOlder || !oldest || e.criado_em >= oldest).map((event) => ({ kind: "event" as const, at: event.criado_em, event })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    const out: TimelineRow[] = [];
    let last = "";
    for (const item of items) {
      const day = new Date(item.at).toDateString();
      if (day !== last) { out.push({ kind: "day", at: item.at, label: dayLabel(item.at) }); last = day; }
      out.push(item);
    }
    return out;
  }, [p.messages, p.events, p.hasOlder]);

  useEffect(() => { setReplyTo(null); setMode("mensagem"); setAtBottom(true); setFile(null); }, [c.id]);

  // Keeps the reading position when older messages are added on top; follows new ones only at the bottom.
  const lastId = p.messages[p.messages.length - 1]?.id;
  const firstId = p.messages[0]?.id;
  const anchor = useRef<{ conversation: string; first?: string; height: number }>({ conversation: "", height: 0 });
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const prev = anchor.current;
    if (prev.conversation !== c.id) el.scrollTop = el.scrollHeight;
    else if (prev.first && firstId !== prev.first) el.scrollTop += el.scrollHeight - prev.height;
    else if (atBottom) el.scrollTop = el.scrollHeight;
    anchor.current = { conversation: c.id, first: firstId, height: el.scrollHeight };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, firstId, lastId, rows.length]);

  const submit = async () => {
    const text = p.draft.trim();
    const attached = mode === "mensagem" ? file : null;
    if ((!text && !attached) || p.busy) return;
    const ok = mode === "nota" ? await p.onNote(text) : await p.onSend(text, replyTo, attached);
    if (ok) {
      p.onDraft("");
      setFile(null);
      setReplyTo(null);
      setAtBottom(true);
      requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; });
    }
  };

  const resolved = c.status === "resolvida";

  return (
    <section aria-label={`Conversa com ${name}`} className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <header className="space-y-2 border-b px-3 py-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 md:hidden" aria-label="Voltar para a lista" onClick={p.onBack}><ArrowLeft className="h-4 w-4" /></Button>
          <ContactAvatar name={name} photoUrl={c.foto_url} checkedAt={c.foto_consultada_em} conversationId={c.is_grupo ? undefined : c.id} className="h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold">{name}</h2>
            <p className="truncate text-xs text-muted-foreground">{c.is_grupo ? "Grupo" : phoneLabel(c.remote_jid)}{c.instancia_nome ? ` · ${c.instancia_nome}` : ""}</p>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={c.favorita ? "Remover dos favoritos" : "Marcar como favorita"} aria-pressed={c.favorita} onClick={() => p.onFavorite(!c.favorita)}>
            <Star className={cn("h-4 w-4", c.favorita && "fill-[hsl(var(--stage-ambar))] text-[hsl(var(--stage-ambar))]")} />
          </Button>
          <Button variant={p.detailsOpen ? "secondary" : "ghost"} size="icon" className="h-8 w-8 shrink-0" aria-label="Detalhes da conversa" aria-pressed={p.detailsOpen} onClick={p.onToggleDetails}><PanelRight className="h-4 w-4" /></Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ConversationAssignee staff={p.staff} value={c.responsavel_id} valueName={c.responsavel_nome} userId={p.userId} disabled={p.busy} onChange={p.onAssign} />
          <Select value={c.status} disabled={p.busy} onValueChange={(v) => p.onStatus(v as ConversationStatus)}>
            <SelectTrigger aria-label="Status da conversa" className="h-8 w-[9.5rem] text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>{STATUS_ORDER.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant={resolved ? "outline" : "default"} size="sm" className="h-8" disabled={p.busy} onClick={() => p.onStatus(resolved ? "aberta" : "resolvida")}>
            {resolved ? <><RotateCcw className="h-4 w-4" />Reabrir</> : <><CheckCircle2 className="h-4 w-4" />Resolver</>}
          </Button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          onScroll={(e) => { const el = e.currentTarget; setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80); }}
          className="h-full space-y-2 overflow-y-auto bg-muted/30 py-3"
        >
          {p.hasOlder && (
            <div className="flex justify-center pb-1">
              <Button variant="outline" size="sm" disabled={p.loadingOlder} onClick={p.onLoadOlder}>
                {p.loadingOlder && <LoaderCircle className="h-4 w-4 animate-spin" />}Carregar mensagens anteriores
              </Button>
            </div>
          )}
          {p.loading ? (
            <p className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Carregando mensagens...</p>
          ) : p.error ? (
            <div className="p-8 text-center text-sm">
              <p className="text-destructive">Não foi possível carregar as mensagens.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={p.onRetryLoad}>Tentar novamente</Button>
            </div>
          ) : rows.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Nenhuma mensagem nesta conversa ainda.</p>
          ) : rows.map((row) => row.kind === "day" ? (
            <p key={`d-${row.at}`} className="flex justify-center"><span className="rounded-full bg-background px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm">{row.label}</span></p>
          ) : row.kind === "event" ? (
            <p key={`e-${row.event.id}`} className="px-4 text-center text-[11px] text-muted-foreground">
              {eventText(row.event)} · {new Date(row.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              {eventTicketId(row.event) && <> · <Link to={`/dashboard/chamados/${eventTicketId(row.event)}`} className="font-medium text-foreground underline underline-offset-2 hover:text-primary">Ver chamado</Link></>}
            </p>
          ) : (
            <MessageItem
              key={row.message.id}
              message={row.message}
              userId={p.userId}
              isGroup={c.is_grupo}
              highlighted={p.highlightId === row.message.id}
              busy={p.busy}
              onReply={(m) => { setMode("mensagem"); setReplyTo(m); }}
              onEdit={(m) => setEditing({ message: m, text: m.conteudo ?? "" })}
              onFlag={(m) => { const mine = m.anotacoes?.find((a) => a.usuario_id === p.userId); void p.onAnnotate(m, { sinalizada: !mine?.sinalizada, nota: mine?.nota ?? "", marcacao: mine?.marcacao ?? "" }); }}
              onNote={(m) => { const mine = m.anotacoes?.find((a) => a.usuario_id === p.userId); setAnnotating({ message: m, nota: mine?.nota ?? "", marcacao: mine?.marcacao ?? "", sinalizada: !!mine?.sinalizada }); }}
              onRetry={p.onRetry}
              onJump={p.onJump}
            />
          ))}
        </div>
        {!atBottom && (
          <Button size="icon" variant="secondary" className="absolute bottom-3 right-4 h-9 w-9 rounded-full shadow-md" aria-label="Ir para as últimas mensagens" onClick={() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }}>
            <ArrowDown className="h-4 w-4" />
          </Button>
        )}
      </div>

      <footer className="border-t p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Tipo de mensagem" className="inline-flex rounded-md border p-0.5 text-xs">
          <button role="tab" type="button" aria-selected={mode === "mensagem"} onClick={() => setMode("mensagem")} className={cn("flex items-center gap-1.5 rounded px-2.5 py-1 font-medium", mode === "mensagem" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}><Send className="h-3.5 w-3.5" />Mensagem</button>
          <button role="tab" type="button" aria-selected={mode === "nota"} onClick={() => { setMode("nota"); setReplyTo(null); }} data-stage-color="ambar" className={cn("flex items-center gap-1.5 rounded px-2.5 py-1 font-medium", mode === "nota" ? "bg-[hsl(var(--stage-color))] text-[hsl(var(--stage-foreground))]" : "text-muted-foreground hover:bg-muted")}><StickyNote className="h-3.5 w-3.5" />Nota interna</button>
        </div>
        <span className="hidden text-[11px] text-muted-foreground sm:inline">Enter envia · Shift+Enter quebra a linha</span>
        </div>
        {replyTo && (
          <div className="mb-2 flex items-start gap-2 rounded-md border-l-2 border-primary bg-muted/60 px-2 py-1.5 text-xs">
            <Reply className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1"><span className="block font-medium">Respondendo a {replyTo.direcao === "saida" ? replyTo.autor_nome ?? "equipe" : replyTo.remetente_nome ?? name}</span><span className="line-clamp-2 text-muted-foreground">{replyTo.conteudo ?? "Anexo"}</span></span>
            <button type="button" aria-label="Cancelar resposta" onClick={() => setReplyTo(null)}><X className="h-4 w-4 text-muted-foreground" /></button>
          </div>
        )}
        {file && mode === "mensagem" && (
          <div className="mb-2 flex items-center gap-2 rounded-md border bg-muted/60 px-2 py-1.5 text-xs">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate"><span className="font-medium">{file.name}</span> <span className="text-muted-foreground">· {fileSizeLabel(file.size)}</span></span>
            <button type="button" aria-label="Remover arquivo" disabled={p.busy} onClick={() => setFile(null)}><X className="h-4 w-4 text-muted-foreground" /></button>
          </div>
        )}
        <div className="flex items-end gap-2">
          {mode === "mensagem" && (
            <>
              <input
                ref={picker}
                type="file"
                className="hidden"
                aria-label="Escolher arquivo"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  if (chosen && chosen.size > MAX_UPLOAD_BYTES) { toast.error("O arquivo passa do limite de 20 MB."); return; }
                  setFile(chosen);
                }}
              />
              <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label="Anexar arquivo" disabled={p.busy} onClick={() => picker.current?.click()}>
                <Paperclip className="h-4 w-4" />
              </Button>
            </>
          )}
          <Textarea
            aria-label={mode === "nota" ? "Nota interna" : "Mensagem"}
            placeholder={mode === "nota" ? "Nota só para a equipe, não vai ao contato" : file ? "Legenda (opcional)" : "Escreva uma mensagem"}
            value={p.draft}
            maxLength={4000}
            rows={2}
            data-stage-color="ambar"
            onChange={(e) => p.onDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}
            className={cn("max-h-40 min-h-[2.75rem] flex-1 resize-none", mode === "nota" && "border-[hsl(var(--stage-color)/0.5)] bg-[hsl(var(--stage-color)/0.08)]")}
          />
          <Button onClick={() => void submit()} disabled={p.busy || (!p.draft.trim() && !(file && mode === "mensagem"))} className="h-11 shrink-0">
            {p.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : mode === "nota" ? <StickyNote className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            {mode === "nota" ? "Salvar nota" : "Enviar"}
          </Button>
        </div>
      </footer>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar mensagem no WhatsApp</DialogTitle><DialogDescription>O contato verá o texto corrigido, com a sua assinatura.</DialogDescription></DialogHeader>
          <Textarea aria-label="Novo texto" rows={5} maxLength={4000} value={editing?.text ?? ""} onChange={(e) => editing && setEditing({ ...editing, text: e.target.value })} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button disabled={p.busy || !editing?.text.trim()} onClick={async () => { if (editing && (await p.onEdit(editing.message, editing.text.trim()))) setEditing(null); }}>Salvar edição</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!annotating} onOpenChange={(open) => !open && setAnnotating(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nota e marcação interna</DialogTitle><DialogDescription>Fica só para a equipe. Nada disso é enviado ao WhatsApp.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <Input aria-label="Marcação" placeholder="Marcação curta (ex.: Retornar)" maxLength={60} value={annotating?.marcacao ?? ""} onChange={(e) => annotating && setAnnotating({ ...annotating, marcacao: e.target.value })} />
            <Textarea aria-label="Nota" placeholder="Nota sobre esta mensagem" rows={4} maxLength={2000} value={annotating?.nota ?? ""} onChange={(e) => annotating && setAnnotating({ ...annotating, nota: e.target.value })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnnotating(null)}>Cancelar</Button>
            <Button disabled={p.busy} onClick={async () => { if (annotating && (await p.onAnnotate(annotating.message, { sinalizada: annotating.sinalizada, nota: annotating.nota.trim(), marcacao: annotating.marcacao.trim() }))) setAnnotating(null); }}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
