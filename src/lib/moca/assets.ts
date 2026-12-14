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
  /** نام جدید همان ناحیه‌ی بالینی طبق مشخصات فاز ۲ دیجیتال؛ clinical برای سازگاری قبلی می‌ماند. */
  authorized: "/moca-assets/authorized/",
  demo: "/moca-assets/demo/",
  practice: "/moca-assets/practice/",
  interface: "/moca-assets/interface/",
} as const;

export type MocaAssetArea = keyof typeof MOCA_ASSET_DIRS;

export type MocaAssetUsage = "clinical" | "demo" | "practice" | "interface";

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
  /** رنگ پس‌زمینه‌ی نمایش (پیش‌فرض سفید)؛ برای محرک بالینی هرگز خودکار تغییر نمی‌کند. */
  backgroundColor?: string;
  /** کاربردهای مجاز؛ usage=clinical فقط با تأیید بالینی و مجوز AUTHORIZED ممکن است. */
  permittedUsage?: MocaAssetUsage[];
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
    if (asset.area === "clinical" || asset.area === "authorized") {
      errors.push("محتوای نمایشی نمی‌تواند در پوشه‌ی clinical/authorized قرار بگیرد.");
    }
  }
  if (asset.backgroundColor !== undefined && !/^#[0-9a-fA-F]{6}$/.test(asset.backgroundColor)) {
    errors.push("رنگ پس‌زمینه باید hex شش‌نویسه‌ای باشد.");
  }
  const permittedUsage = asset.permittedUsage ?? [];
  for (const usage of permittedUsage) {
    if (!["clinical", "demo", "practice", "interface"].includes(usage)) {
      errors.push(`کاربرد مجاز ناشناخته است: ${usage}`);
      break;
    }
  }
  if (permittedUsage.includes("clinical")) {
    if (!asset.approvedForClinicalUse) errors.push("کاربرد clinical نیازمند approvedForClinicalUse است.");
    if (asset.licenseStatus !== "AUTHORIZED") errors.push("کاربرد clinical نیازمند مجوز AUTHORIZED است.");
    if (asset.generated === true) errors.push("محتوای تولیدشده نمی‌تواند کاربرد clinical داشته باشد.");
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
  backgroundColor: "#ffffff",
  permittedUsage: ["demo"],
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
  // هم‌خوان با بوم خود فایل (rect #fef9c3) — حسابرسی فاز ۶
  backgroundColor: "#fef9c3",
  permittedUsage: ["practice"],
};

/** تصویر رابط رنگی صفحه‌ی معرفی (فقط رابط؛ هرگز محرک بالینی نیست). */
export const INTERFACE_COVER_ASSET: MocaStimulusAsset = {
  stimulusId: "moca-interface-cover-v1",
  assessmentVersion: DEMO_MOKA_MANIFEST.contentVersion,
  itemKey: null,
  kind: "image-svg",
  path: "/moca-assets/interface/moca-cover.svg",
  displayWidth: 1200,
  displayHeight: 800,
  licenseStatus: "DEMO_ONLY",
  approvedForClinicalUse: false,
  area: "interface",
  contentHash: null,
  generated: true,
  altTextFa: "تصویر رنگی مغز برای صفحه‌ی معرفی ارزیابی شناختی مونترال",
  backgroundColor: "#ffffff",
  permittedUsage: ["interface"],
};

/** محرک تمرینی اتصال نقطه (فقط تمرین لمس؛ نمره‌ای ندارد). */
export const PRACTICE_POINT_ASSET: MocaStimulusAsset = {
  stimulusId: "moca-practice-points-v1",
  assessmentVersion: DEMO_MOKA_MANIFEST.contentVersion,
  itemKey: null,
  kind: "point-connection",
  path: null,
  displayWidth: 1200,
  displayHeight: 900,
  licenseStatus: "DEMO_ONLY",
  approvedForClinicalUse: false,
  area: "practice",
  contentHash: null,
  generated: false,
  altTextFa: "تمرین اتصال نقاط به ترتیب",
  backgroundColor: "#ffffff",
  permittedUsage: ["practice"],
  points: [
    { x: 0.12, y: 0.78, label: "point-1" },
    { x: 0.3, y: 0.3, label: "point-2" },
    { x: 0.55, y: 0.65, label: "point-3" },
    { x: 0.72, y: 0.25, label: "point-4" },
    { x: 0.88, y: 0.7, label: "point-5" },
  ],
};

/** کاربرد پیش‌فرض بر اساس ناحیه، وقتی permittedUsage صریح ثبت نشده است. */
export function defaultPermittedUsage(asset: MocaStimulusAsset): MocaAssetUsage[] {
  if (asset.permittedUsage?.length) return asset.permittedUsage;
  if (asset.area === "clinical" || asset.area === "authorized") {
    return asset.approvedForClinicalUse ? ["clinical"] : ["demo"];
  }
  return [asset.area];
}

/** شکل JSON مانیفست دارایی طبق مشخصات (نام‌های snake_case). */
export function toStimulusAssetJson(asset: MocaStimulusAsset) {
  return {
    asset_id: asset.stimulusId,
    assessment_version: asset.assessmentVersion,
    asset_type: asset.kind,
    file_path: asset.path,
    content_hash: asset.contentHash,
    display_width: asset.displayWidth,
    display_height: asset.displayHeight,
    background_color: asset.backgroundColor ?? "#ffffff",
    license_status: asset.licenseStatus,
    clinical_approval: asset.approvedForClinicalUse,
    permitted_usage: defaultPermittedUsage(asset),
  };
}

/** هش SHA-256 بایت‌های فایل (hex کوچک) برای راستی‌آزمایی یکپارچگی محرک. */
export async function computeAssetContentHash(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** آیا بایت‌های دریافت‌شده با هش ثبت‌شده‌ی مانیفست یکی است؟ (بدون هش، بررسی ممکن نیست → false) */
export async function verifyStimulusAssetHash(asset: MocaStimulusAsset, data: ArrayBuffer): Promise<boolean> {
  if (!asset.contentHash) return false;
  return (await computeAssetContentHash(data)) === asset.contentHash;
}

/** نشانی‌های قابل پیش‌بارگذاری (تصویر/صوت با مسیر) برای preload اجرای ارزیابی. */
export function collectStimulusPreloadUrls(assets: readonly MocaStimulusAsset[]): string[] {
  const urls = new Set<string>();
  for (const asset of assets) {
    if (asset.path && (asset.kind.startsWith("image-") || asset.kind === "audio")) urls.add(asset.path);
  }
  return [...urls];
}
