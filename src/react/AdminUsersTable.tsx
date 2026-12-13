import * as React from "react";

import {
  canManageTargetUser,
  extractDistinctValues,
  filterAdminUsers,
  formatAdminNumber,
  normalizePositiveInteger,
  paginateItems,
  paginateServerItems,
} from "../core/helpers";
import type {
  AdminAdapter,
  AdminBannedFilter,
  AdminUser,
  AdminUsersQuery,
} from "../core/types";
import { CheckCircleIcon, CloseIcon, SearchIcon } from "./icons";
import { AdminDialog, cx } from "./primitives";

export interface AdminUsersTableClassNames {
  root?: string;
  header?: string;
  filters?: string;
  tableWrapper?: string;
  table?: string;
  pagination?: string;
  empty?: string;
  error?: string;
}

export interface AdminUsersTableProps {
  users: readonly AdminUser[];
  adapter?: AdminAdapter;
  currentUserId?: string | number | null;
  /** Filter and paginate locally (`"client"`) or delegate to `adapter.onUsersQueryChange` (`"server"`). @default "client" */
  filterMode?: "client" | "server";
  initialQuery?: AdminUsersQuery;
  /** Total item count when using `filterMode="server"`. */
  totalCount?: number;
  pageSize?: number;
  searchDebounceMs?: number;
  availableRoles?: readonly string[];
  availablePlans?: readonly string[];
  /** Allow banning/impersonating other admins. @default false */
  allowAdminTargets?: boolean;
  /** Show AI Credits column. Defaults to true when any user has `aiCreditsAvailable` or `adapter.grantCredits` is provided. */
  showCreditsColumn?: boolean;
  title?: React.ReactNode;
  description?: React.ReactNode;
  emptyTitle?: React.ReactNode;
  emptyDescription?: React.ReactNode;
  onQueryChange?: (query: AdminUsersQuery) => void;
  onActionSuccess?: (action: string, user: AdminUser) => void;
  onActionError?: (action: string, error: string) => void;
  className?: string;
  classNames?: AdminUsersTableClassNames;
}

const INPUT_CLASS =
  "h-9 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-500";

const SELECT_CLASS =
  "h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-sm text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100";

const BTN_OUTLINE =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-50 disabled:pointer-events-none disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800";

const BTN_PRIMARY =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 disabled:pointer-events-none disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200";

const BTN_DESTRUCTIVE =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:pointer-events-none disabled:opacity-50";

export function AdminUsersTable({
  users,
  adapter,
  currentUserId = null,
  filterMode = "client",
  initialQuery,
  totalCount,
  pageSize: pageSizeProp,
  searchDebounceMs = 250,
  availableRoles,
  availablePlans,
  allowAdminTargets = false,
  showCreditsColumn,
  title = "Users",
  description = "Manage roles, plans, suspensions, and impersonation sessions.",
  emptyTitle = "No users matched your filters",
  emptyDescription = "Try adjusting your search or clearing the active filters.",
  onQueryChange,
  onActionSuccess,
  onActionError,
  className,
  classNames,
}: AdminUsersTableProps): React.ReactElement {
  const idPrefix = React.useId();
  const pageSize = normalizePositiveInteger(
    pageSizeProp ?? initialQuery?.pageSize,
    20,
  );
  const [search, setSearch] = React.useState(initialQuery?.search ?? "");
  const [roleFilter, setRoleFilter] = React.useState(initialQuery?.role ?? "all");
  const [planFilter, setPlanFilter] = React.useState(initialQuery?.plan ?? "all");
  const [bannedFilter, setBannedFilter] = React.useState<AdminBannedFilter>(
    initialQuery?.banned ?? "all",
  );
  const [page, setPage] = React.useState(() =>
    normalizePositiveInteger(initialQuery?.page, 1),
  );
  const [queryError, setQueryError] = React.useState<string | null>(null);

  // Dialog states
  const [editUser, setEditUser] = React.useState<AdminUser | null>(null);
  const [editRole, setEditRole] = React.useState("user");
  const [editPlan, setEditPlan] = React.useState("free");
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const editSessionRef = React.useRef(0);

  const [creditUser, setCreditUser] = React.useState<AdminUser | null>(null);
  const [creditAmount, setCreditAmount] = React.useState("500");
  const [creditReason, setCreditReason] = React.useState("admin_bonus");
  const [grantingCredits, setGrantingCredits] = React.useState(false);
  const [creditError, setCreditError] = React.useState<string | null>(null);
  const creditSessionRef = React.useRef(0);

  const [banUser, setBanUser] = React.useState<AdminUser | null>(null);
  const [banReason, setBanReason] = React.useState("");
  const [banDays, setBanDays] = React.useState("");
  const [banning, setBanning] = React.useState(false);
  const [banError, setBanError] = React.useState<string | null>(null);
  const banSessionRef = React.useRef(0);

  const [unbanUser, setUnbanUser] = React.useState<AdminUser | null>(null);
  const [unbanning, setUnbanning] = React.useState(false);
  const [unbanError, setUnbanError] = React.useState<string | null>(null);
  const unbanSessionRef = React.useRef(0);

  const [impersonateUser, setImpersonateUser] =
    React.useState<AdminUser | null>(null);
  const [impersonating, setImpersonating] = React.useState(false);
  const [impersonateError, setImpersonateError] = React.useState<string | null>(
    null,
  );
  const impersonateSessionRef = React.useRef(0);

  const callbacksRef = React.useRef({ adapter, onQueryChange });
  callbacksRef.current = { adapter, onQueryChange };
  const querySeqRef = React.useRef(0);

  const baseRoleOptions = React.useMemo(
    () =>
      extractDistinctValues(
        users.map((u) => u.role),
        availableRoles ?? ["user", "admin"],
      ),
    [users, availableRoles],
  );

  const basePlanOptions = React.useMemo(
    () =>
      extractDistinctValues(
        users.map((u) => u.plan),
        availablePlans ?? ["free", "pro", "lifetime"],
      ),
    [users, availablePlans],
  );

  const filterRoleOptions = React.useMemo(
    () =>
      roleFilter !== "all"
        ? extractDistinctValues([roleFilter], baseRoleOptions)
        : baseRoleOptions,
    [baseRoleOptions, roleFilter],
  );

  const filterPlanOptions = React.useMemo(
    () =>
      planFilter !== "all"
        ? extractDistinctValues([planFilter], basePlanOptions)
        : basePlanOptions,
    [basePlanOptions, planFilter],
  );

  const editRoleOptions = React.useMemo(
    () =>
      editUser
        ? extractDistinctValues([editUser.role], baseRoleOptions)
        : baseRoleOptions,
    [baseRoleOptions, editUser],
  );

  const editPlanOptions = React.useMemo(
    () =>
      editUser
        ? extractDistinctValues([editUser.plan], basePlanOptions)
        : basePlanOptions,
    [basePlanOptions, editUser],
  );

  const hasCreditsColumn =
    showCreditsColumn ??
    (Boolean(adapter?.grantCredits) ||
      users.some((u) => typeof u.aiCreditsAvailable === "number"));

  const filteredUsers = React.useMemo(() => {
    if (filterMode === "server") {
      return [...users];
    }
    return filterAdminUsers(users, {
      search,
      role: roleFilter,
      plan: planFilter,
      banned: bannedFilter,
    });
  }, [filterMode, users, search, roleFilter, planFilter, bannedFilter]);

  const paginated = React.useMemo(() => {
    if (filterMode === "server") {
      return paginateServerItems(users, totalCount, page, pageSize);
    }
    return paginateItems(filteredUsers, page, pageSize);
  }, [filterMode, filteredUsers, users, totalCount, page, pageSize]);

  React.useEffect(() => {
    if (page !== paginated.page) {
      setPage(paginated.page);
    }
  }, [page, paginated.page]);

  const normalizedQuery = React.useMemo<AdminUsersQuery>(
    () => ({
      search: search.trim() || undefined,
      role: roleFilter === "all" ? undefined : roleFilter,
      plan: planFilter === "all" ? undefined : planFilter,
      banned: bannedFilter,
      page: paginated.page,
      pageSize,
    }),
    [search, roleFilter, planFilter, bannedFilter, paginated.page, pageSize],
  );
  const queryKey = JSON.stringify(normalizedQuery);
  const lastEmittedQueryKeyRef = React.useRef<string>(queryKey);

  React.useEffect(() => {
    if (queryKey === lastEmittedQueryKeyRef.current) {
      return;
    }

    const dispatch = () => {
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
      if (currentAdapter?.onUsersQueryChange) {
        Promise.resolve()
          .then(() => currentAdapter.onUsersQueryChange?.(normalizedQuery))
          .catch((err) => {
            if (querySeqRef.current === seq) {
              setQueryError(
                err instanceof Error
                  ? err.message
                  : "Could not load users. Please try again.",
              );
            }
          });
      }
    };

    if (searchDebounceMs <= 0) {
      dispatch();
      return;
    }

    const timer = window.setTimeout(dispatch, searchDebounceMs);
    return () => window.clearTimeout(timer);
  }, [queryKey, normalizedQuery, searchDebounceMs]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    roleFilter !== "all" ||
    planFilter !== "all" ||
    bannedFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setPlanFilter("all");
    setBannedFilter("all");
    setPage(1);
  };

  const openEditDialog = (row: AdminUser) => {
    editSessionRef.current += 1;
    setEditError(null);
    setEditUser(row);
    setEditRole(row.role);
    setEditPlan(row.plan);
  };

  const closeEditDialog = () => {
    if (savingEdit) {
      return;
    }
    editSessionRef.current += 1;
    setEditError(null);
    setEditUser(null);
  };

  const openCreditDialog = (row: AdminUser) => {
    creditSessionRef.current += 1;
    setCreditError(null);
    setCreditUser(row);
    setCreditAmount("500");
    setCreditReason("admin_bonus");
  };

  const closeCreditDialog = () => {
    if (grantingCredits) {
      return;
    }
    creditSessionRef.current += 1;
    setCreditError(null);
    setCreditUser(null);
  };

  const openBanDialog = (row: AdminUser) => {
    banSessionRef.current += 1;
    setBanError(null);
    setBanUser(row);
    setBanReason("");
    setBanDays("");
  };

  const closeBanDialog = () => {
    if (banning) {
      return;
    }
    banSessionRef.current += 1;
    setBanError(null);
    setBanUser(null);
  };

  const openUnbanDialog = (row: AdminUser) => {
    unbanSessionRef.current += 1;
    setUnbanError(null);
    setUnbanUser(row);
  };

  const closeUnbanDialog = () => {
    if (unbanning) {
      return;
    }
    unbanSessionRef.current += 1;
    setUnbanError(null);
    setUnbanUser(null);
  };

  const openImpersonateDialog = (row: AdminUser) => {
    impersonateSessionRef.current += 1;
    setImpersonateError(null);
    setImpersonateUser(row);
  };

  const closeImpersonateDialog = () => {
    if (impersonating) {
      return;
    }
    impersonateSessionRef.current += 1;
    setImpersonateError(null);
    setImpersonateUser(null);
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editUser || !adapter?.updateUser || savingEdit) {
      return;
    }

    const latestRow = users.find((u) => String(u.id) === String(editUser.id));
    if (!latestRow) {
      setEditError(
        "This user is no longer in the current list. Close and reopen to refresh.",
      );
      return;
    }
    if (latestRow.role !== editUser.role || latestRow.plan !== editUser.plan) {
      setEditError(
        "This user's role or plan changed while the dialog was open. Reopen to edit the latest values.",
      );
      return;
    }

    const sessionId = editSessionRef.current;
    const targetUser = editUser;
    setSavingEdit(true);
    setEditError(null);
    try {
      await adapter.updateUser({
        userId: targetUser.id,
        role: editRole,
        plan: editPlan,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not update user.";
      if (editSessionRef.current === sessionId) {
        setEditError(message);
      }
      onActionError?.("updateUser", message);
      return;
    } finally {
      setSavingEdit(false);
    }

    if (editSessionRef.current === sessionId) {
      setEditUser(null);
      setEditError(null);
    }
    try {
      onActionSuccess?.("updateUser", targetUser);
    } catch {
      // Do not misreport a completed mutation as failed.
    }
  };

  const handleGrantCredits = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!creditUser || !adapter?.grantCredits || grantingCredits) {
      return;
    }
    const trimmedAmount = creditAmount.trim();
    const parsed = trimmedAmount === "" ? Number.NaN : Number(trimmedAmount);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 1_000_000) {
      setCreditError("Enter a whole number between 1 and 1,000,000.");
      return;
    }
    const sessionId = creditSessionRef.current;
    const targetUser = creditUser;
    setGrantingCredits(true);
    setCreditError(null);
    try {
      await adapter.grantCredits({
        userId: targetUser.id,
        amount: parsed,
        reason: creditReason.trim() || "admin_bonus",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to grant credits.";
      if (creditSessionRef.current === sessionId) {
        setCreditError(message);
      }
      onActionError?.("grantCredits", message);
      return;
    } finally {
      setGrantingCredits(false);
    }

    if (creditSessionRef.current === sessionId) {
      setCreditUser(null);
      setCreditAmount("500");
      setCreditReason("admin_bonus");
      setCreditError(null);
    }
    try {
      onActionSuccess?.("grantCredits", targetUser);
    } catch {
      // Do not misreport a completed mutation as failed.
    }
  };

  const handleBanSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!banUser || !banReason.trim() || !adapter?.banUser || banning) {
      return;
    }
    const trimmedDays = banDays.trim();
    const parsedDays = trimmedDays === "" ? null : Number(trimmedDays);
    if (
      parsedDays !== null &&
      (!Number.isSafeInteger(parsedDays) || parsedDays < 1 || parsedDays > 3650)
    ) {
      setBanError("Enter a whole number between 1 and 3,650.");
      return;
    }
    const sessionId = banSessionRef.current;
    const targetUser = banUser;
    setBanning(true);
    setBanError(null);
    try {
      await adapter.banUser({
        userId: targetUser.id,
        reason: banReason.trim(),
        expiresInDays: parsedDays,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to ban user.";
      if (banSessionRef.current === sessionId) {
        setBanError(message);
      }
      onActionError?.("banUser", message);
      return;
    } finally {
      setBanning(false);
    }

    if (banSessionRef.current === sessionId) {
      setBanUser(null);
      setBanReason("");
      setBanDays("");
      setBanError(null);
    }
    try {
      onActionSuccess?.("banUser", targetUser);
    } catch {
      // Do not misreport a completed mutation as failed.
    }
  };

  const handleConfirmUnban = async () => {
    if (!unbanUser || !adapter?.unbanUser || unbanning) {
      return;
    }
    const sessionId = unbanSessionRef.current;
    const targetUser = unbanUser;
    setUnbanning(true);
    setUnbanError(null);
    try {
      await adapter.unbanUser({ userId: targetUser.id });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to unban user.";
      if (unbanSessionRef.current === sessionId) {
        setUnbanError(message);
      }
      onActionError?.("unbanUser", message);
      return;
    } finally {
      setUnbanning(false);
    }

    if (unbanSessionRef.current === sessionId) {
      setUnbanUser(null);
      setUnbanError(null);
    }
    try {
      onActionSuccess?.("unbanUser", targetUser);
    } catch {
      // Do not misreport a completed mutation as failed.
    }
  };

  const handleConfirmImpersonate = async () => {
    if (!impersonateUser || !adapter?.impersonateUser || impersonating) {
      return;
    }
    const sessionId = impersonateSessionRef.current;
    const targetUser = impersonateUser;
    setImpersonating(true);
    setImpersonateError(null);
    try {
      await adapter.impersonateUser({ userId: targetUser.id });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not start impersonation session.";
      if (impersonateSessionRef.current === sessionId) {
        setImpersonateError(message);
      }
      onActionError?.("impersonateUser", message);
      return;
    } finally {
      setImpersonating(false);
    }

    if (impersonateSessionRef.current === sessionId) {
      setImpersonateUser(null);
      setImpersonateError(null);
    }
    try {
      onActionSuccess?.("impersonateUser", targetUser);
    } catch {
      // Do not misreport a completed mutation as failed.
    }
  };

  return (
    <section
      data-slot="admin-users-table"
      className={cx(
        "rounded-2xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-neutral-950",
        className,
        classNames?.root,
      )}
    >
      <div
        className={cx(
          "flex flex-col gap-4 border-b border-neutral-200 p-5 dark:border-neutral-800",
          classNames?.header,
        )}
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-semibold text-neutral-950 dark:text-neutral-50">
              {title} ({paginated.totalItems})
            </h3>
            {description && (
              <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                {description}
              </p>
            )}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className={BTN_OUTLINE}
            >
              Reset filters
            </button>
          )}
        </div>

        <div
          data-slot="admin-users-filters"
          className={cx(
            "grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4",
            classNames?.filters,
          )}
        >
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400" />
            <input
              type="search"
              aria-label="Search users"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, username..."
              className={cx(INPUT_CLASS, "pl-9 pr-8")}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear user search"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <CloseIcon className="size-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All roles</option>
            {filterRoleOptions.map((role) => (
              <option key={role} value={role}>
                Role: {role}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by plan"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All plans</option>
            {filterPlanOptions.map((plan) => (
              <option key={plan} value={plan}>
                Plan: {plan}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={bannedFilter}
            onChange={(e) => {
              setBannedFilter(e.target.value as AdminBannedFilter);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All statuses</option>
            <option value="active">Active only</option>
            <option value="banned">Banned only</option>
          </select>
        </div>
      </div>

      <div className="p-5">
        {queryError && (
          <div
            role="alert"
            className={cx(
              "mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300",
              classNames?.error,
            )}
          >
            {queryError}
          </div>
        )}

        {paginated.items.length === 0 ? (
          <div
            data-slot="admin-users-empty"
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
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {hasCreditsColumn && (
                    <th className="px-4 py-3 font-semibold">Credits</th>
                  )}
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {paginated.items.map((row) => {
                  const isSelf =
                    currentUserId !== null &&
                    currentUserId !== undefined &&
                    String(row.id) === String(currentUserId);
                  const isAdminRow = row.role.toLowerCase() === "admin";
                  const canBanOrImpersonate = canManageTargetUser(
                    row,
                    currentUserId,
                    { allowAdminTargets },
                  );

                  return (
                    <tr
                      key={row.id}
                      data-slot="admin-user-row"
                      data-user-id={String(row.id)}
                      className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-neutral-950 dark:text-neutral-50">
                          {row.name}
                          {isSelf && (
                            <span className="ml-1.5 text-xs text-neutral-500">
                              (you)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-neutral-600 dark:text-neutral-400">
                          {row.email}
                        </div>
                        {row.username && (
                          <div className="font-mono text-[11px] text-neutral-500">
                            @{row.username}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={cx(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
                            isAdminRow
                              ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950"
                              : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
                          )}
                        >
                          {row.role}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={cx(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
                            row.plan.toLowerCase() === "free"
                              ? "border border-neutral-300 text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                          )}
                        >
                          {row.plan}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {row.banned ? (
                            <span
                              title={row.banReason ?? undefined}
                              className="inline-flex rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300"
                            >
                              Banned
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              Active
                            </span>
                          )}
                          {row.emailVerified !== undefined &&
                            (row.emailVerified ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2 py-0.5 text-[11px] text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
                                <CheckCircleIcon className="size-3 text-emerald-500" />
                                Verified
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                Unverified
                              </span>
                            ))}
                        </div>
                      </td>

                      {hasCreditsColumn && (
                        <td className="px-4 py-3 font-mono text-xs text-neutral-800 dark:text-neutral-200">
                          {typeof row.aiCreditsAvailable === "number"
                            ? formatAdminNumber(row.aiCreditsAvailable)
                            : "-"}
                        </td>
                      )}

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {adapter?.updateUser && (
                            <button
                              type="button"
                              aria-label={`Edit ${row.email}`}
                              onClick={() => openEditDialog(row)}
                              className={BTN_OUTLINE}
                            >
                              Edit
                            </button>
                          )}
                          {adapter?.grantCredits && (
                            <button
                              type="button"
                              aria-label={`Grant credits to ${row.email}`}
                              onClick={() => openCreditDialog(row)}
                              className={BTN_OUTLINE}
                            >
                              Credits
                            </button>
                          )}
                          {canBanOrImpersonate && adapter?.impersonateUser && (
                            <button
                              type="button"
                              aria-label={`Impersonate ${row.email}`}
                              onClick={() => openImpersonateDialog(row)}
                              className={BTN_OUTLINE}
                            >
                              Impersonate
                            </button>
                          )}
                          {canBanOrImpersonate &&
                            (row.banned
                              ? adapter?.unbanUser && (
                                  <button
                                    type="button"
                                    aria-label={`Unban ${row.email}`}
                                    onClick={() => openUnbanDialog(row)}
                                    className={BTN_OUTLINE}
                                  >
                                    Unban
                                  </button>
                                )
                              : adapter?.banUser && (
                                  <button
                                    type="button"
                                    aria-label={`Ban ${row.email}`}
                                    onClick={() => openBanDialog(row)}
                                    className="inline-flex h-8 items-center justify-center rounded-lg border border-red-300 bg-white px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-neutral-900 dark:text-red-300 dark:hover:bg-red-950/50"
                                  >
                                    Ban
                                  </button>
                                ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {paginated.totalPages > 1 && (
          <div
            data-slot="admin-users-pagination"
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

      {/* Edit Role / Plan Dialog */}
      <AdminDialog
        open={Boolean(editUser)}
        dismissible={!savingEdit}
        onOpenChange={(open) => {
          if (!open) {
            closeEditDialog();
          }
        }}
        title="Edit user role & plan"
        description={
          editUser ? `Update access for ${editUser.email}.` : undefined
        }
      >
        <form
          onSubmit={(e) => {
            void handleSaveEdit(e);
          }}
          className="space-y-4"
        >
          {editError && (
            <div
              role="alert"
              className={cx(
                "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300",
                classNames?.error,
              )}
            >
              {editError}
            </div>
          )}
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-edit-role`}
              className="block text-sm font-medium text-neutral-900 dark:text-neutral-100"
            >
              Role
            </label>
            <select
              id={`${idPrefix}-edit-role`}
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className={cx(SELECT_CLASS, "w-full")}
            >
              {editRoleOptions.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-edit-plan`}
              className="block text-sm font-medium text-neutral-900 dark:text-neutral-100"
            >
              Plan
            </label>
            <select
              id={`${idPrefix}-edit-plan`}
              value={editPlan}
              onChange={(e) => setEditPlan(e.target.value)}
              className={cx(SELECT_CLASS, "w-full")}
            >
              {editPlanOptions.map((plan) => (
                <option key={plan} value={plan}>
                  {plan}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={savingEdit}
              onClick={closeEditDialog}
              className={BTN_OUTLINE}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingEdit} className={BTN_PRIMARY}>
              {savingEdit ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </AdminDialog>

      {/* Grant Credits Dialog */}
      <AdminDialog
        open={Boolean(creditUser)}
        dismissible={!grantingCredits}
        onOpenChange={(open) => {
          if (!open) {
            closeCreditDialog();
          }
        }}
        title="Grant credits"
        description={
          creditUser
            ? `Add credits to ${creditUser.email}.`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            void handleGrantCredits(e);
          }}
          className="space-y-4"
        >
          {creditError && (
            <div
              role="alert"
              className={cx(
                "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300",
                classNames?.error,
              )}
            >
              {creditError}
            </div>
          )}
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-grant-credit-amount`}
              className="block text-sm font-medium text-neutral-900 dark:text-neutral-100"
            >
              Credit amount
            </label>
            <input
              id={`${idPrefix}-grant-credit-amount`}
              type="number"
              min={1}
              max={1_000_000}
              required
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-grant-credit-reason`}
              className="block text-sm font-medium text-neutral-900 dark:text-neutral-100"
            >
              Reason (audit note)
            </label>
            <input
              id={`${idPrefix}-grant-credit-reason`}
              maxLength={120}
              value={creditReason}
              onChange={(e) => setCreditReason(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={grantingCredits}
              onClick={closeCreditDialog}
              className={BTN_OUTLINE}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={grantingCredits}
              className={BTN_PRIMARY}
            >
              {grantingCredits ? "Granting..." : "Grant Credits"}
            </button>
          </div>
        </form>
      </AdminDialog>

      {/* Ban User Dialog */}
      <AdminDialog
        open={Boolean(banUser)}
        dismissible={!banning}
        onOpenChange={(open) => {
          if (!open) {
            closeBanDialog();
          }
        }}
        title="Ban user account"
        description={
          banUser
            ? `Suspend ${banUser.email} from signing in or using workspace endpoints.`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            void handleBanSubmit(e);
          }}
          className="space-y-4"
        >
          {banError && (
            <div
              role="alert"
              className={cx(
                "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300",
                classNames?.error,
              )}
            >
              {banError}
            </div>
          )}
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-ban-reason`}
              className="block text-sm font-medium text-neutral-900 dark:text-neutral-100"
            >
              Reason
            </label>
            <textarea
              id={`${idPrefix}-ban-reason`}
              required
              rows={3}
              maxLength={300}
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Explain why this account is being suspended..."
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-ban-days`}
              className="block text-sm font-medium text-neutral-900 dark:text-neutral-100"
            >
              Expires in days (optional, leave blank for permanent)
            </label>
            <input
              id={`${idPrefix}-ban-days`}
              type="number"
              min={1}
              max={3650}
              value={banDays}
              onChange={(e) => setBanDays(e.target.value)}
              placeholder="e.g. 7"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={banning}
              onClick={closeBanDialog}
              className={BTN_OUTLINE}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={banning || !banReason.trim()}
              className={BTN_DESTRUCTIVE}
            >
              {banning ? "Banning..." : "Confirm Ban"}
            </button>
          </div>
        </form>
      </AdminDialog>

      {/* Unban Confirm Dialog */}
      <AdminDialog
        open={Boolean(unbanUser)}
        dismissible={!unbanning}
        onOpenChange={(open) => {
          if (!open) {
            closeUnbanDialog();
          }
        }}
        title="Unban this user?"
        description={
          unbanUser
            ? `Restore full account access for ${unbanUser.email}.`
            : undefined
        }
      >
        <div className="space-y-4">
          {unbanError && (
            <div
              role="alert"
              className={cx(
                "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300",
                classNames?.error,
              )}
            >
              {unbanError}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={unbanning}
              onClick={closeUnbanDialog}
              className={BTN_OUTLINE}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={unbanning}
              onClick={() => {
                void handleConfirmUnban();
              }}
              className={BTN_PRIMARY}
            >
              {unbanning ? "Restoring..." : "Unban User"}
            </button>
          </div>
        </div>
      </AdminDialog>

      {/* Impersonate Confirm Dialog */}
      <AdminDialog
        open={Boolean(impersonateUser)}
        dismissible={!impersonating}
        onOpenChange={(open) => {
          if (!open) {
            closeImpersonateDialog();
          }
        }}
        title="Impersonate user session?"
        description={
          impersonateUser
            ? `You will be logged in as ${impersonateUser.email}. A sticky banner will stay at the top so you can return to your admin account at any time.`
            : undefined
        }
      >
        <div className="space-y-4">
          {impersonateError && (
            <div
              role="alert"
              className={cx(
                "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300",
                classNames?.error,
              )}
            >
              {impersonateError}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={impersonating}
              onClick={closeImpersonateDialog}
              className={BTN_OUTLINE}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={impersonating}
              onClick={() => {
                void handleConfirmImpersonate();
              }}
              className={BTN_PRIMARY}
            >
              {impersonating ? "Starting..." : "Start Impersonating"}
            </button>
          </div>
        </div>
      </AdminDialog>
    </section>
  );
}
