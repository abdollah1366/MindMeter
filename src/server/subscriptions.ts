"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { notifyLater } from "@/lib/notify";
import { balanceOf } from "@/lib/wallet";
import { paymentProvider } from "@/lib/zarinpal";
import { formatToman } from "@/lib/tehran-time";
import { toEnglishDigits } from "@/lib/validation";
import { addDays } from "@/lib/subscriptions";

export type SubscriptionActionState = { error?: string; ok?: boolean; message?: string };

async function approvedClinician() {
  const user = await getCurrentUser();
  if (!user) return null;
  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  return profile && profile.status === "APPROVED" ? { user, profile } : null;
}

async function activeEnd(clinicianId: string, now = new Date()) {
  const current = await db.clinicianSubscription.findFirst({
    where: { clinicianId, status: "ACTIVE", endsAt: { gt: now } },
    orderBy: { endsAt: "desc" },
  });
  return current?.endsAt ?? now;
}

/** پرداخت اشتراک از موجودی کیف پول */
export async function paySubscriptionFromWallet(_: SubscriptionActionState, form: FormData): Promise<SubscriptionActionState> {
  const me = await approvedClinician();
  if (!me) return { error: "دسترسی ندارید." };
  const planId = String(form.get("planId") ?? "");
  const plan = await db.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan || !plan.active) return { error: "پلن انتخاب‌شده در دسترس نیست." };
  if (plan.price <= 0) return { error: "این پلن رایگان است و نیازی به پرداخت ندارد." };

  const balance = await balanceOf(me.profile.id);
  if (balance < plan.price) {
    return { error: `موجودی کیف پول کافی نیست. موجودی شما ${formatToman(balance)} است و این پلن ${formatToman(plan.price)} هزینه دارد.` };
  }

  const now = new Date();
  const start = await activeEnd(me.profile.id, now);
  const endsAt = addDays(start, plan.days);

  const done = await db.$transaction(async (tx) => {
    const sum = (await tx.ledgerEntry.aggregate({ where: { clinicianId: me.profile.id }, _sum: { amount: true } }))._sum.amount ?? 0;
    if (sum < plan.price) return null;
    const sub = await tx.clinicianSubscription.create({
      data: {
        clinicianId: me.profile.id,
        planId: plan.id,
        kind: "PAID",
        status: "ACTIVE",
        startsAt: now,
        endsAt,
        amount: plan.price,
        testQuota: plan.testQuota,
        note: `پرداخت از کیف پول - ${plan.name}`,
      },
    });
    await tx.ledgerEntry.create({
      data: {
        clinicianId: me.profile.id,
        kind: "SUBSCRIPTION",
        amount: -plan.price,
        sourceId: sub.id,
        note: `اشتراک ${plan.name}`,
      },
    });
    return sub;
  });

  if (!done) return { error: "پرداخت ثبت نشد؛ موجودی کیف پول را دوباره بررسی کنید." };
  await audit(me.user.id, "subscription.pay", { targetType: "ClinicianSubscription", targetId: done.id, meta: { plan: plan.code, amount: plan.price } });
  revalidatePath("/panel/subscription");
  revalidatePath("/panel");
  revalidatePath("/subscriptions");
  return { ok: true, message: `اشتراک ${plan.name} فعال شد. اعتبار تا ${endsAt.toLocaleDateString("fa-IR")}.` };
}

/** ثبت اشتراک در انتظار پرداخت و انتقال به درگاه */
export async function checkoutSubscription(form: FormData) {
  const me = await approvedClinician();
  if (!me) redirect("/clinician/apply");
  const planId = String(form.get("planId") ?? "");
  const plan = await db.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan || !plan.active || plan.price <= 0) redirect("/panel/subscription?error=plan");

  let provider: "ZARINPAL" | "DEV";
  try {
    provider = paymentProvider();
  } catch {
    redirect("/panel/subscription?error=gateway");
  }

  const now = new Date();
  const sub = await db.clinicianSubscription.create({
    data: {
      clinicianId: me.profile.id,
      planId: plan.id,
      kind: "PAID",
      status: "PENDING",
      startsAt: now,
      endsAt: addDays(now, plan.days),
      amount: plan.price,
      testQuota: plan.testQuota,
      note: `در انتظار پرداخت - ${plan.name}`,
    },
  });
  const payment = await db.payment.create({
    data: {
      userId: me.user.id,
      subscriptionId: sub.id,
      amount: plan.price,
      provider,
      description: `اشتراک ${plan.name} — مایندمتر`,
    },
  });
  redirect(`/pay/${payment.id}`);
}

/** ذخیره یا ویرایش پلن توسط مدیر */
export async function savePlan(_: SubscriptionActionState, form: FormData): Promise<SubscriptionActionState> {
  const admin = await requireAdminModule("subscriptions");
  const code = String(form.get("code") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const days = Number(toEnglishDigits(String(form.get("days") ?? "")).replace(/[,،\s]/g, ""));
  const price = Number(toEnglishDigits(String(form.get("price") ?? "")).replace(/[,،\s]/g, ""));
  const testQuota = Number(toEnglishDigits(String(form.get("testQuota") ?? "0")).replace(/[,،\s]/g, "")) || 0;
  const sort = Number(toEnglishDigits(String(form.get("sort") ?? "")).replace(/[,،\s]/g, "")) || 0;
  const active = form.get("active") === "on";
  const description = String(form.get("description") ?? "").trim().slice(0, 300);
  const features = String(form.get("features") ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 20);

  if (!/^[a-z0-9-]{2,30}$/.test(code)) return { error: "کد پلن باید لاتین، ۲ تا ۳۰ حرف و بدون فاصله باشد." };
  if (name.length < 2) return { error: "نام پلن را بنویسید." };
  if (!Number.isInteger(days) || days < 1 || days > 730) return { error: "مدت پلن باید بین ۱ تا ۷۳۰ روز باشد." };
  if (!Number.isInteger(price) || price < 0) return { error: "قیمت پلن معتبر نیست." };
  if (!Number.isInteger(testQuota) || testQuota < 0 || testQuota > 10000) return { error: "سهمیه‌ی تست باید بین ۰ تا ۱۰۰۰۰ باشد." };

  const data = { name, days, price, testQuota, sort, active, description, features: JSON.stringify(features) };
  await db.subscriptionPlan.upsert({ where: { code }, create: { code, ...data }, update: data });
  await audit(admin.id, "subscription.plan.save", { targetType: "SubscriptionPlan", targetId: code, meta: { days, price, testQuota } });
  revalidatePath("/admin/subscriptions");
  revalidatePath("/subscriptions");
  revalidatePath("/panel/subscription");
  return { ok: true, message: "پلن ذخیره شد." };
}

/** اعطای اشتراک دستی توسط مدیر (مثلاً برای مهمان یا جبران اختلال) */
export async function grantSubscription(form: FormData) {
  const admin = await requireAdminModule("subscriptions");
  const clinicianId = String(form.get("clinicianId") ?? "");
  const days = Number(toEnglishDigits(String(form.get("days") ?? "")).replace(/[,،\s]/g, ""));
  const testQuota = Number(toEnglishDigits(String(form.get("testQuota") ?? "0")).replace(/[,،\s]/g, "")) || 0;
  const note = String(form.get("note") ?? "").trim().slice(0, 200);
  if (!Number.isInteger(days) || days < 1 || days > 730) return;
  if (!Number.isInteger(testQuota) || testQuota < 0 || testQuota > 10000) return;
  const profile = await db.clinicianProfile.findUnique({ where: { id: clinicianId } });
  if (!profile) return;

  const now = new Date();
  const start = await activeEnd(clinicianId, now);
  const sub = await db.clinicianSubscription.create({
    data: {
      clinicianId,
      kind: "GRANT",
      status: "ACTIVE",
      startsAt: now,
      endsAt: addDays(start, days),
      amount: 0,
      testQuota,
      note: note || `اعطای دستی ${days} روز توسط مدیر`,
    },
  });
  await audit(admin.id, "subscription.grant", { targetType: "ClinicianSubscription", targetId: sub.id, meta: { days, testQuota } });
  notifyLater(profile.userId, {
    title: "اشتراک شما فعال شد",
    body: `${days} روز اشتراک به حساب شما اضافه شد.`,
    url: "/panel/subscription",
  });
  revalidatePath("/admin/subscriptions");
  revalidatePath("/panel/subscription");
}
