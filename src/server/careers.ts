"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { normalizeIranMobile, toEnglishDigits } from "@/lib/validation";
import {
  AUDIO_ACCEPT_MAX_SECONDS,
  AUDIO_ACCEPT_MIN_SECONDS,
  AUDIO_MAX_MB,
  EDUCATION_LEVELS,
  LANGUAGE_LEVELS,
  LANGUAGE_OPTIONS,
  isEducationLevel,
  isLanguageLevel,
  isLanguageOption,
} from "@/lib/applicant";
import { isPositionAccepting } from "@/lib/careers/status";
import { GRADUATION_STATUSES } from "@/lib/careers/types";
import { isQuestionVisible, allQuestions, validateAnswers } from "@/lib/careers/validation";
import { loadPublishedVersion } from "@/lib/careers/forms.server";
import { formatJalali } from "@/lib/jalali";
import { publicStatusFor } from "@/lib/careers/status";
import { careerAudit,
  clientIpHash,
  consumeRateLimit,
  newReference,
  newTrackingCode,
  parseAnswersJson,
  safeCareersNext,
  textHash,
} from "@/lib/careers/server";
import { recomputeAssessment } from "@/lib/careers/assessments.server";
import { runApplicationPipeline } from "@/lib/careers/ai.server";
import { enqueueCareerNotification } from "@/lib/careers/notifications.server";
import { deleteUpload, saveApplicantAudio, saveUpload } from "@/lib/uploads";
import type { CareerAnswers, CareerFormDefinition } from "@/lib/careers/types";

// ───────────────────────────── انواع خروجی ─────────────────────────────

export type CareerProfileState = {
  ok?: boolean;
  error?: string;
  redirectTo?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

export type CareerSubmitState = {
  ok?: boolean;
  error?: string;
  code?: "AUTH" | "VERIFY" | "PROFILE" | "DUPLICATE" | "CLOSED" | "RATE" | "VALIDATION" | "SERVER";
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
  trackingCode?: string;
  reference?: string;
  duplicateTrackingCode?: string | null;
};

export type SimpleActionState = { ok?: boolean; error?: string; message?: string };

export type TrackState = {
  ok?: boolean;
  error?: string;
  result?: {
    trackingCode: string;
    positionTitle: string;
    statusLabel: string;
    statusDescription: string;
    statusTone: string;
    submittedAt: string;
    updatedAt: string;
  };
};

/** وضعیت‌های تحصیلی پروفایل همکاری */
const MAX_SHORT = 120;
const MAX_TEXT = 1500;
const MAX_URL = 300;
const URL_RE = /^https?:\/\/[^\s<>"']+$/i;

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function isHttpUrl(value: string): boolean {
  return value.length <= MAX_URL && URL_RE.test(value);
}

// ───────────────────────────── پروفایل همکاری ─────────────────────────────

/** ذخیره‌ی پروفایل همکاری کاربر واردشده؛ در صورت موفقیت به next امن بازمی‌گردد. */
export async function saveCareerProfile(prev: CareerProfileState, form: FormData): Promise<CareerProfileState> {
  const user = await getCurrentUser();
  const nextParam = safeCareersNext(form.get("next"), "");
  if (!user) {
    return { error: "برای تکمیل پروفایل ابتدا وارد حساب خود شوید.", redirectTo: `/login?next=${encodeURIComponent(nextParam || "/careers/profile")}` };
  }

  const values: Record<string, string> = {};
  for (const key of [
    "fullName", "email", "province", "city", "educationLevel", "fieldOfStudy", "university", "graduationStatus",
    "workHistory", "researchHistory", "teachingHistory", "primaryLanguage", "primaryLanguageLevel", "skills",
    "availabilityHours", "cooperationType", "startDate", "expectedCompensation", "resumeText", "portfolioUrl",
    "websiteUrl", "linkedinUrl", "referralSource", "otherLanguages",
  ]) {
    values[key] = clampText(str(form, key), 3000);
  }
  const computerSkills = Array.from(new Set(form.getAll("computerSkills").filter((v): v is string => typeof v === "string").map((v) => v.trim()).filter(Boolean))).slice(0, 20);
  values.computerSkillsCsv = computerSkills.join(",");

  const errors: Record<string, string> = {};
  const fullName = values.fullName;
  if (fullName.length < 3 || fullName.length > 80) errors.fullName = "نام و نام خانوادگی را کامل وارد کنید (۳ تا ۸۰ نویسه).";
  const email = values.email;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "ایمیل معتبر نیست.";
  if (email.length > 160) errors.email = "ایمیل حداکثر ۱۶۰ نویسه است.";
  if (values.province.length < 2 || values.province.length > 60) errors.province = "استان محل سکونت را بنویسید.";
  if (values.city.length < 2 || values.city.length > 60) errors.city = "شهر محل سکونت را بنویسید.";
  if (!isEducationLevel(values.educationLevel)) errors.educationLevel = "سطح تحصیلات را از فهرست انتخاب کنید.";
  if (values.fieldOfStudy.length < 2 || values.fieldOfStudy.length > 100) errors.fieldOfStudy = "رشته‌ی تحصیلی را بنویسید.";
  if (values.university.length > 120) errors.university = "نام دانشگاه/مؤسسه حداکثر ۱۲۰ نویسه است.";
  if (!(GRADUATION_STATUSES as readonly string[]).includes(values.graduationStatus)) errors.graduationStatus = "وضعیت تحصیلی را انتخاب کنید.";
  if (values.workHistory.length > MAX_TEXT) errors.workHistory = "سابقه‌ی کاری حداکثر ۱۵۰۰ نویسه است.";
  if (values.researchHistory.length > MAX_TEXT) errors.researchHistory = "سابقه‌ی پژوهشی حداکثر ۱۵۰۰ نویسه است.";
  if (values.teachingHistory.length > MAX_TEXT) errors.teachingHistory = "سابقه‌ی تدریس حداکثر ۱۵۰۰ نویسه است.";

  const primaryLanguage = values.primaryLanguage;
  const primaryLanguageLevel = values.primaryLanguageLevel;
  if (primaryLanguage || primaryLanguageLevel) {
    if (!isLanguageOption(primaryLanguage)) errors.primaryLanguage = "زبان را از فهرست انتخاب کنید.";
    if (!isLanguageLevel(primaryLanguageLevel)) errors.primaryLanguageLevel = "سطح تسلط زبان را انتخاب کنید.";
  }

  const skillList = values.skills.split(/[،,;\n]/).map((s) => s.trim()).filter(Boolean);
  if (skillList.length > 20 || skillList.some((s) => s.length > 60)) errors.skills = "حداکثر ۲۰ مهارت (هر کدام تا ۶۰ نویسه) بنویسید.";
  if (values.availabilityHours.length < 2 || values.availabilityHours.length > 200) errors.availabilityHours = "ساعات در دسترس بودن را وارد کنید (۲ تا ۲۰۰ نویسه).";
  if (values.cooperationType.length < 2 || values.cooperationType.length > 80) errors.cooperationType = "مدل همکاری مورد نظر را انتخاب یا وارد کنید.";
  if (values.startDate.length > 80) errors.startDate = "زمان شروع حداکثر ۸۰ نویسه است.";
  if (values.expectedCompensation.length > 120) errors.expectedCompensation = "حقوق مورد انتظار حداکثر ۱۲۰ نویسه است.";
  if (values.resumeText.length > 3000) errors.resumeText = "خلاصه‌ی رزومه حداکثر ۳۰۰۰ نویسه است.";
  for (const key of ["portfolioUrl", "websiteUrl", "linkedinUrl"] as const) {
    if (values[key] && !isHttpUrl(values[key])) errors[key] = "نشانی باید با http:// یا https:// شروع شود (حداکثر ۳۰۰ نویسه).";
  }
  if (values.referralSource.length > 120) errors.referralSource = "نحوه‌ی آشنایی حداکثر ۱۲۰ نویسه است.";
  if (values.otherLanguages.length > 200) errors.otherLanguages = "زبان‌های دیگر حداکثر ۲۰۰ نویسه است.";

  if (Object.keys(errors).length) return { error: "لطفاً خطاهای مشخص‌شده را برطرف کنید.", fieldErrors: errors, values };

  const languages = primaryLanguage ? [{ language: primaryLanguage, level: primaryLanguageLevel }] : [];
  const data = {
    fullName,
    email: email || null,
    province: values.province,
    city: values.city,
    educationLevel: values.educationLevel,
    fieldOfStudy: values.fieldOfStudy,
    university: values.university,
    graduationStatus: values.graduationStatus,
    workHistory: values.workHistory,
    researchHistory: values.researchHistory,
    teachingHistory: values.teachingHistory,
    languagesJson: JSON.stringify(languages),
    skillsJson: JSON.stringify(skillList),
    computerSkillsJson: JSON.stringify(computerSkills),
    availabilityHours: values.availabilityHours,
    cooperationType: values.cooperationType,
    startDate: values.startDate || null,
    expectedCompensation: values.expectedCompensation || null,
    resumeText: values.resumeText,
    portfolioUrl: values.portfolioUrl || null,
    websiteUrl: values.websiteUrl || null,
    linkedinUrl: values.linkedinUrl || null,
    referralSource: values.referralSource || null,
    extraJson: JSON.stringify({ otherLanguages: values.otherLanguages }),
    completedAt: new Date(),
  };

  try {
    await db.careerProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  } catch (error) {
    console.error("saveCareerProfile failed", error);
    return { error: "ذخیره‌ی پروفایل انجام نشد. لطفاً دوباره تلاش کنید.", values };
  }
  await careerAudit({ actorId: user.id, actorRole: user.role, action: "profile.save", entityType: "CareerProfile", entityId: user.id });
  revalidatePath("/careers/profile");
  revalidatePath("/careers/my");
  if (nextParam) redirect(nextParam);
  return { ok: true, values };
}

// ───────────────────────────── ذخیره‌ی پیش‌نویس ─────────────────────────────

export type DraftSaveInput = {
  scopeKey: string;
  answers: CareerAnswers;
  currentStep?: number;
};

/** ذخیره‌ی خودکار پیش‌نویس فرم برای کاربر واردشده (فقط صاحب پیش‌نویس به آن دسترسی دارد). */
export async function saveCareerDraft(input: DraftSaveInput): Promise<{ ok: boolean; error?: string; updatedAt?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "برای ذخیره‌ی پیش‌نویس باید وارد شوید." };
  const scope = typeof input?.scopeKey === "string" ? input.scopeKey.trim().slice(0, 120) : "";
  if (!scope) return { ok: false, error: "شناسه‌ی فرم نامعتبر است." };
  const answers = input && typeof input.answers === "object" && input.answers && !Array.isArray(input.answers) ? input.answers : {};
  const answersJson = JSON.stringify(answers);
  if (answersJson.length > 200_000) return { ok: false, error: "حجم پاسخ‌ها بیش از حد مجاز است." };
  const step = Number.isInteger(input.currentStep) && (input.currentStep as number) >= 0 ? Math.min(999, input.currentStep as number) : 0;

  const allowed = await consumeRateLimit("draft:user", user.id, 240, 10 * 60_000);
  if (!allowed) return { ok: false, error: "ذخیره‌ی خودکار موقتاً محدود شد؛ کمی بعد دوباره تلاش کنید." };

  let formId: string | null = null;
  let positionId: string | null = null;
  if (scope.startsWith("pos:")) {
    const position = await db.careerPosition.findUnique({ where: { slug: scope.slice(4) }, select: { id: true, formId: true } });
    if (!position) return { ok: false, error: "موقعیت پیدا نشد." };
    formId = position.formId;
    positionId = position.id;
  } else if (scope.startsWith("form:")) {
    const form = await db.careerForm.findUnique({ where: { key: scope.slice(5) }, select: { id: true } });
    if (!form) return { ok: false, error: "فرم پیدا نشد." };
    formId = form.id;
  } else {
    return { ok: false, error: "شناسه‌ی فرم نامعتبر است." };
  }

  try {
    const saved = await db.careerDraft.upsert({
      where: { scopeKey: `${user.id}:${scope}` },
      create: { userId: user.id, formId, positionId, scopeKey: `${user.id}:${scope}`, answersJson, currentStep: step },
      update: { answersJson, currentStep: step, positionId },
      select: { updatedAt: true },
    });
    return { ok: true, updatedAt: saved.updatedAt.toISOString() };
  } catch (error) {
    console.error("saveCareerDraft failed", error);
    return { ok: false, error: "ذخیره‌ی پیش‌نویس انجام نشد." };
  }
}

// ───────────────────────────── ثبت درخواست ─────────────────────────────

function buildLegacyColumns(input: {
  formKey: string;
  answers: CareerAnswers;
  profile: { fullName: string; educationLevel: string; workHistory: string; availabilityHours: string; languagesJson: string };
  phone: string;
}) {
  const { formKey, answers, profile, phone } = input;
  let language = "";
  let languageLevel = "";
  try {
    const parsed: unknown = JSON.parse(profile.languagesJson);
    if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object") {
      const first = parsed[0] as { language?: unknown; level?: unknown };
      if (typeof first.language === "string") language = first.language;
      if (typeof first.level === "string") languageLevel = first.level;
    }
  } catch {
    // بدون زبان
  }
  const base = {
    fullName: profile.fullName.slice(0, 80),
    age: 0,
    education: profile.educationLevel,
    workHistory: profile.workHistory.slice(0, MAX_TEXT),
    phone,
    availability: profile.availabilityHours.slice(0, 200),
    language,
    languageLevel,
  };
  if (formKey !== "support") {
    return { ...base, behavioral: "{}", situational: "{}", skills: "{}", task30: "", task32: "", conditions: "{}" };
  }
  const behavioral: Record<string, number> = {};
  for (let i = 1; i <= 20; i++) {
    const v = answers[`q${i}`];
    if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5) behavioral[String(i)] = v;
  }
  const situational: Record<string, string> = {};
  for (let i = 21; i <= 28; i++) {
    const v = answers[`s${i}`];
    if (typeof v === "string") situational[String(i)] = v;
  }
  const skills = answers.q29 && typeof answers.q29 === "object" && !Array.isArray(answers.q29) ? answers.q29 : {};
  const conditions: Record<string, string> = {};
  for (const n of [33, 34, 35, 36, 37, 38]) {
    const v = answers[`c${n}`];
    if (typeof v === "string") conditions[String(n)] = v;
  }
  return {
    ...base,
    behavioral: JSON.stringify(behavioral),
    situational: JSON.stringify(situational),
    skills: JSON.stringify(skills),
    task30: typeof answers.task30 === "string" ? answers.task30.slice(0, 2000) : "",
    task32: typeof answers.task32 === "string" ? answers.task32.slice(0, 2000) : "",
    conditions: JSON.stringify(conditions),
  };
}

/**
 * ثبت نهایی درخواست همکاری.
 * کنترل‌ها همه سمت سرور: احراز هویت، موبایل تأییدشده، پروفایل کامل، وضعیت موقعیت،
 * اعتبارسنجی پاسخ‌ها، رضایت‌ها، محدودسازی نرخ، جلوگیری از درخواست فعال تکراری.
 * خروجی فقط کد پیگیری است؛ هیچ امتیاز، تحلیل یا داده‌ی داخلی برنمی‌گردد.
 */
export async function submitCareerApplication(_prev: CareerSubmitState, form: FormData): Promise<CareerSubmitState> {
  // تله‌ی ربات‌ها
  if (str(form, "website")) return { ok: true, trackingCode: "MM-RECEIVED", reference: "MM-RECEIVED" };

  const slug = str(form, "positionSlug");
  const backTo = `/careers/apply/${encodeURIComponent(slug)}`;
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: "نشست شما معتبر نیست. لطفاً وارد حساب خود شوید؛ پاسخ‌هایتان در همین صفحه باقی می‌ماند.",
      code: "AUTH",
      redirectTo: `/login?next=${encodeURIComponent(safeCareersNext(backTo, "/careers"))}`,
    };
  }
  if (!user.phone || !user.phoneVerifiedAt) {
    return {
      error: "برای ثبت درخواست، شماره موبایل شما باید تأیید شده باشد.",
      code: "VERIFY",
      redirectTo: `/careers/verify?next=${encodeURIComponent(safeCareersNext(backTo, "/careers"))}`,
    };
  }
  const profile = await db.careerProfile.findUnique({ where: { userId: user.id } });
  if (!profile || !profile.completedAt) {
    return {
      error: "برای ثبت درخواست ابتدا پروفایل همکاری خود را تکمیل کنید.",
      code: "PROFILE",
      redirectTo: `/careers/profile?next=${encodeURIComponent(safeCareersNext(backTo, "/careers"))}`,
    };
  }

  const position = await db.careerPosition.findUnique({
    where: { slug },
    include: { category: { select: { title: true, slug: true } }, form: { select: { id: true, key: true, title: true } } },
  });
  if (!position) return { error: "موقعیت انتخاب‌شده پیدا نشد.", code: "CLOSED" };
  if (!isPositionAccepting(position)) {
    return { error: "این موقعیت در حال حاضر پذیرش درخواست ندارد. می‌توانید موقعیت‌های فعال دیگر را ببینید.", code: "CLOSED" };
  }

  const version = await loadPublishedVersion(position.form.id);
  if (!version) return { error: "فرم این موقعیت هنوز منتشر نشده است.", code: "SERVER" };

  const answers = parseAnswersJson(form.get("answers"));
  const validation = validateAnswers(version.definition, answers);
  if (!validation.ok) {
    return { error: "لطفاً خطاهای مشخص‌شده در فرم را برطرف کنید.", code: "VALIDATION", fieldErrors: validation.errors };
  }
  const cleaned = validation.cleaned;

  const fieldErrors: Record<string, string> = {};
  if (str(form, "consentApplication") !== "yes") fieldErrors.consentApplication = "برای ارسال، رضایت پردازش درخواست را تأیید کنید.";
  if (str(form, "consentAI") !== "yes") fieldErrors.consentAI = "برای بررسی پاسخ‌های تشریحی، رضایت تحلیل هوشمند با بازبینی انسانی لازم است.";
  if (position.status === "TALENT_BANK" && str(form, "consentTalentPool") !== "yes") {
    fieldErrors.consentTalentPool = "این موقعیت در حال حاضر فقط برای بانک استعدادها پذیرش دارد؛ رضایت جداگانه‌ی بانک استعدادها لازم است.";
  }
  if (Object.keys(fieldErrors).length) return { error: "لطفاً موارد تأییدشده را کامل کنید.", code: "VALIDATION", fieldErrors };

  // محدودسازی نرخ: هر کاربر و هر IP
  const ipHash = await clientIpHash();
  const userOk = await consumeRateLimit("submit:user", user.id, 6, 60 * 60_000);
  if (!userOk) return { error: "تعداد تلاش‌های ارسال شما در این ساعت زیاد است؛ کمی بعد دوباره تلاش کنید.", code: "RATE" };
  const ipOk = await consumeRateLimit("submit:ip", ipHash, 20, 60 * 60_000);
  if (!ipOk) return { error: "تعداد ارسال‌ها از این دستگاه زیاد است؛ لطفاً بعداً دوباره تلاش کنید.", code: "RATE" };

  // جلوگیری از درخواست فعال تکراری در همان موقعیت برای همان کاربر
  const activeSlot = `${user.id}:${position.id}`;
  const existing = await db.jobApplication.findUnique({ where: { activeSlot }, select: { trackingCode: true, reference: true } });
  if (existing) {
    return {
      error: "شما یک درخواست فعال برای این موقعیت دارید. از پرتال همکاری وضعیت آن را پیگیری کنید.",
      code: "DUPLICATE",
      duplicateTrackingCode: existing.trackingCode ?? existing.reference,
    };
  }

  const uploadIds: string[] = [];
  let audioUploadId: string | null = null;
  let audioDuration: number | null = null;

  // فایل صوتی اختیاری
  const audioQuestion = allQuestions(version.definition).find((q) => q.active !== false && q.type === "AUDIO" && isQuestionVisible(q, cleaned));
  const audioFile = form.get("audio");
  const hasAudio = Boolean(audioQuestion && audioFile && typeof audioFile !== "string" && audioFile.size > 0);
  if (hasAudio) {
    const key = audioQuestion!.key;
    if (str(form, "consentAudio") !== "yes") {
      return { error: "برای بارگذاری فایل صوتی، رضایت تحلیل تکمیلی صوت را تأیید کنید.", code: "VALIDATION", fieldErrors: { [key]: "رضایت تحلیل تکمیلی صوت لازم است." } };
    }
    const duration = Number(toEnglishDigits(str(form, "audioDuration")));
    if (!Number.isFinite(duration) || duration < AUDIO_ACCEPT_MIN_SECONDS || duration > AUDIO_ACCEPT_MAX_SECONDS) {
      return {
        error: "مدت فایل صوتی معرفی باید بین ۶۰ تا ۹۰ ثانیه باشد.",
        code: "VALIDATION",
        fieldErrors: { [key]: "مدت فایل صوتی باید بین ۶۰ تا ۹۰ ثانیه باشد." },
      };
    }
    audioDuration = Math.round(duration);
    try {
      const savedAudio = await saveApplicantAudio({ file: audioFile as File, maxMb: AUDIO_MAX_MB });
      if ("error" in savedAudio) {
        const msg = String(savedAudio.error ?? "ذخیره‌ی فایل صوتی ناموفق بود.");
        return { error: msg, code: "VALIDATION", fieldErrors: { [key]: msg } };
      }
      audioUploadId = savedAudio.upload.id;
      uploadIds.push(audioUploadId);
    } catch (error) {
      console.error("careers audio save failed", error);
      return { error: "ذخیره‌ی فایل صوتی انجام نشد. لطفاً دوباره تلاش کنید.", code: "SERVER" };
    }
  }

  // فایل‌های مدرک/نمونه‌کار (اختیاری)
  const pendingAttachments: { uploadId: string; kind: string; label: string }[] = [];
  for (const section of version.definition.sections) {
    for (const q of section.questions) {
      if (q.active === false || q.type !== "FILE" || !isQuestionVisible(q, cleaned)) continue;
      const file = form.get(`file_${q.key}`);
      if (!file || typeof file === "string" || file.size === 0) {
        if (q.required) return { error: "بارگذاری فایل الزامی است.", code: "VALIDATION", fieldErrors: { [q.key]: "بارگذاری فایل الزامی است." } };
        continue;
      }
      const saved = await saveUpload({ ownerId: user.id, kind: "CAREER_DOCUMENT", file, allowPdf: true, maxMb: 5, scopeId: q.key });
      if ("error" in saved) {
        const msg = String(saved.error ?? "ذخیره‌ی فایل ناموفق بود.");
        return { error: msg, code: "VALIDATION", fieldErrors: { [q.key]: msg } };
      }
      uploadIds.push(saved.upload.id);
      pendingAttachments.push({ uploadId: saved.upload.id, kind: q.attachmentKind ?? "RESUME", label: q.text.slice(0, 90) });
    }
  }

  const aiQuestions = allQuestions(version.definition).filter(
    (q) => q.active !== false && q.aiAnalysis && ["TEXT", "TEXTAREA"].includes(q.type) && typeof cleaned[q.key] === "string" && String(cleaned[q.key]).trim().length > 0 && isQuestionVisible(q, cleaned),
  );
  const initialStatus = aiQuestions.length > 0 ? "AWAITING_ANALYSIS" : "AWAITING_REVIEW";

  const legacy = buildLegacyColumns({ formKey: position.form.key, answers: cleaned, profile, phone: user.phone });
  let appId: string | null = null;
  let application: { id: string; reference: string; trackingCode: string | null } | null = null;
  try {
    for (let attempt = 0; attempt < 4 && !application; attempt++) {
      const trackingCode = newTrackingCode();
      const reference = newReference();
      try {
        application = await db.jobApplication.create({
          data: {
            ...legacy,
            reference,
            trackingCode,
            source: "CAREERS",
            status: initialStatus,
            userId: user.id,
            positionId: position.id,
            formVersionId: version.id,
            profileId: profile.id,
            activeSlot,
            audioUploadId,
            audioDuration,
            ipHash,
          },
          select: { id: true, reference: true, trackingCode: true },
        });
      } catch (error) {
        const code = (error as { code?: string; meta?: { target?: string[] | string } })?.code;
        const target = String((error as { meta?: { target?: unknown } })?.meta?.target ?? "");
        if (code === "P2002" && (target.includes("activeSlot") || target.includes("active_slot"))) {
          const dup = await db.jobApplication.findUnique({ where: { activeSlot }, select: { trackingCode: true, reference: true } });
          return {
            error: "شما یک درخواست فعال برای این موقعیت دارید. از پرتال همکاری وضعیت آن را پیگیری کنید.",
            code: "DUPLICATE",
            duplicateTrackingCode: dup?.trackingCode ?? dup?.reference ?? null,
          };
        }
        if (code === "P2002" && attempt < 3) continue; // برخورد تصادفی کد پیگیری/مرجع
        throw error;
      }
    }
    if (!application) throw new Error("application create failed");
    appId = application.id;

    // پاسخ‌های ساختاریافته
    const answerRows = Object.entries(cleaned).map(([questionKey, value]) => ({
      applicationId: appId as string,
      questionKey,
      valueJson: JSON.stringify(value),
    }));
    if (audioUploadId) answerRows.push({ applicationId: appId, questionKey: audioQuestion!.key, valueJson: JSON.stringify({ uploaded: true, duration: audioDuration }) });
    if (answerRows.length) await db.careerAnswer.createMany({ data: answerRows });

    // رضایت‌نامه‌ها با نسخه و هش متن
    const def: CareerFormDefinition = version.definition;
    const consentRows: { applicationId: string; userId: string; type: string; granted: boolean; textVersion: string; textHash: string | null; ipHash: string }[] = [
      {
        applicationId: appId,
        userId: user.id,
        type: "APPLICATION_PROCESSING",
        granted: true,
        textVersion: "v1",
        textHash: def.applicationConsentText ? textHash(def.applicationConsentText) : null,
        ipHash,
      },
      { applicationId: appId, userId: user.id, type: "AI_ANALYSIS", granted: true, textVersion: "v1", textHash: def.aiConsentText ? textHash(def.aiConsentText) : null, ipHash },
    ];
    if (hasAudio) {
      consentRows.push({ applicationId: appId, userId: user.id, type: "AUDIO_STT", granted: true, textVersion: "v1", textHash: def.audioConsentText ? textHash(def.audioConsentText) : null, ipHash });
    }
    if (str(form, "consentTalentPool") === "yes") {
      consentRows.push({ applicationId: appId, userId: user.id, type: "TALENT_POOL", granted: true, textVersion: "v1", textHash: def.talentPoolConsentText ? textHash(def.talentPoolConsentText) : null, ipHash });
    }
    await db.careerConsent.createMany({ data: consentRows });

    // تاریخچه‌ی وضعیت
    await db.careerStatusHistory.create({
      data: {
        applicationId: appId,
        fromStatus: null,
        toStatus: initialStatus,
        changedById: user.id,
        changedByName: "متقاضی",
        note: "درخواست توسط متقاضی ثبت شد.",
        visibleToApplicant: true,
      },
    });

    // ردیف‌های تحلیل هوشمند (در صف؛ آنالیز خارج از مسیر پاسخ کاربر اجرا می‌شود)
    const analysisRows = aiQuestions.map((q) => ({
      applicationId: appId as string,
      questionKey: q.key,
      kind: "OPEN_ANSWER",
      status: "PENDING",
      criteriaJson: JSON.stringify(q.aiCriteria ?? []),
    }));
    if (hasAudio) {
      analysisRows.push({
        applicationId: appId,
        questionKey: audioQuestion!.key,
        kind: "AUDIO_SUPPLEMENTARY",
        status: "PENDING",
        criteriaJson: JSON.stringify([]),
      });
    }
    if (analysisRows.length) await db.careerAIAnalysis.createMany({ data: analysisRows });

    // پیوست‌های مدرک/نمونه‌کار
    for (const att of pendingAttachments) {
      await db.careerAttachment.create({ data: { applicationId: appId, userId: user.id, uploadId: att.uploadId, kind: att.kind, label: att.label } });
    }

    // حذف پیش‌نویس‌های این موقعیت/فرم پس از ثبت موفق
    await db.careerDraft.deleteMany({
      where: { userId: user.id, scopeKey: { in: [`${user.id}:pos:${position.slug}`, `${user.id}:form:${position.form.key}`] } },
    });
  } catch (error) {
    console.error("careers submit failed", error);
    if (appId) await db.jobApplication.delete({ where: { id: appId } }).catch(() => {});
    for (const id of uploadIds) await deleteUpload(id).catch(() => {});
    return { error: "ثبت درخواست انجام نشد. پاسخ‌های شما حفظ شده است؛ لطفاً دوباره تلاش کنید.", code: "SERVER" };
  }

  // ارزیابی اولیه (قاعده‌محور) و صف اعلان‌ها؛ خطا مانع موفقیت ثبت نیست
  await recomputeAssessment(appId).catch((error) => console.error("initial assessment failed", error));
  await careerAudit({ actorId: user.id, actorRole: user.role, action: "application.submit", entityType: "JobApplication", entityId: appId, applicationId: appId, meta: { positionId: position.id, formVersionId: version.id, source: "CAREERS" } });
  const payloadBase = { name: profile.fullName, positionTitle: position.title, trackingCode: application!.trackingCode ?? undefined };
  await enqueueCareerNotification({ applicationId: appId, userId: user.id, templateKey: "SUBMISSION_RECEIVED", dedupeKey: `submission:${appId}:applicant`, recipientPhone: user.phone, payload: { ...payloadBase, link: "/careers/my" } });
  await enqueueCareerNotification({ applicationId: appId, templateKey: "ADMIN_NEW_APPLICATION", dedupeKey: `submission:${appId}:admin`, recipientPhone: process.env.CAREERS_ADMIN_PHONE ?? null, payload: { ...payloadBase, link: `/admin/careers/applications/${appId}` } });

  // تحلیل هوشمند ناهمگام (بدون بلاک‌کردن پاسخ)
  if (analysisRowsCount(aiQuestions.length, hasAudio) > 0) {
    try {
      after(async () => {
        await runApplicationPipeline(appId as string);
      });
    } catch {
      void runApplicationPipeline(appId);
    }
  }

  revalidatePath("/careers/my");
  return { ok: true, trackingCode: application!.trackingCode ?? application!.reference, reference: application!.reference };
}

function analysisRowsCount(aiCount: number, hasAudio: boolean): number {
  return aiCount + (hasAudio ? 1 : 0);
}

// ───────────────────────────── اکشن‌های پرتال متقاضی ─────────────────────────────

export async function withdrawCareerApplication(_prev: SimpleActionState, form: FormData): Promise<SimpleActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "ابتدا وارد حساب خود شوید." };
  const id = str(form, "applicationId");
  const app = await db.jobApplication.findFirst({ where: { id, userId: user.id }, select: { id: true, status: true } });
  if (!app) return { error: "درخواست پیدا نشد." };
  if (["APPLICANT_WITHDRAWN", "ACCEPTED", "REJECTED", "ARCHIVED", "TALENT_BANK"].includes(app.status)) {
    return { error: "این درخواست در وضعیتی نیست که قابل انصراف باشد." };
  }
  try {
    await db.$transaction([
      db.jobApplication.update({ where: { id: app.id }, data: { status: "APPLICANT_WITHDRAWN", activeSlot: null } }),
      db.careerStatusHistory.create({
        data: {
          applicationId: app.id,
          fromStatus: app.status,
          toStatus: "APPLICANT_WITHDRAWN",
          changedById: user.id,
          changedByName: "متقاضی",
          note: "انصراف متقاضی از ادامه‌ی بررسی درخواست.",
          visibleToApplicant: true,
        },
      }),
    ]);
  } catch (error) {
    console.error("withdrawCareerApplication failed", error);
    return { error: "ثبت انصراف انجام نشد. لطفاً دوباره تلاش کنید." };
  }
  await careerAudit({ actorId: user.id, actorRole: user.role, action: "application.withdraw", entityType: "JobApplication", entityId: app.id, applicationId: app.id });
  revalidatePath("/careers/my");
  return { ok: true, message: "انصراف شما ثبت شد." };
}

export async function createCareerDataRequest(_prev: SimpleActionState, form: FormData): Promise<SimpleActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "ابتدا وارد حساب خود شوید." };
  const type = str(form, "type");
  if (!["CORRECTION", "DELETION"].includes(type)) return { error: "نوع درخواست معتبر نیست." };
  const details = clampText(str(form, "details"), 1200);
  if (details.length < 10) return { error: "توضیح درخواست را بنویسید (حداقل ۱۰ نویسه)." };
  const applicationId = str(form, "applicationId") || null;
  if (applicationId) {
    const owns = await db.jobApplication.findFirst({ where: { id: applicationId, userId: user.id }, select: { id: true } });
    if (!owns) return { error: "درخواست پیدا نشد." };
  }
  try {
    const req = await db.careerDataRequest.create({ data: { userId: user.id, applicationId, type, details, status: "PENDING" } });
    await enqueueCareerNotification({
      applicationId,
      userId: user.id,
      templateKey: "DATA_REQUEST",
      dedupeKey: `data-request:${req.id}`,
      recipientPhone: user.phone,
      payload: { name: user.firstName ?? "", dataRequestType: type },
    });
    await careerAudit({ actorId: user.id, actorRole: user.role, action: "data-request.create", entityType: "CareerDataRequest", entityId: req.id, applicationId, meta: { type } });
  } catch (error) {
    console.error("createCareerDataRequest failed", error);
    return { error: "ثبت درخواست انجام نشد." };
  }
  revalidatePath("/careers/my");
  return { ok: true, message: "درخواست شما ثبت شد و توسط تیم بررسی می‌شود." };
}

/** ثبت رضایت جداگانه‌ی بانک استعدادها برای یک درخواست متعلق به خود کاربر */
export async function grantTalentPoolConsent(_prev: SimpleActionState, form: FormData): Promise<SimpleActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "ابتدا وارد حساب خود شوید." };
  const applicationId = str(form, "applicationId");
  const app = await db.jobApplication.findFirst({ where: { id: applicationId, userId: user.id }, select: { id: true, formVersionId: true } });
  if (!app) return { error: "درخواست پیدا نشد." };
  const existing = await db.careerConsent.findFirst({ where: { applicationId: app.id, type: "TALENT_POOL", userId: user.id, granted: true, revokedAt: null }, select: { id: true } });
  if (!existing) {
    let consentText: string | null = null;
    if (app.formVersionId) {
      const v = await db.careerFormVersion.findUnique({ where: { id: app.formVersionId }, select: { definitionJson: true } });
      try {
        const def = JSON.parse(v?.definitionJson ?? "{}") as { talentPoolConsentText?: string };
        consentText = def.talentPoolConsentText ?? null;
      } catch {
        consentText = null;
      }
    }
    await db.careerConsent.create({
      data: { applicationId: app.id, userId: user.id, type: "TALENT_POOL", granted: true, textVersion: "v1", textHash: consentText ? textHash(consentText) : null, ipHash: await clientIpHash().catch(() => null) },
    });
  }
  await careerAudit({ actorId: user.id, actorRole: user.role, action: "talent-pool.consent", entityType: "JobApplication", entityId: app.id, applicationId: app.id });
  revalidatePath("/careers/my");
  return { ok: true, message: "رضایت بانک استعدادها ثبت شد." };
}

/** حذف خود متقاضی از بانک استعدادها و لغو رضایت مربوطه */
export async function removeFromTalentPoolSelf(_prev: SimpleActionState, _form: FormData): Promise<SimpleActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "ابتدا وارد حساب خود شوید." };
  const pool = await db.careerTalentPool.findUnique({ where: { userId: user.id }, select: { id: true, active: true, applicationId: true } });
  if (!pool || !pool.active) return { ok: true, message: "شما در بانک استعدادها نیستید." };
  const now = new Date();
  await db.$transaction([
    db.careerTalentPool.update({ where: { id: pool.id }, data: { active: false, removedAt: now } }),
    db.careerConsent.updateMany({ where: { userId: user.id, type: "TALENT_POOL", revokedAt: null }, data: { revokedAt: now } }),
  ]);
  await careerAudit({ actorId: user.id, actorRole: user.role, action: "talent-pool.self-remove", entityType: "CareerTalentPool", entityId: pool.id, applicationId: pool.applicationId });
  revalidatePath("/careers/my");
  return { ok: true, message: "اطلاعات شما از فهرست فعال بانک استعدادها خارج شد." };
}

// ───────────────────────────── پیگیری عمومی با کد و بارگذاری مدرک تکمیلی ─────────────────────────────

/** پیگیری ساده‌ی وضعیت با کد پیگیری؛ فقط وضعیت عمومی و عنوان موقعیت برمی‌گردد، هرگز داده‌ی داخلی یا هویتی. */
export async function trackCareerApplication(_prev: TrackState, form: FormData): Promise<TrackState> {
  const code = toEnglishDigits(String(form.get("code") ?? "")).trim().toUpperCase().slice(0, 40);
  if (code.length < 5 || !/^[A-Z0-9-]+$/.test(code)) {
    return { error: "کد پیگیری را کامل و بدون فاصله وارد کنید. نمونه: MM-AB12C-DE34F" };
  }
  try {
    const ipHash = await clientIpHash();
    const allowed = await consumeRateLimit("track:ip", ipHash, 30, 10 * 60_000);
    if (!allowed) return { error: "تعداد تلاش‌های پیگیری از این دستگاه زیاد است؛ کمی بعد دوباره تلاش کنید." };
    const app = await db.jobApplication.findFirst({
      where: { OR: [{ trackingCode: code }, { reference: code }] },
      select: { id: true, trackingCode: true, reference: true, status: true, createdAt: true, updatedAt: true, position: { select: { title: true } } },
    });
    if (!app) return { error: "کدی با این مشخصات پیدا نشد. کد پیگیری را دوباره بررسی کنید." };
    const view = publicStatusFor(app.status);
    await careerAudit({
      action: "track.lookup",
      entityType: "JobApplication",
      entityId: app.id,
      applicationId: app.id,
      meta: { found: true },
    });
    return {
      ok: true,
      result: {
        trackingCode: app.trackingCode ?? app.reference,
        positionTitle: app.position?.title ?? "همکاری تیم پشتیبانی (فرم قدیمی)",
        statusLabel: view.label,
        statusDescription: view.description,
        statusTone: view.tone,
        submittedAt: formatJalali(app.createdAt),
        updatedAt: formatJalali(app.updatedAt),
      },
    };
  } catch (error) {
    console.error("trackCareerApplication failed", error);
    return { error: "پیگیری درخواست انجام نشد؛ لطفاً دوباره تلاش کنید." };
  }
}

/** بارگذاری مدرک تکمیلی توسط صاحب درخواست (فقط برای درخواست‌های فعال و متعلق به خود کاربر). */
export async function uploadCareerDocument(_prev: SimpleActionState, form: FormData): Promise<SimpleActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "ابتدا وارد حساب خود شوید." };
  const applicationId = str(form, "applicationId");
  const app = await db.jobApplication.findFirst({
    where: { id: applicationId, userId: user.id },
    select: { id: true, status: true, _count: { select: { careerAttachments: true } } },
  });
  if (!app) return { error: "درخواست پیدا نشد." };
  if (["DRAFT", "ACCEPTED", "REJECTED", "APPLICANT_WITHDRAWN", "ARCHIVED", "TALENT_BANK"].includes(app.status)) {
    return { error: "در این وضعیت امکان بارگذاری مدرک جدید وجود ندارد." };
  }
  if (app._count.careerAttachments >= 10) return { error: "حداکثر ۱۰ مدرک برای هر درخواست قابل بارگذاری است." };
  const allowed = await consumeRateLimit("upload:user", user.id, 20, 60 * 60_000);
  if (!allowed) return { error: "تعداد بارگذاری‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." };

  const allowedKinds = ["RESUME", "PORTFOLIO", "CERTIFICATE", "OTHER"];
  const kindRaw = str(form, "kind");
  const kind = allowedKinds.includes(kindRaw) ? kindRaw : "OTHER";
  const file = form.get("file");
  if (!file || typeof file === "string" || file.size === 0) return { error: "فایلی انتخاب نشده است." };
  const label = clampText(str(form, "label") || (file.name ?? ""), 120) || "مدرک تکمیلی";
  const saved = await saveUpload({ ownerId: user.id, kind: "CAREER_DOCUMENT", file, allowPdf: true, maxMb: 5, scopeId: app.id });
  if ("error" in saved) return { error: String(saved.error ?? "ذخیره‌ی فایل ناموفق بود.") };
  try {
    await db.careerAttachment.create({ data: { applicationId: app.id, userId: user.id, uploadId: saved.upload.id, kind, label } });
  } catch (error) {
    console.error("uploadCareerDocument save failed", error);
    await deleteUpload(saved.upload.id).catch(() => {});
    return { error: "ثبت مدرک انجام نشد؛ لطفاً دوباره تلاش کنید." };
  }
  await careerAudit({ actorId: user.id, actorRole: user.role, action: "attachment.upload", entityType: "CareerAttachment", entityId: saved.upload.id, applicationId: app.id, meta: { kind } });
  revalidatePath("/careers/my");
  return { ok: true, message: "مدرک تکمیلی با موفقیت بارگذاری شد و برای تیم بررسی قابل مشاهده است." };
}
