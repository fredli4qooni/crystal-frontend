import { useCallback, useEffect, useMemo, useState } from "react";
import { FairnessComparisonChart } from "../components/charts/FairnessComparisonChart";
import { IconRefresh } from "../components/icons/CrystalIcons";
import { Pagination } from "../components/ui/Pagination";
import { StateNotice } from "../components/ui/StateNotice";
import { StatusBadge } from "../components/ui/StatusBadge";
import { api, ApiError } from "../lib/api";
import {
  formatDateTimeID,
  formatDecimal,
  formatMs,
  formatNumber,
  formatPercent,
} from "../lib/format";
import type { FairnessAuditResponse, ModelCardResponse } from "../types/api";

export function FairnessModelCardPage() {
  const [selectedModel, setSelectedModel] = useState("");
  const [modelCard, setModelCard] = useState<ModelCardResponse | null>(null);
  const [fairness, setFairness] = useState<FairnessAuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [groupPage, setGroupPage] = useState(1);
  const [groupPageSize, setGroupPageSize] = useState(6);
  const [proxyPage, setProxyPage] = useState(1);
  const [proxyPageSize, setProxyPageSize] = useState(6);

  const loadData = useCallback(async (version: string, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [cardRes, fairRes] = await Promise.all([
        api.modelCard(version || undefined, signal),
        api.fairness(version || undefined, signal),
      ]);
      setModelCard(cardRes);
      setFairness(fairRes);
      setGroupPage(1);
      setProxyPage(1);
      if (!version && cardRes.model_version) {
        setSelectedModel(cardRes.model_version);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat data Audit Fairness dan Model Card.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(selectedModel, controller.signal);
    return () => controller.abort();
  }, [selectedModel, loadData]);

  const paginatedGroups = useMemo(() => {
    const items = fairness?.group_metrics ?? [];
    const start = (groupPage - 1) * groupPageSize;
    return items.slice(start, start + groupPageSize);
  }, [fairness, groupPage, groupPageSize]);

  const paginatedProxies = useMemo(() => {
    const items = fairness?.proxy_correlations ?? [];
    const start = (proxyPage - 1) * proxyPageSize;
    return items.slice(start, start + proxyPageSize);
  }, [fairness, proxyPage, proxyPageSize]);

  const cm = modelCard?.test_metrics?.confusion_matrix;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <h1>Audit Fairness & Live Model Card</h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-3xl">
            Evaluasi keseimbangan Recall (Equal Opportunity), deteksi variabel proksi, dan
            dokumentasi Model Card langsung dari artefak dataset UCI nyata.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 shrink-0">
          {modelCard && modelCard.all_models.length > 0 && (
            <div className="space-y-1">
              <label htmlFor="model-select" className="block text-xs font-medium">
                Versi Model
              </label>
              <select
                id="model-select"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="control-input text-sm font-mono-tabular min-w-[180px]"
              >
                {modelCard.all_models.map((item) => (
                  <option key={item.model_version} value={item.model_version}>
                    {item.model_version} ({item.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadData(selectedModel)}
            disabled={loading}
            className="btn-secondary"
          >
            <IconRefresh className="w-4 h-4" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {loading && !modelCard && (
        <StateNotice
          variant="loading"
          title="Memuat Audit Fairness dan Model Card"
          description="Mengambil evaluasi subkelompok demografi, korelasi variabel proksi, serta metrik artefak evaluasi UCI."
        />
      )}

      {error && (
        <StateNotice
          variant="error"
          title="Gagal memuat dokumen evaluasi"
          description={error}
          actionLabel="Coba Muat Ulang"
          onAction={() => void loadData(selectedModel)}
        />
      )}

      {fairness && (
        <section className="panel-glow p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="space-y-1">
              <h2>Audit Keadilan Model (Equal Opportunity)</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Model: <span className="font-mono-tabular">{fairness.model_version}</span> |
                Dievaluasi: {formatDateTimeID(fairness.evaluated_at)}
              </p>
            </div>
            <StatusBadge
              value={fairness.fairness_gate_passed ? "PASS" : "BLOCK"}
              label={fairness.fairness_gate_passed ? "FAIRNESS GATE LULUS" : "DIBLOKIR GATE"}
            />
          </div>

          <dl className="panel-node grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 text-xs">
            <div>
              <dt className="text-[var(--text-secondary)]">Recall Keseluruhan (TPR)</dt>
              <dd className="font-mono-tabular text-xl font-medium text-[var(--text-heading)] mt-0.5">
                {formatPercent(fairness.overall_recall, 2)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Selisih Equal Opportunity Maks.</dt>
              <dd className="font-mono-tabular text-xl font-medium text-[var(--text-heading)] mt-0.5">
                {formatDecimal(fairness.max_equal_opportunity_gap, 4)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Penurunan Recall Subkelompok Maks.</dt>
              <dd className="font-mono-tabular text-xl font-medium text-[var(--text-heading)] mt-0.5">
                {formatDecimal(fairness.max_subgroup_recall_drop, 4)}
              </dd>
            </div>
          </dl>

          <p className="text-sm text-[var(--text-secondary)]">{fairness.gate_reason_id}</p>

          <FairnessComparisonChart
            groups={fairness.group_metrics}
            overallRecall={fairness.overall_recall}
          />

          <div className="border border-[var(--border-subtle)] rounded-[12px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead>
                  <tr className="bg-[var(--bg-deep)] border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                    <th scope="col" className="py-3 px-4">Atribut & Subkelompok</th>
                    <th scope="col" className="py-3 px-4">Sampel</th>
                    <th scope="col" className="py-3 px-4">Label Positif</th>
                    <th scope="col" className="py-3 px-4">Selection Rate</th>
                    <th scope="col" className="py-3 px-4">TPR (Recall)</th>
                    <th scope="col" className="py-3 px-4">FPR</th>
                    <th scope="col" className="py-3 px-4">EO Gap</th>
                    <th scope="col" className="py-3 px-4">Ambang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {paginatedGroups.map((g) => (
                    <tr key={`${g.attribute}-${g.group_label}`}>
                      <td className="py-2.5 px-4 font-normal text-[var(--text-heading)] whitespace-nowrap">
                        {g.attribute}: {g.group_label}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs">
                        {formatNumber(g.sample_count)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs">
                        {formatPercent(g.positive_label_rate, 1)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs">
                        {formatPercent(g.selection_rate, 1)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs font-medium text-[var(--text-heading)]">
                        {formatPercent(g.true_positive_rate, 1)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs">
                        {formatPercent(g.false_positive_rate, 1)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs">
                        {formatDecimal(g.equal_opportunity_gap, 4)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusBadge
                          value={g.meets_threshold ? "PASS" : "BLOCK"}
                          label={g.meets_threshold ? "Lulus" : "Melebihi Batas"}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              totalItems={fairness.group_metrics.length}
              currentPage={groupPage}
              pageSize={groupPageSize}
              pageSizeOptions={[6, 12]}
              itemLabel="subkelompok"
              onPageChange={setGroupPage}
              onPageSizeChange={setGroupPageSize}
            />
          </div>

          <div className="space-y-3 pt-2">
            <h3>Deteksi Korelasi Variabel Proksi</h3>
            <div className="border border-[var(--border-subtle)] rounded-[12px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="bg-[var(--bg-deep)] border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                      <th scope="col" className="py-3 px-4">Atribut Sensitif</th>
                      <th scope="col" className="py-3 px-4">Fitur Proksi</th>
                      <th scope="col" className="py-3 px-4">Korelasi</th>
                      <th scope="col" className="py-3 px-4">Tingkat Risiko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                    {paginatedProxies.map((p) => (
                      <tr key={`${p.sensitive_attribute}-${p.feature_name}`}>
                        <td className="py-2.5 px-4 font-mono-tabular text-xs">
                          {p.sensitive_attribute}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-normal text-[var(--text-heading)]">{p.feature_label_id}</span>
                          <span className="block font-mono-tabular text-xs text-[var(--text-secondary)]">
                            {p.feature_name}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-xs font-medium text-[var(--text-heading)]">
                          {formatDecimal(p.correlation, 4)}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusBadge value={p.risk_level} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                totalItems={fairness.proxy_correlations.length}
                currentPage={proxyPage}
                pageSize={proxyPageSize}
                pageSizeOptions={[6, 12]}
                itemLabel="korelasi proksi"
                onPageChange={setProxyPage}
                onPageSizeChange={setProxyPageSize}
              />
            </div>
          </div>
        </section>
      )}

      {modelCard && (
        <section className="panel-surface p-5 sm:p-6 space-y-6">
          <div className="border-b border-[var(--border-subtle)] pb-4 space-y-1">
            <h2>Live Model Card: {modelCard.model_name}</h2>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              Dataset: {modelCard.dataset_name} | Total: {formatNumber(modelCard.total_rows)} baris
              (Train {formatNumber(modelCard.train_rows)} / Val{" "}
              {formatNumber(modelCard.val_rows)} / Test {formatNumber(modelCard.test_rows)}) | Rasio
              gagal bayar: {formatPercent(modelCard.positive_rate, 2)}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 overflow-x-auto border border-[var(--border-subtle)] rounded-[6px]">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                    <th scope="col" className="py-3 px-4">Model & Peran</th>
                    <th scope="col" className="py-3 px-4">Recall</th>
                    <th scope="col" className="py-3 px-4">Precision</th>
                    <th scope="col" className="py-3 px-4">F1</th>
                    <th scope="col" className="py-3 px-4">ROC-AUC</th>
                    <th scope="col" className="py-3 px-4">PR-AUC</th>
                    <th scope="col" className="py-3 px-4">ONNX p95</th>
                    <th scope="col" className="py-3 px-4">Paritas Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {modelCard.all_models.map((item) => (
                    <tr
                      key={item.model_version}
                      className={
                        item.model_version === modelCard.model_version
                          ? "bg-[var(--brand-tint)]"
                          : ""
                      }
                    >
                      <td className="py-3 px-4">
                        <span className="block font-semibold text-[var(--text-primary)]">
                          {item.model_name}
                        </span>
                        <span className="block font-mono-tabular text-xs text-[var(--text-secondary)]">
                          {item.model_version} ({item.role})
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs font-semibold">
                        {formatPercent(item.test_metrics?.recall, 2)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs">
                        {formatPercent(item.test_metrics?.precision, 2)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs">
                        {formatPercent(item.test_metrics?.f1, 2)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs">
                        {formatPercent(item.test_metrics?.roc_auc, 2)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs">
                        {formatPercent(item.test_metrics?.pr_auc, 2)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap">
                        {formatMs(item.benchmark?.onnx_p95_ms, 4)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs whitespace-nowrap">
                        {item.benchmark?.onnx_max_abs_diff !== undefined
                          ? item.benchmark.onnx_max_abs_diff.toExponential(2)
                          : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {cm && (
              <div className="lg:col-span-4 panel-node p-4 space-y-3">
                <h3>Confusion Matrix (Data Uji)</h3>
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      True Negative (TN)
                    </span>
                    <span className="block font-mono-tabular text-lg font-medium text-[var(--text-heading)] mt-1">
                      {formatNumber(cm.tn)}
                    </span>
                  </div>
                  <div className="p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      False Positive (FP)
                    </span>
                    <span className="block font-mono-tabular text-lg font-medium text-[var(--text-heading)] mt-1">
                      {formatNumber(cm.fp)}
                    </span>
                  </div>
                  <div className="p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      False Negative (FN)
                    </span>
                    <span className="block font-mono-tabular text-lg font-medium text-[var(--text-heading)] mt-1">
                      {formatNumber(cm.fn)}
                    </span>
                  </div>
                  <div className="p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      True Positive (TP)
                    </span>
                    <span className="block font-mono-tabular text-lg font-medium text-[var(--text-heading)] mt-1">
                      {formatNumber(cm.tp)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-[var(--border-subtle)]">
            <div className="space-y-1.5">
              <h3>Tujuan Penggunaan</h3>
              <p className="text-sm text-[var(--text-secondary)]">{modelCard.intended_use_id}</p>
            </div>
            <div className="space-y-1.5">
              <h3>Keterbatasan Model</h3>
              <p className="text-sm text-[var(--text-secondary)]">{modelCard.limitations_id}</p>
            </div>
            <div className="space-y-1.5">
              <h3>Pertimbangan Etika & Tata Kelola</h3>
              <p className="text-sm text-[var(--text-secondary)]">
                {modelCard.ethical_considerations_id}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
