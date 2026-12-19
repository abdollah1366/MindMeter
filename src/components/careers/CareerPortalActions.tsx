"use client";

import { useActionState } from "react";
import {
  createCareerDataRequest,
  grantTalentPoolConsent,
  removeFromTalentPoolSelf,
  uploadCareerDocument,
  withdrawCareerApplication,
  type SimpleActionState,
} from "@/server/careers";

const primaryBtn = "rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60";
const secondaryBtn = "rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-60";
const dangerBtn = "rounded-xl border border-rose-200 bg-white px-4 py-2 text-sm font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60";
const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

function Feedback({ state }: { state: SimpleActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold leading-6 text-rose-700">
        {state.error}
      </p>
    );
  }
  if (state.ok && state.message) {
    return (
      <p role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold leading-6 text-emerald-700">
        ✓ {state.message}
      </p>
    );
  }
  return null;
}

/** دکمه‌ی انصراف از درخواست با تأیید کاربر */
export function WithdrawApplicationButton({ applicationId, positionTitle }: { applicationId: string; positionTitle: string }) {
  const [state, action, pending] = useActionState<SimpleActionState, FormData>(withdrawCareerApplication, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`آیا از ادامه‌ی بررسی درخواست «${positionTitle}» انصراف می‌دهید؟ این کار قابل بازگشت نیست، اما می‌توانید بعداً درخواست جدید ثبت کنید.`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="applicationId" value={applicationId} />
      <button type="submit" disabled={pending} className={dangerBtn}>
        {pending ? "در حال ثبت انصراف…" : "انصراف از ادامه‌ی بررسی"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** ثبت رضایت جداگانه‌ی بانک استعدادها برای یک درخواست */
export function GrantTalentPoolButton({ applicationId }: { applicationId: string }) {
  const [state, action, pending] = useActionState<SimpleActionState, FormData>(grantTalentPoolConsent, {});
  return (
    <form action={action}>
      <input type="hidden" name="applicationId" value={applicationId} />
      <button type="submit" disabled={pending} className={secondaryBtn}>
        {pending ? "در حال ثبت رضایت…" : "رضایت برای نگهداری در بانک استعدادها"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** خروج خود کاربر از بانک استعدادها */
export function RemoveTalentPoolButton() {
  const [state, action, pending] = useActionState<SimpleActionState, FormData>(removeFromTalentPoolSelf, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("آیا می‌خواهید اطلاعات شما از فهرست فعال بانک استعدادها خارج شود و رضایت مربوط به آن لغو گردد؟")) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" disabled={pending} className={dangerBtn}>
        {pending ? "در حال خروج…" : "خروج از بانک استعدادها و لغو رضایت"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** بارگذاری مدرک تکمیلی برای یک درخواست فعال */
export function UploadDocumentForm({ applicationId }: { applicationId: string }) {
  const [state, action, pending] = useActionState<SimpleActionState, FormData>(uploadCareerDocument, {});
  return (
    <details className="rounded-2xl border border-slate-200 bg-surface p-3">
      <summary className="cursor-pointer text-xs font-extrabold text-slate-700">بارگذاری مدرک یا نمونه‌کار تکمیلی</summary>
      <form action={action} className="mt-3 space-y-3">
        <input type="hidden" name="applicationId" value={applicationId} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-600">
            نوع مدرک
            <select name="kind" defaultValue="RESUME" className={inputCls + " mt-1"}>
              <option value="RESUME">رزومه</option>
              <option value="PORTFOLIO">نمونه‌کار / پورتفولیو</option>
              <option value="CERTIFICATE">مدرک تحصیلی یا گواهی</option>
              <option value="OTHER">سایر مدارک</option>
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-600">
            عنوان کوتاه (اختیاری)
            <input name="label" type="text" maxLength={120} className={inputCls + " mt-1"} placeholder="مثلاً رزومه‌ی به‌روز" />
          </label>
        </div>
        <label className="block text-xs font-bold text-slate-600">
          فایل (PDF، JPG، PNG یا WebP — حداکثر ۵ مگابایت)
          <input
            name="file"
            type="file"
            required
            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
            className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
          />
        </label>
        <p className="text-[11px] leading-6 text-slate-500">
          فایل شما خصوصی است و فقط برای مدیران مجاز حوزه‌ی همکاری قابل مشاهده قرار می‌گیرد. از بارگذاری تصویر مدارک هویتی یا اطلاعات بانکی خودداری کنید.
        </p>
        <button type="submit" disabled={pending} className={primaryBtn}>
          {pending ? "در حال بارگذاری…" : "بارگذاری مدرک"}
        </button>
        <Feedback state={state} />
      </form>
    </details>
  );
}

/** فرم درخواست اصلاح یا حذف اطلاعات */
export function DataRequestForm({ applications }: { applications: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<SimpleActionState, FormData>(createCareerDataRequest, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-bold text-slate-600">
          نوع درخواست
          <select name="type" required defaultValue="CORRECTION" className={inputCls + " mt-1"}>
            <option value="CORRECTION">اصلاح اطلاعات نادرست یا ناقص</option>
            <option value="DELETION">حذف اطلاعات / درخواست حذف داده</option>
          </select>
        </label>
        <label className="block text-xs font-bold text-slate-600">
          مربوط به کدام درخواست؟ (اختیاری)
          <select name="applicationId" defaultValue="" className={inputCls + " mt-1"}>
            <option value="">همه‌ی اطلاعات / حساب من</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-xs font-bold text-slate-600">
        توضیح درخواست (حداقل ۱۰ نویسه)
        <textarea name="details" required minLength={10} maxLength={1200} rows={3} className={inputCls + " mt-1 leading-7"} placeholder="مثلاً می‌خواهم شماره تماس یا سابقه‌ی کاری من اصلاح شود." />
      </label>
      <p className="text-[11px] leading-6 text-slate-500">
        درخواست شما ثبت و توسط تیم بررسی می‌شود. در صورت نیاز برای تأیید هویت یا توضیح بیشتر از طریق پرتال یا پیامک با شما هماهنگ می‌شود. حذف اطلاعات ممکن است باعث
        پایان بررسی درخواست‌های فعال شود.
      </p>
      <button type="submit" disabled={pending} className={primaryBtn}>
        {pending ? "در حال ثبت درخواست…" : "ثبت درخواست اصلاح / حذف"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
