import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency, formatSamplingLabel, formatShortTime } from '../lib/api.ts';
import type { OverviewResponse, ScoredTransaction } from '../types/fraud.ts';

interface OverviewViewProps {
  data: OverviewResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (tab: 'detector' | 'batch' | 'models' | 'transactions' | 'research') => void;
  onSelectTransaction: (tx: ScoredTransaction) => void;
}

const PIPELINE_STEPS = [
  '01. Collect Logs',
  '02. Preprocess & Scale',
  '03. Select Features',
  '04. SMOTE Split',
  '05. Train 6 Models',
  '06. Evaluate F1/ROC',
  '07. Live Alerts',
];

function DecisionLabel({ decision }: { decision: ScoredTransaction['decision'] }) {
  if (decision === 'fraudulent') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Fraudulent
      </span>
    );
  }
  if (decision === 'review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Legitimate
    </span>
  );
}

export function OverviewView({
  data,
  loading,
  error,
  onRetry,
  onNavigate,
  onSelectTransaction,
}: OverviewViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-lg border border-slate-200 bg-white p-5 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="h-80 rounded-lg border border-slate-200 bg-white xl:col-span-7 animate-pulse" />
          <div className="h-80 rounded-lg border border-slate-200 bg-white xl:col-span-5 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6">
        <p className="text-sm font-semibold text-red-700">Unable to load dashboard metrics</p>
        <p className="mt-1 text-sm text-slate-600">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!data) return null;

  const bestModel = data.models.find((m) => m.id === data.pipeline.bestModelId) ?? data.models[0];
  const chartData = data.models.map((m) => ({
    name: m.name.replace(' (MLP)', '').replace('Support Vector Machine', 'SVM').replace('Logistic Regression', 'Logistic Reg.'),
    Accuracy: m.accuracy,
    Recall: m.recall,
    F1: m.f1Score,
  }));

  const rawFraudPct = ((data.pipeline.rawFraudCount / data.pipeline.totalSamples) * 100).toFixed(1);
  const balancedTotal = data.pipeline.balancedTrainFraud + data.pipeline.balancedTrainLegit;
  const balancedFraudPct = ((data.pipeline.balancedTrainFraud / Math.max(1, balancedTotal)) * 100).toFixed(1);

  return (
    <div className="space-y-8">
      {/* Header Intro */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Real-Time Classification Engine · {formatSamplingLabel(data.pipeline.samplingStrategy)} · {data.pipeline.totalSamples.toLocaleString()} Benchmark Records
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Credit Card Fraud Detection Overview
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('models')}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Configure SMOTE &amp; Models
          </button>
          <button
            type="button"
            onClick={() => onNavigate('detector')}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Analyze Transaction
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Primary KPI Strip (Single-elevation, hairline-divided) */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-4">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Prevented Fraud Volume</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(data.ledgerSummary.preventedLossUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {data.ledgerSummary.fraudulentCount} blocked · {data.ledgerSummary.reviewCount} queued for review
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Champion Classifier</p>
          <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 truncate">
            {bestModel.name}
          </p>
          <p className="mt-2 font-mono text-xs text-blue-700 tabular-nums">
            F1 {bestModel.f1Score.toFixed(1)}% · ROC-AUC {bestModel.rocAuc.toFixed(1)}%
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Fraud Recall Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {bestModel.recall.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Precision {bestModel.precision.toFixed(1)}% · Accuracy {bestModel.accuracy.toFixed(1)}%
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Class Imbalance Handling</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {rawFraudPct}% → {balancedFraudPct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {formatSamplingLabel(data.pipeline.samplingStrategy)} on training fold
          </p>
        </div>
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
        {/* Comparative Model Evaluation Chart */}
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Comparative Classifier Performance
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Evaluated on {data.pipeline.testSetSize} held-out unseen test transactions (accuracy, recall, and F1-score)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('models')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Open Model Lab →
            </button>
          </div>

          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 4 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  cursor={{ fill: '#F8FAFC' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [`${Number(value).toFixed(2)}%`]}
                />
                <Bar dataKey="Accuracy" fill="#0F172A" radius={[3, 3, 0, 0]} maxBarSize={20} />
                <Bar dataKey="Recall" fill="#1D4ED8" radius={[3, 3, 0, 0]} maxBarSize={20} />
                <Bar dataKey="F1" fill="#64748B" radius={[3, 3, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-6 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-900" aria-hidden="true" />
              Accuracy
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" aria-hidden="true" />
              Fraud Recall
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-500" aria-hidden="true" />
              F1-Score
            </span>
          </div>
        </section>

        {/* Feature Selection Importance Panel */}
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Top Fraud Predictive Signals
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Stage 3 Feature Selection correlation weights computed from the transaction dataset
            </p>
          </div>

          <div className="mt-5 flex-1 space-y-3.5">
            {data.featureImportances.slice(0, 7).map((feat) => (
              <div key={feat.key}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800">{feat.label}</span>
                  <span className="font-mono font-medium text-slate-600 tabular-nums">
                    {feat.score.toFixed(1)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-700"
                    style={{ width: `${Math.min(100, feat.score)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-slate-100 pt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Training fold: {balancedTotal.toLocaleString()} records</span>
            <span className="font-mono tabular-nums">
              Trained in {data.pipeline.trainingDurationMs} ms
            </span>
          </div>
        </section>
      </div>

      {/* 7-Stage Pipeline Sequence Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Active 7-Stage Machine Learning Pipeline
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('research')}
            className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            View Paper Methodology →
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {PIPELINE_STEPS.map((label) => (
            <div
              key={label}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700"
            >
              {label}
            </div>
          ))}
        </div>
      </section>

      {/* Recent Scanned Transactions */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Scanned Transactions</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Latest authorizations scored by the backend engine · Click any row to inspect in Transactions Ledger
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            View All ({data.ledgerSummary.totalScanned}) →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-6 py-3">Transaction ID</th>
                <th className="px-4 py-3">Merchant &amp; Card</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Fraud Prob.</th>
                <th className="px-4 py-3">Decision</th>
                <th className="px-4 py-3">Model</th>
                <th className="px-6 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentTransactions.map((tx) => (
                <tr
                  key={tx.id}
                  onClick={() => onSelectTransaction(tx)}
                  className="cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                    {tx.id}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{tx.merchant}</div>
                    <div className="text-xs text-slate-500">
                      {tx.cardholderName} · •••• {tx.cardLast4} · {tx.merchantCategory.replace('_', ' ')}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatCurrency(tx.amount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                    <span
                      className={
                        tx.probability >= 65
                          ? 'text-red-700'
                          : tx.probability >= 38
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }
                    >
                      {tx.probability.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <DecisionLabel decision={tx.decision} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {tx.selectedModelName}
                  </td>
                  <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      {formatShortTime(tx.timestamp)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
