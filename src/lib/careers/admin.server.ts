import "server-only";
import { db } from "@/lib/db";
import { deleteUpload } from "@/lib/uploads";
import {
  clampRetentionDays,
  clampTrialDays,
  DEFAULT_TALENT_POOL_RETENTION_DAYS,
  DEFAULT_TRIAL_DAYS,
  TALENT_POOL_RETENTION_SETTING_KEY,
  TRIAL_DEFAULT_DAYS_SETTING_KEY,
} from "./admin";

export type AdminActor = { id: string; firstName?: string | null; lastName?: string | null; username?: string | null; phone?: string | null };

/** نام نمایشی مدیر برای ثبت در تاریخچه‌ها و حسابرسی */
export function adminDisplayName(user: AdminActor): string {
  const full = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  if (full) return full.slice(0, 80);
  if (user.username) return user.username.slice(0, 60);
  return `مدیر (${user.id.slice(0, 6)})`;
}

async function readIntSetting(key: string): Promise<number | null> {
  try {
    const row = await db.siteSetting.findUnique({ where: { key }, select: { value: true } });
    if (!row) return null;
    const n = Number(row.value);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export async function saveIntSetting(key: string, value: number): Promise<void> {
  await db.siteSetting.upsert({
    where: { key },
    create: { key, value: String(value) },
    update: { value: String(value) },
  });
}

/** روزهای پیش‌فرض دوره‌ی آزمایشی (پیش‌فرض ۷ روز؛ قابل تغییر توسط مدیر در تنظیمات) */
export async function getTrialDefaultDays(): Promise<number> {
  const raw = await readIntSetting(TRIAL_DEFAULT_DAYS_SETTING_KEY);
  return clampTrialDays(raw, DEFAULT_TRIAL_DAYS);
}

/** مدت نگهداری اطلاعات در بانک استعدادها (پیش‌فرض ۱۸۰ روز؛ قابل تغییر توسط مدیر) */
export async function getTalentPoolRetentionDays(): Promise<number> {
  const raw = await readIntSetting(TALENT_POOL_RETENTION_SETTING_KEY);
  return clampRetentionDays(raw, DEFAULT_TALENT_POOL_RETENTION_DAYS);
}

export type EraseResult = { applications: number; uploads: number; poolDeactivated: boolean; drafts: number };

/**
 * اجرای درخواست حذف داده‌ی متقاضی (تأییدشده توسط مدیر):
 * - ناشناس‌سازی رکوردهای درخواست و پاک‌سازی پاسخ‌ها، ارزیابی‌ها، تحلیل‌ها، مصاحبه‌ها،
 *   دوره‌های آزمایشی، یادداشت‌های داخلی و تاریخچه‌های وضعیت؛
 * - پاک‌سازی پروفایل همکاری، پیش‌نویس‌ها، رضایت‌ها و اطلاعات بانک استعدادها؛
 * - حذف فایل‌های مدرک و صوت مرتبط؛
 * - سوابق حسابرسی حداقلی (بدون متن آزاد) حفظ می‌شود.
 */
export async function eraseApplicantData(userId: string): Promise<EraseResult> {
  const [apps, draftCount, pool] = await Promise.all([
    db.jobApplication.findMany({
      where: { userId },
      select: { id: true, audioUploadId: true, careerAttachments: { select: { uploadId: true } } },
    }),
    db.careerDraft.count({ where: { userId } }),
    db.careerTalentPool.findUnique({ where: { userId }, select: { id: true } }),
  ]);
  const appIds = apps.map((a) => a.id);
  const uploadIds = new Set<string>();
  for (const app of apps) {
    if (app.audioUploadId) uploadIds.add(app.audioUploadId);
    for (const att of app.careerAttachments) uploadIds.add(att.uploadId);
  }
  const now = new Date();

  await db.$transaction(async (tx) => {
    if (appIds.length) {
      const appsWhere = { applicationId: { in: appIds } };
      await tx.careerNotification.deleteMany({ where: { OR: [{ userId }, { applicationId: { in: appIds } }] } });
      // متادیتای حسابرسی مرتبط با درخواست‌ها پاک‌سازی می‌شود تا شناسه یا داده‌ی شخصی باقی نماند.
      await tx.careerAuditLog.updateMany({ where: { jobApplicationId: { in: appIds } }, data: { metaJson: "{}" } });
      if (pool) await tx.careerTalentContact.deleteMany({ where: { poolId: pool.id } });
      await tx.careerTrialPeriod.deleteMany({ where: appsWhere });
      await tx.careerPracticalAssessment.deleteMany({ where: appsWhere });
      await tx.careerInterview.deleteMany({ where: appsWhere });
      await tx.careerAdminNote.deleteMany({ where: appsWhere });
      await tx.careerStatusHistory.deleteMany({ where: appsWhere });
      await tx.careerAIAnalysis.deleteMany({ where: appsWhere });
      await tx.careerAssessment.deleteMany({ where: appsWhere });
      await tx.careerAnswer.deleteMany({ where: appsWhere });
      await tx.careerAttachment.deleteMany({ where: appsWhere });
      await tx.careerConsent.deleteMany({ where: { OR: [{ userId }, appsWhere] } });
      await tx.jobApplication.updateMany({
        where: { id: { in: appIds } },
        data: {
          fullName: "متقاضی حذف‌شده",
          age: 0,
          education: "",
          workHistory: "",
          phone: "",
          availability: "",
          language: "",
          languageLevel: "",
          behavioral: "{}",
          situational: "{}",
          skills: "{}",
          task30: "",
          task32: "",
          conditions: "{}",
          audioUploadId: null,
          audioDuration: null,
          adminNote: null,
          ipHash: null,
          userId: null,
          profileId: null,
          activeSlot: null,
          status: "ARCHIVED",
        },
      });
    }
    await tx.careerDraft.deleteMany({ where: { userId } });
    await tx.careerProfile.updateMany({
      where: { userId },
      data: {
        fullName: "کاربر حذف‌شده",
        email: null,
        province: "",
        city: "",
        fieldOfStudy: "",
        university: "",
        workHistory: "",
        researchHistory: "",
        teachingHistory: "",
        languagesJson: "[]",
        skillsJson: "[]",
        computerSkillsJson: "[]",
        availabilityHours: "",
        cooperationType: "",
        startDate: null,
        expectedCompensation: null,
        resumeText: "",
        portfolioUrl: null,
        websiteUrl: null,
        linkedinUrl: null,
        referralSource: null,
        extraJson: "{}",
        completedAt: null,
      },
    });
    await tx.careerConsent.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    if (pool) {
      await tx.careerTalentPool.update({
        where: { id: pool.id },
        data: { active: false, removedAt: now, skillsJson: "[]", tagsJson: "[]" },
      });
    }
    // متن درخواست‌های داده‌ی قدیمی کاربر نیز پس از انجام/رد پاک‌سازی می‌شود
    await tx.careerDataRequest.updateMany({
      where: { userId, status: { in: ["DONE", "REJECTED"] }, id: { not: "" } },
      data: { details: "[متن درخواست طبق سیاست حذف داده پاک‌سازی شد]" },
    });
  });

  for (const id of uploadIds) {
    await deleteUpload(id).catch(() => {});
  }
  return { applications: appIds.length, uploads: uploadIds.size, poolDeactivated: Boolean(pool), drafts: draftCount };
}
