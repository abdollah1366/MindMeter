"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { normalizeIranMobile, toEnglishDigits } from "@/lib/validation";
import { deleteUpload, saveApplicantAudio } from "@/lib/uploads";
import {
  APPLICATION_STATUS,
  AUDIO_ACCEPT_MAX_SECONDS,
  AUDIO_ACCEPT_MIN_SECONDS,
  AUDIO_MAX_MB,
  BEHAVIORAL_ITEMS,
  CONDITION_ITEMS,
  SITUATIONAL_ITEMS,
  SKILL_ITEMS,
  computeFinalScore,
  isEducationLevel,
  isLanguageLevel,
  isLanguageOption,
  priorityFor,
  validateDimensionScores,
  type ApplicationStatus,
  type DimensionScores,
} from "@/lib/applicant";

export type SubmitState = { error?: string; ok?: boolean; reference?: string };

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60 * 60 * 1000;

function str(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

/** عدد را دقیق می‌خواند؛ ورودی خالی NaN می‌شود نه صفر. */
function num(form: FormData, key: string) {
  const raw = toEnglishDigits(str(form, key));
  if (raw === "") return Number.NaN;
  return Number(raw);
}

async function clientIpHash() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ip = (forwarded?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  const salt = process.env.APPLICATION_IP_SALT ?? "mindmeter-applications";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

/**
 * ثبت عمومی درخواست همکاری.
 * خروجی این اکشن فقط کد پیگیری است؛ هیچ امتیاز یا فیلد محرمانه‌ای برنمی‌گردد.
 */
export async function submitJobApplication(_: SubmitState, form: FormData): Promise<SubmitState> {
  // تله‌ی ربات‌ها؛ کاربر واقعی این فیلد پنهان را پر نمی‌کند.
  if (str(form, "website")) return { ok: true, reference: "MM-RECEIVED" };

  const fullName = str(form, "fullName");
  const age = num(form, "age");
  const education = str(form, "education");
  const language = str(form, "language");
  const languageLevel = str(form, "languageLevel");
  const workHistory = str(form, "workHistory");
  const phoneRaw = str(form, "phone");
  const availability = str(form, "availability");

  if (fullName.length < 3 || fullName.length > 80) return { error: "نام و نام خانوادگی را کامل وارد کنید." };
  if (!Number.isInteger(age) || age < 15 || age > 75) return { error: "سن باید عددی صحیح بین ۱۵ تا ۷۵ باشد." };
  if (!isEducationLevel(education)) return { error: "سطح تحصیلات را از فهرست انتخاب کنید." };
  if (!isLanguageOption(language)) return { error: "زبان را از فهرست انتخاب کنید." };
  if (!isLanguageLevel(languageLevel)) return { error: "سطح تسلط زبان را انتخاب کنید." };
  if (workHistory.length > 1500) return { error: "سابقه‌ی کاری حداکثر ۱۵۰۰ نویسه است." };
  if (!workHistory) return { error: "سابقه‌ی کاری را بنویسید (در صورت نداشتن، «ندارم»)." };
  const phone = normalizeIranMobile(phoneRaw);
  if (!phone) return { error: "شماره تماس معتبر نیست؛ نمونه: 09121234567" };
  if (availability.length < 2 || availability.length > 200) return { error: "ساعات در دسترس بودن را وارد کنید." };

  const behavioral: Record<string, number> = {};
  for (const item of BEHAVIORAL_ITEMS) {
    const value = num(form, `q${item.n}`);
    if (!Number.isInteger(value) || value < 1 || value > 5) return { error: `پاسخ سؤال ${item.n} را انتخاب کنید.` };
    behavioral[String(item.n)] = value;
  }

  const situational: Record<string, string> = {};
  for (const item of SITUATIONAL_ITEMS) {
    const value = str(form, `s${item.n}`);
    if (!value) return { error: `پاسخ سؤال ${item.n} را بنویسید.` };
    if (value.length > 2000) return { error: `پاسخ سؤال ${item.n} حداکثر ۲۰۰۰ نویسه است.` };
    situational[String(item.n)] = value;
  }

  const skills: Record<string, number> = {};
  for (const item of SKILL_ITEMS) {
    const value = num(form, `skill_${item.key}`);
    if (!Number.isInteger(value) || value < 1 || value > 5) return { error: `میزان تسلط خود را در «${item.label}» انتخاب کنید.` };
    skills[item.key] = value;
  }

  const task30 = str(form, "task30");
  const task32 = str(form, "task32");
  if (!task30 || task30.length > 2000) return { error: "پاسخ سؤال ۳۰ را بنویسید (حداکثر ۲۰۰۰ نویسه)." };
  if (!task32 || task32.length > 2000) return { error: "پاسخ سؤال ۳۲ را بنویسید (حداکثر ۲۰۰۰ نویسه)." };

  const conditions: Record<string, string> = {};
  for (const item of CONDITION_ITEMS) {
    const value = str(form, `c${item.n}`);
    if (value.length < 1) return { error: `پاسخ شرط همکاری ${item.n} را وارد کنید.` };
    if (value.length > 600) return { error: `پاسخ شرط همکاری ${item.n} حداکثر ۶۰۰ نویسه است.` };
    conditions[String(item.n)] = value;
  }

  if (str(form, "consent") !== "yes") {
    return { error: "برای ارسال، تأیید کنید که اطلاعات برای بررسی درخواست همکاری استفاده می‌شود." };
  }

  const audioFile = form.get("audio");
  const hasAudio = Boolean(audioFile && typeof audioFile !== "string" && audioFile.size > 0);
  let audioDuration: number | null = null;
  if (hasAudio) {
    const duration = num(form, "audioDuration");
    if (!Number.isFinite(duration) || duration < AUDIO_ACCEPT_MIN_SECONDS || duration > AUDIO_ACCEPT_MAX_SECONDS) {
      return { error: "مدت فایل صوتی معرفی باید بین ۶۰ تا ۹۰ ثانیه باشد." };
    }
    audioDuration = Math.round(duration);
  }

  const ipHash = await clientIpHash();
  const recent = await db.jobApplication.count({
    where: { ipHash, createdAt: { gte: new Date(Date.now() - RATE_WINDOW_MS) } },
  });
  if (recent >= RATE_LIMIT) {
    return { error: "تعداد ارسال‌ها از این دستگاه زیاد است. لطفاً بعداً دوباره تلاش کنید." };
  }

  let audioUploadId: string | null = null;
  if (hasAudio) {
    let saved: Awaited<ReturnType<typeof saveApplicantAudio>>;
    try {
      saved = await saveApplicantAudio({ file: audioFile as File, maxMb: AUDIO_MAX_MB });
    } catch (error) {
      console.error("applicant audio save failed", error);
      return { error: "ذخیره‌ی فایل صوتی انجام نشد. لطفاً دوباره تلاش کنید." };
    }
    if ("error" in saved) return { error: saved.error };
    audioUploadId = saved.upload.id;
  }

  let reference: string;
  try {
    const created = await db.jobApplication.create({
      data: {
        reference: `MM-${randomBytes(6).toString("hex").toUpperCase()}`,
        fullName,
        age,
        education,
        language,
        languageLevel,
        workHistory,
        phone,
        availability,
        behavioral: JSON.stringify(behavioral),
        situational: JSON.stringify(situational),
        skills: JSON.stringify(skills),
        task30,
        task32,
        conditions: JSON.stringify(conditions),
        audioUploadId,
        audioDuration,
        ipHash,
      },
      select: { id: true, reference: true },
    });
    reference = created.reference;
    await audit(null, "application.submit", { targetType: "JobApplication", targetId: created.id });
  } catch (error) {
    console.error("job application create failed", error);
    if (audioUploadId) await deleteUpload(audioUploadId).catch(() => {});
    return { error: "ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید." };
  }

  // نتیجه‌ی ارزیابی هرگز به متقاضی برنمی‌گردد؛ فقط کد پیگیری برای تأیید دریافت.
  return { ok: true, reference };
}

export type ScoreState = { error?: string; ok?: boolean };

/**
 * ذخیره‌ی امتیازدهی محرمانه‌ی کارفرما. فقط ادمین.
 * امتیاز نهایی و اولویت در سرور از روی وزن‌های ثابت محاسبه می‌شوند.
 */
export async function saveApplicationScore(_: ScoreState, form: FormData): Promise<ScoreState> {
  const admin = await requireAdminModule("applications");

  const id = str(form, "id");
  if (!id) return { error: "شناسه‌ی درخواست نامعتبر است." };

  const status = str(form, "status");
  if (!Object.hasOwn(APPLICATION_STATUS, status)) return { error: "وضعیت انتخاب‌شده معتبر نیست." };

  const adminNote = str(form, "adminNote");
  if (adminNote.length > 2000) return { error: "یادداشت داخلی حداکثر ۲۰۰۰ نویسه است." };

  const scores: DimensionScores = {
    responsibility: num(form, "responsibility"),
    honesty: num(form, "honesty"),
    communication: num(form, "communication"),
    persistence: num(form, "persistence"),
    learning: num(form, "learning"),
    emotionalStability: num(form, "emotionalStability"),
    computerSkill: num(form, "computerSkill"),
  };
  const invalid = validateDimensionScores(scores);
  if (invalid) return { error: invalid };

  const exists = await db.jobApplication.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return { error: "درخواست پیدا نشد." };

  const finalScore = computeFinalScore(scores);
  const priority = priorityFor(finalScore);

  await db.jobApplicationScore.upsert({
    where: { applicationId: id },
    create: { applicationId: id, ...scores, finalScore, priority, scoredById: admin.id },
    update: { ...scores, finalScore, priority, scoredById: admin.id, scoredAt: new Date() },
  });
  await db.jobApplication.update({
    where: { id },
    data: { status: status as ApplicationStatus, adminNote: adminNote || null },
  });
  await audit(admin.id, "application.score", {
    targetType: "JobApplication",
    targetId: id,
    meta: { finalScore, priority, status },
  });

  revalidatePath("/admin/applications");
  revalidatePath(`/admin/applications/${id}`);
  return { ok: true };
}
