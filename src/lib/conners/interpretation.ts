/**
 * تولید پیش‌نویس تفسیر توصیفی برای کانرز — صرفاً از روی نمرات و پاسخ‌های واقعی همان اجرا.
 *
 * این مولد «هوش مصنوعی» خارجی نیست: قالب‌های متنی ثابت روی داده‌های واقعی اعمال می‌شوند،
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
  // بخش‌های توسعه‌یافته گزارش تخصصی (همه از داده واقعی همان اجرا پر می‌شوند)
  profileSummary?: string;
  perScaleAnalyses?: { key: string; title: string; domains: string[]; topItemIds: number[] }[];
  homeOrSchoolNotes?: string[];
  executiveNotes?: string[] | null;
  parentSuggestions?: string[];
  teacherSuggestions?: string[];
  specialistSuggestions?: string[];
};

export type ConnersItemInput = { itemId: number; score: number; scaleKey: string };

export const SCALE_DOMAINS: Record<string, { title: string; domains: string[] }> = {
  oppositional: {
    title: "رفتار مقابله‌ای و نافرمانی",
    domains: ["مخالفت با درخواست‌ها", "تحریک‌پذیری", "تعارض با والدین یا معلمان", "کنترل هیجانی", "واکنش به محدودیت‌ها", "مشکلات رفتاری گزارش‌شده"],
  },
  cognitive_problems: {
    title: "مشکلات شناختی و نقص توجه",
    domains: ["تمرکز", "توجه پایدار", "حواس‌پرتی", "فراموشکاری", "سازمان‌دهی تکالیف", "تکمیل وظایف", "عملکرد تحصیلی", "مدیریت فعالیت‌ها"],
  },
  hyperactivity: {
    title: "بیش‌فعالی",
    domains: ["بی‌قراری", "فعالیت حرکتی", "دشواری در نشستن", "کنترل رفتار", "تحمل انتظار", "تکانشگری"],
  },
  inattention: {
    title: "کمبود توجه",
    domains: ["توجه پایدار و تمرکز", "حواس‌پرتی", "فراموشکاری", "سازمان‌دهی فعالیت‌ها", "مدیریت زمان", "تکمیل وظایف", "توجه به جزئیات"],
  },
  hyperactivity_impulsivity: {
    title: "بیش‌فعالی و تکانشگری",
    domains: ["بی‌قراری و فعالیت حرکتی", "پرحرفی", "کنترل تکانه", "تحمل انتظار", "قطع صحبت دیگران", "دشواری در انجام فعالیت‌های آرام"],
  },
  adhd_index: {
    title: "شاخص ADHD",
    domains: ["الگوی کلی نشانه‌های مرتبط با ADHD بر اساس گویه‌های این شاخص بررسی می‌شود و باید در کنار سایر شاخص‌ها و مصاحبه بالینی تفسیر شود."],
  },
  classroom_behavior: {
    title: "رفتار در کلاس",
    domains: ["ناآرامی و بی‌قراری در کلاس", "سر و صدا و مزاحمت برای دیگران", "بی‌توجهی و ناتمام گذاشتن کارها", "حساسیت و تغییر خلق", "گریه و رفتار انفجاری", "خرابکاری، دروغ و دزدی"],
  },
  group_participation: {
    title: "مشارکت گروهی",
    domains: ["کناره‌گیری از گروه همسالان", "پذیرفته شدن در گروه", "اثرپذیری زیاد از دیگران", "حس بازی عادلانه و نقش در گروه", "کنار آمدن با همکلاسی‌ها", "رابطه با دیگران در گروه"],
  },
  attitude_to_authority: {
    title: "نگرش به مراجع قدرت",
    domains: ["مقاومت و نپذیرفتن قواعد", "بی‌ادبی و لجبازی", "تسلیم، ترس و خجالت در برابر اقتدار", "نیاز زیاد به توجه معلم", "همکاری نکردن با معلم", "مشکل حضور در مدرسه"],
  },
  total_score: {
    title: "نمره کل مقیاس درجه‌بندی کانرز",
    domains: ["مجموع مشکلات رفتاری گزارش‌شده در همه حیطه‌ها؛ باید در کنار نمره هر حیطه (میانگین گویه هر حیطه) و مصاحبه بالینی تفسیر شود و به‌تنهایی مبنای تشخیص نیست."],
  },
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
  items?: ConnersItemInput[];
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

  // تحلیل اختصاصی شاخص‌ها بر اساس گویه‌های پرامتیاز همان اجرا
  const perScaleAnalyses = args.scores
    .map((s) => {
      const meta = SCALE_DOMAINS[s.key];
      if (!meta) return null;
      const topItemIds = (args.items ?? [])
        .filter((it) => it.scaleKey === s.key && it.score >= 2)
        .sort((a, b) => b.score - a.score || a.itemId - b.itemId)
        .slice(0, 4)
        .map((it) => it.itemId);
      return { key: s.key, title: meta.title, domains: meta.domains, topItemIds };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const hasCognitiveElevation = elevated.some((e) => e.key === "cognitive_problems" || e.key === "inattention");
  const homeOrSchoolNotes: string[] = [];
  if (args.respondentType === "PARENT") {
    homeOrSchoolNotes.push("گزارش والد تصویری از رفتار در محیط خانه و تعامل با خانواده ارائه می‌دهد؛ بررسی انطباق آن با مشاهده مدرسه به تفسیر دقیق‌تر کمک می‌کند.");
  }
  if (args.respondentType === "TEACHER") {
    homeOrSchoolNotes.push("گزارش معلم تصویری از رفتار در محیط آموزشی و تعامل با همسالان ارائه می‌دهد؛ بررسی انطباق آن با مشاهده خانه به تفسیر دقیق‌تر کمک می‌کند.");
  }
  if (args.respondentType === "SELF") {
    homeOrSchoolNotes.push("خودگزارشی فرد بزرگسال باید در کنار اطلاعات تکمیلی و سابقه عملکرد روزانه تفسیر شود.");
  }

  const profileSummary = elevated.length
    ? `نیمرخ این اجرا برجسته‌شدن شاخص‌های ${elevated.map((e) => e.title).join("، ")} را نشان می‌دهد${args.items?.some((i) => i.score === 3) ? " و چند گویه با پاسخ ۳ (کاملاً درست است) در مرکز نیمرخ قرار دارند" : ""}.`
    : "در این اجرا شاخصی در محدوده افزایش‌یافته قرار نگرفت.";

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
    profileSummary,
    perScaleAnalyses,
    homeOrSchoolNotes,
    executiveNotes: hasCognitiveElevation
      ? ["با توجه به برجستگی شاخص توجه، بررسی عملکرد اجرایی (سازمان‌دهی، شروع و پی‌گیری تکالیف، مدیریت زمان) در مصاحبه بالینی پیشنهاد می‌شود."]
      : null,
    parentSuggestions:
      args.respondentType === "SELF"
        ? []
        : ["ساختار روزانه منظم برای تکالیف و فعالیت‌ها", "دستورالعمل‌های کوتاه و یک‌مرحله‌ای", "ثبت مشاهده‌های روزانه از رفتارهای هدف و تقویت رفتار مثبت"],
    teacherSuggestions:
      args.respondentType === "SELF"
        ? []
        : ["نشستن نزدیک به معلم و دور از عوامل حواس‌پرتی", "تقسیم تکالیف طولانی به بخش‌های کوتاه با بازخورد فوری", "برنامه روشن برای شروع، ادامه و پایان فعالیت‌ها"],
    specialistSuggestions: [
      "مصاحبه بالینی تکمیلی درباره شاخص‌های افزایش‌یافته",
      "بررسی تکمیل فرم مقابل (والد/معلم) در صورت نبود آن",
      "در صورت نیاز، ارجاع برای ارزیابی عصب‌روان‌شناختی توجه و عملکرد اجرایی",
    ],
  };
}
