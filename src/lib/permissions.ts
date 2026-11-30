// Matriz central de permissões do Ariia.
// Toda checagem de UI/rota deve passar por `can()`.
// Backend continua sendo a fonte de verdade via RLS / funções fn_can_view_ticket / fn_dashboard_ticket_ids.

export type Role =
  | "SUPERADMIN"
  | "ADMIN"
  | "USER"
  | "CLIENTE"
  | "VIEWER"
  | "TV_VIEW";

export type Permission =
  // Chamados
  | "tickets.view_own"
  | "tickets.view_team"
  | "tickets.view_all"
  | "tickets.create"
  | "tickets.comment"
  | "tickets.comment_internal"
  | "tickets.assign"
  | "tickets.transfer"
  | "tickets.escalate"
  | "tickets.close"
  | "tickets.reopen"
  // Equipe / supervisão
  | "team.view"
  | "team.manage_queue"
  // Administração
  | "users.view"
  | "users.manage"
  | "users.manage_permissions"
  | "system.configure"
  | "sla.configure"
  // Dashboards
  | "dashboard.client"
  | "dashboard.team"
  | "dashboard.admin"
  // Cadastros gerais
  | "registry.view"
  | "registry.manage";

export const PERMISSION_MATRIX: Record<Role, Permission[]> = {
  SUPERADMIN: [
    "tickets.view_own","tickets.view_team","tickets.view_all","tickets.create",
    "tickets.comment","tickets.comment_internal","tickets.assign","tickets.transfer",
    "tickets.escalate","tickets.close","tickets.reopen",
    "team.view","team.manage_queue",
    "users.view","users.manage","users.manage_permissions",
    "system.configure","sla.configure",
    "dashboard.client","dashboard.team","dashboard.admin",
    "registry.view","registry.manage",
  ],
  ADMIN: [
    "tickets.view_own","tickets.view_team","tickets.view_all","tickets.create",
    "tickets.comment","tickets.comment_internal","tickets.assign","tickets.transfer",
    "tickets.escalate","tickets.close","tickets.reopen",
    "team.view","team.manage_queue",
    "users.view","users.manage","users.manage_permissions",
    "system.configure","sla.configure",
    "dashboard.client","dashboard.team","dashboard.admin",
    "registry.view","registry.manage",
  ],
  // USER cobre Técnico e Supervisor. A diferenciação fina (transferir/escalonar/ver equipe)
  // continua sendo feita em ticketPermissions.ts via support_group_members.role_in_group.
  USER: [
    "tickets.view_own","tickets.view_team","tickets.create",
    "tickets.comment","tickets.comment_internal",
    "tickets.assign","tickets.transfer","tickets.escalate","tickets.close","tickets.reopen",
    "team.view",
    "dashboard.team",
    "registry.view",
  ],
  CLIENTE: [
    "tickets.view_own","tickets.create","tickets.comment",
    "dashboard.client",
  ],
  VIEWER: [
    "tickets.view_own","tickets.view_team",
    "dashboard.team","registry.view",
  ],
  TV_VIEW: [],
};

export interface PermissionUser {
  role: Role;
  id?: number;
  empresa_id?: number | null;
}

export function can(user: PermissionUser | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  return PERMISSION_MATRIX[user.role]?.includes(permission) ?? false;
}

export function canAny(user: PermissionUser | null | undefined, perms: Permission[]): boolean {
  return perms.some((p) => can(user, p));
}

export const ROLE_LABELS: Record<Role, string> = {
  SUPERADMIN: "Administrador",
  ADMIN: "Administrador",
  USER: "Técnico / Supervisor",
  CLIENTE: "Cliente",
  VIEWER: "Visualizador",
  TV_VIEW: "TV",
};

export const PERMISSION_DENIED_MESSAGES: Partial<Record<Permission, string>> = {
  "tickets.view_all": "Você não tem permissão para acessar este chamado.",
  "tickets.view_team": "Você não tem acesso aos chamados desta equipe.",
  "tickets.assign": "Seu perfil não permite atribuir chamados.",
  "tickets.transfer": "Seu perfil não permite transferir chamados.",
  "users.manage_permissions": "Apenas administradores podem gerenciar permissões.",
  "system.configure": "Apenas administradores podem alterar configurações do sistema.",
  "dashboard.admin": "Seu perfil não permite acessar este dashboard.",
};

export function denyMessage(permission: Permission): string {
  return PERMISSION_DENIED_MESSAGES[permission] ?? "Seu perfil não permite executar esta ação.";
}

// ─────────────────────────────────────────────────────────────────────
// Helpers de perfil — usar em UI para esconder/mostrar áreas
// (a fonte de verdade continua sendo backend: RLS + triggers + RPCs)
// ─────────────────────────────────────────────────────────────────────
export type RoleLike = Role | string | null | undefined;

export function isCliente(role: RoleLike): boolean {
  return role === "CLIENTE";
}

export function isInternalStaff(role: RoleLike): boolean {
  return role === "SUPERADMIN" || role === "ADMIN" || role === "USER" || role === "VIEWER";
}

export function canManageTicketAssignment(role: RoleLike): boolean {
  // Atribuir/transferir técnico, mexer em fila etc.
  return role === "SUPERADMIN" || role === "ADMIN" || role === "USER";
}

// Status simplificado para CLIENTE
export const CLIENT_STATUS_LABELS: Record<string, string> = {
  NOVO: "Aberto",
  TRIAGEM: "Aberto",
  EM_ATENDIMENTO: "Em atendimento",
  AGUARDANDO_CLIENTE: "Aguardando você",
  AGUARDANDO_OPERADORA: "Em atendimento",
  AGUARDANDO_TERCEIRO: "Em atendimento",
  AGENDADO: "Em atendimento",
  RESOLVIDO: "Resolvido",
  FECHADO: "Encerrado",
  CANCELADO: "Encerrado",
};

export function clientStatusLabel(status: string): string {
  return CLIENT_STATUS_LABELS[status] || status;
}


/** Módulo Elevadores: somente SUPERADMIN/ADMIN ou usuários com e-mail @wctech. */
export function canAccessElevadores(role: RoleLike, email: string | null | undefined): boolean {
  if (role === "SUPERADMIN" || role === "ADMIN") return true;
  const domain = (email || "").trim().toLowerCase().split("@")[1] || "";
  return domain === "wctech.com.br";
}

/** AriiaTalk: somente Administrador e Super Admin. */
export function canAccessAriiaTalk(role: RoleLike): boolean {
  return role === "SUPERADMIN" || role === "ADMIN";
}
