/**
 * تست‌های واحد فرم ارزیابی متقاضی همکاری.
 * فقط منطق خالص امتیازدهی، اعتبارسنجی و عدم‌افشا بررسی می‌شود؛ نه دیتابیس لازم است نه مرورگر.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  APPLICATION_STATUS,
  AUDIO_ACCEPT_MAX_SECONDS,
  AUDIO_ACCEPT_MIN_SECONDS,
  AUDIO_MAX_SECONDS,
  AUDIO_MAX_MB,
  AUDIO_MIN_SECONDS,
  BEHAVIORAL_ITEMS,
  CONDITION_ITEMS,
  DIMENSIONS,
  EDUCATION_LEVELS,
  LANGUAGE_LEVELS,
  LANGUAGE_OPTIONS,
  PRIORITY,
  REVERSE_ITEMS,
  SITUATIONAL_ITEMS,
  SKILL_ITEMS,
  adjustedLikert,
  adjustedLikertMap,
  computeFinalScore,
  dimensionAnswerAverage,
  formatDuration,
  isEducationLevel,
  isLanguageLevel,
  isLanguageOption,
  isValidDimensionScore,
  parseJsonNumbers,
  parseJsonObject,
  priorityFor,
  sniffAudio,
  validateDimensionScores,
  type DimensionKey,
  type DimensionScores,
} from "../src/lib/applicant";

const root = process.cwd();
function readSource(relative: string) {
  return readFileSync(join(root, relative), "utf8");
}

function scores(value: number): DimensionScores {
  return Object.fromEntries(DIMENSIONS.map((d) => [d.key, value])) as DimensionScores;
}

function bytes(...head: number[]) {
  const buf = new Uint8Array(16);
  buf.set(head);
  return buf;
}

describe("ساختار پرسشنامه", () => {
  it("۲۰ سؤال رفتاری، ۸ موقعیت، ۷ مهارت و ۶ شرط همکاری وجود دارد", () => {
    assert.equal(BEHAVIORAL_ITEMS.length, 20);
    assert.equal(SITUATIONAL_ITEMS.length, 8);
    assert.equal(SKILL_ITEMS.length, 7);
    assert.equal(CONDITION_ITEMS.length, 6);
    assert.deepEqual(
      BEHAVIORAL_ITEMS.map((q) => q.n),
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    assert.deepEqual(
      SITUATIONAL_ITEMS.map((q) => q.n),
      [21, 22, 23, 24, 25, 26, 27, 28],
    );
    assert.deepEqual(
      CONDITION_ITEMS.map((q) => q.n),
      [33, 34, 35, 36, 37, 38],
    );
  });

  it("جمع وزن هفت ویژگی دقیقاً ۱۰۰ است", () => {
    assert.equal(DIMENSIONS.reduce((sum, d) => sum + d.weight, 0), 100);
  });

  it("کلید ارزیابی سؤالات با فرم کارفرما یکی است", () => {
    assert.deepEqual(
      DIMENSIONS.map((d) => ({ key: d.key, weight: d.weight, questions: d.questions })),
      [
        { key: "responsibility", weight: 35, questions: [1, 2, 3, 4, 5, 6, 18, 19, 20] },
        { key: "honesty", weight: 20, questions: [7, 8, 9, 21, 24, 27] },
        { key: "communication", weight: 15, questions: [16, 17, 22, 30, 31] },
        { key: "persistence", weight: 10, questions: [10, 11, 26, 28] },
        { key: "learning", weight: 10, questions: [12, 13, 25] },
        { key: "emotionalStability", weight: 5, questions: [14, 15, 22, 23] },
        { key: "computerSkill", weight: 5, questions: [29, 32] },
      ],
    );
  });

  it("فهرست سؤالات معکوس دقیقاً همان هشت مورد است", () => {
    assert.deepEqual([...REVERSE_ITEMS].sort((a, b) => a - b), [2, 4, 6, 8, 11, 13, 15, 19]);
  });

  it("هر چهار وضعیت بررسی تعریف شده‌اند", () => {
    assert.deepEqual(Object.keys(APPLICATION_STATUS), ["NEW", "REVIEWED", "SHORTLISTED", "REJECTED"]);
  });
});

describe("محاسبه‌ی امتیاز نهایی", () => {
  it("نمره‌ی ۳ در همه‌ی ویژگی‌ها برابر ۶۰ از ۱۰۰ است", () => {
    assert.equal(computeFinalScore(scores(3)), 60);
    assert.equal(priorityFor(60), "LOW");
  });

  it("نمره‌ی ۵ در همه‌ی ویژگی‌ها برابر ۱۰۰ و اولویت بالا است", () => {
    assert.equal(computeFinalScore(scores(5)), 100);
    assert.equal(priorityFor(100), "HIGH");
  });

  it("نمره‌ی صفر در همه‌ی ویژگی‌ها برابر صفر است", () => {
    assert.equal(computeFinalScore(scores(0)), 0);
    assert.equal(priorityFor(0), "VERY_LOW");
  });

  it("وزن هر ویژگی جداگانه اعمال می‌شود", () => {
    assert.equal(computeFinalScore({ ...scores(0), responsibility: 5 }), 35);
    assert.equal(computeFinalScore({ ...scores(0), honesty: 5 }), 20);
    assert.equal(computeFinalScore({ ...scores(0), communication: 5 }), 15);
    assert.equal(computeFinalScore({ ...scores(0), persistence: 5 }), 10);
    assert.equal(computeFinalScore({ ...scores(0), learning: 5 }), 10);
    assert.equal(computeFinalScore({ ...scores(0), emotionalStability: 5 }), 5);
    assert.equal(computeFinalScore({ ...scores(0), computerSkill: 5 }), 5);
  });

  it("ترکیب نمره‌ها به امتیاز ۸۰ و اولویت بالا می‌رسد", () => {
    const mixed: DimensionScores = {
      responsibility: 4,
      honesty: 5,
      communication: 3,
      persistence: 2,
      learning: 5,
      emotionalStability: 4,
      computerSkill: 5,
    };
    assert.equal(computeFinalScore(mixed), 80);
    assert.equal(priorityFor(80), "HIGH");
  });

  it("مرزهای اولویت درست هستند", () => {
    assert.equal(priorityFor(100), "HIGH");
    assert.equal(priorityFor(80), "HIGH");
    assert.equal(priorityFor(79.9), "MEDIUM");
    assert.equal(priorityFor(65), "MEDIUM");
    assert.equal(priorityFor(64.9), "LOW");
    assert.equal(priorityFor(50), "LOW");
    assert.equal(priorityFor(49.9), "VERY_LOW");
    assert.equal(priorityFor(0), "VERY_LOW");
    for (const key of Object.keys(PRIORITY)) assert.ok(PRIORITY[key as keyof typeof PRIORITY].label);
  });

  it("فقط اعداد صحیح ۰ تا ۵ معتبرند", () => {
    assert.equal(validateDimensionScores(scores(0)), null);
    assert.equal(validateDimensionScores(scores(5)), null);
    assert.equal(validateDimensionScores(scores(3)), null);
    for (const bad of [-1, 5.5, 6, Number.NaN, Number.POSITIVE_INFINITY]) {
      const candidate = { ...scores(3), honesty: bad };
      assert.ok(validateDimensionScores(candidate), String(bad));
      assert.equal(isValidDimensionScore(bad), false);
    }
    const missing = { ...scores(3) } as Partial<Record<DimensionKey, unknown>>;
    delete missing.learning;
    assert.ok(validateDimensionScores(missing));
  });
});

describe("نمره‌گذاری معکوس", () => {
  it("سؤالات معکوس ۱↔۵ می‌شوند و بقیه دست‌نخورده می‌مانند", () => {
    assert.equal(adjustedLikert(2, 1), 5);
    assert.equal(adjustedLikert(2, 5), 1);
    assert.equal(adjustedLikert(4, 3), 3);
    assert.equal(adjustedLikert(19, 2), 4);
    assert.equal(adjustedLikert(1, 1), 1);
    assert.equal(adjustedLikert(20, 5), 5);
  });

  it("نقشه‌ی تعدیل‌شده فقط پاسخ‌های معتبر ۱ تا ۵ را نگه می‌دارد", () => {
    const map = adjustedLikertMap({ "1": 5, "2": 1, "3": 99, "4": 2 });
    assert.deepEqual(map, { 1: 5, 2: 5, 4: 4 });
  });

  it("میانگین پاسخ‌های مرتبط برای وظیفه‌شناسی درست است", () => {
    const behavioral = { "1": 5, "2": 1, "3": 4, "4": 1, "5": 5, "6": 1, "18": 4, "19": 1, "20": 5 };
    const avg = dimensionAnswerAverage(DIMENSIONS[0], behavioral, {});
    assert.ok(avg !== null);
    assert.ok(Math.abs(avg! - 43 / 9) < 1e-9, String(avg));
  });

  it("یادگیری‌پذیری سؤال معکوس ۱۳ را برعکس می‌کند", () => {
    const learning = DIMENSIONS.find((d) => d.key === "learning")!;
    assert.equal(dimensionAnswerAverage(learning, { "12": 1, "13": 1 }, {}), 3);
  });

  it("مهارت اجرایی از میانگین هفت مهارت سؤال ۲۹ استفاده می‌کند", () => {
    const computer = DIMENSIONS.find((d) => d.key === "computerSkill")!;
    const skills = Object.fromEntries(SKILL_ITEMS.map((s) => [s.key, 4]));
    assert.equal(dimensionAnswerAverage(computer, {}, skills), 4);
  });

  it("بدون داده‌ی عددی، میانگین خالی برمی‌گردد", () => {
    assert.equal(dimensionAnswerAverage(DIMENSIONS[0], {}, {}), null);
  });
});

describe("شناسایی فایل صوتی", () => {
  it("WebM، OGG، WAV، MP4 و MP3 شناسایی می‌شوند", () => {
    assert.deepEqual(sniffAudio(bytes(0x1a, 0x45, 0xdf, 0xa3)), { mime: "audio/webm", ext: "webm" });
    assert.deepEqual(sniffAudio(bytes(79, 103, 103, 83)), { mime: "audio/ogg", ext: "ogg" });
    assert.deepEqual(sniffAudio(bytes(82, 73, 70, 70, 0, 0, 0, 0, 87, 65, 86, 69)), { mime: "audio/wav", ext: "wav" });
    assert.deepEqual(sniffAudio(bytes(0, 0, 0, 0, 102, 116, 121, 112)), { mime: "audio/mp4", ext: "m4a" });
    assert.deepEqual(sniffAudio(bytes(73, 68, 51)), { mime: "audio/mpeg", ext: "mp3" });
    assert.deepEqual(sniffAudio(bytes(0xff, 0xfb)), { mime: "audio/mpeg", ext: "mp3" });
  });

  it("فایل ناشناس یا خیلی کوتاه رد می‌شود", () => {
    assert.equal(sniffAudio(bytes()), null);
    assert.equal(sniffAudio(new Uint8Array(4)), null);
    assert.equal(sniffAudio(bytes(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12)), null);
  });

  it("محدوده‌ی مدت صوتی ۶۰ تا ۹۰ ثانیه است", () => {
    assert.equal(AUDIO_MIN_SECONDS, 60);
    assert.equal(AUDIO_MAX_SECONDS, 90);
    assert.equal(AUDIO_ACCEPT_MIN_SECONDS, 55);
    assert.equal(AUDIO_ACCEPT_MAX_SECONDS, 95);
    assert.equal(AUDIO_MAX_MB, 5);
  });
});

describe("تحصیلات و مهارت زبانی", () => {
  it("سطوح تحصیلات از زیر دیپلم تا دکتری است", () => {
    assert.deepEqual(
      [...EDUCATION_LEVELS],
      ["زیر دیپلم", "دیپلم", "کاردانی", "کارشناسی", "کارشناسی ارشد", "دکتری"],
    );
    assert.equal(isEducationLevel("کارشناسی"), true);
    assert.equal(isEducationLevel("فوق دکتری"), false);
    assert.equal(isEducationLevel(""), false);
  });

  it("زبان و سطح تسلط از فهرست ثابت انتخاب می‌شوند", () => {
    assert.ok(LANGUAGE_OPTIONS.includes("انگلیسی"));
    assert.ok(LANGUAGE_OPTIONS.includes("سایر"));
    assert.deepEqual([...LANGUAGE_LEVELS], ["مبتدی", "متوسط", "پیشرفته", "مسلط"]);
    assert.equal(isLanguageOption("انگلیسی"), true);
    assert.equal(isLanguageOption("زبان دیگر"), false);
    assert.equal(isLanguageLevel("پیشرفته"), true);
    assert.equal(isLanguageLevel("عالی"), false);
  });
});

describe("پاسخ کوتاه، صوت اختیاری و حفظ پاسخ‌ها", () => {
  it("حداقل طول ۱۰ نویسه از فرم و سرور برداشته شده است", () => {
    assert.equal(readSource("src/components/JobApplicationForm.tsx").includes("minLength={10}"), false);
    const actions = readSource("src/server/applications.ts");
    assert.equal(actions.includes("حداقل ۱۰ نویسه"), false);
    assert.equal(actions.includes("length < 10"), false);
  });

  it("فایل صوتی اجباری نیست", () => {
    const actions = readSource("src/server/applications.ts");
    assert.equal(actions.includes("(سؤال ۳۱) الزامی است"), false);
    assert.ok(actions.includes("hasAudio"));
    assert.ok(readSource("src/components/AudioRecorder.tsx").includes("اختیاری"));
  });

  it("فرم با ارسال دستی، پاسخ‌ها را در صورت خطا نگه می‌دارد", () => {
    const form = readSource("src/components/JobApplicationForm.tsx");
    assert.ok(form.includes("onSubmit={handleSubmit}"));
    assert.equal(form.includes("action={action}"), false);
    assert.ok(form.includes("startTransition"));
  });

  it("مدل درخواست زبان و سطح آن را ذخیره می‌کند", () => {
    const schema = readSource("prisma/schema.prisma");
    assert.ok(schema.includes('language      String @default("")'));
    assert.ok(schema.includes('languageLevel String @default("")'));
  });
});

describe("کمکی‌ها", () => {
  it("خواندن JSON خراب هرگز خطا نمی‌دهد", () => {
    assert.deepEqual(parseJsonObject('{"21":"الف"}'), { "21": "الف" });
    assert.deepEqual(parseJsonObject("not-json"), {});
    assert.deepEqual(parseJsonObject("[]"), {});
    assert.deepEqual(parseJsonObject(null), {});
    assert.deepEqual(parseJsonNumbers('{"1":4,"2":5,"x":"y"}'), { "1": 4, "2": 5 });
    assert.deepEqual(parseJsonNumbers("null"), {});
  });

  it("نمایش مدت درست است", () => {
    assert.equal(formatDuration(60), "1:00");
    assert.equal(formatDuration(90), "1:30");
    assert.equal(formatDuration(5), "0:05");
    assert.equal(formatDuration(125), "2:05");
  });
});

describe("عدم افشای امتیاز به متقاضی", () => {
  it("صفحه‌ی عمومی و فرم متقاضی هیچ منطق یا فیلد امتیازی ندارند", () => {
    for (const file of ["src/app/careers/page.tsx", "src/components/JobApplicationForm.tsx"]) {
      const source = readSource(file);
      for (const forbidden of ["finalScore", "JobApplicationScore", "computeFinalScore", "priorityFor", "DIMENSIONS", "PRIORITY"]) {
        assert.equal(source.includes(forbidden), false, `${file} نباید شامل ${forbidden} باشد`);
      }
    }
  });

  it("فایل صوتی متقاضی فقط برای ادمین قابل خواندن است", () => {
    const route = readSource("src/app/api/files/[id]/route.ts");
    assert.ok(route.includes("APPLICANT_AUDIO"));
    assert.ok(route.includes('user.role !== "ADMIN"'));
  });

  it("صفحه‌های مدیریت درخواست‌ها و اکشن امتیازدهی، ادمین را الزام می‌کنند", () => {
    assert.ok(readSource("src/app/admin/applications/page.tsx").includes("requireAdmin"));
    assert.ok(readSource("src/app/admin/applications/[id]/page.tsx").includes("requireAdmin"));
    const actions = readSource("src/server/applications.ts");
    assert.ok(
      actions.includes("const admin = await requireAdminModule(\"applications\")") ||
        actions.includes("const admin = await requireAdmin()"),
    );
    assert.ok(actions.includes('return { ok: true, reference }'));
  });

  it("مدل امتیاز در جدول جداگانه و با رابطه‌ی یک‌به‌یک است", () => {
    const schema = readSource("prisma/schema.prisma");
    assert.ok(schema.includes("model JobApplication {"));
    assert.ok(schema.includes("model JobApplicationScore {"));
    assert.ok(schema.includes("applicationId String         @unique"));
    assert.ok(schema.includes("score JobApplicationScore?"));
    assert.ok(schema.includes("APPLICANT_AUDIO"));
  });
});
