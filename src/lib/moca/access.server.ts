import { db } from "@/lib/db";
import type { MocaAccessActor } from "./access";

/**
 * ساخت بازیگر MoCA با وضعیت تأیید زنده‌ی متخصص (حسابرسی فاز ۶).
 * مدیر همیشه مجاز است؛ بقیه فقط با ClinicianProfile با وضعیت APPROVED پرچم مثبت می‌گیرند،
 * پس متخصص لغوتأییدشده با انتساب قدیمی جلسه دسترسی بازبینی/مشاهده متخصصی ندارد.
 * مسیر بیمار (مالک جلسه) به این پرچم وابسته نیست.
 */
export async function resolveMocaActor(user: { id: string; role: string }): Promise<MocaAccessActor> {
  if (user.role === "ADMIN") {
    return { userId: user.id, role: user.role, isApprovedSpecialist: true };
  }
  const profile = await db.clinicianProfile.findUnique({
    where: { userId: user.id },
    select: { status: true },
  });
  return {
    userId: user.id,
    role: user.role,
    isApprovedSpecialist: profile?.status === "APPROVED",
  };
}
