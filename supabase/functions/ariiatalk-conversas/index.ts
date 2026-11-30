import { serviceClient } from "../_shared/grafana.ts";
import { requireAriiaTalkAccess, authErrorResponse } from "../_shared/authz.ts";
import { cors, json, logFailure } from "../_shared/ariiatalkCore.ts";
import { handlers, type Caller } from "./handlers.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let caller: Caller;
  try {
    caller = await requireAriiaTalkAccess(req);
  } catch (error) {
    return authErrorResponse(error, cors);
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request" }, 400);
  const action = String((body as Record<string, unknown>).action ?? "");
  if (!Object.hasOwn(handlers, action)) return json({ error: "unknown_action" }, 400);
  try {
    return await handlers[action]({ db: serviceClient(), caller, body: body as Record<string, unknown> });
  } catch (error) {
    logFailure("ariiatalk-conversas", "unhandled", error as { message?: unknown; code?: unknown });
    return json({ error: "internal_error" }, 500);
  }
});
