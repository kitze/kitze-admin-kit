export interface AdminUser {
  id: string | number;
  name: string;
  email: string;
  username?: string | null;
  avatarUrl?: string | null;
  role: string;
  plan: string;
  emailVerified?: boolean;
  banned: boolean;
  banReason?: string | null;
  banExpiresAt?: string | null;
  aiCreditsAvailable?: number | null;
  createdAt?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditLogEntry {
  id: string | number;
  actorId: string;
  actorLabel?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string | number;
}

export type DiagnosticStatus = "ok" | "warning" | "error" | "unconfigured";

export interface DiagnosticItem {
  id?: string;
  name: string;
  category: string;
  configured: boolean;
  status?: DiagnosticStatus;
  detail: string;
  value?: string | null;
  latencyMs?: number | null;
}

export interface ImpersonationState {
  active: boolean;
  targetUserId?: string | number | null;
  targetUserEmail?: string | null;
  targetUserName?: string | null;
  originalAdminId?: string | number | null;
  originalAdminEmail?: string | null;
  originalAdminName?: string | null;
  expiresAt?: string | null;
}

export type AdminBannedFilter = "all" | "active" | "banned";

export interface AdminUsersQuery {
  search?: string;
  role?: string;
  plan?: string;
  banned?: AdminBannedFilter;
  page?: number;
  pageSize?: number;
}

export interface AdminAuditQuery {
  search?: string;
  action?: string;
  actor?: string;
  target?: string;
  page?: number;
  pageSize?: number;
}

export interface UpdateAdminUserInput {
  userId: string | number;
  role: string;
  plan: string;
}

export interface BanAdminUserInput {
  userId: string | number;
  reason: string;
  expiresInDays?: number | null;
}

export interface GrantCreditsInput {
  userId: string | number;
  amount: number;
  reason?: string;
}

export interface AdminAdapter {
  updateUser?: (input: UpdateAdminUserInput) => Promise<void> | void;
  banUser?: (input: BanAdminUserInput) => Promise<void> | void;
  unbanUser?: (input: { userId: string | number }) => Promise<void> | void;
  impersonateUser?: (input: {
    userId: string | number;
  }) => Promise<void> | void;
  stopImpersonation?: () => Promise<void> | void;
  grantCredits?: (input: GrantCreditsInput) => Promise<void> | void;
  onUsersQueryChange?: (query: AdminUsersQuery) => Promise<void> | void;
  onAuditQueryChange?: (query: AdminAuditQuery) => Promise<void> | void;
  refreshDiagnostics?: () => Promise<void> | void;
}

export interface PaginationResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export interface DiagnosticGroup {
  category: string;
  items: DiagnosticItem[];
  configuredCount: number;
  totalCount: number;
}
