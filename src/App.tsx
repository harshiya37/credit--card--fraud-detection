import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  FileSpreadsheet,
  LayoutDashboard,
  ListChecks,
  Menu,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { BatchScannerView } from './components/BatchScannerView.tsx';
import { LiveDetectorView } from './components/LiveDetectorView.tsx';
import { ModelLabView } from './components/ModelLabView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { ResearchPaperView } from './components/ResearchPaperView.tsx';
import { TransactionsView } from './components/TransactionsView.tsx';
import { fetchOverview } from './lib/api.ts';
import type {
  FeatureImportanceItem,
  ModelMetrics,
  OverviewResponse,
  PipelineConfig,
  ScoredTransaction,
} from './types/fraud.ts';

type TabId = 'overview' | 'detector' | 'batch' | 'models' | 'transactions' | 'research';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'detector', label: 'Live Detector', icon: Activity },
  { id: 'batch', label: 'Batch Scanner', icon: FileSpreadsheet },
  { id: 'models', label: 'Model Lab', icon: SlidersHorizontal },
  { id: 'transactions', label: 'Transactions', icon: ListChecks },
  { id: 'research', label: 'Research Paper', icon: BookOpen },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLedgerTx, setSelectedLedgerTx] = useState<ScoredTransaction | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handlePipelineRetrained = (updated: {
    pipeline: PipelineConfig;
    models: ModelMetrics[];
    featureImportances: FeatureImportanceItem[];
  }) => {
    setOverview((prev) =>
      prev
        ? {
            ...prev,
            pipeline: updated.pipeline,
            models: updated.models,
            featureImportances: updated.featureImportances,
          }
        : prev
    );
  };

  const handleTransactionScored = () => {
    void loadOverview();
  };

  const handleSelectTransactionFromOverview = (tx: ScoredTransaction) => {
    setSelectedLedgerTx(tx);
    setActiveTab('transactions');
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const handleNavClick = (tab: TabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (248px fixed workspace rail) */}
      <aside className="hidden lg:flex lg:w-62 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-14 items-center border-b border-slate-200 px-6">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CardGuard ML
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-100 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-6 py-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">Narasaraopeta Eng. College</p>
          <p className="mt-0.5">CSE (Cyber Security) Study</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[80vw] flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="text-base font-bold tracking-tight text-slate-900">
                CardGuard ML
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-100 text-blue-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-62 min-w-0">
        {/* Contextual Top Bar (Breadcrumbs left, 1 primary action right) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-medium text-slate-500 truncate">
              <span className="hidden sm:inline text-slate-400">CardGuard ML</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNav.label}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'detector' ? (
              <button
                type="button"
                onClick={() => handleNavClick('detector')}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                New Fraud Check
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavClick('batch')}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Batch CSV Scan
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            {activeTab === 'overview' && (
              <OverviewView
                data={overview}
                loading={loading}
                error={error}
                onRetry={() => void loadOverview()}
                onNavigate={(tab) => handleNavClick(tab)}
                onSelectTransaction={handleSelectTransactionFromOverview}
              />
            )}

            {activeTab === 'detector' && (
              <LiveDetectorView
                models={overview?.models ?? []}
                defaultModelId={overview?.pipeline.bestModelId ?? 'neural_network'}
                onTransactionScored={handleTransactionScored}
              />
            )}

            {activeTab === 'batch' && (
              <BatchScannerView
                models={overview?.models ?? []}
                defaultModelId={overview?.pipeline.bestModelId ?? 'neural_network'}
                onBatchComplete={() => void loadOverview()}
              />
            )}

            {activeTab === 'models' && overview && (
              <ModelLabView
                pipeline={overview.pipeline}
                models={overview.models}
                featureImportances={overview.featureImportances}
                onPipelineRetrained={handlePipelineRetrained}
              />
            )}

            {activeTab === 'transactions' && (
              <TransactionsView
                initialSelectedTx={selectedLedgerTx}
                onClearInitialSelected={() => setSelectedLedgerTx(null)}
                onReviewUpdated={() => void loadOverview()}
              />
            )}

            {activeTab === 'research' && <ResearchPaperView />}
          </div>
        </main>
      </div>
    </div>
  );
}
