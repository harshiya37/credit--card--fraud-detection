import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatSamplingLabel, retrainPipeline } from '../lib/api.ts';
import type {
  FeatureImportanceItem,
  ModelId,
  ModelMetrics,
  PipelineConfig,
  SamplingStrategy,
} from '../types/fraud.ts';

interface ModelLabViewProps {
  pipeline: PipelineConfig;
  models: ModelMetrics[];
  featureImportances: FeatureImportanceItem[];
  onPipelineRetrained: (data: {
    pipeline: PipelineConfig;
    models: ModelMetrics[];
    featureImportances: FeatureImportanceItem[];
  }) => void;
}

const PAPER_TABLE_ONE = [
  { method: 'Random Forest', dataType: 'Structured', accuracy: 94.2 },
  { method: 'Neural Networks', dataType: 'Sequential', accuracy: 97.8 },
  { method: 'Gradient Boosting', dataType: 'Mixed', accuracy: 96.5 },
];

export function ModelLabView({
  pipeline,
  models,
  onPipelineRetrained,
}: ModelLabViewProps) {
  const [sampling, setSampling] = useState<SamplingStrategy>(pipeline.samplingStrategy);
  const [splitRatio, setSplitRatio] = useState<number>(pipeline.trainSplitRatio);
  const [scaling, setScaling] = useState<boolean>(pipeline.featureScaling);
  const [retraining, setRetraining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedModelId, setSelectedModelId] = useState<ModelId>(pipeline.bestModelId);

  const selectedModel = models.find((m) => m.id === selectedModelId) ?? models[0];

  const handleRetrain = async () => {
    setRetraining(true);
    setError(null);
    try {
      const updated = await retrainPipeline({
        samplingStrategy: sampling,
        trainSplitRatio: splitRatio,
        featureScaling: scaling,
      });
      onPipelineRetrained(updated);
      setSelectedModelId(updated.pipeline.bestModelId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrain pipeline.');
    } finally {
      setRetraining(false);
    }
  };

  // Merge top 3 models + selected model ROC curve onto shared threshold index
  const rocPoints = selectedModel.rocCurve.map((pt, idx) => ({
    index: idx,
    fpr: Number((pt.fpr * 100).toFixed(1)),
    selectedTpr: Number((pt.tpr * 100).toFixed(1)),
    baseline: Number((pt.fpr * 100).toFixed(1)),
  }));

  const cm = selectedModel.confusionMatrix;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Comparative Evaluation · Class Imbalance Controls · POST /api/retrain
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Machine Learning Model Lab
        </h1>
      </div>

      {/* Live Backend Retraining Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Class Imbalance &amp; Preprocessing Controls
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Retrain all 6 backend classifiers live to observe how SMOTE oversampling and scaling impact Recall and F1-Score
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Last run: {pipeline.trainingDurationMs} ms · {formatSamplingLabel(pipeline.samplingStrategy)}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 items-end">
          {/* Sampling Strategy Segmented Buttons */}
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-700">
              Class Imbalance Strategy (Training Fold Only)
            </label>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1">
              {(
                [
                  { id: 'smote', label: 'SMOTE' },
                  { id: 'undersampling', label: 'Undersample' },
                  { id: 'none', label: 'Raw Imbalanced' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSampling(opt.id)}
                  className={`rounded px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    sampling === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Train / Test Split */}
          <div className="lg:col-span-3">
            <label htmlFor="splitSelect" className="block text-xs font-medium text-slate-700">
              Train / Test Split Ratio
            </label>
            <select
              id="splitSelect"
              value={splitRatio}
              onChange={(e) => setSplitRatio(Number(e.target.value))}
              className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value={0.7}>70% Train / 30% Test</option>
              <option value={0.8}>80% Train / 20% Test</option>
              <option value={0.85}>85% Train / 15% Test</option>
            </select>
          </div>

          {/* Feature Scaling Toggle */}
          <div className="lg:col-span-2">
            <label className="flex items-center gap-2.5 rounded-md border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={scaling}
                onChange={(e) => setScaling(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Z-Score Scale
            </label>
          </div>

          {/* Retrain CTA */}
          <div className="lg:col-span-2">
            <button
              type="button"
              disabled={retraining}
              onClick={handleRetrain}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {retraining ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Training...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retrain Models
                </>
              )}
            </button>
          </div>
        </div>

        {/* Fold Breakdown Summary */}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
          <span>
            Raw dataset:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {pipeline.rawLegitCount} legit / {pipeline.rawFraudCount} fraud
            </strong>
          </span>
          <span>
            Active training fold:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {pipeline.balancedTrainLegit} legit / {pipeline.balancedTrainFraud} fraud
            </strong>
          </span>
          <span>
            Untouched test fold:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {pipeline.testSetSize} transactions
            </strong>
          </span>
        </div>

        {error && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}
      </section>

      {/* Comparative Evaluation Matrix */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Live Multi-Model Benchmark Matrix
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Click any model row to inspect its Confusion Matrix and ROC curve below
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-6 py-3">Algorithm</th>
                <th className="px-4 py-3">Data Type</th>
                <th className="px-4 py-3 text-right">Accuracy</th>
                <th className="px-4 py-3 text-right">Precision</th>
                <th className="px-4 py-3 text-right">Recall</th>
                <th className="px-4 py-3 text-right">F1-Score</th>
                <th className="px-4 py-3 text-right">ROC-AUC</th>
                <th className="px-6 py-3 text-right">Train Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {models.map((m) => {
                const isSelected = m.id === selectedModel.id;
                const isChampion = m.id === pipeline.bestModelId;
                return (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedModelId(m.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-6 py-3">
                      <div className="font-semibold text-slate-900">
                        {m.name}
                        {isChampion && (
                          <span className="ml-2 text-xs font-semibold text-blue-700">
                            · Top F1
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 max-w-md truncate">{m.description}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {m.dataType}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                      {m.accuracy.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {m.precision.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums">
                      {m.recall.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {m.f1Score.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {m.rocAuc.toFixed(2)}%
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {m.trainTimeMs} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confusion Matrix + ROC Curve + Paper Table I Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
        {/* Confusion Matrix */}
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              Confusion Matrix — {selectedModel.name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Test-set breakdown of false positives vs. missed fraud (false negatives)
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 flex-1">
            <div className="rounded-md border border-emerald-200 bg-emerald-50/50 p-4 flex flex-col justify-between">
              <span className="text-xs font-semibold text-emerald-800">True Positive (TP)</span>
              <span className="mt-2 font-mono text-2xl font-bold text-emerald-900 tabular-nums">
                {cm.tp}
              </span>
              <span className="mt-1 text-xs text-emerald-700">Fraud accurately caught</span>
            </div>

            <div className="rounded-md border border-amber-200 bg-amber-50/50 p-4 flex flex-col justify-between">
              <span className="text-xs font-semibold text-amber-800">False Positive (FP)</span>
              <span className="mt-2 font-mono text-2xl font-bold text-amber-900 tabular-nums">
                {cm.fp}
              </span>
              <span className="mt-1 text-xs text-amber-700">Legitimate flagged (false alarm)</span>
            </div>

            <div className="rounded-md border border-red-200 bg-red-50/50 p-4 flex flex-col justify-between">
              <span className="text-xs font-semibold text-red-800">False Negative (FN)</span>
              <span className="mt-2 font-mono text-2xl font-bold text-red-900 tabular-nums">
                {cm.fn}
              </span>
              <span className="mt-1 text-xs text-red-700">Fraud missed by classifier</span>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between">
              <span className="text-xs font-semibold text-slate-700">True Negative (TN)</span>
              <span className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {cm.tn}
              </span>
              <span className="mt-1 text-xs text-slate-600">Legitimate approved cleanly</span>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 flex items-center justify-between text-xs text-slate-600">
            <span>Specificity: {selectedModel.specificity.toFixed(2)}%</span>
            <span className="font-mono tabular-nums">Total test samples: {cm.tp + cm.fp + cm.tn + cm.fn}</span>
          </div>
        </section>

        {/* ROC Curve */}
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                ROC Curve — {selectedModel.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                True Positive Rate (Sensitivity) vs. False Positive Rate across 21 decision thresholds
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
              AUC {selectedModel.rocAuc.toFixed(2)}%
            </span>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocPoints} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="fpr"
                  type="number"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  unit="%"
                  label={{ value: 'False Positive Rate', position: 'insideBottom', offset: -2, fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                  formatter={(val, name) => [
                    `${Number(val).toFixed(1)}%`,
                    name === 'selectedTpr' ? 'True Positive Rate' : 'Random Baseline',
                  ]}
                  labelFormatter={(label) => `False Positive Rate: ${label}%`}
                />
                <Line
                  type="monotone"
                  dataKey="baseline"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  dot={false}
                  strokeWidth={1.5}
                />
                <Line
                  type="monotone"
                  dataKey="selectedTpr"
                  stroke="#1D4ED8"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#1D4ED8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Paper Table I Reference Strip */}
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold text-slate-800">
              Published IEEE Paper Reference (Table I — Comparison of Financial Fraud Detection Methods)
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {PAPER_TABLE_ONE.map((row) => (
                <div
                  key={row.method}
                  className="flex items-baseline justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">
                    {row.method} <span className="text-slate-500 font-normal">({row.dataType})</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {row.accuracy}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
