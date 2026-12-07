import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MediaCacheProvider } from "@/components/ariiatalk/MediaCacheProvider";
import { uploadAttachment } from "@/lib/ariiatalk/media";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, LoaderCircle, MessageCircle, Smartphone, Users, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import QueueSidebar, { type QueueSelection } from "@/components/ariiatalk/QueueSidebar";
import ConversationList from "@/components/ariiatalk/ConversationList";
import ChatPanel from "@/components/ariiatalk/ChatPanel";
import DetailsPanel from "@/components/ariiatalk/DetailsPanel";
import ContactsView from "@/components/ariiatalk/ContactsView";
import InstancesView from "@/components/ariiatalk/InstancesView";
import IndicatorsView from "@/components/ariiatalk/IndicatorsView";
import NewContactDialog from "@/components/ariiatalk/NewContactDialog";
import EditContactDialog from "@/components/ariiatalk/EditContactDialog";
import DeleteContactDialog from "@/components/ariiatalk/DeleteContactDialog";
import OpenTicketDialog from "@/components/ariiatalk/OpenTicketDialog";
import { useConversationDraft } from "@/hooks/useConversationDraft";
import {
  applyConversation, patchConversation, refreshLists, talkKeys,
  useConversation, useConversationList, useListSync, useMessages, useTalkBootstrap, useTalkCounters,
} from "@/hooks/useAriiaTalk";
import { activitySignature } from "../../supabase/functions/_shared/ariiatalkSync";
import { TalkError, talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import { INDICATOR_PARAMS, conversationName, filtersFromParams, indicatorFiltersFromParams, listRequest } from "@/lib/ariiatalk/labels";
import { detectNotifications, playNotificationSound, type NotifiableConversation } from "@/lib/ariiatalkNotifications";
import type { Bootstrap, Conversation, ConversationPriority, ConversationStatus, Folder, IndicatorFilters, LinkedTicket, ListFilters, Message, Tag, TalkContact } from "@/lib/ariiatalk/types";

type View = "conversas" | "contatos" | "numeros" | "indicadores";
type EmpresaOpt = { id: number; nome_fantasia: string; cor: string | null };
type UnidadeOpt = { id: number; nome_unidade: string; empresa_id: number | null };

const VIEWS: Array<{ id: View; label: string; icon: typeof MessageCircle }> = [
  { id: "conversas", label: "Conversas", icon: MessageCircle },
  { id: "contatos", label: "Contatos", icon: Users },
  { id: "numeros", label: "Números", icon: Smartphone },
  { id: "indicadores", label: "Indicadores", icon: BarChart3 },
];

export default function AriiaTalk() {
  const { user } = useUser();
  const userId = user?.id || undefined;
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();

  const view = (VIEWS.some((v) => v.id === params.get("view")) ? params.get("view") : "conversas") as View;
  const selectedId = params.get("c");
  const filterKey = ["fila", "equipe", "pasta", "instancia", "etiqueta", "prioridade", "q"].map((k) => params.get(k) ?? "").join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const filters = useMemo(() => filtersFromParams(params), [filterKey]);

  const setParam = useCallback((patch: Record<string, string | null>, replace = false) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) value ? next.set(key, value) : next.delete(key);
      return next;
    }, { replace });
  }, [setParams]);

  const indicatorKey = Object.values(INDICATOR_PARAMS).map((k) => params.get(k) ?? "").join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const indicatorFilters = useMemo(() => indicatorFiltersFromParams(params), [indicatorKey]);
  const setIndicatorFilter = useCallback((patch: Partial<IndicatorFilters>) => {
    setParam(Object.fromEntries(Object.entries(patch).map(([key, value]) => [INDICATOR_PARAMS[key as keyof IndicatorFilters], value === null || value === "7d" ? null : String(value)])), true);
  }, [setParam]);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [needContacts, setNeedContacts] = useState(false);
  const [newContactOpen, setNewContactOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<TalkContact | null>(null);
  const [deletingContact, setDeletingContact] = useState<TalkContact | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [deletingTag, setDeletingTag] = useState<Tag | null>(null);

  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  // Live updates and own actions refresh only the conversations that changed (one small request).
  const { live, sync } = useListSync(userId, filters, view === "conversas");

  const bootstrap = useTalkBootstrap(userId);
  const counters = useTalkCounters(userId, !!bootstrap.data);
  const list = useConversationList(userId, filters);
  const { conversation: selected, isLoading: selectedLoading, isError: selectedMissing } = useConversation(selectedId, list.conversations.find((c) => c.id === selectedId));
  const history = useMessages(selectedId);
  const draft = useConversationDraft(userId, selectedId);

  const boot = bootstrap.data;
  const setBoot = useCallback((update: (b: Bootstrap) => Bootstrap) => {
    if (userId) qc.setQueryData<Bootstrap>(talkKeys.bootstrap(userId), (b) => b && update(b));
  }, [qc, userId]);

  // Contacts and companies are only fetched when a screen needs them, then kept.
  const contactsWanted = view === "contatos" || needContacts;
  const contacts = useQuery({
    queryKey: ["ariiatalk", "contacts", userId],
    enabled: !!userId && contactsWanted,
    // The whole contact registry is a large download: kept for the session and updated in place on edits.
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => (await talk<{ contacts: TalkContact[] }>("conversas", { action: "list_contacts" })).contacts,
  });
  const registry = useQuery({
    queryKey: ["ariiatalk", "registry", userId],
    enabled: !!userId && (view === "contatos" || newContactOpen || ticketOpen),
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: () => talk<{ empresas: EmpresaOpt[]; unidades: UnidadeOpt[] }>("conversas", { action: "list_empresas_unidades" }),
  });
  const setContacts = (update: (rows: TalkContact[]) => TalkContact[]) =>
    qc.setQueryData<TalkContact[]>(["ariiatalk", "contacts", userId], (rows) => rows && update(rows));

  // The chat is fetched again only when the open conversation got something for its timeline:
  // a message, or a change of status, assignee, team or priority (by anyone, live or polled).
  const selectedActivity = activitySignature(selected);
  const seenActivity = useRef<{ id: string | null; activity: string }>({ id: null, activity: "" });
  useEffect(() => {
    const prev = seenActivity.current;
    seenActivity.current = { id: selectedId, activity: selectedActivity };
    if (selectedId && prev.id === selectedId && prev.activity && selectedActivity && selectedActivity !== prev.activity) {
      void qc.invalidateQueries({ queryKey: talkKeys.messages(selectedId) });
    }
  }, [selectedId, selectedActivity, qc]);

  // Opening a conversation marks it read for this attendant: reflect it at once.
  const historyLoaded = !history.isLoading && !history.isError;
  useEffect(() => {
    if (!selectedId || !historyLoaded) return;
    patchConversation(qc, selectedId, (c) => (c.nao_lidas ? { ...c, nao_lidas: 0 } : c));
    void qc.invalidateQueries({ queryKey: ["ariiatalk", "counters"] });
  }, [selectedId, historyLoaded, qc]);

  // Sound and popup for new messages, assignments and new conversations on the first page.
  const requestKey = JSON.stringify(listRequest(filters));
  const snapshot = useRef<{ key: string; rows: NotifiableConversation[] } | null>(null);
  const ownAssignments = useRef(new Set<string>());
  useEffect(() => {
    if (!list.firstPage) return;
    const prev = snapshot.current?.key === requestKey ? snapshot.current.rows : null;
    snapshot.current = { key: requestKey, rows: list.firstPage };
    const alerts = detectNotifications(prev, list.firstPage, userId, ownAssignments.current)
      .filter((n) => !(n.kind === "message" && n.conversationId === selectedRef.current && document.visibilityState === "visible"));
    ownAssignments.current.clear();
    if (!alerts.length) return;
    playNotificationSound();
    alerts.slice(0, 3).forEach((n) => toast(n.title, { description: n.description, action: { label: "Abrir", onClick: () => setParam({ c: n.conversationId, view: null }) } }));
  }, [list.firstPage, requestKey, userId, setParam]);

  /** Runs a server action; shows a friendly message when it fails. Returns the result or null. */
  const run = useCallback(async <T,>(action: () => Promise<T>, fallback?: string): Promise<T | null> => {
    setBusy(true);
    try {
      return await action();
    } catch (error) {
      if (error instanceof TalkError && error.code === "assignment_conflict") {
        const who = typeof error.data?.responsavel_nome === "string" ? error.data.responsavel_nome : null;
        toast.warning(who ? `${who} assumiu esta conversa antes de você.` : "O responsável desta conversa mudou antes da sua alteração.", { description: "Nada foi sobrescrito. A conversa foi atualizada." });
        if (selectedRef.current) sync([selectedRef.current]);
        else refreshLists(qc);
      } else {
        toast.error(talkErrorMessage(error, fallback));
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, [qc, sync]);

  const conversationAction = async (body: Record<string, unknown>, fallback: string) => {
    if (!selected) return false;
    const data = await run(() => talk<{ conversation: Conversation }>("conversas", { conversation_id: selected.id, ...body }), fallback);
    if (!data?.conversation) return false;
    // The answer already updates the screen; the sync settles list membership and counters.
    applyConversation(qc, data.conversation);
    sync([data.conversation.id]);
    return true;
  };

  const selectQueue = (selection: QueueSelection) => setParam({
    fila: selection.kind === "fila" && selection.id !== "todas" ? selection.id : null,
    equipe: selection.kind === "equipe" ? String(selection.id) : null,
    pasta: selection.kind === "pasta" ? selection.id : null,
    instancia: selection.kind === "instancia" ? selection.id : null,
    q: null,
  });
  const applyFilter = (patch: Partial<ListFilters>) => setParam({
    ...("busca" in patch ? { q: patch.busca || null } : {}),
    ...("prioridade" in patch ? { prioridade: patch.prioridade ?? null } : {}),
    ...("etiqueta_id" in patch ? { etiqueta: patch.etiqueta_id ?? null } : {}),
  }, "busca" in patch);

  const assign = (responsavelId: number | null) => {
    if (!selected || responsavelId === selected.responsavel_id) return;
    if (responsavelId === userId) ownAssignments.current.add(selected.id);
    // `esperado` is the assignee this screen is showing: the server refuses if someone changed it first.
    void conversationAction({ action: "assign", responsavel_id: responsavelId, esperado: selected.responsavel_id }, "Não foi possível alterar o responsável.");
  };
  const setStatus = (status: ConversationStatus) => {
    if (selected && status !== selected.status) void conversationAction({ action: "set_status", status }, "Não foi possível alterar o status.");
  };
  const setPriority = (prioridade: ConversationPriority) => void conversationAction({ action: "set_priority", prioridade }, "Não foi possível alterar a prioridade.");
  const setTeam = (equipe_id: number | null) => void conversationAction({ action: "set_team", equipe_id }, "Não foi possível alterar a equipe.");
  const linkContact = (contact_id: number | null) => void conversationAction({ action: "link_contact", contact_id }, "Não foi possível vincular o contato.");

  const toggleFavorite = async (favorita: boolean) => {
    if (!selected) return;
    const id = selected.id;
    patchConversation(qc, id, (c) => ({ ...c, favorita }));
    const ok = await run(() => talk("conversas", { action: "toggle_favorite", conversation_id: id, favorita }), "Não foi possível atualizar os favoritos.");
    if (!ok) patchConversation(qc, id, (c) => ({ ...c, favorita: !favorita }));
    else sync([id]);
  };
  const toggleTag = async (tag: Tag, add: boolean) => {
    if (!selected) return;
    const id = selected.id;
    const ok = await run(() => talk("conversas", { action: "toggle_tag", conversation_id: id, tag_id: tag.id, add }), "Não foi possível atualizar as etiquetas.");
    if (ok) patchConversation(qc, id, (c) => ({ ...c, etiqueta_ids: add ? [...new Set([...c.etiqueta_ids, tag.id])] : c.etiqueta_ids.filter((t) => t !== tag.id) }));
  };
  const toggleFolder = async (folder: Folder, add: boolean) => {
    if (!selected) return;
    const id = selected.id;
    const ok = await run(() => talk("conversas", { action: "toggle_folder", conversation_id: id, folder_id: folder.id, add }), "Não foi possível atualizar as pastas.");
    if (!ok) return;
    patchConversation(qc, id, (c) => ({ ...c, pasta_ids: add ? [...new Set([...c.pasta_ids, folder.id])] : c.pasta_ids.filter((f) => f !== folder.id) }));
    sync([id]);
  };
  const createTag = async (nome: string, cor: string) => {
    const data = await run(() => talk<{ tag: Tag }>("conversas", { action: "create_tag", nome, cor }), "Não foi possível criar a etiqueta.");
    if (!data) return false;
    setBoot((b) => ({ ...b, etiquetas: [...b.etiquetas, data.tag].sort((a, z) => a.nome.localeCompare(z.nome)) }));
    return true;
  };
  const createFolder = async (nome: string) => {
    const data = await run(() => talk<{ folder: Folder }>("conversas", { action: "create_folder", nome }), "Não foi possível criar a pasta.");
    if (!data) return false;
    setBoot((b) => ({ ...b, pastas: [...b.pastas, data.folder].sort((a, z) => a.nome.localeCompare(z.nome)) }));
    return true;
  };
  const deleteFolder = async (folder: Folder) => {
    if (!(await run(() => talk("conversas", { action: "delete_folder", folder_id: folder.id }), "Não foi possível excluir a pasta."))) return;
    setBoot((b) => ({ ...b, pastas: b.pastas.filter((f) => f.id !== folder.id) }));
    if (filters.pasta_id === folder.id) setParam({ pasta: null });
    setDeletingFolder(null);
    refreshLists(qc);
  };
  const deleteTag = async (tag: Tag) => {
    if (!(await run(() => talk("conversas", { action: "delete_tag", tag_id: tag.id }), "Não foi possível excluir a etiqueta."))) return;
    setBoot((b) => ({ ...b, etiquetas: b.etiquetas.filter((t) => t.id !== tag.id) }));
    if (filters.etiqueta_id === tag.id) setParam({ etiqueta: null });
    setDeletingTag(null);
    refreshLists(qc);
  };

  const afterMessage = (message: Message | undefined) => {
    if (message) history.upsertMessage(message);
    const conversationId = message?.conversa_id ?? selectedId;
    if (conversationId) sync([conversationId]);
  };
  const send = async (texto: string, replyTo: Message | null, file: File | null = null) => {
    if (!selected) return false;
    setBusy(true);
    try {
      // The file goes straight to private Storage; only metadata is sent with the message.
      const anexo = file ? await uploadAttachment(selected.id, file) : null;
      const data = await talk<{ message: Message }>("mensagens", { action: "send", conversa_id: selected.id, texto, resposta_mensagem_id: replyTo?.id ?? null, ...(anexo ? { anexo } : {}) });
      afterMessage({ ...data.message, anotacoes: [] });
      return true;
    } catch (error) {
      // The failed message stays in the chat, marked, with "Tentar de novo".
      const failed = error instanceof TalkError ? (error.data?.message as Message | undefined) : undefined;
      if (failed) afterMessage({ ...failed, anotacoes: [] });
      toast.error(talkErrorMessage(error, "Não foi possível enviar a mensagem."));
      return !!failed;
    } finally {
      setBusy(false);
    }
  };
  const retry = async (message: Message) => {
    setBusy(true);
    try {
      const data = await talk<{ message: Message }>("mensagens", { action: "retry", conversa_id: message.conversa_id, mensagem_id: message.id });
      afterMessage({ ...message, ...data.message });
    } catch (error) {
      const failed = error instanceof TalkError ? (error.data?.message as Message | undefined) : undefined;
      if (failed) afterMessage({ ...message, ...failed });
      toast.error(talkErrorMessage(error, "Não foi possível reenviar a mensagem."));
    } finally {
      setBusy(false);
    }
  };
  const addNote = async (texto: string) => {
    if (!selected) return false;
    const data = await run(() => talk<{ message: Message }>("mensagens", { action: "note", conversa_id: selected.id, texto }), "Não foi possível salvar a nota.");
    if (data) history.upsertMessage(data.message);
    return !!data;
  };
  const editMessage = async (message: Message, texto: string) => {
    const ok = await run(() => talk("mensagens", { action: "edit", conversa_id: message.conversa_id, mensagem_id: message.id, texto }), "Não foi possível editar a mensagem.");
    if (ok) { history.upsertMessage({ ...message, conteudo: texto, editada_em: new Date().toISOString() }); sync([message.conversa_id]); }
    return !!ok;
  };
  const annotate = async (message: Message, values: { sinalizada: boolean; nota: string; marcacao: string }) => {
    const ok = await run(() => talk("mensagens", { action: "annotate", conversa_id: message.conversa_id, mensagem_id: message.id, ...values }), "Não foi possível salvar a anotação.");
    if (ok && userId) {
      const others = (message.anotacoes ?? []).filter((a) => a.usuario_id !== userId);
      history.upsertMessage({ ...message, anotacoes: [...others, { usuario_id: userId, ...values, usuarios: { nome: user?.nome ?? "Você" } }] });
    }
    return !!ok;
  };

  // Jumps to a message, loading older pages (up to 10) when it is not on screen yet.
  const jump = useCallback(async (messageId: string) => {
    const show = () => {
      const el = document.getElementById(`msg-${messageId}`);
      if (!el) return false;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      setHighlightId(messageId);
      window.setTimeout(() => setHighlightId((id) => (id === messageId ? null : id)), 2500);
      return true;
    };
    if (!show()) toast.info("Essa mensagem é mais antiga. Use \"Carregar mensagens anteriores\" para chegar até ela.");
  }, []);

  // A ticket opened from the chat is linked to that conversation right away.
  const linkCreatedTicket = async (conversationId: string, contactId: number | null, ticketId: number | null) => {
    try {
      if (!ticketId) throw new Error("ticket_id_missing");
      const data = await talk<{ tickets: LinkedTicket[] }>("conversas", { action: "link_ticket", conversation_id: conversationId, ticket_id: ticketId, tipo: "criado" });
      qc.setQueryData(talkKeys.tickets(conversationId), data.tickets);
      void qc.invalidateQueries({ queryKey: talkKeys.messages(conversationId) });
      if (contactId) void qc.invalidateQueries({ queryKey: talkKeys.contactHistory(contactId) });
    } catch {
      toast.warning("O chamado foi aberto, mas não ficou ligado a esta conversa.", { description: "Use Vincular chamado, na aba Chamados, para ligá-lo." });
    }
  };

  const startConversation = async (contact: TalkContact) => {
    setStartingId(contact.id);
    const data = await run(() => talk<{ conversation_id: string }>("conversas", { action: "start_conversation", contact_id: contact.id }), "Não foi possível abrir a conversa.");
    setStartingId(null);
    if (!data) return;
    sync([data.conversation_id]);
    setParam({ view: null, c: data.conversation_id });
  };

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold">AriiaTalk</h1>
        <span title={live ? "Novas mensagens aparecem na hora" : "Sem atualização ao vivo: a lista é conferida a cada 20 segundos"} className={cn("hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium sm:inline-flex", live ? "border-primary/30 text-primary dark:text-foreground" : "text-muted-foreground")}>
          {live ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}{live ? "Ao vivo" : "A cada 20 s"}
        </span>
      </div>
      <nav aria-label="Áreas do AriiaTalk" className="flex gap-1">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <Button key={id} size="sm" variant={view === id ? "default" : "ghost"} aria-current={view === id ? "page" : undefined} onClick={() => setParam({ view: id === "conversas" ? null : id })}>
            <Icon className="h-4 w-4" />{label}
          </Button>
        ))}
      </nav>
    </header>
  );

  const shell = "-m-4 flex h-[calc(100dvh-3.5rem)] min-h-[560px] flex-col overflow-hidden bg-background md:-m-6 md:h-[100dvh]";

  if (bootstrap.isLoading) {
    return <div className={shell}>{header}<p className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Carregando o AriiaTalk...</p></div>;
  }
  if (bootstrap.isError || !boot) {
    return (
      <div className={shell}>{header}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-destructive">{talkErrorMessage(bootstrap.error, "Não foi possível abrir o AriiaTalk.")}</p>
          <Button variant="outline" onClick={() => void bootstrap.refetch()}>Tentar novamente</Button>
        </div>
      </div>
    );
  }

  return (
    <MediaCacheProvider><div className={shell}>
      {header}

      {view === "contatos" && (
        <ContactsView
          contacts={contacts.data ?? []}
          loading={contacts.isLoading}
          error={contacts.isError ? "Não foi possível carregar os contatos." : null}
          startingId={startingId}
          empresas={registry.data?.empresas ?? []}
          unidades={registry.data?.unidades ?? []}
          onStart={(c) => void startConversation(c)}
          onCreate={() => setNewContactOpen(true)}
          onRetry={() => void contacts.refetch()}
          onEdit={setEditingContact}
          onDelete={setDeletingContact}
        />
      )}

      {view === "numeros" && <InstancesView userId={userId} teams={boot.equipes} onChanged={() => { if (userId) void qc.invalidateQueries({ queryKey: talkKeys.bootstrap(userId) }); }} />}

      {view === "indicadores" && <IndicatorsView userId={userId} boot={boot} filters={indicatorFilters} onFilter={setIndicatorFilter} />}

      {view === "conversas" && (
        <div className="flex min-h-0 flex-1">
          {/* With the details open on a medium screen, the queue column gives its room to the chat. */}
          <div className={cn("hidden w-56 shrink-0 border-r", detailsOpen && selectedId ? "2xl:block" : "lg:block")}>
            <QueueSidebar filters={filters} counters={counters.data} teams={boot.equipes} folders={boot.pastas} instances={boot.instancias} onSelect={selectQueue} onCreateFolder={createFolder} onDeleteFolder={setDeletingFolder} />
          </div>
          <div className={cn("w-full shrink-0 border-r md:w-80", selectedId && "hidden md:block")}>
            <ConversationList
              queueColumnHidden={detailsOpen && !!selectedId}
              filters={filters}
              counters={counters.data}
              teams={boot.equipes}
              folders={boot.pastas}
              instances={boot.instancias}
              tags={boot.etiquetas}
              conversations={list.conversations}
              selectedId={selectedId}
              loading={list.isLoading}
              error={list.isError}
              hasMore={!!list.hasNextPage}
              loadingMore={list.isFetchingNextPage}
              onLoadMore={() => void list.fetchNextPage()}
              onRetry={() => void list.refetch()}
              onOpen={(id) => setParam({ c: id })}
              onSelectQueue={selectQueue}
              onFilter={applyFilter}
            />
          </div>

          <div className={cn("relative min-w-0 flex-1", selectedId ? "flex" : "hidden md:flex")}>
            {!selectedId ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
                <MessageCircle className="h-10 w-10" />
                <p className="font-medium text-foreground">Escolha uma conversa</p>
                <p className="max-w-xs text-sm">{boot.instancias.length === 0 ? "Nenhum número de WhatsApp cadastrado ainda. Cadastre um em Números para começar a receber conversas." : "Selecione uma conversa na lista para ver as mensagens e atender."}</p>
                {boot.instancias.length === 0 && <Button size="sm" variant="outline" className="mt-2" onClick={() => setParam({ view: "numeros" })}><Smartphone className="h-4 w-4" />Cadastrar número</Button>}
              </div>
            ) : !selected ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
                {selectedLoading ? <><LoaderCircle className="h-5 w-5 animate-spin" />Abrindo conversa...</> : <>
                  <p>{selectedMissing ? "Esta conversa não existe mais." : "Conversa não encontrada."}</p>
                  <Button variant="outline" size="sm" onClick={() => setParam({ c: null })}>Voltar para a lista</Button>
                </>}
              </div>
            ) : (
              <>
                <ChatPanel
                  conversation={selected}
                  messages={history.messages}
                  events={history.events}
                  loading={history.isLoading}
                  error={history.isError}
                  hasOlder={history.hasOlder}
                  loadingOlder={history.loadingOlder}
                  staff={boot.staff}
                  userId={userId}
                  draft={draft.text}
                  busy={busy}
                  highlightId={highlightId}
                  detailsOpen={detailsOpen}
                  onDraft={draft.setText}
                  onLoadOlder={() => void history.loadOlder()}
                  onRetryLoad={() => void history.refresh()}
                  onBack={() => setParam({ c: null })}
                  onToggleDetails={() => setDetailsOpen((open) => !open)}
                  onAssign={assign}
                  onStatus={setStatus}
                  onFavorite={(favorita) => void toggleFavorite(favorita)}
                  onSend={send}
                  onNote={addNote}
                  onEdit={editMessage}
                  onAnnotate={annotate}
                  onRetry={(m) => void retry(m)}
                  onJump={(id) => void jump(id)}
                />
                {detailsOpen && (
                  <div className="absolute inset-y-0 right-0 z-20 w-full max-w-sm border-l shadow-lg xl:static xl:w-80 xl:shrink-0 xl:shadow-none">
                    <DetailsPanel
                      conversation={selected}
                      messages={history.messages}
                      teams={boot.equipes}
                      tags={boot.etiquetas}
                      folders={boot.pastas}
                      contacts={contacts.data}
                      contactsLoading={contacts.isLoading}
                      busy={busy}
                      onClose={() => setDetailsOpen(false)}
                      onNeedContacts={() => setNeedContacts(true)}
                      onPriority={setPriority}
                      onTeam={setTeam}
                      onToggleTag={(tag, add) => void toggleTag(tag, add)}
                      onCreateTag={createTag}
                      onDeleteTag={setDeletingTag}
                      onToggleFolder={(folder, add) => void toggleFolder(folder, add)}
                      onLinkContact={linkContact}
                      onEditContact={setEditingContact}
                      onOpenTicket={() => setTicketOpen(true)}
                      onOpenConversation={(id) => setParam({ c: id })}
                      onJump={(id) => void jump(id)}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <NewContactDialog
        open={newContactOpen}
        onOpenChange={setNewContactOpen}
        empresas={registry.data?.empresas ?? []}
        unidades={registry.data?.unidades ?? []}
        onCreated={(contact) => { setContacts((rows) => [...rows, contact].sort((a, z) => a.nome.localeCompare(z.nome))); toast.success("Contato adicionado."); }}
      />
      {editingContact && (
        <EditContactDialog
          contact={editingContact}
          onClose={() => setEditingContact(null)}
          onSaved={(contact) => { setContacts((rows) => rows.map((c) => (c.id === contact.id ? contact : c))); refreshLists(qc); if (selectedId) void qc.invalidateQueries({ queryKey: talkKeys.conversation(selectedId) }); toast.success("Contato atualizado."); }}
        />
      )}
      {deletingContact && (
        <DeleteContactDialog
          contact={deletingContact}
          onClose={() => setDeletingContact(null)}
          onDeleted={(id) => { setContacts((rows) => rows.filter((c) => c.id !== id)); refreshLists(qc); toast.success("Contato excluído."); }}
        />
      )}
      <OpenTicketDialog
        open={ticketOpen}
        onOpenChange={setTicketOpen}
        prefill={selected ? {
          nome: conversationName(selected),
          email: selected.contato?.email ?? "",
          telefone: selected.is_grupo ? "" : selected.remote_jid.replace(/@.*/, ""),
          empresa_id: selected.contato?.empresa_id ?? null,
          unidade_id: selected.contato?.unidade_id ?? null,
          conversa: conversationName(selected),
        } : null}
        empresas={registry.data?.empresas ?? []}
        unidades={registry.data?.unidades ?? []}
        staff={boot.staff}
        onCreated={(ticketId) => { if (selected) void linkCreatedTicket(selected.id, selected.contato_id, ticketId); }}
      />

      <Dialog open={!!deletingFolder} onOpenChange={(open) => !open && setDeletingFolder(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Excluir a pasta {deletingFolder?.nome}?</DialogTitle><DialogDescription>As conversas continuam existindo; só saem desta pasta.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingFolder(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={busy} onClick={() => deletingFolder && void deleteFolder(deletingFolder)}>Excluir pasta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!deletingTag} onOpenChange={(open) => !open && setDeletingTag(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Excluir a etiqueta {deletingTag?.nome}?</DialogTitle><DialogDescription>Ela é removida de todas as conversas, para toda a equipe.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingTag(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={busy} onClick={() => deletingTag && void deleteTag(deletingTag)}>Excluir etiqueta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div></MediaCacheProvider>
  );
}
