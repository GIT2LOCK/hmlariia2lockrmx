import { describe, expect, it } from "vitest";
import { fillDays, formatDuration, indicatorRange, percent, periodRange } from "../../supabase/functions/_shared/ariiatalkIndicators";
import { indicatorFiltersFromParams } from "./ariiatalk/labels";

describe("período dos indicadores", () => {
  it("aceita só período real, com início antes do fim e até um ano", () => {
    expect(indicatorRange("2026-11-01T00:00:00Z", "2026-11-30T00:00:00Z")).toEqual({ de: "2026-11-01T00:00:00.000Z", ate: "2026-11-30T00:00:00.000Z" });
    expect(indicatorRange("2026-11-30T00:00:00Z", "2026-11-01T00:00:00Z")).toBeNull();
    expect(indicatorRange("ontem", "2026-11-01T00:00:00Z")).toBeNull();
    expect(indicatorRange("2025-01-01T00:00:00Z", "2026-11-01T00:00:00Z")).toBeNull();
    expect(indicatorRange("2025-11-30T00:00:00Z", "2026-11-30T00:00:00Z")).not.toBeNull();
  });
  it("\"últimos 7 dias\" é hoje mais os seis dias anteriores, até agora", () => {
    const now = new Date(2026, 10, 30, 15, 30);
    const range = periodRange("7d", now)!;
    expect(new Date(range.de)).toEqual(new Date(2026, 10, 24, 0, 0));
    expect(new Date(range.ate)).toEqual(now);
    expect(new Date(periodRange("hoje", now)!.de)).toEqual(new Date(2026, 10, 30, 0, 0));
  });
  it("período personalizado vai do início do primeiro dia ao fim do último, sem passar de agora", () => {
    const now = new Date(2026, 10, 30, 15, 30);
    const past = periodRange("personalizado", now, "2026-11-01", "2026-11-10")!;
    expect(new Date(past.de)).toEqual(new Date(2026, 10, 1));
    expect(new Date(past.ate)).toEqual(new Date(2026, 10, 11));
    expect(new Date(periodRange("personalizado", now, "2026-11-29", "2026-11-30")!.ate)).toEqual(now);
    expect(periodRange("personalizado", now, "2026-11-10", "2026-11-01")).toBeNull();
    expect(periodRange("personalizado", now, "2026-11-10", null)).toBeNull();
    expect(periodRange("personalizado", now, "2026-02-31", "2026-03-05")).toBeNull();
  });
  it("filtros vêm do endereço e valores estranhos voltam ao padrão", () => {
    expect(indicatorFiltersFromParams(new URLSearchParams("periodo=30d&i_equipe=3&i_status=pendente&i_prioridade=alta")))
      .toMatchObject({ periodo: "30d", equipe_id: 3, status: "pendente", prioridade: "alta", responsavel_id: null });
    expect(indicatorFiltersFromParams(new URLSearchParams("periodo=sempre&i_equipe=abc&i_status=apagada&de=30/11/2026")))
      .toMatchObject({ periodo: "7d", equipe_id: null, status: null, de: null });
  });
});

describe("apresentação dos indicadores", () => {
  it("tempos em formato curto", () => {
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(12 * 60)).toBe("12 min");
    expect(formatDuration(3 * 3600 + 20 * 60)).toBe("3 h 20 min");
    expect(formatDuration(2 * 3600)).toBe("2 h");
    expect(formatDuration(2 * 86400 + 4 * 3600)).toBe("2 d 4 h");
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(-5)).toBe("—");
  });
  it("percentual sem divisão por zero", () => {
    expect(percent(1, 4)).toBe("25%");
    expect(percent(0, 0)).toBe("—");
  });
  it("gráfico diário tem um ponto por dia do período, no horário de Brasília, com zero onde não houve nada", () => {
    // 27/11 00:00 até 30/11 15:30 em Brasília (UTC-3)
    const days = fillDays({ de: "2026-11-27T03:00:00.000Z", ate: "2026-11-30T18:30:00.000Z" }, [{ dia: "2026-11-28", novas: 4, resolvidas: 1 }]);
    expect(days.map((d) => d.dia)).toEqual(["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(days[1]).toEqual({ dia: "2026-11-28", novas: 4, resolvidas: 1 });
    expect(days[0]).toEqual({ dia: "2026-11-27", novas: 0, resolvidas: 0 });
  });
  it("período que termina à meia-noite não ganha um dia a mais", () => {
    const days = fillDays({ de: "2026-11-01T03:00:00.000Z", ate: "2026-11-03T03:00:00.000Z" }, []);
    expect(days.map((d) => d.dia)).toEqual(["2026-11-01", "2026-11-02"]);
  });
});
