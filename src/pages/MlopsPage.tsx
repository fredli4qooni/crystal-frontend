import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PsiFeatureChart } from "../components/charts/PsiFeatureChart";
import { IconAlert, IconCheck, IconRefresh } from "../components/icons/CrystalIcons";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import { Pagination } from "../components/ui/Pagination";
import { StateNotice } from "../components/ui/StateNotice";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  formatActionLabel,
  formatDateTimeID,
  formatDecimal,
  formatPercent,
  formatRoleLabel,
  formatShortId,
} from "../lib/format";
import type {
  AuditLog,
  CanaryConfig,
  DriftSnapshot,
  ModelSummaryItem,
  PromoteResponse,
  RetrainStatusResponse,
} from "../types/api";

export function MlopsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";
  const isAuthorized = user?.role === "admin" || user?.role === "reviewer";

  const [snapshots, setSnapshots] = useState<DriftSnapshot[]>([]);
  const [canaryCfg, setCanaryCfg] = useState<CanaryConfig | null>(null);
  const [models, setModels] = useState<ModelSummaryItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Drift simulation
  const [scenario, setScenario] = useState("data_drift");
  const [delayedRate, setDelayedRate] = useState("0.38");
  const [simBusy, setSimBusy] = useState(false);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);

  // Retrain
  const [retrainArch, setRetrainArch] = useState("lightgbm");
  const [retrainScenario, setRetrainScenario] = useState("data_drift");
  const [retrainReason, setRetrainReason] = useState("Simulasi drift PSI melewati ambang kritis");
  const [retrainBusy, setRetrainBusy] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<RetrainStatusResponse | null>(null);

  // Canary / Promote / Rollback
  const [canaryDraft, setCanaryDraft] = useState(0);
  const [canaryBusy, setCanaryBusy] = useState(false);
  const [targetVersion, setTargetVersion] = useState("");
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promoteBlock, setPromoteBlock] = useState<PromoteResponse | null>(null);
  const [forceOverride, setForceOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const [rollbackModalOpen, setRollbackModalOpen] = useState(false);
  const [rollbackReason, setRollbackReason] = useState("Pemulihan darurat ke model stabil");
  const [rollbackBusy, setRollbackBusy] = useState(false);

  const [actionBanner, setActionBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [driftRes, ovRes, cardRes, auditRes] = await Promise.all([
        api.listDriftSnapshots(signal),
        api.overview(signal),
        api.modelCard(undefined, signal).catch(() => null),
        api.listAuditLogs(100, signal),
      ]);
      setSnapshots(driftRes.items ?? []);
      setCanaryCfg(ovRes.canary_config);
      setCanaryDraft(ovRes.canary_config?.canary_percent ?? 0);
      setAuditLogs(auditRes.items ?? []);
      const allModels = cardRes?.all_models ?? [];
      setModels(allModels);
      setTargetVersion((prev) => {
        if (prev) return prev;
        return ovRes.canary_config?.challenger_version || allModels[0]?.model_version || "";
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(err instanceof ApiError ? err.message : "Gagal memuat data MLOps.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthorized) {
      return;
    }
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [isAuthorized, loadAll]);

  // Polling job retraining asinkron dengan cleanup aman
  useEffect(() => {
    if (!activeJobId) {
      return;
    }
    const controller = new AbortController();
    let stopped = false;

    const poll = async () => {
      try {
        const res = await api.getRetrainStatus(activeJobId, controller.signal);
        if (stopped) return;
        setJobStatus(res);
        if (res.state === "COMPLETED" || res.state === "FAILED") {
          window.clearInterval(intervalId);
          if (res.state === "COMPLETED" && res.candidate_version) {
            setTargetVersion(res.candidate_version);
          }
          void loadAll();
        }
      } catch {
        // Biarkan polling mencoba ulang selama tidak di-abort
      }
    };

    void poll();
    const intervalId = window.setInterval(() => {
      void poll();
    }, 1500);

    return () => {
      stopped = true;
      window.clearInterval(intervalId);
      controller.abort();
    };
  }, [activeJobId, loadAll]);

  const paginatedAuditLogs = useMemo(() => {
    const start = (auditPage - 1) * auditPageSize;
    return auditLogs.slice(start, start + auditPageSize);
  }, [auditLogs, auditPage, auditPageSize]);

  if (!isAuthorized) {
    return (
      <StateNotice
        variant="forbidden"
        title="Akses halaman MLOps dibatasi"
        description="Halaman monitoring drift PSI, retraining, dan kendali rilis Canary hanya tersedia untuk peran Credit Reviewer dan Admin MLOps."
        actionLabel="Kembali ke Ringkasan"
        onAction={() => navigate("/")}
      />
    );
  }

  const latestSnap = snapshots[0] ?? null;

  const handleSimulateDrift = async () => {
    setSimBusy(true);
    setSimFeedback(null);
    setActionBanner(null);
    try {
      const rate = scenario === "concept_drift" ? Number(delayedRate) : 0;
      const res = await api.simulateDrift(scenario, Number.isFinite(rate) ? rate : 0);
      setSimFeedback(
        `Snapshot drift (${res.scenario}) selesai: PSI keseluruhan ${formatDecimal(res.overall_psi, 4)} dengan status ${res.status}.`,
      );
      await loadAll();
    } catch (err) {
      setActionBanner({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Gagal menjalankan simulasi drift.",
      });
    } finally {
      setSimBusy(false);
    }
  };

  const handleTriggerRetrain = async () => {
    setRetrainBusy(true);
    setActionBanner(null);
    try {
      const res = await api.triggerRetrain(retrainArch, retrainScenario, retrainReason.trim());
      setActiveJobId(res.job_id);
      setActionBanner({
        tone: "ok",
        text: `Job retraining ${formatShortId(res.job_id, 12)} berhasil dimulai (${res.state}).`,
      });
    } catch (err) {
      setActionBanner({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Gagal memicu retraining.",
      });
    } finally {
      setRetrainBusy(false);
    }
  };

  const handleSaveCanary = async () => {
    setCanaryBusy(true);
    setActionBanner(null);
    try {
      const updated = await api.updateCanary(canaryDraft);
      setCanaryCfg(updated);
      setActionBanner({
        tone: "ok",
        text: `Pembagian trafik Canary diperbarui menjadi ${updated.canary_percent}% ke Challenger.`,
      });
      await loadAll();
    } catch (err) {
      setActionBanner({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Gagal memperbarui pembagian Canary.",
      });
    } finally {
      setCanaryBusy(false);
    }
  };

  const handlePromoteConfirm = async () => {
    if (!targetVersion.trim()) {
      return;
    }
    setPromoteBusy(true);
    setPromoteBlock(null);
    setActionBanner(null);
    try {
      const res = await api.promoteModel(
        targetVersion.trim(),
        forceOverride,
        forceOverride ? overrideReason.trim() : "",
      );
      setPromoteModalOpen(false);
      setForceOverride(false);
      setOverrideReason("");
      setActionBanner({
        tone: "ok",
        text: `Model ${res.new_champion} berhasil dipromosikan sebagai Champion baru (menggantikan ${res.previous_champion}).`,
      });
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const body = err.data as PromoteResponse | undefined;
        setPromoteBlock(
          body ?? {
            promoted: false,
            previous_champion: canaryCfg?.champion_version ?? "",
            new_champion: targetVersion,
            fairness_gate_passed: false,
            message: err.message,
          },
        );
      } else {
        setPromoteModalOpen(false);
        setActionBanner({
          tone: "error",
          text: err instanceof ApiError ? err.message : "Gagal mempromosikan model.",
        });
      }
    } finally {
      setPromoteBusy(false);
    }
  };

  const handleRollbackConfirm = async () => {
    setRollbackBusy(true);
    setActionBanner(null);
    try {
      const res = await api.rollbackModel("", rollbackReason.trim());
      setRollbackModalOpen(false);
      setActionBanner({
        tone: "ok",
        text: `Rollback selesai. Model aktif kembali ke ${res.active_champion}.`,
      });
      await loadAll();
    } catch (err) {
      setRollbackModalOpen(false);
      setActionBanner({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Gagal menjalankan rollback model.",
      });
    } finally {
      setRollbackBusy(false);
    }
  };

  const candidateOptions = Array.from(
    new Set(
      [
        canaryCfg?.challenger_version,
        jobStatus?.candidate_version,
        ...models.map((m) => m.model_version),
      ].filter((v): v is string => Boolean(v)),
    ),
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <h1>MLOps, Monitor Drift (PSI) & Kontrol Canary</h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-3xl">
            {isAdmin
              ? "Diagnosa pergeseran data/konsep, latih ulang kandidat, atur pembagian trafik Canary, dan jaga promosi dengan Fairness Gate."
              : "Mode baca saja untuk peran Credit Reviewer. Perubahan model, drift simulasi, dan Canary dikendalikan oleh Admin MLOps."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="btn-secondary shrink-0"
        >
          <IconRefresh className="w-4 h-4" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {actionBanner && (
        <div
          role={actionBanner.tone === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 p-4 rounded-[6px] border text-sm ${
            actionBanner.tone === "ok"
              ? "border-[var(--risk-approve)] bg-[var(--risk-approve-bg)] text-[var(--risk-approve)]"
              : "border-[var(--risk-reject)] bg-[var(--risk-reject-bg)] text-[var(--risk-reject)]"
          }`}
        >
          {actionBanner.tone === "ok" ? (
            <IconCheck className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{actionBanner.text}</span>
        </div>
      )}

      {loading && snapshots.length === 0 && !canaryCfg && (
        <StateNotice
          variant="loading"
          title="Memuat status MLOps"
          description="Menarik snapshot drift PSI, konfigurasi Canary, daftar model, dan jejak audit."
        />
      )}

      {error && (
        <StateNotice
          variant="error"
          title="Gagal memuat data MLOps"
          description={error}
          actionLabel="Coba Muat Ulang"
          onAction={() => void loadAll()}
        />
      )}

      {/* Seksi 1: Drift Monitor */}
      <section className="panel-glow p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2>Monitor Drift Distribusi (PSI)</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Perbandingan distribusi data masuk terhadap baseline pelatihan UCI.
            </p>
          </div>
          {latestSnap && <StatusBadge value={latestSnap.status} />}
        </div>

        {isAdmin && (
          <div className="panel-node p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="space-y-1">
                <label htmlFor="drift-scenario" className="block text-xs font-medium">
                  Skenario Analisis / Simulasi
                </label>
                <select
                  id="drift-scenario"
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value)}
                  className="control-input text-sm"
                >
                  <option value="normal">normal (distribusi stabil)</option>
                  <option value="data_drift">data_drift (pergeseran fitur)</option>
                  <option value="concept_drift">concept_drift (delayed labels)</option>
                </select>
              </div>

              {scenario === "concept_drift" ? (
                <div className="space-y-1">
                  <label htmlFor="delayed-rate" className="block text-xs font-medium">
                    Rasio Gagal Bayar Tertunda (0 sampai 1)
                  </label>
                  <input
                    id="delayed-rate"
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={delayedRate}
                    onChange={(e) => setDelayedRate(e.target.value)}
                    className="control-input text-sm font-mono-tabular"
                  />
                </div>
              ) : (
                <div className="hidden sm:block" />
              )}

              <button
                type="button"
                onClick={() => void handleSimulateDrift()}
                disabled={simBusy}
                className="btn-primary w-full"
              >
                {simBusy ? "Menganalisis drift..." : "Jalankan Analisis Drift"}
              </button>
            </div>
            {simFeedback && (
              <p role="status" className="text-xs font-medium text-[var(--text-primary)]">
                {simFeedback}
              </p>
            )}
          </div>
        )}

        {!latestSnap ? (
          <StateNotice
            variant="empty"
            title="Belum ada snapshot drift"
            description="Jalankan analisis drift pada panel di atas untuk melihat grafik PSI per fitur terhadap ambang 0.10 dan 0.25."
          />
        ) : (
          <div className="space-y-5">
            <dl className="panel-node grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 text-xs">
              <div>
                <dt className="text-[var(--text-secondary)]">Overall PSI</dt>
                <dd className="font-mono-tabular text-lg font-medium text-[var(--text-heading)] mt-0.5">
                  {formatDecimal(latestSnap.overall_psi, 4)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-secondary)]">Score Drift PSI</dt>
                <dd className="font-mono-tabular text-lg font-medium text-[var(--text-heading)] mt-0.5">
                  {formatDecimal(latestSnap.score_drift_psi, 4)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-secondary)]">Skenario</dt>
                <dd className="font-mono-tabular font-semibold text-[var(--text-primary)] mt-1">
                  {latestSnap.scenario}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-secondary)]">Rekomendasi Retrain</dt>
                <dd className="font-semibold text-[var(--text-primary)] mt-1">
                  {latestSnap.retrain_recommended ? "Direkomendasikan" : "Belum perlu"}
                </dd>
              </div>
            </dl>

            {latestSnap.payload?.diagnosis_id && (
              <div className="p-3.5 rounded-[6px] border border-[var(--border-subtle)] space-y-1 text-sm">
                <p>
                  <strong>Diagnosis:</strong> {latestSnap.payload.diagnosis_id}
                </p>
                {latestSnap.payload.recommended_action_id && (
                  <p className="text-[var(--text-secondary)]">
                    <strong>Tindak Lanjut:</strong> {latestSnap.payload.recommended_action_id}
                  </p>
                )}
              </div>
            )}

            <PsiFeatureChart features={latestSnap.payload?.feature_drifts ?? []} />
          </div>
        )}
      </section>

      {/* Seksi 2 & 3: Retraining dan Canary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 panel-surface p-5 sm:p-6 space-y-5">
          <h2>Pelatihan Ulang Asinkron (Retraining)</h2>

          {isAdmin ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="retrain-arch" className="block text-xs font-medium">
                    Arsitektur Model
                  </label>
                  <select
                    id="retrain-arch"
                    value={retrainArch}
                    onChange={(e) => setRetrainArch(e.target.value)}
                    className="control-input text-sm"
                  >
                    <option value="lightgbm">LightGBM</option>
                    <option value="mlp">PyTorch MLP</option>
                    <option value="logistic_regression">Logistic Regression</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="retrain-scenario" className="block text-xs font-medium">
                    Skenario Data
                  </label>
                  <select
                    id="retrain-scenario"
                    value={retrainScenario}
                    onChange={(e) => setRetrainScenario(e.target.value)}
                    className="control-input text-sm"
                  >
                    <option value="normal">normal</option>
                    <option value="data_drift">data_drift</option>
                    <option value="concept_drift">concept_drift</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="retrain-reason" className="block text-xs font-medium">
                  Alasan Pelatihan Ulang (Audit Log)
                </label>
                <input
                  id="retrain-reason"
                  type="text"
                  value={retrainReason}
                  onChange={(e) => setRetrainReason(e.target.value)}
                  className="control-input text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleTriggerRetrain()}
                disabled={retrainBusy || jobStatus?.state === "RUNNING"}
                className="btn-primary"
              >
                {retrainBusy ? "Memulai job..." : "Mulai Retraining Kandidat"}
              </button>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              Pemicu retraining hanya dapat dijalankan oleh Admin MLOps.
            </p>
          )}

          {jobStatus && (
            <div className="p-4 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-semibold">
                  Job: {formatShortId(jobStatus.job_id, 12)}
                </span>
                <StatusBadge value={jobStatus.state} />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>{jobStatus.stage_message || "Memproses..."}</span>
                  <span className="font-mono-tabular">{jobStatus.progress_percent}%</span>
                </div>
                <div className="h-2.5 w-full rounded-[4px] bg-[var(--bg-subtle)] overflow-hidden border border-[var(--border-subtle)]">
                  <div
                    className="h-full bg-[var(--brand)] transition-[width] duration-150"
                    style={{ width: `${Math.min(100, Math.max(0, jobStatus.progress_percent))}%` }}
                  />
                </div>
              </div>

              {jobStatus.candidate_version && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                  <span>
                    Kandidat: <strong className="font-mono-tabular">{jobStatus.candidate_version}</strong>
                  </span>
                  <StatusBadge
                    value={jobStatus.fairness_gate_passed ? "PASS" : "BLOCK"}
                    label={jobStatus.fairness_gate_passed ? "Fairness Gate Lulus" : "Gate Diblokir"}
                  />
                </div>
              )}

              {jobStatus.candidate_metrics && jobStatus.champion_metrics && (
                <div className="overflow-x-auto pt-2">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th scope="col" className="py-1.5 pr-3">Metrik</th>
                        <th scope="col" className="py-1.5 px-2">Champion</th>
                        <th scope="col" className="py-1.5 pl-2">Kandidat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-mono-tabular">
                      <tr>
                        <td className="py-1.5 pr-3 font-sans">Recall</td>
                        <td className="py-1.5 px-2">{formatPercent(jobStatus.champion_metrics.recall, 2)}</td>
                        <td className="py-1.5 pl-2 font-semibold">{formatPercent(jobStatus.candidate_metrics.recall, 2)}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 pr-3 font-sans">F1</td>
                        <td className="py-1.5 px-2">{formatPercent(jobStatus.champion_metrics.f1, 2)}</td>
                        <td className="py-1.5 pl-2 font-semibold">{formatPercent(jobStatus.candidate_metrics.f1, 2)}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 pr-3 font-sans">PR-AUC</td>
                        <td className="py-1.5 px-2">{formatPercent(jobStatus.champion_metrics.pr_auc, 2)}</td>
                        <td className="py-1.5 pl-2 font-semibold">{formatPercent(jobStatus.candidate_metrics.pr_auc, 2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {jobStatus.error_message && (
                <p role="alert" className="text-xs text-[var(--risk-reject)]">
                  {jobStatus.error_message}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 panel-surface p-5 sm:p-6 space-y-5">
          <h2>Kontrol Canary, Promosi & Rollback</h2>

          <dl className="panel-node grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 text-xs">
            <div>
              <dt className="text-[var(--text-secondary)]">Champion Aktif</dt>
              <dd className="font-mono-tabular font-medium text-[var(--text-heading)] text-sm mt-0.5">
                {canaryCfg?.champion_version || "-"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Challenger</dt>
              <dd className="font-mono-tabular font-medium text-[var(--text-heading)] text-sm mt-0.5">
                {canaryCfg?.challenger_version || "-"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Trafik Canary</dt>
              <dd className="font-mono-tabular font-medium text-sm text-[var(--brand-accent)] mt-0.5">
                {canaryCfg ? `${canaryCfg.canary_percent}%` : "-"}
              </dd>
            </div>
          </dl>

          {isAdmin && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="canary-slider" className="font-medium">
                    Pembagian Trafik ke Challenger
                  </label>
                  <span className="font-mono-tabular font-medium text-[var(--brand-accent)]">
                    {canaryDraft}%
                  </span>
                </div>
                <input
                  id="canary-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={canaryDraft}
                  onChange={(e) => setCanaryDraft(Number(e.target.value))}
                  className="w-full crystal-slider"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveCanary()}
                  disabled={canaryBusy}
                  className="btn-secondary text-sm"
                >
                  {canaryBusy ? "Menyimpan..." : "Terapkan Pembagian Canary"}
                </button>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <div className="space-y-1">
                  <label htmlFor="promote-target" className="block text-xs font-medium">
                    Target Promosi Champion
                  </label>
                  <select
                    id="promote-target"
                    value={targetVersion}
                    onChange={(e) => setTargetVersion(e.target.value)}
                    className="control-input text-sm font-mono-tabular"
                  >
                    {candidateOptions.map((ver) => (
                      <option key={ver} value={ver}>
                        {ver}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPromoteBlock(null);
                      setForceOverride(false);
                      setOverrideReason("");
                      setPromoteModalOpen(true);
                    }}
                    disabled={!targetVersion}
                    className="btn-primary text-sm"
                  >
                    Promosikan ke Champion
                  </button>
                  <button
                    type="button"
                    onClick={() => setRollbackModalOpen(true)}
                    className="btn-danger text-sm"
                  >
                    Rollback ke Versi Sebelumnya
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Seksi 4: Audit Logs */}
      <section className="panel-surface overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[var(--border-subtle)]">
          <h2>Jejak Audit MLOps & Sistem</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Menarik hingga 100 peristiwa terbaru dari audit_logs gateway ({auditLogs.length} termuat).
          </p>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6">
            <StateNotice
              variant="empty"
              title="Belum ada log audit"
              description="Tindakan analisis drift, retraining, perubahan Canary, promosi, dan rollback akan tercatat di sini."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[var(--bg-deep)] border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                    <th scope="col" className="py-3 px-4">Waktu (WIB)</th>
                    <th scope="col" className="py-3 px-4">Aksi</th>
                    <th scope="col" className="py-3 px-4">Aktor</th>
                    <th scope="col" className="py-3 px-4">Resource</th>
                    <th scope="col" className="py-3 px-4">Trace ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {paginatedAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--bg-subtle)]">
                      <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap text-[var(--text-secondary)]">
                        {formatDateTimeID(log.created_at)}
                      </td>
                      <td className="py-3 px-4 font-normal text-[var(--text-heading)] whitespace-nowrap">
                        {formatActionLabel(log.action)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="block">{log.actor_email}</span>
                        <span className="block text-xs text-[var(--text-secondary)]">
                          {formatRoleLabel(log.actor_role)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap text-[var(--text-secondary)]">
                        {log.resource_type}: {formatShortId(log.resource_id, 12)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap text-[var(--text-secondary)]">
                        {formatShortId(log.trace_id, 12)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              totalItems={auditLogs.length}
              currentPage={auditPage}
              pageSize={auditPageSize}
              pageSizeOptions={[10, 25, 50]}
              itemLabel="log audit"
              onPageChange={setAuditPage}
              onPageSizeChange={setAuditPageSize}
            />
          </>
        )}
      </section>

      {/* Modal Promosi Model */}
      <ConfirmModal
        open={promoteModalOpen}
        title={`Promosikan ${targetVersion} ke Champion?`}
        description="Sistem akan memverifikasi Fairness Gate secara otomatis dan membersihkan cache inferensi Redis setelah promosi."
        confirmLabel={forceOverride ? "Paksa Promosi (Override)" : "Konfirmasi Promosi"}
        tone={promoteBlock ? "danger" : "primary"}
        busy={promoteBusy}
        confirmDisabled={forceOverride && !overrideReason.trim()}
        onConfirm={() => void handlePromoteConfirm()}
        onClose={() => setPromoteModalOpen(false)}
      >
        {promoteBlock && (
          <div
            role="alert"
            className="p-3.5 rounded-[6px] border border-[var(--risk-reject)] bg-[var(--risk-reject-bg)] space-y-2 text-xs text-[var(--risk-reject)]"
          >
            <p className="font-semibold">Promosi diblokir oleh Fairness Gate (HTTP 409)</p>
            <p>{promoteBlock.message}</p>
            <label
              htmlFor="force-override-check"
              className="flex items-center gap-2 pt-2 text-[var(--text-primary)] font-medium"
            >
              <input
                id="force-override-check"
                type="checkbox"
                checked={forceOverride}
                onChange={(e) => setForceOverride(e.target.checked)}
              />
              <span>Saya memahami risiko dan ingin mencatat Override manual</span>
            </label>
            {forceOverride && (
              <div className="space-y-1 pt-1 text-[var(--text-primary)]">
                <label htmlFor="override-reason" className="block font-medium">
                  Alasan Override Wajib (dicatat ke jejak audit)
                </label>
                <textarea
                  id="override-reason"
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  className="control-input text-xs"
                />
              </div>
            )}
          </div>
        )}
      </ConfirmModal>

      {/* Modal Rollback */}
      <ConfirmModal
        open={rollbackModalOpen}
        title="Rollback ke Versi Model Sebelumnya?"
        description="Pembagian Canary akan disetel ulang dan cache inferensi Redis akan dibersihkan segera."
        confirmLabel="Jalankan Rollback"
        tone="danger"
        busy={rollbackBusy}
        confirmDisabled={!rollbackReason.trim()}
        onConfirm={() => void handleRollbackConfirm()}
        onClose={() => setRollbackModalOpen(false)}
      >
        <div className="space-y-1">
          <label htmlFor="rollback-reason" className="block text-xs font-medium">
            Alasan Rollback (Audit Log)
          </label>
          <textarea
            id="rollback-reason"
            rows={2}
            value={rollbackReason}
            onChange={(e) => setRollbackReason(e.target.value)}
            className="control-input text-sm"
          />
        </div>
      </ConfirmModal>
    </div>
  );
}
