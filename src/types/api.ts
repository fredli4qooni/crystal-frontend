export type UserRole = "frontliner" | "reviewer" | "admin";

export type RiskTier = "APPROVE" | "MANUAL_REVIEW" | "REJECT";

export type AppealStatus = "PENDING" | "APPROVED" | "REJECTED";

export type DriftStatus = "NORMAL" | "WARNING" | "CRITICAL";

export type RetrainState = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";

export type ContributionDirection = "INCREASE_RISK" | "DECREASE_RISK";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: AuthUser;
}

export interface CreditFeatures {
  limit_bal: number;
  sex: number;
  education: number;
  marriage: number;
  age: number;
  pay_0: number;
  pay_2: number;
  pay_3: number;
  pay_4: number;
  pay_5: number;
  pay_6: number;
  bill_amt1: number;
  bill_amt2: number;
  bill_amt3: number;
  bill_amt4: number;
  bill_amt5: number;
  bill_amt6: number;
  pay_amt1: number;
  pay_amt2: number;
  pay_amt3: number;
  pay_amt4: number;
  pay_amt5: number;
  pay_amt6: number;
}

export interface ScoreRequest {
  full_name?: string;
  nik?: string;
  account_number?: string;
  include_explanation?: boolean;
  features: CreditFeatures;
}

export interface MaskedPII {
  full_name_masked: string;
  nik_masked: string;
  account_masked: string;
}

export interface ShapExplanation {
  feature_name: string;
  label_id: string;
  impact_value: number;
  direction: ContributionDirection;
  explanation_id: string;
}

export interface ScoreResponse {
  application_id: string;
  trace_id: string;
  masked_pii: MaskedPII;
  model_version: string;
  model_lane: string;
  default_probability: number;
  risk_tier: RiskTier;
  approve_threshold: number;
  reject_threshold: number;
  explanations: ShapExplanation[];
  inference_latency_ms: number;
  gateway_latency_ms: number;
  cache_hit: boolean;
}

export interface BatchScoreRequest {
  model_lane: "champion" | "challenger";
  items: CreditFeatures[];
}

export interface BatchScoreItemResult {
  request_id: string;
  default_probability: number;
  risk_tier: RiskTier;
}

export interface BatchScoreResponse {
  batch_id: string;
  model_version: string;
  model_lane: string;
  item_count: number;
  tier_summary: Record<RiskTier, number>;
  total_latency_ms: number;
  throughput_per_sec: number;
  results: BatchScoreItemResult[];
}

export interface CreditApplication {
  id: string;
  trace_id: string;
  applicant_name_masked: string;
  nik_masked: string;
  account_masked: string;
  features: CreditFeatures;
  model_version: string;
  model_lane: string;
  default_probability: number;
  risk_tier: RiskTier;
  approve_threshold: number;
  reject_threshold: number;
  explanations?: ShapExplanation[];
  inference_latency_ms: number;
  cache_hit: boolean;
  created_by: string;
  created_at: string;
}

export interface Appeal {
  id: string;
  application_id: string;
  submitted_by: string;
  applicant_reason: string;
  status: AppealStatus;
  reviewer_id?: string;
  decision?: "APPROVED" | "REJECTED";
  reviewer_note?: string;
  created_at: string;
  updated_at: string;
  risk_tier?: RiskTier;
  default_probability?: number;
  model_version?: string;
  nik_masked?: string;
  decided_at?: string;
}

export interface AuditLog {
  id: string;
  trace_id: string;
  actor_id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface TelemetrySnapshot {
  total_requests: number;
  scoring_requests: number;
  cache_hits: number;
  cache_misses: number;
  cache_hit_rate: number;
  champion_requests: number;
  challenger_requests: number;
  latency_p50_ms: number;
  latency_p95_ms: number;
  latency_p99_ms: number;
  sample_count: number;
  audit_dropped: number;
}

export interface CanaryConfig {
  champion_version: string;
  challenger_version: string;
  canary_percent: number;
  updated_by: string;
  updated_at: string;
}

export interface FeatureDrift {
  feature_name: string;
  label_id: string;
  psi: number;
  baseline_mean: number;
  current_mean: number;
  status: DriftStatus;
}

export interface DriftAnalysisPayload {
  snapshot_id: string;
  scenario: string;
  model_version: string;
  overall_psi: number;
  score_drift_psi: number;
  status: DriftStatus;
  diagnosis_id: string;
  recommended_action_id: string;
  retrain_recommended: boolean;
  sample_count: number;
  feature_drifts: FeatureDrift[];
  evaluated_at: string;
}

export interface DriftSnapshot {
  id: string;
  scenario: string;
  model_version: string;
  overall_psi: number;
  score_drift_psi: number;
  status: DriftStatus;
  retrain_recommended: boolean;
  payload: DriftAnalysisPayload;
  created_at: string;
}

export interface OverviewResponse {
  telemetry: TelemetrySnapshot;
  circuit_state: string;
  ml_status: string;
  loaded_models: string[];
  canary_config: CanaryConfig | null;
  pending_appeals: number;
  latest_drift: DriftSnapshot | null;
  recent_audits: AuditLog[];
}

export interface ConfusionMatrix {
  tn: number;
  fp: number;
  fn: number;
  tp: number;
}

export interface EvaluationMetrics {
  recall: number;
  precision: number;
  f1: number;
  roc_auc: number;
  pr_auc: number;
  accuracy: number;
  confusion_matrix: ConfusionMatrix;
  approve_threshold: number;
  reject_threshold: number;
}

export interface ModelBenchmark {
  native_p50_ms: number;
  native_p95_ms: number;
  native_p99_ms: number;
  onnx_p50_ms: number;
  onnx_p95_ms: number;
  onnx_p99_ms: number;
  native_batch500_ms: number;
  onnx_batch500_ms: number;
  onnx_throughput_per_sec: number;
  onnx_max_abs_diff: number;
}

export interface ModelSummaryItem {
  model_version: string;
  model_name: string;
  architecture: string;
  role: string;
  test_metrics: EvaluationMetrics | null;
  benchmark: ModelBenchmark | null;
}

export interface ModelCardResponse {
  model_version: string;
  model_name: string;
  dataset_name: string;
  total_rows: number;
  train_rows: number;
  val_rows: number;
  test_rows: number;
  positive_rate: number;
  intended_use_id: string;
  limitations_id: string;
  ethical_considerations_id: string;
  test_metrics: EvaluationMetrics | null;
  benchmark: ModelBenchmark | null;
  all_models: ModelSummaryItem[];
  generated_at: string;
}

export interface GroupFairnessMetric {
  attribute: string;
  group_label: string;
  sample_count: number;
  positive_label_rate: number;
  selection_rate: number;
  true_positive_rate: number;
  false_positive_rate: number;
  equal_opportunity_gap: number;
  meets_threshold: boolean;
}

export interface ProxyCorrelation {
  sensitive_attribute: string;
  feature_name: string;
  feature_label_id: string;
  correlation: number;
  risk_level: string;
}

export interface FairnessAuditResponse {
  model_version: string;
  overall_recall: number;
  max_equal_opportunity_gap: number;
  max_subgroup_recall_drop: number;
  fairness_gate_passed: boolean;
  gate_reason_id: string;
  group_metrics: GroupFairnessMetric[];
  proxy_correlations: ProxyCorrelation[];
  evaluated_at: string;
}

export interface RetrainTriggerResponse {
  job_id: string;
  state: RetrainState;
  message: string;
}

export interface RetrainStatusResponse {
  job_id: string;
  state: RetrainState;
  progress_percent: number;
  stage_message: string;
  candidate_version: string;
  candidate_metrics: EvaluationMetrics | null;
  champion_metrics: EvaluationMetrics | null;
  fairness_gate_passed: boolean;
  error_message: string;
  updated_at: string;
}

export interface PromoteResponse {
  promoted: boolean;
  previous_champion: string;
  new_champion: string;
  fairness_gate_passed: boolean;
  message: string;
}

export interface RollbackResponse {
  rolled_back: boolean;
  previous_champion: string;
  active_champion: string;
  message: string;
}
