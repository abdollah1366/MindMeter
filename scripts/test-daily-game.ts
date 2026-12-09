/**
 * تست منطق بازی روزانه و اتصال آن به سرور/رابط، بدون نیاز به دیتابیس.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  computeStreak,
  dailyPoints,
  dayKeyMinus,
  GAME_ROUNDS,
  gameDayKey,
  generateChallenge,
  MAX_DAILY_POINTS,
  previousDayKeys,
  scoreAnswers,
  streakBonus,
} from "../src/lib/daily-game";
import { DEFAULT_PLANS } from "../src/lib/subscription-plans";

const root = process.cwd();
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("تاریخ روز بازی", () => {
  it("کلید روز بر اساس نیمه‌شب تهران است", () => {
    assert.equal(gameDayKey(new Date("2026-01-01T00:00:00.000Z")), "2026-01-01");
    // ۲۱:۰۰ UTC = ۰۰:۳۰ تهرانِ روز بعد
    assert.equal(gameDayKey(new Date("2026-01-01T21:00:00.000Z")), "2026-01-02");
    assert.equal(gameDayKey(new Date("2026-01-01T20:29:00.000Z")), "2026-01-01");
  });

  it("روزهای قبلی درست محاسبه می‌شوند و از مرز ماه/سال عبور می‌کنند", () => {
    assert.equal(dayKeyMinus("2026-03-01", 1), "2026-02-28");
    assert.equal(dayKeyMinus("2026-01-01", 1), "2025-12-31");
    assert.deepEqual(previousDayKeys("2026-01-02", 2), ["2026-01-01", "2025-12-31"]);
  });
});

describe("تولید و امتیازدهی چالش", () => {
  it("سه دور با طول‌های ۳، ۴ و ۵ و رنگ معتبر تولید می‌شود", () => {
    const values = [0, 0.25, 0.5, 0.75];
    let index = 0;
    const challenge = generateChallenge(() => values[index++ % values.length]);
    assert.deepEqual(challenge.map((round) => round.length), [...GAME_ROUNDS]);
    for (const round of challenge) {
      for (const color of round) {
        assert.ok(Number.isInteger(color));
        assert.ok(color >= 0 && color < 4);
      }
    }
  });

  it("پاسخ کامل، امتیاز همه‌ی دورها و جایزه‌ی کامل را می‌دهد", () => {
    const challenge = [
      [0, 1, 2],
      [3, 2, 1, 0],
      [1, 1, 1, 1, 1],
    ];
    const result = scoreAnswers(challenge, challenge);
    assert.equal(result.correctRounds, 3);
    assert.equal(result.perfect, true);
    assert.deepEqual(result.perRound, [true, true, true]);
    assert.equal(result.basePoints, 3 * 5 + 5);
  });

  it("پس از اولین خطا، دورهای بعدی امتیاز نمی‌گیرند", () => {
    const challenge = [
      [0, 1, 2],
      [3, 2, 1, 0],
      [1, 1, 1, 1, 1],
    ];
    const result = scoreAnswers(challenge, [challenge[0], [3, 2, 1, 3], challenge[2]]);
    assert.equal(result.correctRounds, 1);
    assert.equal(result.perfect, false);
    assert.deepEqual(result.perRound, [true, false, false]);
    assert.equal(result.basePoints, 5);
  });

  it("پاسخ ناقص، خارج از محدوده یا غیرعددی رد می‌شود", () => {
    const challenge = [[0, 1, 2]];
    assert.equal(scoreAnswers(challenge, [[0, 1]]).correctRounds, 0);
    assert.equal(scoreAnswers(challenge, [[0, 1, 9]]).correctRounds, 0);
    assert.equal(scoreAnswers(challenge, [["0", 1, 2]]).correctRounds, 0);
    assert.equal(scoreAnswers(challenge, null).correctRounds, 0);
  });

  it("زنجیره و سقف پاداش درست است", () => {
    assert.equal(computeStreak(false, [true, true]), 0);
    assert.equal(computeStreak(true, []), 1);
    assert.equal(computeStreak(true, [true, true, false]), 3);
    assert.equal(computeStreak(true, [true, false, true]), 2);
    assert.equal(streakBonus(2), 2);
    assert.equal(streakBonus(99), 5);
    assert.equal(streakBonus(-3), 0);
  });

  it("امتیاز روزانه از سقف تعیین‌شده بیشتر نمی‌شود", () => {
    assert.equal(dailyPoints(0, false, 0), 0);
    assert.equal(dailyPoints(1, false, 2), 7);
    assert.equal(dailyPoints(3, true, 30), MAX_DAILY_POINTS);
    assert.equal(dailyPoints(3, true, 1), 21);
  });
});

describe("اتصال بازی به برنامه", () => {
  it("مدل تلاش روزانه و امتیاز کاربر در اسکیما هست", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(schema, /model DailyGameAttempt/);
    assert.match(schema, /@@unique\(\[userId, day\]\)/);
    assert.match(schema, /points\s+Int\s+@default\(0\)/);
    assert.match(schema, /usedTests\s+Int\s+@default\(0\)/);
  });

  it("سرور امتیاز را خودش محاسبه و یک‌بار ثبت می‌کند", () => {
    const server = read("src/server/daily-game.ts");
    assert.match(server, /scoreAnswers/);
    assert.match(server, /status: "PENDING"/);
    assert.match(server, /updateMany/);
    assert.match(server, /points: \{ increment: points \}/);
    assert.match(server, /MIN_PLAY_MS/);
  });

  it("صفحه و کامپوننت بازی وجود دارند", () => {
    assert.ok(read("src/app/game/page.tsx").length > 0);
    assert.match(read("src/app/game/page.tsx"), /DailyGame/);
    const component = read("src/components/game/DailyGame.tsx");
    assert.match(component, /startDailyGame/);
    assert.match(component, /submitDailyGame/);
    assert.match(component, /GAME_COLORS/);
  });

  it("لینک بازی در هدر، پروفایل و پانویس هست", () => {
    assert.match(read("src/app/layout.tsx"), /href: "\/game"/);
    assert.match(read("src/components/Footer.tsx"), /\/game/);
    assert.match(read("src/app/profile/page.tsx"), /\/game/);
  });

  it("قیمت‌گذاری اشتراک سهمیه‌ی تست دارد و در مصرف تست لحاظ می‌شود", () => {
    for (const plan of DEFAULT_PLANS) {
      assert.ok(Number.isInteger(plan.testQuota) && plan.testQuota > 0, `${plan.code} باید سهمیه‌ی تست داشته باشد`);
    }
    const tests = read("src/server/clinician-tests.ts");
    assert.match(tests, /subscriptionTestCredit/);
    // منطق مصرف از اشتراک در مسیر مشترک اجرای تست (پنل و ارزیابی از راه دور) قرار دارد
    const run = read("src/lib/clinician-run.ts");
    assert.match(run, /clinicianSubscription/);
    assert.match(run, /usedTests: \{ increment: 1 \}/);
    const page = read("src/app/pricing/page.tsx");
    assert.match(page, /سیاست قیمت‌گذاری/);
    assert.match(page, /testQuota/);
  });
});

describe("رفع اشکال‌های رابط", () => {
  it("منوی حساب با هر انتخاب و کلیک بیرون بسته می‌شود", () => {
    const header = read("src/components/Header.tsx");
    assert.match(header, /onClickCapture/);
    assert.match(header, /setAccountOpen\(false\)/);
    assert.match(header, /pointerdown/);
    assert.match(header, /hashchange/);
  });

  it("برچسب حساب به نام کاربری/موبایل برمی‌گردد و ثابت نیست", () => {
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /user\.username/);
    assert.match(layout, /user\.phone/);
    assert.doesNotMatch(layout, /user\.firstName \?\? "پرونده/);
  });
});
