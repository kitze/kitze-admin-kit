import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  AdminAuditLogTable,
  AdminDashboardShell,
  AdminDiagnosticsGrid,
  AdminUsersTable,
  ImpersonationBanner,
  type AdminAdapter,
  type AdminUser,
  type AuditLogEntry,
  type DiagnosticItem,
} from "../index";

const SAMPLE_USERS: AdminUser[] = [
  {
    id: 1,
    name: "Root Admin",
    email: "admin@acme.dev",
    role: "admin",
    plan: "lifetime",
    emailVerified: true,
    banned: false,
    aiCreditsAvailable: 5000,
  },
  {
    id: 2,
    name: "Jane Builder",
    email: "jane@acme.dev",
    username: "janeb",
    role: "user",
    plan: "pro",
    emailVerified: true,
    banned: false,
    aiCreditsAvailable: 250,
  },
  {
    id: 3,
    name: "Bob Suspended",
    email: "bob@acme.dev",
    role: "user",
    plan: "free",
    emailVerified: false,
    banned: true,
    banReason: "Chargeback",
    aiCreditsAvailable: 0,
  },
];

const SAMPLE_LOGS: AuditLogEntry[] = [
  {
    id: 100,
    actorId: "1",
    actorEmail: "admin@acme.dev",
    action: "user.ban",
    targetType: "user",
    targetId: "3",
    reason: "Chargeback",
    metadata: { expiresInDays: 14, ticket: "SUP-42" },
    ipAddress: "10.0.0.5",
    createdAt: "2026-12-06T09:00:00.000Z",
  },
  {
    id: 101,
    actorId: "1",
    actorEmail: "admin@acme.dev",
    action: "user.impersonate",
    targetType: "user",
    targetId: "2",
    reason: "Support debugging",
    createdAt: "2026-12-06T09:15:00.000Z",
  },
];

const SAMPLE_DIAGNOSTICS: DiagnosticItem[] = [
  {
    name: "PostgreSQL",
    category: "Core",
    configured: true,
    detail: "postgres://***@db:5432/app",
    latencyMs: 4,
  },
  {
    name: "Resend Mail",
    category: "Integrations",
    configured: false,
    detail: "RESEND_API_KEY not set",
  },
];

describe("ImpersonationBanner", () => {
  it("renders nothing when inactive and triggers stopImpersonation when active", async () => {
    const { container, rerender } = render(
      <ImpersonationBanner impersonation={{ active: false }} />,
    );
    expect(container.firstChild).toBeNull();

    const stopImpersonation = vi.fn().mockResolvedValue(undefined);
    rerender(
      <ImpersonationBanner
        impersonation={{
          active: true,
          targetUserEmail: "jane@acme.dev",
          originalAdminEmail: "admin@acme.dev",
        }}
        adapter={{ stopImpersonation }}
      />,
    );

    expect(screen.getByRole("status").textContent).toContain("Impersonating");
    expect(screen.getByText("jane@acme.dev")).toBeTruthy();
    expect(screen.getByText(/admin@acme\.dev/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Stop Impersonating/i }));
    await waitFor(() => {
      expect(stopImpersonation).toHaveBeenCalledTimes(1);
    });
  });
});

describe("AdminUsersTable", () => {
  it("filters users by search/status/plan and paginates", () => {
    render(
      <AdminUsersTable
        users={SAMPLE_USERS}
        currentUserId={1}
        pageSize={2}
      />,
    );

    expect(screen.getByText("Showing 1-2 of 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Bob Suspended")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "banned" },
    });
    expect(screen.getByText("Bob Suspended")).toBeTruthy();
    expect(screen.queryByText("Jane Builder")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "janeb" },
    });
    expect(screen.getByText("Jane Builder")).toBeTruthy();
    expect(screen.queryByText("Bob Suspended")).toBeNull();
  });

  it("supports edit role/plan, ban, unban, and impersonate actions via adapter", async () => {
    const adapter: AdminAdapter = {
      updateUser: vi.fn().mockResolvedValue(undefined),
      banUser: vi.fn().mockResolvedValue(undefined),
      unbanUser: vi.fn().mockResolvedValue(undefined),
      impersonateUser: vi.fn().mockResolvedValue(undefined),
    };

    render(
      <AdminUsersTable
        users={SAMPLE_USERS}
        adapter={adapter}
        currentUserId={1}
      />,
    );

    // Self/admin row cannot be banned or impersonated
    expect(screen.queryByLabelText("Ban admin@acme.dev")).toBeNull();
    expect(screen.queryByLabelText("Impersonate admin@acme.dev")).toBeNull();

    // Edit role/plan
    fireEvent.click(screen.getByLabelText("Edit jane@acme.dev"));
    fireEvent.change(screen.getByLabelText("Plan"), {
      target: { value: "lifetime" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => {
      expect(adapter.updateUser).toHaveBeenCalledWith({
        userId: 2,
        role: "user",
        plan: "lifetime",
      });
    });

    // Ban active user
    fireEvent.click(screen.getByLabelText("Ban jane@acme.dev"));
    fireEvent.change(screen.getByLabelText("Reason"), {
      target: { value: "Policy violation" },
    });
    fireEvent.change(screen.getByLabelText(/Expires in days/i), {
      target: { value: "7" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Ban" }));
    await waitFor(() => {
      expect(adapter.banUser).toHaveBeenCalledWith({
        userId: 2,
        reason: "Policy violation",
        expiresInDays: 7,
      });
    });

    // Unban banned user
    fireEvent.click(screen.getByLabelText("Unban bob@acme.dev"));
    fireEvent.click(screen.getByRole("button", { name: "Unban User" }));
    await waitFor(() => {
      expect(adapter.unbanUser).toHaveBeenCalledWith({ userId: 3 });
    });

    // Impersonate user
    fireEvent.click(screen.getByLabelText("Impersonate jane@acme.dev"));
    fireEvent.click(screen.getByRole("button", { name: "Start Impersonating" }));
    await waitFor(() => {
      expect(adapter.impersonateUser).toHaveBeenCalledWith({ userId: 2 });
    });
  });
});

describe("AdminAuditLogTable, AdminDiagnosticsGrid & AdminDashboardShell", () => {
  it("filters audit logs and expands metadata JSON viewer", () => {
    render(<AdminAuditLogTable entries={SAMPLE_LOGS} />);

    fireEvent.click(
      screen.getByLabelText("Inspect metadata for audit entry 100"),
    );
    expect(screen.getByText(/SUP-42/)).toBeTruthy();
    expect(screen.getByText("10.0.0.5")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by action"), {
      target: { value: "user.impersonate" },
    });
    expect(screen.getByText("Support debugging")).toBeTruthy();
    expect(screen.queryByText("Chargeback")).toBeNull();
  });

  it("renders grouped diagnostics with health filter and refresh action", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(
      <AdminDiagnosticsGrid
        diagnostics={SAMPLE_DIAGNOSTICS}
        onRefresh={onRefresh}
      />,
    );

    expect(screen.getByText("1 / 2 configured")).toBeTruthy();
    expect(screen.getByText("4ms")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Attention" }));
    expect(screen.getByText("Resend Mail")).toBeTruthy();
    expect(screen.queryByText("PostgreSQL")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it("switches across Users, Audit Log, and Diagnostics in AdminDashboardShell", () => {
    render(
      <AdminDashboardShell
        users={SAMPLE_USERS}
        auditLogs={SAMPLE_LOGS}
        diagnostics={SAMPLE_DIAGNOSTICS}
        impersonation={{
          active: true,
          targetUserEmail: "jane@acme.dev",
          originalAdminEmail: "admin@acme.dev",
        }}
        stats={[
          { label: "Total Users", value: 3 },
          { label: "Banned", value: 1 },
        ]}
      />,
    );

    expect(screen.getByRole("status").textContent).toContain("Impersonating");
    expect(screen.getByText("Jane Builder")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Audit Log/i }));
    expect(screen.getByText("Immutable Audit Log")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Diagnostics/i }));
    expect(screen.getByText("System & Environment Diagnostics")).toBeTruthy();
  });
});
