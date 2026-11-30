import { corsHeaders as sdkCorsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import type { serviceClient } from "./grafana.ts";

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

/** Logs only a code and a short database message: never message text or webhook bodies. */
export function logFailure(scope: string, code: string, detail?: { message?: string; code?: string } | null) {
  console.error(`[${scope}] ${code}${detail?.code ? ` (${detail.code})` : ""}${detail?.message ? `: ${String(detail.message).slice(0, 160)}` : ""}`);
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
