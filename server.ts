import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { fraudEngine } from './src/server/mlEngine.ts';
import { RESEARCH_PAPER_DATA } from './src/server/researchData.ts';
import type {
  BatchPredictResponse,
  MerchantCategory,
  ModelId,
  OverviewResponse,
  ReviewStatus,
  SamplingStrategy,
  TransactionInput,
} from './src/types/fraud.ts';

const VALID_MODELS = new Set<ModelId>([
  'random_forest',
  'neural_network',
  'gradient_boosting',
  'svm',
  'decision_tree',
  'logistic_regression',
]);

const VALID_SAMPLING = new Set<SamplingStrategy>(['smote', 'undersampling', 'none']);

const VALID_CATEGORIES = new Set<MerchantCategory>([
  'retail',
  'dining',
  'electronics',
  'travel',
  'crypto_digital',
  'wire_cash',
  'groceries',
  'fuel',
]);

const VALID_REVIEW_STATUS = new Set<ReviewStatus>([
  'unreviewed',
  'confirmed_fraud',
  'false_positive',
]);

function sanitizeString(value: unknown, fallback: string, maxLen = 80): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\r\n\t]/g, ' ').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLen) : fallback;
}

function parseFiniteNumber(value: unknown, fallback: number, min: number, max: number): { value: number; imputed: boolean } {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(num)) {
    return { value: fallback, imputed: true };
  }
  return { value: Math.max(min, Math.min(max, num)), imputed: false };
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const low = value.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'no') return false;
  }
  if (typeof value === 'number') return value !== 0;
  return fallback;
}

function validateTransactionBody(raw: Record<string, unknown>): {
  input: TransactionInput;
  imputedCount: number;
  error?: string;
} {
  let imputedCount = 0;

  const amountParsed = parseFiniteNumber(raw.amount, 120, 0.01, 100000);
  if (amountParsed.imputed) imputedCount++;

  const hourParsed = parseFiniteNumber(raw.hourOfDay, 14, 0, 23);
  if (hourParsed.imputed) imputedCount++;

  const distHomeParsed = parseFiniteNumber(raw.distanceFromHomeKm, 12, 0, 20000);
  if (distHomeParsed.imputed) imputedCount++;

  const distLastParsed = parseFiniteNumber(raw.distanceFromLastTxKm, 5, 0, 20000);
  if (distLastParsed.imputed) imputedCount++;

  const velocityParsed = parseFiniteNumber(raw.txVelocity1h, 1, 1, 25);
  if (velocityParsed.imputed) imputedCount++;

  const ratioParsed = parseFiniteNumber(raw.amountRatioToAvg, 1.2, 0.1, 30);
  if (ratioParsed.imputed) imputedCount++;

  const rawCat = typeof raw.merchantCategory === 'string' ? raw.merchantCategory.trim().toLowerCase() : 'retail';
  const merchantCategory: MerchantCategory = VALID_CATEGORIES.has(rawCat as MerchantCategory)
    ? (rawCat as MerchantCategory)
    : 'retail';

  const rawModel = typeof raw.modelId === 'string' ? raw.modelId.trim() : undefined;
  const modelId = rawModel && VALID_MODELS.has(rawModel as ModelId) ? (rawModel as ModelId) : undefined;

  const rawLast4 = typeof raw.cardLast4 === 'string' ? raw.cardLast4.replace(/\D/g, '').slice(-4) : '4400';
  const cardLast4 = rawLast4.length === 4 ? rawLast4 : '4400';

  return {
    input: {
      cardholderName: sanitizeString(raw.cardholderName, 'Cardholder', 64),
      cardLast4,
      merchant: sanitizeString(raw.merchant, 'Online Merchant', 72),
      merchantCategory,
      amount: Number(amountParsed.value.toFixed(2)),
      hourOfDay: Math.round(hourParsed.value),
      distanceFromHomeKm: Number(distHomeParsed.value.toFixed(1)),
      distanceFromLastTxKm: Number(distLastParsed.value.toFixed(1)),
      txVelocity1h: Math.round(velocityParsed.value),
      amountRatioToAvg: Number(ratioParsed.value.toFixed(2)),
      isForeign: parseBoolean(raw.isForeign, false),
      isOnline: parseBoolean(raw.isOnline, true),
      pinVerified: parseBoolean(raw.pinVerified, true),
      modelId,
    },
    imputedCount,
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Basic security headers safe for iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- API Routes ---

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      samplingStrategy: fraudEngine.getPipelineConfig().samplingStrategy,
      bestModelId: fraudEngine.getPipelineConfig().bestModelId,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/overview', (_req, res) => {
    const payload: OverviewResponse = {
      pipeline: fraudEngine.getPipelineConfig(),
      models: fraudEngine.getModels(),
      featureImportances: fraudEngine.getFeatureImportances(),
      ledgerSummary: fraudEngine.getLedgerSummary(),
      recentTransactions: fraudEngine.getTransactions({ limit: 8 }),
    };
    res.json(payload);
  });

  app.get('/api/models', (_req, res) => {
    res.json({
      pipeline: fraudEngine.getPipelineConfig(),
      models: fraudEngine.getModels(),
      featureImportances: fraudEngine.getFeatureImportances(),
      paperTableOne: RESEARCH_PAPER_DATA.tableOne,
    });
  });

  app.post('/api/retrain', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawStrategy = typeof body.samplingStrategy === 'string' ? body.samplingStrategy : 'smote';
    if (!VALID_SAMPLING.has(rawStrategy as SamplingStrategy)) {
      res.status(400).json({ error: 'Invalid sampling strategy. Choose smote, undersampling, or none.' });
      return;
    }

    const splitParsed = parseFiniteNumber(body.trainSplitRatio, 0.8, 0.65, 0.88);
    const featureScaling = parseBoolean(body.featureScaling, true);

    const result = fraudEngine.trainPipeline(
      rawStrategy as SamplingStrategy,
      splitParsed.value,
      featureScaling
    );

    res.json(result);
  });

  app.post('/api/predict', (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Transaction payload must be a JSON object.' });
      return;
    }

    const { input } = validateTransactionBody(body as Record<string, unknown>);
    const scored = fraudEngine.predictTransaction(input, 'live', true);
    res.status(201).json(scored);
  });

  app.post('/api/batch-predict', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!Array.isArray(body.transactions) || body.transactions.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty array of transactions to scan.' });
      return;
    }

    if (body.transactions.length > 250) {
      res.status(400).json({ error: 'Batch size is limited to 250 transactions per request.' });
      return;
    }

    const rawModel = typeof body.modelId === 'string' ? body.modelId : undefined;
    const modelId: ModelId =
      rawModel && VALID_MODELS.has(rawModel as ModelId)
        ? (rawModel as ModelId)
        : fraudEngine.getPipelineConfig().bestModelId;

    const seenFingerprints = new Set<string>();
    let missingValuesImputed = 0;
    let duplicatesRemoved = 0;
    const results = [];

    let fraudulent = 0;
    let review = 0;
    let legitimate = 0;
    let totalVolumeUsd = 0;
    let flaggedVolumeUsd = 0;

    for (const row of body.transactions) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const { input, imputedCount } = validateTransactionBody({
        ...(row as Record<string, unknown>),
        modelId,
      });

      const fp = `${input.cardLast4}|${input.merchant.toLowerCase()}|${input.amount}|${input.hourOfDay}|${input.txVelocity1h}`;
      if (seenFingerprints.has(fp)) {
        duplicatesRemoved++;
        continue;
      }
      seenFingerprints.add(fp);
      missingValuesImputed += imputedCount;

      const scored = fraudEngine.predictTransaction(input, 'batch', true);
      results.push(scored);
      totalVolumeUsd += scored.amount;
      if (scored.decision === 'fraudulent') {
        fraudulent++;
        flaggedVolumeUsd += scored.amount;
      } else if (scored.decision === 'review') {
        review++;
      } else {
        legitimate++;
      }
    }

    const response: BatchPredictResponse = {
      batchId: `BATCH-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      processedAt: new Date().toISOString(),
      modelUsed: modelId,
      preprocessingReport: {
        totalRowsReceived: body.transactions.length,
        validRowsProcessed: results.length,
        missingValuesImputed,
        duplicatesRemoved,
      },
      summary: {
        fraudulent,
        review,
        legitimate,
        totalVolumeUsd: Number(totalVolumeUsd.toFixed(2)),
        flaggedVolumeUsd: Number(flaggedVolumeUsd.toFixed(2)),
      },
      results,
    };

    res.status(201).json(response);
  });

  app.get('/api/transactions', (req, res) => {
    const decision = typeof req.query.decision === 'string' ? req.query.decision : 'all';
    const reviewStatus = typeof req.query.reviewStatus === 'string' ? req.query.reviewStatus : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100;
    const limit = Number.isFinite(limitRaw) ? limitRaw : 100;

    res.json({
      summary: fraudEngine.getLedgerSummary(),
      transactions: fraudEngine.getTransactions({ decision, reviewStatus, search, limit }),
    });
  });

  app.patch('/api/transactions/:id/review', (req, res) => {
    const id = sanitizeString(req.params.id, '', 32);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const status = typeof body.reviewStatus === 'string' ? body.reviewStatus : '';

    if (!VALID_REVIEW_STATUS.has(status as ReviewStatus)) {
      res.status(400).json({ error: 'Invalid reviewStatus. Must be unreviewed, confirmed_fraud, or false_positive.' });
      return;
    }

    const notes = typeof body.reviewNotes === 'string' ? sanitizeString(body.reviewNotes, '', 200) : undefined;
    const updated = fraudEngine.reviewTransaction(id, status as ReviewStatus, notes);
    if (!updated) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }

    res.json({
      transaction: updated,
      summary: fraudEngine.getLedgerSummary(),
    });
  });

  app.get('/api/research', (_req, res) => {
    res.json(RESEARCH_PAPER_DATA);
  });

  // Catch unmatched /api/* routes cleanly as JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // --- Frontend Serving (Vite Dev Middleware or Production Static Dist) ---
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CardGuard ML server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
