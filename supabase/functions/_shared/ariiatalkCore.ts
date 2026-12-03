import { corsHeaders as sdkCorsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import type { serviceClient } from "./grafana.ts";
import { createLogThrottle, failureLine } from "./ariiatalkSync.ts";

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
