import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { RiskThresholdBar } from "../components/charts/RiskThresholdBar";
import { ShapContributionChart } from "../components/charts/ShapContributionChart";
import { IconCheck, IconRefresh, IconShield } from "../components/icons/CrystalIcons";
import { Pagination } from "../components/ui/Pagination";
import { StateNotice } from "../components/ui/StateNotice";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  formatDateTimeID,
  formatMs,
  formatNumber,
  formatPercent,
  formatShortId,
} from "../lib/format";
import type {
  BatchScoreResponse,
  CreditApplication,
  CreditFeatures,
  ScoreResponse,
} from "../types/api";

const PRESET_LOW_RISK: CreditFeatures = {
  limit_bal: 250000,
  sex: 2,
  education: 1,
  marriage: 1,
  age: 35,
  pay_0: -1,
  pay_2: -1,
  pay_3: -1,
  pay_4: -1,
  pay_5: -1,
  pay_6: -1,
  bill_amt1: 18000,
  bill_amt2: 16500,
  bill_amt3: 15000,
  bill_amt4: 14200,
  bill_amt5: 13800,
  bill_amt6: 12000,
  pay_amt1: 18000,
  pay_amt2: 16500,
  pay_amt3: 15000,
  pay_amt4: 14200,
  pay_amt5: 13800,
  pay_amt6: 12000,
};

const PRESET_REVIEW: CreditFeatures = {
  limit_bal: 80000,
  sex: 1,
  education: 2,
  marriage: 2,
  age: 29,
  pay_0: 0,
  pay_2: 0,
  pay_3: 1,
  pay_4: 0,
  pay_5: 0,
  pay_6: 0,
  bill_amt1: 58000,
  bill_amt2: 56000,
  bill_amt3: 54500,
  bill_amt4: 53000,
  bill_amt5: 51000,
  bill_amt6: 49000,
  pay_amt1: 2500,
  pay_amt2: 2000,
  pay_amt3: 1800,
  pay_amt4: 2200,
  pay_amt5: 2000,
  pay_amt6: 1900,
};

const PRESET_HIGH_RISK: CreditFeatures = {
  limit_bal: 50000,
  sex: 1,
  education: 3,
  marriage: 2,
  age: 26,
  pay_0: 2,
  pay_2: 2,
  pay_3: 2,
  pay_4: 2,
  pay_5: 2,
  pay_6: 1,
  bill_amt1: 48500,
  bill_amt2: 47900,
  bill_amt3: 47200,
  bill_amt4: 46800,
  bill_amt5: 45900,
  bill_amt6: 44800,
  pay_amt1: 0,
  pay_amt2: 500,
  pay_amt3: 0,
  pay_amt4: 400,
  pay_amt5: 0,
  pay_amt6: 500,
};

const PAY_STATUS_OPTIONS = [
  { value: -2, label: "-2 (Tidak ada transaksi)" },
  { value: -1, label: "-1 (Lunas tepat waktu)" },
  { value: 0, label: "0 (Kredit bergulir normal)" },
  { value: 1, label: "1 (Tunggak 1 bulan)" },
  { value: 2, label: "2 (Tunggak 2 bulan)" },
  { value: 3, label: "3 (Tunggak 3 bulan)" },
  { value: 4, label: "4 (Tunggak 4 bulan)" },
];

const PAY_KEYS: Array<{ key: keyof CreditFeatures; label: string }> = [
  { key: "pay_0", label: "Status Bulan 1 (PAY_0)" },
  { key: "pay_2", label: "Status Bulan 2 (PAY_2)" },
  { key: "pay_3", label: "Status Bulan 3 (PAY_3)" },
  { key: "pay_4", label: "Status Bulan 4 (PAY_4)" },
  { key: "pay_5", label: "Status Bulan 5 (PAY_5)" },
  { key: "pay_6", label: "Status Bulan 6 (PAY_6)" },
];

const BILL_KEYS: Array<{ key: keyof CreditFeatures; label: string }> = [
  { key: "bill_amt1", label: "Tagihan Bulan 1" },
  { key: "bill_amt2", label: "Tagihan Bulan 2" },
  { key: "bill_amt3", label: "Tagihan Bulan 3" },
  { key: "bill_amt4", label: "Tagihan Bulan 4" },
  { key: "bill_amt5", label: "Tagihan Bulan 5" },
  { key: "bill_amt6", label: "Tagihan Bulan 6" },
];

const PAY_AMT_KEYS: Array<{ key: keyof CreditFeatures; label: string }> = [
  { key: "pay_amt1", label: "Bayar Bulan 1" },
  { key: "pay_amt2", label: "Bayar Bulan 2" },
  { key: "pay_amt3", label: "Bayar Bulan 3" },
  { key: "pay_amt4", label: "Bayar Bulan 4" },
  { key: "pay_amt5", label: "Bayar Bulan 5" },
  { key: "pay_amt6", label: "Bayar Bulan 6" },
];

function generateBatchItems(count: number): CreditFeatures[] {
  const bases = [PRESET_LOW_RISK, PRESET_REVIEW, PRESET_HIGH_RISK];
  return Array.from({ length: count }, (_, idx) => {
    const base = bases[idx % bases.length];
    const factor = 0.85 + ((idx % 7) * 0.06);
    return {
      ...base,
      limit_bal: Math.round(base.limit_bal * factor),
      age: Math.min(72, Math.max(21, base.age + (idx % 11) - 4)),
      bill_amt1: Math.round(base.bill_amt1 * factor),
      pay_amt1: Math.round(base.pay_amt1 * factor),
    };
  });
}

export function ScoringPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"single" | "batch">("single");

  const [fullName, setFullName] = useState("");
  const [nik, setNik] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [features, setFeatures] = useState<CreditFeatures>(PRESET_REVIEW);

  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [result, setResult] = useState<ScoreResponse | null>(null);

  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState("");
  const [appealBusy, setAppealBusy] = useState(false);
  const [appealSuccessId, setAppealSuccessId] = useState<string | null>(null);
  const [appealError, setAppealError] = useState<string | null>(null);

  const [applications, setApplications] = useState<CreditApplication[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [appsPage, setAppsPage] = useState(1);
  const [appsPageSize, setAppsPageSize] = useState(5);

  const [batchLane, setBatchLane] = useState<"champion" | "challenger">("champion");
  const [batchSize, setBatchSize] = useState<number>(50);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<BatchScoreResponse | null>(null);
  const [batchPage, setBatchPage] = useState(1);
  const [batchPageSize, setBatchPageSize] = useState(10);

  const loadApplications = useCallback(async (signal?: AbortSignal) => {
    setAppsLoading(true);
    setAppsError(null);
    try {
      const res = await api.listApplications(100, signal);
      setApplications(res.items ?? []);
      setAppsPage(1);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setAppsError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat riwayat pengajuan kredit.",
      );
    } finally {
      setAppsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadApplications(controller.signal);
    return () => controller.abort();
  }, [loadApplications]);

  const updateFeature = (key: keyof CreditFeatures, raw: string) => {
    const parsed = Number(raw);
    setFeatures((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const applyPreset = (preset: CreditFeatures) => {
    setFeatures({ ...preset });
    setScoreError(null);
  };

  const handleScoreSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setScoreError(null);
    setAppealOpen(false);
    setAppealSuccessId(null);
    setAppealError(null);
    setScoring(true);
    try {
      const res = await api.score({
        full_name: fullName.trim() || undefined,
        nik: nik.trim() || undefined,
        account_number: accountNumber.trim() || undefined,
        include_explanation: true,
        features,
      });
      setResult(res);
      void loadApplications();
    } catch (err) {
      setScoreError(
        err instanceof ApiError
          ? err.message
          : "Gagal menjalankan penilaian risiko kredit.",
      );
    } finally {
      setScoring(false);
    }
  };

  const handleAppealSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!result) {
      return;
    }
    const reason = appealReason.trim();
    if (!reason) {
      setAppealError("Alasan keberatan wajib diisi sebelum mengirim banding.");
      return;
    }
    setAppealBusy(true);
    setAppealError(null);
    try {
      const created = await api.createAppeal(result.application_id, reason);
      setAppealSuccessId(created.id);
      setAppealReason("");
      setAppealOpen(false);
    } catch (err) {
      setAppealError(
        err instanceof ApiError ? err.message : "Gagal mengirim pengajuan keberatan.",
      );
    } finally {
      setAppealBusy(false);
    }
  };

  const handleBatchRun = async () => {
    setBatchBusy(true);
    setBatchError(null);
    try {
      const items = generateBatchItems(batchSize);
      const res = await api.batchScore({
        model_lane: batchLane,
        items,
      });
      setBatchResult(res);
      setBatchPage(1);
    } catch (err) {
      setBatchError(
        err instanceof ApiError ? err.message : "Gagal menjalankan batch benchmark ONNX.",
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const paginatedApps = useMemo(() => {
    const start = (appsPage - 1) * appsPageSize;
    return applications.slice(start, start + appsPageSize);
  }, [applications, appsPage, appsPageSize]);

  const paginatedBatchResults = useMemo(() => {
    if (!batchResult) return [];
    const start = (batchPage - 1) * batchPageSize;
    return batchResult.results.slice(start, start + batchPageSize);
  }, [batchResult, batchPage, batchPageSize]);

  const canSubmitAppeal =
    result !== null &&
    result.risk_tier !== "APPROVE" &&
    (user?.role === "frontliner" || user?.role === "admin");

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="border-b border-[var(--border-subtle)] pb-5 space-y-1">
        <h1>Simulasi Penilaian Kredit, PII Masking & SHAP</h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-3xl">
          Uji keputusan risiko untuk satu pengajuan beserta alasan SHAP berbahasa Indonesia atau
          ukur throughput batch inference ONNX Runtime melalui gRPC.
        </p>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Mode penilaian kredit"
        className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "single"}
          onClick={() => setActiveTab("single")}
          className={`relative min-h-[44px] px-4 rounded-[8px] text-sm font-medium border overflow-hidden transition-colors ${
            activeTab === "single"
              ? "bg-[var(--bg-deep)] text-[var(--text-heading)] border-[var(--brand)]"
              : "bg-[var(--bg-muted-shell)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-control)]"
          }`}
        >
          Penilaian Tunggal & SHAP
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "batch"}
          onClick={() => setActiveTab("batch")}
          className={`relative min-h-[44px] px-4 rounded-[8px] text-sm font-medium border overflow-hidden transition-colors ${
            activeTab === "batch"
              ? "bg-[var(--bg-deep)] text-[var(--text-heading)] border-[var(--brand)]"
              : "bg-[var(--bg-muted-shell)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-control)]"
          }`}
        >
          Batch Benchmark ONNX
        </button>
      </div>

      {activeTab === "single" ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Form Pengajuan */}
            <form
              onSubmit={handleScoreSubmit}
              className="xl:col-span-7 panel-surface p-5 sm:p-6 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2>Parameter Pengajuan (23 Fitur UCI)</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Pilih profil preset numerik UCI atau sesuaikan angka secara langsung.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyPreset(PRESET_LOW_RISK)}
                  className="btn-secondary text-xs"
                >
                  Profil Risiko Rendah (UCI)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(PRESET_REVIEW)}
                  className="btn-secondary text-xs"
                >
                  Profil Perlu Tinjauan (UCI)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(PRESET_HIGH_RISK)}
                  className="btn-secondary text-xs"
                >
                  Profil Tunggakan Tinggi (UCI)
                </button>
              </div>

              {scoreError && (
                <StateNotice
                  variant="error"
                  title="Penilaian gagal diproses"
                  description={scoreError}
                />
              )}

              {/* Grup 1: PII Opsional */}
              <fieldset className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <legend className="text-sm font-semibold text-[var(--text-primary)] pr-2 flex items-center gap-1.5">
                  <IconShield className="w-4 h-4 text-[var(--brand)]" />
                  <span>Data Pribadi Opsional (Uji Masking UU PDP)</span>
                </legend>
                <p className="text-xs text-[var(--text-secondary)]">
                  Kolom ini bersifat opsional. Gateway Go langsung menyamarkan nilai sebelum
                  mengirim ke gRPC ML Engine, Redis, maupun PostgreSQL.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="pii-name" className="block text-xs font-medium">
                      Nama Pemohon
                    </label>
                    <input
                      id="pii-name"
                      type="text"
                      placeholder="Nama pemohon (opsional)"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="control-input text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pii-nik" className="block text-xs font-medium">
                      NIK
                    </label>
                    <input
                      id="pii-nik"
                      type="text"
                      inputMode="numeric"
                      placeholder="16 digit NIK (opsional)"
                      value={nik}
                      onChange={(e) => setNik(e.target.value)}
                      className="control-input text-sm font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pii-acc" className="block text-xs font-medium">
                      Nomor Rekening
                    </label>
                    <input
                      id="pii-acc"
                      type="text"
                      inputMode="numeric"
                      placeholder="Nomor rekening (opsional)"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="control-input text-sm font-mono-tabular"
                    />
                  </div>
                </div>
              </fieldset>

              {/* Grup 2: Profil Kredit & Demografi */}
              <fieldset className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <legend className="text-sm font-semibold text-[var(--text-primary)] pr-2">
                  Profil Kredit & Demografi
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="f-limit-bal" className="block text-xs font-medium">
                      Limit Kredit (NT$)
                    </label>
                    <input
                      id="f-limit-bal"
                      type="number"
                      min={1000}
                      step={1000}
                      value={features.limit_bal}
                      onChange={(e) => updateFeature("limit_bal", e.target.value)}
                      className="control-input text-sm font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="f-age" className="block text-xs font-medium">
                      Usia (tahun)
                    </label>
                    <input
                      id="f-age"
                      type="number"
                      min={18}
                      max={100}
                      value={features.age}
                      onChange={(e) => updateFeature("age", e.target.value)}
                      className="control-input text-sm font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="f-sex" className="block text-xs font-medium">
                      Jenis Kelamin
                    </label>
                    <select
                      id="f-sex"
                      value={features.sex}
                      onChange={(e) => updateFeature("sex", e.target.value)}
                      className="control-input text-sm"
                    >
                      <option value={1}>1 - Laki-laki</option>
                      <option value={2}>2 - Perempuan</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="f-education" className="block text-xs font-medium">
                      Pendidikan
                    </label>
                    <select
                      id="f-education"
                      value={features.education}
                      onChange={(e) => updateFeature("education", e.target.value)}
                      className="control-input text-sm"
                    >
                      <option value={1}>1 - Pascasarjana</option>
                      <option value={2}>2 - Universitas</option>
                      <option value={3}>3 - SMA</option>
                      <option value={4}>4 - Lainnya</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="f-marriage" className="block text-xs font-medium">
                      Status Pernikahan
                    </label>
                    <select
                      id="f-marriage"
                      value={features.marriage}
                      onChange={(e) => updateFeature("marriage", e.target.value)}
                      className="control-input text-sm"
                    >
                      <option value={1}>1 - Menikah</option>
                      <option value={2}>2 - Lajang</option>
                      <option value={3}>3 - Lainnya</option>
                    </select>
                  </div>
                </div>
              </fieldset>

              {/* Grup 3: Riwayat Pembayaran */}
              <details open className="border-t border-[var(--border-subtle)] pt-4">
                <summary className="text-sm font-semibold text-[var(--text-primary)] select-none min-h-[36px] flex items-center">
                  Riwayat Status Pembayaran 6 Bulan Terakhir
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                  {PAY_KEYS.map((field) => (
                    <div key={field.key} className="space-y-1">
                      <label htmlFor={`f-${field.key}`} className="block text-xs font-medium">
                        {field.label}
                      </label>
                      <select
                        id={`f-${field.key}`}
                        value={features[field.key]}
                        onChange={(e) => updateFeature(field.key, e.target.value)}
                        className="control-input text-sm"
                      >
                        {PAY_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </details>

              {/* Grup 4: Tagihan & Pembayaran */}
              <details className="border-t border-[var(--border-subtle)] pt-4">
                <summary className="text-sm font-semibold text-[var(--text-primary)] select-none min-h-[36px] flex items-center">
                  Nominal Tagihan & Pembayaran 6 Bulan (NT$)
                </summary>
                <div className="space-y-4 mt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {BILL_KEYS.map((field) => (
                      <div key={field.key} className="space-y-1">
                        <label htmlFor={`f-${field.key}`} className="block text-xs font-medium">
                          {field.label}
                        </label>
                        <input
                          id={`f-${field.key}`}
                          type="number"
                          value={features[field.key]}
                          onChange={(e) => updateFeature(field.key, e.target.value)}
                          className="control-input text-sm font-mono-tabular"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-[var(--border-subtle)]">
                    {PAY_AMT_KEYS.map((field) => (
                      <div key={field.key} className="space-y-1">
                        <label htmlFor={`f-${field.key}`} className="block text-xs font-medium">
                          {field.label}
                        </label>
                        <input
                          id={`f-${field.key}`}
                          type="number"
                          min={0}
                          value={features[field.key]}
                          onChange={(e) => updateFeature(field.key, e.target.value)}
                          className="control-input text-sm font-mono-tabular"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </details>

              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-3">
                <button type="submit" disabled={scoring} className="btn-primary">
                  {scoring ? "Menghitung risiko..." : "Hitung Risiko Kredit"}
                </button>
              </div>
            </form>

            {/* Panel Hasil Keputusan */}
            <aside className="xl:col-span-5 space-y-5">
              {!result && !scoring && (
                <StateNotice
                  variant="empty"
                  title="Belum ada hasil penilaian aktif"
                  description="Lengkapi parameter fitur di sebelah kiri atau pilih salah satu preset numerik UCI, lalu tekan Hitung Risiko Kredit."
                />
              )}

              {scoring && (
                <StateNotice
                  variant="loading"
                  title="Memproses inferensi risiko kredit"
                  description="Gateway menyamarkan PII, memeriksa cache Redis, dan memanggil layanan ONNX gRPC beserta penjelasan SHAP."
                />
              )}

              {result && !scoring && (
                <div className="panel-glow p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="block text-xs font-normal text-[var(--text-secondary)]">
                        Probabilitas Gagal Bayar
                      </span>
                      <div className="font-mono-tabular text-3xl font-medium text-[var(--text-heading)]">
                        {formatPercent(result.default_probability, 2)}
                      </div>
                    </div>
                    <StatusBadge value={result.risk_tier} />
                  </div>

                  <RiskThresholdBar
                    probability={result.default_probability}
                    approveThreshold={result.approve_threshold}
                    rejectThreshold={result.reject_threshold}
                  />

                  <dl className="grid grid-cols-2 gap-3 pt-4 border-t border-[var(--border-subtle)] text-xs">
                    <div>
                      <dt className="text-[var(--text-secondary)]">Versi & Lane Model</dt>
                      <dd className="font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                        {result.model_version} ({result.model_lane})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-secondary)]">Status Cache Redis</dt>
                      <dd className="font-semibold text-[var(--text-primary)] mt-0.5">
                        {result.cache_hit ? "Cache Hit Redis" : "Inferensi ONNX Baru"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-secondary)]">Latensi Inferensi / Gateway</dt>
                      <dd className="font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                        {formatMs(result.inference_latency_ms, 2)} /{" "}
                        {formatMs(result.gateway_latency_ms, 2)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-secondary)]">Trace ID</dt>
                      <dd className="font-mono-tabular text-[var(--text-primary)] mt-0.5">
                        {formatShortId(result.trace_id, 14)}
                      </dd>
                    </div>
                  </dl>

                  {/* Bukti PII Masking */}
                  <div className="panel-node p-4 space-y-2">
                    <h3 className="text-xs font-medium text-[var(--text-heading)] flex items-center gap-1.5">
                      <IconShield className="w-4 h-4 text-[var(--brand-accent)]" />
                      <span>Pratinjau PII Ter-Masking (UU PDP)</span>
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <dt className="text-[var(--text-secondary)]">Nama</dt>
                        <dd className="font-mono-tabular text-[var(--text-primary)] break-all">
                          {result.masked_pii.full_name_masked || "(kosong)"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-secondary)]">NIK</dt>
                        <dd className="font-mono-tabular text-[var(--text-primary)] break-all">
                          {result.masked_pii.nik_masked || "(kosong)"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-secondary)]">Rekening</dt>
                        <dd className="font-mono-tabular text-[var(--text-primary)] break-all">
                          {result.masked_pii.account_masked || "(kosong)"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Aksi Pengajuan Keberatan */}
                  {appealSuccessId && (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 p-3.5 rounded-[6px] border border-[var(--risk-approve)] bg-[var(--risk-approve-bg)] text-xs text-[var(--risk-approve)]"
                    >
                      <IconCheck className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold block">
                          Keberatan berhasil diajukan (ID: {formatShortId(appealSuccessId, 10)}).
                        </span>
                        <Link
                          to="/appeals"
                          className="underline font-semibold underline-offset-2 mt-1 inline-block"
                        >
                          Pantau di Antrean Keberatan
                        </Link>
                      </div>
                    </div>
                  )}

                  {canSubmitAppeal && !appealSuccessId && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                      {!appealOpen ? (
                        <button
                          type="button"
                          onClick={() => setAppealOpen(true)}
                          className="btn-secondary w-full text-sm"
                        >
                          Ajukan Keberatan Manusia (Pasal 10 UU PDP)
                        </button>
                      ) : (
                        <form onSubmit={handleAppealSubmit} className="space-y-3">
                          <label
                            htmlFor="appeal-reason"
                            className="block text-xs font-semibold text-[var(--text-primary)]"
                          >
                            Alasan Keberatan Pemohon
                          </label>
                          <textarea
                            id="appeal-reason"
                            rows={3}
                            placeholder="Jelaskan bukti tambahan atau klarifikasi pembayaran yang perlu ditinjau petugas..."
                            value={appealReason}
                            onChange={(e) => setAppealReason(e.target.value)}
                            className="control-input text-sm"
                          />
                          {appealError && (
                            <p role="alert" className="text-xs text-[var(--risk-reject)]">
                              {appealError}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button type="submit" disabled={appealBusy} className="btn-primary text-sm">
                              {appealBusy ? "Mengirim..." : "Kirim Keberatan"}
                            </button>
                            <button
                              type="button"
                              disabled={appealBusy}
                              onClick={() => setAppealOpen(false)}
                              className="btn-secondary text-sm"
                            >
                              Batal
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Penjelasan SHAP */}
                  <div className="pt-4 border-t border-[var(--border-subtle)]">
                    <ShapContributionChart explanations={result.explanations} />
                  </div>
                </div>
              )}
            </aside>
          </div>

          {/* Riwayat Pengajuan */}
          <section className="panel-surface overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2>Riwayat Penilaian Terbaru</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {user?.role === "frontliner"
                    ? "Menampilkan pengajuan kredit yang Anda proses."
                    : `Menarik hingga 100 pengajuan kredit terakhir di gateway (${applications.length} termuat).`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadApplications()}
                disabled={appsLoading}
                className="btn-secondary text-sm"
              >
                <IconRefresh className="w-4 h-4" />
                <span>Muat Ulang</span>
              </button>
            </div>

            {appsLoading && applications.length === 0 ? (
              <div className="p-6">
                <StateNotice
                  variant="loading"
                  title="Memuat riwayat pengajuan"
                  description="Mengambil daftar hasil skor terbaru dari penyimpanan gateway."
                />
              </div>
            ) : appsError ? (
              <div className="p-6">
                <StateNotice
                  variant="error"
                  title="Gagal memuat riwayat pengajuan"
                  description={appsError}
                  actionLabel="Coba Muat Ulang"
                  onAction={() => void loadApplications()}
                />
              </div>
            ) : applications.length === 0 ? (
              <div className="p-6">
                <StateNotice
                  variant="empty"
                  title="Belum ada riwayat pengajuan"
                  description="Jalankan simulasi penilaian kredit pada formulir di atas untuk menyimpan hasil pertama."
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead>
                      <tr className="bg-[var(--bg-deep)] border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                        <th scope="col" className="py-3 px-4">Waktu (WIB)</th>
                        <th scope="col" className="py-3 px-4">NIK Ter-Masking</th>
                        <th scope="col" className="py-3 px-4">Keputusan</th>
                        <th scope="col" className="py-3 px-4">Probabilitas</th>
                        <th scope="col" className="py-3 px-4">Model & Lane</th>
                        <th scope="col" className="py-3 px-4">Cache</th>
                        <th scope="col" className="py-3 px-4">Latensi ML</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                      {paginatedApps.map((app) => (
                        <tr key={app.id} className="hover:bg-[var(--bg-subtle)]">
                          <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap text-[var(--text-secondary)]">
                            {formatDateTimeID(app.created_at)}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap">
                            {app.nik_masked || "-"}
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge value={app.risk_tier} />
                          </td>
                          <td className="py-3 px-4 font-mono-tabular font-medium">
                            {formatPercent(app.default_probability, 2)}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap">
                            {app.model_version} ({app.model_lane})
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            {app.cache_hit ? "Cache Hit" : "Inferensi Baru"}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap">
                            {formatMs(app.inference_latency_ms, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  totalItems={applications.length}
                  currentPage={appsPage}
                  pageSize={appsPageSize}
                  pageSizeOptions={[5, 10, 25]}
                  itemLabel="pengajuan"
                  onPageChange={setAppsPage}
                  onPageSizeChange={setAppsPageSize}
                />
              </>
            )}
          </section>
        </div>
      ) : (
        /* Tab Batch Benchmark */
        <div className="space-y-6">
          <section className="panel-surface p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h2>Uji Throughput Batch Inference ONNX Runtime</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Mengirim sekumpulan variasi profil numerik dataset UCI dalam satu panggilan gRPC
                BatchScore untuk mengukur latensi total dan kapasitas req/detik.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="space-y-1.5">
                <label htmlFor="batch-lane" className="block text-sm font-medium">
                  Lane Model
                </label>
                <select
                  id="batch-lane"
                  value={batchLane}
                  onChange={(e) => setBatchLane(e.target.value as "champion" | "challenger")}
                  className="control-input text-sm"
                >
                  <option value="champion">Champion (aktif)</option>
                  <option value="challenger">Challenger (kandidat)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="batch-size" className="block text-sm font-medium">
                  Jumlah Pengajuan
                </label>
                <select
                  id="batch-size"
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  className="control-input text-sm font-mono-tabular"
                >
                  <option value={50}>50 pengajuan</option>
                  <option value={200}>200 pengajuan</option>
                  <option value={500}>500 pengajuan</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => void handleBatchRun()}
                disabled={batchBusy}
                className="btn-primary w-full"
              >
                {batchBusy ? "Menjalankan batch..." : "Jalankan Batch Benchmark"}
              </button>
            </div>
          </section>

          {batchError && (
            <StateNotice
              variant="error"
              title="Batch benchmark gagal"
              description={batchError}
              actionLabel="Coba Lagi"
              onAction={() => void handleBatchRun()}
            />
          )}

          {batchBusy && (
            <StateNotice
              variant="loading"
              title={`Memproses ${batchSize} pengajuan secara vectorized`}
              description="Menunggu respons BatchScore dari layanan ONNX gRPC."
            />
          )}

          {batchResult && !batchBusy && (
            <section className="panel-surface overflow-hidden">
              <div className="p-5 sm:p-6 space-y-5 border-b border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2>Hasil Batch Benchmark</h2>
                  <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                    Batch ID: {batchResult.batch_id} | Model: {batchResult.model_version} (
                    {batchResult.model_lane})
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 pt-3 border-t border-[var(--border-subtle)]">
                  <div>
                    <span className="block text-xs text-[var(--text-secondary)]">Total Latensi</span>
                    <span className="block mt-1 font-mono-tabular text-xl font-bold">
                      {formatMs(batchResult.total_latency_ms, 2)}
                    </span>
                  </div>
                  <div className="panel-node p-4 space-y-1">
                    <span className="block text-xs text-[var(--text-secondary)]">Throughput</span>
                    <span className="block font-mono-tabular text-xl font-medium text-[var(--brand-accent)]">
                      {formatNumber(Math.round(batchResult.throughput_per_sec))} req/dtk
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-[var(--text-secondary)]">APPROVE</span>
                    <span className="block mt-1 font-mono-tabular text-xl font-bold text-[var(--risk-approve)]">
                      {formatNumber(batchResult.tier_summary.APPROVE ?? 0)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-[var(--text-secondary)]">MANUAL_REVIEW</span>
                    <span className="block mt-1 font-mono-tabular text-xl font-bold text-[var(--risk-review)]">
                      {formatNumber(batchResult.tier_summary.MANUAL_REVIEW ?? 0)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-[var(--text-secondary)]">REJECT</span>
                    <span className="block mt-1 font-mono-tabular text-xl font-bold text-[var(--risk-reject)]">
                      {formatNumber(batchResult.tier_summary.REJECT ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[480px]">
                  <thead>
                    <tr className="bg-[var(--bg-deep)] border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                      <th scope="col" className="py-3 px-4">Request ID</th>
                      <th scope="col" className="py-3 px-4">Probabilitas</th>
                      <th scope="col" className="py-3 px-4">Keputusan Risiko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                    {paginatedBatchResults.map((item) => (
                      <tr key={item.request_id}>
                        <td className="py-2.5 px-4 font-mono-tabular text-xs text-[var(--text-secondary)]">
                          {item.request_id}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular font-medium">
                          {formatPercent(item.default_probability, 2)}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusBadge value={item.risk_tier} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                totalItems={batchResult.results.length}
                currentPage={batchPage}
                pageSize={batchPageSize}
                pageSizeOptions={[10, 25, 50]}
                itemLabel="hasil batch"
                onPageChange={setBatchPage}
                onPageSizeChange={setBatchPageSize}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
