import * as React from "react";

import { formatAdminTimestamp } from "../core/helpers";
import type { AdminAdapter, ImpersonationState } from "../core/types";
import { ShieldAlertIcon, UndoIcon } from "./icons";
import { cx } from "./primitives";

export interface ImpersonationBannerClassNames {
  root?: string;
  inner?: string;
  message?: string;
  button?: string;
  error?: string;
}

export interface ImpersonationBannerProps {
  impersonation: ImpersonationState | null | undefined;
  /** Optional target label override (falls back to `impersonation.targetUserEmail` or `targetUserName`). */
  targetLabel?: string | null;
  adapter?: Pick<AdminAdapter, "stopImpersonation">;
  /** Direct callback alternative to `adapter.stopImpersonation`. */
  onStop?: () => Promise<void> | void;
  stopLabel?: string;
  stoppingLabel?: string;
  onSuccess?: () => void;
  onError?: (error: string) => void;
  className?: string;
  classNames?: ImpersonationBannerClassNames;
}

export function ImpersonationBanner({
  impersonation,
  targetLabel,
  adapter,
  onStop,
  stopLabel = "Stop Impersonating",
  stoppingLabel = "Restoring...",
  onSuccess,
  onError,
  className,
  classNames,
}: ImpersonationBannerProps): React.ReactElement | null {
  const [stopping, setStopping] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!impersonation?.active) {
    return null;
  }

  const target =
    targetLabel ??
    impersonation.targetUserEmail ??
    impersonation.targetUserName ??
    (impersonation.targetUserId !== null &&
    impersonation.targetUserId !== undefined
      ? `user #${impersonation.targetUserId}`
      : "user");

  const adminActor =
    impersonation.originalAdminEmail ??
    impersonation.originalAdminName ??
    (impersonation.originalAdminId !== null &&
    impersonation.originalAdminId !== undefined
      ? `admin #${impersonation.originalAdminId}`
      : null);

  const canStop = Boolean(onStop || adapter?.stopImpersonation);

  const handleStop = async () => {
    if (!canStop || stopping) {
      return;
    }

    setStopping(true);
    setErrorMessage(null);

    try {
      if (onStop) {
        await onStop();
      } else {
        await adapter?.stopImpersonation?.();
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to stop impersonation.";
      setErrorMessage(message);
      onError?.(message);
      return;
    } finally {
      setStopping(false);
    }

    try {
      onSuccess?.();
    } catch {
      // Do not misreport a completed stopImpersonation operation as failed.
    }
  };

  return (
    <div
      role="status"
      data-slot="impersonation-banner"
      className={cx(
        "sticky top-0 z-50 border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-sm text-amber-950 backdrop-blur-md dark:bg-amber-500/20 dark:text-amber-100",
        className,
        classNames?.root,
      )}
    >
      <div
        className={cx(
          "mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2",
          classNames?.inner,
        )}
      >
        <div
          className={cx("flex flex-wrap items-center gap-2", classNames?.message)}
        >
          <ShieldAlertIcon className="text-amber-600 dark:text-amber-400" />
          <span>
            Impersonating <strong>{target}</strong>
            {adminActor ? ` (as admin ${adminActor})` : ""}.
            {impersonation.expiresAt
              ? ` Expires ${formatAdminTimestamp(impersonation.expiresAt)}.`
              : ""}
          </span>
        </div>

        <button
          type="button"
          data-slot="impersonation-stop-button"
          disabled={stopping || !canStop}
          title={!canStop ? "No stop impersonation handler configured" : undefined}
          onClick={() => {
            void handleStop();
          }}
          className={cx(
            "inline-flex h-7 items-center gap-1.5 rounded-md border border-amber-600/40 bg-white/85 px-2.5 text-xs font-medium text-amber-950 transition-colors hover:bg-white disabled:pointer-events-none disabled:opacity-50 dark:bg-neutral-950/80 dark:text-amber-100 dark:hover:bg-neutral-900",
            classNames?.button,
          )}
        >
          <UndoIcon className="size-3.5" />
          <span>{stopping ? stoppingLabel : stopLabel}</span>
        </button>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className={cx(
            "mx-auto mt-1 max-w-7xl text-xs text-red-700 dark:text-red-300",
            classNames?.error,
          )}
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
