import * as React from "react";

import {
  extractDistinctValues,
  filterAuditLogs,
  formatAdminTimestamp,
  normalizePositiveInteger,
  paginateItems,
  paginateServerItems,
  safeStringifyMetadata,
} from "../core/helpers";
import type {
  AdminAdapter,
  AdminAuditQuery,
  AuditLogEntry,
} from "../core/types";
import { ChevronDownIcon, ScrollTextIcon } from "./icons";
import { cx } from "./primitives";

export interface AdminAuditLogTableClassNames {
  root?: string;
  header?: string;
  filters?: string;
  tableWrapper?: string;
  table?: string;
  metadata?: string;
  pagination?: string;
  empty?: string;
}

export interface AdminAuditLogTableProps {
  entries: readonly AuditLogEntry[];
  adapter?: Pick<AdminAdapter, "onAuditQueryChange">;
  filterMode?: "client" | "server";
  totalCount?: number;
  pageSize?: number;
  availableActions?: readonly string[];
  title?: React.ReactNode;
  description?: React.ReactNode;
  emptyTitle?: React.ReactNode;
  emptyDescription?: React.ReactNode;
  onQueryChange?: (query: AdminAuditQuery) => void;
  className?: string;
  classNames?: AdminAuditLogTableClassNames;
}

const INPUT_CLASS =
  "h-9 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-500";

const SELECT_CLASS =
  "h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-sm text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100";

const BTN_OUTLINE =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-50 disabled:pointer-events-none disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800";

export function AdminAuditLogTable({
  entries,
  adapter,
  filterMode = "client",
  totalCount,
  pageSize = 20,
  availableActions,
  title = "Immutable Audit Log",
  description = "Administrative mutations including role changes, bans, credit grants, and impersonation sessions.",
  emptyTitle = "No audit entries found",
  emptyDescription = "Administrative actions will appear here once recorded.",
  onQueryChange,
  className,
  classNames,
}: AdminAuditLogTableProps): React.ReactElement {
  const safePageSize = normalizePositiveInteger(pageSize, 20);
  const [actionFilter, setActionFilter] = React.useState("all");
  const [actorFilter, setActorFilter] = React.useState("");
  const [targetFilter, setTargetFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [queryError, setQueryError] = React.useState<string | null>(null);
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>(
    {},
  );

  const callbacksRef = React.useRef({ adapter, onQueryChange });
  callbacksRef.current = { adapter, onQueryChange };
  const querySeqRef = React.useRef(0);

  const actionsList = React.useMemo(() => {
    const base = extractDistinctValues(
      entries.map((entry) => entry.action),
      availableActions ?? [],
    );
    if (actionFilter !== "all") {
      return extractDistinctValues([actionFilter], base);
    }
    return base;
  }, [entries, availableActions, actionFilter]);

  const filtered = React.useMemo(() => {
    if (filterMode === "server") {
      return [...entries];
    }
    return filterAuditLogs(entries, {
      action: actionFilter,
      actor: actorFilter,
      target: targetFilter,
    });
  }, [filterMode, entries, actionFilter, actorFilter, targetFilter]);

  const paginated = React.useMemo(() => {
    if (filterMode === "server") {
      return paginateServerItems(entries, totalCount, page, safePageSize);
    }
    return paginateItems(filtered, page, safePageSize);
  }, [filterMode, filtered, entries, totalCount, page, safePageSize]);

  React.useEffect(() => {
    if (page !== paginated.page) {
      setPage(paginated.page);
    }
  }, [page, paginated.page]);

  const normalizedQuery = React.useMemo<AdminAuditQuery>(
    () => ({
      action: actionFilter === "all" ? undefined : actionFilter,
      actor: actorFilter.trim() || undefined,
      target: targetFilter.trim() || undefined,
      page: paginated.page,
      pageSize: safePageSize,
    }),
    [actionFilter, actorFilter, targetFilter, paginated.page, safePageSize],
  );
  const queryKey = JSON.stringify(normalizedQuery);
  const lastEmittedQueryKeyRef = React.useRef<string>(queryKey);

  React.useEffect(() => {
    if (queryKey === lastEmittedQueryKeyRef.current) {
      return;
    }
    lastEmittedQueryKeyRef.current = queryKey;
    const seq = ++querySeqRef.current;
    setQueryError(null);
    const { adapter: currentAdapter, onQueryChange: currentOnQueryChange } =
      callbacksRef.current;
    try {
      currentOnQueryChange?.(normalizedQuery);
    } catch {
      // Ignore consumer sync callback error during notification
    }
    if (currentAdapter?.onAuditQueryChange) {
      Promise.resolve()
        .then(() => currentAdapter.onAuditQueryChange?.(normalizedQuery))
        .catch((err) => {
          if (querySeqRef.current === seq) {
            setQueryError(
              err instanceof Error
                ? err.message
                : "Could not load audit logs. Please try again.",
            );
          }
        });
    }
  }, [queryKey, normalizedQuery]);

  const hasFilters =
    actionFilter !== "all" ||
    Boolean(actorFilter.trim()) ||
    Boolean(targetFilter.trim());

  const toggleExpand = (id: string | number) => {
    const key = String(id);
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      data-slot="admin-audit-log-table"
      className={cx(
        "rounded-2xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-neutral-950",
        className,
        classNames?.root,
      )}
    >
      <div
        className={cx(
          "space-y-4 border-b border-neutral-200 p-5 dark:border-neutral-800",
          classNames?.header,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ScrollTextIcon className="text-neutral-700 dark:text-neutral-300" />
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
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setActionFilter("all");
                setActorFilter("");
                setTargetFilter("");
                setPage(1);
              }}
              className={BTN_OUTLINE}
            >
              Reset filters
            </button>
          )}
        </div>

        <div
          data-slot="admin-audit-filters"
          className={cx("grid gap-2.5 sm:grid-cols-3", classNames?.filters)}
        >
          <select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All actions</option>
            {actionsList.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <input
            type="search"
            aria-label="Filter by actor"
            value={actorFilter}
            onChange={(e) => {
              setActorFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by actor..."
            className={INPUT_CLASS}
          />

          <input
            type="search"
            aria-label="Filter by target"
            value={targetFilter}
            onChange={(e) => {
              setTargetFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by target (e.g. user:42)..."
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="p-5">
        {queryError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {queryError}
          </div>
        )}
        {paginated.items.length === 0 ? (
          <div
            data-slot="admin-audit-empty"
            className={cx(
              "rounded-xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700",
              classNames?.empty,
            )}
          >
            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              {emptyTitle}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {emptyDescription}
            </p>
          </div>
        ) : (
          <div
            className={cx(
              "overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800",
              classNames?.tableWrapper,
            )}
          >
            <table
              className={cx("w-full text-left text-sm", classNames?.table)}
            >
              <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Reason / Details</th>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Metadata
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {paginated.items.map((log) => {
                  const key = String(log.id);
                  const isExpanded = Boolean(expandedIds[key]);
                  const hasMetadata =
                    Boolean(log.metadata && Object.keys(log.metadata).length > 0) ||
                    Boolean(log.ipAddress);

                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        data-slot="admin-audit-row"
                        className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-neutral-800 dark:text-neutral-200">
                          {log.actorLabel ?? log.actorEmail ?? `admin#${log.actorId}`}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-neutral-800 dark:text-neutral-200">
                          <span>
                            {log.targetType}:{log.targetId}
                          </span>
                          {log.targetLabel && (
                            <span className="ml-1.5 font-sans text-neutral-500">
                              ({log.targetLabel})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-neutral-600 dark:text-neutral-400">
                          {log.reason ?? "-"}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                          {formatAdminTimestamp(log.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {hasMetadata ? (
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-label={`Inspect metadata for audit entry ${log.id}`}
                              onClick={() => toggleExpand(log.id)}
                              className={BTN_OUTLINE}
                            >
                              <span>{isExpanded ? "Hide" : "JSON"}</span>
                              <ChevronDownIcon
                                className={cx(
                                  "size-3.5 transition-transform",
                                  isExpanded && "rotate-180",
                                )}
                              />
                            </button>
                          ) : (
                            <span className="text-xs text-neutral-400">-</span>
                          )}
                        </td>
                      </tr>
                      {isExpanded && hasMetadata && (
                        <tr
                          data-slot="admin-audit-metadata-row"
                          className="bg-neutral-50/80 dark:bg-neutral-900/50"
                        >
                          <td colSpan={6} className="px-4 py-3">
                            <div
                              className={cx("space-y-2", classNames?.metadata)}
                            >
                              {log.ipAddress && (
                                <div className="text-xs text-neutral-600 dark:text-neutral-400">
                                  IP Address:{" "}
                                  <code className="font-mono text-neutral-900 dark:text-neutral-100">
                                    {log.ipAddress}
                                  </code>
                                </div>
                              )}
                              <pre className="overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-950 p-3 font-mono text-xs leading-relaxed text-neutral-100 dark:border-neutral-800">
                                <code>
                                  {safeStringifyMetadata(log.metadata ?? {}, 2)}
                                </code>
                              </pre>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {paginated.totalPages > 1 && (
          <div
            data-slot="admin-audit-pagination"
            className={cx(
              "mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400",
              classNames?.pagination,
            )}
          >
            <span>
              Showing {paginated.startIndex}-{paginated.endIndex} of{" "}
              {paginated.totalItems}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!paginated.hasPrev}
                onClick={() => setPage(Math.max(1, paginated.page - 1))}
                className={BTN_OUTLINE}
              >
                Previous
              </button>
              <span>
                Page {paginated.page} of {paginated.totalPages}
              </span>
              <button
                type="button"
                disabled={!paginated.hasNext}
                onClick={() =>
                  setPage(Math.min(paginated.totalPages, paginated.page + 1))
                }
                className={BTN_OUTLINE}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
