/**
 * محتوای نسخه‌دار MoCA + لایسنس (فاز ۱).
 *
 * اصول:
 *  - هیچ محتوای رسمی/دارای حق نشر در کد نیست؛ مانیفست فقط کلید قلم‌ها، حوزه،
 *    ترتیب اجرا و سقف نمره را نگه می‌دارد و stimulusRef برای نسخه‌ی نمایشی null است.
 *  - اجرای بالینی فقط با licenseStatus=AUTHORIZED و approvedForClinicalUse ممکن است.
 *  - محتوای نمایشی (DEMO_ONLY) صریحاً غیربالینی است و در لایه‌ی اجرا قابل تشخیص است.
 * محتوای مجاز فارسی در فازهای بعد با همین ساختار وارد می‌شود.
 */

import {
  MOCHA_LANGUAGE,
  type MocaAdministrationMode,
  type MocaDomainKey,
} from "./types";
import {
  DEFAULT_MOCHA_SCORING_CONFIG,
  validateMocaScoringConfig,
  type MocaScoringConfig,
} from "./scoring";

export type MocaLicenseStatus = "DEMO_ONLY" | "PENDING" | "AUTHORIZED" | "REVOKED";

export type MocaContentItemKind = "scored" | "registration" | "drawing";

export type MocaContentItem = {
  key: string;
  domain: MocaDomainKey;
  order: number;
  maxScore: number;
  kind: MocaContentItemKind;
  /** ارجاع محرک مجاز (شناسه‌ی فایل/محرک در نسخه‌ی دارای مجوز)؛ در نمایشی null است. */
  stimulusRef: string | null;
};

export type MocaContentManifest = {
  contentVersion: string;
  schemaVersion: 1;
  language: typeof MOCHA_LANGUAGE;
  licenseStatus: MocaLicenseStatus;
  licenseReference: string | null;
  approvedForClinicalUse: boolean;
  approvedForResearchUse: boolean;
  scoring: MocaScoringConfig;
  items: MocaContentItem[];
};

function item(
  key: string,
  domain: MocaDomainKey,
  order: number,
  maxScore: number,
  kind: MocaContentItemKind = "scored",
): MocaContentItem {
  return { key, domain, order, maxScore, kind, stimulusRef: null };
}

/** اسکلت محتوای نمایشی: کلیدها و سقف‌ها طبق چارچوب استاندارد ۳۰ نمره‌ای، بدون هیچ محرک واقعی. */
export const DEMO_MOKA_ITEMS: MocaContentItem[] = [
  // A. دیداری‌ـ‌فضایی / اجرایی (۵)
  item("trail-making-b", "visuospatialExecutive", 1, 1, "drawing"),
  item("cube-copy", "visuospatialExecutive", 2, 1, "drawing"),
  item("clock-drawing", "visuospatialExecutive", 3, 3, "drawing"),
  // B. نام‌گذاری (۳)
  item("naming-1", "naming", 4, 1),
  item("naming-2", "naming", 5, 1),
  item("naming-3", "naming", 6, 1),
  // C. ثبت فوری (بدون نمره؛ تلاش‌های یادگیری جدا ذخیره می‌شوند)
  item("registration-trial-1", "registration", 7, 0, "registration"),
  item("registration-trial-2", "registration", 8, 0, "registration"),
  item("registration-trial-3", "registration", 9, 0, "registration"),
  // D. توجه (۶)
  item("digit-span-forward", "attention", 10, 1),
  item("digit-span-backward", "attention", 11, 1),
  item("vigilance-tap", "attention", 12, 1),
  item("serial-seven", "attention", 13, 3),
  // E. زبان (۳)
  item("sentence-repetition-1", "language", 14, 1),
  item("sentence-repetition-2", "language", 15, 1),
  item("verbal-fluency", "language", 16, 1),
  // F. انتزاع (۲)
  item("abstraction-similarity-1", "abstraction", 17, 1),
  item("abstraction-similarity-2", "abstraction", 18, 1),
  // G. یادآوری با تأخیر (۵)
  item("delayed-recall-word-1", "delayedRecall", 19, 1),
  item("delayed-recall-word-2", "delayedRecall", 20, 1),
  item("delayed-recall-word-3", "delayedRecall", 21, 1),
  item("delayed-recall-word-4", "delayedRecall", 22, 1),
  item("delayed-recall-word-5", "delayedRecall", 23, 1),
  // H. جهت‌یابی (۶)
  item("orientation-date", "orientation", 24, 1),
  item("orientation-month", "orientation", 25, 1),
  item("orientation-year", "orientation", 26, 1),
  item("orientation-day", "orientation", 27, 1),
  item("orientation-place", "orientation", 28, 1),
  item("orientation-city", "orientation", 29, 1),
];

export const DEMO_MOKA_CONTENT_VERSION = "fa-demo-1.0.0";

export const DEMO_MOKA_MANIFEST: MocaContentManifest = {
  contentVersion: DEMO_MOKA_CONTENT_VERSION,
  schemaVersion: 1,
  language: MOCHA_LANGUAGE,
  licenseStatus: "DEMO_ONLY",
  licenseReference: null,
  approvedForClinicalUse: false,
  approvedForResearchUse: true,
  scoring: { ...DEFAULT_MOCHA_SCORING_CONFIG, version: DEMO_MOKA_CONTENT_VERSION },
  items: DEMO_MOKA_ITEMS,
};

export type MocaManifestValidation = { ok: true; manifest: MocaContentManifest } | { ok: false; errors: string[] };

export function validateMocaContentManifest(manifest: MocaContentManifest): MocaManifestValidation {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== "object") return { ok: false, errors: ["مانیفست محتوا وجود ندارد."] };
  if (!manifest.contentVersion) errors.push("نسخه‌ی محتوا (contentVersion) خالی است.");
  if (manifest.schemaVersion !== 1) errors.push("نسخه‌ی ساختار مانیفست باید ۱ باشد.");
  if (manifest.language !== MOCHA_LANGUAGE) errors.push(`زبان محتوا باید ${MOCHA_LANGUAGE} باشد.`);

  const scoringCheck = validateMocaScoringConfig(manifest.scoring);
  if (!scoringCheck.ok) errors.push(...scoringCheck.errors);

  if (manifest.approvedForClinicalUse) {
    if (manifest.licenseStatus !== "AUTHORIZED") errors.push("استفاده‌ی بالینی فقط با وضعیت مجوز AUTHORIZED ممکن است.");
    if (!manifest.licenseReference) errors.push("استفاده‌ی بالینی نیازمند ارجاع مجوز (licenseReference) است.");
  }
  if (manifest.approvedForResearchUse && manifest.licenseStatus === "REVOKED") {
    errors.push("مجوز لغوشده نمی‌تواند استفاده‌ی پژوهشی داشته باشد.");
  }

  const keys = new Set<string>();
  const orders = new Set<number>();
  const sums = new Map<string, number>();
  for (const entry of manifest.items ?? []) {
    if (!entry.key) errors.push("کلید یکی از قلم‌ها خالی است.");
    if (keys.has(entry.key)) errors.push(`کلید قلم تکراری است: ${entry.key}`);
    keys.add(entry.key);
    if (!Number.isInteger(entry.order) || entry.order < 1) errors.push(`ترتیب قلم ${entry.key} نامعتبر است.`);
    if (orders.has(entry.order)) errors.push(`ترتیب اجرای تکراری وجود دارد: ${entry.order}`);
    orders.add(entry.order);
    if (!Number.isInteger(entry.maxScore) || entry.maxScore < 0) errors.push(`سقف نمره‌ی قلم ${entry.key} نامعتبر است.`);
    if (entry.domain === "registration" && entry.maxScore !== 0) {
      errors.push(`قلم ثبت فوری ${entry.key} نباید نمره داشته باشد.`);
    }
    sums.set(entry.domain, (sums.get(entry.domain) ?? 0) + entry.maxScore);
  }
  if (scoringCheck.ok) {
    for (const [domain, max] of Object.entries(manifest.scoring.domainMaxScores)) {
      if ((sums.get(domain) ?? 0) !== max) {
        errors.push(`مجموع سقف قلم‌های حوزه‌ی ${domain} با سقف حوزه (${max}) برابر نیست.`);
      }
    }
    if ((sums.get("registration") ?? 0) !== 0) errors.push("مجموع سقف حوزه‌ی ثبت فوری باید صفر باشد.");
  }

  return errors.length ? { ok: false, errors } : { ok: true, manifest };
}

export type MocaAdministrationGate = { allowed: boolean; reason: string };

/**
 * گیت اجرای بالینی: تا ورود محتوای مجاز فارسی، حالت‌های بالینی (متخصص‌اجرا و
 * AI تحت نظارت) غیرفعال‌اند؛ حالت نمایشی/پژوهشی با برچسب غیربالینی مجاز است.
 */
export function canAdministerMoca(manifest: MocaContentManifest, mode: MocaAdministrationMode): MocaAdministrationGate {
  const validation = validateMocaContentManifest(manifest);
  if (!validation.ok) return { allowed: false, reason: "مخزن محتوای آزمون معتبر نیست و اجرا ممکن نیست." };

  if (mode === "SPECIALIST" || mode === "AI_SUPERVISED") {
    if (manifest.approvedForClinicalUse && manifest.licenseStatus === "AUTHORIZED") {
      return { allowed: true, reason: "نسخه‌ی مجاز فعال است." };
    }
    return {
      allowed: false,
      reason: "اجرای بالینی تا زمان ورود محتوای مجاز فارسی و مجوز معتبر غیرفعال است.",
    };
  }
  if (manifest.licenseStatus === "DEMO_ONLY" || manifest.approvedForResearchUse) {
    return {
      allowed: true,
      reason: "حالت پژوهشی/نمایشی با محتوای غیربالینی؛ نتایج ارزش بالینی ندارند.",
    };
  }
  return { allowed: false, reason: "استفاده‌ی پژوهشی برای این نسخه‌ی محتوا مجاز ثبت نشده است." };
}
