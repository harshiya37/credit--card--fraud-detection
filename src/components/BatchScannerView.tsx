import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { batchPredictTransactions, formatCurrency } from '../lib/api.ts';
import type {
  BatchPredictResponse,
  MerchantCategory,
  ModelId,
  ModelMetrics,
  TransactionInput,
} from '../types/fraud.ts';

interface BatchScannerViewProps {
  models: ModelMetrics[];
  defaultModelId: ModelId;
  onBatchComplete: () => void;
}

const SAMPLE_BATCH_CSV = `cardholderName,cardLast4,merchant,merchantCategory,amount,hourOfDay,distanceFromHomeKm,distanceFromLastTxKm,txVelocity1h,amountRatioToAvg,isForeign,isOnline,pinVerified
Ananya Reddy,4400,Apex Crypto Vault,crypto_digital,3180.00,2,1950,1740,7,8.9,true,true,false
Rohan Deshmukh,1341,FreshMart Groceries,groceries,58.40,17,3.1,1.8,1,0.95,false,false,true
Meera Nair,8920,Nordic Tech Supply,electronics,1850.00,23,980,820,5,6.1,true,true,false
Meera Nair,8920,Nordic Tech Supply,electronics,1850.00,23,980,820,5,6.1,true,true,false
Vikram Kulkarni,5512,Metro Fuel Plaza,fuel,44.20,9,5.5,3.2,1,0.88,false,false,true
Priya Sharma,3094,Global Wire Express,wire_cash,2490.00,3,3100,2850,6,7.4,true,true,false
Karthik Rao,7748,Bistro Central,dining,39.80,13,6.4,2.9,1,1.05,false,false,true
Sneha Verma,6103,Urban Outfitters,retail,,16,12.0,6.5,1,1.2,false,false,true
Arjun Patel,2291,SkyLine Air Tickets,travel,890.00,22,640,420,3,3.6,true,true,false
Divya Menon,9402,Offshore Gift Hub,crypto_digital,1420.00,1,2600,2300,8,6.8,true,true,false
Siddharth Joshi,4827,Neighborhood Pharmacy,retail,27.50,15,2.2,1.1,1,0.75,false,false,true
Neha Kapoor,3175,ElectroWorld Direct,electronics,680.00,21,210,140,3,,false,true,false
Kiran Babu,6641,Harbor Coffee Roasters,dining,18.90,8,4.0,2.0,1,0.8,false,false,true
Lakshmi Devi,1908,QuickCash Remit Ltd,wire_cash,1620.00,4,1780,1500,5,5.9,true,false,false
Deepak Varma,8432,City Supermarket,groceries,94.60,19,4.8,3.1,1,1.15,false,false,true
Swathi Rao,5019,Direct Electronics EU,electronics,2120.00,2,3400,2950,6,7.9,true,true,false`;

function parseCsvToTransactions(csvText: string): Array<Partial<TransactionInput>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  const rows: Array<Partial<TransactionInput>> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });

    rows.push({
      cardholderName: obj.cardholderName || undefined,
      cardLast4: obj.cardLast4 || undefined,
      merchant: obj.merchant || undefined,
      merchantCategory: (obj.merchantCategory as MerchantCategory) || undefined,
      amount: obj.amount !== '' ? Number(obj.amount) : undefined,
      hourOfDay: obj.hourOfDay !== '' ? Number(obj.hourOfDay) : undefined,
      distanceFromHomeKm: obj.distanceFromHomeKm !== '' ? Number(obj.distanceFromHomeKm) : undefined,
      distanceFromLastTxKm: obj.distanceFromLastTxKm !== '' ? Number(obj.distanceFromLastTxKm) : undefined,
      txVelocity1h: obj.txVelocity1h !== '' ? Number(obj.txVelocity1h) : undefined,
      amountRatioToAvg: obj.amountRatioToAvg !== '' ? Number(obj.amountRatioToAvg) : undefined,
      isForeign: obj.isForeign === 'true' || obj.isForeign === '1',
      isOnline: obj.isOnline === 'true' || obj.isOnline === '1',
      pinVerified: obj.pinVerified === 'true' || obj.pinVerified === '1',
    });
  }
  return rows;
}

export function BatchScannerView({
  models,
  defaultModelId,
  onBatchComplete,
}: BatchScannerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [modelId, setModelId] = useState<ModelId>(defaultModelId);
  const [csvText, setCsvText] = useState<string>(SAMPLE_BATCH_CSV);
  const [fileName, setFileName] = useState<string>('sample_banking_batch.csv');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<BatchPredictResponse | null>(null);
  const [filter, setFilter] = useState<'all' | 'fraudulent' | 'review' | 'legitimate'>('all');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400_000) {
      setError('CSV file exceeds 400 KB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(content);
      setFileName(file.name);
      setError(null);
    };
    reader.readAsText(file);
  };

  const handleRunBatch = async () => {
    setError(null);
    const parsed = parseCsvToTransactions(csvText);
    if (parsed.length === 0) {
      setError('No valid transaction rows found. Ensure the CSV includes a header row and at least one data row.');
      return;
    }

    setScanning(true);
    try {
      const res = await batchPredictTransactions({
        modelId,
        transactions: parsed,
      });
      setBatchResult(res);
      setFilter('all');
      onBatchComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!batchResult) return;
    const headers = [
      'id',
      'cardholderName',
      'cardLast4',
      'merchant',
      'merchantCategory',
      'amount',
      'probabilityPct',
      'decision',
      'modelUsed',
    ];
    const lines = [
      headers.join(','),
      ...batchResult.results.map((r) =>
        [
          r.id,
          `"${r.cardholderName.replace(/"/g, '""')}"`,
          r.cardLast4,
          `"${r.merchant.replace(/"/g, '""')}"`,
          r.merchantCategory,
          r.amount.toFixed(2),
          r.probability.toFixed(1),
          r.decision,
          `"${r.selectedModelName}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${batchResult.batchId.toLowerCase()}_scored.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredRows =
    batchResult?.results.filter((row) => (filter === 'all' ? true : row.decision === filter)) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Stage 2 Data Preprocessing + Bulk Classification · POST /api/batch-predict
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Batch CSV Transaction Scanner
          </h1>
        </div>
        {batchResult && (
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Scored CSV
          </button>
        )}
      </div>

      {/* Input & Controls Container */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-5 w-5 text-blue-700 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-slate-900">{fileName}</p>
              <p className="text-xs text-slate-500">
                Missing numeric values are automatically imputed and duplicate records deduplicated on the server.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_BATCH_CSV);
                setFileName('sample_banking_batch.csv');
                setError(null);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Load Sample Batch
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="csvEditor" className="block text-xs font-medium text-slate-700">
            CSV Payload Preview (editable before scanning)
          </label>
          <textarea
            id="csvEditor"
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="batchModel" className="block text-xs font-medium text-slate-700">
              Batch Scoring Model
            </label>
            <select
              id="batchModel"
              value={modelId}
              onChange={(e) => setModelId(e.target.value as ModelId)}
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
            type="button"
            disabled={scanning}
            onClick={handleRunBatch}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {scanning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Scanning Batch...
              </>
            ) : (
              'Preprocess & Scan Batch'
            )}
          </button>
        </div>

        {error && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}
      </section>

      {/* Batch Results */}
      {batchResult && (
        <div className="space-y-6">
          {/* Preprocessing & Detection Summary Bar */}
          <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Rows Cleaned</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {batchResult.preprocessingReport.validRowsProcessed} / {batchResult.preprocessingReport.totalRowsReceived}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {batchResult.preprocessingReport.duplicatesRemoved} duplicates · {batchResult.preprocessingReport.missingValuesImputed} imputed
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Fraudulent Detected</p>
              <p className="mt-1 font-mono text-xl font-semibold text-red-700 tabular-nums">
                {batchResult.summary.fraudulent}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatCurrency(batchResult.summary.flaggedVolumeUsd)} blocked volume
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Queued for Review</p>
              <p className="mt-1 font-mono text-xl font-semibold text-amber-700 tabular-nums">
                {batchResult.summary.review}
              </p>
              <p className="mt-1 text-xs text-slate-500">Borderline probability (38%–64%)</p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Cleared Legitimate</p>
              <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                {batchResult.summary.legitimate}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Batch volume {formatCurrency(batchResult.summary.totalVolumeUsd)}
              </p>
            </div>
          </div>

          {/* Scored Table */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Batch Results · {batchResult.batchId}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  All scored rows have been recorded in the backend transaction ledger
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
                {(['all', 'fraudulent', 'review', 'legitimate'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setFilter(status)}
                    className={`rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                      filter === status
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-6 py-3">Transaction ID</th>
                    <th className="px-4 py-3">Cardholder &amp; Merchant</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Velocity</th>
                    <th className="px-4 py-3 text-right">Fraud Prob.</th>
                    <th className="px-6 py-3">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {row.id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{row.merchant}</div>
                        <div className="text-xs text-slate-500">
                          {row.cardholderName} · •••• {row.cardLast4} · {row.merchantCategory.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(row.amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {row.txVelocity1h} / hr
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            row.probability >= 65
                              ? 'text-red-700'
                              : row.probability >= 38
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }
                        >
                          {row.probability.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap">
                        {row.decision === 'fraudulent' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                            Fraudulent
                          </span>
                        ) : row.decision === 'review' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Review
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Legitimate
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
