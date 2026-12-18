import type {
  BatchPredictResponse,
  FeatureImportanceItem,
  ModelId,
  ModelMetrics,
  OverviewResponse,
  PipelineConfig,
  ResearchPaperData,
  ReviewStatus,
  SamplingStrategy,
  ScoredTransaction,
  TransactionInput,
} from '../types/fraud.ts';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // fallback to status message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchOverview(): Promise<OverviewResponse> {
  const res = await fetch('/api/overview');
  return handleResponse<OverviewResponse>(res);
}

export async function fetchModels(): Promise<{
  pipeline: PipelineConfig;
  models: ModelMetrics[];
  featureImportances: FeatureImportanceItem[];
  paperTableOne: Array<{ method: string; dataType: string; accuracy: number }>;
}> {
  const res = await fetch('/api/models');
  return handleResponse(res);
}

export async function retrainPipeline(params: {
  samplingStrategy: SamplingStrategy;
  trainSplitRatio: number;
  featureScaling: boolean;
}): Promise<{
  pipeline: PipelineConfig;
  models: ModelMetrics[];
  featureImportances: FeatureImportanceItem[];
}> {
  const res = await fetch('/api/retrain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleResponse(res);
}

export async function predictTransaction(input: TransactionInput): Promise<ScoredTransaction> {
  const res = await fetch('/api/predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleResponse<ScoredTransaction>(res);
}

export async function batchPredictTransactions(params: {
  modelId: ModelId;
  transactions: Array<Partial<TransactionInput>>;
}): Promise<BatchPredictResponse> {
  const res = await fetch('/api/batch-predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleResponse<BatchPredictResponse>(res);
}

export async function fetchTransactions(params?: {
  decision?: string;
  reviewStatus?: string;
  search?: string;
  limit?: number;
}): Promise<{
  summary: OverviewResponse['ledgerSummary'];
  transactions: ScoredTransaction[];
}> {
  const qs = new URLSearchParams();
  if (params?.decision) qs.set('decision', params.decision);
  if (params?.reviewStatus) qs.set('reviewStatus', params.reviewStatus);
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));
  const res = await fetch(`/api/transactions?${qs.toString()}`);
  return handleResponse(res);
}

export async function submitTransactionReview(
  id: string,
  reviewStatus: ReviewStatus,
  reviewNotes?: string
): Promise<{
  transaction: ScoredTransaction;
  summary: OverviewResponse['ledgerSummary'];
}> {
  const res = await fetch(`/api/transactions/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewStatus, reviewNotes }),
  });
  return handleResponse(res);
}

export async function fetchResearchPaper(): Promise<ResearchPaperData> {
  const res = await fetch('/api/research');
  return handleResponse<ResearchPaperData>(res);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatSamplingLabel(strategy: SamplingStrategy): string {
  if (strategy === 'smote') return 'SMOTE Oversampling';
  if (strategy === 'undersampling') return 'Selective Undersampling';
  return 'Raw Imbalanced';
}
