import type {
  AdminAuditQuery,
  AdminUser,
  AdminUsersQuery,
  AuditLogEntry,
  DiagnosticGroup,
  DiagnosticItem,
  DiagnosticStatus,
  PaginationResult,
} from "./types";

export function filterAdminUsers(
  users: readonly AdminUser[],
  query: AdminUsersQuery = {},
): AdminUser[] {
  const needle = query.search?.trim().toLowerCase() ?? "";
  const roleFilter = query.role?.trim().toLowerCase() ?? "";
  const planFilter = query.plan?.trim().toLowerCase() ?? "";
  const bannedFilter = query.banned ?? "all";

  return users.filter((user) => {
    if (roleFilter && roleFilter !== "all" && user.role.toLowerCase() !== roleFilter) {
      return false;
    }
    if (planFilter && planFilter !== "all" && user.plan.toLowerCase() !== planFilter) {
      return false;
    }
    if (bannedFilter === "banned" && !user.banned) {
      return false;
    }
    if (bannedFilter === "active" && user.banned) {
      return false;
    }
    if (needle) {
      const haystacks = [
        user.name,
        user.email,
        user.username ?? "",
        String(user.id),
      ];
      if (!haystacks.some((h) => h.toLowerCase().includes(needle))) {
        return false;
      }
    }
    return true;
  });
}

export function filterAuditLogs(
  logs: readonly AuditLogEntry[],
  query: AdminAuditQuery = {},
): AuditLogEntry[] {
  const search = query.search?.trim().toLowerCase() ?? "";
  const action = query.action?.trim().toLowerCase() ?? "";
  const actor = query.actor?.trim().toLowerCase() ?? "";
  const target = query.target?.trim().toLowerCase() ?? "";

  return logs.filter((entry) => {
    if (action && action !== "all" && entry.action.toLowerCase() !== action) {
      return false;
    }
    if (actor) {
      const actorText = [
        entry.actorId,
        entry.actorLabel ?? "",
        entry.actorEmail ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!actorText.includes(actor)) {
        return false;
      }
    }
    if (target) {
      const targetText = [
        `${entry.targetType}:${entry.targetId}`,
        entry.targetType,
        entry.targetId,
        entry.targetLabel ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!targetText.includes(target)) {
        return false;
      }
    }
    if (search) {
      const fullText = [
        entry.actorId,
        entry.actorLabel ?? "",
        entry.actorEmail ?? "",
        entry.action,
        entry.targetType,
        entry.targetId,
        entry.targetLabel ?? "",
        entry.reason ?? "",
        entry.metadata ? JSON.stringify(entry.metadata) : "",
      ]
        .join(" ")
        .toLowerCase();
      if (!fullText.includes(search)) {
        return false;
      }
    }
    return true;
  });
}

export function paginateItems<T>(
  items: readonly T[],
  page = 1,
  pageSize = 20,
): PaginationResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const startOffset = (safePage - 1) * safePageSize;
  const slice = items.slice(startOffset, startOffset + safePageSize);

  return {
    items: slice,
    page: safePage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex: totalItems === 0 ? 0 : startOffset + 1,
    endIndex: startOffset + slice.length,
    hasPrev: safePage > 1,
    hasNext: safePage < totalPages,
  };
}

export function resolveDiagnosticStatus(item: DiagnosticItem): DiagnosticStatus {
  if (item.status) {
    return item.status;
  }
  return item.configured ? "ok" : "unconfigured";
}

export function groupDiagnosticsByCategory(
  diagnostics: readonly DiagnosticItem[],
): DiagnosticGroup[] {
  const map = new Map<string, DiagnosticItem[]>();
  for (const item of diagnostics) {
    const key = item.category || "General";
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(key, [item]);
    }
  }

  return Array.from(map.entries()).map(([category, items]) => ({
    category,
    items,
    configuredCount: items.filter((d) => d.configured).length,
    totalCount: items.length,
  }));
}

export function formatAdminTimestamp(
  raw: string | number | null | undefined,
): string {
  if (raw === null || raw === undefined || raw === "") {
    return "-";
  }
  const asNum = typeof raw === "number" ? raw : Number(raw);
  if (Number.isFinite(asNum) && asNum > 1_000_000_000) {
    const ms = asNum > 1_000_000_000_000 ? asNum : asNum * 1000;
    return new Date(ms).toLocaleString();
  }
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toLocaleString();
    }
    return raw;
  }
  return String(raw);
}

export function redactDiagnosticValue(
  value: string,
  visibleChars = 4,
): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "****";
  }
  const keep = Math.max(0, Math.min(visibleChars, Math.floor(trimmed.length / 3)));
  if (keep === 0) {
    return "••••";
  }
  return `${trimmed.slice(0, keep)}••••${trimmed.slice(-keep)}`;
}

export function canManageTargetUser(
  user: AdminUser,
  currentUserId?: string | number | null,
  options: { allowAdminTargets?: boolean } = {},
): boolean {
  if (currentUserId !== null && currentUserId !== undefined && String(user.id) === String(currentUserId)) {
    return false;
  }
  if (!options.allowAdminTargets && user.role.toLowerCase() === "admin") {
    return false;
  }
  return true;
}

export function extractDistinctValues(
  values: readonly string[],
  defaults: readonly string[] = [],
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const val of [...defaults, ...values]) {
    const normalized = val.trim();
    if (!normalized) {
      continue;
    }
    const lower = normalized.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      ordered.push(lower);
    }
  }
  return ordered;
}
