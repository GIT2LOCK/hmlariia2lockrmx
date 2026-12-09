// Pure rules for real WAN traffic read from a console's dashboard (wan_activity + speed_test).
// The dashboard's "*_rate_bps" fields are bytes per second (their sum times the step matches the byte totals).

export interface WanUsage {
  mediaDownMbps: number | null;
  mediaUpMbps: number | null;
  picoDownMbps: number | null;
  picoUpMbps: number | null;
  totalDownBytes: number | null;
  totalUpBytes: number | null;
  testeDownMbps: number | null;
  testeUpMbps: number | null;
  testeEm: string | null;
}

const toMbps = (bytesPerSec: number) => (bytesPerSec * 8) / 1_000_000;
const nums = (list: any[], field: string) =>
  list.map((p) => p?.[field]).filter((v) => typeof v === "number" && Number.isFinite(v)) as number[];
const mean = (v: number[]) => (v.length ? toMbps(v.reduce((a, b) => a + b, 0) / v.length) : null);
const peak = (v: number[]) => (v.length ? toMbps(Math.max(...v)) : null);

export function summarizeWanUsage(dashboard: any): Record<string, WanUsage> {
  const out: Record<string, WanUsage> = {};
  const groups = dashboard?.wan_activity?.activity_by_network_group ?? {};
  for (const [name, g] of Object.entries<any>(groups)) {
    const h: any[] = Array.isArray(g?.history) ? g.history : [];
    out[name] = {
      mediaDownMbps: mean(nums(h, "avg_rx_rate_bps")),
      mediaUpMbps: mean(nums(h, "avg_tx_rate_bps")),
      picoDownMbps: peak(nums(h, "max_rx_rate_bps")),
      picoUpMbps: peak(nums(h, "max_tx_rate_bps")),
      totalDownBytes: typeof g?.summary?.rx_bytes === "number" ? g.summary.rx_bytes : null,
      totalUpBytes: typeof g?.summary?.tx_bytes === "number" ? g.summary.tx_bytes : null,
      testeDownMbps: null, testeUpMbps: null, testeEm: null,
    };
  }
  const tests: any[] = Array.isArray(dashboard?.speed_test?.data) ? dashboard.speed_test.data : [];
  const latest = new Map<string, any>();
  for (const t of tests) {
    const k = t?.wan_networkgroup;
    if (!k || !(t.download_mbps > 0)) continue; // a 0 Mbps result is a test that never ran
    if (!latest.has(k) || (t.time ?? 0) > (latest.get(k).time ?? 0)) latest.set(k, t);
  }
  for (const [k, t] of latest) {
    out[k] ??= {
      mediaDownMbps: null, mediaUpMbps: null, picoDownMbps: null, picoUpMbps: null,
      totalDownBytes: null, totalUpBytes: null, testeDownMbps: null, testeUpMbps: null, testeEm: null,
    };
    out[k].testeDownMbps = t.download_mbps;
    out[k].testeUpMbps = typeof t.upload_mbps === "number" ? t.upload_mbps : null;
    out[k].testeEm = t.time ? new Date(t.time).toISOString() : null;
  }
  return out;
}
