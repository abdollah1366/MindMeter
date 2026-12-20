/**
 * تولید پیش‌نویس تفسیر توصیفی برای کانرز — صرفاً از روی نمرات موتور قطعی.
 *
 * این مولد «هوش مصنوعی» نیست: قالب‌های متنی ثابت روی نمرات T و باندها اعمال می‌شوند،
 * هیچ نمره‌ای را تغییر نمی‌دهد، تشخیص قطعی نمی‌دهد و نیازمند بازبینی و تأیید
 * متخصص است (وضعیت DRAFT تا تأیید). ارسال داده به سرویس خارجی در این مسیر وجود ندارد.
 */
import { DEMO_DISCLAIMER, type ConnersRespondentType } from "./types";
import type { ConnersScaleScore } from "./scoring";
import { describeParentTeacherDifferences, type ConnersCompareRow } from "./compare";

export type ConnersInterpretationContent = {
  generatedBy: "deterministic-template-v1";
  summary: string;
  elevatedScales: { key: string; title: string; tScore: number | null; bandLabel: string | null }[];
  comparisonNote: string | null;
  longitudinalNote: string | null;
  followUpSuggestions: string[];
  limitations: string[];
};

const RESPONDENT_LABEL: Record<ConnersRespondentType, string> = {
  PARENT: "والد/سرپرست",
  TEACHER: "معلم",
  SELF: "خود فرد",
};

export function buildDeterministicInterpretation(args: {
  testTitle: string;
  respondentType: ConnersRespondentType;
  scores: ConnersScaleScore[];
  licenseStatus: string;
  complete: boolean;
  ageOutOfRange: boolean;
  comparisonRows?: ConnersCompareRow[] | null;
  longitudinalSummary?: string | null;
}): ConnersInterpretationContent {
  const elevated = args.scores
    .filter((s) => s.tScore !== null && (s.bandKey === "ELEVATED" || s.bandKey === "VERY_ELEVATED"))
    .map((s) => ({ key: s.key, title: s.title, tScore: s.tScore, bandLabel: s.bandLabel }));

  const scoredCount = args.scores.filter((s) => s.raw !== null).length;
  const summaryParts: string[] = [
    `این پیش‌نویس بر اساس فرم «${args.testTitle}» و پاسخ ${RESPONDENT_LABEL[args.respondentType]} تهیه شده است.`,
  ];
  if (!args.complete) {
    summaryParts.push(
      `برخی شاخص‌ها ناقص‌اند (نمره کامل برای ${scoredCount} شاخص ثبت شده است)؛ تفسیر شاخص‌های ناقص ممکن نیست و پاسخ‌های ناقص صفر محاسبه نشده‌اند.`,
    );
  }
  if (elevated.length) {
    summaryParts.push(
      `شاخص‌های «${elevated.map((e) => e.title).join("»، «")}» در محدوده افزایش‌یافته قرار گرفته‌اند و نیازمند بررسی بالینی تکمیلی‌اند.`,
    );
  } else if (args.scores.some((s) => s.tScore !== null)) {
    summaryParts.push("هیچ شاخصی در محدوده افزایش‌یافته (نمایشی) قرار نگرفته است.");
  } else {
    summaryParts.push("برای این اجرا نمره استاندارد معتبری در دسترس نیست.");
  }
  if (args.ageOutOfRange) {
    summaryParts.push("سن آزمودنی خارج از محدوده هنجاری این نسخه نمایشی است؛ نمرات استاندارد اعمال نشده‌اند.");
  }

  const comparisonNote = args.comparisonRows?.length
    ? describeParentTeacherDifferences(args.comparisonRows).join(" ")
    : null;

  const limitations: string[] = [
    "این پیش‌نویس جایگزین مصاحبه و قضاوت بالینی نیست و به‌تنهایی مبنای تشخیص اختلال نقص توجه/بیش‌فعالی قرار نمی‌گیرد.",
    "نمرات خام دو فرم والد و معلم مستقیماً با هم مقایسه نمی‌شوند؛ مقایسه صرفاً روی نمره استاندارد است.",
  ];
  if (args.licenseStatus === "DEMO_ONLY") limitations.unshift(DEMO_DISCLAIMER);

  return {
    generatedBy: "deterministic-template-v1",
    summary: summaryParts.join(" "),
    elevatedScales: elevated,
    comparisonNote,
    longitudinalNote: args.longitudinalSummary ?? null,
    followUpSuggestions: [
      "بررسی شاخص‌های افزایش‌یافته در مصاحبه بالینی و مشاهده مستقیم رفتار",
      "هماهنگی اطلاعات خانه و مدرسه پیش از هر تصمیم‌گیری",
      "در صورت نیاز، ارزیابی تکمیلی با ابزارهای مکمل و بررسی عوامل همراه (خواب، اضطراب، یادگیری)",
    ],
    limitations,
  };
}
