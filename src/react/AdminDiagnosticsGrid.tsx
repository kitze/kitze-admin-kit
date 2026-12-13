import * as React from "react";

import {
  groupDiagnosticsByCategory,
  resolveDiagnosticStatus,
} from "../core/helpers";
import type { DiagnosticItem, DiagnosticStatus } from "../core/types";
import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  RefreshIcon,
  XCircleIcon,
} from "./icons";
import { cx } from "./primitives";

export interface AdminDiagnosticsGridClassNames {
  root?: string;
  header?: string;
  group?: string;
  grid?: string;
  card?: string;
}

export interface AdminDiagnosticsGridProps {
  diagnostics: readonly DiagnosticItem[];
  title?: React.ReactNode;
  description?: React.ReactNode;
  onRefresh?: () => Promise<void> | void;
  className?: string;
  classNames?: AdminDiagnosticsGridClassNames;
}

function statusBadgeMeta(status: DiagnosticStatus): {
  label: string;
  className: string;
  icon: React.ReactElement;
} {
  switch (status) {
    case "ok":
      return {
        label: "Configured",
        className:
          "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
        icon: <CheckCircleIcon className="text-emerald-500" />,
      };
    case "error":
      return {
        label: "Error",
        className: "bg-red-500/15 text-red-700 dark:text-red-300",
        icon: <XCircleIcon className="text-red-500" />,
      };
    case "warning":
      return {
        label: "Warning",
        className: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
        icon: <AlertTriangleIcon className="text-amber-500" />,
      };
    case "unconfigured":
      return {
        label: "Not Configured",
        className: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
        icon: <AlertTriangleIcon className="text-amber-500" />,
      };
  }
}

export function AdminDiagnosticsGrid({
  diagnostics,
  title = "System & Environment Diagnostics",
  description = "Redacted runtime readiness checklist verifying environment variables and integrations without exposing raw secrets.",
  onRefresh,
  className,
  classNames,
}: AdminDiagnosticsGridProps): React.ReactElement {
  const [filter, setFilter] = React.useState<"all" | "configured" | "attention">(
    "all",
  );
  const [refreshing, setRefreshing] = React.useState(false);
  const [refreshError, setRefreshError] = React.useState<string | null>(null);

  const configuredCount = diagnostics.filter((d) => d.configured).length;

  const visibleItems = React.useMemo(() => {
    if (filter === "configured") {
      return diagnostics.filter(
        (item) => resolveDiagnosticStatus(item) === "ok",
      );
    }
    if (filter === "attention") {
      return diagnostics.filter(
        (item) => resolveDiagnosticStatus(item) !== "ok",
      );
    }
    return diagnostics;
  }, [diagnostics, filter]);

  const groups = React.useMemo(
    () => groupDiagnosticsByCategory(visibleItems),
    [visibleItems],
  );

  const handleRefresh = async () => {
    if (!onRefresh || refreshing) {
      return;
    }
    setRefreshing(true);
    setRefreshError(null);
    try {
      await onRefresh();
    } catch (err) {
      setRefreshError(
        err instanceof Error ? err.message : "Failed to refresh diagnostics.",
      );
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section
      data-slot="admin-diagnostics-grid"
      className={cx(
        "rounded-2xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-neutral-950",
        className,
        classNames?.root,
      )}
    >
      <div
        className={cx(
          "flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 p-5 dark:border-neutral-800",
          classNames?.header,
        )}
      >
        <div>
          <div className="flex items-center gap-2">
            <ActivityIcon className="text-neutral-700 dark:text-neutral-300" />
            <h3 className="text-base font-semibold text-neutral-950 dark:text-neutral-50">
              {title}
            </h3>
          </div>
          {description && (
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              {description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-slot="admin-diagnostics-summary"
            className={cx(
              "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
              configuredCount === diagnostics.length
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
            )}
          >
            {configuredCount} / {diagnostics.length} configured
          </span>

          <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 text-xs dark:border-neutral-800">
            {(
              [
                ["all", "All"],
                ["configured", "Healthy"],
                ["attention", "Attention"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cx(
                  "rounded-md px-2.5 py-1 font-medium transition-colors",
                  filter === key
                    ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950"
                    : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {onRefresh && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                void handleRefresh();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              <RefreshIcon
                className={cx("size-3.5", refreshing && "animate-spin")}
              />
              <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-6 p-5">
        {refreshError && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {refreshError}
          </div>
        )}
        {groups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
            No diagnostics match the selected filter.
          </div>
        ) : (
          groups.map((group) => (
            <div
              key={group.category}
              data-slot="admin-diagnostics-group"
              className={cx("space-y-2.5", classNames?.group)}
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
                  {group.category}
                </h4>
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  {group.configuredCount}/{group.totalCount}
                </span>
              </div>

              <div
                className={cx(
                  "grid gap-3 md:grid-cols-2",
                  classNames?.grid,
                )}
              >
                {group.items.map((check) => {
                  const status = resolveDiagnosticStatus(check);
                  const badge = statusBadgeMeta(status);
                  return (
                    <div
                      key={check.id ?? `${group.category}-${check.name}`}
                      data-slot="admin-diagnostic-card"
                      data-status={status}
                      className={cx(
                        "flex flex-col justify-between gap-2 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800",
                        classNames?.card,
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-neutral-950 dark:text-neutral-50">
                          {badge.icon}
                          <span className="truncate">{check.name}</span>
                        </div>
                        <span
                          className={cx(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                            badge.className,
                          )}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="space-y-1 pl-6">
                        <p className="font-mono text-xs break-words text-neutral-600 dark:text-neutral-400">
                          {check.detail}
                        </p>
                        {(check.value || typeof check.latencyMs === "number") && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                            {check.value && (
                              <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono dark:bg-neutral-900">
                                {check.value}
                              </code>
                            )}
                            {typeof check.latencyMs === "number" && (
                              <span className="font-mono">
                                {check.latencyMs}ms
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
