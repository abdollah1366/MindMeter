/**
 * تست‌های منطق اشتراک متخصصان و بررسی سطح کدِ صفحه‌ها.
 * منطق خالص بدون دیتابیس بررسی می‌شود و برای بقیه، وجود و اتصال کد سنجیده می‌شود.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  addDays,
  DEFAULT_PLANS,
  daysLeft,
  planFeatures,
  shouldExtendTrial,
  TRIAL_ACTIVE_DAYS,
  TRIAL_DAYS,
} from "../src/lib/subscription-plans";

const root = process.cwd();
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("پلن‌های اشتراک", () => {
  it("دوره‌ی آزمایشی ۱۴ روز و سقف تمدید ۳۰ روز است", () => {
    assert.equal(TRIAL_DAYS, 14);
    assert.equal(TRIAL_ACTIVE_DAYS, 30);
    assert.ok(TRIAL_ACTIVE_DAYS > TRIAL_DAYS);
  });

  it("پلن‌های پیش‌فرض کد یکتا، مدت و قیمت معتبر دارند", () => {
    assert.ok(DEFAULT_PLANS.length >= 3);
    assert.equal(new Set(DEFAULT_PLANS.map((p) => p.code)).size, DEFAULT_PLANS.length);
    for (const plan of DEFAULT_PLANS) {
      assert.match(plan.code, /^[a-z0-9-]{2,30}$/);
      assert.ok(plan.name.length > 2);
      assert.ok(Number.isInteger(plan.days) && plan.days >= 1 && plan.days <= 730);
      assert.ok(Number.isInteger(plan.price) && plan.price >= 0);
      assert.ok(Number.isInteger(plan.testQuota) && plan.testQuota >= 0);
      assert.ok(plan.features.length > 0);
    }
  });

  it("مدت پلن‌ها صرفه‌جویی واقعی دارد و ادعای گمراه‌کننده نمی‌کند", () => {
    const monthly = DEFAULT_PLANS.find((p) => p.code === "monthly");
    const quarterly = DEFAULT_PLANS.find((p) => p.code === "quarterly");
    const yearly = DEFAULT_PLANS.find((p) => p.code === "yearly");
    assert.ok(monthly && quarterly && yearly);
    if (!monthly || !quarterly || !yearly) return;
    const perDay = (p: typeof monthly) => p.price / p.days;
    assert.ok(perDay(quarterly) < perDay(monthly));
    assert.ok(perDay(yearly) < perDay(quarterly));
  });
});

describe("توابع خالص اشتراک", () => {
  it("addDays بدون تغییر در شیء اصلی روز اضافه می‌کند", () => {
    const base = new Date("2026-01-01T00:00:00.000Z");
    const next = addDays(base, 14);
    assert.equal(next.getTime() - base.getTime(), 14 * 86_400_000);
    assert.equal(base.toISOString(), "2026-01-01T00:00:00.000Z");
  });

  it("planFeatures JSON خراب را به فهرست خالی تبدیل می‌کند", () => {
    assert.deepEqual(planFeatures({ features: '["الف","ب"]' }), ["الف", "ب"]);
    assert.deepEqual(planFeatures({ features: "not json" }), []);
    assert.deepEqual(planFeatures({ features: '{"a":1}' }), []);
    assert.deepEqual(planFeatures({ features: '["الف", 5, null]' }), ["الف"]);
  });

  it("daysLeft هرگز منفی نمی‌شود", () => {
    const now = new Date("2026-02-01T00:00:00.000Z");
    assert.equal(daysLeft(addDays(now, 10), now), 10);
    assert.equal(daysLeft(now, now), 0);
    assert.equal(daysLeft(addDays(now, -3), now), 0);
  });

  it("تمدید آزمایشی فقط با فعالیت و پیش از سقف رخ می‌دهد", () => {
    const start = new Date("2026-03-01T00:00:00.000Z");
    const trial = { kind: "TRIAL", startsAt: start, endsAt: addDays(start, TRIAL_DAYS), extendedAt: null };
    const now = addDays(start, 3);
    // بدون فعالیت تمدید نمی‌شود
    assert.equal(shouldExtendTrial(trial, 0, now), false);
    // با فعالیت تمدید می‌شود
    assert.equal(shouldExtendTrial(trial, 1, now), true);
    // اگر قبلاً تمدید شده باشد دوباره تمدید نمی‌شود
    assert.equal(shouldExtendTrial({ ...trial, extendedAt: now }, 1, now), false);
    // اشتراک پرداختی تمدید آزمایشی ندارد
    assert.equal(shouldExtendTrial({ ...trial, kind: "PAID" }, 5, now), false);
    // پس از گذشت سقف ۳۰ روز دیگر تمدید نمی‌شود
    assert.equal(shouldExtendTrial(trial, 5, addDays(start, TRIAL_ACTIVE_DAYS + 1)), false);
  });
});

describe("اتصال کد اشتراک به سیستم", () => {
  it("پذیرش نوبت جدید به اشتراک فعال وابسته است", () => {
    const booking = read("src/server/booking.ts");
    assert.match(booking, /isSubscriptionActive/);
    assert.match(booking, /error=inactive/);
  });

  it("پرداخت اشتراک پس از پرداخت فعال می‌شود", () => {
    const payments = read("src/lib/payments.ts");
    assert.match(payments, /subscriptionId/);
    assert.match(payments, /activateSubscription/);
    const path = read("src/lib/payments.ts");
    assert.match(path, /\/panel\/subscription\?paid=1/);
  });

  it("دوره‌ی آزمایشی هنگام تأیید متخصص ساخته می‌شود", () => {
    const admin = read("src/server/admin.ts");
    assert.match(admin, /ensureTrial/);
  });

  it("صفحه‌های عمومی، پنل و مدیریت اشتراک وجود دارند", () => {
    for (const file of [
      "src/app/subscriptions/page.tsx",
      "src/app/panel/subscription/page.tsx",
      "src/app/admin/subscriptions/page.tsx",
      "src/components/subscription/PlanActions.tsx",
      "src/components/subscription/PlanForm.tsx",
    ]) {
      assert.ok(read(file).length > 0, `${file} باید وجود داشته باشد`);
    }
  });
});

describe("نavigation و ویزیت صوتی", () => {
  it("منوی حساب بعد از انتخاب گزینه بسته می‌شود", () => {
    const header = read("src/components/Header.tsx");
    assert.match(header, /setAccountOpen\(false\)/);
    assert.match(header, /Escape/);
    // دکمه‌ی خروج در منوی حساب و منوی موبایل
    assert.ok((header.match(/action=\{logout\}/g) ?? []).length >= 2);
  });

  it("اتاق ویزیت ورود ویدیویی و صوتی دارد", () => {
    const room = read("src/components/VisitRoom.tsx");
    assert.match(room, /joinVisit\(false\)/);
    assert.match(room, /joinVisit\(true\)/);
    assert.match(room, /ورود با تماس صوتی/);
    assert.match(room, /forceAudioOnly/);
  });

  it("لینک اشتراک در پانویس و صفحه‌ی عضویت متخصص هست", () => {
    assert.match(read("src/components/Footer.tsx"), /\/subscriptions/);
    assert.match(read("src/app/clinician/apply/page.tsx"), /\/subscriptions/);
  });
});
