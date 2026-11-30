import { z } from "npm:zod@3.25.76";
import { serviceClient } from "../_shared/grafana.ts";
import { requireAriiaTalkAccess, authErrorResponse } from "../_shared/authz.ts";
import { ARIIATALK_ROLES, canUseAriiaTalk } from "../_shared/ariiatalkAccess.ts";
import { cors, json, zUuid, zId, logFailure, logEvent, evolutionConfig, type Db } from "../_shared/ariiatalkCore.ts";
import {
  CONVERSATION_PAGE, CONVERSATION_PRIORITIES, CONVERSATION_STATUSES, QUEUES,
  assignmentUpdate, likeTerm, pageWithCursor, statusUpdate,
} from "../_shared/ariiatalkLifecycle.ts";
import { isPhotoFresh, profilePictureUrl, whatsappNumber } from "./profilePicture.ts";
import { ownsFolder } from "./folders.ts";
import { contactEditSchema, editedContactValues } from "./contactEdit.ts";
import { ticketHandlers } from "./tickets.ts";
import { CHANGES_MAX, sinceWithOverlap } from "../_shared/ariiatalkSync.ts";
import { indicatorRange } from "../_shared/ariiatalkIndicators.ts";

const SCOPE = "ariiatalk-conversas";
type Caller = { id: number; nome?: string | null; permissao?: string | null };
type Ctx = { db: Db; caller: Caller; body: Record<string, unknown> };
type Handler = (ctx: Ctx) => Promise<Response>;

function onlyDigits(v: unknown) {
  return String(v ?? "").replace(/\D/g, "");
}

/** Normaliza para o formato do WhatsApp (DDI + DDD + número). */
export function normalizePhone(v: unknown): string | null {
  let d = onlyDigits(v).replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.length < 12 || d.length > 15) return null;
  return d;
}

function phoneVariants(d: string) {
  const set = new Set<string>([d]);
  if (d.startsWith("55") && d.length >= 12) set.add(d.slice(2));
  return [...set];
}

const CONTACT_SELECT =
  "id, nome, telefone, email, tipo, categoria, empresa_id, unidade_id, foto_whatsapp_url, foto_whatsapp_consultada_em, whatsapp_grupo_jid, empresas(nome_fantasia, cor), unidades(nome_unidade)";
const TAG_COLORS = ["azul", "violeta", "ciano", "ambar", "rosa", "laranja", "vermelho", "grafite"] as const;

const zCursor = z.object({ em: z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v))), id: zUuid });
const ListInput = z.object({
  fila: z.enum(QUEUES).default("todas"),
  equipe_id: zId.nullish(),
  pasta_id: zUuid.nullish(),
  instancia_id: zUuid.nullish(),
  etiqueta_id: zUuid.nullish(),
  prioridade: z.enum(CONVERSATION_PRIORITIES).nullish(),
  busca: z.string().max(80).nullish(),
  cursor: zCursor.nullish(),
});
const isDate = (v: string) => !Number.isNaN(Date.parse(v));
// What changed: either the conversations named by live updates, or everything changed since the last check.
const ChangesInput = ListInput.omit({ cursor: true }).extend({
  ids: z.array(zUuid).min(1).max(CHANGES_MAX).optional(),
  desde: z.string().max(40).refine(isDate).optional(),
}).refine((v) => !!v.ids !== !!v.desde);
const IndicatorsInput = z.object({
  de: z.string().max(40), ate: z.string().max(40),
  equipe_id: zId.nullish(), responsavel_id: zId.nullish(), instancia_id: zUuid.nullish(),
  status: z.enum(CONVERSATION_STATUSES).nullish(), prioridade: z.enum(CONVERSATION_PRIORITIES).nullish(),
});
const Target = z.object({ conversation_id: zUuid });

async function listRows(db: Db, callerId: number, input: Partial<z.infer<typeof ListInput>> & { conversa_id?: string; ids?: string[] }) {
  const { data, error } = await db.rpc("fn_ariiatalk_listar", {
    _usuario_id: callerId,
    _fila: input.fila ?? "todas",
    _equipe_id: input.equipe_id ?? null,
    _pasta_id: input.pasta_id ?? null,
    _instancia_id: input.instancia_id ?? null,
    _etiqueta_id: input.etiqueta_id ?? null,
    _prioridade: input.prioridade ?? null,
    _busca: likeTerm(input.busca),
    _cursor_em: input.cursor?.em ?? null,
    _cursor_id: input.cursor?.id ?? null,
    _limite: input.ids ? CHANGES_MAX : CONVERSATION_PAGE,
    _conversa_id: input.conversa_id ?? null,
    _ids: input.ids ?? null,
  });
  if (error) throw error;
  return (data ?? []) as Array<Record<string, any>>;
}

async function counters(db: Db, callerId: number) {
  const { data, error } = await db.rpc("fn_ariiatalk_contadores", { _usuario_id: callerId });
  if (error) throw error;
  return data ?? {};
}

async function conversationRow(db: Db, callerId: number, id: string) {
  return (await listRows(db, callerId, { conversa_id: id }))[0] ?? null;
}

async function userName(db: Db, id: number | null) {
  if (!id) return null;
  const { data } = await db.from("usuarios").select("nome").eq("id", id).maybeSingle();
  return data?.nome ?? null;
}

const handlers: Record<string, Handler> = {
  ...ticketHandlers,

  // Everything the screen caches: one request when the module opens.
  async bootstrap({ db, caller }) {
    const [staff, equipes, instancias, etiquetas, pastas, contadores] = await Promise.all([
      db.from("usuarios").select("id, nome").eq("ativo", true).in("permissao", [...ARIIATALK_ROLES]).order("nome"),
      db.from("support_groups").select("id, nome").eq("ativo", true).order("nome"),
      db.from("ariiatalk_instancias").select("id, nome, telefone, status, equipe_id").order("nome"),
      db.from("ariiatalk_etiquetas").select("id, nome, cor").order("nome"),
      db.from("ariiatalk_pastas").select("id, nome, cor").eq("criado_por", caller.id).order("nome"),
      counters(db, caller.id),
    ]);
    const failed = [staff, equipes, instancias, etiquetas, pastas].find((r) => r.error);
    if (failed?.error) { logFailure(SCOPE, "bootstrap_failed", failed.error); return json({ error: "bootstrap_failed" }, 500); }
    return json({
      staff: staff.data ?? [], equipes: equipes.data ?? [], instancias: instancias.data ?? [],
      etiquetas: etiquetas.data ?? [], pastas: pastas.data ?? [], contadores,
    });
  },

  async counters({ db, caller }) {
    return json({ contadores: await counters(db, caller.id) });
  },

  async list({ db, caller, body }) {
    const parsed = ListInput.safeParse(body);
    if (!parsed.success) return json({ error: "invalid_filters" }, 400);
    // The first page carries the queue counters, so a refresh is a single request.
    const agora = new Date().toISOString();
    const [rows, contadores] = await Promise.all([
      listRows(db, caller.id, parsed.data),
      parsed.data.cursor ? Promise.resolve(undefined) : counters(db, caller.id),
    ]);
    const page = pageWithCursor(rows, CONVERSATION_PAGE, (r) => ({ em: r.ordem, id: r.id }));
    return json({ conversations: page.rows, next_cursor: page.next_cursor, ...(contadores ? { contadores, agora } : {}) });
  },

  // Keeps a loaded list fresh with one small request: only the changed conversations that still
  // belong to the caller's filters come back, plus the counters. Nothing changed = no counters query.
  async changes({ db, caller, body }) {
    const parsed = ChangesInput.safeParse(body);
    if (!parsed.success) return json({ error: "invalid_filters" }, 400);
    const agora = new Date().toISOString();
    const { ids: named, desde, ...filters } = parsed.data;
    let ids = named;
    if (!ids) {
      const { data, error } = await db.from("ariiatalk_conversas").select("id")
        .gt("atualizado_em", sinceWithOverlap(desde!) ?? agora).order("atualizado_em", { ascending: false }).limit(CHANGES_MAX + 1);
      if (error) { logFailure(SCOPE, "changes_query_failed", error); return json({ error: "changes_query_failed" }, 500); }
      // Too much changed (e.g. the screen was away for long): the screen reloads the list instead.
      if ((data ?? []).length > CHANGES_MAX) return json({ reset: true, agora });
      ids = (data ?? []).map((r) => r.id as string);
      if (!ids.length) return json({ ids: [], conversations: [], agora });
    }
    const [rows, contadores] = await Promise.all([listRows(db, caller.id, { ...filters, ids }), counters(db, caller.id)]);
    return json({ ids, conversations: rows.slice(0, CHANGES_MAX), contadores, agora });
  },

  // Indicators: every number of the report in one aggregated query, only when the report is opened.
  async indicators({ db, body }) {
    const parsed = IndicatorsInput.safeParse(body);
    const range = parsed.success ? indicatorRange(parsed.data.de, parsed.data.ate) : null;
    if (!parsed.success || !range) return json({ error: "invalid_period" }, 400);
    const { data, error } = await db.rpc("fn_ariiatalk_indicadores", {
      _de: range.de, _ate: range.ate,
      _equipe_id: parsed.data.equipe_id ?? null, _responsavel_id: parsed.data.responsavel_id ?? null,
      _instancia_id: parsed.data.instancia_id ?? null, _status: parsed.data.status ?? null, _prioridade: parsed.data.prioridade ?? null,
    });
    if (error) { logFailure(SCOPE, "indicators_failed", error); return json({ error: "indicators_failed" }, 500); }
    return json({ periodo: range, indicadores: data });
  },

  async get({ db, caller, body }) {
    const parsed = Target.safeParse(body);
    if (!parsed.success) return json({ error: "invalid_conversation_id" }, 400);
    const conversation = await conversationRow(db, caller.id, parsed.data.conversation_id);
    return conversation ? json({ conversation }) : json({ error: "conversation_not_found" }, 404);
  },

  // Assignment with a lock: the update only lands if the assignee is still the one the caller saw.
  async assign({ db, caller, body }) {
    const parsed = Target.extend({ responsavel_id: zId.nullable(), esperado: zId.nullable() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_assignment" }, 400);
    const { conversation_id, responsavel_id: targetId, esperado } = parsed.data;

    if (targetId !== null && targetId !== caller.id) {
      const { data: target } = await db.from("usuarios").select("id, ativo, permissao").eq("id", targetId).maybeSingle();
      if (!canUseAriiaTalk(target)) return json({ error: "invalid_responsavel" }, 400);
    }
    const { data: current, error: lookupError } = await db.from("ariiatalk_conversas")
      .select("id, status, responsavel_id").eq("id", conversation_id).maybeSingle();
    if (lookupError) { logFailure(SCOPE, "assign_lookup_failed", lookupError); return json({ error: "conversation_query_failed" }, 500); }
    if (!current) return json({ error: "conversation_not_found" }, 404);

    let update = db.from("ariiatalk_conversas")
      .update(assignmentUpdate(current, targetId, caller.id, new Date().toISOString()))
      .eq("id", conversation_id);
    update = esperado === null ? update.is("responsavel_id", null) : update.eq("responsavel_id", esperado);
    const { data: changed, error: updateError } = await update.select("id");
    if (updateError) { logFailure(SCOPE, "assign_failed", updateError); return json({ error: "conversation_assignment_failed" }, 500); }

    if (!changed?.length) {
      const { data: latest } = await db.from("ariiatalk_conversas").select("responsavel_id").eq("id", conversation_id).maybeSingle();
      return json({
        error: "assignment_conflict",
        responsavel_id: latest?.responsavel_id ?? null,
        responsavel_nome: await userName(db, latest?.responsavel_id ?? null),
      }, 409);
    }
    if (current.responsavel_id !== targetId) {
      const [de, para] = await Promise.all([userName(db, current.responsavel_id), userName(db, targetId)]);
      await logEvent(db, conversation_id, "responsavel", caller.id, { de: current.responsavel_id, de_nome: de, para: targetId, para_nome: para });
    }
    return json({ conversation: await conversationRow(db, caller.id, conversation_id) });
  },

  async set_team({ db, caller, body }) {
    const parsed = Target.extend({ equipe_id: zId.nullable() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_team" }, 400);
    const { conversation_id, equipe_id } = parsed.data;
    let equipeNome: string | null = null;
    if (equipe_id !== null) {
      const { data: team } = await db.from("support_groups").select("id, nome, ativo").eq("id", equipe_id).maybeSingle();
      if (!team || team.ativo !== true) return json({ error: "invalid_team" }, 400);
      equipeNome = team.nome;
    }
    const { data: current } = await db.from("ariiatalk_conversas").select("id, equipe_id").eq("id", conversation_id).maybeSingle();
    if (!current) return json({ error: "conversation_not_found" }, 404);
    const { error } = await db.from("ariiatalk_conversas")
      .update({ equipe_id, atualizado_em: new Date().toISOString() }).eq("id", conversation_id);
    if (error) { logFailure(SCOPE, "team_update_failed", error); return json({ error: "team_update_failed" }, 500); }
    if (current.equipe_id !== equipe_id) await logEvent(db, conversation_id, "equipe", caller.id, { de: current.equipe_id, para: equipe_id, para_nome: equipeNome });
    return json({ conversation: await conversationRow(db, caller.id, conversation_id) });
  },

  async set_status({ db, caller, body }) {
    const parsed = Target.extend({ status: z.enum(CONVERSATION_STATUSES) }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_status" }, 400);
    const { conversation_id, status } = parsed.data;
    const { data: current } = await db.from("ariiatalk_conversas").select("id, status").eq("id", conversation_id).maybeSingle();
    if (!current) return json({ error: "conversation_not_found" }, 404);
    const { error } = await db.from("ariiatalk_conversas")
      .update(statusUpdate(status, caller.id, new Date().toISOString())).eq("id", conversation_id);
    if (error) { logFailure(SCOPE, "status_update_failed", error); return json({ error: "status_update_failed" }, 500); }
    if (current.status !== status) await logEvent(db, conversation_id, "status", caller.id, { de: current.status, para: status });
    return json({ conversation: await conversationRow(db, caller.id, conversation_id) });
  },

  async set_priority({ db, caller, body }) {
    const parsed = Target.extend({ prioridade: z.enum(CONVERSATION_PRIORITIES) }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_priority" }, 400);
    const { conversation_id, prioridade } = parsed.data;
    const { data: current } = await db.from("ariiatalk_conversas").select("id, prioridade").eq("id", conversation_id).maybeSingle();
    if (!current) return json({ error: "conversation_not_found" }, 404);
    const { error } = await db.from("ariiatalk_conversas")
      .update({ prioridade, atualizado_em: new Date().toISOString() }).eq("id", conversation_id);
    if (error) { logFailure(SCOPE, "priority_update_failed", error); return json({ error: "priority_update_failed" }, 500); }
    if (current.prioridade !== prioridade) await logEvent(db, conversation_id, "prioridade", caller.id, { de: current.prioridade, para: prioridade });
    return json({ conversation: await conversationRow(db, caller.id, conversation_id) });
  },

  // Favourite is personal: it lives on the caller's own read row.
  async toggle_favorite({ db, caller, body }) {
    const parsed = Target.extend({ favorita: z.boolean() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { error } = await db.from("ariiatalk_leituras").upsert(
      { conversa_id: parsed.data.conversation_id, usuario_id: caller.id, favorita: parsed.data.favorita },
      { onConflict: "conversa_id,usuario_id" },
    );
    if (error) return json({ error: error.code === "23503" ? "conversation_not_found" : "favorite_update_failed" }, error.code === "23503" ? 404 : 500);
    return json({ success: true });
  },

  async create_tag({ db, caller, body }) {
    const parsed = z.object({ nome: z.string().trim().min(1).max(40), cor: z.enum(TAG_COLORS).nullish() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_name" }, 400);
    const { data, error } = await db.from("ariiatalk_etiquetas")
      .insert({ nome: parsed.data.nome.replace(/\s+/g, " "), cor: parsed.data.cor ?? null, criado_por: caller.id })
      .select("id, nome, cor").single();
    if (error) return json({ error: error.code === "23505" ? "tag_exists" : "tag_create_failed" }, error.code === "23505" ? 409 : 500);
    return json({ tag: data });
  },

  async delete_tag({ db, body }) {
    const parsed = z.object({ tag_id: zUuid }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { error } = await db.from("ariiatalk_etiquetas").delete().eq("id", parsed.data.tag_id);
    if (error) return json({ error: "tag_delete_failed" }, 500);
    return json({ success: true });
  },

  async toggle_tag({ db, caller, body }) {
    const parsed = Target.extend({ tag_id: zUuid, add: z.boolean() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { conversation_id, tag_id, add } = parsed.data;
    const { error } = add
      ? await db.from("ariiatalk_conversa_etiquetas").upsert({ conversa_id: conversation_id, etiqueta_id: tag_id, adicionado_por: caller.id }, { onConflict: "conversa_id,etiqueta_id" })
      : await db.from("ariiatalk_conversa_etiquetas").delete().eq("conversa_id", conversation_id).eq("etiqueta_id", tag_id);
    if (error) return json({ error: error.code === "23503" ? "tag_not_found" : "tag_link_failed" }, error.code === "23503" ? 404 : 500);
    return json({ success: true });
  },

  async create_folder({ db, caller, body }) {
    const nome = String(body.nome ?? "").trim().replace(/\s+/g, " ");
    const cor = typeof body.cor === "string" ? body.cor.slice(0, 20) : null;
    if (nome.length < 1 || nome.length > 60) return json({ error: "invalid_name" }, 400);
    const { data, error } = await db.from("ariiatalk_pastas").insert({ nome, cor, criado_por: caller.id }).select("id, nome, cor").single();
    if (error) return json({ error: error.code === "23505" ? "folder_exists" : "folder_create_failed" }, error.code === "23505" ? 409 : 500);
    return json({ folder: data });
  },

  async delete_folder({ db, caller, body }) {
    const parsed = z.object({ folder_id: zUuid }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { data: folder, error: folderError } = await db.from("ariiatalk_pastas").select("criado_por").eq("id", parsed.data.folder_id).eq("criado_por", caller.id).maybeSingle();
    if (folderError) return json({ error: "folders_query_failed" }, 500);
    if (!ownsFolder(folder, caller.id)) return json({ error: "folder_not_found" }, 404);
    const { error } = await db.from("ariiatalk_pastas").delete().eq("id", parsed.data.folder_id).eq("criado_por", caller.id);
    if (error) return json({ error: "folder_delete_failed" }, 500);
    return json({ success: true });
  },

  async toggle_folder({ db, caller, body }) {
    const parsed = Target.extend({ folder_id: zUuid, add: z.boolean() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    const { conversation_id, folder_id, add } = parsed.data;
    const { data: folder, error: folderError } = await db.from("ariiatalk_pastas").select("criado_por").eq("id", folder_id).eq("criado_por", caller.id).maybeSingle();
    if (folderError) return json({ error: "folders_query_failed" }, 500);
    if (!ownsFolder(folder, caller.id)) return json({ error: "folder_not_found" }, 404);
    const { error } = add
      ? await db.from("ariiatalk_conversa_pastas").upsert({ conversa_id: conversation_id, pasta_id: folder_id, adicionado_por: caller.id }, { onConflict: "conversa_id,pasta_id" })
      : await db.from("ariiatalk_conversa_pastas").delete().eq("conversa_id", conversation_id).eq("pasta_id", folder_id);
    if (error) return json({ error: error.code === "23503" ? "conversation_not_found" : "folder_link_failed" }, error.code === "23503" ? 404 : 500);
    return json({ success: true });
  },

  async list_notes({ db, body }) {
    const contactId = Number(body.contact_id);
    if (!Number.isInteger(contactId) || contactId <= 0) return json({ error: "invalid_contact_id" }, 400);
    const { data, error } = await db.from("ariiatalk_contato_notas")
      .select("id, texto, criado_em, usuario_id, usuarios(nome)")
      .eq("contato_id", contactId).order("criado_em", { ascending: false }).limit(50);
    if (error) return json({ error: "notes_query_failed" }, 500);
    return json({ notes: data ?? [] });
  },

  async add_note({ db, caller, body }) {
    const contactId = Number(body.contact_id);
    const texto = String(body.texto ?? "").trim();
    if (!Number.isInteger(contactId) || contactId <= 0) return json({ error: "invalid_contact_id" }, 400);
    if (!texto || texto.length > 2000) return json({ error: "invalid_note" }, 400);
    const { data, error } = await db.from("ariiatalk_contato_notas")
      .insert({ contato_id: contactId, usuario_id: caller.id, texto })
      .select("id, texto, criado_em, usuario_id, usuarios(nome)").single();
    if (error) return json({ error: error.code === "23503" ? "contact_not_found" : "note_save_failed" }, error.code === "23503" ? 404 : 500);
    return json({ note: data });
  },

  async delete_note({ db, body }) {
    const parsed = z.object({ note_id: zUuid }).safeParse(body);
    if (!parsed.success) return json({ error: "note_not_found" }, 404);
    const { error } = await db.from("ariiatalk_contato_notas").delete().eq("id", parsed.data.note_id);
    if (error) return json({ error: "note_delete_failed" }, 500);
    return json({ success: true });
  },

  async list_empresas_unidades({ db }) {
    const [{ data: empresas }, { data: unidades }] = await Promise.all([
      db.from("empresas").select("id, nome_fantasia, cor").order("nome_fantasia"),
      db.from("unidades").select("id, nome_unidade, empresa_id").order("nome_unidade").limit(5000),
    ]);
    return json({ empresas: empresas ?? [], unidades: unidades ?? [] });
  },

  async list_contacts({ db }) {
    const contacts: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data: page, error } = await db.from("contatos").select(CONTACT_SELECT)
        .in("tipo", ["responsavel", "pessoa", "contato"])
        .order("nome", { ascending: true }).order("id").range(offset, offset + 999);
      if (error) { logFailure(SCOPE, "contact_query_failed", error); return json({ error: "contact_query_failed" }, 500); }
      contacts.push(...(page ?? []));
      if (!page || page.length < 1000) break;
    }
    return json({ contacts });
  },

  async link_contact({ db, caller, body }) {
    const parsed = Target.extend({ contact_id: zId.nullable() }).safeParse(body);
    if (!parsed.success) return json({ error: "invalid_contact_id" }, 400);
    const { conversation_id, contact_id } = parsed.data;
    const { data: changed, error } = await db.from("ariiatalk_conversas")
      .update({ contato_id: contact_id }).eq("id", conversation_id).select("id");
    if (error) return json({ error: error.code === "23503" ? "contact_not_found" : "contact_link_failed" }, error.code === "23503" ? 404 : 500);
    if (!changed?.length) return json({ error: "conversation_not_found" }, 404);
    return json({ conversation: await conversationRow(db, caller.id, conversation_id) });
  },

  async edit_contact({ db, body }) {
    const parsed = contactEditSchema.safeParse(body);
    if (!parsed.success) return json({ error: "invalid_contact" }, 400);
    const input = parsed.data;
    const { data: existing, error: lookupError } = await db.from("contatos").select("id, telefone").eq("id", input.contact_id).maybeSingle();
    if (lookupError) return json({ error: "contact_query_failed" }, 500);
    if (!existing) return json({ error: "contact_not_found" }, 404);
    if (input.telefone) {
      const canonical = normalizePhone(input.telefone);
      const variants = canonical ? phoneVariants(canonical) : [input.telefone];
      const { data: duplicates, error: duplicateError } = await db.from("contatos").select("id").in("telefone", variants).neq("id", input.contact_id).limit(1);
      if (duplicateError) return json({ error: "contact_query_failed" }, 500);
      if (duplicates?.length) return json({ error: "duplicate_phone" }, 409);
    }
    // Only identity fields change; company/unit scope, conversation IDs and WhatsApp JIDs stay untouched.
    const { data: contact, error } = await db.from("contatos")
      .update(editedContactValues(input, existing.telefone)).eq("id", input.contact_id).select(CONTACT_SELECT).single();
    if (error) return json({ error: "contact_update_failed" }, 500);
    return json({ contact });
  },

  async delete_contact({ db, body }) {
    const contactId = Number(body.contact_id);
    if (!Number.isInteger(contactId) || contactId <= 0) return json({ error: "invalid_contact" }, 400);
    // Conversations and messages are kept as history; the link is cleared by the database.
    const { error } = await db.from("contatos").delete().eq("id", contactId);
    if (error) return json({ error: error.code === "23503" ? "contact_in_use" : "contact_delete_failed" }, error.code === "23503" ? 409 : 500);
    return json({ success: true, contact_id: contactId });
  },

  async create_contact({ db, body }) {
    const nome = String(body.nome ?? "").trim().replace(/\s+/g, " ");
    const telefone = normalizePhone(body.telefone);
    const empresaId = body.empresa_id ? Number(body.empresa_id) : null;
    const unidadeId = body.unidade_id ? Number(body.unidade_id) : null;
    const categoria = String(body.categoria ?? "").trim().slice(0, 40) || null;
    if (nome.length < 2 || nome.length > 120) return json({ error: "invalid_name" }, 400);
    if (!telefone) return json({ error: "invalid_phone" }, 400);
    if ((empresaId !== null && !Number.isInteger(empresaId)) || (unidadeId !== null && !Number.isInteger(unidadeId))) return json({ error: "invalid_reference" }, 400);

    let finalEmpresa = empresaId;
    if (unidadeId !== null) {
      const { data: un } = await db.from("unidades").select("id, empresa_id").eq("id", unidadeId).maybeSingle();
      if (!un) return json({ error: "unidade_not_found" }, 400);
      if (empresaId !== null && un.empresa_id !== empresaId) return json({ error: "unidade_outside_empresa" }, 400);
      finalEmpresa = un.empresa_id;
    }
    if (finalEmpresa !== null) {
      const { data: em } = await db.from("empresas").select("id").eq("id", finalEmpresa).maybeSingle();
      if (!em) return json({ error: "empresa_not_found" }, 400);
    }
    const { data: dup } = await db.from("contatos").select(CONTACT_SELECT).in("telefone", phoneVariants(telefone)).limit(1);
    if (dup?.length) return json({ error: "duplicate_phone", contact: dup[0] }, 409);
    const { data: created, error } = await db.from("contatos")
      .insert({ nome, telefone, empresa_id: finalEmpresa, unidade_id: unidadeId, categoria, tipo: "contato" })
      .select(CONTACT_SELECT).single();
    if (error) { logFailure(SCOPE, "contact_create_failed", error); return json({ error: "contact_create_failed" }, 500); }
    return json({ contact: created });
  },

  // Reuses the existing conversation (and its history) whenever there is one.
  async start_conversation({ db, body }) {
    const contactId = Number(body.contact_id);
    if (!Number.isInteger(contactId) || contactId <= 0) return json({ error: "invalid_contact_id" }, 400);
    const { data: contact } = await db.from("contatos").select("id, nome, telefone, whatsapp_grupo_jid").eq("id", contactId).maybeSingle();
    if (!contact) return json({ error: "contact_not_found" }, 404);

    if (contact.whatsapp_grupo_jid) {
      const { data: groupConv, error } = await db.from("ariiatalk_conversas").select("id, contato_id")
        .eq("remote_jid", contact.whatsapp_grupo_jid).order("ultima_mensagem_em", { ascending: false, nullsFirst: false }).limit(1);
      if (error) return json({ error: "conversation_query_failed" }, 500);
      if (!groupConv?.length) return json({ error: "group_conversation_not_found" }, 404);
      if (!groupConv[0].contato_id) await db.from("ariiatalk_conversas").update({ contato_id: contactId }).eq("id", groupConv[0].id);
      return json({ conversation_id: groupConv[0].id, created: false });
    }
    const phone = normalizePhone(contact.telefone);
    if (!phone) return json({ error: "contact_without_valid_phone" }, 400);

    let instanceId = String(body.instancia_id ?? "").trim();
    if (instanceId && !zUuid.safeParse(instanceId).success) return json({ error: "invalid_instance" }, 400);
    if (!instanceId) {
      const { data: linked, error } = await db.from("ariiatalk_conversas").select("id").eq("contato_id", contactId)
        .order("ultima_mensagem_em", { ascending: false, nullsFirst: false }).limit(1);
      if (error) return json({ error: "conversation_query_failed" }, 500);
      if (linked?.length) return json({ conversation_id: linked[0].id, created: false });
      const { data: inst } = await db.from("ariiatalk_instancias").select("id, status").order("criado_em").limit(20);
      const chosen = (inst ?? []).find((i) => i.status === "connected") ?? (inst ?? [])[0];
      if (!chosen) return json({ error: "no_instance" }, 400);
      instanceId = chosen.id;
    }
    const { data: existing } = await db.from("ariiatalk_conversas").select("id, contato_id")
      .eq("instancia_id", instanceId).in("remote_jid", phoneVariants(phone).map((p) => `${p}@s.whatsapp.net`)).limit(1);
    if (existing?.length) {
      if (!existing[0].contato_id) await db.from("ariiatalk_conversas").update({ contato_id: contactId }).eq("id", existing[0].id);
      return json({ conversation_id: existing[0].id, created: false });
    }
    const { data: created, error } = await db.from("ariiatalk_conversas")
      .insert({ instancia_id: instanceId, remote_jid: `${phone}@s.whatsapp.net`, contato_id: contactId, nome_contato: contact.nome })
      .select("id").single();
    if (error) { logFailure(SCOPE, "conversation_create_failed", error); return json({ error: "conversation_create_failed" }, 500); }
    return json({ conversation_id: created.id, created: true });
  },

  // Lazy, cached for 24h; the Evolution key never leaves the server.
  async get_profile_picture({ db, body }) {
    const conversationId = body.conversation_id;
    const contactId = body.contact_id;
    if (conversationId !== undefined && !zUuid.safeParse(conversationId).success) return json({ error: "invalid_conversation_id" }, 400);
    if (!conversationId && !zId.safeParse(contactId).success) return json({ error: "invalid_contact_id" }, 400);
    const conversationResult = conversationId ? await db.from("ariiatalk_conversas")
      .select("id, contato_id, remote_jid, instancia_id, foto_url, foto_consultada_em").eq("id", conversationId).maybeSingle() : null;
    if (conversationResult?.error) return json({ error: "photo_query_failed" }, 500);
    const conversation = conversationResult?.data;
    if (conversationId && !conversation) return json({ error: "conversation_not_found" }, 404);
    const resolvedContactId = conversation ? conversation.contato_id : contactId;
    const contactResult = resolvedContactId ? await db.from("contatos")
      .select("id, telefone, foto_whatsapp_url, foto_whatsapp_consultada_em").eq("id", resolvedContactId).maybeSingle() : null;
    if (contactResult?.error) return json({ error: "photo_query_failed" }, 500);
    const contact = contactResult?.data;
    if (!conversation && !contact) return json({ error: "contact_not_found" }, 404);

    if (conversation && isPhotoFresh(conversation.foto_consultada_em)) return json({ photo_url: profilePictureUrl(conversation.foto_url) });
    if (contact && isPhotoFresh(contact.foto_whatsapp_consultada_em)) return json({ photo_url: profilePictureUrl(contact.foto_whatsapp_url) });
    const number = whatsappNumber(conversation?.remote_jid ?? contact?.telefone);
    if (!number) return json({ photo_url: null });

    let instanceId = conversation?.instancia_id;
    if (!instanceId && contact) {
      const { data: linked } = await db.from("ariiatalk_conversas").select("instancia_id").eq("contato_id", contact.id)
        .order("ultima_mensagem_em", { ascending: false, nullsFirst: false }).limit(1);
      instanceId = linked?.[0]?.instancia_id;
    }
    const instanceQuery = db.from("ariiatalk_instancias").select("id, evolution_instance_name, status");
    const { data: instances, error: instanceError } = instanceId
      ? await instanceQuery.eq("id", instanceId).limit(1)
      : await instanceQuery.eq("status", "connected").order("criado_em").limit(1);
    const instance = instances?.[0];
    if (instanceError || !instance || instance.status !== "connected") return json({ error: "photo_instance_unavailable" }, 503);
    const evo = evolutionConfig();
    if (!evo) return json({ error: "evolution_secrets_not_configured" }, 503);

    let photoUrl: string | null;
    try {
      const result = await fetch(`${evo.apiUrl}/chat/fetchProfilePictureUrl/${encodeURIComponent(instance.evolution_instance_name)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evo.apiKey },
        body: JSON.stringify({ number }),
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) return json({ error: "profile_picture_fetch_failed" }, 502);
      photoUrl = profilePictureUrl((await result.json())?.profilePictureUrl);
    } catch {
      return json({ error: "profile_picture_fetch_failed" }, 502);
    }
    // No-photo results are cached too; failures never erase a photo.
    const checkedAt = new Date().toISOString();
    const writes = [];
    if (contact) writes.push(db.from("contatos").update({ foto_whatsapp_url: photoUrl, foto_whatsapp_consultada_em: checkedAt }).eq("id", contact.id));
    writes.push(db.from("ariiatalk_conversas").update({ foto_url: photoUrl, foto_consultada_em: checkedAt })
      .eq("instancia_id", instance.id).eq("remote_jid", number.includes("@") ? number : `${number}@s.whatsapp.net`));
    await Promise.all(writes);
    return json({ photo_url: photoUrl });
  },
};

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
  const handler = handlers[String((body as Record<string, unknown>).action ?? "")];
  if (!handler || !Object.hasOwn(handlers, String((body as Record<string, unknown>).action))) return json({ error: "unknown_action" }, 400);
  try {
    return await handler({ db: serviceClient(), caller, body: body as Record<string, unknown> });
  } catch (error) {
    logFailure(SCOPE, "unhandled", error as { message?: unknown; code?: unknown });
    return json({ error: "internal_error" }, 500);
  }
});
