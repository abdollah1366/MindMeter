/**
 * جریان اجرای MoCA و بررسی سازگاری دستگاه (فاز ۲) — منطق خالص گاردهای صفحه‌ها.
 *
 * ترتیب صفحه‌ها:
 *  welcome → consent → device-check → mic-check → speaker-check → practice → execution → completion
 *
 * هیچ صفحه‌ای بدون گذراندن گارد قبلی قابل عبور نیست؛ «رد کردن میکروفون»
 * فقط با ثبت صریح در وضعیت جلسه ممکن است (در فاز ۳ روی MocaSession ذخیره می‌شود).
 */

export const MOCHA_FLOW_STEPS = [
  "welcome",
  "consent",
  "device-check",
  "mic-check",
  "speaker-check",
  "practice",
  "execution",
  "completion",
] as const;

export type MocaFlowStep = (typeof MOCHA_FLOW_STEPS)[number];

export const MOCHA_FLOW_STEP_LABELS: Record<MocaFlowStep, string> = {
  welcome: "خوش‌آمد",
  consent: "رضایت آگاهانه",
  "device-check": "بررسی دستگاه",
  "mic-check": "بررسی میکروفون",
  "speaker-check": "بررسی بلندگو",
  practice: "تمرین لمس و نقاشی",
  execution: "اجرای ارزیابی",
  completion: "پایان",
};

export type MocaMicResult = "pending" | "pass" | "skip";

export type MocaFlowState = {
  consentGranted: boolean;
  deviceChecked: boolean;
  micResult: MocaMicResult;
  speakerHeard: boolean;
  practiceDone: boolean;
};

export const INITIAL_MOCHA_FLOW_STATE: MocaFlowState = {
  consentGranted: false,
  deviceChecked: false,
  micResult: "pending",
  speakerHeard: false,
  practiceDone: false,
};

export function mocaFlowStepIndex(step: MocaFlowStep): number {
  return MOCHA_FLOW_STEPS.indexOf(step);
}

export function nextMocaFlowStep(step: MocaFlowStep): MocaFlowStep | null {
  const index = mocaFlowStepIndex(step);
  return index >= 0 && index < MOCHA_FLOW_STEPS.length - 1 ? MOCHA_FLOW_STEPS[index + 1] : null;
}

/** آیا از این صفحه با وضعیت فعلی می‌توان جلو رفت؟ */
export function canAdvanceMocaFlow(step: MocaFlowStep, state: MocaFlowState): boolean {
  switch (step) {
    case "welcome":
      return true;
    case "consent":
      return state.consentGranted;
    case "device-check":
      return state.deviceChecked;
    case "mic-check":
      return state.micResult !== "pending";
    case "speaker-check":
      return state.speakerHeard;
    case "practice":
      return state.practiceDone;
    case "execution":
      return true;
    case "completion":
      return false;
  }
}

/* ---------------- بررسی سازگاری دستگاه ---------------- */

export type MocaDeviceSignals = {
  hasTouch: boolean;
  hasFinePointer: boolean;
  screenWidth: number;
  screenHeight: number;
  hasWebAudio: boolean;
  hasGetUserMedia: boolean;
  hasCanvas: boolean;
  /** وضعیت اتصال شبکه؛ نبود مقدار به‌معنای آنلاین فرض‌شدن است. */
  online?: boolean;
};

export type MocaDeviceCheckItem = {
  key: "touch" | "pointer" | "screen" | "webAudio" | "microphoneApi" | "canvas" | "network";
  labelFa: string;
  status: "pass" | "warn" | "fail";
  detailFa: string;
};

export type MocaDeviceReport = {
  items: MocaDeviceCheckItem[];
  /** آماده‌ی ادامه یعنی بوم نقاشی و دست‌کم یک شیوه‌ی اشاره (لمس یا موس) موجود است. */
  ready: boolean;
  warningCount: number;
  failureCount: number;
};

export function evaluateMocaDevice(signals: MocaDeviceSignals): MocaDeviceReport {
  const items: MocaDeviceCheckItem[] = [
    signals.hasTouch
      ? { key: "touch", labelFa: "صفحه‌ی لمسی", status: "pass", detailFa: "لمس چندنقطه‌ای/تکی شناسایی شد." }
      : { key: "touch", labelFa: "صفحه‌ی لمسی", status: "warn", detailFa: "لمس شناسایی نشد؛ موس یا قلم لازم است." },
    signals.hasFinePointer
      ? { key: "pointer", labelFa: "موس یا قلم دقیق", status: "pass", detailFa: "اشاره‌گر دقیق در دسترس است." }
      : { key: "pointer", labelFa: "موس یا قلم دقیق", status: "warn", detailFa: "اشاره‌گر دقیق شناسایی نشد؛ نقاشی با انگشت انجام می‌شود." },
    signals.screenWidth >= 360
      ? {
          key: "screen",
          labelFa: "اندازه‌ی صفحه",
          status: signals.screenWidth >= 700 ? "pass" : "warn",
          detailFa:
            signals.screenWidth >= 700
              ? "صفحه برای چیدمان تبلت/دسکتاپ مناسب است."
              : "صفحه کوچک است؛ چیدمان فشرده نمایش داده می‌شود.",
        }
      : { key: "screen", labelFa: "اندازه‌ی صفحه", status: "fail", detailFa: "صفحه بسیار کوچک است؛ تبلت یا نمایشگر بزرگ‌تر توصیه می‌شود." },
    signals.hasWebAudio
      ? { key: "webAudio", labelFa: "پخش صدا در مرورگر", status: "pass", detailFa: "Web Audio در دسترس است." }
      : { key: "webAudio", labelFa: "پخش صدا در مرورگر", status: "fail", detailFa: "مرورگر از Web Audio پشتیبانی نمی‌کند؛ بررسی بلندگو ممکن نیست." },
    signals.hasGetUserMedia
      ? { key: "microphoneApi", labelFa: "دسترسی میکروفون", status: "pass", detailFa: "قابلیت درخواست میکروفون در مرورگر موجود است." }
      : { key: "microphoneApi", labelFa: "دسترسی میکروفون", status: "warn", detailFa: "مرورگر اجازه‌ی میکروفون نمی‌دهد؛ بررسی میکروفون رد می‌شود." },
    signals.hasCanvas
      ? { key: "canvas", labelFa: "بوم نقاشی", status: "pass", detailFa: "Canvas برای ترسیم در دسترس است." }
      : { key: "canvas", labelFa: "بوم نقاشی", status: "fail", detailFa: "Canvas در دسترس نیست؛ اجرای نقاشی ممکن نیست." },
    signals.online === false
      ? { key: "network", labelFa: "اتصال شبکه", status: "warn", detailFa: "اتصال اینترنت قطع است؛ اجرای محلی ادامه می‌یابد ولی ذخیره/همگام‌سازی ممکن است انجام نشود." }
      : { key: "network", labelFa: "اتصال شبکه", status: "pass", detailFa: "اتصال شبکه برقرار است." },
  ];

  const failureCount = items.filter((item) => item.status === "fail").length;
  const warningCount = items.filter((item) => item.status === "warn").length;
  const ready = signals.hasCanvas && (signals.hasTouch || signals.hasFinePointer);
  return { items, ready, warningCount, failureCount };
}
