import { corsHeaders as sdkCorsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import type { serviceClient } from "./grafana.ts";
import { createLogThrottle, failureLine } from "./ariiatalkSync.ts";
import { VIEW_EXPIRES_S, isSafeKey, mediaConfigFrom, mediaKind, presignUrl, type MediaConfig } from "./ariiatalkMedia.ts";

export type Db = ReturnType<typeof serviceClient>;

export const cors = {
  ...sdkCorsHeaders,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-ariia-token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export const zUuid = z.string().uuid();
export const zId = z.number().int().positive();

const logThrottle = createLogThrottle();

/**
 * Logs failures only: a code plus, for database errors, the database message. Never message text or webhook bodies.
 * The same failure repeating is logged once a minute with the number skipped.
 */
export function logFailure(scope: string, code: string, detail?: { message?: unknown; code?: unknown; ref?: unknown } | null) {
  const { log, skipped } = logThrottle(`${scope}:${code}`);
  if (log) console.error(`${failureLine(scope, code, detail)}${skipped ? ` (+${skipped} iguais omitidas)` : ""}`);
}

export async function logEvent(db: Db, conversaId: string, tipo: string, usuarioId: number | null, dados: Record<string, unknown> = {}) {
  const { error } = await db.from("ariiatalk_eventos").insert({ conversa_id: conversaId, tipo, usuario_id: usuarioId, dados });
  if (error) logFailure("ariiatalk", "event_log_failed", error);
}

export function evolutionConfig() {
  const apiUrl = Deno.env.get("EVOLUTION_API_URL")?.replace(/\/+$/, "");
  const apiKey = Deno.env.get("EVOLUTION_API_KEY");
  return apiUrl && apiKey ? { apiUrl, apiKey } : null;
}

/** One Evolution call with a time limit. Never throws: `ok` false carries the HTTP status (0 = no answer). */
export async function evolutionRequest(path: string, method = "GET", body?: unknown, timeoutMs = 15000): Promise<{ ok: boolean; status: number; data: any }> {
  const evo = evolutionConfig();
  if (!evo) return { ok: false, status: 0, data: null };
  try {
    const res = await fetch(`${evo.apiUrl}${path}`, {
      method,
      headers: { "Content-Type": "application/json", apikey: evo.apiKey },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/** MinIO settings of the customer's server; null until they are configured. */
export function mediaConfig(): MediaConfig | null {
  return mediaConfigFrom((name) => Deno.env.get(name));
}

/**
 * What the chat receives about a file: never the stored path, only a temporary address
 * straight to MinIO (documents download with their original name).
 */
export async function withMediaUrl<T extends Record<string, any>>(row: T, config = mediaConfig()): Promise<T & { anexo_url: string | null }> {
  const { anexo_chave: key, ...rest } = row;
  let url: string | null = null;
  if (config && isSafeKey(key)) {
    const download = (row.anexo_tipo ?? mediaKind(row.anexo_mime)) === "documento";
    // Signed from the start of the hour: the same file keeps the same address for that hour, so the browser reuses its copy.
    const now = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
    url = await presignUrl(config, { key, method: "GET", expires: VIEW_EXPIRES_S, downloadName: download ? row.anexo_nome ?? "arquivo" : null, now });
  }
  return { ...rest, anexo_url: url } as unknown as T & { anexo_url: string | null };
}
