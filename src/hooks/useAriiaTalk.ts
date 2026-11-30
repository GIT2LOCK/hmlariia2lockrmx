import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { talk } from "@/lib/ariiatalk/api";
import { listRequest } from "@/lib/ariiatalk/labels";
import type { Bootstrap, Conversation, Counters, Cursor, LinkedTicket, ListFilters, Message, TalkEvent } from "@/lib/ariiatalk/types";

const ROOT = "ariiatalk";
type ListPage = { conversations: Conversation[]; next_cursor: Cursor; contadores?: Counters };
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

/** 30 conversations per page; the next page is fetched only when asked. */
export function useConversationList(userId: number | undefined, filters: ListFilters, pollMs: number | false) {
  const qc = useQueryClient();
  const request = useMemo(() => listRequest(filters), [filters]);
  const query = useInfiniteQuery({
    queryKey: talkKeys.list(userId ?? 0, request),
    enabled: !!userId,
    staleTime: 10 * 1000,
    refetchInterval: pollMs,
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
    return (query.data?.pages ?? []).flatMap((p) => p.conversations).filter((c) => !seen.has(c.id) && seen.add(c.id));
  }, [query.data]);
  return { ...query, conversations, firstPage: query.data?.pages[0]?.conversations };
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
 * One Realtime channel, only while the screen is open, only for conversations.
 * `live` is false when the browser has no database session; the screen then polls lightly.
 */
export function useTalkRealtime(enabled: boolean, onChange: (conversationId: string | null) => void) {
  const [live, setLive] = useState(false);
  const handler = useRef(onChange);
  handler.current = onChange;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let timer: number | undefined;
    const pending = new Set<string | null>();
    const flush = () => {
      timer = undefined;
      const ids = [...pending];
      pending.clear();
      ids.forEach((id) => handler.current(id));
    };
    const notify = (payload: { new?: { id?: string } }) => {
      pending.add(payload.new?.id ?? null);
      timer ??= window.setTimeout(flush, 600);
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      channel = supabase
        .channel(`ariiatalk-conversas-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "ariiatalk_conversas" }, notify)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "ariiatalk_conversas" }, notify)
        .subscribe((status) => { if (!cancelled) setLive(status === "SUBSCRIBED"); });
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setLive(false);
      if (channel) void supabase.removeChannel(channel).catch(() => undefined);
    };
  }, [enabled]);

  return live;
}
