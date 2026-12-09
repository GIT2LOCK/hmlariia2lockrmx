import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { summarizeWanUsage } from "./usage.ts";

Deno.test("consumo médio e pico por link vêm do tráfego real, em Mbps", () => {
  const u = summarizeWanUsage({
    wan_activity: { activity_by_network_group: {
      WAN: { history: [
        { avg_rx_rate_bps: 125_000, avg_tx_rate_bps: 250_000, max_rx_rate_bps: 1_000_000, max_tx_rate_bps: 500_000 },
        { avg_rx_rate_bps: 375_000, avg_tx_rate_bps: 250_000, max_rx_rate_bps: 2_500_000, max_tx_rate_bps: 125_000 },
        { timestamp: 1 },
      ], summary: { rx_bytes: 900, tx_bytes: 100 } },
      WAN2: { history: [], summary: {} },
    } },
    speed_test: { data: [
      { wan_networkgroup: "WAN2", download_mbps: 100, upload_mbps: 50, time: 1000 },
      { wan_networkgroup: "WAN2", download_mbps: 700, upload_mbps: 300, time: 2000 },
    ] },
  });
  assertEquals(u.WAN.mediaDownMbps, 2); // (125k+375k)/2 bytes/s = 2 Mbps
  assertEquals(u.WAN.mediaUpMbps, 2);
  assertEquals(u.WAN.picoDownMbps, 20);
  assertEquals(u.WAN.picoUpMbps, 4);
  assertEquals(u.WAN.totalDownBytes, 900);
  assertEquals(u.WAN.testeDownMbps, null); // sem teste não vira zero
  assertEquals(u.WAN2.mediaDownMbps, null); // sem histórico não vira zero
  assertEquals(u.WAN2.testeDownMbps, 700); // teste mais recente
  assertEquals(u.WAN2.testeUpMbps, 300);
});

Deno.test("console sem dados não quebra", () => {
  assertEquals(summarizeWanUsage(null), {});
  assertEquals(summarizeWanUsage({ wan_activity: {} }), {});
});
