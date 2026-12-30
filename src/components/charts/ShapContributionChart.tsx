import type { ShapExplanation } from "../../types/api";

interface ShapContributionChartProps {
  explanations: ShapExplanation[];
}

export function ShapContributionChart({ explanations }: ShapContributionChartProps) {
  if (!explanations || explanations.length === 0) {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        Penjelasan kontribusi fitur SHAP tidak tersedia untuk keputusan ini.
      </p>
    );
  }

  const maxAbs = Math.max(
    ...explanations.map((item) => Math.abs(item.impact_value)),
    0.001,
  );

  return (
    <figure className="space-y-4">
      <figcaption className="text-sm font-medium text-[var(--text-primary)]">
        Top-{explanations.length} faktor utama yang menggeser skor risiko gagal bayar
        <span className="block text-xs font-normal text-[var(--text-secondary)] mt-0.5">
          Kiri (hijau) menurunkan risiko; kanan (merah) menaikkan risiko.
        </span>
      </figcaption>

      <div className="space-y-3.5">
        {explanations.map((item, idx) => {
          const isIncrease = item.direction === "INCREASE_RISK";
          const ratio = Math.min(1, Math.abs(item.impact_value) / maxAbs);
          const halfWidthPct = ratio * 48;
          const signed = `${item.impact_value >= 0 ? "+" : ""}${item.impact_value.toFixed(4)}`;
          return (
            <div
              key={`${item.feature_name}-${idx}`}
              className="p-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {idx + 1}. {item.label_id}
                </span>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    isIncrease ? "text-[var(--risk-reject)]" : "text-[var(--risk-approve)]"
                  }`}
                >
                  {isIncrease ? "Menaikkan Risiko" : "Menurunkan Risiko"} ({signed})
                </span>
              </div>

              <svg
                viewBox="0 0 400 18"
                className="w-full h-[18px] block"
                role="img"
                aria-label={`${item.label_id}: ${isIncrease ? "menaikkan" : "menurunkan"} risiko sebesar ${signed}`}
              >
                <rect x="0" y="3" width="400" height="12" rx="3" fill="var(--bg-subtle)" />
                <line
                  x1="200"
                  y1="0"
                  x2="200"
                  y2="18"
                  stroke="var(--border-control)"
                  strokeWidth="1.5"
                />
                {isIncrease ? (
                  <rect
                    x="200"
                    y="3"
                    width={(halfWidthPct / 100) * 400}
                    height="12"
                    rx="2"
                    fill="var(--risk-reject)"
                  />
                ) : (
                  <rect
                    x={200 - (halfWidthPct / 100) * 400}
                    y="3"
                    width={(halfWidthPct / 100) * 400}
                    height="12"
                    rx="2"
                    fill="var(--risk-approve)"
                  />
                )}
              </svg>

              <p className="text-xs text-[var(--text-secondary)]">{item.explanation_id}</p>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
