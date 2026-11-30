import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, Clock, Inbox, LoaderCircle, MessageSquare, RefreshCw, Ticket, Timer, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import { PRIORITY_LABELS, PRIORITY_ORDER, STATUS_LABELS, STATUS_ORDER } from "@/lib/ariiatalk/labels";
import type { Bootstrap, IndicatorFilters, Indicators } from "@/lib/ariiatalk/types";
import { PERIOD_LABELS, fillDays, formatDuration, percent, periodRange, type PeriodKey } from "../../../supabase/functions/_shared/ariiatalkIndicators";

type Props = {
  userId: number | undefined;
  boot: Bootstrap;
  filters: IndicatorFilters;
  onFilter: (patch: Partial<IndicatorFilters>) => void;
};

const selectClass = "h-9 w-full rounded-md border bg-background px-2 text-sm";
const fieldLabel = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";
const number = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR");
const shortDay = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={fieldLabel}>{label}</span>{children}</label>;
}

function Metric({ icon: Icon, label, value, hint }: { icon: typeof Inbox; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums leading-none">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Panel({ title, hint, className, children }: { title: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      <header className="border-b px-4 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

/** Horizontal bars: one row per label, with the count and its share. */
function Bars({ rows, total }: { rows: Array<{ label: string; value: number }>; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums"><span className="font-semibold">{number(r.value)}</span><span className="ml-2 inline-block w-10 text-right text-xs text-muted-foreground">{percent(r.value, total)}</span></span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

function Table({ columns, rows, empty }: { columns: string[]; rows: Array<Array<string | number>>; empty: string }) {
  if (!rows.length) return <p className="py-4 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="-mx-4 -my-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-[11px] uppercase tracking-wide text-muted-foreground">
            {columns.map((c, i) => <th key={c} scope="col" className={cn("px-4 py-2 font-semibold", i === 0 ? "text-left" : "text-right")}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b last:border-0">
              {row.map((cell, i) => <td key={i} className={cn("px-4 py-2", i === 0 ? "max-w-[14rem] truncate font-medium" : "text-right tabular-nums")}>{typeof cell === "number" ? number(cell) : cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function IndicatorsView({ userId, boot, filters, onFilter }: Props) {
  const customReady = filters.periodo !== "personalizado" || !!periodRange("personalizado", new Date(), filters.de, filters.ate);
  // Calculated only when this area is open, and kept for 5 minutes: "Atualizar" asks again.
  const query = useQuery({
    queryKey: ["ariiatalk", "indicators", userId, filters],
    enabled: !!userId && customReady,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      const range = periodRange(filters.periodo, new Date(), filters.de, filters.ate);
      if (!range) throw new Error("invalid_period");
      return talk<{ periodo: { de: string; ate: string }; indicadores: Indicators }>("conversas", {
        action: "indicators", ...range,
        equipe_id: filters.equipe_id, responsavel_id: filters.responsavel_id, instancia_id: filters.instancia_id,
        status: filters.status, prioridade: filters.prioridade,
      });
    },
  });

  const data = query.data?.indicadores;
  const range = query.data?.periodo;
  const days = useMemo(() => (data && range ? fillDays(range, data.por_dia).map((d) => ({ ...d, rotulo: shortDay(d.dia) })) : []), [data, range]);
  const r = data?.resumo;
  const total = Number(r?.conversas ?? 0);
  const anyFilter = !!(filters.equipe_id || filters.responsavel_id || filters.instancia_id || filters.status || filters.prioridade);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-4 p-4">
        <section aria-label="Filtros dos indicadores" className="rounded-lg border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Field label="Período">
              <select className={selectClass} value={filters.periodo} onChange={(e) => onFilter({ periodo: e.target.value as PeriodKey })}>
                {(Object.keys(PERIOD_LABELS) as PeriodKey[]).map((k) => <option key={k} value={k}>{PERIOD_LABELS[k]}</option>)}
              </select>
            </Field>
            <Field label="Equipe">
              <select className={selectClass} value={filters.equipe_id ?? ""} onChange={(e) => onFilter({ equipe_id: Number(e.target.value) || null })}>
                <option value="">Todas</option>
                {boot.equipes.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </Field>
            <Field label="Técnico">
              <select className={selectClass} value={filters.responsavel_id ?? ""} onChange={(e) => onFilter({ responsavel_id: Number(e.target.value) || null })}>
                <option value="">Todos</option>
                {boot.staff.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </Field>
            <Field label="Número">
              <select className={selectClass} value={filters.instancia_id ?? ""} onChange={(e) => onFilter({ instancia_id: e.target.value || null })}>
                <option value="">Todos</option>
                {boot.instancias.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
              </select>
            </Field>
            <Field label="Status atual">
              <select className={selectClass} value={filters.status ?? ""} onChange={(e) => onFilter({ status: (e.target.value || null) as IndicatorFilters["status"] })}>
                <option value="">Todos</option>
                {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </Field>
            <Field label="Prioridade">
              <select className={selectClass} value={filters.prioridade ?? ""} onChange={(e) => onFilter({ prioridade: (e.target.value || null) as IndicatorFilters["prioridade"] })}>
                <option value="">Todas</option>
                {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </select>
            </Field>
          </div>
          {filters.periodo === "personalizado" && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:max-w-md">
              <Field label="De"><input type="date" className={selectClass} value={filters.de ?? ""} max={filters.ate ?? undefined} onChange={(e) => onFilter({ de: e.target.value || null })} /></Field>
              <Field label="Até"><input type="date" className={selectClass} value={filters.ate ?? ""} min={filters.de ?? undefined} onChange={(e) => onFilter({ ate: e.target.value || null })} /></Field>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {!customReady ? "Escolha as duas datas, com intervalo de até um ano."
                : range ? `De ${new Date(range.de).toLocaleDateString("pt-BR")} a ${new Date(Date.parse(range.ate) - 1).toLocaleDateString("pt-BR")} · calculado às ${new Date(query.dataUpdatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                : "Calculando..."}
            </p>
            <div className="flex gap-2">
              {anyFilter && <Button size="sm" variant="ghost" onClick={() => onFilter({ equipe_id: null, responsavel_id: null, instancia_id: null, status: null, prioridade: null })}>Limpar filtros</Button>}
              <Button size="sm" variant="outline" disabled={query.isFetching || !customReady} onClick={() => void query.refetch()}>
                {query.isFetching ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Atualizar
              </Button>
            </div>
          </div>
        </section>

        {!customReady ? null : query.isLoading ? (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Calculando os indicadores...</p>
        ) : query.isError || !data || !r ? (
          <div className="py-16 text-center text-sm">
            <p className="text-destructive">{talkErrorMessage(query.error, "Não foi possível calcular os indicadores agora.")}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void query.refetch()}>Tentar novamente</Button>
          </div>
        ) : (
          <div className={cn("space-y-4 transition-opacity", query.isFetching && "opacity-60")}>
            <section aria-label="Resumo do período" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Metric icon={Inbox} label="Conversas no período" value={number(r.conversas)} hint={`${number(r.novas)} novas`} />
              <Metric icon={CheckCircle2} label="Resoluções" value={number(r.resolvidas)} hint={total ? `${percent(Number(r.resolvidas), total)} das conversas do período` : "Nenhuma conversa no período"} />
              <Metric icon={Timer} label="Primeira resposta" value={formatDuration(r.primeira_resposta.media)} hint={r.primeira_resposta.n ? `Média de ${number(r.primeira_resposta.n)} conversas novas · metade em até ${formatDuration(r.primeira_resposta.mediana)}` : "Sem conversas novas respondidas"} />
              <Metric icon={Clock} label="Tempo até resolver" value={formatDuration(r.resolucao.media)} hint={r.resolucao.n ? `Média de ${number(r.resolucao.n)} resoluções · metade em até ${formatDuration(r.resolucao.mediana)}` : "Sem resoluções no período"} />
              <Metric icon={MessageSquare} label="Mensagens" value={number(Number(r.mensagens_recebidas) + Number(r.mensagens_enviadas))} hint={`${number(r.mensagens_recebidas)} recebidas · ${number(r.mensagens_enviadas)} enviadas`} />
              <Metric icon={Ticket} label="Chamados pelas conversas" value={number(Number(r.chamados_criados) + Number(r.chamados_vinculados))} hint={`${number(r.chamados_criados)} abertos · ${number(r.chamados_vinculados)} vinculados`} />
              <Metric icon={Inbox} label="Em aberto agora" value={number(r.em_aberto)} hint="Independe do período" />
              <Metric icon={UserX} label="Sem responsável agora" value={number(r.sem_responsavel)} hint="Em aberto e sem técnico" />
            </section>

            {total === 0 && Number(r.resolvidas) === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Nenhuma conversa teve movimento neste período{anyFilter ? " com estes filtros" : ""}.</p>
            ) : (
              <>
                <Panel title="Conversas novas e resoluções por dia">
                  <div className="h-56" role="img" aria-label="Gráfico de conversas novas e resoluções por dia">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={days} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barGap={2}>
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="rotulo" tickLine={false} axisLine={false} minTickGap={16} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                        <Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12, color: "hsl(var(--popover-foreground))" }} />
                        <Bar isAnimationActive={false} dataKey="novas" name="Novas" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} maxBarSize={28} />
                        <Bar isAnimationActive={false} dataKey="resolvidas" name="Resoluções" fill="hsl(var(--stage-ambar))" radius={[3, 3, 0, 0]} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" />Novas</span>
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[hsl(var(--stage-ambar))]" />Resoluções</span>
                  </p>
                </Panel>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Panel title="Por status" hint="Como estão hoje as conversas do período">
                    <Bars total={total} rows={STATUS_ORDER.map((s) => ({ label: STATUS_LABELS[s], value: Number(data.por_status[s] ?? 0) }))} />
                  </Panel>
                  <Panel title="Por prioridade">
                    <Bars total={total} rows={PRIORITY_ORDER.map((p) => ({ label: PRIORITY_LABELS[p], value: Number(data.por_prioridade[p] ?? 0) }))} />
                  </Panel>
                </div>

                <Panel title="Por técnico" hint="Conversas sob responsabilidade, resoluções feitas e mensagens enviadas no período">
                  <Table columns={["Técnico", "Conversas", "Resoluções", "Mensagens enviadas"]} empty="Nenhum técnico atendeu neste período."
                    rows={data.por_tecnico.map((t) => [t.nome ?? "Usuário removido", Number(t.conversas), Number(t.resolvidas), Number(t.mensagens)])} />
                </Panel>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Panel title="Por equipe">
                    <Table columns={["Equipe", "Conversas", "Resoluções"]} empty="Sem conversas no período."
                      rows={data.por_equipe.map((t) => [t.nome ?? "Sem equipe", Number(t.conversas), Number(t.resolvidas)])} />
                  </Panel>
                  <Panel title="Por número">
                    <Table columns={["Número", "Conversas", "Recebidas", "Enviadas"]} empty="Sem conversas no período."
                      rows={data.por_instancia.map((t) => [t.nome ?? "Número removido", Number(t.conversas), Number(t.recebidas), Number(t.enviadas)])} />
                  </Panel>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
