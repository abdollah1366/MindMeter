/**
 * قراردادهای مشترک بخش «ارزیابی شناختی پژوهش».
 * همه‌ی پارامترها نسخه‌دار هستند و در ResearchProtocolVersion.configJson ذخیره می‌شوند.
 */

export const RESEARCH_TASK_KEYS = ["cpt", "vs", "sst"] as const;
export type ResearchTaskKey = (typeof RESEARCH_TASK_KEYS)[number];

export const RESEARCH_TASK_LABEL: Record<ResearchTaskKey, string> = {
  cpt: "توجه پایدار (CPT)",
  vs: "حافظه کاری دیداری‌ـ‌فضایی (جست‌وجوی خودآغاز)",
  sst: "بازداری پاسخ (SST)",
};

export const RESEARCH_TASK_SHORT: Record<ResearchTaskKey, string> = {
  cpt: "CPT",
  vs: "VS",
  sst: "SST",
};

/** برچسب کوتاه برای کلید رشته‌ای که از دیتابیس می‌آید */
export function researchTaskShort(taskKey: string): string {
  return isResearchTaskKey(taskKey) ? RESEARCH_TASK_SHORT[taskKey] : taskKey;
}

/** برچسب کامل برای کلید رشته‌ای که از دیتابیس می‌آید */
export function researchTaskLabel(taskKey: string): string {
  return isResearchTaskKey(taskKey) ? RESEARCH_TASK_LABEL[taskKey] : taskKey;
}

export const RESEARCH_SCORING_VERSION = "research-1";
export const RESEARCH_PROTOCOL_SCHEMA_VERSION = 1;

export type ResearchSessionLabel = "PRE" | "POST" | "FOLLOW_UP" | "CUSTOM";

export const RESEARCH_SESSION_LABEL: Record<string, string> = {
  PRE: "پیش‌آزمون",
  POST: "پس‌آزمون",
  FOLLOW_UP: "پیگیری",
  CUSTOM: "نوبت سفارشی",
};

export type CptConfig = {
  blocks: number;
  trialsPerBlock: number;
  targetRatio: number;
  practiceTrials: number;
  stimulusMs: number;
  isiMs: number;
  responseWindowMs: number;
  shapes: string[];
  targetShape: string;
  /** flag: پاسخ زودهنگام فقط علامت می‌خورد؛ count: به‌عنوان پاسخ کوشش بعد محاسبه می‌شود */
  earlyResponsePolicy: "flag" | "count";
  minValidTargets: number;
  minValidNonTargets: number;
  /** کوشش‌های دارای این پرچم‌ها از شمارش معتبر کنار گذاشته می‌شوند */
  excludeFlags: string[];
};

export type VsConfig = {
  /** تعداد موقعیت‌های هر بلوک؛ هر موقعیت در هر بلوک یک بار هدف می‌شود */
  blocks: number[];
  practiceLevel: number;
  practiceSearches: number;
  minCompleteBlocks: number;
  excludeFlags: string[];
};

export type SstConfig = {
  trials: number;
  stopRatio: number;
  practiceTrials: number;
  practiceStopRatio: number;
  blocks: number;
  responseWindowMs: number;
  ssdStartMs: number;
  ssdStepMs: number;
  ssdMinMs: number;
  ssdMaxMs: number;
  /** visual: علامت توقف دیداری؛ در فریم نمایش زمان ثبت می‌شود */
  stopSignal: "visual";
  keyLeft: string;
  keyRight: string;
  minValidGo: number;
  minValidStop: number;
  minStopRespondRate: number;
  maxStopRespondRate: number;
  maxGoOmissionRate: number;
  maxDirectionErrorRate: number;
  maxInterruptionRate: number;
  excludeFlags: string[];
};

export type ResearchProtocolConfig = {
  version: number;
  taskOrder: ResearchTaskKey[];
  tasks: {
    cpt: CptConfig;
    vs: VsConfig;
    sst: SstConfig;
  };
};

export const DEFAULT_RESEARCH_PROTOCOL: ResearchProtocolConfig = {
  version: RESEARCH_PROTOCOL_SCHEMA_VERSION,
  taskOrder: ["cpt", "vs", "sst"],
  tasks: {
    cpt: {
      blocks: 4,
      trialsPerBlock: 30,
      targetRatio: 0.2,
      practiceTrials: 8,
      stimulusMs: 200,
      isiMs: 1000,
      responseWindowMs: 1000,
      shapes: ["●", "▲", "■", "★", "◆"],
      targetShape: "★",
      earlyResponsePolicy: "flag",
      minValidTargets: 12,
      minValidNonTargets: 48,
      excludeFlags: ["interruption", "blur", "timing-error"],
    },
    vs: {
      blocks: [4, 6, 8],
      practiceLevel: 4,
      practiceSearches: 3,
      minCompleteBlocks: 2,
      excludeFlags: ["interruption", "blur"],
    },
    sst: {
      trials: 200,
      stopRatio: 0.25,
      practiceTrials: 10,
      practiceStopRatio: 0.25,
      blocks: 4,
      responseWindowMs: 1000,
      ssdStartMs: 250,
      ssdStepMs: 50,
      ssdMinMs: 50,
      ssdMaxMs: 950,
      stopSignal: "visual",
      keyLeft: "ArrowLeft",
      keyRight: "ArrowRight",
      minValidGo: 100,
      minValidStop: 30,
      minStopRespondRate: 0.05,
      maxStopRespondRate: 0.9,
      maxGoOmissionRate: 0.3,
      maxDirectionErrorRate: 0.15,
      maxInterruptionRate: 0.05,
      excludeFlags: ["interruption", "blur", "timing-error"],
    },
  },
};

export const RESEARCH_MEMBER_ROLE: Record<string, string> = {
  PI: "مدیر پژوهش",
  RESEARCHER: "محقق",
  BLIND_ASSESSOR: "ارزیاب کور",
};

export const RESEARCH_QUALITY_LABEL: Record<string, string> = {
  PENDING: "در انتظار",
  OK: "معتبر",
  FLAGGED: "نیازمند بازبینی",
  INVALID: "نامعتبر",
};

export const RESEARCH_RUN_STATUS_LABEL: Record<string, string> = {
  RUNNING: "در حال اجرا",
  COMPLETED: "تکمیل‌شده",
  INCOMPLETE: "ناتمام",
};

export const RESEARCH_ASSIGNMENT_STATUS_LABEL: Record<string, string> = {
  ASSIGNED: "شروع‌نشده",
  IN_PROGRESS: "در حال اجرا",
  COMPLETED: "تکمیل‌شده",
  INCOMPLETE: "ناتمام",
};

export const RESEARCH_SESSION_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "برنامه‌ریزی‌شده",
  IN_PROGRESS: "در حال اجرا",
  COMPLETED: "تکمیل‌شده",
  CANCELLED: "لغوشده",
};

export function isResearchTaskKey(value: string): value is ResearchTaskKey {
  return (RESEARCH_TASK_KEYS as readonly string[]).includes(value);
}

/** نقش‌های مجاز به مدیریت مطالعه و تخصیص فعالیت */
export function researchCanManage(role: string | null | undefined): boolean {
  return role === "PI" || role === "RESEARCHER";
}

/** مشاهده‌ی تخصیص گروه فقط برای نقش مجاز یا عضو دارای مجوز صریح */
export function researchCanViewGroup(role: string | null | undefined, explicit = false): boolean {
  return role === "PI" || explicit === true;
}

function num(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function int(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

function strArray(value: unknown, fallback: string[]) {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? value : fallback;
}

/**
 * خواندن و اعتبارسنجی تنظیمات پروتکل.
 * مقادیر نامعتبر با پیش‌فرض جایگزین می‌شوند تا یک نسخه‌ی قدیمی/ناقص اجرا را متوقف نکند؛
 * ذخیره‌ی نسخه‌ی جدید در پنل با validateProtocolConfig انجام می‌شود.
 */
export function normalizeProtocolConfig(input: unknown): ResearchProtocolConfig {
  const base = structuredClone(DEFAULT_RESEARCH_PROTOCOL);
  if (!input || typeof input !== "object") return base;
  const raw = input as Partial<ResearchProtocolConfig>;
  const tasks = (raw.tasks ?? {}) as Partial<ResearchProtocolConfig["tasks"]>;

  const cpt = (tasks.cpt ?? {}) as Partial<CptConfig>;
  base.tasks.cpt = {
    blocks: Math.max(1, int(cpt.blocks, base.tasks.cpt.blocks)),
    trialsPerBlock: Math.max(1, int(cpt.trialsPerBlock, base.tasks.cpt.trialsPerBlock)),
    targetRatio: Math.min(0.8, Math.max(0.05, num(cpt.targetRatio, base.tasks.cpt.targetRatio))),
    practiceTrials: Math.max(0, int(cpt.practiceTrials, base.tasks.cpt.practiceTrials)),
    stimulusMs: Math.max(50, int(cpt.stimulusMs, base.tasks.cpt.stimulusMs)),
    isiMs: Math.max(100, int(cpt.isiMs, base.tasks.cpt.isiMs)),
    responseWindowMs: Math.max(200, int(cpt.responseWindowMs, base.tasks.cpt.responseWindowMs)),
    shapes: strArray(cpt.shapes, base.tasks.cpt.shapes).slice(0, 10),
    targetShape: typeof cpt.targetShape === "string" && cpt.targetShape ? cpt.targetShape : base.tasks.cpt.targetShape,
    earlyResponsePolicy: cpt.earlyResponsePolicy === "count" ? "count" : "flag",
    minValidTargets: Math.max(1, int(cpt.minValidTargets, base.tasks.cpt.minValidTargets)),
    minValidNonTargets: Math.max(1, int(cpt.minValidNonTargets, base.tasks.cpt.minValidNonTargets)),
    excludeFlags: strArray(cpt.excludeFlags, base.tasks.cpt.excludeFlags),
  };

  const vs = (tasks.vs ?? {}) as Partial<VsConfig>;
  const levels = Array.isArray(vs.blocks)
    ? vs.blocks.filter((n): n is number => Number.isInteger(n) && n >= 2 && n <= 16)
    : base.tasks.vs.blocks;
  base.tasks.vs = {
    blocks: levels.length ? levels : base.tasks.vs.blocks,
    practiceLevel: Math.max(2, int(vs.practiceLevel, base.tasks.vs.practiceLevel)),
    practiceSearches: Math.max(0, int(vs.practiceSearches, base.tasks.vs.practiceSearches)),
    minCompleteBlocks: Math.max(1, int(vs.minCompleteBlocks, base.tasks.vs.minCompleteBlocks)),
    excludeFlags: strArray(vs.excludeFlags, base.tasks.vs.excludeFlags),
  };

  const sst = (tasks.sst ?? {}) as Partial<SstConfig>;
  base.tasks.sst = {
    trials: Math.max(10, int(sst.trials, base.tasks.sst.trials)),
    stopRatio: Math.min(0.5, Math.max(0.05, num(sst.stopRatio, base.tasks.sst.stopRatio))),
    practiceTrials: Math.max(0, int(sst.practiceTrials, base.tasks.sst.practiceTrials)),
    practiceStopRatio: Math.min(0.5, Math.max(0, num(sst.practiceStopRatio, base.tasks.sst.practiceStopRatio))),
    blocks: Math.max(1, int(sst.blocks, base.tasks.sst.blocks)),
    responseWindowMs: Math.max(300, int(sst.responseWindowMs, base.tasks.sst.responseWindowMs)),
    ssdStartMs: Math.max(0, int(sst.ssdStartMs, base.tasks.sst.ssdStartMs)),
    ssdStepMs: Math.max(10, int(sst.ssdStepMs, base.tasks.sst.ssdStepMs)),
    ssdMinMs: Math.max(0, int(sst.ssdMinMs, base.tasks.sst.ssdMinMs)),
    ssdMaxMs: Math.max(100, int(sst.ssdMaxMs, base.tasks.sst.ssdMaxMs)),
    stopSignal: "visual",
    keyLeft: typeof sst.keyLeft === "string" && sst.keyLeft ? sst.keyLeft : base.tasks.sst.keyLeft,
    keyRight: typeof sst.keyRight === "string" && sst.keyRight ? sst.keyRight : base.tasks.sst.keyRight,
    minValidGo: Math.max(1, int(sst.minValidGo, base.tasks.sst.minValidGo)),
    minValidStop: Math.max(1, int(sst.minValidStop, base.tasks.sst.minValidStop)),
    minStopRespondRate: Math.min(1, Math.max(0, num(sst.minStopRespondRate, base.tasks.sst.minStopRespondRate))),
    maxStopRespondRate: Math.min(1, Math.max(0, num(sst.maxStopRespondRate, base.tasks.sst.maxStopRespondRate))),
    maxGoOmissionRate: Math.min(1, Math.max(0, num(sst.maxGoOmissionRate, base.tasks.sst.maxGoOmissionRate))),
    maxDirectionErrorRate: Math.min(1, Math.max(0, num(sst.maxDirectionErrorRate, base.tasks.sst.maxDirectionErrorRate))),
    maxInterruptionRate: Math.min(1, Math.max(0, num(sst.maxInterruptionRate, base.tasks.sst.maxInterruptionRate))),
    excludeFlags: strArray(sst.excludeFlags, base.tasks.sst.excludeFlags),
  };

  const order = Array.isArray(raw.taskOrder)
    ? raw.taskOrder.filter(isResearchTaskKey)
    : base.taskOrder;
  base.taskOrder = order.length ? [...new Set(order)] : base.taskOrder;
  return base;
}

export type ProtocolValidation = { ok: true; config: ResearchProtocolConfig } | { ok: false; errors: string[] };

/** اعتبارسنجی سخت‌گیرانه برای ذخیره‌ی نسخه‌ی جدید پروتکل. */
export function validateProtocolConfig(input: unknown): ProtocolValidation {
  if (!input || typeof input !== "object") return { ok: false, errors: ["ساختار تنظیمات پروتکل باید یک شیء JSON باشد."] };
  const raw = input as Partial<ResearchProtocolConfig>;
  const errors: string[] = [];
  if (raw.version !== RESEARCH_PROTOCOL_SCHEMA_VERSION) errors.push(`نسخه‌ی ساختار باید ${RESEARCH_PROTOCOL_SCHEMA_VERSION} باشد.`);
  if (!Array.isArray(raw.taskOrder) || !raw.taskOrder.length) errors.push("ترتیب آزمون‌ها خالی است.");
  else {
    const unknown = raw.taskOrder.filter((key) => !isResearchTaskKey(key));
    if (unknown.length) errors.push(`آزمون ناشناخته در ترتیب: ${unknown.join(", ")}`);
  }
  if (!raw.tasks || typeof raw.tasks !== "object") errors.push("بخش tasks وجود ندارد.");
  else {
    for (const key of RESEARCH_TASK_KEYS) {
      if (!(key in raw.tasks)) errors.push(`تنظیمات آزمون ${key} وجود ندارد.`);
    }
  }
  if (errors.length) return { ok: false, errors };
  const config = normalizeProtocolConfig(raw);
  if (config.tasks.cpt.targetRatio * config.tasks.cpt.trialsPerBlock < 1) errors.push("نسبت هدف CPT کمتر از یک کوشش در هر بلوک است.");
  if (config.tasks.cpt.trialsPerBlock * config.tasks.cpt.blocks <= config.tasks.cpt.practiceTrials) errors.push("تعداد کوشش رسمی CPT باید بیشتر از تمرین باشد.");
  if (config.tasks.sst.ssdMinMs > config.tasks.sst.ssdStartMs || config.tasks.sst.ssdStartMs > config.tasks.sst.ssdMaxMs) {
    errors.push("بازه‌ی SSD باید شامل مقدار شروع باشد (min ≤ start ≤ max).");
  }
  if (config.tasks.sst.ssdMaxMs >= config.tasks.sst.responseWindowMs) errors.push("حداکثر SSD باید کمتر از پنجره‌ی پاسخ باشد.");
  if (config.tasks.sst.minStopRespondRate > config.tasks.sst.maxStopRespondRate) errors.push("بازه‌ی نرخ پاسخ Stop معتبر نیست.");
  if (config.tasks.vs.minCompleteBlocks > config.tasks.vs.blocks.length) errors.push("حداقل بلوک کامل VS از تعداد بلوک‌ها بیشتر است.");
  return errors.length ? { ok: false, errors } : { ok: true, config };
}
