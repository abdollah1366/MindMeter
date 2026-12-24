"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  cancelConnersSessionAction,
  createConnersPairAction,
  createConnersSessionAction,
  createConnersSubjectAction,
  type ConnersActionState,
} from "@/server/conners";
import { CONNERS_TIMEPOINTS } from "@/lib/conners/types";
import JalaliDatePicker from "@/components/JalaliDatePicker";

const INPUT = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400";
const LABEL = "block text-xs font-bold text-slate-700";
const BTN = "rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60";
const CARD = "rounded-3xl border border-slate-200 bg-white p-5";

function CopyLink({ label, link }: { label: string; link: string }) {
  const [copied, setCopied] = useState(false);
  const full = typeof window !== "undefined" ? `${window.location.origin}${link}` : link;
  return (
    <div className="mt-2 rounded-xl border border-brand-200 bg-brand-50 p-3">
      <p className="text-[11px] font-bold text-brand-800">{label}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          readOnly
          value={full}
          dir="ltr"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left font-mono text-[11px]"
          onFocus={(e) => e.currentTarget.select()}
        />
        <button
          type="button"
          className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(full);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "کپی شد ✓" : "کپی لینک"}
        </button>
      </div>
      <p className="mt-1 text-[10px] leading-5 text-brand-700">این لینک فقط یک‌بار نمایش داده می‌شود؛ آن را همین حالا کپی و ارسال کنید.</p>
    </div>
  );
}

function StateBox({ state }: { state: ConnersActionState }) {
  if (!state) return null;
  return (
    <>
      {state.error && (
        <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold leading-6 text-rose-800">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold leading-6 text-emerald-800">
          {state.message}
        </p>
      )}
      {state.link && <CopyLink label="لینک پاسخ‌دهنده" link={state.link} />}
      {state.link2 && <CopyLink label="لینک معلم" link={state.link2} />}
    </>
  );
}

export function ConnersSubjectForm() {
  const [state, action, pending] = useActionState<ConnersActionState, FormData>(createConnersSubjectAction, {});
  return (
    <form action={action} className={CARD} aria-label="ساخت آزمودنی جدید">
      <h2 className="text-sm font-extrabold text-slate-900">آزمودنی جدید</h2>
      <p className="mt-1 text-[11px] leading-6 text-slate-500">
        آزمودنی می‌تواند کودکِ بدون حساب کاربری باشد؛ در صورت داشتن حساب مراجع، با شماره موبایل به پرونده او متصل می‌شود.
      </p>
      {state.error && (
        <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
          {state.error}
        </p>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          نام یا شناسه آزمودنی *
          <input name="displayName" required minLength={2} maxLength={80} className={INPUT} />
        </label>
        <label className={LABEL}>
          تاریخ تولد *
          <JalaliDatePicker name="birthDate" required className={INPUT} placeholder="تاریخ تولد (شمسی)" />
        </label>
        <label className={LABEL}>
          جنسیت
          <select name="sex" defaultValue="UNKNOWN" className={INPUT}>
            <option value="UNKNOWN">نامشخص</option>
            <option value="FEMALE">دختر/زن</option>
            <option value="MALE">پسر/مرد</option>
            <option value="OTHER">سایر</option>
          </select>
        </label>
        <label className={LABEL}>
          پایه تحصیلی
          <input name="grade" maxLength={60} className={INPUT} placeholder="مثلاً: سوم ابتدایی" />
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
          شماره موبایل مراجع (برای اتصال به پرونده، اختیاری)
          <input name="patientPhone" inputMode="tel" dir="ltr" className={`${INPUT} text-left`} placeholder="0912…" />
        </label>
      </div>
      <button type="submit" disabled={pending} className={`${BTN} mt-4`}>
        {pending ? "در حال ساخت…" : "ساخت آزمودنی"}
      </button>
    </form>
  );
}

function TimepointFields() {
  return (
    <>
      <label className={LABEL}>
        نقطه زمانی اجرا
        <select name="timepoint" defaultValue="BASELINE" className={INPUT}>
          {CONNERS_TIMEPOINTS.map((t) => (
            <option key={t.key} value={t.key}>{t.label}</option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        عنوان نقطه زمانی آزاد (فقط برای «سایر»)
        <input name="timepointLabel" maxLength={80} className={INPUT} />
      </label>
      <label className={LABEL}>
        تاریخ شروع مداخلات (اختیاری)
        <JalaliDatePicker name="interventionStartDate" className={INPUT} placeholder="تاریخ شروع مداخلات (شمسی)" />
      </label>
      <label className={`${LABEL} sm:col-span-2`}>
        تغییرات دارویی ثبت‌شده (اختیاری، فقط برای متخصص)
        <textarea name="medicationNote" rows={2} maxLength={1000} className={INPUT} />
      </label>
    </>
  );
}

export function ConnersSendForms({ subjectId }: { subjectId: string }) {
  const [singleState, singleAction, singlePending] = useActionState<ConnersActionState, FormData>(createConnersSessionAction, {});
  const [pairState, pairAction, pairPending] = useActionState<ConnersActionState, FormData>(createConnersPairAction, {});
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <form action={singleAction} className={CARD} aria-label="ارسال یک فرم">
        <h3 className="text-sm font-extrabold text-slate-900">ارسال فرم به پاسخ‌دهنده</h3>
        <input type="hidden" name="subjectId" value={subjectId} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>
            نوع فرم *
            <select name="testSlug" required defaultValue="conners-parent" className={INPUT}>
              <option value="conners-parent">کانرز والدین (CPRS-R:S)</option>
              <option value="conners-teacher">کانرز معلمان (CTRS)</option>
              <option value="conners-adult">کانرز بزرگسالان (CAARS-S:SV)</option>
            </select>
          </label>
          <label className={LABEL}>
            شیوه اجرا *
            <select name="administrationMode" defaultValue="REMOTE_LINK" className={INPUT}>
              <option value="REMOTE_LINK">غیرحضوری — لینک پاسخ‌دهنده</option>
              <option value="IN_PERSON">حضوری در مرکز (با حساب پاسخ‌دهنده)</option>
            </select>
          </label>
          <TimepointFields />
          <label className={LABEL}>
            انقضای لینک
            <select name="expiresHours" defaultValue="72" className={INPUT}>
              <option value="24">۲۴ ساعت</option>
              <option value="72">۷۲ ساعت</option>
              <option value="168">۷ روز</option>
            </select>
          </label>
          <label className={LABEL}>
            نام پاسخ‌دهنده (اختیاری)
            <input name="respondentName" maxLength={120} className={INPUT} placeholder="مثلاً نام معلم یا والد" />
          </label>
          <label className={`${LABEL} sm:col-span-2`}>
            موبایل پاسخ‌دهنده برای ارسال پیامک لینک (اختیاری)
            <input name="respondentPhone" inputMode="tel" dir="ltr" maxLength={30} className={`${INPUT} text-left`} placeholder="0912…" />
            <span className="mt-1 block text-[10px] font-normal leading-5 text-slate-500">
              فقط برای شیوه «غیرحضوری»؛ لینک پس از ساخت با پیامک ارسال می‌شود و پاسخ‌دهنده نیازی به ثبت‌نام ندارد.
            </span>
          </label>
          <label className={`${LABEL} sm:col-span-2`}>
            شناسه کاربری پاسخ‌دهنده (اختیاری؛ برای معلم خالی بماند — معلم فقط با لینک پاسخ می‌دهد)
            <input name="respondentUserId" dir="ltr" className={`${INPUT} text-left font-mono`} />
          </label>
        </div>
        <button type="submit" disabled={singlePending} className={`${BTN} mt-4`}>
          {singlePending ? "در حال ساخت…" : "ساخت جلسه و لینک"}
        </button>
        <StateBox state={singleState} />
      </form>

      <form action={pairAction} className={CARD} aria-label="ارسال هم‌زمان والد و معلم">
        <h3 className="text-sm font-extrabold text-slate-900">ارسال هم‌زمان والد و معلم</h3>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          دو لینک مستقل ساخته می‌شود؛ معلم به نتیجه فرم والد یا اطلاعات بالینی دسترسی ندارد و مقایسه پس از تکمیل هر دو در همین صفحه انجام می‌شود.
        </p>
        <input type="hidden" name="subjectId" value={subjectId} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TimepointFields />
          <label className={LABEL}>
            انقضای لینک‌ها
            <select name="expiresHours" defaultValue="72" className={INPUT}>
              <option value="24">۲۴ ساعت</option>
              <option value="72">۷۲ ساعت</option>
              <option value="168">۷ روز</option>
            </select>
          </label>
          <label className={LABEL}>
            نام والد/سرپرست (اختیاری)
            <input name="respondentNameParent" maxLength={120} className={INPUT} />
          </label>
          <label className={LABEL}>
            نام معلم (اختیاری)
            <input name="respondentNameTeacher" maxLength={120} className={INPUT} />
          </label>
          <label className={LABEL}>
            موبایل والد برای پیامک لینک (اختیاری)
            <input name="respondentPhoneParent" inputMode="tel" dir="ltr" maxLength={30} className={`${INPUT} text-left`} placeholder="0912…" />
          </label>
          <label className={LABEL}>
            موبایل معلم برای پیامک لینک (اختیاری)
            <input name="respondentPhoneTeacher" inputMode="tel" dir="ltr" maxLength={30} className={`${INPUT} text-left`} placeholder="0912…" />
          </label>
        </div>
        <button type="submit" disabled={pairPending} className={`${BTN} mt-4`}>
          {pairPending ? "در حال ساخت…" : "ساخت هر دو لینک"}
        </button>
        <StateBox state={pairState} />
      </form>
    </div>
  );
}

export function ConnersCancelSessionForm({ sessionId }: { sessionId: string }) {
  const [state, action, pending] = useActionState<ConnersActionState, FormData>(cancelConnersSessionAction, {});
  if (state.ok) return <span className="text-[11px] font-bold text-slate-400">لغو شد</span>;
  return (
    <form
      action={action}
      className="inline"
      onSubmit={(e) => {
        if (!window.confirm("این جلسه لغو شود؟ پاسخ‌دهنده دیگر به آن دسترسی نخواهد داشت.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <button type="submit" disabled={pending} className="text-[11px] font-bold text-rose-700 hover:underline disabled:opacity-60">
        {pending ? "…" : "لغو جلسه"}
      </button>
      {state.error && (
        <span role="alert" className="ms-1 text-[10px] font-bold text-rose-700">
          {state.error}
        </span>
      )}
    </form>
  );
}

export function ConnersResultLink({ resultId }: { resultId: string }) {
  return (
    <Link href={`/conners/results/${resultId}`} className="text-[11px] font-bold text-brand-700 hover:underline">
      مشاهده گزارش
    </Link>
  );
}
