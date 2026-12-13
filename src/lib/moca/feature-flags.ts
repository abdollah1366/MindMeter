/**
 * پرچم‌های قابلیت MoCA (فاز ۵) — حالت بالینی تا احراز همه‌ی شروط قفل است.
 *
 * clinicalModeEnabled فقط وقتی true است که هر چهار شرط برقرار باشد:
 *  1) مجوز محتوای فارسی (MOCA_CLINICAL_CONTENT_AUTHORIZED=true)
 *  2) اعتبارسنجی بالینی کامل (MOCA_CLINICAL_VALIDATION_COMPLETE=true)
 *  3) بررسی امنیت و حریم خصوصی کامل (MOCA_SECURITY_REVIEW_COMPLETE=true)
 *  4) عملیاتی بودن گردش بازبینی متخصص (در کد برقرار است — فاز ۴)
 *
 * سایر پرچم‌ها (AI نمایشی، خروجی پژوهشی مدیر، PDF) پیش‌فرض روشن و با env خاموش‌شدنی‌اند.
 * مقادیر از محیط سرور خوانده می‌شوند و در مرورگر هرگز نمایش داده نمی‌شوند.
 */

export type MocaFeatureFlags = {
  contentAuthorized: boolean;
  clinicalValidationComplete: boolean;
  securityReviewComplete: boolean;
  specialistWorkflowOperational: boolean;
  clinicalModeEnabled: boolean;
  aiScoringEnabled: boolean;
  researchExportEnabled: boolean;
  pdfReportEnabled: boolean;
  /** محیط نمایشی/دمو (پیش‌فرض روشن). */
  demoEnabled: boolean;
  /** حالت پژوهشی (پیش‌فرض روشن). */
  researchEnabled: boolean;
  /** اجرای از راه دور — پیش‌فرض خاموش تا اعتبارسنجی و مجوز صریح. */
  remoteEnabled: boolean;
  /** ارسال داده به ارائه‌دهنده‌ی خارجی AI — پیش‌فرض خاموش و فقط با env صریح سرور. */
  externalAiEnabled: boolean;
};

type EnvLike = Record<string, string | undefined>;

function isTrue(value: string | undefined): boolean {
  return value === "true";
}
function isFalse(value: string | undefined): boolean {
  return value === "false";
}

export function resolveMocaFeatureFlags(env: EnvLike = process.env): MocaFeatureFlags {
  const contentAuthorized = isTrue(env.MOCA_CLINICAL_CONTENT_AUTHORIZED);
  const clinicalValidationComplete = isTrue(env.MOCA_CLINICAL_VALIDATION_COMPLETE);
  const securityReviewComplete = isTrue(env.MOCA_SECURITY_REVIEW_COMPLETE);
  const specialistWorkflowOperational = true;
  return {
    contentAuthorized,
    clinicalValidationComplete,
    securityReviewComplete,
    specialistWorkflowOperational,
    clinicalModeEnabled:
      contentAuthorized && clinicalValidationComplete && securityReviewComplete && specialistWorkflowOperational,
    aiScoringEnabled: !isFalse(env.MOCA_AI_SCORING_ENABLED),
    researchExportEnabled: !isFalse(env.MOCA_RESEARCH_EXPORT_ENABLED),
    pdfReportEnabled: !isFalse(env.MOCA_PDF_REPORT_ENABLED),
    demoEnabled: !isFalse(env.MOCA_DEMO_ENABLED),
    researchEnabled: !isFalse(env.MOCA_RESEARCH_ENABLED),
    remoteEnabled: isTrue(env.MOCA_REMOTE_ENABLED),
    externalAiEnabled: isTrue(env.MOCA_EXTERNAL_AI_ENABLED),
  };
}

/** الزامات برآورده‌نشده‌ی حالت بالینی به فارسی — برای نمایش در رابط و گزارش انتشار. */
export function clinicalModeMissingRequirements(flags: MocaFeatureFlags): string[] {
  const missing: string[] = [];
  if (!flags.contentAuthorized) missing.push("مجوز محتوای فارسی تأیید نشده است.");
  if (!flags.clinicalValidationComplete) missing.push("اعتبارسنجی بالینی کامل نشده است.");
  if (!flags.securityReviewComplete) missing.push("بررسی امنیت و حریم خصوصی کامل نشده است.");
  if (!flags.specialistWorkflowOperational) missing.push("گردش بازبینی متخصص عملیاتی نیست.");
  return missing;
}
