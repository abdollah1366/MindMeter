/**
 * تطبیق پاسخ با اهداف روبریک (فاز ۴): حافظه، توالی عددی و جهت‌یابی.
 *
 * اهداف (expected) همیشه از RubricConfig نسخه‌ی مجاز می‌آیند؛ در نسخه‌ی
 * نمایشی برای اغلب قلم‌ها هدف تعریف نشده و نتیجه‌ی تطبیق null است
 * (پیشنهادی ساخته نمی‌شود). جهت‌یابی زمانی (تاریخ/ماه/سال/روز) از تاریخ
 * اجرا محاسبه می‌شود و به محتوای دارای حق نشر نیاز ندارد.
 */

import { normalizePersianText, tokenizePersian } from "../normalize-fa";

export type MemoryMatchResult = {
  correctCount: number;
  missedTokens: string[];
  extraTokens: string[];
  orderPreserved: boolean;
};

/** تطبیق چندگانه‌ی (multiset) واژه‌ها با حفظ ترتیب نسبی پاسخ‌های درست. */
export function matchMemoryResponse(expectedTokens: readonly string[], recalledTokens: readonly string[]): MemoryMatchResult {
  const remainingExpected = [...expectedTokens];
  const correctSequence: string[] = [];
  const extraTokens: string[] = [];
  for (const token of recalledTokens) {
    const index = remainingExpected.indexOf(token);
    if (index >= 0) {
      remainingExpected.splice(index, 1);
      correctSequence.push(token);
    } else {
      extraTokens.push(token);
    }
  }
  const expectedCorrectOrder = expectedTokens.filter((token) => correctSequence.includes(token));
  // ترتیب حفظ شده اگر توالی درست‌ها دقیقاً زیرتوالیِ مرتب از اهداف باشد.
  let cursor = 0;
  let orderPreserved = true;
  for (const token of correctSequence) {
    const found = expectedTokens.indexOf(token, cursor);
    if (found < 0) {
      orderPreserved = false;
      break;
    }
    cursor = found + 1;
  }
  void expectedCorrectOrder;
  return {
    correctCount: correctSequence.length,
    missedTokens: remainingExpected,
    extraTokens,
    orderPreserved,
  };
}

export type NumericSequenceMatch = {
  exact: boolean;
  correctPositions: number;
  firstMismatchIndex: number | null;
};

export function matchNumericSequence(expected: readonly number[], recalled: readonly number[]): NumericSequenceMatch {
  let correctPositions = 0;
  let firstMismatchIndex: number | null = null;
  const length = Math.max(expected.length, recalled.length);
  for (let i = 0; i < length; i++) {
    if (expected[i] === recalled[i]) correctPositions++;
    else if (firstMismatchIndex === null) firstMismatchIndex = i;
  }
  return { exact: expected.length === recalled.length && firstMismatchIndex === null, correctPositions, firstMismatchIndex };
}

export type OrientationKind = "date" | "month" | "year" | "day" | "place" | "city";

export type OrientationMatchResult = {
  matched: boolean | null;
  expectedTokens: string[];
};

/**
 * تطبیق پاسخ جهت‌یابی با امروز (تاریخ اجرا).
 * برای place/city هدف در روبریک مجاز تعریف می‌شود؛ بدون آن matched=null است.
 */
export function matchOrientationAnswer(
  kind: OrientationKind,
  answerTokens: readonly string[],
  atDate: Date,
  expectedFromRubric?: readonly string[] | null,
): OrientationMatchResult {
  if (kind === "place" || kind === "city") {
    if (!expectedFromRubric?.length) return { matched: null, expectedTokens: [] };
    const normalizedExpected = expectedFromRubric.map((token) => normalizePersianText(token));
    return { matched: answerTokens.some((token) => normalizedExpected.includes(token)), expectedTokens: normalizedExpected };
  }

  let expectedTokens: string[] = [];
  const formatter = new Intl.DateTimeFormat("fa-IR", kind === "year" ? { year: "numeric" } : kind === "month" ? { month: "long" } : kind === "day" ? { weekday: "long" } : { day: "numeric" });
  const parts = formatter.formatToParts(atDate);
  for (const part of parts) {
    if (part.type === "literal") continue;
    const normalized = normalizePersianText(part.value);
    if (normalized) expectedTokens.push(...tokenizePersian(normalized));
  }
  if (kind === "date") {
    // day-of-month به رقم لاتین هم پذیرفته شود (نرمال‌سازی پاسخ آن را می‌سازد).
    expectedTokens = [...new Set([...expectedTokens, String(atDate.getDate())])];
  }
  const matched = expectedTokens.length > 0 && answerTokens.some((token) => expectedTokens.includes(token));
  return { matched, expectedTokens };
}
