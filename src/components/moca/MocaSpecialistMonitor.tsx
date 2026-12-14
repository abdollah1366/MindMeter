"use client";

import { useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { MOCHA_SCORED_DOMAINS, type MocaScoredDomainKey, type MocaSessionStatus } from "@/lib/moca/types";
import { canTransitionMocaSession, type MocaSessionStatus as Status } from "@/lib/moca/state-machine";

export type MocaMonitorSnapshot = {
  sessionLabel: string;
  status: MocaSessionStatus;
  administrationModeLabel: string;
  consentStatusLabel: string;
  currentDomain: MocaScoredDomainKey | null;
  currentItemKey: string | null;
  progressPercent: number;
  interruptionFlagged: boolean;
  startedAtLabel: string;
  patientCodeLabel: string;
  /** فاز ۳ دیجیتال: وضعیت‌های زنده‌ی اجرا (از ماشین زمان‌اجرا/ضبط/رونویسی). */
  currentTaskLabel?: string;
  microphoneStatusLabel?: string;
  audioQualityLabel?: string;
  recordingStatusLabel?: string;
  transcriptionStatusLabel?: string;
  technicalInterruptionsLabel?: string;
};

const STATUS_LABELS: Record<MocaSessionStatus, string> = {
  CREATED: "ساخته‌شده",
  CONSENT_PENDING: "در انتظار رضایت",
  READY: "آماده",
  IN_PROGRESS: "در حال اجرا",
  PAUSED: "متوقف‌شده",
  TECHNICAL_INTERRUPTION: "وقفه‌ی فنی",
  COMPLETED: "تکمیل‌شده",
  AI_PROCESSING: "در حال پردازش هوش مصنوعی",
  PENDING_SPECIALIST_REVIEW: "در انتظار بازبینی متخصص",
  FINALIZED: "نهایی‌شده",
  CANCELLED: "لغوشده",
};

const STATUS_STYLES: Record<MocaSessionStatus, string> = {
  CREATED: "bg-slate-100 text-slate-700",
  CONSENT_PENDING: "bg-amber-50 text-amber-800",
  READY: "bg-sky-50 text-sky-800",
  IN_PROGRESS: "bg-emerald-50 text-emerald-800",
  PAUSED: "bg-amber-50 text-amber-800",
  TECHNICAL_INTERRUPTION: "bg-rose-50 text-rose-700",
  COMPLETED: "bg-brand-50 text-brand-800",
  AI_PROCESSING: "bg-violet-50 text-violet-800",
  PENDING_SPECIALIST_REVIEW: "bg-amber-50 text-amber-800",
  FINALIZED: "bg-emerald-100 text-emerald-900",
  CANCELLED: "bg-slate-100 text-slate-500",
};

type LogEntry = { at: string; text: string };

/**
 * رابط پایش متخصص MoCA (فاز ۲ — نمایشی).
 * وضعیت جلسه، پیشرفت حوزه‌ها و پرچم وقفه را نشان می‌دهد و گذارهای مجاز ماشین
 * حالت را روی یک اسنپ‌شات نمایشی تمرین می‌دهد. اتصال به MocaSession واقعی و
 * ذخیره‌سازی در فاز ۳ انجام می‌شود؛ در حالت نمایشی هیچ داده‌ای ارسال نمی‌شود.
 */
export default function MocaSpecialistMonitor({
  snapshot,
  demo = true,
}: {
  snapshot: MocaMonitorSnapshot;
  demo?: boolean;
}) {
  const [status, setStatus] = useState<Status>(snapshot.status);
  const [deviationNote, setDeviationNote] = useState("");
  const [log, setLog] = useState<LogEntry[]>([
    { at: snapshot.startedAtLabel, text: `وضعیت اولیه: ${STATUS_LABELS[snapshot.status]}` },
  ]);

  const transition = (to: Status) => {
    if (!canTransitionMocaSession(status, to)) return;
    setLog((prev) => [
      { at: "اکنون", text: `${STATUS_LABELS[status]} ← ${STATUS_LABELS[to]}` },
      ...prev,
    ]);
    setStatus(to);
  };

  const transitions: Status[] = (Object.keys(STATUS_LABELS) as Status[]).filter((candidate) =>
    canTransitionMocaSession(status, candidate),
  );

  return (
    <div className="space-y-4">
      {demo && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-base leading-7 text-amber-900">
          <span className="font-extrabold">حالت نمایشی:</span> داده‌ها ساختگی‌اند و تغییری روی سرور ثبت نمی‌شود. اتصال به
          جلسه‌های واقعی در فاز ۳ انجام می‌شود.
        </p>
      )}

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">{snapshot.sessionLabel}</p>
            <h2 className="mt-1 text-xl font-extrabold text-slate-900">پایش جلسه‌ی ارزیابی</h2>
            <p className="mt-1 text-sm text-slate-500">
              کد شرکت‌کننده: {snapshot.patientCodeLabel} ـ شیوه‌ی اجرا: {snapshot.administrationModeLabel} ـ رضایت:{" "}
              {snapshot.consentStatusLabel}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-sm font-bold ${STATUS_STYLES[status]}`}>
            {STATUS_LABELS[status]}
          </span>
        </div>

        {snapshot.interruptionFlagged && (
          <p className="mt-3 rounded-xl bg-rose-50 p-3 text-base leading-7 text-rose-800">
            وقفه‌ی فنی مؤثر بر اجرای استاندارد ثبت شده است؛ جلسه برای بازبینی متخصص پرچم خورده و بدون تأیید شما
            معتبر تلقی نمی‌شود.
          </p>
        )}

        <div className="mt-4">
          <div className="mb-1 flex justify-between text-sm text-slate-500">
            <span>پیشرفت اجرا</span>
            <span>{toPersianDigits(Math.round(snapshot.progressPercent))}٪</span>
          </div>
          <div
            className="h-3 w-full overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={Math.round(snapshot.progressPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full bg-brand-600" style={{ width: `${snapshot.progressPercent}%` }} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            حوزه‌ی جاری: {snapshot.currentDomain ? (MOCHA_SCORED_DOMAINS.find((d) => d.key === snapshot.currentDomain)?.titleFa ?? snapshot.currentDomain) : "—"}
            {snapshot.currentItemKey ? ` ـ قلم جاری: ${snapshot.currentItemKey}` : ""}
          </p>
        </div>

        {(snapshot.currentTaskLabel || snapshot.microphoneStatusLabel || snapshot.recordingStatusLabel || snapshot.transcriptionStatusLabel) && (
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {snapshot.currentTaskLabel && (
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">تکلیف جاری</p><p className="font-bold">{snapshot.currentTaskLabel}</p></div>
            )}
            {snapshot.microphoneStatusLabel && (
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">میکروفون</p><p className="font-bold">{snapshot.microphoneStatusLabel}</p></div>
            )}
            {snapshot.audioQualityLabel && (
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">کیفیت صدا</p><p className="font-bold">{snapshot.audioQualityLabel}</p></div>
            )}
            {snapshot.recordingStatusLabel && (
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">ضبط</p><p className="font-bold">{snapshot.recordingStatusLabel}</p></div>
            )}
            {snapshot.transcriptionStatusLabel && (
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">رونویسی</p><p className="font-bold">{snapshot.transcriptionStatusLabel}</p></div>
            )}
            {snapshot.technicalInterruptionsLabel && (
              <div className="rounded-xl bg-amber-50 p-3"><p className="text-amber-700">وقفه‌های فنی</p><p className="font-bold text-amber-900">{snapshot.technicalInterruptionsLabel}</p></div>
            )}
          </div>
        )}

        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {MOCHA_SCORED_DOMAINS.map((domain) => {
            const tof = (snapshot.progressPercent / 100) * 7;
            const index = MOCHA_SCORED_DOMAINS.indexOf(domain);
            const state = snapshot.currentDomain === domain.key ? "current" : index < Math.floor(tof) ? "done" : "pending";
            return (
              <li
                key={domain.key}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                  state === "current"
                    ? "bg-brand-600 font-bold text-white"
                    : state === "done"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-slate-50 text-slate-500"
                }`}
              >
                <span>{domain.titleFa}</span>
                <span>از {toPersianDigits(domain.maxScore)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="font-extrabold text-slate-900">کنترل وضعیت جلسه</h3>
        {!demo && (
          <p className="mt-1 text-sm leading-6 text-slate-500">
            حالت پایش زنده: این نما فقط‌خواندنی است و تغییر وضعیت از اینجا انجام نمی‌شود؛ گذارها فقط از مسیرهای
            واقعی اجرا/پردازش/بازبینی متخصص انجام می‌شوند.
          </p>
        )}
        {demo && (
        <p className="mt-1 text-sm leading-6 text-slate-500">
          فقط گذارهای مجازی که ماشین حالت اجازه می‌دهد نمایش داده می‌شوند؛ در نسخه‌ی واقعی هر تغییر در دفتر بازبینی
          جلسه ثبت می‌شود.
        </p>
        )}
        {demo && (transitions.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {transitions.map((target) => (
              <button
                key={target}
                type="button"
                onClick={() => transition(target)}
                className={`min-h-12 rounded-xl px-4 text-base font-bold ${
                  target === "FINALIZED"
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : target === "CANCELLED" || target === "TECHNICAL_INTERRUPTION"
                      ? "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                      : "bg-slate-800 text-white hover:bg-slate-900"
                }`}
              >
                ← {STATUS_LABELS[target]}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-base text-slate-500">این جلسه در وضعیت پایانی است و گذار دیگری ندارد.</p>
        ))}
        {demo && (
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const note = deviationNote.trim();
            if (!note) return;
            setLog((prev) => [{ at: "اکنون", text: `انحراف پروتکل ثبت شد: ${note}` }, ...prev]);
            setDeviationNote("");
          }}
        >
          <label className="min-w-56 flex-1 text-sm font-bold text-slate-700">
            ثبت انحراف پروتکل / مداخله‌ی متخصص
            <input
              value={deviationNote}
              onChange={(event) => setDeviationNote(event.target.value)}
              placeholder="مثلاً: تکرار دستور توسط متخصص"
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal"
            />
          </label>
          <button type="submit" className="min-h-12 rounded-xl border border-amber-300 bg-amber-50 px-4 font-bold text-amber-800 hover:bg-amber-100">
            ثبت در دفتر جلسه
          </button>
        </form>
        )}
        <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm text-slate-600">
          {log.map((entry, i) => (
            <li key={`${entry.at}-${i}`}>
              <span className="text-slate-400">{entry.at}:</span> {entry.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
