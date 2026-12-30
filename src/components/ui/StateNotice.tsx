import type { ReactNode } from "react";
import { IconAlert, IconBlock, IconRefresh, IconShield } from "../icons/CrystalIcons";

type NoticeVariant = "loading" | "empty" | "error" | "forbidden";

interface StateNoticeProps {
  variant: NoticeVariant;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

export function StateNotice({
  variant,
  title,
  description,
  actionLabel,
  onAction,
  children,
}: StateNoticeProps) {
  const role = variant === "error" ? "alert" : "status";
  const borderClass =
    variant === "error" || variant === "forbidden"
      ? "border-[var(--risk-reject)] bg-[var(--risk-reject-bg)]"
      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]";
  const iconColor =
    variant === "error" || variant === "forbidden"
      ? "text-[var(--risk-reject)]"
      : variant === "loading"
        ? "text-[var(--brand)]"
        : "text-[var(--text-secondary)]";

  return (
    <div
      role={role}
      aria-live={variant === "loading" ? "polite" : undefined}
      className={`border rounded-[8px] p-6 ${borderClass}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className={`shrink-0 mt-0.5 ${iconColor}`}>
          {variant === "loading" && (
            <span
              aria-hidden="true"
              className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
            />
          )}
          {variant === "empty" && <IconShield className="w-5 h-5" />}
          {variant === "error" && <IconAlert className="w-5 h-5" />}
          {variant === "forbidden" && <IconBlock className="w-5 h-5" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="text-[var(--text-primary)] font-semibold">{title}</h3>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">{description}</p>
          {(actionLabel && onAction) || children ? (
            <div className="pt-3 flex flex-wrap gap-3">
              {actionLabel && onAction && (
                <button type="button" onClick={onAction} className="btn-secondary text-sm">
                  {variant === "error" && <IconRefresh className="w-4 h-4" />}
                  <span>{actionLabel}</span>
                </button>
              )}
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
