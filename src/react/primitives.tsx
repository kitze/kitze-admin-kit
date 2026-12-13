import * as React from "react";

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export interface AdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dismissible?: boolean;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const openDialogStack: string[] = [];

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

export function AdminDialog({
  open,
  onOpenChange,
  dismissible = true,
  title,
  description,
  children,
  className,
}: AdminDialogProps): React.ReactElement | null {
  const titleId = React.useId();
  const dialogId = React.useId();
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  React.useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocused =
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    openDialogStack.push(dialogId);

    const panel = panelRef.current;
    if (panel) {
      const focusables = panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      const firstFocusable = focusables[0];
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        panel.focus();
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const isTopmost =
        openDialogStack[openDialogStack.length - 1] === dialogId;
      if (!isTopmost) {
        return;
      }

      if (event.key === "Escape") {
        if (dismissible) {
          event.stopPropagation();
          onOpenChangeRef.current(false);
        }
        return;
      }

      if (event.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) {
          event.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !panelRef.current.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const idx = openDialogStack.lastIndexOf(dialogId);
      if (idx !== -1) {
        openDialogStack.splice(idx, 1);
      }
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open, dialogId, dismissible]);

  if (!open) {
    return null;
  }

  return (
    <div
      data-slot="admin-dialog-overlay"
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) {
          onOpenChange(false);
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-slot="admin-dialog-panel"
        className={cx(
          "relative w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl outline-none dark:border-neutral-800 dark:bg-neutral-950",
          className,
        )}
      >
        <div className="mb-4 space-y-1">
          <h3
            id={titleId}
            className="text-lg font-semibold tracking-tight text-neutral-950 dark:text-neutral-50"
          >
            {title}
          </h3>
          {description && (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {description}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
