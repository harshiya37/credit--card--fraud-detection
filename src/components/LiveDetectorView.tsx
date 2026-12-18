import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { formatCurrency, predictTransaction } from '../lib/api.ts';
import type {
  MerchantCategory,
  ModelId,
  ModelMetrics,
  ScoredTransaction,
  TransactionInput,
} from '../types/fraud.ts';

interface LiveDetectorViewProps {
  models: ModelMetrics[];
  defaultModelId: ModelId;
  onTransactionScored: (tx: ScoredTransaction) => void;
}

const CATEGORIES: Array<{ value: MerchantCategory; label: string }> = [
  { value: 'groceries', label: 'Groceries & Supermarket' },
  { value: 'dining', label: 'Dining & Restaurants' },
  { value: 'fuel', label: 'Fuel & Transit' },
  { value: 'retail', label: 'General Retail' },
  { value: 'travel', label: 'Travel & Airlines' },
  { value: 'electronics', label: 'Consumer Electronics' },
  { value: 'wire_cash', label: 'Wire Transfer / Cash Advance' },
  { value: 'crypto_digital', label: 'Crypto & Digital Goods' },
];

const PRESETS: Array<{ label: string; description: string; input: TransactionInput }> = [
  {
    label: 'Normal Grocery',
    description: 'Low-risk local chip purchase',
    input: {
      cardholderName: 'Rohan Deshmukh',
      cardLast4: '1341',
      merchant: 'GreenValley Fresh Market',
      merchantCategory: 'groceries',
      amount: 72.4,
      hourOfDay: 18,
      distanceFromHomeKm: 4.2,
      distanceFromLastTxKm: 2.5,
      txVelocity1h: 1,
      amountRatioToAvg: 1.1,
      isForeign: false,
      isOnline: false,
      pinVerified: true,
    },
  },
  {
    label: 'High-Value CNP Attack',
    description: 'Late-night foreign crypto drain',
    input: {
      cardholderName: 'Ananya Reddy',
      cardLast4: '4400',
      merchant: 'NovaBit Digital Exchange',
      merchantCategory: 'crypto_digital',
      amount: 3250.0,
      hourOfDay: 2,
      distanceFromHomeKm: 2150,
      distanceFromLastTxKm: 1890,
      txVelocity1h: 7,
      amountRatioToAvg: 8.6,
      isForeign: true,
      isOnline: true,
      pinVerified: false,
    },
  },
  {
    label: 'Impossible Travel Clone',
    description: 'Rapid cross-border wire transfer',
    input: {
      cardholderName: 'Priya Sharma',
      cardLast4: '3094',
      merchant: 'Meridian Global Remittance',
      merchantCategory: 'wire_cash',
      amount: 1940.0,
      hourOfDay: 4,
      distanceFromHomeKm: 4200,
      distanceFromLastTxKm: 3600,
      txVelocity1h: 5,
      amountRatioToAvg: 6.2,
      isForeign: true,
      isOnline: false,
      pinVerified: false,
    },
  },
  {
    label: 'Borderline Travel Order',
    description: 'Moderate anomaly needing review',
    input: {
      cardholderName: 'Vikram Kulkarni',
      cardLast4: '5512',
      merchant: 'SkyBridge Airways',
      merchantCategory: 'travel',
      amount: 740.0,
      hourOfDay: 22,
      distanceFromHomeKm: 480,
      distanceFromLastTxKm: 210,
      txVelocity1h: 3,
      amountRatioToAvg: 3.3,
      isForeign: false,
      isOnline: true,
      pinVerified: false,
    },
  },
];

export function LiveDetectorView({
  models,
  defaultModelId,
  onTransactionScored,
}: LiveDetectorViewProps) {
  const [form, setForm] = useState<TransactionInput>({
    ...PRESETS[1].input,
    modelId: defaultModelId,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScoredTransaction | null>(null);

  const handleApplyPreset = (presetInput: TransactionInput) => {
    setForm((prev) => ({ ...presetInput, modelId: prev.modelId ?? defaultModelId }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const scored = await predictTransaction({
        ...form,
        modelId: form.modelId ?? defaultModelId,
      });
      setResult(scored);
      onTransactionScored(scored);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to score transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Real-Time Backend Inference · Terminal Check + 6-Model Consensus + Explainable Risk Factors
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Live Transaction Fraud Detector
        </h1>
      </div>

      {/* Scenario Preset Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium text-slate-500">Load scenario:</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => handleApplyPreset(preset.input)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            title={preset.description}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-6 space-y-5"
        >
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Transaction Parameters</h2>
            <span className="text-xs text-slate-500">POST /api/predict</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="cardholder">
                Cardholder Name
              </label>
              <input
                id="cardholder"
                type="text"
                required
                maxLength={64}
                value={form.cardholderName}
                onChange={(e) => setForm({ ...form, cardholderName: e.target.value })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="cardLast4">
                Card Last 4 Digits
              </label>
              <input
                id="cardLast4"
                type="text"
                required
                maxLength={4}
                pattern="\d{4}"
                value={form.cardLast4}
                onChange={(e) =>
                  setForm({ ...form, cardLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="merchant">
                Merchant / Acquirer
              </label>
              <input
                id="merchant"
                type="text"
                required
                maxLength={72}
                value={form.merchant}
                onChange={(e) => setForm({ ...form, merchant: e.target.value })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="category">
                Merchant Category
              </label>
              <select
                id="category"
                value={form.merchantCategory}
                onChange={(e) =>
                  setForm({ ...form, merchantCategory: e.target.value as MerchantCategory })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Numeric Behavioral Features */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="amount">
                Amount (USD)
              </label>
              <input
                id="amount"
                type="number"
                min={0.01}
                max={100000}
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="hour">
                Hour of Day (0–23)
              </label>
              <input
                id="hour"
                type="number"
                min={0}
                max={23}
                required
                value={form.hourOfDay}
                onChange={(e) => setForm({ ...form, hourOfDay: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="ratio">
                Spending Ratio (× Avg)
              </label>
              <input
                id="ratio"
                type="number"
                min={0.1}
                max={30}
                step="0.1"
                required
                value={form.amountRatioToAvg}
                onChange={(e) => setForm({ ...form, amountRatioToAvg: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="distHome">
                Distance From Home (km)
              </label>
              <input
                id="distHome"
                type="number"
                min={0}
                max={20000}
                step="0.5"
                required
                value={form.distanceFromHomeKm}
                onChange={(e) => setForm({ ...form, distanceFromHomeKm: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="distLast">
                Jump From Last Tx (km)
              </label>
              <input
                id="distLast"
                type="number"
                min={0}
                max={20000}
                step="0.5"
                required
                value={form.distanceFromLastTxKm}
                onChange={(e) =>
                  setForm({ ...form, distanceFromLastTxKm: Number(e.target.value) })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="velocity">
                1-Hour Burst Velocity
              </label>
              <input
                id="velocity"
                type="number"
                min={1}
                max={25}
                required
                value={form.txVelocity1h}
                onChange={(e) => setForm({ ...form, txVelocity1h: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Channel & Security Flags */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2.5 rounded-md border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.isForeign}
                onChange={(e) => setForm({ ...form, isForeign: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Foreign Country
            </label>

            <label className="flex items-center gap-2.5 rounded-md border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.isOnline}
                onChange={(e) => setForm({ ...form, isOnline: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Online Order (CNP)
            </label>

            <label className="flex items-center gap-2.5 rounded-md border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.pinVerified}
                onChange={(e) => setForm({ ...form, pinVerified: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              PIN / EMV Verified
            </label>
          </div>

          {/* Classifier Selection & Submit */}
          <div className="flex flex-col gap-3 pt-3 border-t border-slate-100 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700" htmlFor="modelId">
                Primary Decision Classifier
              </label>
              <select
                id="modelId"
                value={form.modelId ?? defaultModelId}
                onChange={(e) => setForm({ ...form, modelId: e.target.value as ModelId })}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (F1 {m.f1Score.toFixed(1)}%)
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Scoring...
                </>
              ) : (
                'Run Fraud Analysis'
              )}
            </button>
          </div>

          {error && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}
        </form>

        {/* Right: Prediction Result Panel */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-6">
          {!result ? (
            <div className="flex min-h-[440px] flex-col items-center justify-center text-center px-6">
              <ShieldCheck className="h-10 w-10 text-slate-300" aria-hidden="true" />
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Ready for Real-Time Transaction Scoring
              </h3>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
                Adjust the transaction attributes or choose a preset scenario on the left, then run
                analysis to receive live terminal checks, 6-model ensemble votes, and explainable
                feature drivers from the backend.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Verdict Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <p className="font-mono text-xs text-slate-500">
                    {result.id} · {result.selectedModelName}
                  </p>
                  <div className="mt-2 flex items-center gap-2.5">
                    {result.decision === 'fraudulent' ? (
                      <ShieldAlert className="h-6 w-6 text-red-700 shrink-0" aria-hidden="true" />
                    ) : result.decision === 'review' ? (
                      <AlertTriangle className="h-6 w-6 text-amber-700 shrink-0" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0" aria-hidden="true" />
                    )}
                    <h3
                      className={`text-xl font-bold tracking-tight ${
                        result.decision === 'fraudulent'
                          ? 'text-red-700'
                          : result.decision === 'review'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {result.decision === 'fraudulent'
                        ? 'Fraudulent — Block & Alert'
                        : result.decision === 'review'
                          ? 'Suspicious — Investigator Review'
                          : 'Legitimate — Approve Payment'}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {result.merchant} · {formatCurrency(result.amount)} · Card •••• {result.cardLast4}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500">Fraud Probability</p>
                  <p
                    className={`mt-0.5 font-mono text-3xl font-bold tabular-nums ${
                      result.probability >= 65
                        ? 'text-red-700'
                        : result.probability >= 38
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {result.probability.toFixed(1)}%
                  </p>
                </div>
              </div>

              {/* Stage 1 Terminal Check (Fig. 2 / Fig. 5) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  1. Terminal Security Gate Check
                </h4>
                <div className="mt-2.5 divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {result.terminalCheck.checks.map((chk) => (
                    <div key={chk.name} className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-medium text-slate-800">{chk.name}</span>
                        <span className="ml-2 text-slate-500">· {chk.detail}</span>
                      </div>
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          chk.passed ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {chk.passed ? 'Passed' : 'Failed'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explainable Risk Factors (XAI) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  2. Explainable Feature Contributions (XAI)
                </h4>
                <div className="mt-2.5 space-y-2.5">
                  {result.featureContributions.map((fc) => {
                    const widthPct = Math.min(100, Math.abs(fc.impact) * 1.9);
                    return (
                      <div key={fc.feature} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700">
                            <span className="font-medium text-slate-900">{fc.label}</span>
                            <span className="ml-1.5 font-mono text-slate-500">({fc.valueDisplay})</span>
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              fc.direction === 'risk' ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {fc.impact > 0 ? `+${fc.impact}` : fc.impact}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              fc.direction === 'risk' ? 'bg-red-600' : 'bg-emerald-600'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 6-Model Ensemble Consensus */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  3. Multi-Model Classifier Consensus
                </h4>
                <div className="mt-2.5 overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2 font-semibold">Model</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Probability</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Vote</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.modelVotes.map((vote) => (
                        <tr
                          key={vote.modelId}
                          className={vote.modelId === result.selectedModelId ? 'bg-blue-50/50' : ''}
                        >
                          <td className="px-3.5 py-2 font-medium text-slate-900">
                            {vote.modelName}
                            {vote.modelId === result.selectedModelId && (
                              <span className="ml-2 text-blue-700 font-normal">· Primary</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-800">
                            {vote.probability.toFixed(1)}%
                          </td>
                          <td className="px-3.5 py-2 text-right font-semibold">
                            <span className={vote.flagged ? 'text-red-700' : 'text-emerald-700'}>
                              {vote.flagged ? 'Flag Fraud' : 'Legitimate'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
