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
  TRIAL_TEST_QUOTA,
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
export { DEFAULT_PLANS, planFeatures, addDays, TRIAL_ACTIVE_DAYS, TRIAL_DAYS, TRIAL_TEST_QUOTA };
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
  // یک‌بار سهمیه‌ی تست پلن‌های قدیمی را پر می‌کنیم؛ بعد از آن تغییرات مدیر دست‌نخورده می‌ماند.
  const seeded = await db.siteSetting.findUnique({ where: { key: "subscriptionQuotaSeeded" } });
  if (!seeded) {
    for (const plan of DEFAULT_PLANS) {
      await db.subscriptionPlan.updateMany({
        where: { code: plan.code, testQuota: 0 },
        data: { testQuota: plan.testQuota },
      });
    }
    await db.siteSetting.create({ data: { key: "subscriptionQuotaSeeded", value: "1" } }).catch(() => null);
  }
  // یک‌بار متن ویژگی‌های پیش‌فرض قدیمی را با سیاست جدید هم‌تراز می‌کنیم.
  const policyV2 = await db.siteSetting.findUnique({ where: { key: "subscriptionPolicyV2" } });
  if (!policyV2) {
    for (const plan of DEFAULT_PLANS) {
      const existing = await db.subscriptionPlan.findUnique({ where: { code: plan.code } });
      if (existing && !existing.features.includes("اجرای تست")) {
        await db.subscriptionPlan.update({
          where: { code: plan.code },
          data: { description: plan.description, features: JSON.stringify(plan.features) },
        });
      }
    }
    await db.siteSetting.create({ data: { key: "subscriptionPolicyV2", value: "1" } }).catch(() => null);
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
      testQuota: TRIAL_TEST_QUOTA,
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
 * سهمیه‌ی تست باقی‌مانده از اشتراک‌های فعال.
 * سهمیه در زمان خرید روی خود اشتراک کپی می‌شود تا تغییر بعدی پلن، خرید قبلی را تغییر ندهد.
 */
export async function subscriptionTestCredit(clinicianId: string, now = new Date()) {
  const subscriptions = await db.clinicianSubscription.findMany({
    where: { clinicianId, status: "ACTIVE", endsAt: { gt: now }, testQuota: { gt: 0 } },
    orderBy: { endsAt: "asc" },
    select: { id: true, testQuota: true, usedTests: true, endsAt: true },
  });
  const usable = subscriptions.filter((s) => s.usedTests < s.testQuota);
  return {
    remaining: usable.reduce((sum, s) => sum + Math.max(0, s.testQuota - s.usedTests), 0),
    subscriptions: usable,
  };
}

/**
 * فعال‌سازی اشتراک پرداختی. اگر اشتراک فعالی وجود داشته باشد، روزهای جدید
 * به انتهای آن اضافه می‌شود تا کاربر روزهای باقی‌مانده را از دست ندهد.
 */
export async function activateSubscription(subscriptionId: string, now = new Date()) {
  const sub = await db.clinicianSubscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
  if (!sub) return null;
  const days = sub.plan?.days ?? Math.max(1, Math.round((sub.endsAt.getTime() - sub.startsAt.getTime()) / DAY));
  // اگر اشتراک پیش از افزودن سهمیه ساخته شده باشد، از پلن پر می‌شود.
  if (sub.testQuota === 0 && sub.plan?.testQuota) {
    await db.clinicianSubscription.update({ where: { id: sub.id }, data: { testQuota: sub.plan.testQuota } });
  }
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
