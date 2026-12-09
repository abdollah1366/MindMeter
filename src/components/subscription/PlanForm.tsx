"use client";

import { useActionState } from "react";
import { savePlan, type SubscriptionActionState } from "@/server/subscriptions";

const input =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500";

export default function PlanForm({
  plan,
}: {
  plan?: { code: string; name: string; days: number; price: number; testQuota: number; sort: number; description: string; features: string; active: boolean };
}) {
  const [state, action, pending] = useActionState<SubscriptionActionState, FormData>(savePlan, {});

  return (
    <form action={action} className="grid gap-3">
      <label>
        <span className="text-xs text-slate-600">کد پلن (لاتین)</span>
        <input name="code" required readOnly={Boolean(plan)} defaultValue={plan?.code ?? ""} dir="ltr" placeholder="monthly" className={input + (plan ? " bg-surface text-slate-500" : "")} />
      </label>
      <label>
        <span className="text-xs text-slate-600">نام نمایشی</span>
        <input name="name" required defaultValue={plan?.name ?? ""} className={input} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label>
          <span className="text-xs text-slate-600">مدت (روز)</span>
          <input name="days" required inputMode="numeric" defaultValue={plan?.days ?? 30} className={input} />
        </label>
        <label>
          <span className="text-xs text-slate-600">قیمت (تومان)</span>
          <input name="price" required inputMode="numeric" defaultValue={plan?.price ?? 0} className={input} />
        </label>
        <label>
          <span className="text-xs text-slate-600">سهمیه‌ی تست</span>
          <input name="testQuota" inputMode="numeric" defaultValue={plan?.testQuota ?? 0} className={input} />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className="col-span-2">
          <span className="text-xs text-slate-600">توضیح کوتاه</span>
          <input name="description" defaultValue={plan?.description ?? ""} className={input} />
        </label>
        <label>
          <span className="text-xs text-slate-600">ترتیب</span>
          <input name="sort" inputMode="numeric" defaultValue={plan?.sort ?? 10} className={input} />
        </label>
      </div>
      <label>
        <span className="text-xs text-slate-600">ویژگی‌ها (هر خط یک مورد)</span>
        <textarea
          name="features"
          rows={5}
          defaultValue={
            plan
              ? (() => {
                  try {
                    const value: unknown = JSON.parse(plan.features);
                    return Array.isArray(value) ? value.join("\n") : "";
                  } catch {
                    return "";
                  }
                })()
              : ""
          }
          className={input}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" name="active" defaultChecked={plan?.active ?? true} className="h-4 w-4 accent-brand-600" />
        نمایش این پلن در صفحه‌ی اشتراک
      </label>
      {state.error && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700">{state.error}</p>}
      {state.ok && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">✓ {state.message ?? "ذخیره شد."}</p>}
      <button disabled={pending} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "در حال ذخیره…" : plan ? "ذخیره‌ی تغییرات" : "افزودن پلن"}
      </button>
    </form>
  );
}
