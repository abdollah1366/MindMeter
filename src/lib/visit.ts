import "server-only";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveIceConfig, type IceConfig } from "@/lib/visit-ice";

/** بررسی دسترسی کاربر فعلی به اتاق ویزیت */
export async function loadVisit(id: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const a = await db.appointment.findUnique({
    where: { id },
    include: { clinician: { include: { user: true } }, patient: true },
  });
  if (!a) return null;
  const role = a.patientId === user.id ? "patient" : a.clinician.userId === user.id ? "clinician" : null;
  if (!role) return null;
  return { user, appointment: a, role } as const;
}

/**
 * پیکربندی ICE ویزیت.
 *
 * `ICE_SERVERS` (JSON کامل) اولویت دارد؛ در غیر این صورت `TURN_URLS` +
 * `TURN_USERNAME` + `TURN_CREDENTIAL` استفاده می‌شود. بدون TURN فقط STUN
 * عمومی باقی می‌ماند و در شبکه‌های محدود اتصال ممکن است برقرار نشود.
 */
export function iceConfig(): IceConfig {
  const config = resolveIceConfig(process.env);
  if (config.warning) console.warn(`[visit] ${config.warning}`);
  return config;
}

/** سازگاری با فراخوانی‌های قبلی؛ فقط فهرست سرورها را برمی‌گرداند. */
export function iceServers(): RTCIceServer[] {
  return iceConfig().iceServers;
}
