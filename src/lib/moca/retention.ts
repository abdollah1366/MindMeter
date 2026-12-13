/**
 * سیاست نگه‌داری ضبط‌های MoCA (فاز ۵) — منطق خالص انتخاب نامزدهای پاک‌سازی.
 *
 * ضبط فقط وقتی نامزد حذف است که جلسه تکمیل/نهایی شده، از مهلت نگه‌داری گذشته
 * و retentionHold (نگه‌داری قانونی/پژوهشی) روی جلسه فعال نباشد.
 * حذف واقعی فایل و رکورد در اکشن سرور انجام می‌شود و ممیزی می‌گردد.
 */

export const DEFAULT_MOCA_RETENTION_DAYS = 365;

export type RetentionSessionInfo = {
  completedAt: Date | string | null;
  createdAt: Date | string;
  retentionHold: boolean;
};

export type RetentionRecordingInfo = {
  id: string;
  uploadId: string | null;
  sessionId: string;
};

export type RetentionCandidate = {
  recordingId: string;
  uploadId: string | null;
  sessionId: string;
  ageDays: number;
};

export function findPurgeCandidates(
  recordings: readonly RetentionRecordingInfo[],
  sessionsById: ReadonlyMap<string, RetentionSessionInfo>,
  now: Date,
  retentionDays: number = DEFAULT_MOCA_RETENTION_DAYS,
): RetentionCandidate[] {
  const candidates: RetentionCandidate[] = [];
  for (const recording of recordings) {
    const session = sessionsById.get(recording.sessionId);
    if (!session || session.retentionHold) continue;
    const reference = new Date(session.completedAt ?? session.createdAt);
    const ageMs = now.getTime() - reference.getTime();
    const ageDays = Math.floor(ageMs / 86_400_000);
    if (ageDays >= retentionDays) {
      candidates.push({ recordingId: recording.id, uploadId: recording.uploadId, sessionId: recording.sessionId, ageDays });
    }
  }
  return candidates;
}

export function resolveRetentionDays(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.MOCA_RETENTION_DAYS ?? "");
  return Number.isInteger(raw) && raw >= 30 && raw <= 3650 ? raw : DEFAULT_MOCA_RETENTION_DAYS;
}
