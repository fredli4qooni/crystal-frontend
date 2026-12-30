import type {
  Appeal,
  AuditLog,
  AuthUser,
  BatchScoreRequest,
  BatchScoreResponse,
  CanaryConfig,
  CreditApplication,
  DriftAnalysisPayload,
  DriftSnapshot,
  FairnessAuditResponse,
  LoginResponse,
  ModelCardResponse,
  OverviewResponse,
  PromoteResponse,
  RetrainStatusResponse,
  RetrainTriggerResponse,
  RollbackResponse,
  ScoreRequest,
  ScoreResponse,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const TOKEN_STORAGE_KEY = "crystal_token";

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi browser.
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
  skipAuthRedirect?: boolean;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const token = opts.token !== undefined ? opts.token : getStoredToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      0,
      "Tidak dapat terhubung ke API gateway. Periksa apakah layanan crystal-gateway sedang aktif.",
    );
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const obj = payload as { error?: string; message?: string } | null;
    const message =
      obj?.message ||
      obj?.error ||
      `Permintaan gagal dengan kode status ${response.status}.`;
    if (response.status === 401 && !opts.skipAuthRedirect && onUnauthorized) {
      onUnauthorized();
    }
    throw new ApiError(response.status, message, payload);
  }

  return payload as T;
}

export const api = {
  login(email: string, password: string) {
    return request<LoginResponse>("/api/v1/auth/login", {
      method: "POST",
      body: { email, password },
      skipAuthRedirect: true,
    });
  },
  me(token?: string | null) {
    return request<AuthUser>("/api/v1/auth/me", {
      token,
      skipAuthRedirect: true,
    });
  },
  overview(signal?: AbortSignal) {
    return request<OverviewResponse>("/api/v1/overview", { signal });
  },
  modelCard(modelVersion?: string, signal?: AbortSignal) {
    const query = modelVersion
      ? `?model_version=${encodeURIComponent(modelVersion)}`
      : "";
    return request<ModelCardResponse>(`/api/v1/models/card${query}`, { signal });
  },
  fairness(modelVersion?: string, signal?: AbortSignal) {
    const query = modelVersion
      ? `?model_version=${encodeURIComponent(modelVersion)}`
      : "";
    return request<FairnessAuditResponse>(`/api/v1/fairness${query}`, { signal });
  },
  score(payload: ScoreRequest) {
    return request<ScoreResponse>("/api/v1/score", {
      method: "POST",
      body: payload,
    });
  },
  batchScore(payload: BatchScoreRequest) {
    return request<BatchScoreResponse>("/api/v1/score/batch", {
      method: "POST",
      body: payload,
    });
  },
  listApplications(limit = 20, signal?: AbortSignal) {
    return request<{ items: CreditApplication[] }>(
      `/api/v1/applications?limit=${limit}`,
      { signal },
    );
  },
  listAppeals(status?: string, limit = 50, signal?: AbortSignal) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (status && status !== "ALL") {
      params.set("status", status);
    }
    return request<{ items: Appeal[] }>(`/api/v1/appeals?${params.toString()}`, {
      signal,
    });
  },
  createAppeal(applicationId: string, applicantReason: string) {
    return request<Appeal>("/api/v1/appeals", {
      method: "POST",
      body: {
        application_id: applicationId,
        applicant_reason: applicantReason,
      },
    });
  },
  decideAppeal(
    appealId: string,
    decision: "APPROVED" | "REJECTED",
    reviewerNote: string,
  ) {
    return request<Appeal>(`/api/v1/appeals/${encodeURIComponent(appealId)}/decide`, {
      method: "PATCH",
      body: { decision, reviewer_note: reviewerNote },
    });
  },
  listDriftSnapshots(signal?: AbortSignal) {
    return request<{ items: DriftSnapshot[] }>("/api/v1/mlops/drift", { signal });
  },
  simulateDrift(scenario: string, delayedLabelDefaultRate?: number) {
    return request<DriftAnalysisPayload>("/api/v1/mlops/drift/simulate", {
      method: "POST",
      body: {
        scenario,
        delayed_label_default_rate: delayedLabelDefaultRate ?? 0,
      },
    });
  },
  triggerRetrain(architecture: string, scenario: string, reason: string) {
    return request<RetrainTriggerResponse>("/api/v1/mlops/retrain", {
      method: "POST",
      body: { architecture, scenario, reason },
    });
  },
  getRetrainStatus(jobId: string, signal?: AbortSignal) {
    return request<RetrainStatusResponse>(
      `/api/v1/mlops/retrain/${encodeURIComponent(jobId)}`,
      { signal },
    );
  },
  updateCanary(canaryPercent: number) {
    return request<CanaryConfig>("/api/v1/mlops/canary", {
      method: "PUT",
      body: { canary_percent: canaryPercent },
    });
  },
  promoteModel(
    targetVersion: string,
    forceOverride = false,
    overrideReason = "",
  ) {
    return request<PromoteResponse>("/api/v1/mlops/promote", {
      method: "POST",
      body: {
        target_version: targetVersion,
        force_override: forceOverride,
        override_reason: overrideReason,
      },
    });
  },
  rollbackModel(targetVersion = "", reason = "") {
    return request<RollbackResponse>("/api/v1/mlops/rollback", {
      method: "POST",
      body: { target_version: targetVersion, reason },
    });
  },
  listAuditLogs(limit = 30, signal?: AbortSignal) {
    return request<{ items: AuditLog[] }>(`/api/v1/audit-logs?limit=${limit}`, {
      signal,
    });
  },
};
