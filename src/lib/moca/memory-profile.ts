/**
 * پروفایل حافظه (فاز ۱۳) — تجمیع خالص از پاسخ‌های ذخیره‌شده‌ی جلسه.
 *
 * تأخیر واقعی یادآوری از مُهرهای زمانی رویدادها می‌آید (فاز ۱۱). انطباق با
 * پروتکل فقط وقتی قابل قضاوت است که پروتکل مجاز زمان‌بندی را بدهد؛ این تابع
 * هیچ آستانه بالینی اختراع نمی‌کند — انحراف‌ها فقط «داده‌ی ناقص/وقفه» هستند.
 */

export type MemoryResponseInput = {
  itemKey: string;
  domain: string;
  missing: boolean;
  rawResponseJson: string;
};

export type MemoryProfile = {
  learningTrials: { itemKey: string; present: boolean; missing: boolean; recordedAt: string | null }[];
  spontaneousRecall: { present: boolean; recordedAt: string | null } | null;
  cuedRecall: { present: boolean } | null;
  recallDelayMs: number | null;
  deviations: string[];
};

function parseRaw(json: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function recordsOf(raw: Record<string, unknown>): Record<string, unknown>[] {
  const records = raw.verbalRecords;
  return Array.isArray(records) ? (records.filter((r) => r && typeof r === "object") as Record<string, unknown>[]) : [];
}

function recordedAtMs(rec: Record<string, unknown>): number | null {
  const ts = rec.recordedAt;
  if (typeof ts !== "string") return null;
  const parsed = Date.parse(ts);
  return Number.isFinite(parsed) ? parsed : null;
}

export function buildMemoryProfile(
  responses: readonly MemoryResponseInput[],
  opts: { interruptionFlagged?: boolean } = {},
): MemoryProfile {
  const trials: MemoryProfile["learningTrials"] = ["registration-trial-1", "registration-trial-2", "registration-trial-3"].map(
    (itemKey) => {
      const response = responses.find((r) => r.itemKey === itemKey);
      const records = response ? recordsOf(parseRaw(response.rawResponseJson)) : [];
      const stamps = records.map(recordedAtMs).filter((v): v is number => v !== null);
      return {
        itemKey,
        present: Boolean(response),
        missing: response ? response.missing : true,
        recordedAt: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
      };
    },
  );

  const recallResponses = responses.filter((r) => r.itemKey.startsWith("delayed-recall"));
  let spontaneous: MemoryProfile["spontaneousRecall"] = null;
  let cued: MemoryProfile["cuedRecall"] = null;
  for (const response of recallResponses) {
    for (const rec of recordsOf(parseRaw(response.rawResponseJson))) {
      if (rec.cueLevel === "spontaneous" && !spontaneous) {
        const ts = recordedAtMs(rec);
        spontaneous = { present: true, recordedAt: ts !== null ? new Date(ts).toISOString() : null };
      }
      if ((rec.cueLevel === "category" || rec.cueLevel === "multiple-choice") && !cued) {
        cued = { present: true };
      }
    }
  }

  const storedDelays = recallResponses
    .map((r) => parseRaw(r.rawResponseJson).recallDelayMs)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const lastTrialAt = trials.reduce<number | null>((max, t) => {
    if (!t.recordedAt) return max;
    const ts = Date.parse(t.recordedAt);
    return max === null ? ts : Math.max(max, ts);
  }, null);
  const spontaneousAt = spontaneous?.recordedAt ? Date.parse(spontaneous.recordedAt) : null;
  const recallDelayMs =
    storedDelays.length > 0
      ? storedDelays[0]
      : lastTrialAt !== null && spontaneousAt !== null && spontaneousAt >= lastTrialAt
        ? spontaneousAt - lastTrialAt
        : null;

  const deviations: string[] = [];
  for (const trial of trials) {
    if (!trial.present) deviations.push(`${trial.itemKey}: پاسخ ثبت نشده است`);
    else if (trial.missing) deviations.push(`${trial.itemKey}: تلاش غایب ثبت شده است`);
  }
  if (!spontaneous) deviations.push("یادآوری خودانگیخته ثبت نشده است");
  if (recallDelayMs === null) deviations.push("تأخیر یادآوری قابل محاسبه نیست (مُهر زمانی غایب) — صفر فرض نمی‌شود");
  if (opts.interruptionFlagged) deviations.push("وقفه‌ی فنی در جلسه پرچم خورده است؛ زمان‌بندی استاندارد قابل تأیید نیست");

  return { learningTrials: trials, spontaneousRecall: spontaneous, cuedRecall: cued, recallDelayMs, deviations };
}
