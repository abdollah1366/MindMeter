"use client";

import { useActionState } from "react";
import { submitLessonQuiz, type LessonQuizState } from "@/server/academy";
import { toPersianDigits } from "@/lib/scoring";

type Q = { id: string; text: string; options: { label: string; value: number }[] };

export default function LessonQuizForm({ lessonId, questions }: { lessonId: string; questions: Q[] }) {
  const [state, action, pending] = useActionState<LessonQuizState, FormData>(submitLessonQuiz, {});

  if (state.passed) {
    return (
      <div className="rounded-2xl bg-emerald-50 p-5 text-center">
        <p className="text-3xl font-black text-emerald-700">{toPersianDigits(state.score ?? 0)}٪</p>
        <p className="mt-1 text-sm text-emerald-800">در آزمون این درس قبول شدید؛ درس تمام‌شده علامت خورد.</p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lessonId" value={lessonId} />
      <h3 className="font-extrabold">آزمون این درس ({toPersianDigits(questions.length)} سؤال) — برای قبولی حداقل ۷۰٪ لازم است</h3>
      {questions.map((q, i) => (
        <fieldset key={q.id} className="rounded-2xl border border-slate-200 bg-white p-4">
          <legend className="sr-only">سؤال {i + 1}</legend>
          <p className="font-bold leading-8">{toPersianDigits(i + 1)}. {q.text}</p>
          <div className="mt-2 grid gap-2">
            {q.options.map((o) => (
              <label key={o.value} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm hover:border-brand-300 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name={`q_${q.id}`} value={o.value} required className="accent-brand-600" />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {state.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>}
      {state.score !== undefined && !state.passed && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">نمره شما {toPersianDigits(state.score)}٪ بود؛ برای قبولی درس باید دوباره تلاش کنید.</p>
      )}
      <button disabled={pending} className="rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "در حال ثبت…" : "ثبت پاسخ آزمون درس"}
      </button>
    </form>
  );
}
