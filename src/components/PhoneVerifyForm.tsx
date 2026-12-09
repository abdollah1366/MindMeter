"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { phoneOtpStep, type PhoneState } from "@/server/phone";
import { toPersianDigits } from "@/lib/scoring";

const input =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const primary =
  "rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60";

/** افزودن/تأیید شماره موبایل با کد پیامکی (کاوه‌نگار). */
export default function PhoneVerifyForm({ currentPhone, verified, next = "" }: { currentPhone: string; verified: boolean; next?: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<PhoneState, FormData>(phoneOtpStep, { step: "phone" });
  const [open, setOpen] = useState(!verified);
  const stepRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!state.ok) return;
    setOpen(false);
    router.refresh();
  }, [state.ok, state.phone, router]);

  if (verified && !open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-700">
            شماره موبایل: <span dir="ltr" className="font-medium">{toPersianDigits(currentPhone)}</span>
          </p>
          <p className="mt-0.5 text-xs text-emerald-700">✓ تأییدشده — برای دریافت کد و اطلاع‌رسانی نوبت‌ها قابل استفاده است.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
        >
          تغییر شماره
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-3">
      <input ref={stepRef} type="hidden" name="step" defaultValue="send" />
      {next && <input type="hidden" name="next" value={next} />}
      <label>
        <span className="text-sm text-slate-600">شماره موبایل</span>
        <input
          name="phone"
          defaultValue={state.phone ?? currentPhone}
          required
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="09121234567"
          className={input + " text-center tracking-widest"}
        />
        <span className="mt-1 block text-[11px] leading-5 text-slate-400">
          کد تأیید با پیامک به همین شماره فرستاده می‌شود؛ پیامک فقط برای تأیید مالکیت شماره است.
        </span>
      </label>

      {state.step === "code" && (
        <label>
          <span className="text-sm text-slate-600">کد تأیید پیامکی</span>
          <input
            name="code"
            required
            dir="ltr"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            placeholder="مثلاً 12345"
            className={input + " text-center text-lg tracking-[0.4em]"}
          />
        </label>
      )}

      {state.error && <p className="text-sm leading-6 text-rose-600">{state.error}</p>}
      {state.info && !state.error && (
        <p className={`text-sm leading-6 ${state.ok ? "text-emerald-700" : "text-brand-700"}`}>
          {state.ok ? "✓ " : ""}
          {state.info}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {state.step === "code" && (
          <button
            type="submit"
            disabled={pending}
            onClick={() => {
              if (stepRef.current) stepRef.current.value = "verify";
            }}
            className={primary}
          >
            تأیید شماره
          </button>
        )}
        <button
          type="submit"
          disabled={pending}
          onClick={() => {
            if (stepRef.current) stepRef.current.value = "send";
          }}
          className={state.step === "code" ? "rounded-xl border border-brand-200 px-4 py-2 text-sm font-bold text-brand-700 transition hover:bg-brand-50 disabled:opacity-60" : primary}
        >
          {pending ? "در حال انجام…" : state.step === "code" ? "ارسال دوباره‌ی کد" : "ارسال کد تأیید"}
        </button>
        {verified && (
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500 hover:text-brand-700">
            انصراف
          </button>
        )}
      </div>
    </form>
  );
}
