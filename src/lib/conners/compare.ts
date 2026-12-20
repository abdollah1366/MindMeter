/**
 * مقایسه توصیفی والد–معلم روی نمره استاندارد (T) — هرگز روی نمره خام،
 * هرگز میانگین تشخیصی، و هرگز تفسیر اختلاف به‌عنوان بی‌اعتباری پاسخ‌دهنده.
 */
import { CONNERS_COMMON_COMPARE_KEYS } from "./types";
import type { ConnersScaleScore } from "./scoring";

export type ConnersCompareRow = {
  key: string;
  title: string;
  parentT: number | null;
  teacherT: number | null;
  parentBand: string | null;
  teacherBand: string | null;
  /** اختلاف توصیفی (معلم منهای والد)؛ فقط وقتی هر دو T موجود باشند */
  diffT: number | null;
};

function byKey(scores: ConnersScaleScore[], key: string): ConnersScaleScore | undefined {
  return scores.find((s) => s.key === key);
}

export function compareParentTeacher(
  parentScores: ConnersScaleScore[],
  teacherScores: ConnersScaleScore[],
): ConnersCompareRow[] {
  return CONNERS_COMMON_COMPARE_KEYS.map((key) => {
    const p = byKey(parentScores, key);
    const t = byKey(teacherScores, key);
    const parentT = p?.tScore ?? null;
    const teacherT = t?.tScore ?? null;
    return {
      key,
      title: p?.title ?? t?.title ?? key,
      parentT,
      teacherT,
      parentBand: p?.bandLabel ?? null,
      teacherBand: t?.bandLabel ?? null,
      diffT: parentT !== null && teacherT !== null ? Math.round((teacherT - parentT) * 10) / 10 : null,
    };
  });
}

/**
 * متن توصیفی خنثی برای اختلاف‌ها: تفاوت مشاهده در خانه و مدرسه را توصیف می‌کند
 * و هیچ‌یک از دو پاسخ‌دهنده را بی‌اعتبار یا دروغ‌گو معرفی نمی‌کند.
 */
export function describeParentTeacherDifferences(rows: ConnersCompareRow[]): string[] {
  const notes: string[] = [];
  for (const r of rows) {
    if (r.diffT === null) continue;
    if (Math.abs(r.diffT) < 5) {
      notes.push(`در شاخص «${r.title}» نمره استاندارد والد و معلم نزدیک به هم است.`);
    } else if (r.diffT >= 5) {
      notes.push(`در شاخص «${r.title}» نمره استاندارد گزارش معلم بالاتر از گزارش والد است؛ ممکن است رفتار در محیط مدرسه برجسته‌تر مشاهده شود.`);
    } else {
      notes.push(`در شاخص «${r.title}» نمره استاندارد گزارش والد بالاتر از گزارش معلم است؛ ممکن است رفتار در محیط خانه برجسته‌تر مشاهده شود.`);
    }
  }
  if (!notes.length) {
    notes.push("برای مقایسه، هر دو فرم باید نمره استاندارد معتبر داشته باشند.");
  }
  return notes;
}
