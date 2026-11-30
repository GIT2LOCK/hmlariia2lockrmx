import { serviceClient } from "../_shared/grafana.ts";
import { requireAriiaTalkAccess, authErrorResponse } from "../_shared/authz.ts";
import { cors, json, logFailure } from "../_shared/ariiatalkCore.ts";
import { handleMessages, type Caller } from "./handler.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let caller: Caller;
  try {
    caller = await requireAriiaTalkAccess(req);
  } catch (error) {
    return authErrorResponse(error, cors);
  }

  try {
    const body = await req.json().catch(() => ({}));
    return await handleMessages(serviceClient(), caller, body);
  } catch (error) {
    logFailure("ariiatalk-mensagens", "unhandled", error as { message?: unknown; code?: unknown });
    return json({ error: "internal_error" }, 500);
  }
});
