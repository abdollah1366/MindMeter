"use client";

import { useActionState, type ReactNode } from "react";
import type { AdminActionState } from "@/lib/careers/admin";

type Props = {
  action: (prev: AdminActionState, form: FormData) => Promise<AdminActionState>;
  children?: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  confirmText?: string;
  className?: string;
  buttonClassName?: string;
  hidden?: Record<string, string>;
};

/** فرم اکشن مدیر با useActionState؛ نمایش خطا/موفقیت و جلوگیری از ارسال مکرر هنگام در حال انجام بودن. */
export default function AdminActionForm({
  action,
  children,
  submitLabel,
  pendingLabel = "در حال ذخیره…",
  confirmText,
  className = "space-y-3",
  buttonClassName = "rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60",
  hidden,
}: Props) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(action, {});

  return (
    <form
      action={formAction}
      noValidate
      className={className}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {hidden &&
        Object.entries(hidden).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClassName}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {state.ok && state.message && (
          <p role="status" aria-live="polite" className="text-xs font-bold leading-6 text-emerald-700">
            {state.message}
          </p>
        )}
        {state.error && (
          <p role="alert" className="text-xs font-bold leading-6 text-rose-700">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
