import { getCallerUsuario } from "../_shared/authz.ts";
import { summarizeWanUsage, type WanUsage } from "./usage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const BASE = "https://api.ui.com/v1";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const u = await getCallerUsuario(req);
    if (!["SUPERADMIN", "ADMIN", "USER"].includes(u.permissao)) return json({ error: "forbidden" }, 403);
  } catch (e) {
    return json({ error: (e as Error).message || "unauthorized" }, 401);
  }
  const key = Deno.env.get("UNIFI_API_KEY");
  if (!key) return json({ error: "unifi_not_configured" }, 500);

  let duration = "7d";
  try { const b = await req.json(); if (["24h", "7d", "30d"].includes(b?.duration)) duration = b.duration; } catch { /* default */ }
  const metric = duration === "24h" ? "5m" : "1h";

  const get = async (path: string) => {
    const out: any[] = [];
    let next: string | undefined;
    for (let i = 0; i < 20; i++) {
      const url = `${BASE}/${path}${next ? (path.includes("?") ? "&" : "?") + "nextToken=" + encodeURIComponent(next) : ""}`;
      const r = await fetch(url, { headers: { "X-API-KEY": key, Accept: "application/json" } });
      if (!r.ok) throw new Error(`unifi_${r.status}`);
      const j = await r.json();
      out.push(...(j.data ?? []));
      next = j.nextToken;
      if (!next) break;
    }
    return out;
  };

  try {
    const [sites, hosts, metrics] = await Promise.all([
      get("sites"), get("hosts"), get(`isp-metrics/${metric}?duration=${duration === "30d" ? "30d" : duration}`),
    ]);
    const hostById = new Map(hosts.map((h: any) => [h.id, h]));
    const metricsBySite = new Map<string, any[]>();
    for (const m of metrics) metricsBySite.set(m.siteId, m.periods ?? []);

    // Real traffic per WAN comes from each console's own dashboard, reached through the Site Manager connector.
    const histSec = duration === "24h" ? 86400 : duration === "30d" ? 2592000 : 604800;
    const usageBySite = new Map<string, Record<string, WanUsage>>();
    const queue = [...sites];
    await Promise.all(Array.from({ length: 12 }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        try {
          const site = encodeURIComponent(s.meta?.name || "default");
          const r = await fetch(
            `${BASE}/connector/consoles/${encodeURIComponent(s.hostId)}/proxy/network/v2/api/site/${site}/aggregated-dashboard?historySeconds=${histSec}&widgets=wan_activity,speed_test`,
            { headers: { "X-API-KEY": key, Accept: "application/json" }, signal: AbortSignal.timeout(15000) },
          );
          if (r.ok) usageBySite.set(s.siteId, summarizeWanUsage(await r.json()));
          else await r.body?.cancel();
        } catch { /* unit stays without usage */ }
      }
    }));

    const rows = sites.map((s: any) => {
      const h: any = hostById.get(s.hostId);
      const rs = h?.reportedState ?? {};
      const st = s.statistics ?? {};
      const periods = metricsBySite.get(s.siteId) ?? [];
      const usage = usageBySite.get(s.siteId);
      const keys = new Set<string>(["WAN", "WAN2"]);
      Object.keys(st.wans ?? {}).forEach((k) => keys.add(k));
      Object.keys(usage ?? {}).forEach((k) => keys.add(k));
      periods.forEach((p: any) => Object.keys(p.data ?? {}).forEach((k) => keys.add(k.toUpperCase())));
      const order = (k: string) => Number(k.replace(/\D/g, "")) || 1;
      const wans = [...keys].filter((k) => /^WAN\d*$/.test(k)).sort((a, b) => order(a) - order(b)).map((k) => {
        const mk = k.toLowerCase();
        const w = st.wans?.[k];
        const us = usage?.[k];
        const pts = periods.map((p: any) => p.data?.[mk]).filter(Boolean);
        if (!w && !pts.length && !us) return null;
        const avg = (f: string) => pts.length ? pts.reduce((a: number, p: any) => a + (Number(p[f]) || 0), 0) / pts.length : null;
        const max = (f: string) => pts.length ? Math.max(...pts.map((p: any) => Number(p[f]) || 0)) : null;
        // isp-metrics download/upload is the last speed test (0 = never tested on this link), not traffic.
        const ispTest = (f: string) => { const v = max(f); return v ? v / 1000 : null; };
        return {
          wan: `WAN ${order(k)}`,
          provedor: w?.ispInfo?.name || pts.find((p: any) => p.ispName)?.ispName || null,
          ip: w?.externalIp ?? null,
          portaAtiva: w?.portUp ?? null,
          prioridade: w?.failoverPriority ?? null,
          problemasAtuais: Array.isArray(w?.wanIssues) ? w.wanIssues.length : 0,
          periodosComFalha: pts.filter((p: any) => Number(p.downtime) > 0 || Number(p.uptime) < 100).length,
          downtimeSeg: pts.reduce((a: number, p: any) => a + (Number(p.downtime) || 0), 0),
          disponibilidade: avg("uptime"),
          latenciaMedia: avg("avgLatency"),
          latenciaMax: max("maxLatency"),
          perdaMedia: avg("packetLoss"),
          consumoMedioDownMbps: us?.mediaDownMbps ?? null,
          consumoMedioUpMbps: us?.mediaUpMbps ?? null,
          picoDownMbps: us?.picoDownMbps ?? null,
          picoUpMbps: us?.picoUpMbps ?? null,
          totalDownBytes: us?.totalDownBytes ?? null,
          totalUpBytes: us?.totalUpBytes ?? null,
          testeDownMbps: us?.testeDownMbps ?? ispTest("download_kbps"),
          testeUpMbps: us?.testeUpMbps ?? ispTest("upload_kbps"),
          testeEm: us?.testeEm ?? null,
        };
      }).filter(Boolean);
      const c = st.counts ?? {};
      return {
        siteId: s.siteId,
        unidade: String(rs.hostname || rs.name || s.meta?.desc || s.siteId).replace(/^GS[-_ ]?UDM[-_ ]?/i, "").replace(/[-_]+/g, " ").toUpperCase(),
        hostname: rs.hostname ?? null,
        gateway: st.gateway?.shortname ?? null,
        online: rs.state ? rs.state === "connected" : null,
        firmware: rs.version ?? null,
        clientesWifi: c.wifiClient ?? 0,
        clientesCabo: c.wiredClient ?? 0,
        dispositivos: c.totalDevice ?? 0,
        dispositivosOffline: c.offlineDevice ?? 0,
        atualizacoesPendentes: c.pendingUpdateDevice ?? 0,
        notificacoesCriticas: c.criticalNotification ?? 0,
        problemasInternet: Array.isArray(st.internetIssues) ? st.internetIssues.length : 0,
        txRetry: st.percentages?.txRetry ?? null,
        balanceamento: st.wanLoadBalancingMode ?? null,
        wans,
      };
    }).sort((a: any, b: any) => a.unidade.localeCompare(b.unidade));
    return json({ duration, geradoEm: new Date().toISOString(), rows });
  } catch (e) {
    return json({ error: (e as Error).message || "unifi_failed" }, 502);
  }
});
