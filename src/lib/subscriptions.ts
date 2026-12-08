import "server-only";
import { db } from "@/lib/db";
import {
  addDays,
  DAY,
  DEFAULT_PLANS,
  daysLeft as calcDaysLeft,
  planFeatures,
  shouldExtendTrial,
  TRIAL_ACTIVE_DAYS,
  TRIAL_DAYS,
  type PlanSeed,
} from "@/lib/subscription-plans";

/**
 * اشتراک متخصصان مایندمتر.
 *
 * هر متخصص تأییدشده به‌صورت خودکار ۱۴ روز آزمایشی رایگان دارد. اگر در این
 * دوره فعالیت واقعی داشته باشد (ویزیت انجام‌شده، پذیرش ارجاع، اشتراک پرونده
 * توسط مراجع یا فروش دوره) دوره‌ی آزمایشی تا ۳۰ روز تمدید می‌شود.
 * بعد از پایان دوره، پذیرش نوبت جدید متوقف می‌شود تا اشتراک تمدید شود.
 */
export { DEFAULT_PLANS, planFeatures, addDays, TRIAL_ACTIVE_DAYS, TRIAL_DAYS };
export type { PlanSeed };

export type SubscriptionState = {
  subscription: {
    id: string;
    kind: string;
    status: string;
    startsAt: Date;
    endsAt: Date;
    extendedAt: Date | null;
    amount: number;
    planName: string | null;
  } | null;
  active: boolean;
  trial: boolean;
  extended: boolean;
  daysLeft: number;
  activity: { visits: number; referrals: number; grants: number; courses: number; total: number };
};

/** پلن‌های پیش‌فرض را فقط اگر وجود نداشته باشند می‌سازد (تغییرات مدیر حفظ می‌شود). */
export async function ensurePlans() {
  for (const plan of DEFAULT_PLANS) {
    await db.subscriptionPlan.upsert({
      where: { code: plan.code },
      create: { ...plan, features: JSON.stringify(plan.features) },
      update: {},
    });
  }
  return db.subscriptionPlan.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { days: "asc" }] });
}

/** برای متخصص تأییدشده که هنوز هیچ اشتراکی ندارد، دوره‌ی آزمایشی می‌سازد. */
export async function ensureTrial(clinicianId: string) {
  const existing = await db.clinicianSubscription.findFirst({
    where: { clinicianId, status: { not: "CANCELLED" } },
    select: { id: true },
  });
  if (existing) return;
  const now = new Date();
  await db.clinicianSubscription.create({
    data: {
      clinicianId,
      kind: "TRIAL",
      status: "ACTIVE",
      startsAt: now,
      endsAt: addDays(now, TRIAL_DAYS),
      note: "دوره‌ی آزمایشی رایگان",
    },
  });
}

/** فعالیت واقعی متخصص که باعث تمدید دوره‌ی آزمایشی تا ۳۰ روز می‌شود. */
export async function clinicianActivity(clinicianId: string) {
  const [visits, referrals, grants, courses] = await Promise.all([
    db.appointment.count({ where: { clinicianId, status: "COMPLETED" } }),
    db.referral.count({ where: { toClinicianId: clinicianId, status: { in: ["ACCEPTED", "BOOKED"] } } }),
    db.accessGrant.count({ where: { clinicianId, revokedAt: null } }),
    db.enrollment.count({ where: { status: "ACTIVE", course: { instructorId: clinicianId } } }),
  ]);
  return { visits, referrals, grants, courses, total: visits + referrals + grants + courses };
}

export async function subscriptionState(clinicianId: string, now = new Date()): Promise<SubscriptionState> {
  await ensureTrial(clinicianId);
  let sub = await db.clinicianSubscription.findFirst({
    where: { clinicianId, status: { in: ["ACTIVE", "EXPIRED"] } },
    include: { plan: true },
    orderBy: [{ endsAt: "desc" }, { createdAt: "desc" }],
  });
  const activity = await clinicianActivity(clinicianId);

  if (sub && shouldExtendTrial(sub, activity.total, now)) {
    sub = await db.clinicianSubscription.update({
      where: { id: sub.id },
      data: { endsAt: addDays(sub.startsAt, TRIAL_ACTIVE_DAYS), extendedAt: now },
      include: { plan: true },
    });
  }

  const active = Boolean(sub && sub.status === "ACTIVE" && sub.endsAt > now);
  if (sub && sub.status === "ACTIVE" && sub.endsAt <= now) {
    await db.clinicianSubscription.update({ where: { id: sub.id }, data: { status: "EXPIRED" } });
  }

  return {
    subscription: sub
      ? {
          id: sub.id,
          kind: sub.kind,
          status: sub.status,
          startsAt: sub.startsAt,
          endsAt: sub.endsAt,
          extendedAt: sub.extendedAt,
          amount: sub.amount,
          planName: sub.plan?.name ?? null,
        }
      : null,
    active,
    trial: sub?.kind === "TRIAL",
    extended: Boolean(sub?.extendedAt),
    daysLeft: sub ? calcDaysLeft(sub.endsAt, now) : 0,
    activity,
  };
}

export async function isSubscriptionActive(clinicianId: string) {
  return (await subscriptionState(clinicianId)).active;
}

/**
 * فعال‌سازی اشتراک پرداختی. اگر اشتراک فعالی وجود داشته باشد، روزهای جدید
 * به انتهای آن اضافه می‌شود تا کاربر روزهای باقی‌مانده را از دست ندهد.
 */
export async function activateSubscription(subscriptionId: string, now = new Date()) {
  const sub = await db.clinicianSubscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
  if (!sub) return null;
  const days = sub.plan?.days ?? Math.max(1, Math.round((sub.endsAt.getTime() - sub.startsAt.getTime()) / DAY));
  const current = await db.clinicianSubscription.findFirst({
    where: { clinicianId: sub.clinicianId, id: { not: sub.id }, status: "ACTIVE", endsAt: { gt: now } },
    orderBy: { endsAt: "desc" },
  });
  const startsAt = current ? current.endsAt : now;
  const endsAt = addDays(startsAt, days);
  return db.clinicianSubscription.update({
    where: { id: sub.id },
    data: {
      status: "ACTIVE",
      startsAt: current ? sub.startsAt : now,
      endsAt,
      extendedAt: sub.extendedAt,
    },
  });
}
