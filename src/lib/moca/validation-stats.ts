/**
 * ابزارهای آماری اعتبارسنجی بالینی MoCA (فاز ۵) — خالص و قطعی.
 *
 * شاخص‌ها: ICC(2,1) توافق مطلق دوطرفه تصادفی، Bland–Altman، پیرسون،
 * حساسیت/ویژگی در نقطه‌ی برش، AUC منحنی ROC (رتبه‌ای من–ویتنی)، SUS.
 * جهت برش MoCA: نمره‌ی کمتر = آسیب‌پذیرتر؛ positive در این ابزارها یعنی
 * «غربالگری مثبت» (نمره ≤ برش) مگر در rocCurve که قرارداد صریح دارد.
 */

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sampleVariance(values: readonly number[], center: number): number {
  if (values.length < 2) return 0;
  return values.reduce((sum, value) => sum + (value - center) ** 2, 0) / (values.length - 1);
}

export function pearson(xs: readonly number[], ys: readonly number[]): number | null {
  if (xs.length !== ys.length || xs.length < 2) return null;
  const mx = mean(xs);
  const my = mean(ys);
  let numerator = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < xs.length; i++) {
    numerator += (xs[i] - mx) * (ys[i] - my);
    sumX += (xs[i] - mx) ** 2;
    sumY += (ys[i] - my) ** 2;
  }
  const denom = Math.sqrt(sumX * sumY);
  return denom === 0 ? null : numerator / denom;
}

export type IccResult = {
  icc: number | null;
  subjects: number;
  raters: number;
  msBetweenSubjects: number;
  msBetweenRaters: number;
  msError: number;
};

/** ICC(2,1): دوطرفه تصادفی، توافق مطلق، اندازه‌گیری تکی. matrix[subject][rater]. */
export function icc21(matrix: readonly (readonly number[])[]): IccResult {
  const n = matrix.length;
  const k = n ? matrix[0].length : 0;
  const empty: IccResult = { icc: null, subjects: n, raters: k, msBetweenSubjects: 0, msBetweenRaters: 0, msError: 0 };
  if (n < 2 || k < 2 || matrix.some((row) => row.length !== k)) return empty;

  const grand = mean(matrix.flat());
  const rowMeans = matrix.map((row) => mean(row));
  const colMeans = Array.from({ length: k }, (_, j) => mean(matrix.map((row) => row[j])));

  const ssBetweenSubjects = k * rowMeans.reduce((sum, value) => sum + (value - grand) ** 2, 0);
  const ssBetweenRaters = n * colMeans.reduce((sum, value) => sum + (value - grand) ** 2, 0);
  const ssTotal = matrix.flat().reduce((sum, value) => sum + (value - grand) ** 2, 0);
  const msBetweenSubjects = ssBetweenSubjects / (n - 1);
  const msBetweenRaters = ssBetweenRaters / (k - 1);
  const ssError = Math.max(0, ssTotal - ssBetweenSubjects - ssBetweenRaters);
  const msError = ssError / ((n - 1) * (k - 1));

  const denominator = msBetweenSubjects + (k - 1) * msError + (k / n) * (msBetweenRaters - msError);
  const icc = denominator === 0 ? null : (msBetweenSubjects - msError) / denominator;
  return { icc: icc === null ? null : Math.round(icc * 10000) / 10000, subjects: n, raters: k, msBetweenSubjects, msBetweenRaters, msError };
}

export type BlandAltmanResult = {
  n: number;
  bias: number;
  sdDiff: number;
  lowerLimit: number;
  upperLimit: number;
  pairs: { a: number; b: number; mean: number; diff: number }[];
};

export function blandAltman(a: readonly number[], b: readonly number[]): BlandAltmanResult | null {
  if (a.length !== b.length || a.length < 2) return null;
  const pairs = a.map((valueA, i) => ({
    a: valueA,
    b: b[i],
    mean: (valueA + b[i]) / 2,
    diff: valueA - b[i],
  }));
  const diffs = pairs.map((pair) => pair.diff);
  const bias = mean(diffs);
  const sdDiff = Math.sqrt(sampleVariance(diffs, bias));
  return {
    n: pairs.length,
    bias,
    sdDiff,
    lowerLimit: bias - 1.96 * sdDiff,
    upperLimit: bias + 1.96 * sdDiff,
    pairs,
  };
}

export type ClassificationMetrics = {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  sensitivity: number | null;
  specificity: number | null;
  accuracy: number | null;
  ppv: number | null;
  npv: number | null;
};

/**
 * حساسیت/ویژگی در نقطه‌ی برش MoCA: مرجع (paper) و شاخص (digital)؛
 * مثبت یعنی نمره ≤ cutoff (غربالگری مثبت برای اختلال شناختی).
 */
export function classifyAtCutoff(reference: readonly number[], index: readonly number[], cutoff: number): ClassificationMetrics {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  const length = Math.min(reference.length, index.length);
  for (let i = 0; i < length; i++) {
    const referencePositive = reference[i] <= cutoff;
    const indexPositive = index[i] <= cutoff;
    if (referencePositive && indexPositive) tp++;
    else if (!referencePositive && indexPositive) fp++;
    else if (!referencePositive && !indexPositive) tn++;
    else fn++;
  }
  const ratio = (num: number, den: number) => (den === 0 ? null : num / den);
  return {
    tp,
    fp,
    tn,
    fn,
    sensitivity: ratio(tp, tp + fn),
    specificity: ratio(tn, tn + fp),
    accuracy: ratio(tp + tn, tp + fp + tn + fn),
    ppv: ratio(tp, tp + fp),
    npv: ratio(tn, tn + fn),
  };
}

export type RocPoint = { threshold: number; sensitivity: number; specificity: number };

/** قرارداد: امتیاز بالاتر = احتمال بیشترِ کلاس مثبت. AUC با رتبه‌ی من–ویتنی (با تساوی‌ها). */
export function rocCurve(labels: readonly boolean[], scores: readonly number[]): { auc: number | null; points: RocPoint[] } {
  const positives = scores.filter((_, i) => labels[i]);
  const negatives = scores.filter((_, i) => !labels[i]);
  if (!positives.length || !negatives.length) return { auc: null, points: [] };

  let wins = 0;
  for (const positive of positives) {
    for (const negative of negatives) {
      if (positive > negative) wins += 1;
      else if (positive === negative) wins += 0.5;
    }
  }
  const auc = Math.round((wins / (positives.length * negatives.length)) * 10000) / 10000;

  const thresholds = [...new Set(scores)].sort((a, b) => b - a);
  const points = thresholds.map((threshold) => {
    let tp = 0, fn = 0, tn = 0, fp = 0;
    labels.forEach((label, i) => {
      const predicted = scores[i] >= threshold;
      if (label && predicted) tp++;
      else if (label) fn++;
      else if (predicted) fp++;
      else tn++;
    });
    return {
      threshold,
      sensitivity: tp + fn ? tp / (tp + fn) : 0,
      specificity: tn + fp ? tn / (tn + fp) : 0,
    };
  });
  return { auc, points };
}

/** نمره‌ی SUS استاندارد از ۱۰ سؤال لیکرت ۱..۵ (۰ تا ۱۰۰)؛ ورودی نامعتبر null. */
export function susScore(answers: readonly number[]): number | null {
  if (answers.length !== 10 || answers.some((value) => !Number.isInteger(value) || value < 1 || value > 5)) return null;
  let total = 0;
  answers.forEach((value, index) => {
    total += index % 2 === 0 ? value - 1 : 5 - value;
  });
  return total * 2.5;
}
