"use client";

import { useActionState } from "react";
import { sendReferralInviteSms } from "@/server/referral-credit";

export default function ReferralSmsForm() {
  const [state, action, pending] = useActionState(sendReferralInviteSms, {});
  return (
    <form action={action} className="mt-3">
      <div className="flex flex-wrap gap-2">
        <input
          name="phone"
          type="tel"
          dir="ltr"
          inputMode="tel"
          required
          maxLength={30}
          placeholder="09xxxxxxxxx"
          aria-label="شماره موبایل دوست"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
        <button
          disabled={pending}
          className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "در حال ارسال…" : "ارسال لینک با پیامک"}
        </button>
      </div>
      {state?.error ? <p role="alert" className="mt-2 text-sm text-rose-700">{state.error}</p> : null}
      {state?.ok ? <p role="status" className="mt-2 text-sm text-emerald-700">لینک معرفی با پیامک ارسال شد.</p> : null}
    </form>
  );
}
