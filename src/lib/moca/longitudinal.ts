/**
 * مقایسه‌ی طولی MoCA (فاز ۵) — سری زمانی نمرات نهایی و پرچم‌های روش‌شناختی.
 *
 * پرچم‌ها صرفاً اطلاع‌رسانی روش‌شناختی‌اند (تغییر نسخه/شیوه، احتمال اثر تمرین
 * در تکرار هم‌نسخه در فاصله‌ی کوتاه) و هیچ تفسیر بالینی تولید نمی‌کنند.
 */

import type { MocaDomainKey } from "./types";

export type LongitudinalPointInput = {
  sessionId: string;
  completedAt: Date | string;
  contentVersion: string;
  administrationMode: string;
  rawTotal: number | null;
  educationAdjustment: number;
  adjustedTotal: number | null;
  domains: Partial<Record<MocaDomainKey, number | null>>;
};

export type LongitudinalFlagKind = "version-changed" | "mode-changed" | "practice-effect-possible";

export type LongitudinalFlag = {
  kind: LongitudinalFlagKind;
  sessionId: string;
  detailFa: string;
};

export type LongitudinalSeries = {
  points: LongitudinalPointInput[];
  flags: LongitudinalFlag[];
};

export const PRACTICE_EFFECT_WINDOW_DAYS = 180;

export function buildLongitudinalSeries(points: readonly LongitudinalPointInput[]): LongitudinalSeries {
  const sorted = [...points].sort((a, b) => {
    const timeA = new Date(a.completedAt).getTime();
    const timeB = new Date(b.completedAt).getTime();
    return timeA - timeB;
  });
  const flags: LongitudinalFlag[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const previous = sorted[i - 1];
    if (current.contentVersion !== previous.contentVersion) {
      flags.push({
        kind: "version-changed",
        sessionId: current.sessionId,
        detailFa: `نسخه‌ی محتوا از ${previous.contentVersion} به ${current.contentVersion} تغییر کرده است؛ مقایسه با احتیاط انجام شود.`,
      });
    }
    if (current.administrationMode !== previous.administrationMode) {
      flags.push({
        kind: "mode-changed",
        sessionId: current.sessionId,
        detailFa: "شیوه‌ی اجرای ارزیابی نسبت به نوبت قبل تغییر کرده است.",
      });
    }
    if (current.contentVersion === previous.contentVersion) {
      const gapDays = Math.floor(
        (new Date(current.completedAt).getTime() - new Date(previous.completedAt).getTime()) / 86_400_000,
      );
      if (gapDays < PRACTICE_EFFECT_WINDOW_DAYS) {
        flags.push({
          kind: "practice-effect-possible",
          sessionId: current.sessionId,
          detailFa: `تکرار هم‌نسخه پس از ${gapDays} روز؛ اثر تمرین می‌تواند بر تغییر نمره اثر گذاشته باشد.`,
        });
      }
    }
  }
  return { points: sorted, flags };
}

export type DomainChange = { domain: MocaDomainKey; first: number | null; last: number | null; delta: number | null };

export function domainChangeSummary(series: LongitudinalSeries): DomainChange[] {
  const domains = new Set<MocaDomainKey>();
  for (const point of series.points) {
    for (const key of Object.keys(point.domains) as MocaDomainKey[]) domains.add(key);
  }
  return [...domains].sort().map((domain) => {
    const values = series.points
      .map((point) => point.domains[domain] ?? null)
      .filter((value): value is number => typeof value === "number");
    const first = values.length ? values[0] : null;
    const last = values.length ? values[values.length - 1] : null;
    return { domain, first, last, delta: first !== null && last !== null ? last - first : null };
  });
}
