import { serviceClient } from "../_shared/grafana.ts";
import { handleWebhook } from "./handler.ts";

// Received files are stored after the answer, so WhatsApp never waits for a download.
// deno-lint-ignore no-explicit-any
const runtime = (globalThis as any).EdgeRuntime;
Deno.serve((req) => handleWebhook(req, serviceClient(), runtime?.waitUntil ? (work) => runtime.waitUntil(work) : undefined));
