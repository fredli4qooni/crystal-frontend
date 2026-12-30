import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { IconRefresh } from "../components/icons/CrystalIcons";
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
import type { FairnessAuditResponse, OverviewResponse } from "../types/api";

export function OverviewPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [fairness, setFairness] = useState<FairnessAuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, fairRes] = await Promise.all([
        api.overview(signal),
        api.fairness(undefined, signal).catch(() => null),
      ]);
      setOverview(ovRes);
      setFairness(fairRes);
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
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const tele = overview?.telemetry;
  const canary = overview?.canary_config;
  const latestDrift = overview?.latest_drift;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <h1>Ringkasan Eksekutif & Telemetri</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Status operasional langsung untuk menilai apakah layanan skor kredit berjalan sehat,
            cepat, dan terkendali.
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
        <>
          {/* Focal point: kondisi layanan & kontrol rilis */}
          <section
            aria-label="Status kesehatan layanan dan kendali model"
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            <div className="lg:col-span-7 panel-surface p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2>Kesehatan Layanan Inferensi</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-subtle)]">
                <div>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    Model Champion
                  </span>
                  <span className="block mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
                    {canary?.champion_version || "-"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    Model Challenger
                  </span>
                  <span className="block mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
                    {canary?.challenger_version || "-"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    Pembagian Canary
                  </span>
                  <span className="block mt-1 font-mono-tabular text-base font-semibold text-[var(--brand)]">
                    {canary ? `${canary.canary_percent}% ke Challenger` : "-"}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
                <span>
                  Model terpasang di memori ONNX:{" "}
                  <span className="font-mono-tabular text-[var(--text-primary)]">
                    {overview.loaded_models.length > 0
                      ? overview.loaded_models.join(", ")
                      : "Tidak tersedia"}
                  </span>
                </span>
                <Link
                  to="/scoring"
                  className="font-semibold text-[var(--brand)] hover:underline underline-offset-4"
                >
                  Buka Simulasi Penilaian
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 panel-surface p-5 sm:p-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <h2>Status Tata Kelola & Kepatuhan</h2>

                <div className="flex items-center justify-between gap-3 py-3 border-b border-[var(--border-subtle)]">
                  <div>
                    <span className="block text-sm font-medium text-[var(--text-primary)]">
                      Fairness Gate (Equal Opportunity)
                    </span>
                    <span className="block text-xs text-[var(--text-secondary)] mt-0.5 font-mono-tabular">
                      {fairness
                        ? `Selisih maks: ${formatDecimal(fairness.max_equal_opportunity_gap, 4)}`
                        : "Belum tersedia dari layanan ML"}
                    </span>
                  </div>
                  {fairness ? (
                    <StatusBadge
                      value={fairness.fairness_gate_passed ? "PASS" : "BLOCK"}
                      label={fairness.fairness_gate_passed ? "LULUS" : "DIBLOKIR"}
                    />
                  ) : (
                    <StatusBadge value="UNKNOWN" label="TIDAK TERSEDIA" />
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 py-3 border-b border-[var(--border-subtle)]">
                  <div>
                    <span className="block text-sm font-medium text-[var(--text-primary)]">
                      Monitor Drift PSI Terakhir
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

                <div className="flex items-center justify-between gap-3 py-1">
                  <div>
                    <span className="block text-sm font-medium text-[var(--text-primary)]">
                      Antrean Keberatan Pending
                    </span>
                    <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                      Menunggu tinjauan petugas manusia (Pasal 10 UU PDP)
                    </span>
                  </div>
                  <Link
                    to="/appeals"
                    className="font-mono-tabular text-xl font-bold text-[var(--brand)] hover:underline underline-offset-4 px-2 min-h-[44px] inline-flex items-center"
                  >
                    {formatNumber(overview.pending_appeals)}
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/fairness" className="btn-secondary text-sm">
                  Lihat Audit Fairness
                </Link>
                {(user?.role === "admin" || user?.role === "reviewer") && (
                  <Link to="/mlops" className="btn-secondary text-sm">
                    Monitor Drift & Canary
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* Strip Telemetri Aktual */}
          <section aria-label="Telemetri performa gateway aktual" className="panel-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <h2>Telemetri Aktual Gateway</h2>
              <span className="text-xs text-[var(--text-secondary)] font-mono-tabular">
                Total permintaan HTTP: {formatNumber(tele?.total_requests ?? 0)} | Sampel latensi:{" "}
                {formatNumber(tele?.sample_count ?? 0)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 pt-3 border-t border-[var(--border-subtle)]">
              <div className="space-y-1">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Latensi p50 / p95 / p99
                </span>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                  {tele && tele.sample_count > 0
                    ? `${formatMs(tele.latency_p50_ms, 1)} / ${formatMs(tele.latency_p95_ms, 1)} / ${formatMs(tele.latency_p99_ms, 1)}`
                    : "Belum ada sampel"}
                </div>
                <span className="block text-xs text-[var(--text-secondary)]">
                  Diukur pada ring buffer endpoint scoring
                </span>
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Redis Cache Hit Rate
                </span>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                  {tele && tele.scoring_requests > 0
                    ? formatPercent(tele.cache_hit_rate, 1)
                    : "Belum ada skor"}
                </div>
                <span className="block text-xs text-[var(--text-secondary)] font-mono-tabular">
                  Hit: {formatNumber(tele?.cache_hits ?? 0)} | Miss:{" "}
                  {formatNumber(tele?.cache_misses ?? 0)}
                </span>
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Trafik Champion vs Challenger
                </span>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                  {formatNumber(tele?.champion_requests ?? 0)} /{" "}
                  {formatNumber(tele?.challenger_requests ?? 0)}
                </div>
                <span className="block text-xs text-[var(--text-secondary)]">
                  Permintaan scoring terhitung sejak server aktif
                </span>
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Total Scoring & Antrean Audit
                </span>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                  {formatNumber(tele?.scoring_requests ?? 0)} skor
                </div>
                <span
                  className={`block text-xs font-mono-tabular ${
                    (tele?.audit_dropped ?? 0) > 0
                      ? "text-[var(--risk-reject)] font-semibold"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Log audit terbuang: {formatNumber(tele?.audit_dropped ?? 0)}
                </span>
              </div>
            </div>
          </section>

          {/* Jejak Audit Terbaru */}
          <section aria-label="Jejak audit aktivitas terbaru" className="panel-surface overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2>Jejak Audit Terbaru</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Rekaman asinkron dari penyimpanan audit CRYSTAL.AI (10 peristiwa terakhir)
                </p>
              </div>
              {(user?.role === "admin" || user?.role === "reviewer") && (
                <Link
                  to="/mlops"
                  className="text-sm font-semibold text-[var(--brand)] hover:underline underline-offset-4"
                >
                  Lihat Riwayat Lengkap
                </Link>
              )}
            </div>

            {overview.recent_audits.length === 0 ? (
              <div className="p-6">
                <StateNotice
                  variant="empty"
                  title="Belum ada rekaman jejak audit"
                  description="Peristiwa login, penilaian kredit, pengajuan keberatan, dan perubahan MLOps akan muncul otomatis di sini."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                      <th scope="col" className="py-3 px-4">Waktu (WIB)</th>
                      <th scope="col" className="py-3 px-4">Aksi</th>
                      <th scope="col" className="py-3 px-4">Aktor & Peran</th>
                      <th scope="col" className="py-3 px-4">Resource</th>
                      <th scope="col" className="py-3 px-4">Trace ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                    {overview.recent_audits.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--bg-subtle)]">
                        <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap text-[var(--text-secondary)]">
                          {formatDateTimeID(log.created_at)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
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
            )}
          </section>
        </>
      )}
    </div>
  );
}
