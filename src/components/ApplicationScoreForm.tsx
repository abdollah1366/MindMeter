"use client";

import { useActionState, useState } from "react";
import {
  APPLICATION_STATUS,
  DIMENSIONS,
  PRIORITY,
  computeFinalScore,
  priorityFor,
  type ApplicationStatus,
  type DimensionKey,
  type DimensionScores,
  type PriorityKey,
} from "@/lib/applicant";
import { saveApplicationScore, type ScoreState } from "@/server/applications";

type Props = {
  id: string;
  status: ApplicationStatus;
  adminNote: string;
  scores: DimensionScores | null;
  hints: Record<DimensionKey, number | null>;
};

function fa(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export default function ApplicationScoreForm({ id, status, adminNote, scores, hints }: Props) {
  const [state, action, pending] = useActionState<ScoreState, FormData>(saveApplicationScore, {});
  const [values, setValues] = useState<Record<DimensionKey, string>>(() =>
    Object.fromEntries(DIMENSIONS.map((d) => [d.key, scores ? String(scores[d.key]) : ""])) as Record<DimensionKey, string>,
  );

  const complete = DIMENSIONS.every((d) => values[d.key] !== "");
  const preview = complete
    ? computeFinalScore(Object.fromEntries(DIMENSIONS.map((d) => [d.key, Number(values[d.key])])) as DimensionScores)
    : null;
  const priority: PriorityKey | null = preview === null ? null : priorityFor(preview);

  return (
    <form action={action} className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <input type="hidden" name="id" value={id} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">امتیازدهی محرمانه‌ی کارفرما</h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            به هر ویژگی از ۰ تا ۵ نمره بدهید. امتیاز نهایی و اولویت به‌صورت خودکار از روی وزن‌ها در سرور محاسبه می‌شود.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-surface px-4 py-2 text-center">
          <p className="text-[11px] text-slate-500">امتیاز نهایی</p>
          <p className="text-3xl font-extrabold text-brand-700">
            {preview === null ? "—" : fa(preview)}
            <span className="text-sm font-normal text-slate-400"> / ۱۰۰</span>
          </p>
          {priority && <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs ${PRIORITY[priority].style}`}>{PRIORITY[priority].label}</span>}
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {DIMENSIONS.map((d) => (
          <div key={d.key} className="grid gap-2 rounded-2xl border border-slate-100 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <div>
              <p className="text-sm font-bold text-slate-700">
                {d.label}
                <span className="ms-2 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-normal text-brand-700">وزن {fa(d.weight)}٪</span>
              </p>
              <p className="mt-1 text-[11px] leading-5 text-slate-400">
                سؤالات مرتبط: {d.questions.map((q) => fa(q)).join("، ")}
                {hints[d.key] !== null && <> · میانگین پاسخ‌های عددی مرتبط: {fa(hints[d.key]!.toFixed(1))}</>}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-500">
              نمره
              <select
                name={d.key}
                required
                value={values[d.key]}
                onChange={(e) => setValues((prev) => ({ ...prev, [d.key]: e.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
              >
                <option value="" disabled>
                  انتخاب
                </option>
                {[0, 1, 2, 3, 4, 5].map((v) => (
                  <option key={v} value={v}>
                    {fa(v)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>

      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-800">
        میانگین پاسخ‌ها فقط یک راهنمای اولیه است؛ نمره‌ی نهایی را بر اساس پاسخ‌ها، مصاحبه و عملکرد واقعی متقاضی تعیین کنید.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-[200px_1fr]">
        <label>
          <span className="text-sm text-slate-600">وضعیت بررسی</span>
          <select name="status" defaultValue={status} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand-500">
            {Object.entries(APPLICATION_STATUS).map(([key, value]) => (
              <option key={key} value={key}>
                {value.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="text-sm text-slate-600">یادداشت داخلی مدیر (برای متقاضی نمایش داده نمی‌شود)</span>
          <textarea name="adminNote" rows={3} maxLength={2000} defaultValue={adminNote} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand-500" />
        </label>
      </div>

      {state.error && (
        <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">امتیاز محرمانه ذخیره شد.</p>}

      <button disabled={pending} className="mt-5 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "در حال ذخیره…" : "ذخیره‌ی امتیاز محرمانه"}
      </button>
    </form>
  );
}
