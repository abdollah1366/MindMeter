/**
 * دارایی‌های محرک MoCA (فاز ۲) — مانیفست دارایی و گیت‌های ایمنی محتوا.
 *
 * قواعد ایمنی کلیدی:
 *  - تصویر/محتوای تولیدشده (generated) هرگز نمی‌تواند استفاده‌ی بالینی بگیرد.
 *  - مسیر فایل باید داخل پوشه‌ی اختصاصی همان ناحیه (clinical/demo/practice/interface)
 *    باشد؛ بدون `..` و مطابق پسوند با نوع محرک.
 *  - محتوای DEMO_ONLY نمی‌تواند در پوشه‌ی clinical قرار بگیرد یا تأیید بالینی داشته باشد.
 *  - فعال‌سازی بالینی یک دارایی نیازمند مجوز AUTHORIZED و ارجاع مجوز است.
 *
 * این فایل خالص است؛ هیچ فایل محرک واقعی در کدبیس وجود ندارد (path نمایشی null است).
 */

import { DEMO_MOKA_ITEMS, DEMO_MOKA_MANIFEST, type MocaLicenseStatus } from "./content";

export const MOCA_ASSET_DIRS = {
  clinical: "/moca-assets/clinical/",
  demo: "/moca-assets/demo/",
  practice: "/moca-assets/practice/",
  interface: "/moca-assets/interface/",
} as const;

export type MocaAssetArea = keyof typeof MOCA_ASSET_DIRS;

export type MocaStimulusKind =
  | "image-png"
  | "image-webp"
  | "image-svg"
  | "audio"
  | "text"
  | "drawing"
  | "point-connection";

export type MocaStimulusPoint = { x: number; y: number; label: string };

export type MocaStimulusAsset = {
  stimulusId: string;
  assessmentVersion: string;
  itemKey: string | null;
  kind: MocaStimulusKind;
  path: string | null;
  displayWidth: number;
  displayHeight: number;
  licenseStatus: MocaLicenseStatus;
  approvedForClinicalUse: boolean;
  /** ناحیه‌ی سازمان‌دهی دارایی؛ مسیر فایل (در صورت وجود) باید داخل همین پوشه باشد. */
  area: MocaAssetArea;
  /** هش SHA-256 محتوای فایل (hex)؛ برای دارایی بدون فایل null است. */
  contentHash: string | null;
  /** تصویر/محتوای تولیدشده با هوش مصنوعی/رویه‌ای — هرگز بالینی نمی‌شود. */
  generated?: boolean;
  altTextFa: string;
  /** متن محرک برای kind=text (در نسخه‌ی مجاز از محتوای دارای مجوز پر می‌شود). */
  textFa?: string;
  /** نقاط اتصال برای kind=point-connection (مختصات نسبی ۰ تا ۱). */
  points?: MocaStimulusPoint[];
};

const EXTENSIONS: Record<MocaStimulusKind, RegExp | null> = {
  "image-png": /\.png$/i,
  "image-webp": /\.webp$/i,
  "image-svg": /\.svg$/i,
  audio: /\.(mp3|wav|ogg|m4a)$/i,
  text: null,
  drawing: null,
  "point-connection": null,
};

export function mocaStimulusId(assessmentVersion: string, itemKey: string): string {
  return `moca-${assessmentVersion}-${itemKey}`;
}

export type MocaAssetValidation = { ok: true; asset: MocaStimulusAsset } | { ok: false; errors: string[] };

export function validateStimulusAsset(asset: MocaStimulusAsset): MocaAssetValidation {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9.-]{2,140}$/.test(asset.stimulusId)) errors.push("شناسه‌ی محرک نامعتبر است.");
  if (!asset.assessmentVersion) errors.push("نسخه‌ی ارزیابی محرک خالی است.");
  if (!Number.isInteger(asset.displayWidth) || asset.displayWidth < 1 || asset.displayWidth > 4000) {
    errors.push("عرض نمایش محرک نامعتبر است.");
  }
  if (!Number.isInteger(asset.displayHeight) || asset.displayHeight < 1 || asset.displayHeight > 4000) {
    errors.push("ارتفاع نمایش محرک نامعتبر است.");
  }
  if (asset.contentHash !== null && !/^[a-f0-9]{64}$/.test(asset.contentHash)) {
    errors.push("هش محتوا باید SHA-256 شصت‌وچهار نویسه‌ای hex باشد یا null.");
  }

  const dir = MOCA_ASSET_DIRS[asset.area];
  if (asset.path !== null) {
    if (!asset.path.startsWith(dir)) errors.push(`مسیر فایل باید داخل پوشه‌ی ${asset.area} باشد: ${dir}`);
    if (asset.path.includes("..") || asset.path.includes("\\")) errors.push("مسیر فایل شامل نویسه‌ی غیرمجاز است.");
    const ext = EXTENSIONS[asset.kind];
    if (ext === null) {
      errors.push(`نوع محرک ${asset.kind} فایل بیرونی ندارد و باید بدون مسیر (path=null) باشد.`);
    } else if (!ext.test(asset.path)) {
      errors.push(`پسوند فایل با نوع محرک ${asset.kind} همخوان نیست.`);
    }
  } else if (asset.kind !== "text" && asset.kind !== "drawing" && asset.kind !== "point-connection") {
    errors.push(`محرک نوع ${asset.kind} به فایل مسیر نیاز دارد.`);
  }

  if (asset.approvedForClinicalUse) {
    if (asset.licenseStatus !== "AUTHORIZED") errors.push("تأیید بالینی فقط با مجوز AUTHORIZED ممکن است.");
    if (asset.generated === true) errors.push("محتوای تولیدشده هرگز نمی‌تواند تأیید بالینی بگیرد.");
  }
  if (asset.licenseStatus === "DEMO_ONLY") {
    if (asset.approvedForClinicalUse) errors.push("محتوای نمایشی (DEMO_ONLY) نمی‌تواند تأیید بالینی داشته باشد.");
    if (asset.area === "clinical") errors.push("محتوای نمایشی نمی‌تواند در پوشه‌ی clinical قرار بگیرد.");
  }
  if (asset.licenseStatus === "REVOKED" && asset.approvedForClinicalUse) {
    errors.push("مجوز لغوشده نمی‌تواند تأیید بالینی داشته باشد.");
  }
  if (asset.kind === "point-connection") {
    if (!asset.points || asset.points.length < 2) errors.push("محرک اتصال نقطه به حداقل دو نقطه نیاز دارد.");
    else {
      for (const point of asset.points) {
        if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
          errors.push("مختصات نقاط اتصال باید بین ۰ تا ۱ باشد.");
          break;
        }
      }
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, asset };
}

/** آیا این دارایی برای اجرای بالینی قابل استفاده است؟ (همه‌ی گیت‌ها پشت سر هم) */
export function isClinicallyUsableStimulus(asset: MocaStimulusAsset): boolean {
  return (
    validateStimulusAsset(asset).ok &&
    asset.approvedForClinicalUse &&
    asset.licenseStatus === "AUTHORIZED" &&
    asset.generated !== true
  );
}

export type MocaClinicalPromotionGate = { allowed: boolean; reason: string };

/** ارتقای یک دارایی به استفاده‌ی بالینی: نیازمند مجوز AUTHORIZED و ارجاع مجوز؛ تولیدشده هرگز مجاز نیست. */
export function canPromoteStimulusToClinical(asset: MocaStimulusAsset, licenseReference: string | null): MocaClinicalPromotionGate {
  if (asset.generated === true) {
    return { allowed: false, reason: "تصویر/محتوای تولیدشده نمی‌تواند برای استفاده‌ی بالینی ارتقا یابد." };
  }
  if (asset.licenseStatus !== "AUTHORIZED") {
    return { allowed: false, reason: "ارتقای بالینی نیازمند وضعیت مجوز AUTHORIZED است." };
  }
  if (!licenseReference) {
    return { allowed: false, reason: "ارتقای بالینی نیازمند ارجاع مجوز است." };
  }
  if (!validateStimulusAsset(asset).ok) {
    return { allowed: false, reason: "دارایی از اعتبارسنجی مانیفست عبور نمی‌کند." };
  }
  return { allowed: true, reason: "دارایی واجد شرایط ارتقای بالینی است." };
}

/** دارایی‌های نمایشی مشتق از اسکلت فاز ۱: همه text/drawing با path=null و برچسب غیربالینی. */
export const DEMO_STIMULUS_ASSETS: MocaStimulusAsset[] = DEMO_MOKA_ITEMS.map((item) => ({
  stimulusId: mocaStimulusId(DEMO_MOKA_MANIFEST.contentVersion, item.key),
  assessmentVersion: DEMO_MOKA_MANIFEST.contentVersion,
  itemKey: item.key,
  kind: item.kind === "drawing" ? "drawing" : "text",
  path: null,
  displayWidth: 1200,
  displayHeight: 800,
  licenseStatus: "DEMO_ONLY",
  approvedForClinicalUse: false,
  area: "demo",
  contentHash: null,
  generated: false,
  altTextFa: `محرک نمایشی قلم ${item.key} — فاقد اعتبار بالینی`,
  textFa:
    item.kind === "drawing"
      ? "محل نقاشی نمایشی (در نسخه‌ی مجاز، دستورالعمل رسمی جایگزین می‌شود)"
      : "محتوای نمایشی — فاقد اعتبار بالینی؛ محرک رسمی در نسخه‌ی دارای مجوز وارد می‌شود.",
}));

/** تصویر تمرینی رنگی (فقط تمرین؛ هرگز محرک بالینی نیست). */
export const PRACTICE_ILLUSTRATION_ASSET: MocaStimulusAsset = {
  stimulusId: "moca-practice-shapes-v1",
  assessmentVersion: DEMO_MOKA_MANIFEST.contentVersion,
  itemKey: null,
  kind: "image-svg",
  path: "/moca-assets/practice/practice-shapes.svg",
  displayWidth: 800,
  displayHeight: 450,
  licenseStatus: "DEMO_ONLY",
  approvedForClinicalUse: false,
  area: "practice",
  contentHash: null,
  generated: true,
  altTextFa: "تصویر تمرینی رنگی شامل شکل‌های هندسی برای آشنایی با لمس و نقاشی",
};
