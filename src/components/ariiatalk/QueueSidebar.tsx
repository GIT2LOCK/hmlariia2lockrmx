import { useState } from "react";
import { Folder as FolderIcon, Inbox, Plus, Smartphone, Trash2, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { QUEUE_LABELS, QUEUE_ORDER } from "@/lib/ariiatalk/labels";
import type { Counters, Folder, Instance, ListFilters, QueueKey, Team } from "@/lib/ariiatalk/types";

export type QueueSelection =
  | { kind: "fila"; id: QueueKey }
  | { kind: "equipe"; id: number }
  | { kind: "pasta"; id: string }
  | { kind: "instancia"; id: string };

export function activeSelection(f: ListFilters): QueueSelection {
  if (f.equipe_id) return { kind: "equipe", id: f.equipe_id };
  if (f.pasta_id) return { kind: "pasta", id: f.pasta_id };
  if (f.instancia_id) return { kind: "instancia", id: f.instancia_id };
  return { kind: "fila", id: f.fila };
}

type Props = {
  filters: ListFilters;
  counters: Counters | undefined;
  teams: Team[];
  folders: Folder[];
  instances: Instance[];
  onSelect: (selection: QueueSelection) => void;
  onCreateFolder: (name: string) => Promise<boolean>;
  onDeleteFolder: (folder: Folder) => void;
};

function Row({ active, label, count, onClick, children }: { active: boolean; label: string; count?: number; onClick: () => void; children?: React.ReactNode }) {
  return (
    <div className="group flex items-center">
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2.5 text-left text-sm transition-colors",
          active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-muted",
        )}
      >
        <span className="truncate">{label}</span>
        {!!count && <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] font-semibold tabular-nums", active ? "bg-primary-foreground/20" : "bg-muted-foreground/15 text-muted-foreground")}>{count}</span>}
      </button>
      {children}
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Inbox; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-0.5">
      <h3 className="flex items-center gap-1.5 px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Icon className="h-3.5 w-3.5" />{title}</h3>
      {children}
    </section>
  );
}

export default function QueueSidebar({ filters, counters, teams, folders, instances, onSelect, onCreateFolder, onDeleteFolder }: Props) {
  const active = activeSelection(filters);
  const [newFolder, setNewFolder] = useState("");
  const is = (kind: QueueSelection["kind"], id: string | number) => active.kind === kind && active.id === id;

  return (
    <nav aria-label="Filas de atendimento" className="flex h-full w-full flex-col overflow-y-auto p-2">
      <Section icon={Inbox} title="Filas">
        {QUEUE_ORDER.map((key) => (
          <Row key={key} active={is("fila", key)} label={QUEUE_LABELS[key]} count={counters?.[key]} onClick={() => onSelect({ kind: "fila", id: key })} />
        ))}
      </Section>

      <Section icon={Users} title="Equipes">
        {teams.length === 0 && <p className="px-2.5 py-1 text-xs text-muted-foreground">Nenhuma equipe ativa.</p>}
        {teams.map((t) => (
          <Row key={t.id} active={is("equipe", t.id)} label={t.nome} count={counters?.equipes?.[String(t.id)]} onClick={() => onSelect({ kind: "equipe", id: t.id })} />
        ))}
      </Section>

      <Section icon={FolderIcon} title="Minhas pastas">
        {folders.map((f) => (
          <Row key={f.id} active={is("pasta", f.id)} label={f.nome} count={counters?.pastas?.[f.id]} onClick={() => onSelect({ kind: "pasta", id: f.id })}>
            <button type="button" aria-label={`Excluir pasta ${f.nome}`} title="Excluir pasta" onClick={() => onDeleteFolder(f)} className="ml-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive group-hover:flex focus-visible:flex">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Row>
        ))}
        <form
          className="flex items-center gap-1 px-1 pt-1"
          onSubmit={async (e) => {
            e.preventDefault();
            if (newFolder.trim() && (await onCreateFolder(newFolder.trim()))) setNewFolder("");
          }}
        >
          <Input aria-label="Nome da nova pasta" placeholder="Nova pasta" maxLength={60} value={newFolder} onChange={(e) => setNewFolder(e.target.value)} className="h-8 min-w-0 text-sm" />
          <button type="submit" disabled={!newFolder.trim()} aria-label="Criar pasta" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted disabled:opacity-40">
            <Plus className="h-4 w-4" />
          </button>
        </form>
      </Section>

      <Section icon={Smartphone} title="Números">
        {instances.length === 0 && <p className="px-2.5 py-1 text-xs text-muted-foreground">Nenhum número cadastrado.</p>}
        {instances.map((i) => (
          <Row key={i.id} active={is("instancia", i.id)} label={i.nome} count={counters?.instancias?.[i.id]} onClick={() => onSelect({ kind: "instancia", id: i.id })} />
        ))}
      </Section>
    </nav>
  );
}
