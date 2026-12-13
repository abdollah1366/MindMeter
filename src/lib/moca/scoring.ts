/**
 * موتور نمره‌دهی قطعی MoCA (فاز ۱) — خالص و قابل تست.
 *
 * اصول:
 *  - هر نمره‌ی حوزه باید در بازه‌ی مجاز نسخه باشد؛ خارج از بازه رد می‌شود.
 *  - پاسخِ غایب (missing) هرگز به صفر تبدیل نمی‌شود؛ نمره‌ی آن حوزه null می‌ماند
 *    و نمره‌ی کل فقط وقتی همه‌ی حوزه‌ها کامل باشند محاسبه می‌شود.
 *  - نمره‌ی خام و تعدیل‌شده‌ی تحصیلات جدا نگه داشته می‌شوند؛ مجموع از ۳۰ بیشتر نمی‌شود.
 *  - پاسخ با راهنمایی (cue) فقط در یادآوری با تأخیر ثبت و جدا گزارش می‌شود؛
 *    به نمره‌ی آزادیادآوری اضافه نمی‌شود.
 *  - موتور هیچ تشخیص بالینی تولید نمی‌کند؛ فقط مجموع خام/تعدیل‌شده و کامل‌بودن را برمی‌گرداند.
 *  - قواعد نسخه‌محور از MocaScoringConfig می‌آیند (سقف حوزه‌ها + اصلاح تحصیلات).
 */

import {
  MOCHA_SCORED_DOMAINS,
  MOCHA_TOTAL_MAX_SCORE,
  type MocaRegistrationInput,
  type MocaScoredDomainKey,
} from "./types";

export type MocaScoringConfig = {
  /** نسخه‌ی قواعد نمره‌دهی (هم‌خانواده با contentVersion) */
  version: string;
  domainMaxScores: Record<MocaScoredDomainKey, number>;
  educationCorrection: {
    enabled: boolean;
    /** اگر سال‌های تحصیل <= این مقدار باشد، points اضافه می‌شود (قاعده‌ی استاندارد: ۱۲ سال، ۱ نمره). */
    maxEducationYears: number;
    points: number;
  };
};

export const STANDARD_MOCHA_DOMAIN_MAX_SCORES: Record<MocaScoredDomainKey, number> = Object.fromEntries(
  MOCHA_SCORED_DOMAINS.map((domain) => [domain.key, domain.maxScore]),
) as Record<MocaScoredDomainKey, number>;

export const DEFAULT_MOCHA_SCORING_CONFIG: MocaScoringConfig = {
  version: "1",
  domainMaxScores: { ...STANDARD_MOCHA_DOMAIN_MAX_SCORES },
  educationCorrection: { enabled: true, maxEducationYears: 12, points: 1 },
};

export type MocaValidation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

export function validateMocaScoringConfig(config: MocaScoringConfig): MocaValidation<MocaScoringConfig> {
  const errors: string[] = [];
  if (!config || typeof config !== "object") return { ok: false, errors: ["پیکربندی نمره‌دهی وجود ندارد."] };
  if (!config.version) errors.push("نسخه‌ی قواعد نمره‌دهی خالی است.");
  let sum = 0;
  for (const domain of MOCHA_SCORED_DOMAINS) {
    const max = config.domainMaxScores?.[domain.key];
    if (!isInt(max) || max < 0) {
      errors.push(`سقف حوزه‌ی ${domain.key} نامعتبر است.`);
    } else {
      sum += max;
    }
  }
  if (!errors.length && sum !== MOCHA_TOTAL_MAX_SCORE) {
    errors.push(`مجموع سقف حوزه‌ها باید ${MOCHA_TOTAL_MAX_SCORE} باشد (دریافت‌شده: ${sum}).`);
  }
  const edu = config.educationCorrection;
  if (!edu || typeof edu.enabled !== "boolean" || !isInt(edu.maxEducationYears) || edu.maxEducationYears < 0 || edu.maxEducationYears > 40) {
    errors.push("تنظیم اصلاح تحصیلات نامعتبر است.");
  } else if (!isInt(edu.points) || edu.points < 0 || edu.points > 5) {
    errors.push("نمره‌ی اصلاح تحصیلات باید عدد صحیح بین ۰ تا ۵ باشد.");
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: config };
}

/** پاسخ یک حوزه: score=null یعنی حوزه ناقص است (missingCount باید > ۰ باشد). */
export type MocaDomainResponse = {
  score: number | null;
  missingCount: number;
  cueAssistedCount?: number;
};

export type ValidatedMocaDomainResponse = {
  score: number | null;
  missingCount: number;
  cueAssistedCount: number;
};

export function validateMocaDomainResponse(
  domainKey: MocaScoredDomainKey,
  input: MocaDomainResponse,
  config: MocaScoringConfig,
): MocaValidation<ValidatedMocaDomainResponse> {
  const errors: string[] = [];
  const max = config.domainMaxScores[domainKey];
  if (!input || typeof input !== "object") return { ok: false, errors: [`پاسخ حوزه‌ی ${domainKey} ثبت نشده است.`] };
  const { score, missingCount } = input;
  const cueAssistedCount = input.cueAssistedCount ?? 0;

  if (!isInt(missingCount) || missingCount < 0) errors.push(`تعداد پاسخ‌های غایب حوزه‌ی ${domainKey} نامعتبر است.`);
  if (score === null) {
    if (!isInt(missingCount) || missingCount < 1) {
      errors.push(`حوزه‌ی ${domainKey} بدون نمره است اما پاسخ غایبی ثبت نشده است؛ پاسخ غایب نباید به صفر تبدیل شود.`);
    }
  } else if (!isInt(score) || score < 0 || score > max) {
    errors.push(`نمره‌ی حوزه‌ی ${domainKey} باید عدد صحیح بین ۰ تا ${max} باشد.`);
  } else if (missingCount !== 0) {
    errors.push(`حوزه‌ی ${domainKey} هم‌زمان نمره و پاسخ غایب دارد؛ یکی باید مشخص شود.`);
  }

  if (!isInt(cueAssistedCount) || cueAssistedCount < 0) {
    errors.push(`تعداد پاسخ‌های با راهنمایی حوزه‌ی ${domainKey} نامعتبر است.`);
  } else if (cueAssistedCount > 0 && domainKey !== "delayedRecall") {
    errors.push("پاسخ با راهنمایی فقط برای حوزه‌ی یادآوری با تأخیر معتبر است.");
  } else if (cueAssistedCount > max) {
    errors.push(`تعداد پاسخ‌های با راهنمایی حوزه‌ی ${domainKey} نباید از سقف آن بیشتر باشد.`);
  }

  return errors.length ? { ok: false, errors } : { ok: true, value: { score, missingCount, cueAssistedCount } };
}

/** اعتبارسنجی پاسخ یک قلم (فاز ۲): غایب ≠ غلط. */
export function validateMocaItemResponse(
  maxScore: number,
  response: { score: number | null; missing: boolean; cueAssisted?: boolean },
): MocaValidation<{ score: number | null; missing: boolean; cueAssisted: boolean }> {
  const errors: string[] = [];
  if (!isInt(maxScore) || maxScore < 0) errors.push("سقف نمره‌ی قلم نامعتبر است.");
  if (response.missing) {
    if (response.score !== null) errors.push("قلم غایب (missing) نباید نمره داشته باشد.");
  } else if (!isInt(response.score) || response.score < 0 || response.score > maxScore) {
    errors.push(`نمره‌ی قلم باید عدد صحیح بین ۰ تا ${maxScore} باشد.`);
  }
  return errors.length
    ? { ok: false, errors }
    : { ok: true, value: { score: response.score, missing: response.missing, cueAssisted: response.cueAssisted === true } };
}

/** ثبت فوری: تلاش‌های یادگیری جداگانه و بدون نمره ذخیره می‌شوند. */
export function validateMocaRegistrationInput(input: MocaRegistrationInput): MocaValidation<MocaRegistrationInput> {
  const errors: string[] = [];
  if (!input || !Array.isArray(input.trials) || input.trials.length < 1 || input.trials.length > 5) {
    return { ok: false, errors: ["تلاش‌های ثبت فوری باید بین ۱ تا ۵ تلاش باشد."] };
  }
  const trials = input.trials.map((trial, trialIndex) => {
    if (!Array.isArray(trial) || trial.length > 20) {
      errors.push(`تلاش ${trialIndex + 1} ساختار نامعتبر دارد.`);
      return [];
    }
    return trial.map((word) => {
      if (typeof word !== "string") {
        errors.push(`واژه‌های تلاش ${trialIndex + 1} باید متن باشند.`);
        return "";
      }
      if (word.length > 120) errors.push(`واژه‌های تلاش ${trialIndex + 1} بیش از حد طولانی‌اند.`);
      return word;
    });
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: { trials } };
}

/** اصلاح تحصیلات طبق قواعد نسخه؛ بدون اطلاعات تحصیل، اصلاحی اعمال نمی‌شود. */
export function mocaEducationAdjustment(educationYears: number | null, config: MocaScoringConfig): number {
  const edu = config.educationCorrection;
  if (!edu.enabled || educationYears === null || !Number.isInteger(educationYears)) return 0;
  return educationYears <= edu.maxEducationYears ? edu.points : 0;
}

export type MocaDomainResult = {
  domain: MocaScoredDomainKey;
  administered: boolean;
  status: "COMPLETE" | "INCOMPLETE";
  score: number | null;
  maxScore: number;
  missingCount: number;
  cueAssistedCount: number;
};

export type MocaComputedResult = {
  domains: MocaDomainResult[];
  rawTotalScore: number | null;
  educationAdjustment: number;
  adjustedTotalScore: number | null;
  totalMaxScore: number;
  completionStatus: "COMPLETE" | "INCOMPLETE";
};

export function computeMocaResult(input: {
  domains: Partial<Record<MocaScoredDomainKey, MocaDomainResponse>>;
  educationYears: number | null;
  config: MocaScoringConfig;
}): MocaValidation<MocaComputedResult> {
  const configCheck = validateMocaScoringConfig(input.config);
  if (!configCheck.ok) return configCheck;
  const config = configCheck.value;
  const errors: string[] = [];

  if (
    input.educationYears !== null &&
    (!Number.isInteger(input.educationYears) || input.educationYears < 0 || input.educationYears > 40)
  ) {
    errors.push("سال‌های تحصیلات باید عدد صحیح بین ۰ تا ۴۰ یا نامشخص باشد.");
  }

  const domains: MocaDomainResult[] = [];
  for (const spec of MOCHA_SCORED_DOMAINS) {
    const maxScore = config.domainMaxScores[spec.key];
    const response = input.domains?.[spec.key];
    if (!response) {
      domains.push({
        domain: spec.key,
        administered: false,
        status: "INCOMPLETE",
        score: null,
        maxScore,
        missingCount: 0,
        cueAssistedCount: 0,
      });
      continue;
    }
    const validated = validateMocaDomainResponse(spec.key, response, config);
    if (!validated.ok) {
      errors.push(...validated.errors);
      continue;
    }
    domains.push({
      domain: spec.key,
      administered: true,
      status: validated.value.score === null ? "INCOMPLETE" : "COMPLETE",
      score: validated.value.score,
      maxScore,
      missingCount: validated.value.missingCount,
      cueAssistedCount: validated.value.cueAssistedCount,
    });
  }
  if (errors.length) return { ok: false, errors };

  const complete = domains.every((domain) => domain.status === "COMPLETE");
  const rawTotalScore = complete
    ? domains.reduce((sum, domain) => sum + (domain.score ?? 0), 0)
    : null;
  const educationAdjustment =
    complete ? mocaEducationAdjustment(input.educationYears, config) : 0;
  const adjustedTotalScore =
    rawTotalScore === null ? null : Math.min(MOCHA_TOTAL_MAX_SCORE, rawTotalScore + educationAdjustment);

  return {
    ok: true,
    value: {
      domains,
      rawTotalScore,
      educationAdjustment,
      adjustedTotalScore,
      totalMaxScore: MOCHA_TOTAL_MAX_SCORE,
      completionStatus: complete ? "COMPLETE" : "INCOMPLETE",
    },
  };
}
