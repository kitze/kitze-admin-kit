# @kitze/admin-kit

Framework-agnostic React 19 SaaS admin UI kit with zero runtime dependencies. Includes a users management table, sticky impersonation banner, filterable immutable audit log with expandable JSON metadata, runtime environment diagnostics grid, and a tabbed dashboard shell.

## Features

- **Zero runtime dependencies:** Self-contained accessible modals, inline icons, dark-mode Tailwind classes, and `className` / `classNames` slot overrides.
- **Adapter-driven:** Drop straight into Next.js (Server Actions / tRPC / REST), TanStack Start, or Laravel (PHP, Go, Rust) + Inertia.js using `AdminAdapter`.
- **Users Management (`AdminUsersTable`):** Search, role/plan/banned filters, client or server pagination, role & plan editing, optional credits granting, ban/unban dialogs, and safe impersonation guards (blocks self and admin targets by default).
- **Sticky Impersonation Banner (`ImpersonationBanner`):** Displays the impersonated user, original administrator, optional expiry, and a one-click restore session button.
- **Immutable Audit Log (`AdminAuditLogTable`):** Action, actor, and target filtering plus expandable JSON metadata inspection.
- **Runtime Diagnostics (`AdminDiagnosticsGrid`):** Categorized readiness checklist cards showing redacted values, latencies, and healthy/attention filters without leaking secrets.

## Install

```bash
pnpm add @kitze/admin-kit
```

Peer dependencies: `react >= 19`, `react-dom >= 19`.

## Quick Start

### Next.js App Router (REST / Server Actions)

```tsx
"use client";

import { useRouter } from "next/navigation";
import {
  AdminDashboardShell,
  type AdminAdapter,
  type AdminUser,
  type AuditLogEntry,
  type DiagnosticItem,
  type ImpersonationState,
} from "@kitze/admin-kit";

export function AdminConsole({
  users,
  auditLogs,
  diagnostics,
  currentUserId,
  impersonation,
}: {
  users: AdminUser[];
  auditLogs: AuditLogEntry[];
  diagnostics: DiagnosticItem[];
  currentUserId: string;
  impersonation: ImpersonationState;
}) {
  const router = useRouter();

  const adapter: AdminAdapter = {
    async updateUser({ userId, role, plan }) {
      await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, plan }),
      });
      router.refresh();
    },
    async banUser({ userId, reason, expiresInDays }) {
      await fetch(`/api/admin/users/${userId}/ban`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, expiresInDays }),
      });
      router.refresh();
    },
    async unbanUser({ userId }) {
      await fetch(`/api/admin/users/${userId}/unban`, { method: "POST" });
      router.refresh();
    },
    async impersonateUser({ userId }) {
      await fetch(`/api/admin/users/${userId}/impersonate`, { method: "POST" });
      router.push("/app");
    },
    async stopImpersonation() {
      await fetch("/api/admin/impersonate/stop", { method: "POST" });
      router.refresh();
    },
  };

  return (
    <AdminDashboardShell
      users={users}
      auditLogs={auditLogs}
      diagnostics={diagnostics}
      currentUserId={currentUserId}
      impersonation={impersonation}
      adapter={adapter}
      stats={[
        { label: "Total Users", value: users.length },
        { label: "Banned", value: users.filter((u) => u.banned).length },
      ]}
    />
  );
}
```

### TanStack Start

```tsx
import { useRouter } from "@tanstack/react-router";
import { AdminUsersTable, type AdminAdapter, type AdminUser } from "@kitze/admin-kit";

export function UsersAdminView({ users }: { users: AdminUser[] }) {
  const router = useRouter();

  const adapter: AdminAdapter = {
    async updateUser(input) {
      await fetch(`/api/admin/users/${input.userId}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
      await router.invalidate();
    },
  };

  return <AdminUsersTable users={users} adapter={adapter} />;
}
```

### Laravel (Go / Rust / PHP) + Inertia.js

```tsx
import { router } from "@inertiajs/react";
import {
  AdminDashboardShell,
  ImpersonationBanner,
  type AdminAdapter,
  type AdminUser,
  type AuditLogEntry,
  type DiagnosticItem,
  type ImpersonationState,
} from "@kitze/admin-kit";

export function GlobalImpersonationBar({
  impersonation,
}: {
  impersonation: ImpersonationState;
}) {
  return (
    <ImpersonationBanner
      impersonation={impersonation}
      onStop={() =>
        new Promise<void>((resolve, reject) => {
          router.post("/admin/impersonate/stop", {}, {
            onSuccess: () => resolve(),
            onError: () => reject(new Error("Failed to stop impersonation.")),
          });
        })
      }
    />
  );
}

export default function AdminPage(props: {
  users: AdminUser[];
  auditLogs: AuditLogEntry[];
  diagnostics: DiagnosticItem[];
  currentUserId: number;
}) {
  const adapter: AdminAdapter = {
    updateUser: ({ userId, role, plan }) =>
      new Promise((resolve, reject) => {
        router.patch(`/admin/users/${userId}`, { role, plan }, {
          preserveScroll: true,
          onSuccess: () => resolve(),
          onError: () => reject(new Error("Could not update user.")),
        });
      }),
    banUser: ({ userId, reason, expiresInDays }) =>
      new Promise((resolve, reject) => {
        router.post(`/admin/users/${userId}/ban`, { reason, expiresInDays }, {
          preserveScroll: true,
          onSuccess: () => resolve(),
          onError: () => reject(new Error("Failed to ban user.")),
        });
      }),
    unbanUser: ({ userId }) =>
      new Promise((resolve, reject) => {
        router.post(`/admin/users/${userId}/unban`, {}, {
          preserveScroll: true,
          onSuccess: () => resolve(),
          onError: () => reject(new Error("Failed to unban user.")),
        });
      }),
    impersonateUser: ({ userId }) =>
      new Promise((resolve, reject) => {
        router.post(`/admin/users/${userId}/impersonate`, {}, {
          onSuccess: () => resolve(),
          onError: () => reject(new Error("Could not start impersonation.")),
        });
      }),
  };

  return (
    <AdminDashboardShell
      users={props.users}
      auditLogs={props.auditLogs}
      diagnostics={props.diagnostics}
      currentUserId={props.currentUserId}
      adapter={adapter}
    />
  );
}
```

## API Reference

### Components (`@kitze/admin-kit` / `@kitze/admin-kit/react`)

| Export | Description |
| --- | --- |
| `AdminUsersTable` | Searchable, filterable, paginated admin users table with modals for role/plan edit, optional credits grant, ban/unban, and impersonation. |
| `ImpersonationBanner` | Sticky top banner showing active impersonation target, original admin, optional expiry, and stop action. |
| `AdminAuditLogTable` | Immutable audit log table with action/actor/target filters, pagination, and expandable JSON metadata viewer. |
| `AdminDiagnosticsGrid` | Categorized runtime readiness cards with redacted details, latency badges, health filters, and refresh hook. |
| `AdminDashboardShell` | Composed admin control center combining `ImpersonationBanner`, summary stats, and tabs for Users, Audit Log, Diagnostics, and custom `extraTabs`. |

### Pure Core Utilities (`@kitze/admin-kit/core`, RSC/Node safe)

| Export | Description |
| --- | --- |
| `filterAdminUsers` / `filterAuditLogs` | Pure filtering helpers for users and audit trails. |
| `paginateItems` | Safe page-clamped slice pagination helper. |
| `groupDiagnosticsByCategory` | Groups diagnostic checks by category with configured counts. |
| `formatAdminTimestamp` | Formats Unix seconds, milliseconds, or ISO timestamps cleanly. |
| `redactDiagnosticValue` | Redacts sensitive environment values before rendering. |
| `canManageTargetUser` | Enforces self-protection and admin-target guardrails. |

## License

MIT. See [LICENSE](LICENSE).
