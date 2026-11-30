import { describe, expect, it } from "vitest";
import { canAccessAriiaTalk } from "./permissions";
import { canUseAriiaTalk } from "../../supabase/functions/_shared/ariiatalkAccess";

describe("AriiaTalk: acesso só para Administrador e Super Admin", () => {
  it("tela: SUPERADMIN e ADMIN entram", () => {
    expect(canAccessAriiaTalk("SUPERADMIN")).toBe(true);
    expect(canAccessAriiaTalk("ADMIN")).toBe(true);
  });
  it("tela: demais perfis não entram", () => {
    for (const role of ["VIEWER", "USER", "CLIENTE", "", null, undefined]) {
      expect(canAccessAriiaTalk(role)).toBe(false);
    }
  });
  it("servidor: SUPERADMIN e ADMIN ativos entram", () => {
    expect(canUseAriiaTalk({ ativo: true, permissao: "SUPERADMIN" })).toBe(true);
    expect(canUseAriiaTalk({ ativo: true, permissao: "ADMIN" })).toBe(true);
  });
  it("servidor: demais perfis são bloqueados, mesmo com e-mail interno", () => {
    for (const permissao of ["VIEWER", "USER", "CLIENTE", null]) {
      expect(canUseAriiaTalk({ ativo: true, permissao })).toBe(false);
    }
    expect(canUseAriiaTalk(null)).toBe(false);
  });
  it("servidor: administrador inativo é bloqueado", () => {
    expect(canUseAriiaTalk({ ativo: false, permissao: "ADMIN" })).toBe(false);
    expect(canUseAriiaTalk({ permissao: "SUPERADMIN" })).toBe(false);
  });
});
