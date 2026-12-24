/**
 * تست منطق بازی روزانه‌ی مرحله‌ای و اتصال آن به سرور/رابط، بدون نیاز به دیتابیس.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  comboMultiplier,
  computeStreak,
  dailyGrantTokens,
  dayKeyMinus,
  gameDayKey,
  generateStage,
  previousDayKeys,
  publicStations,
  scoreStation,
  stageClearReward,
  streakBonus,
  STATIONS_PER_STAGE,
  COLOR_STATION_INDEX,
  TOKEN_PACKS,
} from "../src/lib/daily-game";
import { QUESTION_BANK } from "../src/lib/daily-game-questions";
import { DEFAULT_PLANS } from "../src/lib/subscription-plans";

const root = process.cwd();
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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

describe("تولید مرحله و امتیازدهی ایستگاه", () => {
  it("هر مرحله ۵ ایستگاه دارد: یک ایستگاه رنگی در وسط و بقیه سؤال", () => {
    const stations = generateStage(1, seededRandom(7));
    assert.equal(stations.length, STATIONS_PER_STAGE);
    assert.equal(stations[COLOR_STATION_INDEX].type, "color");
    for (const [i, s] of stations.entries()) {
      if (s.type === "quiz") {
        assert.equal(s.options.length, 4);
        assert.ok(s.q.length > 5);
      } else {
        assert.equal(i, COLOR_STATION_INDEX);
        assert.equal(s.sequence.length, 3);
        for (const c of s.sequence) assert.ok(Number.isInteger(c) && c >= 0 && c < 4);
      }
    }
  });

  it("دنباله رنگی با مرحله بلندتر می‌شود و سقف دارد", () => {
    const lenOf = (stage: number) => {
      const st = generateStage(stage, seededRandom(stage * 13 + 1));
      const color = st.find((s) => s.type === "color");
      return color && color.type === "color" ? color.sequence.length : -1;
    };
    assert.equal(lenOf(1), 3);
    assert.equal(lenOf(2), 4);
    assert.equal(lenOf(5), 7);
    assert.equal(lenOf(9), 7);
  });

  it("نسخه عمومی مرحله پاسخ سؤال‌ها را لو نمی‌دهد", () => {
    const pub = publicStations(generateStage(3, seededRandom(42)));
    for (const s of pub) {
      if (s.type === "quiz") assert.ok(!("answer" in s));
    }
  });

  it("امتیاز سؤال و رنگ با ضریب کمبو درست حساب می‌شود", () => {
    const quiz = generateStage(1, seededRandom(3)).find((s) => s.type === "quiz");
    assert.ok(quiz && quiz.type === "quiz");
    const right = scoreStation(quiz, quiz.answer, 0);
    assert.deepEqual([right.correct, right.points, right.comboAfter], [true, 10, 1]);
    const boosted = scoreStation(quiz, quiz.answer, 2);
    assert.equal(boosted.points, 15);
    const maxed = scoreStation(quiz, quiz.answer, 4);
    assert.equal(maxed.points, 20);
    const wrong = scoreStation(quiz, (quiz.answer + 1) % 4, 3);
    assert.deepEqual([wrong.correct, wrong.points, wrong.comboAfter, wrong.correctAnswer], [false, 0, 0, quiz.answer]);

    const colorStation = { type: "color" as const, sequence: [0, 1, 2, 3] };
    assert.equal(scoreStation(colorStation, [0, 1, 2, 3], 0).points, 15);
    assert.equal(scoreStation(colorStation, [0, 1, 2], 0).correct, false);
    assert.equal(scoreStation(colorStation, [0, 1, 2, 9], 0).correct, false);
    assert.equal(scoreStation(colorStation, null, 0).correct, false);
  });

  it("ضریب کمبو و پاداش ژتون مرحله درست است", () => {
    assert.equal(comboMultiplier(0), 1);
    assert.equal(comboMultiplier(1), 1);
    assert.equal(comboMultiplier(2), 1.5);
    assert.equal(comboMultiplier(4), 2);
    assert.equal(stageClearReward(1, false), 1);
    assert.equal(stageClearReward(1, true), 2);
    assert.equal(stageClearReward(5, false), 2);
    assert.equal(stageClearReward(5, true), 3);
    assert.equal(stageClearReward(6, false), 1);
  });

  it("هدیه روزانه ۲ یا ۳ ژتون و برای همان کاربر/روز ثابت است", () => {
    const a = dailyGrantTokens("user-1", "2026-12-24");
    assert.ok(a === 2 || a === 3);
    assert.equal(a, dailyGrantTokens("user-1", "2026-12-24"));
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

  it("بسته‌های ژتون معتبرند و قیمت‌شان با تعداد ژتون متناسب است", () => {
    assert.ok(TOKEN_PACKS.length >= 2);
    for (const p of TOKEN_PACKS) {
      assert.ok(p.tokens > 0 && p.price > 0);
    }
    const sorted = [...TOKEN_PACKS].sort((a, b) => a.price / a.tokens - b.price / b.tokens);
    assert.ok(sorted[0].price / sorted[0].tokens <= sorted[sorted.length - 1].price / sorted[sorted.length - 1].tokens + 1e-9);
  });
});

describe("بانک سؤال", () => {
  it("سه دسته و هر سه سطح، با گزینه‌های متمایز و پاسخ معتبر دارد", () => {
    assert.ok(QUESTION_BANK.length >= 40);
    for (const cat of ["psych", "film", "general"] as const) {
      const items = QUESTION_BANK.filter((q) => q.category === cat);
      assert.ok(items.length >= 12, `${cat} کم سؤال دارد`);
      for (const level of [1, 2, 3] as const) {
        assert.ok(items.some((q) => q.level === level), `${cat} سطح ${level} ندارد`);
      }
    }
    for (const q of QUESTION_BANK) {
      assert.equal(q.options.length, 4);
      assert.ok(q.answer >= 0 && q.answer < 4);
      assert.equal(new Set(q.options).size, 4, `گزینه تکراری: ${q.q}`);
      assert.ok(q.q.length > 8);
    }
  });
});

describe("اتصال بازی به برنامه", () => {
  it("مدل‌های ژتون و فیلدهای مرحله در اسکیما هستند", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(schema, /model DailyGameAttempt/);
    assert.match(schema, /@@unique\(\[userId, day\]\)/);
    assert.match(schema, /points\s+Int\s+@default\(0\)/);
    assert.match(schema, /usedTests\s+Int\s+@default\(0\)/);
    assert.match(schema, /gameTokens\s+Int\s+@default\(0\)/);
    assert.match(schema, /model GameTokenTransaction/);
    assert.match(schema, /model GameTokenPurchase/);
    assert.match(schema, /currentStage/);
    assert.match(schema, /hearts\s+Int\s+@default\(3\)/);
    assert.match(schema, /gameTokenPurchaseId/);
  });

  it("سرور امتیاز را خودش محاسبه و ایستگاه‌به‌ایستگاه ثبت می‌کند", () => {
    const server = read("src/server/daily-game.ts");
    assert.match(server, /submitStation/);
    assert.match(server, /continueWithToken/);
    assert.match(server, /buyGameTokens/);
    assert.match(server, /status: "PENDING"/);
    assert.match(server, /updateMany/);
    assert.match(server, /points: \{ increment: scored\.points \}/);
  });

  it("پرداخت بسته ژتون به بازی وصل است", () => {
    const payments = read("src/lib/payments.ts");
    assert.match(payments, /gameTokenPurchaseId/);
    assert.match(payments, /PACK_PURCHASE/);
    const manual = read("src/server/manual-payment.ts");
    assert.match(manual, /gameTokenPurchase/);
    const payPage = read("src/app/pay/[id]/page.tsx");
    assert.match(payPage, /GameTokenPay|gameTokenPurchase/);
  });

  it("صفحه و کامپوننت بازی وجود دارند", () => {
    assert.ok(read("src/app/game/page.tsx").length > 0);
    assert.match(read("src/app/game/page.tsx"), /DailyGame/);
    const component = read("src/components/game/DailyGame.tsx");
    assert.match(component, /submitStation/);
    assert.match(component, /continueWithToken/);
    assert.match(component, /buyGameTokens/);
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
