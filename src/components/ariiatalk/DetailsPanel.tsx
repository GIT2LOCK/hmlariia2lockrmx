import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, LoaderCircle, Pencil, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import ContactAvatar from "./ContactAvatar";
import ContactHistory from "./ContactHistory";
import TicketsTab from "./TicketsTab";
import { useConversationTickets } from "@/hooks/useAriiaTalk";
import { tagColor } from "./ConversationList";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import { PRIORITY_LABELS, PRIORITY_ORDER, conversationName, one, phoneLabel } from "@/lib/ariiatalk/labels";
import { TAG_PALETTE, categoriaTagColor, contactCategoria, empresaTagColor } from "@/lib/ariiatalkTags";
import { filterContacts, EMPTY_CONTACT_FILTERS } from "@/lib/ariiatalkContacts";
import { findMessageMatches } from "@/lib/ariiatalkMessageSearch";
import type { Conversation, ConversationPriority, Folder, Message, Tag, TalkContact, Team } from "@/lib/ariiatalk/types";

type Note = { id: string; texto: string; criado_em: string; usuario_id: number | null; usuarios?: { nome: string } | { nome: string }[] | null };

type Props = {
  conversation: Conversation;
  messages: Message[];
  teams: Team[];
  tags: Tag[];
  folders: Folder[];
  contacts: TalkContact[] | undefined;
  contactsLoading: boolean;
  busy: boolean;
  onClose: () => void;
  onNeedContacts: () => void;
  onPriority: (prioridade: ConversationPriority) => void;
  onTeam: (equipeId: number | null) => void;
  onToggleTag: (tag: Tag, add: boolean) => void;
  onCreateTag: (nome: string, cor: string) => Promise<boolean>;
  onDeleteTag: (tag: Tag) => void;
  onToggleFolder: (folder: Folder, add: boolean) => void;
  onLinkContact: (contactId: number | null) => void;
  onEditContact: (contact: TalkContact) => void;
  onOpenTicket: () => void;
  onOpenConversation: (id: string) => void;
  onJump: (messageId: string) => void;
};

const label = "text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";
const selectClass = "h-9 w-full rounded-md border bg-background px-2 text-sm";

function ContactNotes({ contactId }: { contactId: number }) {
  const qc = useQueryClient();
  const key = ["ariiatalk", "contact-notes", contactId];
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const notes = useQuery({
    queryKey: key,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => (await talk<{ notes: Note[] }>("conversas", { action: "list_notes", contact_id: contactId })).notes,
  });
  const add = async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      const { note } = await talk<{ note: Note }>("conversas", { action: "add_note", contact_id: contactId, texto: text.trim() });
      qc.setQueryData<Note[]>(key, (current) => [note, ...(current ?? [])]);
      setText("");
    } catch (e) {
      toast.error(talkErrorMessage(e, "Não foi possível salvar a observação."));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await talk("conversas", { action: "delete_note", note_id: id });
      qc.setQueryData<Note[]>(key, (current) => (current ?? []).filter((n) => n.id !== id));
    } catch (e) {
      toast.error(talkErrorMessage(e, "Não foi possível excluir a observação."));
    }
  };
  return (
    <div className="space-y-2">
      <h4 className={label}>Observações do contato</h4>
      <Textarea aria-label="Nova observação" placeholder="Observação sobre este contato (só a equipe vê)" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <Button size="sm" variant="outline" disabled={saving || !text.trim()} onClick={() => void add()}>{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Adicionar observação</Button>
      {notes.isLoading ? <p className="text-xs text-muted-foreground">Carregando...</p>
        : notes.isError ? <p className="text-xs text-destructive">Não foi possível carregar as observações.</p>
        : (notes.data ?? []).length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma observação.</p>
        : <ul className="space-y-2">{notes.data!.map((n) => (
          <li key={n.id} className="group rounded-md border bg-muted/40 p-2 text-sm">
            <p className="whitespace-pre-wrap break-words">{n.texto}</p>
            <p className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{one(n.usuarios)?.nome ?? "Equipe"} · {new Date(n.criado_em).toLocaleDateString("pt-BR")}</span>
              <button type="button" aria-label="Excluir observação" onClick={() => void remove(n.id)} className="opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
            </p>
          </li>
        ))}</ul>}
    </div>
  );
}

export default function DetailsPanel(p: Props) {
  const c = p.conversation;
  const contact = c.contato;
  const name = conversationName(c);
  const [linking, setLinking] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [messageSearch, setMessageSearch] = useState("");
  const [newTag, setNewTag] = useState("");
  const [newTagColor, setNewTagColor] = useState<string>(TAG_PALETTE[0]);
  const ticketCount = useConversationTickets(c.id).data?.length;

  const empresa = one(contact?.empresas);
  const unidade = one(contact?.unidades);
  const categoria = contact ? contactCategoria(contact) : null;
  const candidates = useMemo(
    () => (linking && contactSearch.trim().length >= 2 ? filterContacts(p.contacts ?? [], { ...EMPTY_CONTACT_FILTERS, search: contactSearch }).slice(0, 8) : []),
    [linking, contactSearch, p.contacts],
  );
  const matches = useMemo(() => findMessageMatches(p.messages, messageSearch).slice(-30).reverse(), [p.messages, messageSearch]);

  return (
    <aside aria-label="Detalhes da conversa" className="flex h-full min-h-0 w-full flex-col bg-background">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h3 className="text-sm font-semibold">Detalhes</h3>
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Fechar detalhes" onClick={p.onClose}><X className="h-4 w-4" /></Button>
      </div>
      <Tabs defaultValue="contato" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-3 mt-3 grid grid-cols-3">
          <TabsTrigger value="contato">Contato</TabsTrigger>
          <TabsTrigger value="atendimento">Atendimento</TabsTrigger>
          <TabsTrigger value="chamados">Chamados{ticketCount ? ` (${ticketCount})` : ""}</TabsTrigger>
        </TabsList>

        <TabsContent value="contato" className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
          <div className="flex items-center gap-3">
            <ContactAvatar name={name} photoUrl={c.foto_url} checkedAt={c.foto_consultada_em} conversationId={c.is_grupo ? undefined : c.id} className="h-12 w-12 shrink-0" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{c.is_grupo ? "Grupo do WhatsApp" : phoneLabel(c.remote_jid)}</p>
              {contact?.email && <p className="truncate text-xs text-muted-foreground">{contact.email}</p>}
            </div>
          </div>
          {(empresa || unidade || categoria) && (
            <p className="flex flex-wrap gap-1">
              {empresa && <span className="tag-chip" data-stage-color={empresaTagColor(contact?.empresa_id, empresa.cor)}>{empresa.nome_fantasia}</span>}
              {unidade && <span className="tag-chip-unit">{unidade.nome_unidade}</span>}
              {categoria && <span className="tag-chip" data-stage-color={categoriaTagColor(categoria)}>{categoria}</span>}
            </p>
          )}

          {contact ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => p.onEditContact(contact)}><Pencil className="h-4 w-4" />Editar contato</Button>
              {!c.is_grupo && <Button size="sm" variant="ghost" disabled={p.busy} onClick={() => p.onLinkContact(null)}>Desvincular</Button>}
            </div>
          ) : (
            <div className="space-y-2 rounded-md border border-dashed p-3">
              <p className="text-sm text-muted-foreground">Esta conversa ainda não está ligada a um contato do cadastro.</p>
              {!linking ? (
                <Button size="sm" variant="outline" onClick={() => { setLinking(true); p.onNeedContacts(); }}><UserPlus className="h-4 w-4" />Vincular a um contato</Button>
              ) : (
                <>
                  <Input aria-label="Buscar contato para vincular" placeholder="Nome, telefone ou e-mail" value={contactSearch} onChange={(e) => setContactSearch(e.target.value)} />
                  {p.contactsLoading ? <p className="text-xs text-muted-foreground">Carregando contatos...</p>
                    : contactSearch.trim().length < 2 ? <p className="text-xs text-muted-foreground">Digite ao menos 2 letras.</p>
                    : candidates.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum contato encontrado.</p>
                    : <ul className="space-y-1">{candidates.map((ct) => (
                      <li key={ct.id}><button type="button" disabled={p.busy} onClick={() => { p.onLinkContact(ct.id); setLinking(false); setContactSearch(""); }} className="w-full rounded-md border px-2 py-1.5 text-left text-sm hover:bg-muted">
                        <span className="block truncate font-medium">{ct.nome}</span><span className="block truncate text-xs text-muted-foreground">{ct.telefone ?? ct.email ?? "Sem telefone"}</span>
                      </button></li>
                    ))}</ul>}
                </>
              )}
            </div>
          )}

          {contact && <ContactNotes contactId={contact.id} />}
          {contact && <ContactHistory key={contact.id} contactId={contact.id} currentConversationId={c.id} onOpenConversation={p.onOpenConversation} />}

          <div className="space-y-2">
            <h4 className={label}>Pesquisar na conversa</h4>
            <label className="flex h-9 items-center gap-2 rounded-md border px-2.5">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input aria-label="Pesquisar na conversa" placeholder="Texto da mensagem" value={messageSearch} onChange={(e) => setMessageSearch(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </label>
            {messageSearch.trim() && (matches.length === 0
              ? <p className="text-xs text-muted-foreground">Nada encontrado nas mensagens carregadas. Carregue mensagens anteriores no chat para pesquisar mais longe.</p>
              : <ul className="space-y-1">{matches.map(({ message, start, end }) => (
                <li key={message.id}><button type="button" onClick={() => p.onJump(message.id)} className="w-full rounded-md border px-2 py-1.5 text-left text-xs hover:bg-muted">
                  <span className="line-clamp-2 break-words">{message.conteudo!.slice(Math.max(0, start - 30), start)}<mark className="rounded bg-secondary/40 px-0.5 text-foreground">{message.conteudo!.slice(start, end)}</mark>{message.conteudo!.slice(end, end + 60)}</span>
                  <span className="text-muted-foreground">{new Date(message.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                </button></li>
              ))}</ul>)}
          </div>
        </TabsContent>

        <TabsContent value="atendimento" className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
          <div className="space-y-1.5">
            <label htmlFor="talk-prioridade" className={label}>Prioridade</label>
            <select id="talk-prioridade" className={selectClass} disabled={p.busy} value={c.prioridade} onChange={(e) => p.onPriority(e.target.value as ConversationPriority)}>
              {PRIORITY_ORDER.map((k) => <option key={k} value={k}>{PRIORITY_LABELS[k]}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="talk-equipe" className={label}>Equipe</label>
            <select id="talk-equipe" className={selectClass} disabled={p.busy} value={c.equipe_id ?? ""} onChange={(e) => p.onTeam(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Sem equipe</option>
              {p.teams.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              {c.equipe_id && !p.teams.some((t) => t.id === c.equipe_id) && <option value={c.equipe_id}>{c.equipe_nome ?? "Equipe inativa"}</option>}
            </select>
          </div>

          <div className="space-y-2">
            <h4 className={label}>Etiquetas</h4>
            {p.tags.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma etiqueta criada.</p>}
            <div className="flex flex-wrap gap-1.5">
              {p.tags.map((t) => {
                const on = c.etiqueta_ids.includes(t.id);
                return (
                  <span key={t.id} className="group inline-flex items-center">
                    <button type="button" aria-pressed={on} disabled={p.busy} onClick={() => p.onToggleTag(t, !on)} data-stage-color={tagColor(t)} className={cn("tag-chip gap-1 !py-0.5 !text-xs", !on && "opacity-50 hover:opacity-100")}>{on && <Check className="h-3 w-3" />}{t.nome}</button>
                    <button type="button" aria-label={`Excluir etiqueta ${t.nome}`} title="Excluir etiqueta para todos" onClick={() => p.onDeleteTag(t)} className="ml-0.5 hidden text-muted-foreground hover:text-destructive group-hover:inline focus-visible:inline"><X className="h-3 w-3" /></button>
                  </span>
                );
              })}
            </div>
            <form className="space-y-1.5" onSubmit={async (e) => { e.preventDefault(); if (newTag.trim() && (await p.onCreateTag(newTag.trim(), newTagColor))) setNewTag(""); }}>
              <div className="flex gap-1.5">
                <Input aria-label="Nome da nova etiqueta" placeholder="Nova etiqueta" maxLength={40} value={newTag} onChange={(e) => setNewTag(e.target.value)} className="h-8 text-sm" />
                <Button type="submit" size="sm" variant="outline" className="h-8" disabled={!newTag.trim()}><Plus className="h-4 w-4" />Criar</Button>
              </div>
              <div role="radiogroup" aria-label="Cor da etiqueta" className="flex gap-1.5">
                {TAG_PALETTE.map((color) => (
                  <button key={color} type="button" role="radio" aria-checked={newTagColor === color} aria-label={color} onClick={() => setNewTagColor(color)} data-stage-color={color} className={cn("stage-swatch h-5 w-5 rounded-full", newTagColor === color && "ring-2 ring-ring ring-offset-2 ring-offset-background")} />
                ))}
              </div>
            </form>
          </div>

          <div className="space-y-2">
            <h4 className={label}>Minhas pastas</h4>
            {p.folders.length === 0
              ? <p className="text-xs text-muted-foreground">Crie pastas na coluna de filas. Só você vê as suas.</p>
              : <div className="flex flex-wrap gap-1.5">{p.folders.map((f) => {
                const on = c.pasta_ids.includes(f.id);
                return <button key={f.id} type="button" aria-pressed={on} disabled={p.busy} onClick={() => p.onToggleFolder(f, !on)} className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs", on ? "border-primary/40 bg-primary/10 font-medium" : "text-muted-foreground hover:bg-muted")}>{on && <Check className="h-3 w-3" />}{f.nome}</button>;
              })}</div>}
          </div>

          <dl className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
            <div className="flex justify-between gap-2"><dt>Número</dt><dd className="truncate text-foreground">{c.instancia_nome ?? "—"}</dd></div>
            <div className="flex justify-between gap-2"><dt>Iniciada em</dt><dd className="text-foreground">{new Date(c.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</dd></div>
          </dl>
        </TabsContent>

        <TabsContent value="chamados" className="min-h-0 flex-1 overflow-y-auto p-3">
          <TicketsTab key={c.id} conversationId={c.id} contactId={c.contato_id} onOpenTicket={p.onOpenTicket} />
        </TabsContent>
      </Tabs>
    </aside>
  );
}
