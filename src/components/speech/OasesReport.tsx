import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import type { OasesStoredResult } from "@/lib/speech/oases-types";

type Props = {
  result: OasesStoredResult;
  createdAt?: Date | string | null;
  showHeader?: boolean;
};

export default function OasesReport({ result, createdAt, showHeader = true }: Props) {
  const date = createdAt
    ? createdAt instanceof Date
      ? formatJalali(createdAt)
      : createdAt
    : null;

  return (
    <div className="space-y-5 font-sans">
      {showHeader ? (
        <header className="border-b-2 border-brand-500 pb-4">
          <p className="text-xl font-extrabold text-brand-700">مایندمتر</p>
          <p className="text-xs text-slate-400" dir="ltr">
            www.mindmetr.ir
          </p>
          <h1 className="mt-4 text-lg font-extrabold text-slate-800">
            ارزیابی تأثیر لکنت بر زندگی (OASES)
          </h1>
        </header>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-700">اطلاعات ارزیابی</h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {date ? (
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <dt className="text-[11px] text-slate-500">تاریخ ارزیابی</dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-700">{date}</dd>
            </div>
          ) : null}
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-[11px] text-slate-500">نسخه‌ی فرم</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-700">
              {result.form.label} — {toPersianDigits(result.form.itemCount)} گویه
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-[11px] text-slate-500">ارزیاب</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-700">
              {result.evaluator.kind === "PHYSICIAN" ? "پزشک" : "روان‌شناس"}
            </dd>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-700">نمره‌های بخش‌ها</h2>
        <div className="mt-3 space-y-2">
          {result.sections.map((section) => (
            <div
              key={section.id}
              className="flex items-center justify-between gap-3 border-b border-slate-100 py-1.5 text-sm"
            >
              <span className="text-slate-600">{section.label}</span>
              <span className="shrink-0 font-bold text-slate-800" dir="ltr">
                {toPersianDigits(section.score)}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs leading-6 text-slate-500">
          نمره‌ها همان مقادیر برگه‌ی رسمی OASES هستند و سامانه آن‌ها را بازمحاسبه نکرده است.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-700">نمره‌ی کل تأثیر</h2>
        <div className="mt-3 rounded-xl bg-brand-50 p-4 text-center">
          <p className="text-4xl font-extrabold text-brand-700" dir="ltr">
            {toPersianDigits(result.overallScore)}
          </p>
          <p className="mt-1 text-sm text-brand-800">از ۵</p>
        </div>
        <p className="mt-2 text-xs leading-6 text-slate-500">
          این نمره بیانگر میزان تأثیر گزارش‌شده‌ی لکنت بر زندگی است، نه شدت مشاهده‌ای لکنت.
        </p>
      </section>

      {result.notes ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-8 text-slate-600">
          <h2 className="mb-2 text-sm font-bold text-slate-700">توضیحات ارزیاب</h2>
          <p className="whitespace-pre-line">{result.notes}</p>
        </section>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-7 text-slate-500">
        <p>
          OASES یک ابزار دارای حق نشر است. این سامانه گویه‌های رسمی را بازتولید نمی‌کند و
          فقط نمره‌های حاصل از اجرای نسخه‌ی رسمی را ثبت می‌کند. هیچ آستانه، برچسب شدت
          (خفیف/متوسط/شدید) یا تفسیر بالینی در این صفحه ارائه نمی‌شود و این پیاده‌سازی
          ترجمه یا نسخه‌ی اعتبارسنجی‌شده‌ی فارسی OASES نیست. تفسیر نتیجه بر عهده‌ی
          متخصص و بر اساس راهنمای رسمی ابزار است.
        </p>
      </section>
    </div>
  );
}
