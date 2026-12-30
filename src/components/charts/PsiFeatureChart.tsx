import { formatDecimal } from "../../lib/format";
import type { FeatureDrift } from "../../types/api";
import { StatusBadge } from "../ui/StatusBadge";

interface PsiFeatureChartProps {
  features: FeatureDrift[];
}

export function PsiFeatureChart({ features }: PsiFeatureChartProps) {
  if (!features || features.length === 0) {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        Belum ada detail PSI per fitur pada snapshot ini.
      </p>
    );
  }

  const sorted = [...features].sort((a, b) => b.psi - a.psi).slice(0, 12);
  const maxPsi = Math.max(0.35, ...sorted.map((item) => item.psi));

  const warningX = (0.1 / maxPsi) * 100;
  const criticalX = (0.25 / maxPsi) * 100;

  return (
    <figure className="space-y-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="text-sm font-medium text-[var(--text-primary)]">
          Fitur dengan pergeseran distribusi terbesar (Population Stability Index)
        </span>
        <span className="font-mono-tabular">
          Ambang Waspada: 0.10 | Ambang Kritis: 0.25
        </span>
      </figcaption>

      <div className="space-y-2.5">
        {sorted.map((item) => {
          const widthPct = Math.min(100, (item.psi / maxPsi) * 100);
          const barColor =
            item.status === "CRITICAL"
              ? "var(--risk-reject)"
              : item.status === "WARNING"
                ? "var(--risk-review)"
                : "var(--brand)";

          return (
            <div
              key={item.feature_name}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              <div className="sm:col-span-4 min-w-0">
                <span className="block text-sm font-medium text-[var(--text-primary)] truncate">
                  {item.label_id || item.feature_name}
                </span>
                <span className="block text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                  Baseline {formatDecimal(item.baseline_mean, 1)} | Kini{" "}
                  {formatDecimal(item.current_mean, 1)}
                </span>
              </div>

              <div className="sm:col-span-5">
                <svg
                  viewBox="0 0 300 20"
                  className="w-full h-5 block"
                  role="img"
                  aria-label={`${item.label_id || item.feature_name}: PSI ${formatDecimal(item.psi, 4)} status ${item.status}`}
                >
                  <rect x="0" y="4" width="300" height="12" rx="3" fill="var(--bg-subtle)" />
                  <rect
                    x="0"
                    y="4"
                    width={(widthPct / 100) * 300}
                    height="12"
                    rx="3"
                    fill={barColor}
                  />
                  <line
                    x1={(warningX / 100) * 300}
                    y1="0"
                    x2={(warningX / 100) * 300}
                    y2="20"
                    stroke="var(--risk-review)"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                  <line
                    x1={(criticalX / 100) * 300}
                    y1="0"
                    x2={(criticalX / 100) * 300}
                    y2="20"
                    stroke="var(--risk-reject)"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                </svg>
              </div>

              <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2">
                <span className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                  {formatDecimal(item.psi, 4)}
                </span>
                <StatusBadge value={item.status} />
              </div>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
