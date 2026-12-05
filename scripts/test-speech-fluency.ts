/**
 * تست‌های واحد ارزیابی روانی گفتار.
 * فقط اعتبارسنجی payload، محاسبه‌ی خلاصه از مشاهدات و کنترل‌های ساختاری بررسی
 * می‌شوند. هیچ میکروفون، ضبط صوت، سرویس خارجی یا دیتابیس لازم نیست.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  SPEECH_FLUENCY_DOMAINS,
  SPEECH_FLUENCY_SAMPLES,
  SPEECH_FLUENCY_SCALE,
  SPEECH_FLUENCY_SEVERITY_LABELS,
  type SpeechFluencyPerformance,
} from "../src/lib/speech/speech-fluency-types";
import {
  buildSpeechFluencyStored,
  computeSpeechFluencySummary,
  parseSpeechFluencyInput,
  parseSpeechFluencyStored,
} from "../src/lib/speech/speech-fluency-payload";

const VALID_PATIENT = "ckpatient0000000000000000";
const EVALUATOR = {
  clinicianProfileId: "ckprofile0000000000000000",
  clinicianUserId: "ckuser00000000000000000",
  kind: "PSYCHOLOGIST" as const,
};
const SAMPLE = SPEECH_FLUENCY_SAMPLES[0];

function validPerformance(): SpeechFluencyPerformance {
  return {
    durationSeconds: 120,
    wordsSpoken: 200,
    repetitions: 6,
    prolongations: 3,
    blocks: 2,
    interjections: 4,
    revisions: 5,
  };
}

function validRatings(): { id: string; domain: string; label: string; score: number }[] {
  return SPEECH_FLUENCY_DOMAINS.map((domain, index) => ({
    id: domain.id,
    domain: domain.domain,
    label: domain.label,
    score: index % 5,
  }));
}

function baseInput(overrides: Record<string, unknown> = {}) {
  return {
    patientId: VALID_PATIENT,
    sampleId: SAMPLE.id,
    performance: validPerformance(),
    ratings: validRatings(),
    overallSeverity: 2,
    notes: "تکرارهای مکرر در آغاز جمله",
    status: "FINAL",
    ...overrides,
  };
}

function readSource(file: string) {
  return readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");
}

describe("ساختار ارزیابی روانی گفتار", () => {
  it("۱. سه نوع نمونه و چهار دامنه با مقیاس ۰ تا ۴ وجود دارد", () => {
    assert.equal(SPEECH_FLUENCY_SAMPLES.length, 3);
    assert.deepEqual(
      SPEECH_FLUENCY_SAMPLES.map((sample) => sample.id),
      ["S1", "S2", "S3"],
    );
    for (const sample of SPEECH_FLUENCY_SAMPLES) {
      assert.ok(sample.label);
      assert.ok(sample.prompt);
    }
    assert.deepEqual(
      SPEECH_FLUENCY_DOMAINS.map((domain) => domain.id),
      ["F1", "F2", "F3", "F4"],
    );
    assert.equal(SPEECH_FLUENCY_DOMAINS.length, 4);
    assert.deepEqual(
      SPEECH_FLUENCY_SCALE.map((option) => option.score),
      [0, 1, 2, 3, 4],
    );
    assert.deepEqual(
      [...SPEECH_FLUENCY_SEVERITY_LABELS],
      ["طبیعی", "خفیف", "متوسط", "شدید", "بسیار شدید"],
    );
  });

  it("۲. ورودی معتبر پذیرفته می‌شود و نمونه‌ی انتخاب‌شده حفظ می‌شود", () => {
    const payload = parseSpeechFluencyInput(baseInput());
    assert.ok(payload);
    assert.equal(payload?.sample.id, SAMPLE.id);
    assert.equal(payload?.patientId, VALID_PATIENT);
    assert.deepEqual(payload?.performance, validPerformance());
    assert.deepEqual(payload?.ratings, validRatings());
  });
});

describe("اعتبارسنجی مشاهدات و امتیازها", () => {
  it("۳. اعداد خارج از محدوده یا غیرصحیح رد می‌شوند", () => {
    const badPerformances: Record<string, unknown>[] = [
      { durationSeconds: 9 },
      { durationSeconds: 1801 },
      { durationSeconds: 1.5 },
      { wordsSpoken: 0 },
      { wordsSpoken: 2001 },
      { repetitions: -1 },
      { prolongations: "3" },
      { blocks: Number.NaN },
      { interjections: 1001 },
      { revisions: 2.5 },
    ];
    for (const patch of badPerformances) {
      assert.equal(
        parseSpeechFluencyInput(baseInput({ performance: { ...validPerformance(), ...patch } })),
        null,
      );
    }
    assert.equal(parseSpeechFluencyInput(baseInput({ overallSeverity: 5 })), null);
    assert.equal(parseSpeechFluencyInput(baseInput({ overallSeverity: -1 })), null);
  });

  it("۴. فیلد اضافی یا ناقص در مشاهدات رد می‌شود", () => {
    assert.equal(
      parseSpeechFluencyInput(
        baseInput({ performance: { ...validPerformance(), extraField: 1 } }),
      ),
      null,
    );
    const incomplete = { ...validPerformance() };
    delete (incomplete as Record<string, unknown>).revisions;
    assert.equal(parseSpeechFluencyInput(baseInput({ performance: incomplete })), null);
  });

  it("۵. مجموع رویدادهای لکنت نباید از واژه‌های گفته‌شده بیشتر باشد", () => {
    assert.equal(
      parseSpeechFluencyInput(
        baseInput({
          performance: {
            ...validPerformance(),
            wordsSpoken: 6,
            repetitions: 3,
            prolongations: 2,
            blocks: 2,
          },
        }),
      ),
      null,
    );
    assert.ok(
      parseSpeechFluencyInput(
        baseInput({
          performance: {
            ...validPerformance(),
            wordsSpoken: 7,
            repetitions: 3,
            prolongations: 2,
            blocks: 2,
          },
        }),
      ),
    );
  });

  it("۶. نمونه‌ی ناشناخته، دامنه دستکاری‌شده و امتیاز خارج از محدوده رد می‌شوند", () => {
    assert.equal(parseSpeechFluencyInput(baseInput({ sampleId: "S9" })), null);

    for (const bad of [5, -1, 1.5, "2", null, Number.NaN]) {
      const ratings = validRatings();
      ratings[0] = { ...ratings[0], score: bad as number };
      assert.equal(parseSpeechFluencyInput(baseInput({ ratings })), null);
    }

    const duplicate = [...validRatings()];
    duplicate[1] = { ...duplicate[0] };
    assert.equal(parseSpeechFluencyInput(baseInput({ ratings: duplicate })), null);

    assert.equal(
      parseSpeechFluencyInput(baseInput({ ratings: validRatings().slice(0, -1) })),
      null,
    );

    const altered = validRatings();
    altered[0] = { ...altered[0], domain: "fake_domain" };
    assert.equal(parseSpeechFluencyInput(baseInput({ ratings: altered })), null);

    const alteredLabel = validRatings();
    alteredLabel[0] = { ...alteredLabel[0], label: "برچسب جعلی" };
    assert.equal(parseSpeechFluencyInput(baseInput({ ratings: alteredLabel })), null);
  });

  it("۷. وضعیت غیرنهایی، فیلد ناشناخته و شناسه نامعتبر رد می‌شوند", () => {
    assert.equal(parseSpeechFluencyInput(baseInput({ status: "DRAFT" })), null);
    assert.equal(parseSpeechFluencyInput(baseInput({ userId: "ckuser00000000000000000" })), null);
    assert.equal(parseSpeechFluencyInput(baseInput({ patientId: "bad" })), null);
    assert.equal(parseSpeechFluencyInput(baseInput({ notes: "x".repeat(2001) })), null);
    assert.equal(parseSpeechFluencyInput(baseInput({ notes: 123 })), null);
    assert.equal(parseSpeechFluencyInput(null), null);
  });
});

describe("محاسبه خلاصه و ذخیره نتیجه", () => {
  it("۸. خلاصه دقیقاً از مشاهدات محاسبه می‌شود", () => {
    const summary = computeSpeechFluencySummary(validPerformance());
    // 6 + 3 + 2 = 11 رویداد لکنت؛ 4 + 5 = 9 ناروانی دیگر
    assert.equal(summary.stutteredEvents, 11);
    assert.equal(summary.otherDisfluencies, 9);
    // 200 / 120 * 60 = 100 واژه در دقیقه
    assert.equal(summary.wordsPerMinute, 100);
    // 11 / 200 * 100 = 5.5 درصد
    assert.equal(summary.disfluencyPercent, 5.5);

    const zero = computeSpeechFluencySummary({
      durationSeconds: 60,
      wordsSpoken: 0,
      repetitions: 0,
      prolongations: 0,
      blocks: 0,
      interjections: 0,
      revisions: 0,
    });
    assert.deepEqual(zero, {
      stutteredEvents: 0,
      otherDisfluencies: 0,
      wordsPerMinute: 0,
      disfluencyPercent: 0,
    });
  });

  it("۹. نتیجه‌ی ساخته‌شده پس از بازیابی معتبر است", () => {
    const payload = parseSpeechFluencyInput(baseInput());
    assert.ok(payload);
    const stored = buildSpeechFluencyStored(
      payload!,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const parsed = parseSpeechFluencyStored(stored);
    assert.ok(parsed);
    assert.deepEqual(parsed?.performance, payload!.performance);
    assert.deepEqual(parsed?.ratings, payload!.ratings);
    assert.deepEqual(parsed?.summary, computeSpeechFluencySummary(payload!.performance));
    assert.equal(parsed?.sample.id, SAMPLE.id);
    assert.equal(parsed?.overallSeverity, 2);
    assert.equal(parsed?.assessedAt, "2026-01-01T00:00:00.000Z");
    assert.deepEqual(parsed?.evaluator, EVALUATOR);
  });

  it("۱۰. خلاصه‌ی دستکاری‌شده نادیده گرفته و دوباره محاسبه می‌شود", () => {
    const payload = parseSpeechFluencyInput(baseInput())!;
    const stored = buildSpeechFluencyStored(
      payload,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const tampered = {
      ...stored,
      summary: {
        stutteredEvents: 999,
        otherDisfluencies: 999,
        wordsPerMinute: 999,
        disfluencyPercent: 999,
      },
    };
    const parsed = parseSpeechFluencyStored(tampered);
    assert.ok(parsed);
    assert.notDeepEqual(parsed?.summary, tampered.summary);
    assert.deepEqual(parsed?.summary, computeSpeechFluencySummary(stored.performance));
  });

  it("۱۱. کلید، نسخه، نمونه، هویت ارزیاب و زمان نامعتبر رد می‌شوند", () => {
    const stored = buildSpeechFluencyStored(
      parseSpeechFluencyInput(baseInput())!,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const mutations: Record<string, unknown>[] = [
      { ...stored, key: "reading-aloud" },
      { ...stored, version: 2 },
      { ...stored, sample: { ...stored.sample, id: "S9" } },
      { ...stored, sample: { ...stored.sample, label: "جعلی" } },
      { ...stored, evaluator: { ...stored.evaluator, kind: "OTHER" } },
      { ...stored, evaluator: { ...stored.evaluator, clinicianUserId: "bad" } },
      { ...stored, assessedAt: "not-a-date" },
      { ...stored, totalScore: 12 },
    ];
    for (const mutation of mutations) {
      assert.equal(parseSpeechFluencyStored(mutation), null);
    }
  });
});

describe("کنترل‌های ساختاری و ایمنی", () => {
  it("۱۲. کاتالوگ و اسکریپت فعال‌سازی، آزمون را AVAILABLE می‌کنند", () => {
    const catalog = readSource("../src/data/speech-catalog.ts");
    const block = catalog.match(/slug: "speech-fluency",[\s\S]*?\n  \},/);
    assert.ok(block, "بلوک speech-fluency در کاتالوگ پیدا نشد");
    assert.match(block![0], /status: "AVAILABLE"/);
    assert.match(block![0], /implementationPath: "\/speech\/speech-fluency"/);

    const activate = readSource("../scripts/activate-speech.ts");
    assert.match(activate, /slug: "speech-fluency"/);
  });

  it("۱۳. سرور فقط create می‌کند و به میکروفون یا صوت خام دسترسی ندارد", () => {
    const server = readSource("../src/server/speech-fluency.ts");
    assert.match(server, /speechResult\.create/);
    assert.doesNotMatch(server, /speechResult\.update/);
    assert.doesNotMatch(server, /MediaRecorder|getUserMedia|AudioContext/);

    const ui = [
      readSource("../src/components/speech/SpeechFluencyRunner.tsx"),
      readSource("../src/components/speech/SpeechFluencyReport.tsx"),
    ].join("\n");
    assert.doesNotMatch(ui, /MediaRecorder|getUserMedia|AudioContext/);
  });
});
