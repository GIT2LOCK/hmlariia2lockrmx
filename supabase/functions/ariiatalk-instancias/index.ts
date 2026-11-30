import { z } from "npm:zod@3.25.76";
import { serviceClient } from "../_shared/grafana.ts";
import { requireAriiaTalkAccess, authErrorResponse } from "../_shared/authz.ts";
import { cors, json, zUuid, zId, logFailure, evolutionConfig, evolutionRequest, type Db } from "../_shared/ariiatalkCore.ts";
import { connectionStatus, instanceSlug, instanceSnapshot, webhookKeepsHeader, webhookPayload } from "../_shared/ariiatalkEvolution.ts";

const SCOPE = "ariiatalk-instancias";
const FIELDS = "id, nome, evolution_instance_name, telefone, status, equipe_id, configuracoes, ultima_sincronizacao_em, criado_em";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), nome: z.string().trim().min(1).max(50), equipe_id: zId.nullish() }),
  z.object({ action: z.literal("update"), id: zUuid, nome: z.string().trim().min(1).max(50).optional(), equipe_id: zId.nullable().optional() }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.enum(["connect", "status", "webhook", "disconnect", "delete"]), id: zUuid }),
]);

/** What the screen needs: no provider settings, only whether receiving is switched on. */
function view(row: any) {
  const { configuracoes, ...rest } = row;
  return { ...rest, recebimento_ok: configuracoes?.webhook_ok === true };
}

function qrCode(data: any): string | null {
  return data?.base64 ?? data?.qrcode?.base64 ?? data?.data?.base64 ?? data?.data?.qrcode?.base64 ?? data?.code ?? data?.qrcode?.code ?? data?.data?.code ?? null;
}

/** Tells Evolution where to deliver events for this number. Returns whether receiving is on. */
async function setWebhook(db: Db, instance: { id: string; evolution_instance_name: string; configuracoes?: any }): Promise<boolean> {
  const token = Deno.env.get("ARIIATALK_WEBHOOK_SECRET");
  const base = Deno.env.get("SUPABASE_URL")?.replace(/\/+$/, "");
  let ok = false;
  if (token && base) {
    const url = `${base}/functions/v1/ariiatalk-webhook`;
    const path = `/webhook/set/${encodeURIComponent(instance.evolution_instance_name)}`;
    const first = await evolutionRequest(path, "POST", webhookPayload(url, token));
    ok = first.ok && webhookKeepsHeader(first.data, token);
    // Older Evolution builds drop custom headers: fall back to the token in the address.
    if (!ok) ok = (await evolutionRequest(path, "POST", webhookPayload(url, token, true))).ok;
    if (!ok) logFailure(SCOPE, "webhook_set_failed", { message: `status ${first.status}` });
  } else {
    logFailure(SCOPE, "webhook_secret_not_configured");
  }
  const configuracoes = { ...(instance.configuracoes ?? {}), webhook_ok: ok, webhook_em: new Date().toISOString() };
  const { error } = await db.from("ariiatalk_instancias").update({ configuracoes }).eq("id", instance.id);
  if (error) logFailure(SCOPE, "webhook_state_save_failed", error);
  return ok;
}

async function teamExists(db: Db, id: number) {
  const { data } = await db.from("support_groups").select("id").eq("id", id).eq("ativo", true).maybeSingle();
  return !!data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return json({ error: "method_not_allowed" }, 405);

  try {
    await requireAriiaTalkAccess(req);
  } catch (error) {
    return authErrorResponse(error, cors);
  }

  try {
    const db = serviceClient();

    if (req.method === "GET") {
      const { data, error } = await db.from("ariiatalk_instancias").select(FIELDS).order("criado_em", { ascending: true });
      if (error) { logFailure(SCOPE, "instance_query_failed", error); return json({ error: "instance_query_failed" }, 500); }
      return json({ instances: (data ?? []).map(view) });
    }

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: "invalid_request", fields: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;
    if (!evolutionConfig()) return json({ error: "evolution_secrets_not_configured" }, 503);
    const now = () => new Date().toISOString();

    if (body.action === "create") {
      const instanceName = instanceSlug(body.nome);
      if (!instanceName) return json({ error: "invalid_instance_name" }, 400);
      if (body.equipe_id && !(await teamExists(db, body.equipe_id))) return json({ error: "invalid_team" }, 400);
      const { data: existing, error: existingError } = await db.from("ariiatalk_instancias").select("id").eq("evolution_instance_name", instanceName).maybeSingle();
      if (existingError) { logFailure(SCOPE, "instance_query_failed", existingError); return json({ error: "instance_query_failed" }, 500); }
      if (existing) return json({ error: "instance_already_exists" }, 409);

      const created = await evolutionRequest("/instance/create", "POST", { instanceName, integration: "WHATSAPP-BAILEYS", qrcode: true }, 25000);
      if (!created.ok) {
        logFailure(SCOPE, "evolution_instance_creation_failed", { message: `status ${created.status}` });
        // 403/409: Evolution already has a number with this name that Ariia does not know about.
        return json({ error: [403, 409].includes(created.status) ? "instance_name_taken" : "evolution_instance_creation_failed" }, 502);
      }
      const { data: saved, error: saveError } = await db.from("ariiatalk_instancias")
        .insert({ nome: body.nome, evolution_instance_name: instanceName, status: "connecting", equipe_id: body.equipe_id ?? null })
        .select(FIELDS).single();
      if (saveError || !saved) {
        logFailure(SCOPE, "instance_save_failed", saveError);
        // Do not leave a number in Evolution that Ariia cannot see or manage.
        await evolutionRequest(`/instance/delete/${encodeURIComponent(instanceName)}`, "DELETE");
        return json({ error: saveError?.code === "23505" ? "instance_already_exists" : "instance_save_failed" }, saveError?.code === "23505" ? 409 : 500);
      }
      const recebimento_ok = await setWebhook(db, saved);
      return json({ instance: { ...view(saved), recebimento_ok }, qrcode: qrCode(created.data) });
    }

    // One request to Evolution refreshes every number.
    if (body.action === "sync") {
      const [{ data: rows, error }, remote] = await Promise.all([
        db.from("ariiatalk_instancias").select(FIELDS).order("criado_em", { ascending: true }),
        evolutionRequest("/instance/fetchInstances"),
      ]);
      if (error) { logFailure(SCOPE, "instance_query_failed", error); return json({ error: "instance_query_failed" }, 500); }
      if (!remote.ok || !Array.isArray(remote.data)) { logFailure(SCOPE, "evolution_status_failed", { message: `status ${remote.status}` }); return json({ error: "evolution_status_failed" }, 502); }
      const byName = new Map<string, { status: string; telefone: string | null }>();
      for (const item of remote.data) { const snap = instanceSnapshot(item); if (snap) byName.set(snap.name, snap); }
      const stamp = now();
      const result = [];
      for (const row of rows ?? []) {
        const snap = byName.get(row.evolution_instance_name);
        // A number that no longer exists in Evolution is shown as an error, never silently removed.
        const patch = { status: snap?.status ?? "error", telefone: snap?.telefone ?? row.telefone, ultima_sincronizacao_em: stamp };
        const { error: updateError } = await db.from("ariiatalk_instancias").update(patch).eq("id", row.id);
        if (updateError) logFailure(SCOPE, "instance_status_update_failed", updateError);
        result.push(view({ ...row, ...patch }));
      }
      return json({ instances: result });
    }

    const { data: instance, error: instanceError } = await db.from("ariiatalk_instancias").select(FIELDS).eq("id", body.id).maybeSingle();
    if (instanceError) { logFailure(SCOPE, "instance_query_failed", instanceError); return json({ error: "instance_query_failed" }, 500); }
    if (!instance) return json({ error: "instance_not_found" }, 404);
    const name = encodeURIComponent(instance.evolution_instance_name);

    if (body.action === "update") {
      if (body.equipe_id && !(await teamExists(db, body.equipe_id))) return json({ error: "invalid_team" }, 400);
      const patch: Record<string, unknown> = {};
      if (body.nome !== undefined) patch.nome = body.nome;
      if (body.equipe_id !== undefined) patch.equipe_id = body.equipe_id;
      if (!Object.keys(patch).length) return json({ instance: view(instance) });
      // The Evolution name never changes: conversations and the webhook are tied to it.
      const { data, error } = await db.from("ariiatalk_instancias").update(patch).eq("id", instance.id).select(FIELDS).single();
      if (error || !data) { logFailure(SCOPE, "instance_save_failed", error); return json({ error: "instance_save_failed" }, 500); }
      return json({ instance: view(data) });
    }

    if (body.action === "webhook") {
      const ok = await setWebhook(db, instance);
      return ok ? json({ recebimento_ok: true }) : json({ error: "webhook_set_failed" }, 502);
    }

    if (body.action === "connect") {
      const result = await evolutionRequest(`/instance/connect/${name}`);
      if (!result.ok) { logFailure(SCOPE, "evolution_connect_failed", { message: `status ${result.status}` }); return json({ error: result.status === 404 ? "instance_missing_in_evolution" : "evolution_connect_failed" }, 502); }
      const recebimento_ok = instance.configuracoes?.webhook_ok === true ? true : await setWebhook(db, instance);
      const state = connectionStatus(result.data?.instance?.state ?? result.data?.state);
      const status = state === "connected" ? "connected" : "connecting";
      await db.from("ariiatalk_instancias").update({ status, ultima_sincronizacao_em: now() }).eq("id", instance.id);
      return json({ qrcode: qrCode(result.data), status, recebimento_ok });
    }

    if (body.action === "status") {
      const result = await evolutionRequest(`/instance/connectionState/${name}`);
      if (!result.ok && result.status !== 404) { logFailure(SCOPE, "evolution_status_failed", { message: `status ${result.status}` }); return json({ error: "evolution_status_failed" }, 502); }
      const status = result.ok ? connectionStatus(result.data?.instance?.state ?? result.data?.state) ?? "error" : "error";
      let telefone = instance.telefone;
      // The phone is only known after the QR code is read: fetch it once.
      if (status === "connected" && !telefone) {
        const info = await evolutionRequest(`/instance/fetchInstances?instanceName=${name}`);
        const list = Array.isArray(info.data) ? info.data : [];
        telefone = list.map(instanceSnapshot).find((s) => s?.name === instance.evolution_instance_name)?.telefone ?? null;
      }
      const { error } = await db.from("ariiatalk_instancias").update({ status, telefone, ultima_sincronizacao_em: now() }).eq("id", instance.id);
      if (error) logFailure(SCOPE, "instance_status_update_failed", error);
      return json({ status, telefone });
    }

    if (body.action === "disconnect") {
      const result = await evolutionRequest(`/instance/logout/${name}`, "DELETE");
      // 400/404: already logged out or gone; the outcome is the same for the user.
      if (!result.ok && ![400, 404].includes(result.status)) { logFailure(SCOPE, "evolution_disconnect_failed", { message: `status ${result.status}` }); return json({ error: "evolution_disconnect_failed" }, 502); }
      await db.from("ariiatalk_instancias").update({ status: "disconnected", ultima_sincronizacao_em: now() }).eq("id", instance.id);
      return json({ status: "disconnected" });
    }

    // delete: a number already gone from Evolution can still be removed from Ariia.
    const removed = await evolutionRequest(`/instance/delete/${name}`, "DELETE");
    if (!removed.ok && removed.status !== 404) { logFailure(SCOPE, "evolution_instance_deletion_failed", { message: `status ${removed.status}` }); return json({ error: "evolution_instance_deletion_failed" }, 502); }
    const { error: deleteError } = await db.from("ariiatalk_instancias").delete().eq("id", instance.id);
    if (deleteError) { logFailure(SCOPE, "instance_delete_failed", deleteError); return json({ error: "instance_delete_failed" }, 500); }
    return json({ success: true });
  } catch (error) {
    logFailure(SCOPE, "unhandled", error as { message?: string; code?: string });
    return json({ error: "internal_error" }, 500);
  }
});
