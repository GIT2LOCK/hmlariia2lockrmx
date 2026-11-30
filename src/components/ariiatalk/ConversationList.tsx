import { useEffect, useState } from "react";
import { LoaderCircle, Search, Star, UserRound, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import ContactAvatar from "./ContactAvatar";
import { activeSelection, type QueueSelection } from "./QueueSidebar";
import { empresaTagColor, categoriaTagColor, contactCategoria, TAG_PALETTE } from "@/lib/ariiatalkTags";
import { PRIORITY_LABELS, PRIORITY_ORDER, QUEUE_LABELS, QUEUE_ORDER, STATUS_LABELS, conversationName, one, shortTime } from "@/lib/ariiatalk/labels";
import type { Conversation, ConversationPriority, Counters, Folder, Instance, ListFilters, Tag, Team } from "@/lib/ariiatalk/types";

type Props = {
  /** True while the queue column is hidden on a medium screen: the queue selector here takes its place. */
  queueColumnHidden?: boolean;
  filters: ListFilters;
  counters: Counters | undefined;
  teams: Team[];
  folders: Folder[];
  instances: Instance[];
  tags: Tag[];
  conversations: Conversation[];
  selectedId: string | null;
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  onOpen: (id: string) => void;
  onSelectQueue: (selection: QueueSelection) => void;
  onFilter: (patch: Partial<ListFilters>) => void;
};

const selectClass = "h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs";

export const PRIORITY_CLASS: Record<ConversationPriority, string> = {
  baixa: "border-border bg-muted text-muted-foreground",
  normal: "border-border bg-muted text-muted-foreground",
  alta: "border-[hsl(var(--stage-ambar)/0.5)] bg-[hsl(var(--stage-ambar)/0.15)] text-foreground",
  urgente: "border-destructive/40 bg-destructive/10 text-destructive",
};

export function tagColor(tag: Tag) {
  return tag.cor && (TAG_PALETTE as readonly string[]).includes(tag.cor) ? tag.cor : "grafite";
}

function Item({ c, tags, selected, onOpen }: { c: Conversation; tags: Tag[]; selected: boolean; onOpen: () => void }) {
  const name = conversationName(c);
  const empresa = one(c.contato?.empresas);
  const unidade = one(c.contato?.unidades);
  const categoria = c.contato ? contactCategoria(c.contato) : null;
  const ownTags = tags.filter((t) => c.etiqueta_ids.includes(t.id));
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        className={cn("flex w-full gap-3 border-b px-3 py-2.5 text-left transition-colors hover:bg-muted/60", selected && "bg-primary/10 hover:bg-primary/10")}
      >
        <ContactAvatar name={name} photoUrl={c.foto_url} checkedAt={c.foto_consultada_em} conversationId={c.is_grupo ? undefined : c.id} className="h-10 w-10 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            {c.is_grupo && <Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Grupo" />}
            <span className={cn("min-w-0 flex-1 truncate text-sm", c.nao_lidas > 0 ? "font-semibold" : "font-medium")}>{name}</span>
            {c.favorita && <Star className="h-3.5 w-3.5 shrink-0 fill-[hsl(var(--stage-ambar))] text-[hsl(var(--stage-ambar))]" aria-label="Favorita" />}
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{shortTime(c.ultima_mensagem_em ?? c.criado_em)}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-xs", c.nao_lidas > 0 ? "text-foreground" : "text-muted-foreground")}>{c.ultima_mensagem || "Sem mensagens"}</span>
            {c.nao_lidas > 0 && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground" aria-label={`${c.nao_lidas} não lidas`}>{c.nao_lidas > 99 ? "99+" : c.nao_lidas}</span>}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className={cn("rounded border px-1.5 text-[10.5px] font-medium leading-[17px]", c.status === "resolvida" ? "border-border bg-muted text-muted-foreground" : c.status === "pendente" ? PRIORITY_CLASS.alta : "border-primary/30 bg-primary/10 text-primary dark:text-foreground")}>{STATUS_LABELS[c.status]}</span>
            {(c.prioridade === "alta" || c.prioridade === "urgente") && <span className={cn("rounded border px-1.5 text-[10.5px] font-semibold leading-[17px]", PRIORITY_CLASS[c.prioridade])}>{PRIORITY_LABELS[c.prioridade]}</span>}
            {empresa && <span className="tag-chip" data-stage-color={empresaTagColor(c.contato?.empresa_id, empresa.cor)}>{empresa.nome_fantasia}</span>}
            {unidade && <span className="tag-chip-unit">{unidade.nome_unidade}</span>}
            {categoria && <span className="tag-chip" data-stage-color={categoriaTagColor(categoria)}>{categoria}</span>}
            {ownTags.map((t) => <span key={t.id} className="tag-chip" data-stage-color={tagColor(t)}>{t.nome}</span>)}
          </span>
          <span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
            <UserRound className="h-3 w-3" />
            <span className="truncate">{c.responsavel_nome ?? "Sem responsável"}{c.equipe_nome ? ` · ${c.equipe_nome}` : ""}</span>
          </span>
        </span>
      </button>
    </li>
  );
}

export default function ConversationList(p: Props) {
  const [search, setSearch] = useState(p.filters.busca);
  // The URL (and the request) follow the typing with a short delay.
  useEffect(() => {
    if (search === p.filters.busca) return;
    const timer = window.setTimeout(() => p.onFilter({ busca: search }), 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  useEffect(() => { setSearch(p.filters.busca); }, [p.filters.busca]);

  const active = activeSelection(p.filters);
  const searching = p.filters.busca.trim().length >= 2;
  const title = active.kind === "fila" ? QUEUE_LABELS[active.id]
    : active.kind === "equipe" ? p.teams.find((t) => t.id === active.id)?.nome
    : active.kind === "pasta" ? p.folders.find((f) => f.id === active.id)?.nome
    : p.instances.find((i) => i.id === active.id)?.nome;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 border-b p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-sm font-semibold">{searching ? "Resultado da busca" : title ?? "Conversas"}</h2>
          {/* Small screens have no queue column: the same choices live in this selector. */}
          <select
            aria-label="Fila"
            className={cn("h-8 max-w-[55%] rounded-md border bg-background px-2 text-xs", p.queueColumnHidden ? "2xl:hidden" : "lg:hidden")}
            value={`${active.kind}:${active.id}`}
            onChange={(e) => {
              const [kind, ...rest] = e.target.value.split(":");
              const id = rest.join(":");
              p.onSelectQueue(kind === "equipe" ? { kind, id: Number(id) } : ({ kind, id } as QueueSelection));
            }}
          >
            <optgroup label="Filas">{QUEUE_ORDER.map((k) => <option key={k} value={`fila:${k}`}>{QUEUE_LABELS[k]}{p.counters?.[k] ? ` (${p.counters[k]})` : ""}</option>)}</optgroup>
            {p.teams.length > 0 && <optgroup label="Equipes">{p.teams.map((t) => <option key={t.id} value={`equipe:${t.id}`}>{t.nome}</option>)}</optgroup>}
            {p.folders.length > 0 && <optgroup label="Minhas pastas">{p.folders.map((f) => <option key={f.id} value={`pasta:${f.id}`}>{f.nome}</option>)}</optgroup>}
            {p.instances.length > 0 && <optgroup label="Números">{p.instances.map((i) => <option key={i.id} value={`instancia:${i.id}`}>{i.nome}</option>)}</optgroup>}
          </select>
        </div>
        <label className="flex h-9 items-center gap-2 rounded-md border bg-background px-2.5 focus-within:ring-2 focus-within:ring-ring">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input aria-label="Buscar conversas" placeholder="Buscar nome ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
          {search && <button type="button" aria-label="Limpar busca" onClick={() => { setSearch(""); p.onFilter({ busca: "" }); }}><X className="h-4 w-4 text-muted-foreground" /></button>}
        </label>
        <div className="flex gap-2">
          <select aria-label="Prioridade" className={selectClass} value={p.filters.prioridade ?? ""} onChange={(e) => p.onFilter({ prioridade: (e.target.value || null) as ConversationPriority | null })}>
            <option value="">Toda prioridade</option>
            {PRIORITY_ORDER.map((k) => <option key={k} value={k}>{PRIORITY_LABELS[k]}</option>)}
          </select>
          <select aria-label="Etiqueta" className={selectClass} value={p.filters.etiqueta_id ?? ""} onChange={(e) => p.onFilter({ etiqueta_id: e.target.value || null })}>
            <option value="">Toda etiqueta</option>
            {p.tags.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {p.loading ? (
          <p className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Carregando conversas...</p>
        ) : p.error ? (
          <div className="p-8 text-center text-sm">
            <p className="text-destructive">Não foi possível carregar as conversas.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={p.onRetry}>Tentar novamente</Button>
          </div>
        ) : p.conversations.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{searching ? "Nenhuma conversa encontrada para essa busca." : "Nenhuma conversa nesta fila."}</p>
        ) : (
          <>
            <ul aria-label="Conversas">{p.conversations.map((c) => <Item key={c.id} c={c} tags={p.tags} selected={c.id === p.selectedId} onOpen={() => p.onOpen(c.id)} />)}</ul>
            {p.hasMore && (
              <div className="p-3">
                <Button variant="outline" size="sm" className="w-full" disabled={p.loadingMore} onClick={p.onLoadMore}>
                  {p.loadingMore && <LoaderCircle className="h-4 w-4 animate-spin" />}Carregar mais conversas
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
