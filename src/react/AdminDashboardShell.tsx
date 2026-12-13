import * as React from "react";

import { formatAdminNumber } from "../core/helpers";
import type {
  AdminAdapter,
  AdminUser,
  AuditLogEntry,
  DiagnosticItem,
  ImpersonationState,
} from "../core/types";
import {
  AdminAuditLogTable,
  type AdminAuditLogTableProps,
} from "./AdminAuditLogTable";
import {
  AdminDiagnosticsGrid,
  type AdminDiagnosticsGridProps,
} from "./AdminDiagnosticsGrid";
import {
  AdminUsersTable,
  type AdminUsersTableProps,
} from "./AdminUsersTable";
import { ImpersonationBanner } from "./ImpersonationBanner";
import { ActivityIcon, ScrollTextIcon, UsersIcon } from "./icons";
import { cx } from "./primitives";

export type AdminTabId = "users" | "audit" | "diagnostics";

export interface AdminStatCard {
  id?: string;
  label: string;
  value: string | number;
  icon?: React.ReactNode;
}

export interface AdminExtraTab {
  id: string;
  label: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  content: React.ReactNode;
}

export interface AdminDashboardShellProps {
  users: readonly AdminUser[];
  auditLogs: readonly AuditLogEntry[];
  diagnostics: readonly DiagnosticItem[];
  adapter?: AdminAdapter;
  currentUserId?: string | number | null;
  impersonation?: ImpersonationState | null;
  title?: React.ReactNode;
  description?: React.ReactNode;
  headerActions?: React.ReactNode;
  stats?: readonly AdminStatCard[];
  activeTab?: string;
  defaultTab?: AdminTabId;
  onTabChange?: (tab: string) => void;
  extraTabs?: readonly AdminExtraTab[];
  usersTableProps?: Partial<Omit<AdminUsersTableProps, "users" | "adapter">>;
  auditLogProps?: Partial<
    Omit<AdminAuditLogTableProps, "entries" | "adapter">
  >;
  diagnosticsProps?: Partial<
    Omit<AdminDiagnosticsGridProps, "diagnostics">
  >;
  className?: string;
}

export function AdminDashboardShell({
  users,
  auditLogs,
  diagnostics,
  adapter,
  currentUserId,
  impersonation,
  title = "Admin Control Center",
  description = "Manage users, entitlements, impersonation, audit trails, and runtime configuration.",
  headerActions,
  stats,
  activeTab: controlledTab,
  defaultTab = "users",
  onTabChange,
  extraTabs = [],
  usersTableProps,
  auditLogProps,
  diagnosticsProps,
  className,
}: AdminDashboardShellProps): React.ReactElement {
  const [uncontrolledTab, setUncontrolledTab] =
    React.useState<string>(defaultTab);
  const currentTab = controlledTab ?? uncontrolledTab;

  const setTab = (next: string) => {
    if (controlledTab === undefined) {
      setUncontrolledTab(next);
    }
    onTabChange?.(next);
  };

  const tabs: Array<{
    id: string;
    label: string;
    badge?: React.ReactNode;
    icon?: React.ReactNode;
  }> = [
    {
      id: "users",
      label: "Users",
      badge:
        usersTableProps?.filterMode === "server"
          ? (usersTableProps.totalCount ?? users.length)
          : users.length,
      icon: <UsersIcon className="size-3.5" />,
    },
    {
      id: "audit",
      label: "Audit Log",
      badge:
        auditLogProps?.filterMode === "server"
          ? (auditLogProps.totalCount ?? auditLogs.length)
          : auditLogs.length,
      icon: <ScrollTextIcon className="size-3.5" />,
    },
    {
      id: "diagnostics",
      label: "Diagnostics",
      badge: `${diagnostics.filter((d) => d.configured).length}/${diagnostics.length}`,
      icon: <ActivityIcon className="size-3.5" />,
    },
    ...extraTabs.map((t) => ({
      id: t.id,
      label: t.label,
      badge: t.badge,
      icon: t.icon,
    })),
  ];

  const isValidTab = tabs.some((t) => t.id === currentTab);
  const effectiveTab = isValidTab ? currentTab : "users";

  React.useEffect(() => {
    if (!isValidTab && controlledTab === undefined) {
      setUncontrolledTab("users");
      onTabChange?.("users");
    }
  }, [isValidTab, controlledTab, onTabChange]);

  const handleRefreshDiagnostics = React.useMemo(
    () =>
      adapter?.refreshDiagnostics
        ? () => adapter.refreshDiagnostics?.()
        : undefined,
    [adapter],
  );

  return (
    <div
      data-slot="admin-dashboard-shell"
      className={cx("space-y-6", className)}
    >
      {impersonation?.active && (
        <ImpersonationBanner impersonation={impersonation} adapter={adapter} />
      )}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-neutral-50">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {description}
            </p>
          )}
        </div>
        {headerActions && (
          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
          </div>
        )}
      </div>

      {stats && stats.length > 0 && (
        <div
          data-slot="admin-stats-grid"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          {stats.map((stat) => (
            <div
              key={stat.id ?? stat.label}
              className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-neutral-950"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                <span>{stat.label}</span>
                {stat.icon}
              </div>
              <div className="mt-2 text-2xl font-bold text-neutral-950 dark:text-neutral-50">
                {typeof stat.value === "number"
                  ? formatAdminNumber(stat.value)
                  : stat.value}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Admin sections"
          data-slot="admin-tabs-list"
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-neutral-200 bg-neutral-100/80 p-1 dark:border-neutral-800 dark:bg-neutral-900/80"
        >
          {tabs.map((tab) => {
            const selected = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-slot="admin-tab-trigger"
                data-tab={tab.id}
                onClick={() => setTab(tab.id)}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  selected
                    ? "bg-white text-neutral-950 shadow-xs dark:bg-neutral-950 dark:text-neutral-50"
                    : "text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100",
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="rounded-full bg-neutral-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          data-slot="admin-tab-panel"
          data-tab="users"
          hidden={effectiveTab !== "users"}
        >
          <AdminUsersTable
            users={users}
            adapter={adapter}
            currentUserId={currentUserId}
            {...usersTableProps}
          />
        </div>

        <div
          role="tabpanel"
          data-slot="admin-tab-panel"
          data-tab="audit"
          hidden={effectiveTab !== "audit"}
        >
          <AdminAuditLogTable
            entries={auditLogs}
            adapter={adapter}
            {...auditLogProps}
          />
        </div>

        <div
          role="tabpanel"
          data-slot="admin-tab-panel"
          data-tab="diagnostics"
          hidden={effectiveTab !== "diagnostics"}
        >
          <AdminDiagnosticsGrid
            diagnostics={diagnostics}
            onRefresh={handleRefreshDiagnostics}
            {...diagnosticsProps}
          />
        </div>

        {extraTabs.map((tab) => (
          <div
            key={tab.id}
            role="tabpanel"
            data-slot="admin-tab-panel"
            data-tab={tab.id}
            hidden={effectiveTab !== tab.id}
          >
            {tab.content}
          </div>
        ))}
      </div>
    </div>
  );
}
