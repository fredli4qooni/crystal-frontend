import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ShapContributionChart } from "../components/charts/ShapContributionChart";
import { IconCheck, IconRefresh } from "../components/icons/CrystalIcons";
import { Pagination } from "../components/ui/Pagination";
import { StateNotice } from "../components/ui/StateNotice";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  formatAppealStatusLabel,
  formatDateTimeID,
  formatPercent,
  formatShortId,
} from "../lib/format";
import type { Appeal, CreditApplication } from "../types/api";

const FILTER_OPTIONS = [
  { value: "ALL", label: "Semua" },
  { value: "PENDING", label: "Menunggu" },
  { value: "APPROVED", label: "Disetujui" },
  { value: "REJECTED", label: "Ditolak" },
];

export function AppealsPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [applications, setApplications] = useState<CreditApplication[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [appealsPage, setAppealsPage] = useState(1);
  const [appealsPageSize, setAppealsPageSize] = useState(5);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [decision, setDecision] = useState<"APPROVED" | "REJECTED">("APPROVED");
  const [reviewerNote, setReviewerNote] = useState("");
  const [deciding, setDeciding] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);
  const [decideSuccess, setDecideSuccess] = useState<string | null>(null);

  const canDecide = user?.role === "reviewer" || user?.role === "admin";

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [appealRes, appRes] = await Promise.all([
          api.listAppeals(statusFilter, 100, signal),
          api.listApplications(100, signal).catch(() => ({ items: [] })),
        ]);
        const list = appealRes.items ?? [];
        setAppeals(list);
        setApplications(appRes.items ?? []);
        setAppealsPage(1);
        setSelectedId((prev) =>
          prev && list.some((a) => a.id === prev) ? prev : (list[0]?.id ?? null),
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof ApiError ? err.message : "Gagal memuat antrean keberatan.",
        );
      } finally {
        setLoading(false);
      }
    },
    [statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const appById = useMemo(() => {
    const map = new Map<string, CreditApplication>();
    for (const app of applications) {
      map.set(app.id, app);
    }
    return map;
  }, [applications]);

  const paginatedAppeals = useMemo(() => {
    const start = (appealsPage - 1) * appealsPageSize;
    return appeals.slice(start, start + appealsPageSize);
  }, [appeals, appealsPage, appealsPageSize]);

  const selectedAppeal = appeals.find((a) => a.id === selectedId) ?? null;
  const relatedApp = selectedAppeal ? appById.get(selectedAppeal.application_id) : undefined;

  const handleDecisionSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAppeal) {
      return;
    }
    const note = reviewerNote.trim();
    if (!note) {
      setDecideError("Catatan reviewer wajib diisi sebagai dasar jejak audit.");
      return;
    }
    setDeciding(true);
    setDecideError(null);
    setDecideSuccess(null);
    try {
      const updated = await api.decideAppeal(selectedAppeal.id, decision, note);
      setAppeals((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setReviewerNote("");
      setDecideSuccess(
        `Keputusan berhasil disimpan: ${formatAppealStatusLabel(updated.status)}.`,
      );
    } catch (err) {
      setDecideError(
        err instanceof ApiError ? err.message : "Gagal menyimpan keputusan keberatan.",
      );
    } finally {
      setDeciding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <h1>Antrean Keberatan Manusia (Pasal 10 UU PDP)</h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-3xl">
            {canDecide
              ? "Tinjau alasan nasabah bersama penjelasan SHAP model sebelum menetapkan keputusan banding."
              : "Pantau status peninjauan manual atas keberatan yang Anda ajukan."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="btn-secondary shrink-0"
        >
          <IconRefresh className="w-4 h-4" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Filter status */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status keberatan">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={statusFilter === opt.value}
            onClick={() => {
              setStatusFilter(opt.value);
              setDecideSuccess(null);
              setDecideError(null);
            }}
            className={`min-h-[44px] px-4 rounded-[8px] text-sm border transition-colors ${
              statusFilter === opt.value
                ? "bg-[var(--bg-deep)] text-[var(--text-heading)] border-[var(--brand)] font-medium"
                : "bg-[var(--bg-muted-shell)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-control)] font-normal"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {loading && appeals.length === 0 ? (
        <StateNotice
          variant="loading"
          title="Memuat antrean keberatan"
          description="Menarik daftar pengajuan banding dan penjelasan keputusan terkait."
        />
      ) : error ? (
        <StateNotice
          variant="error"
          title="Gagal memuat antrean keberatan"
          description={error}
          actionLabel="Coba Muat Ulang"
          onAction={() => void loadData()}
        />
      ) : appeals.length === 0 ? (
        <StateNotice
          variant="empty"
          title="Tidak ada data keberatan pada filter ini"
          description="Pengajuan keberatan baru dapat dibuat dari halaman Penilaian Kredit saat hasil bernilai MANUAL_REVIEW atau REJECT."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Daftar Antrean */}
          <section className="xl:col-span-6 panel-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead>
                  <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                    <th scope="col" className="py-3 px-4">ID & NIK</th>
                    <th scope="col" className="py-3 px-4">Tier & Skor</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 px-4">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {paginatedAppeals.map((appeal) => {
                    const selected = appeal.id === selectedId;
                    return (
                      <tr
                        key={appeal.id}
                        className={selected ? "bg-[var(--brand-tint)]" : "hover:bg-[var(--bg-subtle)]"}
                      >
                        <td className="py-3 px-4">
                          <span className="block font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                            #{formatShortId(appeal.id, 8)}
                          </span>
                          <span className="block font-mono-tabular text-xs text-[var(--text-secondary)]">
                            {appeal.nik_masked || "-"}
                          </span>
                          <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {formatDateTimeID(appeal.created_at)}
                          </span>
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          {appeal.risk_tier && <StatusBadge value={appeal.risk_tier} />}
                          <span className="block font-mono-tabular text-xs text-[var(--text-primary)]">
                            {appeal.default_probability !== undefined
                              ? formatPercent(appeal.default_probability, 1)
                              : "-"}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge value={appeal.status} />
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(appeal.id);
                              setDecideError(null);
                              setDecideSuccess(null);
                            }}
                            aria-pressed={selected}
                            className="btn-secondary text-xs px-3"
                          >
                            {selected ? "Dibuka" : "Tinjau"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              totalItems={appeals.length}
              currentPage={appealsPage}
              pageSize={appealsPageSize}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="keberatan"
              onPageChange={setAppealsPage}
              onPageSizeChange={setAppealsPageSize}
            />
          </section>

          {/* Panel Detail */}
          <aside className="xl:col-span-6 space-y-5">
            {selectedAppeal && (
              <div className="panel-glow p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div>
                    <h2>Detail Keberatan #{formatShortId(selectedAppeal.id, 8)}</h2>
                    <p className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                      Aplikasi: {formatShortId(selectedAppeal.application_id, 12)} | Model:{" "}
                      {selectedAppeal.model_version || relatedApp?.model_version || "-"}
                    </p>
                  </div>
                  <StatusBadge value={selectedAppeal.status} />
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-medium text-[var(--text-secondary)]">
                    Alasan Keberatan Pemohon
                  </h3>
                  <p className="panel-node text-sm text-[var(--text-heading)] p-3.5">
                    {selectedAppeal.applicant_reason}
                  </p>
                </div>

                {relatedApp?.explanations && relatedApp.explanations.length > 0 && (
                  <div className="pt-4 border-t border-[var(--border-subtle)]">
                    <ShapContributionChart explanations={relatedApp.explanations} />
                  </div>
                )}

                {decideSuccess && (
                  <div
                    role="status"
                    className="flex items-center gap-2 p-3.5 rounded-[6px] border border-[var(--risk-approve)] bg-[var(--risk-approve-bg)] text-sm text-[var(--risk-approve)]"
                  >
                    <IconCheck className="w-4 h-4 shrink-0" />
                    <span>{decideSuccess}</span>
                  </div>
                )}

                {selectedAppeal.status !== "PENDING" ? (
                  <div className="p-4 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2">
                    <h3 className="text-sm font-semibold">Keputusan Peninjau Manusia</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Status: <strong className="text-[var(--text-primary)]">{formatAppealStatusLabel(selectedAppeal.status)}</strong>
                    </p>
                    <p className="text-sm text-[var(--text-primary)]">
                      {selectedAppeal.reviewer_note || "Tidak ada catatan."}
                    </p>
                    {selectedAppeal.decided_at && (
                      <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                        Diputus pada: {formatDateTimeID(selectedAppeal.decided_at)}
                      </p>
                    )}
                  </div>
                ) : canDecide ? (
                  <form
                    onSubmit={handleDecisionSubmit}
                    className="pt-4 border-t border-[var(--border-subtle)] space-y-4"
                  >
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold text-[var(--text-primary)]">
                        Tetapkan Keputusan Akhir
                      </legend>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label
                          htmlFor="decision-approve"
                          className={`flex items-center gap-2.5 p-3 min-h-[44px] rounded-[8px] border text-sm font-medium ${
                            decision === "APPROVED"
                              ? "border-[var(--risk-approve)] bg-[var(--risk-approve-bg)] text-[var(--risk-approve)]"
                              : "border-[var(--border-control)] bg-[var(--bg-deep)] text-[var(--text-primary)]"
                          }`}
                        >
                          <input
                            id="decision-approve"
                            type="radio"
                            name="appeal-decision"
                            value="APPROVED"
                            checked={decision === "APPROVED"}
                            onChange={() => setDecision("APPROVED")}
                          />
                          <span>Setujui Banding</span>
                        </label>
                        <label
                          htmlFor="decision-reject"
                          className={`flex items-center gap-2.5 p-3 min-h-[44px] rounded-[8px] border text-sm font-medium ${
                            decision === "REJECTED"
                              ? "border-[var(--risk-reject)] bg-[var(--risk-reject-bg)] text-[var(--risk-reject)]"
                              : "border-[var(--border-control)] bg-[var(--bg-deep)] text-[var(--text-primary)]"
                          }`}
                        >
                          <input
                            id="decision-reject"
                            type="radio"
                            name="appeal-decision"
                            value="REJECTED"
                            checked={decision === "REJECTED"}
                            onChange={() => setDecision("REJECTED")}
                          />
                          <span>Tolak Banding</span>
                        </label>
                      </div>
                    </fieldset>

                    <div className="space-y-1.5">
                      <label htmlFor="reviewer-note" className="block text-sm font-medium">
                        Catatan Audit Reviewer (Wajib)
                      </label>
                      <textarea
                        id="reviewer-note"
                        rows={3}
                        placeholder="Tuliskan dasar pertimbangan keputusan untuk rekaman jejak audit..."
                        value={reviewerNote}
                        onChange={(e) => setReviewerNote(e.target.value)}
                        className="control-input text-sm"
                      />
                    </div>

                    {decideError && (
                      <p role="alert" className="text-xs text-[var(--risk-reject)]">
                        {decideError}
                      </p>
                    )}

                    <button type="submit" disabled={deciding} className="btn-primary">
                      {deciding ? "Menyimpan keputusan..." : "Simpan Keputusan Audit"}
                    </button>
                  </form>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)] pt-3 border-t border-[var(--border-subtle)]">
                    Keberatan Anda sedang menunggu tinjauan dari analis Credit Reviewer atau Admin
                    MLOps.
                  </p>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
