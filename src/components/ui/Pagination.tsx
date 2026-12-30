import { useId } from "react";
import { IconChevronLeft, IconChevronRight } from "../icons/CrystalIcons";

interface PaginationProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  pageSizeOptions?: number[];
  itemLabel?: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

function buildPageList(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) {
    pages.push("ellipsis");
  }
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < total - 1) {
    pages.push("ellipsis");
  }
  pages.push(total);
  return pages;
}

export function Pagination({
  totalItems,
  currentPage,
  pageSize,
  pageSizeOptions = [5, 10, 25],
  itemLabel = "data",
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const selectId = useId();
  if (totalItems === 0) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, safePage * pageSize);
  const pageItems = buildPageList(safePage, totalPages);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-4 sm:px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-deep)]/60">
      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
        <span className="font-mono-tabular">
          Menampilkan <span className="text-[var(--text-heading)]">{startIndex}-{endIndex}</span>{" "}
          dari <span className="text-[var(--text-heading)]">{totalItems}</span> {itemLabel}
        </span>

        <div className="flex items-center gap-2">
          <label htmlFor={selectId} className="whitespace-nowrap">
            Per halaman:
          </label>
          <select
            id={selectId}
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="min-h-[44px] px-2.5 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-heading)] text-xs font-mono-tabular"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <nav
        aria-label={`Paginasi ${itemLabel}`}
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Halaman sebelumnya"
          className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-xs font-normal text-[var(--text-heading)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
        >
          <IconChevronLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Sebelumnya</span>
        </button>

        {pageItems.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              aria-hidden="true"
              className="inline-flex items-center justify-center min-w-[28px] min-h-[44px] text-xs text-[var(--text-secondary)]"
            >
              ...
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === safePage ? "page" : undefined}
              aria-label={`Halaman ${entry}`}
              className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-2 rounded-[8px] text-xs font-mono-tabular border transition-colors ${
                entry === safePage
                  ? "bg-[var(--bg-deep)] text-[var(--text-heading)] border-[var(--brand)] font-medium"
                  : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-control)]"
              }`}
            >
              {entry}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Halaman berikutnya"
          className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-xs font-normal text-[var(--text-heading)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <IconChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </nav>
    </div>
  );
}
