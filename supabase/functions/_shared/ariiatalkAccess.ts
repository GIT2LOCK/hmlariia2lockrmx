// Single source of truth for who may use AriiaTalk on the server.
export const ARIIATALK_ROLES = ["ADMIN", "SUPERADMIN"] as const;

export function canUseAriiaTalk(u: { ativo?: boolean | null; permissao?: string | null } | null | undefined): boolean {
  if (!u || u.ativo !== true) return false;
  return (ARIIATALK_ROLES as readonly string[]).includes(String(u.permissao ?? "").trim().toUpperCase());
}
