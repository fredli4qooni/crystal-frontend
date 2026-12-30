import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { IconRefresh } from "../components/icons/CrystalIcons";
import { Pagination } from "../components/ui/Pagination";
import { StateNotice } from "../components/ui/StateNotice";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  formatActionLabel,
  formatDateTimeID,
  formatDecimal,
  formatMs,
  formatNumber,
  formatPercent,
  formatRoleLabel,
  formatShortId,
} from "../lib/format";
import type { AuditLog, FairnessAuditResponse, OverviewResponse } from "../types/api";

const AUDIT_FILTER_OPTIONS = [
  { value: "ALL", label: "Semua Aksi" },
  { value: "SCORING", label: "Penilaian Kredit" },
  { value: "APPEAL", label: "Keberatan" },
  { value: "MLOPS", label: "MLOps & Drift" },
  { value: "AUTH", label: "Login" },
];

function matchesAuditFilter(action: string, filter: string): boolean {
  if (filter === "ALL") return true;
  if (filter === "SCORING") return action === "CREDIT_SCORED" || action === "CREDIT_BATCH_SCORED";
  if (filter === "APPEAL") return action.startsWith("APPEAL_");
  if (filter === "AUTH") return action.startsWith("AUTH_");
  if (filter === "MLOPS") {
    return (
      action.startsWith("DRIFT_") ||
      action.startsWith("RETRAIN_") ||
      action.startsWith("CANARY_") ||
      action.startsWith("MODEL_")
    );
  }
  return true;
}

export function OverviewPage() {
  const { user } = useAuth();
  const canReadFullAudits = user?.role === "admin" || user?.role === "reviewer";

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [fairness, setFairness] = useState<FairnessAuditResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [auditFilter, setAuditFilter] = useState("ALL");
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(5);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [ovRes, fairRes, fullAudits] = await Promise.all([
          api.overview(signal),
          api.fairness(undefined, signal).catch(() => null),
          canReadFullAudits ? api.listAuditLogs(100, signal).catch(() => null) : Promise.resolve(null),
        ]);
        setOverview(ovRes);
        setFairness(fairRes);
        setAuditLogs(fullAudits?.items ?? ovRes.recent_audits ?? []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof ApiError
            ? err.message
            : "Gagal memuat ringkasan operasional dari gateway.",
        );
      } finally {
        setLoading(false);
      }
    },
    [canReadFullAudits],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const filteredAudits = useMemo(
    () => auditLogs.filter((item) => matchesAuditFilter(item.action, auditFilter)),
    [auditLogs, auditFilter],
  );

  const paginatedAudits = useMemo(() => {
    const start = (auditPage - 1) * auditPageSize;
    return filteredAudits.slice(start, start + auditPageSize);
  }, [filteredAudits, auditPage, auditPageSize]);

  const tele = overview?.telemetry;
  const canary = overview?.canary_config;
  const latestDrift = overview?.latest_drift;

  const canaryPct = canary?.canary_percent ?? 0;
  const championPct = Math.max(0, 100 - canaryPct);
  const hitRatePct = tele && tele.scoring_requests > 0 ? Math.min(100, tele.cache_hit_rate * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1.5">
          <h1>Ringkasan Eksekutif & Telemetri</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pantau kesehatan inferensi gRPC, latensi gateway, efisiensi cache Redis, tata kelola
            model, dan jejak audit dalam satu layar Bento Grid.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="btn-secondary shrink-0"
        >
          <IconRefresh className="w-4 h-4" />
          <span>{loading ? "Memuat..." : "Muat Ulang Data"}</span>
        </button>
      </div>

      {loading && !overview && (
        <StateNotice
          variant="loading"
          title="Memuat telemetri operasional"
          description="Menarik status ML Engine gRPC, metrik latensi gateway, konfigurasi canary, status drift, dan audit terbaru."
        />
      )}

      {error && (
        <StateNotice
          variant="error"
          title="Gagal memuat data ringkasan"
          description={error}
          actionLabel="Coba Muat Ulang"
          onAction={() => void loadData()}
        />
      )}

      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-5">
          {/* Bento Sel 1: Kesehatan Inferensi & Canary Split */}
          <section
            aria-label="Status kesehatan layanan inferensi"
            className="md:col-span-6 lg:col-span-7 panel-glow p-6 flex flex-col justify-between gap-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2>Kesehatan Layanan Inferensi</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Koneksi gRPC menuju crystal-ml-engine dan status Circuit Breaker
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  value={overview.ml_status}
                  label={`ML gRPC: ${overview.ml_status}`}
                />
                <StatusBadge
                  value={overview.circuit_state}
                  label={`Circuit: ${overview.circuit_state}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="panel-node p-4">
                <span className="block text-xs text-[var(--text-secondary)]">Model Champion</span>
                <span className="block mt-1.5 font-mono-tabular text-base font-medium text-[var(--text-heading)] truncate">
                  {canary?.champion_version || "-"}
                </span>
              </div>
              <div className="panel-node p-4">
                <span className="block text-xs text-[var(--text-secondary)]">Model Challenger</span>
                <span className="block mt-1.5 font-mono-tabular text-base font-medium text-[var(--text-heading)] truncate">
                  {canary?.challenger_version || "-"}
                </span>
              </div>
              <div className="panel-node p-4">
                <span className="block text-xs text-[var(--text-secondary)]">Pembagian Canary</span>
                <span className="block mt-1.5 font-mono-tabular text-base font-medium text-[var(--brand-accent)]">
                  {canary ? `${canaryPct}% ke Challenger` : "-"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-[var(--text-secondary)] font-mono-tabular">
                <span>Champion: {championPct}%</span>
                <span>Challenger: {canaryPct}%</span>
              </div>
              <div
                className="h-2.5 w-full rounded-[8px] overflow-hidden flex bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
                role="img"
                aria-label={`Pembagian trafik Canary: ${championPct}% Champion dan ${canaryPct}% Challenger`}
              >
                <div
                  style={{ width: `${championPct}%` }}
                  className="electric-accent-bar transition-[width] duration-150"
                />
                <div
                  style={{ width: `${canaryPct}%`, backgroundColor: "var(--brand-ember)" }}
                  className="transition-[width] duration-150"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
              <span>
                Model terpasang di ONNX:{" "}
                <span className="font-mono-tabular text-[var(--text-heading)]">
                  {overview.loaded_models.length > 0
                    ? overview.loaded_models.join(", ")
                    : "Tidak tersedia"}
                </span>
              </span>
              <Link
                to="/scoring"
                className="font-medium text-[var(--brand)] hover:underline underline-offset-4"
              >
                Buka Simulasi Penilaian
              </Link>
            </div>
          </section>

          {/* Bento Sel 2: Tata Kelola & Kepatuhan */}
          <section
            aria-label="Status tata kelola dan kepatuhan"
            className="md:col-span-6 lg:col-span-5 panel-surface p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <h2>Status Tata Kelola & Kepatuhan</h2>

              <div className="panel-node px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-sm font-normal text-[var(--text-heading)]">
                    Fairness Gate
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)] mt-0.5 font-mono-tabular">
                    {fairness
                      ? `EO Gap maks: ${formatDecimal(fairness.max_equal_opportunity_gap, 4)}`
                      : "Belum tersedia"}
                  </span>
                </div>
                {fairness ? (
                  <StatusBadge
                    value={fairness.fairness_gate_passed ? "PASS" : "BLOCK"}
                    label={fairness.fairness_gate_passed ? "LULUS" : "DIBLOKIR"}
                  />
                ) : (
                  <StatusBadge value="UNKNOWN" label="N/A" />
                )}
              </div>

              <div className="panel-node px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-sm font-normal text-[var(--text-heading)]">
                    Monitor Drift PSI
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)] mt-0.5 font-mono-tabular">
                    {latestDrift
                      ? `PSI: ${formatDecimal(latestDrift.overall_psi, 4)} (${latestDrift.scenario})`
                      : "Belum ada pemeriksaan drift"}
                  </span>
                </div>
                {latestDrift ? (
                  <StatusBadge value={latestDrift.status} />
                ) : (
                  <span className="text-xs text-[var(--text-secondary)]">Belum diuji</span>
                )}
              </div>

              <div className="panel-node px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-sm font-normal text-[var(--text-heading)]">
                    Keberatan Pending
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                    Pasal 10 UU PDP
                  </span>
                </div>
                <Link
                  to="/appeals"
                  className="font-mono-tabular text-2xl font-medium text-[var(--brand-accent)] hover:underline underline-offset-4 px-2 min-h-[44px] inline-flex items-center"
                >
                  {formatNumber(overview.pending_appeals)}
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link to="/fairness" className="btn-secondary text-sm flex-1 min-w-[140px]">
                Audit Fairness
              </Link>
              {canReadFullAudits && (
                <Link to="/mlops" className="btn-secondary text-sm flex-1 min-w-[140px]">
                  MLOps & Drift
                </Link>
              )}
            </div>
          </section>

          {/* Bento Sel 3: Latensi Gateway */}
          <section
            aria-label="Latensi gateway aktual"
            className="md:col-span-3 lg:col-span-4 panel-deep p-6 space-y-3"
          >
            <span className="block text-xs text-[var(--text-secondary)]">
              Latensi Gateway (p50 / p95 / p99)
            </span>
            <div className="font-mono-tabular text-xl font-medium text-[var(--text-heading)] leading-snug">
              {tele && tele.sample_count > 0
                ? `${formatMs(tele.latency_p50_ms, 1)} / ${formatMs(tele.latency_p95_ms, 1)} / ${formatMs(tele.latency_p99_ms, 1)}`
                : "Belum ada sampel"}
            </div>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular pt-2 border-t border-[var(--border-subtle)]">
              HTTP total: {formatNumber(tele?.total_requests ?? 0)} | Sampel:{" "}
              {formatNumber(tele?.sample_count ?? 0)}
            </p>
          </section>

          {/* Bento Sel 4: Efisiensi Cache Redis */}
          <section
            aria-label="Efisiensi cache Redis"
            className="md:col-span-3 lg:col-span-4 panel-surface p-6 space-y-3"
          >
            <span className="block text-xs text-[var(--text-secondary)]">
              Efisiensi Cache Redis
            </span>
            <div className="font-mono-tabular text-2xl font-medium text-[var(--brand)]">
              {tele && tele.scoring_requests > 0
                ? formatPercent(tele.cache_hit_rate, 1)
                : "Belum ada skor"}
            </div>
            <div
              className="h-2 w-full rounded-[8px] overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
              role="img"
              aria-label={`Rasio cache hit Redis ${hitRatePct.toFixed(1)}%`}
            >
              <div
                style={{ width: `${hitRatePct}%`, backgroundColor: "var(--brand)" }}
                className="h-full transition-[width] duration-150"
              />
            </div>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              Hit: {formatNumber(tele?.cache_hits ?? 0)} | Miss:{" "}
              {formatNumber(tele?.cache_misses ?? 0)}
            </p>
          </section>

          {/* Bento Sel 5: Trafik & Integritas Audit */}
          <section
            aria-label="Distribusi trafik dan integritas audit"
            className="md:col-span-6 lg:col-span-4 panel-surface p-6 space-y-3"
          >
            <span className="block text-xs text-[var(--text-secondary)]">
              Trafik Scoring & Integritas Audit
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono-tabular text-2xl font-medium text-[var(--text-heading)]">
                {formatNumber(tele?.scoring_requests ?? 0)} skor
              </span>
              <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                Champ {formatNumber(tele?.champion_requests ?? 0)} / Chall{" "}
                {formatNumber(tele?.challenger_requests ?? 0)}
              </span>
            </div>
            <p
              className={`text-xs font-mono-tabular pt-2 border-t border-[var(--border-subtle)] ${
                (tele?.audit_dropped ?? 0) > 0
                  ? "text-[var(--risk-reject)] font-medium"
                  : "text-[var(--risk-approve)]"
              }`}
            >
              Log audit terbuang: {formatNumber(tele?.audit_dropped ?? 0)}
            </p>
          </section>

          {/* Bento Sel 6: Jejak Audit dengan Filter & Paginasi */}
          <section
            aria-label="Jejak audit aktivitas terbaru"
            className="md:col-span-6 lg:col-span-12 panel-surface overflow-hidden"
          >
            <div className="p-5 sm:p-6 border-b border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2>Jejak Audit Aktivitas</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {canReadFullAudits
                    ? `Menarik hingga 100 rekaman audit terbaru dari PostgreSQL (${auditLogs.length} termuat).`
                    : "Menampilkan ringkasan aktivitas terbaru dari gateway."}
                </p>
              </div>

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Filter kategori log audit"
              >
                {AUDIT_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={auditFilter === opt.value}
                    onClick={() => {
                      setAuditFilter(opt.value);
                      setAuditPage(1);
                    }}
                    className={`min-h-[44px] px-3 rounded-[8px] text-xs border transition-colors ${
                      auditFilter === opt.value
                        ? "bg-[var(--bg-deep)] text-[var(--text-heading)] border-[var(--brand)] font-medium"
                        : "bg-[var(--bg-muted-shell)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-control)] font-normal"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAudits.length === 0 ? (
              <div className="p-6">
                <StateNotice
                  variant="empty"
                  title="Tidak ada rekaman jejak audit pada filter ini"
                  description="Ubah filter kategori di atas atau lakukan aktivitas seperti penilaian kredit dan pengajuan keberatan."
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
                        <th scope="col" className="py-3 px-4">Aktor & Peran</th>
                        <th scope="col" className="py-3 px-4">Resource</th>
                        <th scope="col" className="py-3 px-4">Trace ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                      {paginatedAudits.map((log) => (
                        <tr key={log.id} className="hover:bg-[var(--bg-subtle)]">
                          <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap text-[var(--text-secondary)]">
                            {formatDateTimeID(log.created_at)}
                          </td>
                          <td className="py-3 px-4 font-normal text-[var(--text-heading)] whitespace-nowrap">
                            {formatActionLabel(log.action)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="block text-[var(--text-primary)]">{log.actor_email}</span>
                            <span className="block text-xs text-[var(--text-secondary)]">
                              {formatRoleLabel(log.actor_role)}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-[var(--text-secondary)] whitespace-nowrap">
                            {log.resource_type}: {formatShortId(log.resource_id, 12)}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-[var(--text-secondary)] whitespace-nowrap">
                            {formatShortId(log.trace_id, 12)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  totalItems={filteredAudits.length}
                  currentPage={auditPage}
                  pageSize={auditPageSize}
                  pageSizeOptions={[5, 10, 25]}
                  itemLabel="log audit"
                  onPageChange={setAuditPage}
                  onPageSizeChange={setAuditPageSize}
                />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
