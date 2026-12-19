"use server";

/**
 * اکشن‌های سروری پنل مدیریت فرصت‌های همکاری — بخش ساختار و درخواست‌ها:
 * تنظیمات، دسته‌بندی‌ها، موقعیت‌ها، فرم‌ها/نسخه‌ها، تغییر وضعیت، یادداشت مدیر،
 * امتیاز دستی تحلیل و تلاش مجدد تحلیل. همه با requireAdminModule("careers").
 */

import { db } from "@/lib/db";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { toEnglishDigits } from "@/lib/validation";
import {
  APPLICATION_STATUS_LABEL,
  isCareerApplicationStatus,
  isPositionStatus,
  normalizeApplicationStatus,
} from "@/lib/careers/status";
import {
  MAX_TRIAL_DAYS,
  MIN_TRIAL_DAYS,
  TALENT_POOL_RETENTION_SETTING_KEY,
  TRIAL_DEFAULT_DAYS_SETTING_KEY,
  type AdminActionState,
} from "@/lib/careers/admin";
import {
  adminDisplayName,
  saveIntSetting,
} from "@/lib/careers/admin.server";
import {
  AdminActionError,
  MAX_TEXT_JSON,
  SLUG_RE,
  actionError,
  parseIntInRange,
  revalidateCareersAdmin,
  str,
  strList,
  transitionApplicationCore,
} from "@/lib/careers/admin-transitions.server";
import { careerAudit } from "@/lib/careers/server";
import { dispatchCareerNotifications } from "@/lib/careers/notifications.server";
import { publishFormVersion } from "@/lib/careers/forms.server";
import { recomputeAssessment } from "@/lib/careers/assessments.server";
import { retryAnalysis } from "@/lib/careers/ai.server";

const FORM_KINDS = ["STANDARD", "SUPPORT_LEGACY", "SPECIALIZED"];

// ───────────────────────────── تنظیمات زمان اجرا ─────────────────────────────

export async function saveCareersRuntimeSettingsAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const daysRaw = toEnglishDigits(str(form, "trialDefaultDays")).trim();
    const retentionRaw = toEnglishDigits(str(form, "talentPoolRetentionDays")).trim();
    if (!/^\d+$/.test(daysRaw)) throw new AdminActionError("روزهای پیش‌فرض دوره‌ی آزمایشی باید عدد صحیح بین ۱ تا ۳۰ باشد.");
    if (!/^\d+$/.test(retentionRaw)) throw new AdminActionError("مدت نگهداری بانک استعدادها باید عدد صحیح بین ۳۰ تا ۷۳۰ روز باشد.");
    const trialDefaultDays = Number(daysRaw);
    const talentPoolRetentionDays = Number(retentionRaw);
    if (!Number.isInteger(trialDefaultDays) || trialDefaultDays < MIN_TRIAL_DAYS || trialDefaultDays > MAX_TRIAL_DAYS) {
      throw new AdminActionError("روزهای پیش‌فرض دوره‌ی آزمایشی باید بین ۱ تا ۳۰ باشد.");
    }
    if (!Number.isInteger(talentPoolRetentionDays) || talentPoolRetentionDays < 30 || talentPoolRetentionDays > 730) {
      throw new AdminActionError("مدت نگهداری بانک استعدادها باید بین ۳۰ تا ۷۳۰ روز باشد.");
    }
    await saveIntSetting(TRIAL_DEFAULT_DAYS_SETTING_KEY, trialDefaultDays);
    await saveIntSetting(TALENT_POOL_RETENTION_SETTING_KEY, talentPoolRetentionDays);
    await audit(admin.id, "career.settings.update", {
      targetType: "SiteSetting",
      meta: { trialDefaultDays, talentPoolRetentionDays },
    });
    revalidateCareersAdmin();
    return { ok: true, message: `تنظیمات ذخیره شد: دوره‌ی آزمایشی پیش‌فرض ${trialDefaultDays} روز، نگهداری بانک استعدادها ${talentPoolRetentionDays} روز.` };
  } catch (error) {
    return actionError(error, "ذخیره‌ی تنظیمات ناموفق بود.");
  }
}

/** تلاش برای ارسال اعلان‌های در صف؛ بدون CAREERS_SMS_SEND=true هیچ پیامکی ارسال نمی‌شود. */
export async function dispatchCareerNotificationsAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    if (str(form, "confirm") !== "yes") {
      throw new AdminActionError("برای تلاش جهت ارسال پیامک‌های در صف، ابتدا کادر تأیید صریح را علامت بزنید.");
    }
    const result = await dispatchCareerNotifications(20);
    await audit(admin.id, "career.notifications.dispatch", { targetType: "CareerNotification", meta: result });
    revalidateCareersAdmin();
    if (!result.enabled) {
      return { ok: true, message: "ارسال واقعی پیامک در این محیط فعال نیست (CAREERS_SMS_SEND=false)؛ هیچ پیامی ارسال نشد و همه‌ی اعلان‌ها در صف ماندند." };
    }
    return { ok: true, message: `نتیجه‌ی تلاش ارسال: ${result.sent} ارسال موفق، ${result.failed} ناموفق، ${result.skipped} ردشده.` };
  } catch (error) {
    return actionError(error, "تلاش برای ارسال اعلان‌ها ناموفق بود.");
  }
}

// ───────────────────────────── دسته‌بندی‌ها ─────────────────────────────

export async function saveCareerCategoryAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const id = str(form, "id");
    const slug = str(form, "slug").toLowerCase();
    if (!SLUG_RE.test(slug) || slug.length < 2 || slug.length > 60) {
      throw new AdminActionError("نامک (slug) باید فقط حروف کوچک انگلیسی، عدد و خط تیره باشد (۲ تا ۶۰ نویسه).");
    }
    const title = str(form, "title");
    if (title.length < 2 || title.length > 80) throw new AdminActionError("عنوان دسته‌بندی باید بین ۲ تا ۸۰ نویسه باشد.");
    const description = str(form, "description").slice(0, 600);
    const icon = (str(form, "icon") || "💼").slice(0, 16);
    const sortOrder = parseIntInRange(str(form, "sortOrder"), 0, "ترتیب نمایش", -10000, 10000);
    const active = form.get("active") !== null;
    const data = { slug, title, description, icon, sortOrder, active };
    let categoryId = id;
    try {
      if (id) {
        const existing = await db.careerCategory.findUnique({ where: { id }, select: { id: true } });
        if (!existing) throw new AdminActionError("دسته‌بندی موردنظر پیدا نشد.");
        await db.careerCategory.update({ where: { id }, data });
      } else {
        const created = await db.careerCategory.create({ data, select: { id: true } });
        categoryId = created.id;
      }
    } catch (error) {
      if (error instanceof AdminActionError) throw error;
      if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002") {
        throw new AdminActionError("این نامک قبلاً برای دسته‌بندی دیگری استفاده شده است.");
      }
      throw error;
    }
    await audit(admin.id, "career.category.save", { targetType: "CareerCategory", targetId: categoryId, meta: { slug, active } });
    revalidateCareersAdmin();
    return { ok: true, message: id ? "دسته‌بندی به‌روزرسانی شد." : "دسته‌بندی جدید ساخته شد." };
  } catch (error) {
    return actionError(error, "ذخیره‌ی دسته‌بندی ناموفق بود.");
  }
}

// ───────────────────────────── موقعیت‌ها ─────────────────────────────

function collectOptions(form: FormData, primary: string, extra: string): string[] {
  const raw = [...strList(form, primary), ...str(form, extra).split(/[,،\n]/)];
  const out: string[] = [];
  for (const item of raw) {
    const value = item.trim();
    if (!value || value.length > 80) continue;
    if (!out.includes(value)) out.push(value);
  }
  return out.slice(0, 20);
}

export async function saveCareerPositionAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const id = str(form, "id");
    const slug = str(form, "slug").toLowerCase();
    if (!SLUG_RE.test(slug) || slug.length < 2 || slug.length > 80) {
      throw new AdminActionError("نامک موقعیت باید فقط حروف کوچک انگلیسی، عدد و خط تیره باشد (۲ تا ۸۰ نویسه).");
    }
    const title = str(form, "title");
    if (title.length < 3 || title.length > 120) throw new AdminActionError("عنوان موقعیت باید بین ۳ تا ۱۲۰ نویسه باشد.");
    const categoryId = str(form, "categoryId");
    const formId = str(form, "formId");
    const [category, careerForm] = await Promise.all([
      db.careerCategory.findUnique({ where: { id: categoryId }, select: { id: true } }),
      db.careerForm.findUnique({ where: { id: formId }, select: { id: true } }),
    ]);
    if (!category) throw new AdminActionError("دسته‌بندی انتخاب‌شده پیدا نشد.");
    if (!careerForm) throw new AdminActionError("فرم انتخاب‌شده پیدا نشد.");
    const icon = (str(form, "icon") || "💼").slice(0, 16);
    const summary = str(form, "summary");
    if (summary.length < 10 || summary.length > 1500) throw new AdminActionError("خلاصه‌ی موقعیت باید بین ۱۰ تا ۱۵۰۰ نویسه باشد.");
    const duties = str(form, "duties");
    const requirements = str(form, "requirements");
    const skills = str(form, "skills");
    for (const [label, value] of [["شرح وظایف", duties], ["شرایط احراز", requirements], ["مهارت‌های موردنیاز", skills]] as const) {
      if (value.length < 3 || value.length > 6000) throw new AdminActionError(`${label} باید بین ۳ تا ۶۰۰۰ نویسه باشد.`);
    }
    const cooperationTypes = collectOptions(form, "cooperationTypes", "cooperationTypesExtra");
    const paymentModels = collectOptions(form, "paymentModels", "paymentModelsExtra");
    if (!cooperationTypes.length) throw new AdminActionError("حداقل یک مدل همکاری انتخاب کنید.");
    if (!paymentModels.length) throw new AdminActionError("حداقل یک مدل پرداخت/درآمد انتخاب کنید.");
    const paymentTerms = str(form, "paymentTerms").slice(0, 2000);
    const remotePolicy = str(form, "remotePolicy");
    if (remotePolicy.length < 2 || remotePolicy.length > 400) throw new AdminActionError("توضیح امکان همکاری دورکاری باید بین ۲ تا ۴۰۰ نویسه باشد.");
    const capacityRaw = toEnglishDigits(str(form, "capacity")).trim();
    let capacity: number | null = null;
    if (capacityRaw) {
      if (!/^\d+$/.test(capacityRaw)) throw new AdminActionError("ظرفیت باید عدد صحیح صفر یا بیشتر باشد (یا خالی بماند).");
      capacity = Number(capacityRaw);
      if (!Number.isInteger(capacity) || capacity > 1_000_000) throw new AdminActionError("ظرفیت واردشده معتبر نیست.");
    }
    const status = str(form, "status");
    if (!isPositionStatus(status)) throw new AdminActionError("وضعیت موقعیت معتبر نیست.");
    const active = form.get("active") !== null;
    const featured = form.get("featured") !== null;
    const sortOrder = parseIntInRange(str(form, "sortOrder"), 0, "ترتیب نمایش", -10000, 10000);
    const data = {
      slug,
      title,
      categoryId,
      formId,
      icon,
      summary,
      duties,
      requirements,
      skills,
      cooperationTypes: JSON.stringify(cooperationTypes),
      paymentModels: JSON.stringify(paymentModels),
      paymentTerms,
      remotePolicy,
      capacity,
      status,
      active,
      featured,
      sortOrder,
    };
    let positionId = id;
    try {
      if (id) {
        const existing = await db.careerPosition.findUnique({ where: { id }, select: { id: true } });
        if (!existing) throw new AdminActionError("موقعیت موردنظر پیدا نشد.");
        await db.careerPosition.update({ where: { id }, data });
      } else {
        const created = await db.careerPosition.create({ data, select: { id: true } });
        positionId = created.id;
      }
    } catch (error) {
      if (error instanceof AdminActionError) throw error;
      if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002") {
        throw new AdminActionError("این نامک قبلاً برای موقعیت دیگری استفاده شده است.");
      }
      throw error;
    }
    await audit(admin.id, "career.position.save", { targetType: "CareerPosition", targetId: positionId, meta: { slug, status, active } });
    revalidateCareersAdmin();
    return { ok: true, message: id ? "موقعیت به‌روزرسانی شد." : "موقعیت جدید ساخته شد." };
  } catch (error) {
    return actionError(error, "ذخیره‌ی موقعیت ناموفق بود.");
  }
}

// ───────────────────────────── فرم‌ها و نسخه‌ها ─────────────────────────────

export async function createCareerFormAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const key = str(form, "key").toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,48}$/.test(key)) {
      throw new AdminActionError("کلید فرم باید با حروف کوچک انگلیسی/عدد شروع شود و فقط شامل حروف کوچک، عدد، خط تیره و زیرخط باشد (۲ تا ۴۹ نویسه).");
    }
    const title = str(form, "title");
    if (title.length < 2 || title.length > 120) throw new AdminActionError("عنوان فرم باید بین ۲ تا ۱۲۰ نویسه باشد.");
    const description = str(form, "description").slice(0, 1000);
    const kind = str(form, "kind");
    if (!FORM_KINDS.includes(kind)) throw new AdminActionError("نوع فرم معتبر نیست.");
    let id: string;
    try {
      const created = await db.careerForm.create({ data: { key, title, description, kind, active: true }, select: { id: true } });
      id = created.id;
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002") {
        throw new AdminActionError("این کلید قبلاً برای فرم دیگری استفاده شده است.");
      }
      throw error;
    }
    await audit(admin.id, "career.form.create", { targetType: "CareerForm", targetId: id, meta: { key, kind } });
    revalidateCareersAdmin();
    return { ok: true, message: "فرم جدید ساخته شد. اکنون می‌توانید نسخه‌ی اول را از ویرایشگر JSON منتشر کنید." };
  } catch (error) {
    return actionError(error, "ساخت فرم ناموفق بود.");
  }
}

export async function updateCareerFormMetaAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const id = str(form, "id");
    const existing = await db.careerForm.findUnique({ where: { id }, select: { id: true, key: true } });
    if (!existing) throw new AdminActionError("فرم موردنظر پیدا نشد.");
    const title = str(form, "title");
    if (title.length < 2 || title.length > 120) throw new AdminActionError("عنوان فرم باید بین ۲ تا ۱۲۰ نویسه باشد.");
    const description = str(form, "description").slice(0, 1000);
    const kind = str(form, "kind");
    if (!FORM_KINDS.includes(kind)) throw new AdminActionError("نوع فرم معتبر نیست.");
    const active = form.get("active") !== null;
    await db.careerForm.update({ where: { id }, data: { title, description, kind, active } });
    await audit(admin.id, "career.form.update", { targetType: "CareerForm", targetId: id, meta: { key: existing.key, kind, active } });
    revalidateCareersAdmin();
    return { ok: true, message: "مشخصات فرم به‌روزرسانی شد." };
  } catch (error) {
    return actionError(error, "به‌روزرسانی فرم ناموفق بود.");
  }
}

/** انتشار نسخه‌ی جدید تغییرناپذیر فرم؛ نسخه‌های قبلی هرگز تغییر نمی‌کنند. */
export async function publishCareerFormVersionAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const formId = str(form, "formId");
    const definitionRaw = str(form, "definitionJson");
    const scoringRaw = str(form, "scoringJson");
    if (!definitionRaw || !scoringRaw) throw new AdminActionError("هر دو بخش تعریف فرم و پیکربندی امتیازدهی باید JSON معتبر باشند.");
    if (definitionRaw.length > MAX_TEXT_JSON || scoringRaw.length > MAX_TEXT_JSON) throw new AdminActionError("حجم JSON فرم بیش از حد مجاز است.");
    let definition: unknown;
    let scoring: unknown;
    try {
      definition = JSON.parse(definitionRaw);
    } catch {
      throw new AdminActionError("JSON تعریف فرم معتبر نیست؛ خطای نحوی را بررسی کنید.");
    }
    try {
      scoring = JSON.parse(scoringRaw);
    } catch {
      throw new AdminActionError("JSON پیکربندی امتیازدهی معتبر نیست؛ خطای نحوی را بررسی کنید.");
    }
    const published = await publishFormVersion(formId, { definition, scoring }, admin.id);
    if (!published.ok) {
      throw new AdminActionError(`اعتبارسنجی فرم ناموفق بود: ${published.errors.slice(0, 5).join(" | ")}`);
    }
    await audit(admin.id, "career.form.publish", { targetType: "CareerFormVersion", targetId: published.versionId, meta: { formId, version: published.version } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "form.publish", entityType: "CareerFormVersion", entityId: published.versionId, meta: { formId, version: published.version } });
    revalidateCareersAdmin();
    return { ok: true, message: `نسخه‌ی ${published.version} با موفقیت منتشر شد و برای درخواست‌های جدید قابل استفاده است.` };
  } catch (error) {
    return actionError(error, "انتشار نسخه‌ی فرم ناموفق بود.");
  }
}

// ───────────────────────────── تغییر وضعیت درخواست ─────────────────────────────

export async function transitionApplicationStatusAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const toStatus = str(form, "toStatus");
    if (!isCareerApplicationStatus(toStatus)) throw new AdminActionError("وضعیت مقصد معتبر نیست.");
    const note = str(form, "note");
    if (toStatus === "REJECTED" && note.length < 10) {
      throw new AdminActionError("برای ثبت «رد»، توضیح مستند حداقل ۱۰ نویسه‌ای بنویسید. امتیاز یا تحلیل خودکار به‌تنهایی مبنای رد نیست.");
    }
    if (note.length < 5 || note.length > 2000) throw new AdminActionError("توضیح تغییر وضعیت باید بین ۵ تا ۲۰۰۰ نویسه باشد.");
    const app = await db.jobApplication.findUnique({
      where: { id: applicationId },
      select: {
        id: true,
        status: true,
        userId: true,
        positionId: true,
        phone: true,
        fullName: true,
        trackingCode: true,
        source: true,
        position: { select: { title: true } },
      },
    });
    if (!app) throw new AdminActionError("درخواست موردنظر پیدا نشد.");
    const visibleToApplicant = toStatus !== "TALENT_BANK";
    await transitionApplicationCore({
      app,
      toStatus,
      note,
      actor: { id: admin.id, name: adminDisplayName(admin), role: admin.role },
      notify: true,
      visibleToApplicant,
    });
    return {
      ok: true,
      message: `وضعیت درخواست از «${APPLICATION_STATUS_LABEL[normalizeApplicationStatus(app.status)]}» به «${APPLICATION_STATUS_LABEL[toStatus]}» تغییر کرد و در تاریخچه ثبت شد.`,
    };
  } catch (error) {
    return actionError(error, "تغییر وضعیت درخواست ناموفق بود.");
  }
}

// ───────────────────────────── یادداشت داخلی مدیر ─────────────────────────────

export async function addAdminNoteAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const note = str(form, "note");
    if (note.length < 3 || note.length > 2000) throw new AdminActionError("متن یادداشت داخلی باید بین ۳ تا ۲۰۰۰ نویسه باشد.");
    const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: { id: true } });
    if (!app) throw new AdminActionError("درخواست موردنظر پیدا نشد.");
    const adminName = adminDisplayName(admin);
    const created = await db.careerAdminNote.create({
      data: { applicationId, authorId: admin.id, authorName: adminName, note },
      select: { id: true },
    });
    await audit(admin.id, "career.note.add", { targetType: "CareerAdminNote", targetId: created.id, meta: { applicationId } });
    revalidateCareersAdmin();
    return { ok: true, message: "یادداشت داخلی ثبت شد (برای متقاضی نمایش داده نمی‌شود)." };
  } catch (error) {
    return actionError(error, "ثبت یادداشت داخلی ناموفق بود.");
  }
}

// ───────────────────────────── امتیاز دستی تحلیل هوشمند ─────────────────────────────

export async function saveManualAnalysisScoreAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const analysisId = str(form, "analysisId");
    const scoreRaw = toEnglishDigits(str(form, "score")).trim();
    if (!/^\d+(?:\.\d+)?$/.test(scoreRaw)) throw new AdminActionError("امتیاز دستی باید عددی بین ۰ تا ۵ باشد.");
    const score = Number(scoreRaw);
    if (!Number.isFinite(score) || score < 0 || score > 5) throw new AdminActionError("امتیاز دستی باید بین ۰ تا ۵ باشد.");
    const rounded = Math.round(score * 100) / 100;
    const reason = str(form, "reason");
    if (reason.length < 8 || reason.length > 1000) throw new AdminActionError("دلیل اصلاح/امتیاز دستی باید بین ۸ تا ۱۰۰۰ نویسه باشد.");
    const analysis = await db.careerAIAnalysis.findFirst({ where: { id: analysisId, applicationId } });
    if (!analysis) throw new AdminActionError("تحلیل پیدا نشد یا به این درخواست تعلق ندارد.");
    if (analysis.kind !== "OPEN_ANSWER") {
      throw new AdminActionError("امتیاز دستی فقط برای پاسخ‌های تشریحی متنی قابل ثبت است؛ تحلیل صوت supplementary است و امتیاز عددی نمی‌گیرد.");
    }
    const previousFinalScore = analysis.finalScore ?? null;
    const adminName = adminDisplayName(admin);
    const now = new Date();
    const flipToCompleted = ["FAILED", "PENDING", "PROCESSING"].includes(analysis.status);
    await db.$transaction(async (tx) => {
      await tx.careerAnalysisReview.create({
        data: { analysisId: analysis.id, applicationId, adminId: admin.id, adminName, previousFinalScore, newScore: rounded, reason },
      });
      await tx.careerAIAnalysis.update({
        where: { id: analysis.id },
        data: {
          finalScore: rounded,
          reviewedById: admin.id,
          reviewedAt: now,
          reviewReason: reason,
          humanReviewRequired: true,
          ...(flipToCompleted ? { status: "COMPLETED", errorMessage: null, completedAt: analysis.completedAt ?? now } : {}),
        },
      });
    });
    const recomputed = await recomputeAssessment(applicationId).catch((error) => {
      console.error("recomputeAssessment after manual score failed", error);
      return null;
    });
    await audit(admin.id, "career.analysis.manual-score", {
      targetType: "CareerAIAnalysis",
      targetId: analysis.id,
      meta: { applicationId, previousFinalScore, newScore: rounded },
    });
    await careerAudit({
      actorId: admin.id,
      actorRole: admin.role,
      action: "analysis.manual-score",
      entityType: "CareerAIAnalysis",
      entityId: analysis.id,
      applicationId,
      meta: { previousFinalScore, newScore: rounded },
    });
    revalidateCareersAdmin();
    return {
      ok: true,
      message: recomputed
        ? `امتیاز دستی ثبت شد و ارزیابی با موفقیت بازمحاسبه شد (نسخه‌ی ${recomputed.revision}).`
        : "امتیاز دستی ثبت شد، اما بازمحاسبه‌ی ارزیابی انجام نشد؛ صفحه را بررسی کنید.",
    };
  } catch (error) {
    return actionError(error, "ثبت امتیاز دستی ناموفق بود.");
  }
}

export async function retryAnalysisAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: { id: true } });
    if (!app) throw new AdminActionError("درخواست موردنظر پیدا نشد.");
    const retried = await retryAnalysis(applicationId);
    await audit(admin.id, "career.analysis.retry", { targetType: "JobApplication", targetId: applicationId, meta: { retried } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "analysis.retry", entityType: "JobApplication", entityId: applicationId, applicationId, meta: { retried } });
    revalidateCareersAdmin();
    return {
      ok: true,
      message: retried > 0 ? `${retried} تحلیل ناموفق به صف بازگشت و پردازش خط لوله اجرا شد.` : "تحلیل ناموفقی پیدا نشد؛ وضعیت تحلیل‌ها و ارزیابی بازبینی شد.",
    };
  } catch (error) {
    return actionError(error, "تلاش مجدد تحلیل ناموفق بود.");
  }
}
