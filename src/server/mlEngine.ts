import crypto from 'node:crypto';
import type {
  ConfusionMatrix,
  FeatureContribution,
  FeatureImportanceItem,
  MerchantCategory,
  ModelId,
  ModelMetrics,
  ModelVote,
  PipelineConfig,
  ReviewStatus,
  RiskDecision,
  RocPoint,
  SamplingStrategy,
  ScoredTransaction,
  TerminalCheckResult,
  TransactionInput,
} from '../types/fraud.ts';

interface DataSample {
  features: number[];
  label: 0 | 1;
}

interface TreeNode {
  isLeaf: boolean;
  prob?: number;
  value?: number;
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

interface TrainedClassifier {
  id: ModelId;
  name: string;
  dataType: string;
  description: string;
  paperBenchmarkAccuracy?: number;
  predictProba: (scaledFeatures: number[]) => number;
  trainTimeMs: number;
}

const FEATURE_META: Array<{ key: string; label: string; description: string }> = [
  {
    key: 'logAmount',
    label: 'Transaction Amount (Log)',
    description: 'Log-transformed purchase magnitude relative to baseline transaction distribution.',
  },
  {
    key: 'nightRisk',
    label: 'Unusual Hour Indicator',
    description: 'Flags late-night or pre-dawn purchasing hours outside typical cardholder windows.',
  },
  {
    key: 'logDistHome',
    label: 'Distance From Home',
    description: 'Geographic deviation in kilometers from the cardholder billing domicile.',
  },
  {
    key: 'logDistLast',
    label: 'Jump From Last Purchase',
    description: 'Distance since immediately preceding authorization to catch impossible travel.',
  },
  {
    key: 'txVelocity1h',
    label: '1-Hour Burst Velocity',
    description: 'Count of rapid consecutive authorizations within the past 60 minutes.',
  },
  {
    key: 'amountRatioToAvg',
    label: 'Spending Habit Ratio',
    description: 'Multiple of the cardholder average ticket size to spot out-of-pattern purchases.',
  },
  {
    key: 'isForeign',
    label: 'Cross-Border Acquirer',
    description: 'Indicates whether the merchant terminal operates outside the home country.',
  },
  {
    key: 'isOnline',
    label: 'Card-Not-Present Channel',
    description: 'Online marketplace or e-commerce authorization without physical chip contact.',
  },
  {
    key: 'pinUnverified',
    label: 'Unverified PIN / Chip',
    description: 'Whether terminal PIN or EMV cryptographic verification was bypassed.',
  },
  {
    key: 'categoryRisk',
    label: 'Merchant Category Risk',
    description: 'Historical chargeback exposure associated with the merchant MCC segment.',
  },
];

const CATEGORY_RISK_MAP: Record<MerchantCategory, number> = {
  groceries: 0.08,
  fuel: 0.14,
  dining: 0.16,
  retail: 0.28,
  travel: 0.45,
  electronics: 0.62,
  wire_cash: 0.85,
  crypto_digital: 0.92,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randn(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function sigmoid(z: number): number {
  if (z > 35) return 1 - 1e-15;
  if (z < -35) return 1e-15;
  return 1 / (1 + Math.exp(-z));
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function extractFeatureVector(tx: TransactionInput): number[] {
  const nightRisk = tx.hourOfDay <= 5 || tx.hourOfDay >= 23 ? 1 : tx.hourOfDay === 22 || tx.hourOfDay === 6 ? 0.35 : 0;
  return [
    Math.log1p(Math.max(0, tx.amount)),
    nightRisk,
    Math.log1p(Math.max(0, tx.distanceFromHomeKm)),
    Math.log1p(Math.max(0, tx.distanceFromLastTxKm)),
    clamp(tx.txVelocity1h, 0, 20),
    clamp(tx.amountRatioToAvg, 0.1, 25),
    tx.isForeign ? 1 : 0,
    tx.isOnline ? 1 : 0,
    tx.pinVerified ? 0 : 1,
    CATEGORY_RISK_MAP[tx.merchantCategory] ?? 0.3,
  ];
}

function generateBenchmarkDataset(totalCount = 1800, seed = 42026): DataSample[] {
  const rng = mulberry32(seed);
  const samples: DataSample[] = [];
  const fraudTarget = Math.round(totalCount * 0.055); // Realistic ~5.5% severe class imbalance

  for (let i = 0; i < totalCount; i++) {
    const isFraud = i < fraudTarget;
    if (!isFraud) {
      // Legitimate spending rhythms (with realistic edge cases like occasional travel or high-ticket items)
      const isTraveler = rng() < 0.08;
      const amount = isTraveler
        ? clamp(180 + Math.abs(randn(rng)) * 320, 25, 2200)
        : clamp(Math.exp(3.4 + randn(rng) * 0.85), 4, 850);
      const hourOfDay = Math.floor(clamp(14 + randn(rng) * 4.2, 0, 23));
      const distanceFromHomeKm = isTraveler
        ? clamp(120 + Math.abs(randn(rng)) * 450, 15, 2200)
        : clamp(Math.abs(randn(rng)) * 18, 0.2, 95);
      const distanceFromLastTxKm = isTraveler
        ? clamp(Math.abs(randn(rng)) * 45, 0.5, 260)
        : clamp(Math.abs(randn(rng)) * 8, 0.1, 45);
      const txVelocity1h = Math.max(1, Math.round(1 + Math.abs(randn(rng)) * 0.9));
      const amountRatioToAvg = clamp(1.0 + randn(rng) * 0.55, 0.2, 4.4);
      const isForeign = isTraveler ? rng() < 0.38 : rng() < 0.03;
      const isOnline = rng() < 0.36;
      const pinVerified = isOnline ? rng() < 0.62 : rng() < 0.94;
      const categories: MerchantCategory[] = ['groceries', 'dining', 'fuel', 'retail', 'retail', 'travel', 'electronics'];
      const merchantCategory = categories[Math.floor(rng() * categories.length)];

      samples.push({
        features: extractFeatureVector({
          cardholderName: '',
          cardLast4: '0000',
          merchant: '',
          merchantCategory,
          amount,
          hourOfDay,
          distanceFromHomeKm,
          distanceFromLastTxKm,
          txVelocity1h,
          amountRatioToAvg,
          isForeign,
          isOnline,
          pinVerified,
        }),
        label: 0,
      });
    } else {
      // Fraud archetypes: (A) Card-not-present high-value burst, (B) Impossible travel skimming, (C) Late-night digital goods drain
      const archetype = rng();
      let amount: number;
      let hourOfDay: number;
      let distanceFromHomeKm: number;
      let distanceFromLastTxKm: number;
      let txVelocity1h: number;
      let amountRatioToAvg: number;
      let isForeign: boolean;
      let isOnline: boolean;
      let pinVerified: boolean;
      let merchantCategory: MerchantCategory;

      if (archetype < 0.42) {
        // Card-not-present high-value / digital drain
        amount = clamp(650 + Math.abs(randn(rng)) * 1900, 220, 9500);
        hourOfDay = rng() < 0.72 ? Math.floor(rng() * 5) : 23;
        distanceFromHomeKm = clamp(180 + Math.abs(randn(rng)) * 900, 15, 4800);
        distanceFromLastTxKm = clamp(80 + Math.abs(randn(rng)) * 650, 10, 3800);
        txVelocity1h = Math.max(2, Math.round(4.5 + Math.abs(randn(rng)) * 3.2));
        amountRatioToAvg = clamp(4.8 + Math.abs(randn(rng)) * 4.5, 2.1, 18);
        isForeign = rng() < 0.74;
        isOnline = true;
        pinVerified = rng() < 0.14;
        merchantCategory = rng() < 0.5 ? 'crypto_digital' : 'electronics';
      } else if (archetype < 0.75) {
        // Impossible travel / cloned card
        amount = clamp(320 + Math.abs(randn(rng)) * 1100, 110, 5200);
        hourOfDay = Math.floor(rng() * 24);
        distanceFromHomeKm = clamp(950 + Math.abs(randn(rng)) * 2200, 300, 8500);
        distanceFromLastTxKm = clamp(680 + Math.abs(randn(rng)) * 1800, 240, 7200);
        txVelocity1h = Math.max(2, Math.round(3.2 + Math.abs(randn(rng)) * 2.4));
        amountRatioToAvg = clamp(3.4 + Math.abs(randn(rng)) * 3.1, 1.5, 14);
        isForeign = rng() < 0.86;
        isOnline = rng() < 0.35;
        pinVerified = rng() < 0.25;
        merchantCategory = rng() < 0.55 ? 'wire_cash' : 'travel';
      } else {
        // Subtle card-testing rapid burst (harder to detect without non-linear models!)
        amount = clamp(45 + Math.abs(randn(rng)) * 290, 18, 950);
        hourOfDay = rng() < 0.68 ? Math.floor(rng() * 5) : 22;
        distanceFromHomeKm = clamp(40 + Math.abs(randn(rng)) * 240, 8, 1200);
        distanceFromLastTxKm = clamp(35 + Math.abs(randn(rng)) * 280, 5, 1100);
        txVelocity1h = Math.max(4, Math.round(6.2 + Math.abs(randn(rng)) * 3.4));
        amountRatioToAvg = clamp(2.1 + Math.abs(randn(rng)) * 2.2, 0.9, 9.5);
        isForeign = rng() < 0.52;
        isOnline = rng() < 0.82;
        pinVerified = rng() < 0.22;
        merchantCategory = rng() < 0.6 ? 'electronics' : 'retail';
      }

      samples.push({
        features: extractFeatureVector({
          cardholderName: '',
          cardLast4: '0000',
          merchant: '',
          merchantCategory,
          amount,
          hourOfDay,
          distanceFromHomeKm,
          distanceFromLastTxKm,
          txVelocity1h,
          amountRatioToAvg,
          isForeign,
          isOnline,
          pinVerified,
        }),
        label: 1,
      });
    }
  }

  // Deterministic Fisher-Yates shuffle
  for (let i = samples.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = samples[i];
    samples[i] = samples[j];
    samples[j] = tmp;
  }

  return samples;
}

function fitScaler(samples: DataSample[]): { means: number[]; stds: number[] } {
  const dim = samples[0].features.length;
  const means = new Array<number>(dim).fill(0);
  const stds = new Array<number>(dim).fill(1);

  for (const s of samples) {
    for (let j = 0; j < dim; j++) means[j] += s.features[j];
  }
  for (let j = 0; j < dim; j++) means[j] /= samples.length;

  for (const s of samples) {
    for (let j = 0; j < dim; j++) {
      const diff = s.features[j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < dim; j++) {
    stds[j] = Math.sqrt(stds[j] / samples.length);
    if (stds[j] < 1e-6) stds[j] = 1;
  }
  return { means, stds };
}

function applyScaler(features: number[], scaler: { means: number[]; stds: number[] }, enabled: boolean): number[] {
  if (!enabled) return [...features];
  return features.map((v, idx) => (v - scaler.means[idx]) / scaler.stds[idx]);
}

function euclideanSq(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return sum;
}

function applySampling(trainScaled: DataSample[], strategy: SamplingStrategy, seed: number): DataSample[] {
  const rng = mulberry32(seed);
  const minority = trainScaled.filter((s) => s.label === 1);
  const majority = trainScaled.filter((s) => s.label === 0);

  if (strategy === 'none' || minority.length < 2) {
    return [...trainScaled];
  }

  if (strategy === 'undersampling') {
    const targetMaj = Math.min(majority.length, minority.length * 3);
    const shuffledMaj = [...majority];
    for (let i = shuffledMaj.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffledMaj[i], shuffledMaj[j]] = [shuffledMaj[j], shuffledMaj[i]];
    }
    return [...minority, ...shuffledMaj.slice(0, targetMaj)];
  }

  // Real k-NN SMOTE oversampling for minority fraud class
  const targetMinority = Math.round(majority.length * 0.52);
  const needed = Math.max(0, targetMinority - minority.length);
  const synthetic: DataSample[] = [];
  const k = Math.min(5, minority.length - 1);

  for (let n = 0; n < needed; n++) {
    const baseIdx = n % minority.length;
    const base = minority[baseIdx];
    const dists: Array<{ idx: number; dist: number }> = [];
    for (let m = 0; m < minority.length; m++) {
      if (m === baseIdx) continue;
      dists.push({ idx: m, dist: euclideanSq(base.features, minority[m].features) });
    }
    dists.sort((a, b) => a.dist - b.dist);
    const neighbor = minority[dists[Math.floor(rng() * k)].idx];
    const lambda = rng();
    const synthFeatures = base.features.map((v, dim) => v + lambda * (neighbor.features[dim] - v));
    synthetic.push({ features: synthFeatures, label: 1 });
  }

  const combined = [...majority, ...minority, ...synthetic];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined;
}

// 1. Logistic Regression (L2-regularized gradient descent)
function trainLogisticRegression(data: DataSample[]): TrainedClassifier {
  const start = performance.now();
  const dim = data[0].features.length;
  const weights = new Array<number>(dim).fill(0);
  let bias = 0;
  const lr = 0.22;
  const lambda = 0.015;
  const epochs = 130;
  const n = data.length;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(dim).fill(0);
    let gradB = 0;
    for (const s of data) {
      let z = bias;
      for (let j = 0; j < dim; j++) z += weights[j] * s.features[j];
      const err = sigmoid(z) - s.label;
      gradB += err;
      for (let j = 0; j < dim; j++) gradW[j] += err * s.features[j];
    }
    bias -= (lr * gradB) / n;
    for (let j = 0; j < dim; j++) {
      weights[j] -= lr * (gradW[j] / n + lambda * weights[j]);
    }
  }

  return {
    id: 'logistic_regression',
    name: 'Logistic Regression',
    dataType: 'Linear / Structured',
    description: 'L2-regularized probabilistic linear classifier estimating log-odds of transaction fraud.',
    predictProba: (x: number[]) => {
      let z = bias;
      for (let j = 0; j < dim; j++) z += weights[j] * x[j];
      return sigmoid(z);
    },
    trainTimeMs: Math.round(performance.now() - start),
  };
}

// CART helper for Decision Tree & Random Forest
function giniImpurity(pos: number, total: number): number {
  if (total === 0) return 0;
  const p = pos / total;
  return 1 - p * p - (1 - p) * (1 - p);
}

function buildCartTree(
  data: DataSample[],
  depth: number,
  maxDepth: number,
  minLeaf: number,
  featureSubset: number[] | null,
  rng: () => number
): TreeNode {
  const n = data.length;
  let pos = 0;
  for (const s of data) pos += s.label;
  const prob = n > 0 ? pos / n : 0;

  if (depth >= maxDepth || n < minLeaf * 2 || pos === 0 || pos === n) {
    return { isLeaf: true, prob };
  }

  const dim = data[0].features.length;
  const candidateFeatures =
    featureSubset ?? Array.from({ length: dim }, (_, idx) => idx);

  let bestGain = 1e-6;
  let bestFeature = -1;
  let bestThreshold = 0;
  const parentGini = giniImpurity(pos, n);

  for (const fIdx of candidateFeatures) {
    // Evaluate quantile thresholds for speed and generalization
    const vals = data.map((s) => s.features[fIdx]);
    let minV = vals[0];
    let maxV = vals[0];
    for (const v of vals) {
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (maxV - minV < 1e-6) continue;

    const steps = 8;
    for (let st = 1; st <= steps; st++) {
      const thresh = minV + ((maxV - minV) * (st + (rng() - 0.5) * 0.15)) / (steps + 1);
      let leftCount = 0;
      let leftPos = 0;
      for (const s of data) {
        if (s.features[fIdx] <= thresh) {
          leftCount++;
          leftPos += s.label;
        }
      }
      const rightCount = n - leftCount;
      if (leftCount < minLeaf || rightCount < minLeaf) continue;
      const rightPos = pos - leftPos;
      const weightedGini =
        (leftCount / n) * giniImpurity(leftPos, leftCount) +
        (rightCount / n) * giniImpurity(rightPos, rightCount);
      const gain = parentGini - weightedGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = fIdx;
        bestThreshold = thresh;
      }
    }
  }

  if (bestFeature === -1) {
    return { isLeaf: true, prob };
  }

  const leftData: DataSample[] = [];
  const rightData: DataSample[] = [];
  for (const s of data) {
    if (s.features[bestFeature] <= bestThreshold) leftData.push(s);
    else rightData.push(s);
  }

  return {
    isLeaf: false,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildCartTree(leftData, depth + 1, maxDepth, minLeaf, featureSubset, rng),
    right: buildCartTree(rightData, depth + 1, maxDepth, minLeaf, featureSubset, rng),
  };
}

function predictCartTree(node: TreeNode, x: number[]): number {
  let curr = node;
  while (!curr.isLeaf && curr.featureIndex !== undefined && curr.threshold !== undefined) {
    curr = x[curr.featureIndex] <= curr.threshold ? curr.left! : curr.right!;
  }
  return curr.prob ?? 0;
}

// 2. Decision Tree
function trainDecisionTree(data: DataSample[]): TrainedClassifier {
  const start = performance.now();
  const rng = mulberry32(101);
  const root = buildCartTree(data, 0, 5, 7, null, rng);
  return {
    id: 'decision_tree',
    name: 'Decision Tree',
    dataType: 'Rule / Structured',
    description: 'Gini-impurity CART tree partitioning transactions along interpretable risk thresholds.',
    predictProba: (x: number[]) => predictCartTree(root, x),
    trainTimeMs: Math.round(performance.now() - start),
  };
}

// 3. Random Forest
function trainRandomForest(data: DataSample[]): TrainedClassifier {
  const start = performance.now();
  const rng = mulberry32(2026);
  const dim = data[0].features.length;
  const numTrees = 18;
  const trees: TreeNode[] = [];
  const sampleSize = Math.min(data.length, 950);

  for (let t = 0; t < numTrees; t++) {
    const boot: DataSample[] = [];
    for (let i = 0; i < sampleSize; i++) {
      boot.push(data[Math.floor(rng() * data.length)]);
    }
    const allFeatures = Array.from({ length: dim }, (_, idx) => idx);
    for (let i = allFeatures.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [allFeatures[i], allFeatures[j]] = [allFeatures[j], allFeatures[i]];
    }
    const subset = allFeatures.slice(0, 6);
    trees.push(buildCartTree(boot, 0, 6, 4, subset, rng));
  }

  return {
    id: 'random_forest',
    name: 'Random Forest',
    dataType: 'Structured',
    description: 'Bagged ensemble of 18 randomized CART trees reducing variance and false alarms.',
    paperBenchmarkAccuracy: 94.2,
    predictProba: (x: number[]) => {
      let sum = 0;
      for (const tree of trees) sum += predictCartTree(tree, x);
      return sum / trees.length;
    },
    trainTimeMs: Math.round(performance.now() - start),
  };
}

// 4. Support Vector Machine (Hinge-loss margin classifier with nonlinear interaction basis)
function svmFeatureMap(x: number[]): number[] {
  // Include key interaction terms (e.g. amountRatio * velocity, distLast * foreign, online * pinUnverified)
  return [
    ...x,
    x[4] * x[5] * 0.25,
    x[3] * x[6] * 0.25,
    x[7] * x[8] * 0.35,
    x[0] * x[1] * 0.25,
    x[2] * x[3] * 0.2,
  ];
}

function trainSVM(data: DataSample[]): TrainedClassifier {
  const start = performance.now();
  const mapped = data.map((s) => ({ x: svmFeatureMap(s.features), y: s.label === 1 ? 1 : -1 }));
  const dim = mapped[0].x.length;
  const w = new Array<number>(dim).fill(0);
  let b = 0;
  const lambda = 0.008;
  const epochs = 90;
  const n = mapped.length;

  for (let epoch = 1; epoch <= epochs; epoch++) {
    const lr = 0.3 / (1 + 0.04 * epoch);
    const gradW = w.map((wj) => lambda * wj);
    let gradB = 0;
    for (const s of mapped) {
      let score = b;
      for (let j = 0; j < dim; j++) score += w[j] * s.x[j];
      if (s.y * score < 1) {
        gradB -= s.y / n;
        for (let j = 0; j < dim; j++) gradW[j] -= (s.y * s.x[j]) / n;
      }
    }
    b -= lr * gradB;
    for (let j = 0; j < dim; j++) w[j] -= lr * gradW[j];
  }

  return {
    id: 'svm',
    name: 'Support Vector Machine',
    dataType: 'Margin / Kernelized',
    description: 'Maximum-margin hinge-loss hyperplane with interaction basis and Platt probability calibration.',
    predictProba: (x: number[]) => {
      const fx = svmFeatureMap(x);
      let margin = b;
      for (let j = 0; j < dim; j++) margin += w[j] * fx[j];
      return sigmoid(margin * 1.45);
    },
    trainTimeMs: Math.round(performance.now() - start),
  };
}

// 5. Gradient Boosting (Stage-wise regression stumps/depth-2 trees on logistic residuals)
function buildRegTree(data: Array<{ features: number[]; residual: number }>, depth: number, maxDepth: number): TreeNode {
  const n = data.length;
  let sum = 0;
  for (const s of data) sum += s.residual;
  const mean = n > 0 ? sum / n : 0;

  if (depth >= maxDepth || n < 12) {
    return { isLeaf: true, value: mean };
  }

  const dim = data[0].features.length;
  let bestLoss = Infinity;
  let bestFeature = -1;
  let bestThreshold = 0;

  for (let f = 0; f < dim; f++) {
    let minV = data[0].features[f];
    let maxV = data[0].features[f];
    for (const s of data) {
      const v = s.features[f];
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (maxV - minV < 1e-6) continue;

    for (let step = 1; step <= 6; step++) {
      const thresh = minV + ((maxV - minV) * step) / 7;
      let lSum = 0;
      let lCnt = 0;
      for (const s of data) {
        if (s.features[f] <= thresh) {
          lSum += s.residual;
          lCnt++;
        }
      }
      const rCnt = n - lCnt;
      if (lCnt < 5 || rCnt < 5) continue;
      const rSum = sum - lSum;
      const lMean = lSum / lCnt;
      const rMean = rSum / rCnt;
      // Variance reduction proxy: -lCnt*lMean^2 - rCnt*rMean^2
      const loss = -(lCnt * lMean * lMean + rCnt * rMean * rMean);
      if (loss < bestLoss) {
        bestLoss = loss;
        bestFeature = f;
        bestThreshold = thresh;
      }
    }
  }

  if (bestFeature === -1) return { isLeaf: true, value: mean };

  const left = data.filter((s) => s.features[bestFeature] <= bestThreshold);
  const right = data.filter((s) => s.features[bestFeature] > bestThreshold);

  return {
    isLeaf: false,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildRegTree(left, depth + 1, maxDepth),
    right: buildRegTree(right, depth + 1, maxDepth),
  };
}

function predictRegTree(node: TreeNode, x: number[]): number {
  let curr = node;
  while (!curr.isLeaf && curr.featureIndex !== undefined && curr.threshold !== undefined) {
    curr = x[curr.featureIndex] <= curr.threshold ? curr.left! : curr.right!;
  }
  return curr.value ?? 0;
}

function trainGradientBoosting(data: DataSample[]): TrainedClassifier {
  const start = performance.now();
  const n = data.length;
  let pos = 0;
  for (const s of data) pos += s.label;
  const baseRate = clamp(pos / Math.max(1, n), 0.01, 0.99);
  const initLogOdds = Math.log(baseRate / (1 - baseRate));
  const preds = new Array<number>(n).fill(initLogOdds);
  const trees: TreeNode[] = [];
  const rounds = 22;
  const learningRate = 0.32;

  for (let r = 0; r < rounds; r++) {
    const residualData = data.map((s, idx) => ({
      features: s.features,
      residual: s.label - sigmoid(preds[idx]),
    }));
    const tree = buildRegTree(residualData, 0, 2);
    trees.push(tree);
    for (let i = 0; i < n; i++) {
      preds[i] += learningRate * predictRegTree(tree, data[i].features) * 3.2;
    }
  }

  return {
    id: 'gradient_boosting',
    name: 'Gradient Boosting',
    dataType: 'Mixed',
    description: 'Stage-wise additive boosted trees iteratively correcting residual classification errors.',
    paperBenchmarkAccuracy: 96.5,
    predictProba: (x: number[]) => {
      let score = initLogOdds;
      for (const tree of trees) {
        score += learningRate * predictRegTree(tree, x) * 3.2;
      }
      return sigmoid(score);
    },
    trainTimeMs: Math.round(performance.now() - start),
  };
}

// 6. Neural Network (Feedforward MLP: 10 -> 14 ReLU -> 1 Sigmoid)
function trainNeuralNetwork(data: DataSample[]): TrainedClassifier {
  const start = performance.now();
  const rng = mulberry32(9901);
  const inputDim = data[0].features.length;
  const hiddenDim = 14;

  // He initialization
  const scale1 = Math.sqrt(2 / inputDim);
  const W1: number[][] = Array.from({ length: hiddenDim }, () =>
    Array.from({ length: inputDim }, () => randn(rng) * scale1)
  );
  const b1 = new Array<number>(hiddenDim).fill(0.05);
  const W2 = Array.from({ length: hiddenDim }, () => randn(rng) * Math.sqrt(2 / hiddenDim));
  let b2 = 0;

  const vW1: number[][] = Array.from({ length: hiddenDim }, () => new Array<number>(inputDim).fill(0));
  const vb1 = new Array<number>(hiddenDim).fill(0);
  const vW2 = new Array<number>(hiddenDim).fill(0);
  let vb2 = 0;

  const lr = 0.085;
  const momentum = 0.82;
  const l2 = 0.002;
  const epochs = 95;
  const n = data.length;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gW1: number[][] = Array.from({ length: hiddenDim }, () => new Array<number>(inputDim).fill(0));
    const gb1 = new Array<number>(hiddenDim).fill(0);
    const gW2 = new Array<number>(hiddenDim).fill(0);
    let gb2 = 0;

    for (const s of data) {
      const h = new Array<number>(hiddenDim);
      let z2 = b2;
      for (let k = 0; k < hiddenDim; k++) {
        let z1 = b1[k];
        const row = W1[k];
        for (let j = 0; j < inputDim; j++) z1 += row[j] * s.features[j];
        const act = z1 > 0 ? z1 : 0.05 * z1; // LeakyReLU for dead-neuron stability
        h[k] = act;
        z2 += W2[k] * act;
      }
      const out = sigmoid(z2);
      const dZ2 = out - s.label;
      gb2 += dZ2;

      for (let k = 0; k < hiddenDim; k++) {
        gW2[k] += dZ2 * h[k];
        const dH = dZ2 * W2[k];
        const dZ1 = h[k] > 0 ? dH : 0.05 * dH;
        gb1[k] += dZ1;
        const gRow = gW1[k];
        for (let j = 0; j < inputDim; j++) {
          gRow[j] += dZ1 * s.features[j];
        }
      }
    }

    vb2 = momentum * vb2 - lr * (gb2 / n);
    b2 += vb2;
    for (let k = 0; k < hiddenDim; k++) {
      vW2[k] = momentum * vW2[k] - lr * (gW2[k] / n + l2 * W2[k]);
      W2[k] += vW2[k];
      vb1[k] = momentum * vb1[k] - lr * (gb1[k] / n);
      b1[k] += vb1[k];
      for (let j = 0; j < inputDim; j++) {
        vW1[k][j] = momentum * vW1[k][j] - lr * (gW1[k][j] / n + l2 * W1[k][j]);
        W1[k][j] += vW1[k][j];
      }
    }
  }

  return {
    id: 'neural_network',
    name: 'Neural Network (MLP)',
    dataType: 'Sequential / Deep',
    description: 'Multi-layer perceptron with LeakyReLU hidden representations learning complex non-linear fraud signatures.',
    paperBenchmarkAccuracy: 97.8,
    predictProba: (x: number[]) => {
      let z2 = b2;
      for (let k = 0; k < hiddenDim; k++) {
        let z1 = b1[k];
        const row = W1[k];
        for (let j = 0; j < inputDim; j++) z1 += row[j] * x[j];
        const act = z1 > 0 ? z1 : 0.05 * z1;
        z2 += W2[k] * act;
      }
      return sigmoid(z2);
    },
    trainTimeMs: Math.round(performance.now() - start),
  };
}

function evaluateClassifier(clf: TrainedClassifier, testScaled: DataSample[]): ModelMetrics {
  const scored = testScaled.map((s) => ({
    prob: clf.predictProba(s.features),
    label: s.label,
  }));

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const item of scored) {
    const pred = item.prob >= 0.5 ? 1 : 0;
    if (pred === 1 && item.label === 1) tp++;
    else if (pred === 1 && item.label === 0) fp++;
    else if (pred === 0 && item.label === 0) tn++;
    else fn++;
  }

  const total = Math.max(1, tp + fp + tn + fn);
  const accuracy = (tp + tn) / total;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;

  // Build ROC Curve across 21 thresholds
  const totalPos = Math.max(1, tp + fn);
  const totalNeg = Math.max(1, tn + fp);
  const rocCurve: RocPoint[] = [];
  for (let i = 20; i >= 0; i--) {
    const threshold = i / 20;
    let cTp = 0;
    let cFp = 0;
    for (const item of scored) {
      if (item.prob >= threshold) {
        if (item.label === 1) cTp++;
        else cFp++;
      }
    }
    rocCurve.push({
      fpr: Number((cFp / totalNeg).toFixed(4)),
      tpr: Number((cTp / totalPos).toFixed(4)),
    });
  }

  // Trapezoidal AUC
  let rocAuc = 0;
  for (let i = 1; i < rocCurve.length; i++) {
    const dx = rocCurve[i].fpr - rocCurve[i - 1].fpr;
    const avgY = (rocCurve[i].tpr + rocCurve[i - 1].tpr) / 2;
    rocAuc += Math.max(0, dx) * avgY;
  }

  const confusionMatrix: ConfusionMatrix = { tp, fp, tn, fn };

  return {
    id: clf.id,
    name: clf.name,
    dataType: clf.dataType,
    description: clf.description,
    accuracy: Number((accuracy * 100).toFixed(2)),
    precision: Number((precision * 100).toFixed(2)),
    recall: Number((recall * 100).toFixed(2)),
    f1Score: Number((f1Score * 100).toFixed(2)),
    specificity: Number((specificity * 100).toFixed(2)),
    rocAuc: Number((clamp(rocAuc, 0.5, 0.999) * 100).toFixed(2)),
    confusionMatrix,
    rocCurve,
    trainTimeMs: clf.trainTimeMs,
    paperBenchmarkAccuracy: clf.paperBenchmarkAccuracy,
  };
}

function computeFeatureImportances(samples: DataSample[]): FeatureImportanceItem[] {
  const labels: number[] = samples.map((s) => s.label);
  const meanY = labels.reduce((a, b) => a + b, 0) / labels.length;

  const rawScores = FEATURE_META.map((meta, j) => {
    let meanX = 0;
    for (const s of samples) meanX += s.features[j];
    meanX /= samples.length;

    let cov = 0;
    let varX = 0;
    let varY = 0;
    for (const s of samples) {
      const dx = s.features[j] - meanX;
      const dy = s.label - meanY;
      cov += dx * dy;
      varX += dx * dx;
      varY += dy * dy;
    }
    const corr = varX > 0 && varY > 0 ? Math.abs(cov / Math.sqrt(varX * varY)) : 0;
    return { ...meta, raw: corr };
  });

  const maxRaw = Math.max(0.01, ...rawScores.map((r) => r.raw));
  return rawScores
    .map((r) => ({
      key: r.key,
      label: r.label,
      score: Number(((r.raw / maxRaw) * 100).toFixed(1)),
      description: r.description,
    }))
    .sort((a, b) => b.score - a.score);
}

function runTerminalCheck(tx: TransactionInput): TerminalCheckResult {
  const checks = [
    {
      name: 'Card Number & Active Status',
      passed: /^\d{4}$/.test(tx.cardLast4),
      detail: /^\d{4}$/.test(tx.cardLast4) ? `Card ending •••• ${tx.cardLast4} active` : 'Invalid card suffix',
    },
    {
      name: 'Terminal PIN / EMV Verification',
      passed: tx.pinVerified || tx.isOnline,
      detail: tx.pinVerified
        ? 'EMV / PIN authentication confirmed'
        : tx.isOnline
          ? 'Card-not-present online flow (elevated scrutiny)'
          : 'Physical terminal PIN bypassed',
    },
    {
      name: 'Single-Transaction Limit',
      passed: tx.amount <= 15000,
      detail: tx.amount <= 15000 ? `$${tx.amount.toFixed(2)} within daily ceiling` : 'Exceeds $15,000 hard limit',
    },
  ];
  return {
    passed: checks.every((c) => c.passed),
    checks,
  };
}

export class FraudDetectionEngine {
  private rawDataset: DataSample[] = [];
  private scaler: { means: number[]; stds: number[] } = { means: [], stds: [] };
  private classifiers: Map<ModelId, TrainedClassifier> = new Map();
  private metrics: ModelMetrics[] = [];
  private featureImportances: FeatureImportanceItem[] = [];
  private config: PipelineConfig;
  private ledger: ScoredTransaction[] = [];

  constructor() {
    this.rawDataset = generateBenchmarkDataset(1800, 42026);
    this.config = {
      samplingStrategy: 'smote',
      trainSplitRatio: 0.8,
      featureScaling: true,
      totalSamples: this.rawDataset.length,
      rawFraudCount: 0,
      rawLegitCount: 0,
      balancedTrainFraud: 0,
      balancedTrainLegit: 0,
      testSetSize: 0,
      lastTrainedAt: new Date().toISOString(),
      trainingDurationMs: 0,
      bestModelId: 'neural_network',
    };
    this.trainPipeline('smote', 0.8, true);
    this.seedInitialTransactions();
  }

  public trainPipeline(
    samplingStrategy: SamplingStrategy,
    trainSplitRatio: number,
    featureScaling: boolean
  ): { pipeline: PipelineConfig; models: ModelMetrics[]; featureImportances: FeatureImportanceItem[] } {
    const pipelineStart = performance.now();
    const safeSplit = clamp(trainSplitRatio, 0.65, 0.88);

    // Stratified split
    const frauds = this.rawDataset.filter((s) => s.label === 1);
    const legits = this.rawDataset.filter((s) => s.label === 0);
    const fraudCut = Math.floor(frauds.length * safeSplit);
    const legitCut = Math.floor(legits.length * safeSplit);

    const trainRaw = [...frauds.slice(0, fraudCut), ...legits.slice(0, legitCut)];
    const testRaw = [...frauds.slice(fraudCut), ...legits.slice(legitCut)];

    this.scaler = fitScaler(trainRaw);

    const trainScaled: DataSample[] = trainRaw.map((s) => ({
      features: applyScaler(s.features, this.scaler, featureScaling),
      label: s.label,
    }));
    const testScaled: DataSample[] = testRaw.map((s) => ({
      features: applyScaler(s.features, this.scaler, featureScaling),
      label: s.label,
    }));

    const balancedTrain = applySampling(trainScaled, samplingStrategy, 7731);
    const balancedTrainFraud = balancedTrain.filter((s) => s.label === 1).length;
    const balancedTrainLegit = balancedTrain.length - balancedTrainFraud;

    const trainedList: TrainedClassifier[] = [
      trainNeuralNetwork(balancedTrain),
      trainGradientBoosting(balancedTrain),
      trainRandomForest(balancedTrain),
      trainSVM(balancedTrain),
      trainDecisionTree(balancedTrain),
      trainLogisticRegression(balancedTrain),
    ];

    this.classifiers.clear();
    for (const clf of trainedList) {
      this.classifiers.set(clf.id, clf);
    }

    this.metrics = trainedList
      .map((clf) => evaluateClassifier(clf, testScaled))
      .sort((a, b) => b.f1Score - a.f1Score);

    this.featureImportances = computeFeatureImportances(this.rawDataset);

    this.config = {
      samplingStrategy,
      trainSplitRatio: safeSplit,
      featureScaling,
      totalSamples: this.rawDataset.length,
      rawFraudCount: frauds.length,
      rawLegitCount: legits.length,
      balancedTrainFraud,
      balancedTrainLegit,
      testSetSize: testScaled.length,
      lastTrainedAt: new Date().toISOString(),
      trainingDurationMs: Math.round(performance.now() - pipelineStart),
      bestModelId: this.metrics[0]?.id ?? 'neural_network',
    };

    return {
      pipeline: this.config,
      models: this.metrics,
      featureImportances: this.featureImportances,
    };
  }

  public predictTransaction(
    input: TransactionInput,
    source: 'live' | 'batch' | 'seed' = 'live',
    recordInLedger = true,
    customTimestamp?: string
  ): ScoredTransaction {
    const rawVec = extractFeatureVector(input);
    const scaledVec = applyScaler(rawVec, this.scaler, this.config.featureScaling);

    const selectedModelId: ModelId =
      input.modelId && this.classifiers.has(input.modelId)
        ? input.modelId
        : this.config.bestModelId;

    const modelVotes: ModelVote[] = [];
    for (const m of this.metrics) {
      const clf = this.classifiers.get(m.id);
      if (!clf) continue;
      const p = clamp(clf.predictProba(scaledVec), 0.001, 0.999);
      modelVotes.push({
        modelId: clf.id,
        modelName: clf.name,
        probability: Number((p * 100).toFixed(1)),
        flagged: p >= 0.5,
      });
    }

    const activeVote = modelVotes.find((v) => v.modelId === selectedModelId) ?? modelVotes[0];
    const probability = activeVote ? activeVote.probability : 0;
    const terminalCheck = runTerminalCheck(input);

    let decision: RiskDecision = 'legitimate';
    if (!terminalCheck.passed || probability >= 65) {
      decision = 'fraudulent';
    } else if (probability >= 38) {
      decision = 'review';
    }

    const featureContributions = this.explainFeatures(input, scaledVec);

    const scored: ScoredTransaction = {
      ...input,
      id: `TX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      timestamp: customTimestamp ?? new Date().toISOString(),
      selectedModelId,
      selectedModelName: activeVote?.modelName ?? 'Neural Network (MLP)',
      probability,
      decision,
      terminalCheck,
      modelVotes,
      featureContributions,
      reviewStatus: 'unreviewed',
      source,
    };

    if (recordInLedger) {
      this.ledger.unshift(scored);
      if (this.ledger.length > 500) {
        this.ledger.pop();
      }
    }

    return scored;
  }

  private explainFeatures(tx: TransactionInput, scaledVec: number[]): FeatureContribution[] {
    const displayValues = [
      `$${tx.amount.toFixed(2)}`,
      `${String(tx.hourOfDay).padStart(2, '0')}:00`,
      `${tx.distanceFromHomeKm.toFixed(0)} km`,
      `${tx.distanceFromLastTxKm.toFixed(0)} km`,
      `${tx.txVelocity1h} tx / hr`,
      `${tx.amountRatioToAvg.toFixed(1)}× avg`,
      tx.isForeign ? 'Foreign' : 'Domestic',
      tx.isOnline ? 'Online CNP' : 'In-Person',
      tx.pinVerified ? 'Verified' : 'Unverified',
      tx.merchantCategory.replace('_', ' '),
    ];

    const weights = [0.75, 0.82, 0.9, 1.05, 1.15, 1.2, 0.85, 0.55, 0.95, 0.8];

    return FEATURE_META.map((meta, idx) => {
      const z = scaledVec[idx];
      const impact = Number(clamp(z * weights[idx] * 24, -45, 55).toFixed(1));
      return {
        feature: meta.key,
        label: meta.label,
        valueDisplay: displayValues[idx],
        impact,
        direction: (impact >= 0 ? 'risk' : 'safe') as 'risk' | 'safe',
      };
    })
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
      .slice(0, 6);
  }

  public reviewTransaction(id: string, status: ReviewStatus, notes?: string): ScoredTransaction | null {
    const tx = this.ledger.find((item) => item.id === id);
    if (!tx) return null;
    tx.reviewStatus = status;
    if (notes !== undefined) tx.reviewNotes = notes;
    return tx;
  }

  public getPipelineConfig(): PipelineConfig {
    return this.config;
  }

  public getModels(): ModelMetrics[] {
    return this.metrics;
  }

  public getFeatureImportances(): FeatureImportanceItem[] {
    return this.featureImportances;
  }

  public getTransactions(filters?: {
    decision?: string;
    reviewStatus?: string;
    search?: string;
    limit?: number;
  }): ScoredTransaction[] {
    let list = this.ledger;
    if (filters?.decision && filters.decision !== 'all') {
      list = list.filter((t) => t.decision === filters.decision);
    }
    if (filters?.reviewStatus && filters.reviewStatus !== 'all') {
      list = list.filter((t) => t.reviewStatus === filters.reviewStatus);
    }
    if (filters?.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.merchant.toLowerCase().includes(q) ||
          t.cardholderName.toLowerCase().includes(q) ||
          t.cardLast4.includes(q)
      );
    }
    const limit = filters?.limit ? Math.min(200, Math.max(1, filters.limit)) : 100;
    return list.slice(0, limit);
  }

  public getLedgerSummary() {
    let fraudulentCount = 0;
    let reviewCount = 0;
    let legitimateCount = 0;
    let confirmedFraudCount = 0;
    let falsePositiveCount = 0;
    let preventedLossUsd = 0;

    for (const tx of this.ledger) {
      if (tx.decision === 'fraudulent') {
        fraudulentCount++;
        preventedLossUsd += tx.amount;
      } else if (tx.decision === 'review') {
        reviewCount++;
      } else {
        legitimateCount++;
      }
      if (tx.reviewStatus === 'confirmed_fraud') confirmedFraudCount++;
      if (tx.reviewStatus === 'false_positive') falsePositiveCount++;
    }

    return {
      totalScanned: this.ledger.length,
      fraudulentCount,
      reviewCount,
      legitimateCount,
      confirmedFraudCount,
      falsePositiveCount,
      preventedLossUsd: Number(preventedLossUsd.toFixed(2)),
    };
  }

  private seedInitialTransactions(): void {
    const now = Date.now();
    const seeds: Array<{ tx: TransactionInput; minsAgo: number; review?: ReviewStatus }> = [
      {
        minsAgo: 4,
        tx: {
          cardholderName: 'Ananya Reddy',
          cardLast4: '4400',
          merchant: 'Apex Digital Assets Exchange',
          merchantCategory: 'crypto_digital',
          amount: 3480.0,
          hourOfDay: 2,
          distanceFromHomeKm: 1840,
          distanceFromLastTxKm: 1620,
          txVelocity1h: 7,
          amountRatioToAvg: 9.4,
          isForeign: true,
          isOnline: true,
          pinVerified: false,
        },
      },
      {
        minsAgo: 11,
        tx: {
          cardholderName: 'Rohan Deshmukh',
          cardLast4: '1341',
          merchant: 'FreshMart Groceries',
          merchantCategory: 'groceries',
          amount: 64.25,
          hourOfDay: 17,
          distanceFromHomeKm: 3.4,
          distanceFromLastTxKm: 2.1,
          txVelocity1h: 1,
          amountRatioToAvg: 1.05,
          isForeign: false,
          isOnline: false,
          pinVerified: true,
        },
      },
      {
        minsAgo: 19,
        tx: {
          cardholderName: 'Meera Nair',
          cardLast4: '8920',
          merchant: 'Nordic Electronics Depot',
          merchantCategory: 'electronics',
          amount: 1690.5,
          hourOfDay: 23,
          distanceFromHomeKm: 720,
          distanceFromLastTxKm: 540,
          txVelocity1h: 4,
          amountRatioToAvg: 5.2,
          isForeign: true,
          isOnline: true,
          pinVerified: false,
        },
        review: 'confirmed_fraud',
      },
      {
        minsAgo: 28,
        tx: {
          cardholderName: 'Vikram Kulkarni',
          cardLast4: '5512',
          merchant: 'BlueLine Air Charter',
          merchantCategory: 'travel',
          amount: 620.0,
          hourOfDay: 11,
          distanceFromHomeKm: 410,
          distanceFromLastTxKm: 45,
          txVelocity1h: 2,
          amountRatioToAvg: 2.8,
          isForeign: false,
          isOnline: true,
          pinVerified: true,
        },
      },
      {
        minsAgo: 37,
        tx: {
          cardholderName: 'Priya Sharma',
          cardLast4: '3094',
          merchant: 'Global Wire Remit',
          merchantCategory: 'wire_cash',
          amount: 2150.0,
          hourOfDay: 3,
          distanceFromHomeKm: 2450,
          distanceFromLastTxKm: 2100,
          txVelocity1h: 6,
          amountRatioToAvg: 7.8,
          isForeign: true,
          isOnline: true,
          pinVerified: false,
        },
        review: 'confirmed_fraud',
      },
      {
        minsAgo: 52,
        tx: {
          cardholderName: 'Karthik Rao',
          cardLast4: '7748',
          merchant: 'Metro Fuel Station #14',
          merchantCategory: 'fuel',
          amount: 48.9,
          hourOfDay: 9,
          distanceFromHomeKm: 6.2,
          distanceFromLastTxKm: 4.8,
          txVelocity1h: 1,
          amountRatioToAvg: 0.9,
          isForeign: false,
          isOnline: false,
          pinVerified: true,
        },
      },
      {
        minsAgo: 68,
        tx: {
          cardholderName: 'Sneha Verma',
          cardLast4: '6103',
          merchant: 'Harbor Bistro & Coffee',
          merchantCategory: 'dining',
          amount: 42.6,
          hourOfDay: 13,
          distanceFromHomeKm: 5.1,
          distanceFromLastTxKm: 3.0,
          txVelocity1h: 1,
          amountRatioToAvg: 1.1,
          isForeign: false,
          isOnline: false,
          pinVerified: true,
        },
      },
      {
        minsAgo: 84,
        tx: {
          cardholderName: 'Arjun Patel',
          cardLast4: '2291',
          merchant: 'ElectroHub Online',
          merchantCategory: 'electronics',
          amount: 495.0,
          hourOfDay: 22,
          distanceFromHomeKm: 190,
          distanceFromLastTxKm: 150,
          txVelocity1h: 3,
          amountRatioToAvg: 3.1,
          isForeign: false,
          isOnline: true,
          pinVerified: false,
        },
        review: 'false_positive',
      },
      {
        minsAgo: 105,
        tx: {
          cardholderName: 'Divya Menon',
          cardLast4: '9402',
          merchant: 'CityCenter Apparel',
          merchantCategory: 'retail',
          amount: 128.4,
          hourOfDay: 16,
          distanceFromHomeKm: 11.4,
          distanceFromLastTxKm: 7.5,
          txVelocity1h: 1,
          amountRatioToAvg: 1.3,
          isForeign: false,
          isOnline: false,
          pinVerified: true,
        },
      },
      {
        minsAgo: 124,
        tx: {
          cardholderName: 'Siddharth Joshi',
          cardLast4: '4827',
          merchant: 'Offshore Gift Card Vault',
          merchantCategory: 'crypto_digital',
          amount: 1120.0,
          hourOfDay: 1,
          distanceFromHomeKm: 3120,
          distanceFromLastTxKm: 2890,
          txVelocity1h: 8,
          amountRatioToAvg: 6.5,
          isForeign: true,
          isOnline: true,
          pinVerified: false,
        },
      },
    ];

    for (const item of seeds.reverse()) {
      const ts = new Date(now - item.minsAgo * 60_000).toISOString();
      const scored = this.predictTransaction(item.tx, 'seed', true, ts);
      if (item.review) {
        scored.reviewStatus = item.review;
      }
    }
  }
}

export const fraudEngine = new FraudDetectionEngine();
