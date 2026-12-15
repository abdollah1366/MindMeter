/**
 * هندسه‌ی Trail Making فارسی (فاز ۱۲) — استخراج‌شده از فرم مرجع ۷٫۱ عرضه‌شده.
 *
 * منبع: Moca/39fad6b27773e754a1264ead60a8de74 (1).pdf
 * (عنوان داخلی: Moca-farsi-final، صفحه A4 ‏595×842pt، Adobe InDesign CS 2009).
 * روش: رندر ۳۰۰dpi + تشخیص دایره (Hough) روی ناحیه‌ی Trail + تطبیق برچسب از
 * spanهای متنی PDF (هر برچسب ≤۲٫۳pt از مرکز گره‌اش). مختصات زیر در فضای
 * نرمال‌شده‌ی ۰..۱ نسبت به bounding box گره‌ها هستند (x=۰ چپ، y=۰ بالا).
 * ترتیب و چیدمان دقیقاً مطابق فرم مرجع است؛ اتصال نمایشی فرم: ۱ ← آ ← ۲.
 *
 * این هندسه محرک «بازسازی‌شده از سند عرضه‌شده» است و تا تأیید رسمی،
 * clinicalApproved=false می‌ماند.
 */

export type TrailNode = {
  id: string;
  labelFa: string;
  x: number;
  y: number;
  /** شعاع دایره به‌صورت کسری از عرض bbox */
  r: number;
};

export const TRAIL_GEOMETRY_SOURCE = {
  documentTitle: "Moca-farsi-final",
  documentSha256: "62AA3BE4E722716EC049111189F3E8C97944C1A5E566E8E88B310060D1635D7D",
  pagePt: [595.3, 841.9],
  extraction: "300dpi render + HoughCircles + PDF text-span label matching (max dist 2.3pt)",
  geometryVersion: "fa-7.1-extracted-v1",
} as const;

const NODES_PT: [string, string, number, number, number][] = [
  // id, label, cxPt, cyPt, rPt
  ["seh", "ث", 425.2, 143.4, 11.2],
  ["alef", "آ", 488.9, 143.4, 9.4],
  ["n5", "۵", 384.6, 177.1, 9.4],
  ["beh", "ب", 476.5, 187.7, 11.1],
  ["n2", "۲", 523.2, 188.9, 9.7],
  ["n1", "۱", 424.7, 203.9, 11.3],
  ["n4", "۴", 465.6, 241.6, 9.5],
  ["teh", "ت", 393.6, 242.4, 9.5],
  ["n3", "۳", 522.6, 251.1, 11.0],
  ["peh", "پ", 422.9, 276.1, 11.1],
];

const MIN_X = 384.6;
const MIN_Y = 143.4;
const WIDTH_PT = 523.2 - 384.6;
const HEIGHT_PT = 276.1 - 143.4;

export const TRAIL_NODES: readonly TrailNode[] = NODES_PT.map(([id, labelFa, cx, cy, r]) => ({
  id,
  labelFa,
  x: Math.round(((cx - MIN_X) / WIDTH_PT) * 10000) / 10000,
  y: Math.round(((cy - MIN_Y) / HEIGHT_PT) * 10000) / 10000,
  r: Math.round((r / WIDTH_PT) * 10000) / 10000,
}));

export const TRAIL_NODE_BY_ID: Record<string, TrailNode> = Object.fromEntries(
  TRAIL_NODES.map((n) => [n.id, n]),
);

/** توالی درست آزمون: ۱، آ، ۲، ب، ۳، پ، ۴، ت، ۵، ث */
export const TRAIL_CORRECT_SEQUENCE = [
  "n1", "alef", "n2", "beh", "n3", "peh", "n4", "teh", "n5", "seh",
] as const;

export const TRAIL_START_NODE_ID = TRAIL_CORRECT_SEQUENCE[0];
export const TRAIL_END_NODE_ID = TRAIL_CORRECT_SEQUENCE[TRAIL_CORRECT_SEQUENCE.length - 1];

/** اتصال‌های نمایشی چاپ‌شده روی فرم: ۱ ← آ ← ۲ */
export const TRAIL_DEMONSTRATION_LINKS: [string, string][] = [
  ["n1", "alef"],
  ["alef", "n2"],
];

export function trailNodeById(id: string): TrailNode | undefined {
  return TRAIL_NODE_BY_ID[id];
}
