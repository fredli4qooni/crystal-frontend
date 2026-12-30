import { IconAlert, IconBlock, IconCheck, IconShield } from "../icons/CrystalIcons";

type Tone = "approve" | "review" | "reject" | "neutral" | "brand";

interface StatusBadgeProps {
  value: string;
  label?: string;
}

function resolveTone(value: string): { tone: Tone; text: string } {
  const norm = value.toUpperCase();
  switch (norm) {
    case "APPROVE":
      return { tone: "approve", text: "APPROVE" };
    case "MANUAL_REVIEW":
      return { tone: "review", text: "MANUAL_REVIEW" };
    case "REJECT":
      return { tone: "reject", text: "REJECT" };
    case "APPROVED":
      return { tone: "approve", text: "Banding Disetujui" };
    case "REJECTED":
      return { tone: "reject", text: "Banding Ditolak" };
    case "PENDING":
      return { tone: "review", text: "Menunggu Tinjauan" };
    case "NORMAL":
      return { tone: "approve", text: "NORMAL" };
    case "WARNING":
    case "MEDIUM":
      return { tone: "review", text: norm === "WARNING" ? "WARNING" : "SEDANG" };
    case "CRITICAL":
    case "HIGH":
      return { tone: "reject", text: norm === "CRITICAL" ? "CRITICAL" : "TINGGI" };
    case "LOW":
      return { tone: "approve", text: "RENDAH" };
    case "PASS":
    case "PASSED":
    case "OK":
    case "SERVING":
    case "COMPLETED":
    case "CLOSED":
      return { tone: "approve", text: norm };
    case "BLOCK":
    case "BLOCKED":
    case "FAILED":
    case "OPEN":
    case "UNAVAILABLE":
      return { tone: "reject", text: norm };
    case "HALF_OPEN":
    case "RUNNING":
    case "QUEUED":
      return { tone: "review", text: norm };
    default:
      return { tone: "neutral", text: value };
  }
}

export function StatusBadge({ value, label }: StatusBadgeProps) {
  const resolved = resolveTone(value);
  const display = label ?? resolved.text;

  const toneStyles: Record<Tone, string> = {
    approve: "bg-[var(--risk-approve-bg)] text-[var(--risk-approve)] border-[var(--risk-approve)]",
    review: "bg-[var(--risk-review-bg)] text-[var(--risk-review)] border-[var(--risk-review)]",
    reject: "bg-[var(--risk-reject-bg)] text-[var(--risk-reject)] border-[var(--risk-reject)]",
    brand: "bg-[var(--brand-tint)] text-[var(--brand)] border-[var(--brand)]",
    neutral: "bg-[var(--bg-muted-shell)] text-[var(--text-heading)] border-[var(--border-control)]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-[24px] whitespace-nowrap leading-none ${toneStyles[resolved.tone]}`}
    >
      {resolved.tone === "approve" && <IconCheck className="w-3.5 h-3.5 shrink-0" />}
      {resolved.tone === "review" && <IconAlert className="w-3.5 h-3.5 shrink-0" />}
      {resolved.tone === "reject" && <IconBlock className="w-3.5 h-3.5 shrink-0" />}
      {(resolved.tone === "brand" || resolved.tone === "neutral") && (
        <IconShield className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{display}</span>
    </span>
  );
}
