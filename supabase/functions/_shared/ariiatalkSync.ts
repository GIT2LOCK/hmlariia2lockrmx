// Pure AriiaTalk rules for keeping the conversation list fresh with small requests,
// for the photo cache and for what may be written to logs.
// Shared by the Edge Functions, the screen and the tests. No Deno or npm imports here.

/** Most conversations one "what changed" request may carry; more than this reloads the list. */
export const CHANGES_MAX = 50;
/** A change committed slightly before the last check is still picked up by the next one. */
export const CHANGES_OVERLAP_MS = 10_000;
export const PHOTO_CACHE_MS = 24 * 60 * 60 * 1000;

type Row = { id: string; ordem: string };
type Page<T> = { conversations: T[]; next_cursor: unknown };

const time = (value: string | null | undefined) => {
  const t = Date.parse(value ?? "");
  return Number.isFinite(t) ? t : 0;
};

/** Newest first, the same order the server uses (last message time, then id). */
export function compareConversations(a: Row, b: Row) {
  return time(b.ordem) - time(a.ordem) || b.ordem.localeCompare(a.ordem) || b.id.localeCompare(a.id);
}

/** Where a "changed since" check starts: a little before the last check, never an invalid date. */
export function sinceWithOverlap(since: string, overlapMs = CHANGES_OVERLAP_MS): string | null {
  const t = Date.parse(since);
  return Number.isFinite(t) ? new Date(t - overlapMs).toISOString() : null;
}

/** The later of two check times. */
export function latestCheck(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a || !b) return a || b || null;
  return time(a) >= time(b) ? a : b;
}

/**
 * Applies a "what changed" answer to the loaded pages without refetching them.
 * `ids` are the conversations that changed; `rows` are the ones that still belong to this list.
 * A changed conversation that is not in `rows` left the list. A row older than everything loaded
 * stays out while there are more pages: it arrives when its page is loaded.
 */
export function mergeChanges<T extends Row, P extends Page<T>>(pages: P[], ids: string[], rows: T[]): P[] {
  if (!pages.length) return pages;
  const changed = new Set([...ids, ...rows.map((r) => r.id)]);
  if (!changed.size) return pages;
  const loaded = pages.flatMap((p) => p.conversations);
  const loadedIds = new Set(loaded.map((c) => c.id));
  const oldest = loaded.reduce<T | null>((last, c) => (!last || compareConversations(c, last) > 0 ? c : last), null);
  const more = !!pages[pages.length - 1].next_cursor;
  const incoming = rows.filter((r) => !more || !oldest || loadedIds.has(r.id) || compareConversations(r, oldest) <= 0);
  return pages.map((page, index) => {
    const kept = page.conversations.filter((c) => !changed.has(c.id));
    return { ...page, conversations: index === 0 ? [...incoming, ...kept].sort(compareConversations) : kept };
  });
}

/** True when the screen already holds this exact version of the conversation (e.g. the echo of its own action). */
export function sameVersion(cached: { atualizado_em?: string | null } | null | undefined, incoming: { atualizado_em?: string | null } | null | undefined) {
  const a = time(cached?.atualizado_em);
  return a > 0 && a === time(incoming?.atualizado_em);
}

/** Changes when something that adds to the chat timeline happened: message, status, assignee, team or priority. */
export function activitySignature(c: { ordem?: string | null; status?: string | null; responsavel_id?: number | null; equipe_id?: number | null; prioridade?: string | null } | null | undefined) {
  return c ? [c.ordem, c.status, c.responsavel_id, c.equipe_id, c.prioridade].map((v) => v ?? "").join("|") : "";
}

/** A photo looked up in the last 24 h is not asked for again (a "no photo" answer included). */
export function isPhotoFresh(checkedAt: string | null | undefined, now = Date.now()) {
  const t = Date.parse(checkedAt ?? "");
  return Number.isFinite(t) && t <= now && now - t < PHOTO_CACHE_MS;
}

const DB_CODE = /^([0-9A-Z]{5}|PGRST\d{3})$/;
const REF = /^[\w-]{1,40}$/;

/**
 * One log line for a failure: scope, code and, for database errors only, the database code and message.
 * Any other error text is dropped, because it may quote a chat message or a webhook body.
 */
export function failureLine(scope: string, code: string, detail?: { message?: unknown; code?: unknown; ref?: unknown } | null) {
  const dbCode = typeof detail?.code === "string" && DB_CODE.test(detail.code) ? detail.code : null;
  const ref = typeof detail?.ref === "string" && REF.test(detail.ref) ? ` [${detail.ref}]` : "";
  const message = dbCode && detail?.message ? `: ${String(detail.message).replace(/\s+/g, " ").slice(0, 160)}` : "";
  return `[${scope}] ${code}${ref}${dbCode ? ` (${dbCode})` : ""}${message}`;
}

/**
 * Limits repeated log lines: the first failure of a kind is logged, the same kind is then
 * silent for `windowMs`, and the next line says how many were skipped.
 */
export function createLogThrottle(windowMs = 60_000, maxKeys = 200) {
  const seen = new Map<string, { at: number; skipped: number }>();
  return (key: string, now = Date.now()): { log: boolean; skipped: number } => {
    const entry = seen.get(key);
    if (entry && now - entry.at < windowMs) {
      entry.skipped++;
      return { log: false, skipped: entry.skipped };
    }
    if (!entry && seen.size >= maxKeys) seen.clear();
    seen.set(key, { at: now, skipped: 0 });
    return { log: true, skipped: entry?.skipped ?? 0 };
  };
}

/** Small in-memory cache with an expiry, for lookups repeated by every webhook delivery. */
export function createTtlCache<T>(ttlMs: number, maxEntries = 100) {
  const entries = new Map<string, { value: T; at: number }>();
  return {
    get(key: string, now = Date.now()): T | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (now - entry.at >= ttlMs) { entries.delete(key); return undefined; }
      return entry.value;
    },
    set(key: string, value: T, now = Date.now()) {
      if (entries.size >= maxEntries) entries.clear();
      entries.set(key, { value, at: now });
    },
    delete(key: string) { entries.delete(key); },
  };
}
