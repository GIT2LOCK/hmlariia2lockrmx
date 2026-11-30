// Access checks against the deployed functions: nobody gets in without a genuine session.
// They only send requests that must be refused (or ignored), so nothing is written.
import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assert, assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const URL_BASE = Deno.env.get("VITE_SUPABASE_URL")?.replace(/\/+$/, "");
const ANON = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY");
const WEBHOOK_SECRET = Deno.env.get("ARIIATALK_WEBHOOK_SECRET");
const offline = !URL_BASE || !ANON;

const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** A token written by hand: well formed, not expired, but not signed by the project. */
const forged = (claims: Record<string, unknown>) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ exp: 4102444800, ...claims })}.assinatura-falsa`;

async function call(fn: string, init: { method?: string; headers?: Record<string, string>; body?: unknown; query?: string } = {}) {
  const response = await fetch(`${URL_BASE}/functions/v1/${fn}${init.query ?? ""}`, {
    method: init.method ?? "POST",
    headers: { apikey: ANON!, "Content-Type": "application/json", ...(init.headers ?? {}) },
    ...(init.method === "GET" ? {} : { body: JSON.stringify(init.body ?? { action: "bootstrap" }) }),
  });
  const text = await response.text();
  let error: unknown = null;
  try { error = JSON.parse(text)?.error ?? null; } catch { /* not JSON */ }
  return { status: response.status, error, text };
}
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const SIGNED_IN_FUNCTIONS = ["ariiatalk-conversas", "ariiatalk-mensagens", "ariiatalk-instancias"];
const SAMPLE_BODIES: Record<string, unknown> = {
  "ariiatalk-conversas": { action: "list" },
  "ariiatalk-mensagens": { action: "history", conversa_id: "22222222-2222-4222-8222-222222222222" },
  "ariiatalk-instancias": { action: "sync" },
};

for (const fn of SIGNED_IN_FUNCTIONS) {
  Deno.test({ name: `${fn}: sem sessão, com texto qualquer ou só com a chave pública, a resposta é 401`, ignore: offline, fn: async () => {
    const body = SAMPLE_BODIES[fn];
    assertEquals((await call(fn, { body })).status, 401);
    assertEquals((await call(fn, { body, headers: bearer("qualquer-coisa") })).status, 401);
    assertEquals((await call(fn, { body, headers: { "x-ariia-token": "token-inventado" } })).status, 401);
    assertEquals((await call(fn, { body, headers: bearer(ANON!) })).status, 401);
  } });

  Deno.test({ name: `${fn}: sessão forjada (token escrito à mão dizendo ser administrador) é recusada antes de procurar o usuário`, ignore: offline, fn: async () => {
    const body = SAMPLE_BODIES[fn];
    for (const claims of [
      { ariia_usuario_id: 1, role: "authenticated" },
      { sub: "00000000-0000-4000-8000-000000000001", role: "authenticated" },
      { email: "admin@2lock.com.br", role: "anon" },
      { role: "service_role" },
    ]) {
      const result = await call(fn, { body, headers: bearer(forged(claims)) });
      assertEquals(result.status, 401, JSON.stringify(claims));
      assertEquals(result.error, "invalid_auth", `o token forjado ${JSON.stringify(claims)} não pode chegar à busca do usuário`);
    }
  } });
}

Deno.test({ name: "recebimento do WhatsApp: sem o segredo, com segredo errado ou por GET, nada é aceito", ignore: offline, fn: async () => {
  const body = { event: "messages.upsert", instance: "teste-de-acesso-inexistente", data: { key: { id: "T1", remoteJid: "5511999990001@s.whatsapp.net" }, message: { conversation: "teste" } } };
  assertEquals((await call("ariiatalk-webhook", { body })).status, 401);
  assertEquals((await call("ariiatalk-webhook", { body, headers: { "x-ariiatalk-token": "errado" } })).status, 401);
  assertEquals((await call("ariiatalk-webhook", { body, query: "?token=errado" })).status, 401);
  assertEquals((await call("ariiatalk-webhook", { body, headers: bearer(ANON!) })).status, 401);
  assertEquals((await call("ariiatalk-webhook", { method: "GET" })).status, 405);
} });

Deno.test({ name: "recebimento do WhatsApp: com o segredo certo, um número que o Ariia não gerencia é ignorado sem gravar", ignore: offline || !WEBHOOK_SECRET, fn: async () => {
  const body = { event: "messages.upsert", instance: "teste-de-acesso-inexistente", data: { key: { id: "T1", remoteJid: "5511999990001@s.whatsapp.net" }, message: { conversation: "teste" } } };
  const result = await call("ariiatalk-webhook", { body, headers: { "x-ariiatalk-token": WEBHOOK_SECRET! } });
  assertEquals(result.status, 200);
  assert(result.text.includes('"ignored":true'), result.text);
} });

Deno.test({ name: "outros módulos que usam a mesma validação também recusam sessão forjada", ignore: offline, fn: async () => {
  const admin = await call("unifi-observability", { body: {}, headers: bearer(forged({ ariia_usuario_id: 1, role: "authenticated" })) });
  assertEquals([admin.status, admin.error], [401, "invalid_auth"]);
  // A hand-written "service_role" token must not pass as an internal call.
  const internal = await call("send-email-notification", { body: {}, headers: bearer(forged({ role: "service_role" })) });
  assertEquals(internal.status, 401, internal.text);
  assertNotEquals(internal.error, null);
} });
