# AriiaTalk Edge Functions (ariiatalk-*)
- AriiaTalk lists are cursor-paginated on the server (fn_ariiatalk_listar for conversations with unread/names/tags joined in one query, criado_em+id for messages); the first list page carries the queue counters (fn_ariiatalk_contadores) — one request per refresh keeps database usage low.
- AriiaTalk assignment is a compare-and-set on responsavel_id (client sends the assignee it saw as `esperado`; mismatch returns 409 assignment_conflict) — two attendants can never silently overwrite each other.
- AriiaTalk status/assignment/send/webhook rules are pure functions in supabase/functions/_shared/ariiatalkLifecycle.ts and ariiatalkWebhookParse.ts (no Deno imports), imported by the Edge Functions and by vitest — one tested source for business rules.
- AriiaTalk internal notes are ariiatalk_mensagens rows with direcao=interna, never sent to Evolution and never changing the conversation preview; assignee/team/status/priority changes are logged in ariiatalk_eventos with name snapshots — the chat timeline needs no extra joins.
- AriiaTalk Edge Functions log failure codes only, never message text or webhook bodies — no chat content in logs.
