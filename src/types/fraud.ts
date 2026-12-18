export type ModelId =
  | 'random_forest'
  | 'neural_network'
  | 'gradient_boosting'
  | 'svm'
  | 'decision_tree'
  | 'logistic_regression';

export type SamplingStrategy = 'smote' | 'undersampling' | 'none';

export type MerchantCategory =
  | 'retail'
  | 'dining'
  | 'electronics'
  | 'travel'
  | 'crypto_digital'
  | 'wire_cash'
  | 'groceries'
  | 'fuel';

export type RiskDecision = 'legitimate' | 'review' | 'fraudulent';

export type ReviewStatus = 'unreviewed' | 'confirmed_fraud' | 'false_positive';

export interface TransactionInput {
  cardholderName: string;
  cardLast4: string;
  merchant: string;
  merchantCategory: MerchantCategory;
  amount: number;
  hourOfDay: number;
  distanceFromHomeKm: number;
  distanceFromLastTxKm: number;
  txVelocity1h: number;
  amountRatioToAvg: number;
  isForeign: boolean;
  isOnline: boolean;
  pinVerified: boolean;
  modelId?: ModelId;
}

export interface ModelVote {
  modelId: ModelId;
  modelName: string;
  probability: number;
  flagged: boolean;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  valueDisplay: string;
  impact: number;
  direction: 'risk' | 'safe';
}

export interface TerminalCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface TerminalCheckResult {
  passed: boolean;
  checks: TerminalCheckItem[];
}

export interface ScoredTransaction extends TransactionInput {
  id: string;
  timestamp: string;
  selectedModelId: ModelId;
  selectedModelName: string;
  probability: number;
  decision: RiskDecision;
  terminalCheck: TerminalCheckResult;
  modelVotes: ModelVote[];
  featureContributions: FeatureContribution[];
  reviewStatus: ReviewStatus;
  reviewNotes?: string;
  source: 'live' | 'batch' | 'seed';
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface RocPoint {
  fpr: number;
  tpr: number;
}

export interface ModelMetrics {
  id: ModelId;
  name: string;
  dataType: string;
  description: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  specificity: number;
  rocAuc: number;
  confusionMatrix: ConfusionMatrix;
  rocCurve: RocPoint[];
  trainTimeMs: number;
  paperBenchmarkAccuracy?: number;
}

export interface FeatureImportanceItem {
  key: string;
  label: string;
  score: number;
  description: string;
}

export interface PipelineConfig {
  samplingStrategy: SamplingStrategy;
  trainSplitRatio: number;
  featureScaling: boolean;
  totalSamples: number;
  rawFraudCount: number;
  rawLegitCount: number;
  balancedTrainFraud: number;
  balancedTrainLegit: number;
  testSetSize: number;
  lastTrainedAt: string;
  trainingDurationMs: number;
  bestModelId: ModelId;
}

export interface OverviewResponse {
  pipeline: PipelineConfig;
  models: ModelMetrics[];
  featureImportances: FeatureImportanceItem[];
  ledgerSummary: {
    totalScanned: number;
    fraudulentCount: number;
    reviewCount: number;
    legitimateCount: number;
    confirmedFraudCount: number;
    falsePositiveCount: number;
    preventedLossUsd: number;
  };
  recentTransactions: ScoredTransaction[];
}

export interface BatchPredictResponse {
  batchId: string;
  processedAt: string;
  modelUsed: ModelId;
  preprocessingReport: {
    totalRowsReceived: number;
    validRowsProcessed: number;
    missingValuesImputed: number;
    duplicatesRemoved: number;
  };
  summary: {
    fraudulent: number;
    review: number;
    legitimate: number;
    totalVolumeUsd: number;
    flaggedVolumeUsd: number;
  };
  results: ScoredTransaction[];
}

export interface ResearchPaperData {
  title: string;
  institution: string;
  department: string;
  location: string;
  pdfPath: string;
  authors: Array<{
    order: string;
    name: string;
    email: string;
  }>;
  abstract: string;
  indexTerms: string[];
  tableOne: Array<{
    method: string;
    dataType: string;
    accuracy: number;
  }>;
  methodologyStages: Array<{
    step: number;
    title: string;
    summary: string;
  }>;
  fraudTaxonomy: Array<{
    category: string;
    subtypes: string[];
  }>;
  futureScope: Array<{
    title: string;
    detail: string;
  }>;
  references: Array<{
    id: number;
    citation: string;
  }>;
}
