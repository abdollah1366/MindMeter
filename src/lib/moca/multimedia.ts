/**
 * مانیفست چندرسانه‌ای MoCA (فاز ۷) — رجیستری خالص دارایی‌های تصویر/صوت.
 *
 * قواعد:
 *  - دارایی رابط/تمرین (غیربالینی) در public/moca-assets می‌نشیند و هرگز بالینی نمی‌شود.
 *  - دارایی بالینی مجاز فقط در فضای خصوصی (uploads/moca-authorized) و فقط با
 *    مجوز AUTHORIZED + هش SHA-256 + تأیید بالینی معتبر است؛ در غیر این صورت
 *    اعتبارسنجی رد می‌شود و حالت بالینی آن را نمی‌پذیرد.
 *  - هیچ فایل تصویر/صوت ادعاییِ ناموجود ساخته نمی‌شود: این رجیستری «الزام» را ثبت
 *    می‌کند و وضعیت واقعی فایل را اسکریپت validate-moca-assets از دیسک می‌خواند.
 */

import { DEMO_MOKA_ITEMS, DEMO_MOKA_MANIFEST } from "./content";
import { DEMO_VERBAL_TASKS } from "./verbal-tasks";

export type MocaMultimediaAssetType = "image" | "audio";
export type MocaMultimediaUsage = "interface" | "practice" | "demo" | "authorized" | "experimental";

export type MocaMultimediaSourceType =
  | "GENERATED_INTERFACE_ASSET"
  | "AI_GENERATED_EXPERIMENTAL_STIMULUS"
  | "RECONSTRUCTED_GEOMETRIC_STIMULUS"
  | "OFFICIAL_LICENSED_STIMULUS"
  | "REFERENCE_DOCUMENT";

export type MocaMultimediaEntry = {
  assetId: string;
  assessmentVersion: string;
  assetType: MocaMultimediaAssetType;
  /** مسیر وب برای دارایی عمومی، یا مسیر نسبی خصوصی (moca-authorized/…) برای بالینی. */
  filePath: string;
  language: "fa-IR";
  contentHash: string | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  usage: MocaMultimediaUsage;
  licenseStatus: string;
  clinicalApproval: boolean;
  required: boolean;
  version: string;
  /** فاز ۱۰: نوع منبع و دسته دارایی */
  sourceType?: MocaMultimediaSourceType;
  assetCategory?: string;
  presentationMode?: string;
  altTextFa?: string;
  /** متن جایگزین بزرگ و ساده هنگام نبود فایل (برای تصاویر راهنما). */
  fallbackTextFa?: string;
};

const V = DEMO_MOKA_MANIFEST.contentVersion;

/** تصاویر رابط الزامی (فاز ۷ §۳) — فایل‌های WebP هنوز توسط مالک تحویل نشده‌اند. */
export const INTERFACE_IMAGE_REQUIREMENTS: readonly MocaMultimediaEntry[] = [
  {
    assetId: "moca-cover-webp", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/moca-cover.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1200, height: 800,
    usage: "interface", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "تصویر رنگی مغز برای صفحه‌ی معرفی", fallbackTextFa: "ارزیابی شناختی مونترال",
  },
  {
    assetId: "microphone-guide", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/microphone-guide.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1000, height: 750,
    usage: "interface", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "راهنمای تصویری استفاده از میکروفون", fallbackTextFa: "میکروفون را نزدیک دهان نگه دارید",
  },
  {
    assetId: "speaker-guide", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/speaker-guide.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1000, height: 750,
    usage: "interface", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "راهنمای تصویری بررسی بلندگو یا هدفون", fallbackTextFa: "هدفون را وصل کنید و صدای نمونه را گوش دهید",
  },
  {
    assetId: "drawing-guide", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/drawing-guide.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1000, height: 750,
    usage: "practice", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "راهنمای تصویری کشیدن با قلم روی صفحه", fallbackTextFa: "با انگشت یا قلم روی صفحه بکشید",
  },
  {
    assetId: "touch-guide", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/touch-guide.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1000, height: 750,
    usage: "practice", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "راهنمای تصویری لمس نقاط روی صفحه", fallbackTextFa: "نقاط را به ترتیب شماره لمس کنید",
  },
  {
    assetId: "attention-guide", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/attention-guide.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1000, height: 750,
    usage: "interface", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "راهنمای تصویری تمرکز و گوش دادن به صداها", fallbackTextFa: "به صداها گوش دهید و روی آن‌ها تمرکز کنید",
  },
  {
    assetId: "assessment-complete", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/assessment-complete.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1000, height: 750,
    usage: "interface", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: true, version: "1.0.0",
    altTextFa: "تصویر پایان ارزیابی", fallbackTextFa: "ارزیابی تمام شد؛ سپاسگزاریم",
  },
];

/** فایل‌های موجود فعلی (SVG) — جایگزین موقت WebP کاور و تصویر تمرین. */
export const EXISTING_INTERFACE_ASSETS: readonly MocaMultimediaEntry[] = [
  {
    assetId: "moca-cover-svg", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/interface/moca-cover.svg", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1200, height: 800,
    usage: "interface", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: false, version: "1.0.0", altTextFa: "تصویر رنگی مغز برای صفحه‌ی معرفی",
  },
  {
    assetId: "practice-shapes", assessmentVersion: V, assetType: "image",
    filePath: "/moca-assets/practice/practice-shapes.svg", language: "fa-IR",
    contentHash: null, durationMs: null, width: 800, height: 450,
    usage: "practice", licenseStatus: "DEMO_ONLY", clinicalApproval: false,
    required: false, version: "1.0.0", altTextFa: "تصویر تمرینی رنگی شکل‌های هندسی",
  },
];

export type NonclinicalAudioScript = {
  scriptId: string;
  titleFa: string;
  textFa: string;
  suggestedFilePath: string;
};

/** اسکریپت‌های صوتی غیربالینی (فاز ۷ §۶) — بدون ادعای تشخیصی و بدون پاسخ نمره‌دار. */
export const NONCLINICAL_AUDIO_SCRIPTS: readonly NonclinicalAudioScript[] = [
  {
    scriptId: "welcome-message", titleFa: "پیام خوش‌آمد",
    textFa: "به ارزیابی شناختی مونترال خوش آمدید. در این آزمون کوتاه، چند تمرین ساده برای بررسی توجه، حافظه، زبان و جهت‌یابی انجام می‌شود. لازم نیست نگران باشید؛ اگر خسته شدید، می‌توانید کمی استراحت کنید و بعد ادامه دهید.",
    suggestedFilePath: "/moca-assets/interface/welcome-message.mp3",
  },
  {
    scriptId: "microphone-setup", titleFa: "راه‌اندازی میکروفون",
    textFa: "حالا میکروفون را بررسی می‌کنیم. لطفاً چند کلمه با صدای معمولی صحبت کنید تا مطمئن شویم صدای شما به‌خوبی شنیده می‌شود. اگر صدایی شنیده نشد، می‌توانید پاسخ‌ها را تایپ کنید.",
    suggestedFilePath: "/moca-assets/interface/microphone-setup.mp3",
  },
  {
    scriptId: "speaker-setup", titleFa: "بررسی بلندگو",
    textFa: "یک صدای نمونه پخش می‌شود. اگر آن را شنیدید، دکمه‌ی شنیدم را بزنید. اگر صدایی نشنیدید، صدای دستگاه را بیشتر کنید یا هدفون وصل کنید.",
    suggestedFilePath: "/moca-assets/interface/speaker-setup.mp3",
  },
  {
    scriptId: "drawing-practice", titleFa: "تمرین نقاشی",
    textFa: "در این تمرین کوتاه، یک شکل ساده روی صفحه بکشید؛ مثلاً یک خانه یا یک ستاره. نگران درست بودن آن نباشید؛ فقط تمرین است تا با صفحه آشنا شوید.",
    suggestedFilePath: "/moca-assets/practice/drawing-practice.mp3",
  },
  {
    scriptId: "touchscreen-practice", titleFa: "تمرین لمس صفحه",
    textFa: "حالا نقاط روی صفحه را به ترتیب شماره لمس کنید و آن‌ها را به هم وصل کنید. نقطه‌ی درست بعدی مشخص نمی‌شود؛ فقط به ترتیب شماره‌ها پیش بروید.",
    suggestedFilePath: "/moca-assets/practice/touchscreen-practice.mp3",
  },
  {
    scriptId: "technical-error-notification", titleFa: "اطلاع مشکل فنی",
    textFa: "متأسفانه در پخش یا ضبط صدا مشکلی پیش آمد. متن دستور روی صفحه نمایش داده می‌شود و می‌توانید پاسخ را تایپ کنید. این مشکل هیچ اثری بر نتیجه‌ی شما ندارد و متخصص آن را بررسی می‌کند.",
    suggestedFilePath: "/moca-assets/interface/technical-error-notification.mp3",
  },
  {
    scriptId: "assessment-completion", titleFa: "پایان ارزیابی",
    textFa: "ارزیابی امروز به پایان رسید. از همکاری شما سپاسگزاریم. نتیجه پس از بررسی متخصص در پرونده‌ی شما ثبت می‌شود و متخصص آن را با شما در میان می‌گذارد.",
    suggestedFilePath: "/moca-assets/interface/assessment-completion.mp3",
  },
];

/**
 * شناسه‌های الزامی صوت بالینی مجاز — فقط شناسه و مرجع منبع، بدون هیچ متن/فایلی.
 * فایل‌ها باید از محتوای دارای مجوز وارد فضای خصوصی شوند؛ تا آن زمان
 * هر ورودی «الزامیِ مفقود» است و حالت بالینی آن‌ها را نمی‌پذیرد.
 */
export const CLINICAL_AUDIO_REQUIREMENTS: readonly MocaMultimediaEntry[] = DEMO_VERBAL_TASKS.map((task) => ({
  assetId: `instr-${task.itemKey}`,
  assessmentVersion: V,
  assetType: "audio" as const,
  filePath: `moca-authorized/audio/instr-${task.itemKey}.mp3`,
  language: "fa-IR" as const,
  contentHash: null,
  durationMs: null,
  width: null,
  height: null,
  usage: "authorized" as const,
  licenseStatus: "AUTHORIZED_REQUIRED",
  clinicalApproval: false,
  required: true,
  version: "authorized-pending",
}));

/** شناسه‌های بالینیِ بدون دستور صوتی در دمو (ممکن است پروتکل مجاز برایشان صوت بخواهد). */
export const CLINICAL_ITEMS_WITHOUT_DEMO_AUDIO: readonly string[] = DEMO_MOKA_ITEMS.filter(
  (item) => !DEMO_VERBAL_TASKS.some((task) => task.itemKey === item.key),
).map((item) => item.key);

export function clinicalAudioRequirementId(itemKey: string): string {
  return `instr-${itemKey}`;
}

export function clinicalAudioFilePath(itemKey: string): string {
  return `moca-authorized/audio/${clinicalAudioRequirementId(itemKey)}.mp3`;
}

/* ---------------- محرک‌های آزمایشی نام‌گذاری (فاز ۱۰) ---------------- */

/** ترتیب ارائه‌ی مرجع فارسی ۷٫۱: شیر، کرگدن، شتر — چپ‌به‌راست در چیدمان مرجع؛ در RTL آینه نمی‌شود مگر پروتکل بگوید. */
export const NAMING_STIMULUS_ORDER = ["lion", "rhinoceros", "camel"] as const;
export type NamingPresentationMode = "row" | "sequential";

export const NAMING_STIMULUS_ASSETS: readonly MocaMultimediaEntry[] = [
  {
    assetId: "moca.naming.lion.color.v1", assessmentVersion: V, assetType: "image",
    filePath: "moca-experimental/naming/lion.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1400, height: 1050,
    usage: "experimental", licenseStatus: "AI_GENERATED_EXPERIMENTAL", clinicalApproval: false,
    required: true, version: "v1", sourceType: "AI_GENERATED_EXPERIMENTAL_STIMULUS",
    assetCategory: "naming-stimulus", presentationMode: "row|sequential",
    altTextFa: "تصویر محرک",
  },
  {
    assetId: "moca.naming.rhinoceros.color.v1", assessmentVersion: V, assetType: "image",
    filePath: "moca-experimental/naming/rhinoceros.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1400, height: 1050,
    usage: "experimental", licenseStatus: "AI_GENERATED_EXPERIMENTAL", clinicalApproval: false,
    required: true, version: "v1", sourceType: "AI_GENERATED_EXPERIMENTAL_STIMULUS",
    assetCategory: "naming-stimulus", presentationMode: "row|sequential",
    altTextFa: "تصویر محرک",
  },
  {
    assetId: "moca.naming.camel.color.v1", assessmentVersion: V, assetType: "image",
    filePath: "moca-experimental/naming/camel.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1400, height: 1050,
    usage: "experimental", licenseStatus: "AI_GENERATED_EXPERIMENTAL", clinicalApproval: false,
    required: true, version: "v1", sourceType: "AI_GENERATED_EXPERIMENTAL_STIMULUS",
    assetCategory: "naming-stimulus", presentationMode: "row|sequential",
    altTextFa: "تصویر محرک",
  },
];

/** مکعب بازسازی‌شده (SVG مرجع + PNG جایگزین) — آزمایشی، هرگز محرک بالینی رسمی نیست. */
export const CUBE_STIMULUS_ASSETS: readonly MocaMultimediaEntry[] = [
  {
    assetId: "moca.visuospatial.cube.v1", assessmentVersion: V, assetType: "image",
    filePath: "moca-experimental/visuospatial/moca-cube.svg", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1024, height: 1024,
    usage: "experimental", licenseStatus: "RECONSTRUCTED_EXPERIMENTAL", clinicalApproval: false,
    required: true, version: "v1", sourceType: "RECONSTRUCTED_GEOMETRIC_STIMULUS",
    assetCategory: "visuospatial-stimulus", presentationMode: "reference-above-canvas",
    altTextFa: "مکعب مرجع برای کپی‌کردن",
  },
  {
    assetId: "moca.visuospatial.cube.png.v1", assessmentVersion: V, assetType: "image",
    filePath: "moca-experimental/visuospatial/moca-cube.webp", language: "fa-IR",
    contentHash: null, durationMs: null, width: 1024, height: 1024,
    usage: "experimental", licenseStatus: "RECONSTRUCTED_EXPERIMENTAL", clinicalApproval: false,
    required: false, version: "v1", sourceType: "RECONSTRUCTED_GEOMETRIC_STIMULUS",
    assetCategory: "visuospatial-stimulus", presentationMode: "fallback",
    altTextFa: "مکعب مرجع برای کپی‌کردن",
  },
];

/**
 * توکن‌های مات مسیر محرک آزمایشی — نام حیوان در URL/DOM نمی‌آید تا پاسخ فاش نشود.
 * s1/s2/s3 به ترتیب شیر/کرگدن/شتر؛ cube1 مکعب SVG‏؛ cube2 مکعب PNG‏.
 */
/** SVG مکعب عرضه‌شده توسط مالک (فاز ۱۲) — روی هندسه‌ی بازسازی‌شده‌ی فاز ۱۰ ارجح است، هر دو حفظ می‌شوند. */
export const SUPPLIED_CUBE_ASSET: MocaMultimediaEntry = {
  assetId: "moca.visuospatial.cube.supplied.v1", assessmentVersion: V, assetType: "image",
  filePath: "moca-experimental/visuospatial/moca-cube-supplied.svg", language: "fa-IR",
  contentHash: "47b98207c3387c11d1eb3eFBF174FF9CAD70EB8252DD020163F400E330526DDE".toLowerCase(),
  durationMs: null, width: 640, height: 640,
  usage: "experimental", licenseStatus: "OWNER_SUPPLIED_UNLICENSED", clinicalApproval: false,
  required: true, version: "v1", sourceType: "RECONSTRUCTED_GEOMETRIC_STIMULUS",
  assetCategory: "visuospatial-stimulus-supplied", presentationMode: "reference-above-canvas",
  altTextFa: "مکعب مرجع برای کپی‌کردن",
};

export const STIMULUS_TOKEN_TO_ASSET: Record<string, string> = {
  s1: "moca.naming.lion.color.v1",
  s2: "moca.naming.rhinoceros.color.v1",
  s3: "moca.naming.camel.color.v1",
  cube1: "moca.visuospatial.cube.supplied.v1",
  cube2: "moca.visuospatial.cube.v1",
  cube3: "moca.visuospatial.cube.png.v1",
};

export function stimulusTokenForAsset(assetId: string): string | null {
  for (const [token, id] of Object.entries(STIMULUS_TOKEN_TO_ASSET)) {
    if (id === assetId) return token;
  }
  return null;
}

/** پاک‌سازی SVG: حذف script/foreignObject، هندلرهای on*، hrefهای جاوااسکریپت و ارجاع خارجی. */
export function sanitizeSvg(input: string): { ok: boolean; svg: string; removed: string[] } {
  const removed: string[] = [];
  let svg = input;
  const strip = (re: RegExp, label: string) => {
    const next = svg.replace(re, "");
    if (next !== svg) removed.push(label);
    svg = next;
  };
  strip(/<script[\s\S]*?<\/script>/gi, "script-element");
  strip(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "foreign-object");
  strip(/\son\w+\s*=\s*"[^"]*"/gi, "event-handler");
  strip(/\son\w+\s*=\s*'[^']*'/gi, "event-handler");
  strip(/\shref\s*=\s*"javascript:[^"]*"/gi, "javascript-href");
  strip(/\shref\s*=\s*'javascript:[^']*'/gi, "javascript-href");
  strip(/\shref\s*=\s*"https?:\/\/[^"]*"/gi, "external-href");
  strip(/\shref\s*=\s*'https?:\/\/[^']*'/gi, "external-href");
  strip(/<image[\s\S]*?(?:\/>|<\/image>)/gi, "embedded-image");
  const ok = /<svg[\s>]/i.test(svg) && svg.length > 40;
  return { ok, svg, removed };
}

export const ALL_MULTIMEDIA_ENTRIES: readonly MocaMultimediaEntry[] = [
  ...INTERFACE_IMAGE_REQUIREMENTS,
  ...EXISTING_INTERFACE_ASSETS,
  ...NONCLINICAL_AUDIO_SCRIPTS.map((script) => ({
    assetId: script.scriptId,
    assessmentVersion: V,
    assetType: "audio" as const,
    filePath: script.suggestedFilePath,
    language: "fa-IR" as const,
    contentHash: null,
    durationMs: null,
    width: null,
    height: null,
    usage: (script.suggestedFilePath.includes("/practice/") ? "practice" : "interface") as MocaMultimediaUsage,
    licenseStatus: "DEMO_ONLY",
    clinicalApproval: false,
    required: false,
    version: "1.0.0",
  })),
  ...CLINICAL_AUDIO_REQUIREMENTS,
  ...NAMING_STIMULUS_ASSETS,
  ...CUBE_STIMULUS_ASSETS,
  SUPPLIED_CUBE_ASSET,
];

export type MultimediaValidation = { ok: true } | { ok: false; errors: string[] };

/** اعتبارسنجی یک ورودی مانیفست (صرف‌نظر از وجود فایل روی دیسک). */
export function validateMultimediaEntry(entry: MocaMultimediaEntry): MultimediaValidation {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9.-]{2,140}$/.test(entry.assetId)) errors.push("asset_id نامعتبر است.");
  if (!entry.assessmentVersion) errors.push("assessment_version خالی است.");
  if (!entry.filePath || entry.filePath.includes("..") || entry.filePath.includes("\\")) {
    errors.push("file_path نامعتبر یا دارای نویسه‌ی traversal است.");
  }
  if (entry.contentHash !== null && !/^[a-f0-9]{64}$/.test(entry.contentHash)) {
    errors.push("content_hash باید SHA-256 شصت‌وچهارنویسه‌ای باشد یا null.");
  }
  if (entry.assetType === "image") {
    if (!entry.width || !entry.height || entry.width < 1 || entry.height < 1) {
      errors.push("ابعاد تصویر (width/height) الزامی است.");
    }
    if (entry.durationMs !== null) errors.push("تصویر نباید duration_ms داشته باشد.");
    if (!/\.(webp|png|svg)$/i.test(entry.filePath)) errors.push("پسوند تصویر باید webp/png/svg باشد.");
  }
  if (entry.assetType === "audio") {
    // مدت واقعی از فایل خوانده و هنگام واردات ثبت می‌شود؛ در مانیفستِ «در انتظار فایل» null مجاز است.
    if (entry.durationMs !== null && entry.durationMs < 1) {
      errors.push("duration_ms صوت باید مثبت باشد یا null (در انتظار فایل).");
    }
    if (!/\.(mp3|wav|ogg|m4a)$/i.test(entry.filePath)) errors.push("پسوند صوت باید mp3/wav/ogg/m4a باشد.");
  }
  const isClinical = entry.usage === "authorized";
  if (entry.usage === "experimental") {
    if (entry.clinicalApproval) errors.push("دارایی آزمایشی هرگز تأیید بالینی ندارد.");
    if (!entry.filePath.startsWith("moca-experimental/")) {
      errors.push("دارایی آزمایشی باید در فضای خصوصی moca-experimental باشد، نه مسیر عمومی.");
    }
    if (entry.licenseStatus === "AUTHORIZED") {
      errors.push("دارایی آزمایشی نباید مجوز AUTHORIZED بالینی داشته باشد.");
    }
  } else if (isClinical) {
    if (entry.licenseStatus !== "AUTHORIZED") errors.push("دارایی بالینی مجوز AUTHORIZED می‌خواهد.");
    if (!entry.clinicalApproval) errors.push("دارایی بالینی بدون clinicalApproval پذیرفته نمی‌شود.");
    if (!entry.contentHash) errors.push("دارایی بالینی هش SHA-256 می‌خواهد.");
    if (!entry.filePath.startsWith("moca-authorized/")) {
      errors.push("دارایی بالینی باید در فضای خصوصی moca-authorized باشد، نه مسیر عمومی.");
    }
  } else {
    if (entry.clinicalApproval) errors.push("دارایی غیربالینی نمی‌تواند clinicalApproval=true داشته باشد.");
    if (!entry.filePath.startsWith("/moca-assets/")) {
      errors.push("دارایی غیربالینی باید زیر /moca-assets/ باشد.");
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}

/** آیا این دارایی برای استفاده‌ی بالینی مجاز است؟ (هر سه شرط + هش) */
export function isClinicallyUsableMultimedia(entry: MocaMultimediaEntry): boolean {
  return validateMultimediaEntry(entry).ok && entry.usage === "authorized" && entry.clinicalApproval && Boolean(entry.contentHash);
}

/* ---------------- کنترل کیفیت صوت (خالص) ---------------- */

export type WavInfo = {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  durationMs: number;
  frames: number;
};

/** تجزیه‌ی هدر WAV (PCM) — برای اعتبارسنجی فایل‌های صوتی وارداتی. */
export function parseWavHeader(bytes: Uint8Array): WavInfo | null {
  if (bytes.length < 44) return null;
  const readStr = (off: number, len: number) => String.fromCharCode(...bytes.slice(off, off + len));
  if (readStr(0, 4) !== "RIFF" || readStr(8, 4) !== "WAVE") return null;
  let fmt: { channels: number; sampleRate: number; bits: number } | null = null;
  let dataBytes = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = readStr(offset, 4);
    const size = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4).getUint32(0, true);
    if (id === "fmt " && offset + 24 <= bytes.length) {
      const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 8, 24);
      fmt = {
        channels: view.getUint16(2, true),
        sampleRate: view.getUint32(4, true),
        bits: view.getUint16(14, true),
      };
    } else if (id === "data") {
      dataBytes = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (!fmt || fmt.sampleRate <= 0 || fmt.channels <= 0) return null;
  const frameBytes = fmt.channels * (fmt.bits / 8);
  if (frameBytes <= 0) return null;
  const frames = Math.floor(dataBytes / frameBytes);
  return {
    sampleRate: fmt.sampleRate,
    channels: fmt.channels,
    bitsPerSample: fmt.bits,
    durationMs: Math.round((frames / fmt.sampleRate) * 1000),
    frames,
  };
}

/** تحلیل نمونه‌های PCM16: نسبت کلیپینگ و سکوت (برای QC فایل وارداتی). */
export function analyzePcmSamples(samples: Int16Array): { clippingRatio: number; silenceRatio: number; peak: number } {
  if (!samples.length) return { clippingRatio: 0, silenceRatio: 0, peak: 0 };
  let clipped = 0;
  let silent = 0;
  let peak = 0;
  for (const value of samples) {
    const abs = Math.abs(value);
    if (abs > peak) peak = abs;
    if (abs >= 32767) clipped++;
    if (abs < 300) silent++;
  }
  return {
    clippingRatio: clipped / samples.length,
    silenceRatio: silent / samples.length,
    peak,
  };
}

export type AudioQualityAssessment = {
  ok: boolean;
  flags: string[];
};

/** ارزیابی کیفیت یک فایل صوتی بر اساس فراداده و آمار نمونه‌ها (بدون تغییر فایل). */
export function assessAudioQuality(input: {
  info: WavInfo | null;
  clippingRatio?: number;
  silenceRatio?: number;
}): AudioQualityAssessment {
  const flags: string[] = [];
  if (!input.info) {
    return { ok: false, flags: ["invalid-format"] };
  }
  if (input.info.channels !== 1) flags.push("not-mono");
  if (input.info.sampleRate !== 44100 && input.info.sampleRate !== 48000) flags.push("sample-rate-not-standard");
  if (input.info.durationMs < 300) flags.push("duration-too-short");
  if ((input.clippingRatio ?? 0) > 0.01) flags.push("clipping");
  if ((input.silenceRatio ?? 0) > 0.9) flags.push("excessive-silence");
  return { ok: flags.length === 0, flags };
}

/** تشخیص نوع تصویر از بایت‌های آغازین فایل (برای اعتبارسنجی آپلود ادمین). */
export function sniffImageKind(bytes: Uint8Array): "png" | "webp" | "svg" | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 512));
  if (/<svg[\s>]/i.test(head)) return "svg";
  return null;
}

/* ---------------- پاسخ سرویس CV (ساخت‌یافته) ---------------- */

export type CvCircleFit = {
  cx: number;
  cy: number;
  radius: number;
  residualRms: number;
  circularity: number;
  completeness: number;
};

/** اعتبارسنجی پاسخ /analyze/clock-strokes سرویس پایتون؛ خروجی نامعتبر هرگز Feature نمی‌شود. */
export function parseCvClockStrokesResponse(json: unknown): { ok: true; circle: CvCircleFit | null } | { ok: false; error: string } {
  if (!json || typeof json !== "object") return { ok: false, error: "cv-response-not-object" };
  const circle = (json as { circle?: unknown }).circle;
  if (circle === null) return { ok: true, circle: null };
  if (!circle || typeof circle !== "object") return { ok: false, error: "cv-circle-missing" };
  const c = circle as Record<string, unknown>;
  const num = (key: string) => (typeof c[key] === "number" && Number.isFinite(c[key]) ? (c[key] as number) : null);
  const cx = num("cx"), cy = num("cy"), radius = num("radius"), residualRms = num("residualRms"), circularity = num("circularity"), completeness = num("completeness");
  if ([cx, cy, radius, residualRms, circularity, completeness].some((v) => v === null)) {
    return { ok: false, error: "cv-circle-fields-invalid" };
  }
  if ((radius as number) <= 0 || (circularity as number) < 0 || (circularity as number) > 1 || (completeness as number) < 0 || (completeness as number) > 1) {
    return { ok: false, error: "cv-circle-values-out-of-range" };
  }
  return {
    ok: true,
    circle: { cx: cx as number, cy: cy as number, radius: radius as number, residualRms: residualRms as number, circularity: circularity as number, completeness: completeness as number },
  };
}

/** پرامپت دقیق تولید هر تصویر رابطِ مفقود (برای تحویل توسط مالک؛ غیربالینی). */
export const INTERFACE_IMAGE_PROMPTS: Record<string, string> = {
  "moca-cover-webp":
    "Colorful friendly flat illustration of a human brain formed by puzzle pieces, with a speech bubble, a clock and a lightbulb motif around it, teal green gradient background, no text, no letters, calm and warm, homepage hero illustration, 1200x800",
  "microphone-guide":
    "Friendly flat illustration, a hand holding a smartphone with a large microphone icon and sound waves, soft teal and coral palette, clean white background, no text, no letters, simple shapes, suitable for elderly users, instructional UI illustration, 1000x750",
  "speaker-guide":
    "Flat illustration of over-ear headphones with sound waves and a check mark, soft teal and coral palette, white background, no text, simple friendly vector style, 1000x750",
  "drawing-guide":
    "Flat instructional illustration of a hand drawing a simple house with a stylus on a tablet, dotted guide lines, soft teal and coral palette, white background, no text, minimal clean vector style, 1000x750",
  "touch-guide":
    "Flat illustration of numbered circles connected by a dashed path in zigzag order, a finger tapping the next circle, soft teal and coral palette, white background, numbers only, no words, 1000x750",
  "attention-guide":
    "Flat illustration of a person wearing headphones listening attentively with sound waves and a target symbol, soft teal and coral palette, white background, no text, simple friendly vector style, 1000x750",
  "assessment-complete":
    "Flat illustration of a smiling person with a check mark badge and confetti, celebrating completion, soft teal and coral palette, white background, no text, friendly vector style, 1000x750",
};

/** شناسه‌ی راهنمای تصویری از رجیستری رابط (برای کامپوننت نمایش). */
export function interfaceImageById(assetId: string): MocaMultimediaEntry | null {
  return INTERFACE_IMAGE_REQUIREMENTS.find((entry) => entry.assetId === assetId) ?? null;
}
