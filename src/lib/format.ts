import type { UserRole } from "../types/api";

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatDecimal(value: number | null | undefined, digits = 4): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return value.toFixed(digits);
}

export function formatMs(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${value.toFixed(digits)} ms`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return new Intl.NumberFormat("id-ID").format(value);
}

export function formatCurrencyNT(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `NT$ ${new Intl.NumberFormat("id-ID").format(Math.round(value))}`;
}

export function formatDateTimeID(iso: string | null | undefined): string {
  if (!iso) {
    return "-";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date) + " WIB";
}

export function formatShortId(id: string | null | undefined, length = 8): string {
  if (!id) {
    return "-";
  }
  return id.length > length ? id.slice(0, length) : id;
}

export function formatRoleLabel(role: UserRole | string): string {
  switch (role) {
    case "frontliner":
      return "Frontliner";
    case "reviewer":
      return "Credit Reviewer";
    case "admin":
      return "Admin MLOps";
    default:
      return role;
  }
}

export function formatTierLabel(tier: string): string {
  switch (tier) {
    case "APPROVE":
      return "APPROVE";
    case "MANUAL_REVIEW":
      return "MANUAL_REVIEW";
    case "REJECT":
      return "REJECT";
    default:
      return tier || "-";
  }
}

export function formatAppealStatusLabel(status: string): string {
  switch (status) {
    case "PENDING":
      return "Menunggu Tinjauan";
    case "APPROVED":
      return "Banding Disetujui";
    case "REJECTED":
      return "Banding Ditolak";
    default:
      return status;
  }
}

export function formatActionLabel(action: string): string {
  switch (action) {
    case "AUTH_LOGIN":
      return "Login Akun";
    case "CREDIT_SCORED":
      return "Penilaian Kredit";
    case "CREDIT_BATCH_SCORED":
      return "Batch Benchmark";
    case "APPEAL_SUBMITTED":
      return "Keberatan Diajukan";
    case "APPEAL_DECIDED":
      return "Keberatan Diputus";
    case "DRIFT_ANALYZED":
      return "Analisis Drift PSI";
    case "RETRAIN_TRIGGERED":
      return "Retraining Dimulai";
    case "CANARY_UPDATED":
      return "Trafik Canary Diubah";
    case "MODEL_PROMOTED":
      return "Model Dipromosikan";
    case "MODEL_PROMOTE_BLOCKED":
      return "Promosi Diblokir Gate";
    case "MODEL_ROLLED_BACK":
      return "Rollback Model";
    default:
      return action;
  }
}

export function getInitials(name: string | null | undefined): string {
  if (!name) {
    return "CR";
  }
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return "CR";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
