/**
 * کنترل دسترسی MoCA — تصمیم خالص برای تست‌پذیری (بدون وابستگی به دیتابیس/سرور).
 *
 * قواعد:
 *  - مدیر سایت: دسترسی کامل.
 *  - بیمار: فقط جلسه‌های خودش.
 *  - متخصص تأییدشده‌ی تعیین‌شده روی جلسه: مشاهده، اجرا و بازبینی.
 *  - بیمار هرگز به بازبینی/نهایی‌سازی دسترسی ندارد.
 * لایه‌ی سرور (فاز ۲) همین توابع را با requireClinician/requireUser ترکیب می‌کند.
 */

export type MocaAccessActor = {
  userId: string;
  role: string;
  /** متخصص تأییدشده (ClinicianProfile با وضعیت APPROVED) */
  isApprovedSpecialist?: boolean;
};

export type MocaSessionAccessContext = {
  patientId: string;
  specialistId: string | null;
};

export function isMocaAdmin(actor: MocaAccessActor): boolean {
  return actor.role === "ADMIN";
}

/**
 * متخصص تعیین‌شده فقط وقتی مجاز است که هنوز تأیید فعال داشته باشد.
 * وقتی لایه‌ی سرور پرچم را نمی‌دهد (undefined) رفتار قبلی حفظ می‌شود؛
 * سرور موظف است با resolveMocaActor پرچم واقعی را بسازد (حسابرسی فاز ۶:
 * متخصص لغوتأییدشده نباید با انتساب قدیمی دسترسی نگه دارد).
 */
function assignedSpecialistStillApproved(actor: MocaAccessActor, session: MocaSessionAccessContext): boolean {
  return Boolean(session.specialistId) && actor.userId === session.specialistId && actor.isApprovedSpecialist !== false;
}

/** مشاهده‌ی یک جلسه: مدیر، خود بیمار، یا متخصص تعیین‌شده‌ی همان جلسه. */
export function canAccessMocaSession(actor: MocaAccessActor, session: MocaSessionAccessContext): boolean {
  if (isMocaAdmin(actor)) return true;
  if (actor.userId === session.patientId) return true;
  return assignedSpecialistStillApproved(actor, session);
}

/** بازبینی و نهایی‌سازی فقط برای متخصص تعیین‌شده یا مدیر؛ بیمار مجاز نیست. */
export function canReviewMocaSession(actor: MocaAccessActor, session: MocaSessionAccessContext): boolean {
  if (isMocaAdmin(actor)) return true;
  return assignedSpecialistStillApproved(actor, session);
}

/** اجرای جلسه توسط متخصص: متخصص تأییدشده (یا مدیر برای عملیات نمایشی). */
export function canAdministerMocaAsSpecialist(actor: MocaAccessActor): boolean {
  return isMocaAdmin(actor) || actor.isApprovedSpecialist === true;
}
