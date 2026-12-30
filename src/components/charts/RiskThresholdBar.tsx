import { formatPercent } from "../../lib/format";

interface RiskThresholdBarProps {
  probability: number;
  approveThreshold: number;
  rejectThreshold: number;
}

export function RiskThresholdBar({
  probability,
  approveThreshold,
  rejectThreshold,
}: RiskThresholdBarProps) {
  const clampedProb = Math.min(1, Math.max(0, probability));
  const clampedApprove = Math.min(1, Math.max(0, approveThreshold));
  const clampedReject = Math.min(1, Math.max(clampedApprove, rejectThreshold));

  const approvePct = clampedApprove * 100;
  const reviewPct = (clampedReject - clampedApprove) * 100;
  const rejectPct = (1 - clampedReject) * 100;
  const markerPct = clampedProb * 100;

  return (
    <figure className="space-y-2.5" aria-label="Posisi probabilitas terhadap ambang risiko">
      <div className="relative pt-6 pb-1">
        <div
          className="absolute top-0 -translate-x-1/2 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
          style={{ left: `clamp(24px, ${markerPct}%, calc(100% - 24px))` }}
        >
          {formatPercent(clampedProb, 1)}
        </div>
        <div className="relative h-5 w-full flex rounded-[6px] overflow-hidden border border-[var(--border-control)]">
          <div
            style={{ width: `${approvePct}%`, backgroundColor: "var(--risk-approve)" }}
            title={`APPROVE (< ${formatPercent(clampedApprove, 0)})`}
          />
          <div
            style={{ width: `${reviewPct}%`, backgroundColor: "var(--risk-review)" }}
            title={`MANUAL_REVIEW (${formatPercent(clampedApprove, 0)} sampai ${formatPercent(clampedReject, 0)})`}
          />
          <div
            style={{ width: `${rejectPct}%`, backgroundColor: "var(--risk-reject)" }}
            title={`REJECT (>= ${formatPercent(clampedReject, 0)})`}
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute top-[20px] h-7 w-[3px] -translate-x-1/2 bg-[var(--text-primary)] border border-[var(--bg-surface)]"
          style={{ left: `${markerPct}%` }}
        />
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="font-mono-tabular">
          APPROVE: &lt; {formatPercent(clampedApprove, 0)}
        </span>
        <span className="font-mono-tabular">
          MANUAL_REVIEW: {formatPercent(clampedApprove, 0)} sampai{" "}
          {formatPercent(clampedReject, 0)}
        </span>
        <span className="font-mono-tabular">
          REJECT: &gt;= {formatPercent(clampedReject, 0)}
        </span>
      </figcaption>
    </figure>
  );
}
