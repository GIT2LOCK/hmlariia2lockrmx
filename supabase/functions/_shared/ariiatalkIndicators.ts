// Pure AriiaTalk rules for the indicators (reports). Shared by the Edge Function, the screen and the tests.
// No Deno or npm imports here.

/** Longest period one report may cover. */
export const INDICATOR_MAX_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A valid report period: both dates real, start before end, at most a year. Otherwise null. */
export function indicatorRange(de: unknown, ate: unknown): { de: string; ate: string } | null {
  const start = Date.parse(String(de ?? ""));
  const end = Date.parse(String(ate ?? ""));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return null;
  if (end - start > INDICATOR_MAX_DAYS * DAY_MS) return null;
  return { de: new Date(start).toISOString(), ate: new Date(end).toISOString() };
}

export type PeriodKey = "hoje" | "7d" | "30d" | "90d" | "personalizado";
export const PERIOD_LABELS: Record<PeriodKey, string> = {
  hoje: "Hoje", "7d": "Últimos 7 dias", "30d": "Últimos 30 dias", "90d": "Últimos 90 dias", personalizado: "Período personalizado",
};
const PERIOD_DAYS: Record<Exclude<PeriodKey, "personalizado">, number> = { hoje: 1, "7d": 7, "30d": 30, "90d": 90 };

const localDay = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) || date.getMonth() !== Number(match[2]) - 1 ? null : date;
};

/**
 * The period a choice stands for, in the user's local days. "Últimos 7 dias" is today plus the
 * six days before it, up to now. A custom period runs from the start of its first day to the end of its last.
 */
export function periodRange(key: PeriodKey, now: Date, customDe?: string | null, customAte?: string | null): { de: string; ate: string } | null {
  if (key === "personalizado") {
    const start = localDay(customDe ?? "");
    const last = localDay(customAte ?? "");
    if (!start || !last) return null;
    const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
    return indicatorRange(start.toISOString(), new Date(Math.min(end.getTime(), Math.max(now.getTime(), start.getTime() + 1))).toISOString());
  }
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (PERIOD_DAYS[key] - 1));
  return indicatorRange(start.toISOString(), now.toISOString());
}

/** Seconds as a short readable time: 45 s, 12 min, 3 h 20 min, 2 d 4 h. No data shows a dash. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds)) || Number(seconds) < 0) return "—";
  const total = Math.round(Number(seconds));
  if (total < 60) return `${total} s`;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) {
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
  }
  const hours = Math.round(total / 3600);
  const rest = hours % 24;
  return `${Math.floor(hours / 24)} d${rest ? ` ${rest} h` : ""}`;
}

/** Share of a total as a whole percentage; nothing to divide shows a dash. */
export function percent(part: number, total: number): string {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : "—";
}

const dayKey = (date: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** One point per calendar day of the period (days are counted in Brasília time, like the server does), filling days with nothing. */
export function fillDays(
  range: { de: string; ate: string },
  rows: Array<{ dia: string; novas: number; resolvidas: number }>,
  timeZone = "America/Sao_Paulo",
): Array<{ dia: string; novas: number; resolvidas: number }> {
  const byDay = new Map(rows.map((r) => [r.dia, r]));
  const first = dayKey(new Date(range.de), timeZone);
  const last = dayKey(new Date(Date.parse(range.ate) - 1), timeZone);
  const out: Array<{ dia: string; novas: number; resolvidas: number }> = [];
  const cursor = new Date(`${first}T12:00:00Z`);
  for (let guard = 0; guard <= INDICATOR_MAX_DAYS + 1; guard++) {
    const dia = cursor.toISOString().slice(0, 10);
    const row = byDay.get(dia);
    out.push({ dia, novas: Number(row?.novas ?? 0), resolvidas: Number(row?.resolvidas ?? 0) });
    if (dia >= last) break;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}
