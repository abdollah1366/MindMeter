"use client";

import { useActionState } from "react";
import { checkoutSubscription, paySubscriptionFromWallet, type SubscriptionActionState } from "@/server/subscriptions";

export default function PlanActions({
  planId,
  priceLabel,
  balance,
  price,
  compact = false,
}: {
  planId: string;
  priceLabel: string;
  balance: number;
  price: number;
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState<SubscriptionActionState, FormData>(paySubscriptionFromWallet, {});
  const enough = balance >= price;

  return (
    <div className={compact ? "mt-3 space-y-2" : "mt-5 space-y-2"}>
      <form action={checkoutSubscription}>
        <input type="hidden" name="planId" value={planId} />
        <button className="w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700">
          پرداخت آنلاین
        </button>
      </form>
      <form action={action}>
        <input type="hidden" name="planId" value={planId} />
        <button
          disabled={pending || !enough}
          className="w-full rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "در حال پرداخت…" : `پرداخت از کیف پول (${priceLabel})`}
        </button>
      </form>
      {!enough && <p className="text-[11px] leading-5 text-slate-400">موجودی کیف پول کافی نیست؛ می‌توانید آنلاین پرداخت کنید.</p>}
      {state.error && <p className="rounded-lg bg-rose-50 p-2 text-xs leading-5 text-rose-700">{state.error}</p>}
      {state.ok && state.message && <p className="rounded-lg bg-emerald-50 p-2 text-xs leading-5 text-emerald-800">✓ {state.message}</p>}
    </div>
  );
}
