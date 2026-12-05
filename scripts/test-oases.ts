/**
 * تست‌های واحد ثبت ارزیابی تأثیر لکنت (OASES).
 * فقط اعتبارسنجی payload، حفظ نمره‌های رسمی و کنترل‌های ساختاری بررسی می‌شوند.
 * هیچ گویه‌ی رسمی، میکروفون، سرویس خارجی یا دیتابیس لازم نیست.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  OASES_FORMS,
  OASES_SCORE_MAX,
  OASES_SCORE_MIN,
  OASES_SECTIONS,
  type OasesStoredResult,
} from "../src/lib/speech/oases-types";
import {
  buildOasesStored,
  parseOasesInput,
  parseOasesStored,
} from "../src/lib/speech/oases-payload";

const VALID_PATIENT = "ckpatient0000000000000000";
const EVALUATOR = {
  clinicianProfileId: "ckprofile0000000000000000",
  clinicianUserId: "ckuser00000000000000000",
  kind: "PSYCHOLOGIST" as const,
};
const FORM = OASES_FORMS[0];

function validSections(): { id: string; label: string; score: number }[] {
  const scores = [2.4, 3.1, 2.8, 2.2];
  return OASES_SECTIONS.map((section, index) => ({
    id: section.id,
    label: section.label,
    score: scores[index],
  }));
}

function baseInput(overrides: Record<string, unknown> = {}) {
  return {
    patientId: VALID_PATIENT,
    formId: FORM.id,
    sections: validSections(),
    overallScore: 2.6,
    notes: "تأثیر بیشتر در موقعیت‌های کاری",
    status: "FINAL",
    ...overrides,
  };
}

function readSource(file: string) {
  return readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");
}

describe("ساختار ثبت OASES", () => {
  it("۱. سه نسخه‌ی فرم و چهار بخش با مقیاس ۱ تا ۵ وجود دارد", () => {
    assert.deepEqual(
      OASES_FORMS.map((form) => form.id),
      ["A", "T", "S"],
    );
    assert.deepEqual(
      OASES_FORMS.map((form) => form.itemCount),
      [100, 80, 60],
    );
    for (const form of OASES_FORMS) {
      assert.ok(form.label);
    }
    assert.deepEqual(
      OASES_SECTIONS.map((section) => section.id),
      ["I", "II", "III", "IV"],
    );
    assert.equal(OASES_SECTIONS.length, 4);
    assert.equal(OASES_SCORE_MIN, 1);
    assert.equal(OASES_SCORE_MAX, 5);
  });

  it("۲. ورودی معتبر پذیرفته می‌شود و نمره‌ها بدون تغییر حفظ می‌شوند", () => {
    const payload = parseOasesInput(baseInput());
    assert.ok(payload);
    assert.equal(payload?.patientId, VALID_PATIENT);
    assert.equal(payload?.form.id, FORM.id);
    assert.deepEqual(payload?.sections, validSections());
    assert.equal(payload?.overallScore, 2.6);
  });
});

describe("اعتبارسنجی نمره‌ها", () => {
  it("۳. نمره‌های خارج از محدوده، غیرعدد یا با بیش از دو رقم اعشار رد می‌شوند", () => {
    for (const bad of [0.99, 5.01, Number.NaN, Number.POSITIVE_INFINITY, "2.5", 2.345]) {
      const sections = validSections();
      sections[0] = { ...sections[0], score: bad as number };
      assert.equal(parseOasesInput(baseInput({ sections })), null);
    }
    for (const bad of [0.5, 5.5, Number.NaN, "3", 3.141]) {
      assert.equal(parseOasesInput(baseInput({ overallScore: bad })), null);
    }
  });

  it("۴. فیلد اضافی یا ناقص رد می‌شود", () => {
    const sections = validSections();
    (sections[0] as Record<string, unknown>).extra = 1;
    assert.equal(parseOasesInput(baseInput({ sections })), null);

    const incomplete = validSections();
    delete (incomplete[1] as Record<string, unknown>).score;
    assert.equal(parseOasesInput(baseInput({ sections: incomplete })), null);

    assert.equal(parseOasesInput(baseInput({ userId: "ckuser00000000000000000" })), null);
  });

  it("۵. نسخه‌ی ناشناخته، بخش دستکاری‌شده و بخش تکراری رد می‌شوند", () => {
    assert.equal(parseOasesInput(baseInput({ formId: "X" })), null);

    const alteredId = validSections();
    alteredId[0] = { ...alteredId[0], id: "V" };
    assert.equal(parseOasesInput(baseInput({ sections: alteredId })), null);

    const alteredLabel = validSections();
    alteredLabel[0] = { ...alteredLabel[0], label: "برچسب جعلی" };
    assert.equal(parseOasesInput(baseInput({ sections: alteredLabel })), null);

    const duplicate = validSections();
    duplicate[1] = { ...duplicate[0] };
    assert.equal(parseOasesInput(baseInput({ sections: duplicate })), null);

    assert.equal(
      parseOasesInput(baseInput({ sections: validSections().slice(0, -1) })),
      null,
    );
  });

  it("۶. وضعیت غیرنهایی، شناسه‌ی نامعتبر و متن بلند رد می‌شوند", () => {
    assert.equal(parseOasesInput(baseInput({ status: "DRAFT" })), null);
    assert.equal(parseOasesInput(baseInput({ patientId: "bad" })), null);
    assert.equal(parseOasesInput(baseInput({ notes: "x".repeat(2001) })), null);
    assert.equal(parseOasesInput(baseInput({ notes: 123 })), null);
    assert.equal(parseOasesInput(null), null);
  });
});

describe("ذخیره و بازیابی نتیجه", () => {
  it("۷. نتیجه‌ی ساخته‌شده پس از بازیابی معتبر است", () => {
    const payload = parseOasesInput(baseInput());
    assert.ok(payload);
    const stored = buildOasesStored(
      payload!,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const parsed = parseOasesStored(stored);
    assert.ok(parsed);
    assert.deepEqual(parsed?.sections, payload!.sections);
    assert.equal(parsed?.overallScore, 2.6);
    assert.deepEqual(parsed?.form, {
      id: FORM.id,
      label: FORM.label,
      itemCount: FORM.itemCount,
    });
    assert.equal(parsed?.assessedAt, "2026-01-01T00:00:00.000Z");
    assert.deepEqual(parsed?.evaluator, EVALUATOR);
  });

  it("۸. نمره‌ی کل بازمحاسبه نمی‌شود و هیچ شدت یا آستانه‌ای ساخته نمی‌شود", () => {
    const payload = parseOasesInput(baseInput({ overallScore: 4.2 }))!;
    const stored = buildOasesStored(
      payload,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    // میانگین بخش‌ها ۲.۶۲۵ است، اما نمره‌ی کل باید همان مقدار رسمی ۴.۲ بماند.
    assert.equal(stored.overallScore, 4.2);
    assert.deepEqual(Object.keys(stored).sort(), [
      "assessedAt",
      "evaluator",
      "form",
      "key",
      "notes",
      "overallScore",
      "sections",
      "version",
    ]);
    assert.equal("totalScore" in stored, false);
    assert.equal("severity" in stored, false);
    assert.equal("impactRating" in stored, false);
  });

  it("۹. کلید، نسخه، فرم، نمره، هویت ارزیاب و زمان نامعتبر رد می‌شوند", () => {
    const stored = buildOasesStored(
      parseOasesInput(baseInput())!,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    const mutations: Record<string, unknown>[] = [
      { ...stored, key: "speech-fluency" },
      { ...stored, version: 2 },
      { ...stored, form: { ...stored.form, itemCount: 999 } },
      { ...stored, form: { ...stored.form, label: "جعلی" } },
      { ...stored, overallScore: 6 },
      {
        ...stored,
        sections: stored.sections.map((section, index) =>
          index === 0 ? { ...section, score: 0.5 } : section,
        ),
      },
      { ...stored, evaluator: { ...stored.evaluator, kind: "OTHER" } },
      { ...stored, evaluator: { ...stored.evaluator, clinicianUserId: "bad" } },
      { ...stored, assessedAt: "not-a-date" },
      { ...stored, severity: "MILD" },
    ];
    for (const mutation of mutations) {
      assert.equal(parseOasesStored(mutation), null);
    }
  });
});

describe("کنترل‌های ساختاری و حقوقی", () => {
  it("۱۰. کاتالوگ و اسکریپت فعال‌سازی، آزمون را AVAILABLE و دارای بررسی حقوقی می‌کنند", () => {
    const catalog = readSource("../src/data/speech-catalog.ts");
    const block = catalog.match(/slug: "oases",[\s\S]*?\n  \},/);
    assert.ok(block, "بلوک oases در کاتالوگ پیدا نشد");
    assert.match(block![0], /status: "AVAILABLE"/);
    assert.match(block![0], /requiresRightsReview: true/);
    assert.match(block![0], /implementationPath: "\/speech\/oases"/);

    const activate = readSource("../scripts/activate-speech.ts");
    assert.match(activate, /slug: "oases"/);
  });

  it("۱۱. سرور فقط create می‌کند و به میکروفون یا صوت خام دسترسی ندارد", () => {
    const server = readSource("../src/server/oases.ts");
    assert.match(server, /speechResult\.create/);
    assert.doesNotMatch(server, /speechResult\.update/);
    assert.doesNotMatch(server, /MediaRecorder|getUserMedia|AudioContext/);

    const ui = [
      readSource("../src/components/speech/OasesRunner.tsx"),
      readSource("../src/components/speech/OasesReport.tsx"),
    ].join("\n");
    assert.doesNotMatch(ui, /MediaRecorder|getUserMedia|AudioContext/);
  });

  it("۱۲. گویه‌های رسمی OASES در کد بازتولید نشده‌اند", () => {
    const types = readSource("../src/lib/speech/oases-types.ts");
    assert.doesNotMatch(types, /گویه‌ی\s*[۰-۹0-9]/);
    const payload = readSource("../src/lib/speech/oases-payload.ts");
    assert.doesNotMatch(payload, /question|itemText/i);
    const stored: OasesStoredResult = buildOasesStored(
      parseOasesInput(baseInput())!,
      EVALUATOR,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    assert.deepEqual(
      stored.sections.map((section) => section.id),
      ["I", "II", "III", "IV"],
    );
  });
});
