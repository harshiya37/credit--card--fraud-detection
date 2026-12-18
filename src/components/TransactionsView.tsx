import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  fetchTransactions,
  formatCurrency,
  formatShortTime,
  submitTransactionReview,
} from '../lib/api.ts';
import type {
  OverviewResponse,
  ReviewStatus,
  ScoredTransaction,
} from '../types/fraud.ts';

interface TransactionsViewProps {
  initialSelectedTx: ScoredTransaction | null;
  onClearInitialSelected: () => void;
  onReviewUpdated: () => void;
}

export function TransactionsView({
  initialSelectedTx,
  onClearInitialSelected,
  onReviewUpdated,
}: TransactionsViewProps) {
  const [transactions, setTransactions] = useState<ScoredTransaction[]>([]);
  const [summary, setSummary] = useState<OverviewResponse['ledgerSummary'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [decisionFilter, setDecisionFilter] = useState<string>('all');
  const [reviewFilter, setReviewFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [selectedTx, setSelectedTx] = useState<ScoredTransaction | null>(initialSelectedTx);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [savingReview, setSavingReview] = useState(false);

  const loadLedger = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTransactions({
        decision: decisionFilter,
        reviewStatus: reviewFilter,
        search,
        limit: 120,
      });
      setTransactions(res.transactions);
      setSummary(res.summary);
      if (selectedTx) {
        const refreshed = res.transactions.find((t) => t.id === selectedTx.id);
        if (refreshed) setSelectedTx(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch transaction ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialSelectedTx) {
      setSelectedTx(initialSelectedTx);
      setReviewNote(initialSelectedTx.reviewNotes ?? '');
      onClearInitialSelected();
    }
  }, [initialSelectedTx, onClearInitialSelected]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLedger();
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decisionFilter, reviewFilter, search]);

  const handleReviewAction = async (status: ReviewStatus) => {
    if (!selectedTx) return;
    setSavingReview(true);
    try {
      const res = await submitTransactionReview(selectedTx.id, status, reviewNote);
      setSelectedTx(res.transaction);
      setSummary(res.summary);
      setTransactions((prev) =>
        prev.map((t) => (t.id === res.transaction.id ? res.transaction : t))
      );
      onReviewUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save investigator review.');
    } finally {
      setSavingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Server-Side Audit Ledger &amp; Investigator Feedback Loop · GET /api/transactions
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Transaction Audit Ledger
        </h1>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Logged</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {summary.totalScanned}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Flagged Fraudulent</p>
            <p className="mt-1 font-mono text-xl font-semibold text-red-700 tabular-nums">
              {summary.fraudulentCount}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Confirmed Fraud</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {summary.confirmedFraudCount}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">False Positives Cleared</p>
            <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
              {summary.falsePositiveCount}
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, merchant, cardholder, or last 4..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['all', 'fraudulent', 'review', 'legitimate'] as const).map((dec) => (
              <button
                key={dec}
                type="button"
                onClick={() => setDecisionFilter(dec)}
                className={`rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  decisionFilter === dec
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {dec}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by investigator review status"
            value={reviewFilter}
            onChange={(e) => setReviewFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Review States</option>
            <option value="unreviewed">Unreviewed</option>
            <option value="confirmed_fraud">Confirmed Fraud</option>
            <option value="false_positive">False Positive</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Split Table + Detail Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section
          className={`rounded-lg border border-slate-200 bg-white ${
            selectedTx ? 'xl:col-span-7' : 'xl:col-span-12'
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">ID &amp; Time</th>
                  <th className="px-4 py-3">Merchant &amp; Cardholder</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Prob.</th>
                  <th className="px-4 py-3">Decision</th>
                  <th className="px-5 py-3">Investigator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-xs text-slate-500">
                      Loading transaction ledger...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-xs text-slate-500">
                      No transactions match your active filters.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => {
                    const isActive = selectedTx?.id === tx.id;
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => {
                          setSelectedTx(tx);
                          setReviewNote(tx.reviewNotes ?? '');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                            {tx.id}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatShortTime(tx.timestamp)} · {tx.source}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{tx.merchant}</div>
                          <div className="text-xs text-slate-500">
                            {tx.cardholderName} · •••• {tx.cardLast4}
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
                          {tx.decision === 'fraudulent' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                              Fraudulent
                            </span>
                          ) : tx.decision === 'review' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                              Review
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Legitimate
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs whitespace-nowrap">
                          {tx.reviewStatus === 'confirmed_fraud' ? (
                            <span className="font-semibold text-red-700">Confirmed Fraud</span>
                          ) : tx.reviewStatus === 'false_positive' ? (
                            <span className="font-semibold text-emerald-700">False Positive</span>
                          ) : (
                            <span className="text-slate-400">Pending</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Investigator Feedback Inspector Panel */}
        {selectedTx && (
          <aside className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {selectedTx.id} · {selectedTx.selectedModelName}
                </p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{selectedTx.merchant}</h2>
                <p className="text-xs text-slate-500">
                  {selectedTx.cardholderName} · Card •••• {selectedTx.cardLast4} ·{' '}
                  {formatCurrency(selectedTx.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Close transaction inspector"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Key Signals Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">Fraud Score</span>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {selectedTx.probability.toFixed(1)}%
                </p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">Spending Ratio</span>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {selectedTx.amountRatioToAvg.toFixed(1)}× avg
                </p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">Distance / Jump</span>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {selectedTx.distanceFromHomeKm} / {selectedTx.distanceFromLastTxKm} km
                </p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">1-Hr Velocity / Channel</span>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {selectedTx.txVelocity1h} tx · {selectedTx.isOnline ? 'Online' : 'In-Person'}
                </p>
              </div>
            </div>

            {/* Top XAI Drivers */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Top Risk Drivers</h3>
              <div className="mt-2 space-y-2">
                {selectedTx.featureContributions.slice(0, 4).map((fc) => (
                  <div key={fc.feature} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700">
                      {fc.label} <span className="font-mono text-slate-400">({fc.valueDisplay})</span>
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        fc.direction === 'risk' ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {fc.impact > 0 ? `+${fc.impact}` : fc.impact}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Investigator Feedback Loop (Fig. 2 / Fig. 5) */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Investigator Feedback Decision
                </h3>
                <span className="text-xs text-slate-500">
                  Current:{' '}
                  <strong className="text-slate-800">
                    {selectedTx.reviewStatus === 'confirmed_fraud'
                      ? 'Confirmed Fraud'
                      : selectedTx.reviewStatus === 'false_positive'
                        ? 'False Positive'
                        : 'Pending'}
                  </strong>
                </span>
              </div>

              <textarea
                rows={2}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Optional investigator notes (e.g., verified with cardholder via phone)..."
                maxLength={200}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={savingReview}
                  onClick={() => handleReviewAction('confirmed_fraud')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {savingReview ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Confirm Fraud
                </button>
                <button
                  type="button"
                  disabled={savingReview}
                  onClick={() => handleReviewAction('false_positive')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  Mark False Positive
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
