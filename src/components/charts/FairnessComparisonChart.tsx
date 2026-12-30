import { formatPercent } from "../../lib/format";
import type { GroupFairnessMetric } from "../../types/api";

interface FairnessComparisonChartProps {
  groups: GroupFairnessMetric[];
  overallRecall: number;
}

export function FairnessComparisonChart({
  groups,
  overallRecall,
}: FairnessComparisonChartProps) {
  if (!groups || groups.length === 0) {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        Data metrik keadilan lintas subkelompok belum tersedia.
      </p>
    );
  }

  const refPct = Math.min(100, Math.max(0, overallRecall * 100));

  return (
    <figure className="space-y-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="text-sm font-medium text-[var(--text-primary)]">
          Apakah Recall (True Positive Rate) seimbang antar kelompok demografi?
        </span>
        <span className="font-mono-tabular">
          Garis referensi Recall keseluruhan: {formatPercent(overallRecall, 1)}
        </span>
      </figcaption>

      <div className="space-y-2.5">
        {groups.map((item) => {
          const tprPct = Math.min(100, Math.max(0, item.true_positive_rate * 100));
          const barColor = item.meets_threshold ? "var(--brand)" : "var(--risk-reject)";

          return (
            <div
              key={`${item.attribute}-${item.group_label}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              <div className="sm:col-span-4 min-w-0">
                <span className="block text-sm font-medium text-[var(--text-primary)] truncate">
                  {item.attribute}: {item.group_label}
                </span>
                <span className="block text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                  Sampel: {item.sample_count} | Gap: {formatPercent(item.equal_opportunity_gap, 1)}
                </span>
              </div>

              <div className="sm:col-span-6">
                <svg
                  viewBox="0 0 300 20"
                  className="w-full h-5 block"
                  role="img"
                  aria-label={`${item.attribute} ${item.group_label}: TPR ${formatPercent(item.true_positive_rate, 1)}`}
                >
                  <rect x="0" y="4" width="300" height="12" rx="3" fill="var(--bg-subtle)" />
                  <rect
                    x="0"
                    y="4"
                    width={(tprPct / 100) * 300}
                    height="12"
                    rx="3"
                    fill={barColor}
                  />
                  <line
                    x1={(refPct / 100) * 300}
                    y1="0"
                    x2={(refPct / 100) * 300}
                    y2="20"
                    stroke="var(--text-primary)"
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  />
                </svg>
              </div>

              <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    item.meets_threshold
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--risk-reject)]"
                  }`}
                >
                  {formatPercent(item.true_positive_rate, 1)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
