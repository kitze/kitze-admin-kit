import { describe, expect, it } from "vitest";

import {
  canManageTargetUser,
  filterAdminUsers,
  filterAuditLogs,
  formatAdminTimestamp,
  groupDiagnosticsByCategory,
  paginateItems,
  redactDiagnosticValue,
  type AdminUser,
  type AuditLogEntry,
  type DiagnosticItem,
} from "../core";

const USERS: AdminUser[] = [
  {
    id: 1,
    name: "Kitze Admin",
    email: "admin@example.com",
    username: "kitze",
    role: "admin",
    plan: "lifetime",
    emailVerified: true,
    banned: false,
    aiCreditsAvailable: 10_000,
  },
  {
    id: 2,
    name: "Alex Rivera",
    email: "alex@example.com",
    username: "arivera",
    role: "user",
    plan: "pro",
    emailVerified: true,
    banned: false,
    aiCreditsAvailable: 500,
  },
  {
    id: 3,
    name: "Sam Spam",
    email: "sam@spam.test",
    username: null,
    role: "user",
    plan: "free",
    emailVerified: false,
    banned: true,
    banReason: "Abuse",
    aiCreditsAvailable: 0,
  },
];

const LOGS: AuditLogEntry[] = [
  {
    id: 10,
    actorId: "1",
    actorEmail: "admin@example.com",
    action: "user.ban",
    targetType: "user",
    targetId: "3",
    reason: "Abuse",
    metadata: { days: 30 },
    createdAt: "2026-12-06T09:00:00.000Z",
  },
  {
    id: 11,
    actorId: "1",
    actorEmail: "admin@example.com",
    action: "user.role_updated",
    targetType: "user",
    targetId: "2",
    reason: null,
    metadata: { from: "free", to: "pro" },
    createdAt: 1_765_011_600,
  },
];

describe("@kitze/admin-kit core", () => {
  it("filters users by search, role, plan, and banned state", () => {
    expect(filterAdminUsers(USERS, { search: "arivera" })).toHaveLength(1);
    expect(filterAdminUsers(USERS, { role: "admin" })).toHaveLength(1);
    expect(filterAdminUsers(USERS, { plan: "pro" })).toHaveLength(1);
    expect(filterAdminUsers(USERS, { banned: "banned" })).toHaveLength(1);
    expect(filterAdminUsers(USERS, { banned: "active" })).toHaveLength(2);
  });

  it("paginates slices accurately with bounds clamping", () => {
    const p1 = paginateItems([1, 2, 3, 4, 5], 1, 2);
    expect(p1).toEqual({
      items: [1, 2],
      page: 1,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
      startIndex: 1,
      endIndex: 2,
      hasPrev: false,
      hasNext: true,
    });

    const p99 = paginateItems([1, 2, 3, 4, 5], 99, 2);
    expect(p99.page).toBe(3);
    expect(p99.items).toEqual([5]);
    expect(p99.hasNext).toBe(false);
  });

  it("filters audit logs by action, actor, and target", () => {
    expect(filterAuditLogs(LOGS, { action: "user.ban" })).toHaveLength(1);
    expect(filterAuditLogs(LOGS, { actor: "admin@example.com" })).toHaveLength(2);
    expect(filterAuditLogs(LOGS, { target: "user:2" })).toHaveLength(1);
  });

  it("groups diagnostics, formats timestamps, redacts secrets, and guards self/admin management", () => {
    const diagnostics: DiagnosticItem[] = [
      { name: "PostgreSQL", category: "Database", configured: true, detail: "Connected" },
      { name: "Redis", category: "Database", configured: false, detail: "REDIS_URL missing" },
      { name: "Stripe", category: "Billing", configured: true, detail: "Webhook verified" },
    ];
    const groups = groupDiagnosticsByCategory(diagnostics);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.configuredCount).toBe(1);
    expect(groups[0]?.totalCount).toBe(2);

    expect(formatAdminTimestamp(1_765_011_600)).not.toBe("-");
    expect(formatAdminTimestamp(null)).toBe("-");
    expect(redactDiagnosticValue("sk_live_1234567890abcd")).toBe("sk_l••••abcd");
    expect(redactDiagnosticValue("abc")).toBe("a••••c");

    expect(canManageTargetUser(USERS[0]!, 1)).toBe(false);
    expect(canManageTargetUser(USERS[0]!, 99)).toBe(false);
    expect(canManageTargetUser(USERS[0]!, 99, { allowAdminTargets: true })).toBe(true);
    expect(canManageTargetUser(USERS[1]!, 1)).toBe(true);
  });

  it("handles non-finite pagination inputs safely", () => {
    const resNaN = paginateItems([1, 2, 3], Number.NaN, Number.NaN);
    expect(resNaN.page).toBe(1);
    expect(resNaN.pageSize).toBe(20);
    expect(resNaN.totalPages).toBe(1);
    expect(resNaN.items).toEqual([1, 2, 3]);
    expect(resNaN.startIndex).toBe(1);
    expect(resNaN.endIndex).toBe(3);

    const resInf = paginateItems([1, 2, 3], Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
    expect(resInf.page).toBe(1);
    expect(resInf.pageSize).toBe(20);
    expect(resInf.items).toEqual([1, 2, 3]);
    expect(Number.isFinite(resInf.startIndex)).toBe(true);
    expect(Number.isFinite(resInf.endIndex)).toBe(true);

    const resZero = paginateItems([], 0, -5);
    expect(resZero.page).toBe(1);
    expect(resZero.pageSize).toBe(1);
    expect(resZero.totalPages).toBe(1);
    expect(resZero.startIndex).toBe(0);
    expect(resZero.endIndex).toBe(0);
  });

  it("formats historical, epoch-zero, negative, and explicit-unit timestamps deterministically in UTC", () => {
    expect(formatAdminTimestamp(0)).toContain("1970");
    expect(formatAdminTimestamp(946_684_800)).toContain("2000");
    expect(formatAdminTimestamp(946_684_800_000)).toContain("2000");
    expect(formatAdminTimestamp(-86_400)).toContain("1969");
    expect(formatAdminTimestamp(1000, { unit: "milliseconds" })).toContain("1970");
    expect(formatAdminTimestamp(946_684_800, { unit: "seconds" })).toContain("2000");
    expect(formatAdminTimestamp(Number.NaN)).toBe("NaN");
  });

  it("filters audit logs safely when metadata contains bigint or circular references", () => {
    const circular: Record<string, unknown> = { ticket: "CIRC-99", big: 12345678901234567890n };
    circular.self = circular;
    const logs: AuditLogEntry[] = [
      {
        id: 200,
        actorId: "1",
        action: "user.update",
        targetType: "user",
        targetId: "2",
        metadata: circular,
        createdAt: 0,
      },
    ];
    expect(filterAuditLogs(logs, { search: "circ-99" })).toHaveLength(1);
    expect(filterAuditLogs(logs, { search: "12345678901234567890" })).toHaveLength(1);
  });
});
