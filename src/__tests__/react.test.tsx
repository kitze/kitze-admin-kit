import * as React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

  it("validates scientific notation & fractional inputs for credits and ban days and isolates throwing onActionSuccess", async () => {
    const grantCredits = vi.fn().mockResolvedValue(undefined);
    const banUser = vi.fn().mockResolvedValue(undefined);
    const onActionSuccess = vi.fn(() => {
      throw new Error("analytics exploded");
    });
    const onActionError = vi.fn();

    render(
      <AdminUsersTable
        users={SAMPLE_USERS}
        currentUserId={1}
        adapter={{ grantCredits, banUser }}
        onActionSuccess={onActionSuccess}
        onActionError={onActionError}
      />,
    );

    // Grant credits: scientific notation 1e3 -> 1000, not 1
    fireEvent.click(screen.getByLabelText("Grant credits to jane@acme.dev"));
    const creditDialog = screen.getByRole("dialog");
    fireEvent.change(within(creditDialog).getByLabelText("Credit amount"), {
      target: { value: "1e3" },
    });
    fireEvent.click(within(creditDialog).getByRole("button", { name: "Grant Credits" }));
    await waitFor(() => {
      expect(grantCredits).toHaveBeenCalledTimes(1);
      expect(grantCredits).toHaveBeenCalledWith({
        userId: 2,
        amount: 1000,
        reason: "admin_bonus",
      });
    });
    // Dialog closed and onActionError NOT called despite onActionSuccess throwing
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onActionError).not.toHaveBeenCalled();

    // Ban days: 0.5e2 -> 50, NOT null (permanent ban); fractional 1.5 rejected inside dialog
    fireEvent.click(screen.getByLabelText("Ban jane@acme.dev"));
    const banDialog = screen.getByRole("dialog");
    fireEvent.change(within(banDialog).getByLabelText("Reason"), {
      target: { value: "Spam" },
    });
    fireEvent.change(within(banDialog).getByLabelText(/Expires in days/i), {
      target: { value: "1.5" },
    });
    fireEvent.submit(within(banDialog).getByRole("button", { name: "Confirm Ban" }).closest("form")!);
    expect(within(banDialog).getByRole("alert").textContent).toContain("3,650");
    expect(banUser).not.toHaveBeenCalled();

    fireEvent.change(within(banDialog).getByLabelText(/Expires in days/i), {
      target: { value: "0.5e2" },
    });
    fireEvent.click(within(banDialog).getByRole("button", { name: "Confirm Ban" }));
    await waitFor(() => {
      expect(banUser).toHaveBeenCalledWith({
        userId: 2,
        reason: "Spam",
        expiresInDays: 50,
      });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("prevents stale edit overwrites, preserves mixed-case role/plan, and avoids infinite loops on unstable adapter identity", async () => {
    const updateUser = vi.fn().mockResolvedValue(undefined);
    const onUsersQueryChange = vi.fn().mockResolvedValue(undefined);

    const mixedUsers: AdminUser[] = [
      {
        id: 10,
        name: "Case User",
        email: "case@acme.dev",
        role: "SupportAgent",
        plan: "EnterpriseV2",
        banned: false,
      },
    ];

    function StatefulHarness({ initialUsers }: { initialUsers: AdminUser[] }) {
      const [rows, setRows] = React.useState(initialUsers);
      return (
        <div>
          <button
            type="button"
            onClick={() =>
              setRows((prev) =>
                prev.map((u) => (u.id === 10 ? { ...u, plan: "ProMax" } : u)),
              )
            }
          >
            External Plan Change
          </button>
          <AdminUsersTable
            users={rows}
            filterMode="server"
            searchDebounceMs={0}
            adapter={{
              updateUser,
              onUsersQueryChange: async (q) => {
                onUsersQueryChange(q);
                setRows((prev) => [...prev]);
              },
            }}
          />
        </div>
      );
    }

    render(
      <React.StrictMode>
        <StatefulHarness initialUsers={mixedUsers} />
      </React.StrictMode>,
    );

    // StrictMode mount must not emit spurious query
    expect(onUsersQueryChange).not.toHaveBeenCalled();

    // Changing search once triggers exactly one query despite recreated inline adapter
    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "case" },
    });
    await waitFor(() => {
      expect(onUsersQueryChange).toHaveBeenCalledTimes(1);
    });

    // Open edit dialog, verify exact casing preserved, save unchanged
    fireEvent.click(screen.getByLabelText("Edit case@acme.dev"));
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByLabelText("Role") as HTMLSelectElement).value).toBe(
      "SupportAgent",
    );
    expect((within(dialog).getByLabelText("Plan") as HTMLSelectElement).value).toBe(
      "EnterpriseV2",
    );

    // Simulate external plan update while dialog is open -> stale save blocked
    fireEvent.click(screen.getByRole("button", { name: "External Plan Change" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    expect(within(dialog).getByRole("alert").textContent).toContain("changed");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("handles circular/bigint audit metadata, class-based adapter this binding, disabled stop button, server badge totals, and tab preservation", async () => {
    class ClassAdapter implements AdminAdapter {
      stops = 0;
      refreshes = 0;
      async stopImpersonation() {
        this.stops += 1;
      }
      async refreshDiagnostics() {
        this.refreshes += 1;
      }
    }
    const classAdapter = new ClassAdapter();

    // Disabled stop button when no callback provided
    const { rerender: rerenderBanner } = render(
      <ImpersonationBanner
        impersonation={{ active: true, targetUserEmail: "a@b.com" }}
      />,
    );
    expect(
      (screen.getByRole("button", { name: /Stop Impersonating/i }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    rerenderBanner(
      <ImpersonationBanner
        impersonation={{ active: true, targetUserEmail: "a@b.com" }}
        adapter={classAdapter}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Stop Impersonating/i }));
    await waitFor(() => {
      expect(classAdapter.stops).toBe(1);
    });

    const circularMeta: Record<string, unknown> = { count: 99n };
    circularMeta.loop = circularMeta;

    const { rerender } = render(
      <AdminDashboardShell
        users={SAMPLE_USERS}
        auditLogs={[
          {
            id: 500,
            actorId: "1",
            action: "user.custom",
            targetType: "user",
            targetId: "2",
            metadata: circularMeta,
            createdAt: 946_684_800,
          },
        ]}
        diagnostics={SAMPLE_DIAGNOSTICS}
        adapter={classAdapter}
        usersTableProps={{ filterMode: "server", totalCount: 15_000 }}
        extraTabs={[
          { id: "billing", label: "Billing", content: <div>Billing Panel</div> },
        ]}
      />,
    );

    // Server badge total matches totalCount
    expect(screen.getByRole("tab", { name: /Users/i }).textContent).toContain("15000");

    // Apply user search, switch to Audit Log, verify metadata expands safely, switch back -> search preserved
    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "jane" },
    });
    fireEvent.click(screen.getByRole("tab", { name: /Audit Log/i }));
    fireEvent.click(screen.getByLabelText("Inspect metadata for audit entry 500"));
    expect(screen.getByText(/\[Circular\]/)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Diagnostics/i }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(classAdapter.refreshes).toBe(1);
    });

    fireEvent.click(screen.getByRole("tab", { name: /Users/i }));
    expect((screen.getByLabelText("Search users") as HTMLInputElement).value).toBe("jane");

    // Select extra tab, then remove it -> falls back cleanly to Users tab
    fireEvent.click(screen.getByRole("tab", { name: /Billing/i }));
    expect(screen.getByText("Billing Panel")).toBeTruthy();
    rerender(
      <AdminDashboardShell
        users={SAMPLE_USERS}
        auditLogs={[]}
        diagnostics={SAMPLE_DIAGNOSTICS}
        adapter={classAdapter}
        extraTabs={[]}
      />,
    );
    expect(
      screen.getByRole("tab", { name: /Users/i }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("reconciles clamped pagination, preserves selected filter options, honors initialQuery.pageSize, and catches rejected diagnostics refresh", async () => {
    const usersMany: AdminUser[] = Array.from({ length: 120 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      email: `u${i + 1}@acme.dev`,
      role: "user",
      plan: "free",
      banned: false,
    }));

    const { rerender } = render(
      <AdminUsersTable
        users={usersMany}
        initialQuery={{ page: 2, pageSize: 50 }}
      />,
    );
    expect(screen.getByText("Showing 51-100 of 120")).toBeTruthy();

    // Reduce list to 10 items -> page clamps to 1 and state reconciles
    rerender(
      <AdminUsersTable
        users={usersMany.slice(0, 10)}
        initialQuery={{ page: 2, pageSize: 50 }}
      />,
    );
    expect(screen.getByText("User 1")).toBeTruthy();

    // Rejected diagnostics refresh displays alert and clears loading state
    const onRefresh = vi.fn().mockRejectedValue(new Error("RPC timeout"));
    render(
      <AdminDiagnosticsGrid
        diagnostics={SAMPLE_DIAGNOSTICS}
        onRefresh={onRefresh}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("RPC timeout");
    });
  });
});
