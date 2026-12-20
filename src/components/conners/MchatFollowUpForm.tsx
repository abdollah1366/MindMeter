"use client";

import { useActionState } from "react";
import { saveMchatFollowUpAction, type ConnersActionState } from "@/server/conners";
import { faNum } from "@/lib/conners/ui";

const INPUT = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400";
const LABEL = "block text-xs font-bold text-slate-700";

/**
 * فرم مصاحبه پیگیری M-CHAT برای متخصص: فقط گویه‌های دارای امتیاز یک مرحله اول.
 * PASS = رفتار مشاهده شد (امتیاز صفر)، FAIL = رفتار مشاهده نشد (امتیاز یک).
 */
export default function MchatFollowUpForm({
  sessionId,
  elevatedItems,
  itemTexts,
}: {
  sessionId: string;
  elevatedItems: number[];
  itemTexts: Record<string, string>;
}) {
  const [state, action, pending] = useActionState<ConnersActionState, FormData>(saveMchatFollowUpAction, {});
  return (
    <form action={action} className="mt-4 space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4" aria-label="مصاحبه پیگیری متخصص">
      <input type="hidden" name="sessionId" value={sessionId} />
      <div>
        <h3 className="text-sm font-extrabold text-slate-900">مصاحبه پیگیری (متخصص)</h3>
        <p className="mt-1 text-[11px] leading-6 text-slate-600">
          برای هر گویه زیر، بر اساس مصاحبه استاندارد نتیجه را ثبت کنید: «قبول» یعنی رفتار وجود دارد (امتیاز صفر)، «رد» یعنی رفتار وجود ندارد (امتیاز یک).
          نمره پیگیری صفر یا یک یعنی غربالگری منفی؛ دو یا بیشتر یعنی غربالگری مثبت.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {elevatedItems.map((itemId) => (
          <label key={itemId} className={LABEL}>
            گویهٔ {faNum(itemId)}: {itemTexts[String(itemId)] ?? `گویهٔ ${itemId}`}
            <select name={`fu_${itemId}`} required defaultValue="" className={INPUT}>
              <option value="" disabled>انتخاب کنید…</option>
              <option value="PASS">قبول — رفتار وجود دارد (۰)</option>
              <option value="FAIL">رد — رفتار وجود ندارد (۱)</option>
            </select>
          </label>
        ))}
      </div>
      <label className={LABEL}>
        یادداشت متخصص (اختیاری)
        <textarea name="notes" rows={3} maxLength={2000} className={INPUT} />
      </label>
      <button type="submit" disabled={pending} className="rounded-xl bg-brand-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "در حال ثبت…" : "ثبت نتیجه مصاحبه پیگیری"}
      </button>
      {state.error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          {state.message}
        </p>
      )}
    </form>
  );
}
