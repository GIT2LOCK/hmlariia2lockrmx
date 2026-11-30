import { serviceClient } from "../_shared/grafana.ts";
import { handleWebhook } from "./handler.ts";

Deno.serve((req) => handleWebhook(req, serviceClient()));
