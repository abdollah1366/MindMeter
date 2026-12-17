import "server-only";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "./session";
import { canAccessAdminModule, type AdminModuleKey } from "./permissions";

export const ROLES = {
  PATIENT: "مراجع",
  PSYCHOLOGIST: "روانشناس",
  PHYSICIAN: "پزشک",
  SECRETARY: "منشی",
  ADMIN: "ادمین",
} as const;
export type Role = keyof typeof ROLES;

export { isBootstrapAdmin, isBootstrapAdminUsername } from "./session";

export async function requireUser(next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** فقط ادمین. کاربر واردنشده به صفحه‌ی ورود می‌رود؛ برای بقیه‌ی کاربران صفحه وجود ندارد (۴۰۴) */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") notFound();
  return user;
}

/** متخصص تأییدشده */
export async function requireClinician(next = "/panel") {
  const user = await requireUser(next);
  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") redirect("/clinician/apply");
  return { user, profile };
}

/**
 * برای امکانات پیشرفته (رزرو نوبت، درخواست مشاوره، عضویت متخصص) شماره‌ی موبایل تأییدشده لازم است.
 * کاربر به پروفایل هدایت می‌شود تا شماره‌اش را با کد پیامکی تأیید کند.
 */
export async function requireVerifiedPhone(next: string) {
  const user = await requireUser(next);
  if (!user.phone || !user.phoneVerifiedAt) {
    redirect(`/profile?verify=1&next=${encodeURIComponent(next)}`);
  }
  return user;
}

/**
 * دسترسی به یک ماژول پنل مدیریت؛ منشی فقط ماژول‌های اعطاشده را می‌بیند.
 * بدون مشخص‌کردن ماژول، رفتار requireAdmin حفظ می‌شود (فقط ادمین کامل).
 */
export async function requireAdminModule(module: AdminModuleKey, next = "/admin") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!canAccessAdminModule(user, module)) notFound();
  return user;
}

/** آیا این متخصص اجازه‌ی دیدن پرونده‌ی این بیمار را دارد؟ */
export async function hasAccess(clinicianId: string, patientId: string) {
  const grant = await db.accessGrant.findUnique({
    where: { patientId_clinicianId: { patientId, clinicianId } },
  });
  return Boolean(grant && !grant.revokedAt);
}
