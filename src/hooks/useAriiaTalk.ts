import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { talk } from "@/lib/ariiatalk/api";
import { listRequest } from "@/lib/ariiatalk/labels";
import type { Bootstrap, Conversation, Counters, Cursor, LinkedTicket, ListFilters, Message, TalkEvent } from "@/lib/ariiatalk/types";
import { CHANGES_MAX, compareConversations, latestCheck, mergeChanges, sameVersion } from "../../supabase/functions/_shared/ariiatalkSync";

const ROOT = "ariiatalk";
/** `agora` is the server time of a first page: everything changed before it is already on that page. */
type ListPage = { conversations: Conversation[]; next_cursor: Cursor; contadores?: Counters; agora?: string };
type Changes = { ids?: string[]; conversations?: Conversation[]; contadores?: Counters; agora: string; reset?: boolean };

// Live updates are grouped for a moment, so a burst of messages becomes one request.
const SYNC_DELAY_MS = 400;
// Without live updates the list asks "what changed?" every 20 s, and only while the tab is visible.
export const POLL_MS = 20000;
const PAGE_SIZE = 30;
type HistoryPage = { messages: Message[]; next_cursor: Cursor; eventos: TalkEvent[] };

export const talkKeys = {
  bootstrap: (userId: number) => [ROOT, "bootstrap", userId] as const,
  counters: (userId: number) => [ROOT, "counters", userId] as const,
  lists: () => [ROOT, "list"] as const,
  list: (userId: number, request: unknown) => [ROOT, "list", userId, request] as const,
  conversation: (id: string) => [ROOT, "conversation", id] as const,
  messages: (id: string) => [ROOT, "messages", id] as const,
  older: (id: string) => [ROOT, "older", id] as const,
  tickets: (id: string) => [ROOT, "tickets", id] as const,
  contactHistory: (contactId: number) => [ROOT, "contact-history", contactId] as const,
  ticketConversations: (ticketId: number) => [ROOT, "ticket-conversations", ticketId] as const,
};

/** Teams, attendants, numbers, tags, folders and counters: one request, kept for the session. */
export function useTalkBootstrap(userId: number | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: talkKeys.bootstrap(userId ?? 0),
    enabled: !!userId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await talk<Bootstrap>("conversas", { action: "bootstrap" });
      qc.setQueryData(talkKeys.counters(userId ?? 0), data.contadores);
      return data;
    },
  });
}

/** Queue counters arrive with the bootstrap and with every first page of the list; fetched alone only on demand. */
export function useTalkCounters(userId: number | undefined, ready: boolean) {
  return useQuery({
    queryKey: talkKeys.counters(userId ?? 0),
    enabled: !!userId && ready,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => (await talk<{ contadores: Counters }>("conversas", { action: "counters" })).contadores,
  });
}

/**
 * 30 conversations per page; the next page is fetched only when asked. After the first load the
 * list is kept fresh by useListSync (small "what changed" requests), never by refetching every page.
 */
export function useConversationList(userId: number | undefined, filters: ListFilters) {
  const qc = useQueryClient();
  const request = useMemo(() => listRequest(filters), [filters]);
  const query = useInfiniteQuery({
    queryKey: talkKeys.list(userId ?? 0, request),
    enabled: !!userId,
    staleTime: 10 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    initialPageParam: null as Cursor,
    queryFn: async ({ pageParam }) => {
      const page = await talk<ListPage>("conversas", { action: "list", ...request, cursor: pageParam });
      if (page.contadores) qc.setQueryData(talkKeys.counters(userId ?? 0), page.contadores);
      return page;
    },
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
  const conversations = useMemo(() => {
    const seen = new Set<string>();
    return (query.data?.pages ?? []).flatMap((p) => p.conversations).filter((c) => !seen.has(c.id) && seen.add(c.id)).sort(compareConversations);
  }, [query.data]);
  // The newest 30, what a fresh first page would hold: the base for sound and popup alerts.
  const firstPage = useMemo(() => (query.data ? conversations.slice(0, PAGE_SIZE) : undefined), [query.data, conversations]);
  return { ...query, conversations, firstPage };
}

/** The open conversation, even when it is not on the loaded pages of the current queue. */
export function useConversation(id: string | null, fromList: Conversation | undefined) {
  const query = useQuery({
    queryKey: talkKeys.conversation(id ?? ""),
    enabled: !!id && !fromList,
    staleTime: 10 * 1000,
    retry: false,
    queryFn: async () => (await talk<{ conversation: Conversation }>("conversas", { action: "get", conversation_id: id })).conversation,
  });
  return { conversation: fromList ?? (id ? query.data : undefined) ?? null, isLoading: !fromList && query.isLoading, isError: !fromList && query.isError };
}

/** Writes a fresh conversation row into every cached list and the single-conversation cache. */
export function applyConversation(qc: QueryClient, conversation: Conversation) {
  qc.setQueriesData<InfiniteData<ListPage>>({ queryKey: talkKeys.lists() }, (data) => data && {
    ...data,
    pages: data.pages.map((p) => ({ ...p, conversations: p.conversations.map((c) => (c.id === conversation.id ? conversation : c)) })),
  });
  qc.setQueryData(talkKeys.conversation(conversation.id), conversation);
}

export function patchConversation(qc: QueryClient, id: string, patch: (c: Conversation) => Conversation) {
  qc.setQueriesData<InfiniteData<ListPage>>({ queryKey: talkKeys.lists() }, (data) => data && {
    ...data,
    pages: data.pages.map((p) => ({ ...p, conversations: p.conversations.map((c) => (c.id === id ? patch(c) : c)) })),
  });
  qc.setQueryData<Conversation>(talkKeys.conversation(id), (c) => c && patch(c));
}

/** Tickets linked to a conversation: fetched only while the details panel is open. */
export function useConversationTickets(conversationId: string | null) {
  return useQuery({
    queryKey: talkKeys.tickets(conversationId ?? ""),
    enabled: !!conversationId,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => (await talk<{ tickets: LinkedTicket[] }>("conversas", { action: "list_tickets", conversation_id: conversationId })).tickets,
  });
}

/** Refetches the list on screen; its first page brings the counters along. */
export function refreshLists(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: talkKeys.lists() });
}

/**
 * Chat history: the newest 40 messages are one query (cheap to refresh); older pages are
 * appended on demand and never refetched.
 */
export function useMessages(conversationId: string | null) {
  const qc = useQueryClient();
  const id = conversationId ?? "";
  const latest = useQuery({
    queryKey: talkKeys.messages(id),
    enabled: !!conversationId,
    staleTime: 5 * 1000,
    // The page refreshes the chat when the conversation itself changes; returning to the tab costs nothing.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => talk<HistoryPage>("mensagens", { action: "history", conversa_id: conversationId }),
  });
  const older = useQuery({
    queryKey: talkKeys.older(id),
    enabled: false,
    staleTime: Infinity,
    queryFn: () => ({ messages: [] as Message[], next_cursor: undefined as Cursor | undefined }),
  });
  const [loadingOlder, setLoadingOlder] = useState(false);

  const olderCursor = older.data?.next_cursor;
  const nextCursor = olderCursor === undefined ? latest.data?.next_cursor ?? null : olderCursor;

  const messages = useMemo(() => {
    const map = new Map<string, Message>();
    for (const m of older.data?.messages ?? []) map.set(m.id, m);
    for (const m of latest.data?.messages ?? []) map.set(m.id, m);
    return [...map.values()].sort((a, b) => a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id));
  }, [older.data, latest.data]);

  const loadOlder = useCallback(async () => {
    if (!conversationId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await talk<HistoryPage>("mensagens", { action: "history", conversa_id: conversationId, cursor: nextCursor });
      qc.setQueryData(talkKeys.older(conversationId), (current: { messages: Message[] } | undefined) => ({
        messages: [...page.messages, ...(current?.messages ?? [])],
        next_cursor: page.next_cursor,
      }));
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, nextCursor, loadingOlder, qc]);

  /** Adds or replaces one message without refetching (sent message, note, edit, annotation). */
  const upsertMessage = useCallback((message: Message) => {
    if (!conversationId) return;
    const inOlder = qc.getQueryData<{ messages: Message[] }>(talkKeys.older(conversationId))?.messages.some((m) => m.id === message.id);
    if (inOlder) {
      qc.setQueryData(talkKeys.older(conversationId), (current: { messages: Message[]; next_cursor: Cursor } | undefined) => current && {
        ...current, messages: current.messages.map((m) => (m.id === message.id ? { ...m, ...message } : m)),
      });
      return;
    }
    qc.setQueryData<HistoryPage>(talkKeys.messages(conversationId), (current) => current && {
      ...current,
      messages: current.messages.some((m) => m.id === message.id)
        ? current.messages.map((m) => (m.id === message.id ? { ...m, ...message } : m))
        : [...current.messages, message],
    });
  }, [conversationId, qc]);

  return {
    messages,
    events: latest.data?.eventos ?? [],
    isLoading: latest.isLoading,
    isError: latest.isError,
    hasOlder: !!nextCursor,
    loadingOlder,
    loadOlder,
    upsertMessage,
    refresh: latest.refetch,
  };
}

/**
 * Keeps the list on screen fresh with the fewest requests:
 * - one Realtime channel, only while the screen is open, only for conversations; its events are
 *   grouped and answered by one "changes" request that brings just the conversations that changed;
 * - an event for a version the screen already holds (the echo of its own action) asks nothing;
 * - without a database session in the browser, "what changed since the last check" every 20 s
 *   while the tab is visible.
 * `sync(ids)` refreshes those conversations; `sync()` catches up on everything since the last check.
 */
export function useListSync(userId: number | undefined, filters: ListFilters, polling: boolean) {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  const request = useMemo(() => listRequest(filters), [filters]);
  const target = useRef({ userId, request });
  target.current = { userId, request };
  const queue = useRef({ ids: new Set<string>(), catchUp: false, timer: undefined as number | undefined, running: false, checked: new Map<string, string>() });

  const flush = useCallback(async () => {
    const q = queue.current;
    q.timer = undefined;
    if (q.running) return; // the running pass starts another one for what was queued meanwhile
    const { userId: uid, request: filtersNow } = target.current;
    if (!uid) return;
    const key = talkKeys.list(uid, filtersNow);
    const data = qc.getQueryData<InfiniteData<ListPage>>(key);
    const ids = [...q.ids];
    const catchUp = q.catchUp || ids.length > CHANGES_MAX;
    q.ids.clear();
    q.catchUp = false;
    // Not loaded yet: the first load brings everything.
    if (!data?.pages.length || (!catchUp && !ids.length)) return;
    const keyId = JSON.stringify(key);
    const since = latestCheck(q.checked.get(keyId), data.pages[0].agora);
    if (catchUp && !since) { void qc.invalidateQueries({ queryKey: key }); return; }

    q.running = true;
    let failed = false;
    try {
      const result = await talk<Changes>("conversas", { action: "changes", ...filtersNow, ...(catchUp ? { desde: since } : { ids }) });
      if (result.reset) {
        await qc.invalidateQueries({ queryKey: key });
      } else {
        const changed = result.ids ?? [];
        const rows = result.conversations ?? [];
        if (catchUp) q.checked.set(keyId, result.agora);
        if (changed.length) qc.setQueryData<InfiniteData<ListPage>>(key, (current) => current && { ...current, pages: mergeChanges(current.pages, changed, rows) });
        if (result.contadores) qc.setQueryData(talkKeys.counters(uid), result.contadores);
        const listed = new Set(rows.map((c) => c.id));
        rows.forEach((c) => qc.setQueryData(talkKeys.conversation(c.id), c));
        // Changed but outside these filters: only the open conversation, if it is one of them, is fetched again.
        changed.filter((id) => !listed.has(id)).forEach((id) => void qc.invalidateQueries({ queryKey: talkKeys.conversation(id) }));
      }
    } catch {
      // Quiet: the next live update, check or return to the tab catches up on what was missed.
      failed = true;
      q.catchUp = true;
    } finally {
      q.running = false;
      if (!failed && (q.ids.size || q.catchUp)) q.timer ??= window.setTimeout(() => void flush(), SYNC_DELAY_MS);
    }
  }, [qc]);

  const sync = useCallback((ids?: string[]) => {
    const q = queue.current;
    if (ids?.length) ids.forEach((id) => q.ids.add(id));
    else q.catchUp = true;
    q.timer ??= window.setTimeout(() => void flush(), SYNC_DELAY_MS);
  }, [flush]);

  // Live updates: one channel for the whole screen.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const notify = (payload: { new?: { id?: string; atualizado_em?: string | null } }) => {
      const id = payload.new?.id;
      if (!id) { sync(); return; }
      const { userId: uid, request: filtersNow } = target.current;
      const loaded = uid ? qc.getQueryData<InfiniteData<ListPage>>(talkKeys.list(uid, filtersNow))?.pages.flatMap((p) => p.conversations).find((c) => c.id === id) : undefined;
      const cached = loaded ?? qc.getQueryData<Conversation>(talkKeys.conversation(id));
      if (sameVersion(cached, payload.new)) return;
      sync([id]);
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      channel = supabase
        .channel(`ariiatalk-conversas-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "ariiatalk_conversas" }, notify)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "ariiatalk_conversas" }, notify)
        .subscribe((status) => {
          if (cancelled) return;
          setLive(status === "SUBSCRIBED");
          // Anything that changed before the channel was (re)connected is caught up once.
          if (status === "SUBSCRIBED") sync();
        });
    });

    return () => {
      cancelled = true;
      setLive(false);
      if (channel) void supabase.removeChannel(channel).catch(() => undefined);
    };
  }, [userId, qc, sync]);

  // Fallback without live updates, and a catch-up when the tab comes back after a while.
  useEffect(() => {
    if (!userId) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState !== "visible") { hiddenAt = Date.now(); return; }
      if (polling && (!live || (hiddenAt && Date.now() - hiddenAt > 60000))) sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = !live && polling ? window.setInterval(() => { if (document.visibilityState === "visible") sync(); }, POLL_MS) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [userId, live, polling, sync]);

  useEffect(() => () => window.clearTimeout(queue.current.timer), []);

  return { live, sync };
}
