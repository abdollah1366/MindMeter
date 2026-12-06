"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import AudioRecorder from "@/components/AudioRecorder";
import {
  BEHAVIORAL_ITEMS,
  CONDITION_ITEMS,
  EDUCATION_LEVELS,
  LANGUAGE_LEVELS,
  LANGUAGE_OPTIONS,
  LIKERT_LABELS,
  SITUATIONAL_ITEMS,
  SKILL_ITEMS,
} from "@/lib/applicant";
import { submitJobApplication, type SubmitState } from "@/server/applications";

const input = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-brand-500";
const card = "rounded-3xl border border-slate-200 bg-white p-5 sm:p-6";

function fa(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

function SectionTitle({ n, title, subtitle }: { n: number; title: string; subtitle?: string }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-extrabold text-brand-700">{fa(n)}</span>
      <div>
        <h2 className="text-lg font-extrabold text-slate-800">{title}</h2>
        {subtitle && <p className="mt-1 text-sm leading-6 text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );
}

export default function JobApplicationForm() {
  const [state, formAction, actionPending] = useActionState<SubmitState, FormData>(submitJobApplication, {});
  const [transitionPending, startTransition] = useTransition();
  const pending = transitionPending || actionPending;

  /**
   * فرم را با action مستقیم ارسال نمی‌کنیم تا React بعد از هر پاسخ، فیلدها را
   * پاک نکند؛ به این ترتیب در صورت خطا همه‌ی پاسخ‌ها (و فایل صوتی) سر جای خود
   * می‌مانند و متقاضی لازم نیست فرم را از اول پر کند.
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  if (state.ok) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <p className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-600 text-2xl text-white">✓</p>
        <h2 className="mt-4 text-2xl font-extrabold text-emerald-900">درخواست شما ثبت شد</h2>
        <p className="mt-3 text-sm leading-7 text-emerald-900">
          کد پیگیری شما:{" "}
          <span dir="ltr" className="rounded-lg bg-white px-3 py-1 font-mono font-bold tracking-wider">
            {state.reference}
          </span>
        </p>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-emerald-800">
          نتیجه‌ی ارزیابی این درخواست محرمانه است و فقط مدیر سایت به آن دسترسی دارد؛ هیچ امتیاز یا نتیجه‌ای به متقاضی نمایش داده
          نمی‌شود. در صورت نیاز به مصاحبه، تیم مایندمتر با شما تماس می‌گیرد.
        </p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">
          بازگشت به صفحه‌ی اصلی
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
        <p className="font-bold">پیش از شروع بخوانید</p>
        <p>
          این فرم برای بررسی درخواست همکاری با مایندمتر است. پاسخ‌ها و فایل صوتی شما فقط در اختیار مدیر سایت قرار می‌گیرد و
          نتیجه‌ی ارزیابی هرگز برای متقاضی نمایش داده نمی‌شود. اگر هنگام ارسال خطایی رخ دهد، پاسخ‌های واردشده پاک نمی‌شوند.
        </p>
      </div>

      {/* ───── اطلاعات شخصی ───── */}
      <section className={card}>
        <SectionTitle n={0} title="اطلاعات شخصی و تماس" subtitle="لطفاً اطلاعات را کامل و دقیق وارد کنید؛ برای تماس‌های بعدی از همین اطلاعات استفاده می‌شود." />
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-sm text-slate-600">نام و نام خانوادگی *</span>
            <input name="fullName" required maxLength={80} autoComplete="name" className={input} />
          </label>
          <label>
            <span className="text-sm text-slate-600">سن *</span>
            <input name="age" type="number" required inputMode="numeric" min={15} max={75} className={input} placeholder="مثلاً ۲۸" />
          </label>
          <label>
            <span className="text-sm text-slate-600">سطح تحصیلات *</span>
            <select name="education" required defaultValue="" className={input}>
              <option value="" disabled>
                انتخاب کنید
              </option>
              {EDUCATION_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-sm text-slate-600">شماره تماس *</span>
            <input name="phone" type="tel" required dir="ltr" inputMode="tel" autoComplete="tel" className={input} placeholder="09121234567" />
          </label>
          <label>
            <span className="text-sm text-slate-600">زبان *</span>
            <select name="language" required defaultValue="" className={input}>
              <option value="" disabled>
                انتخاب کنید
              </option>
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-sm text-slate-600">سطح تسلط زبان *</span>
            <select name="languageLevel" required defaultValue="" className={input}>
              <option value="" disabled>
                انتخاب کنید
              </option>
              {LANGUAGE_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className="text-sm text-slate-600">سابقه‌ی کاری *</span>
            <textarea name="workHistory" required rows={3} maxLength={1500} className={input} placeholder="در صورت نداشتن سابقه، «ندارم» بنویسید." />
          </label>
          <label className="sm:col-span-2">
            <span className="text-sm text-slate-600">ساعات در دسترس برای همکاری *</span>
            <input name="availability" required maxLength={200} className={input} placeholder="مثلاً شنبه تا چهارشنبه، ۹ تا ۱۷" />
          </label>
        </div>
      </section>

      {/* ───── بخش اول ───── */}
      <section className={card}>
        <SectionTitle
          n={1}
          title="ویژگی‌های رفتاری"
          subtitle="برای هر عبارت یکی از گزینه‌ها را انتخاب کنید. پاسخ صادقانه به بررسی دقیق‌تر درخواست کمک می‌کند."
        />
        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-surface p-3 text-xs text-slate-500">
          {LIKERT_LABELS.map((o) => (
            <span key={o.value}>
              {fa(o.value)}. {o.label}
            </span>
          ))}
        </div>
        <ol className="space-y-4">
          {BEHAVIORAL_ITEMS.map((item) => (
            <li key={item.n} className="rounded-2xl border border-slate-100 p-3 sm:p-4">
              <p className="text-sm leading-7 text-slate-700">
                <span className="me-1 font-bold text-brand-700">{fa(item.n)}.</span>
                {item.text}
              </p>
              <div className="mt-2 flex gap-1.5" aria-label={`پاسخ سؤال ${fa(item.n)}`}>
                {LIKERT_LABELS.map((o) => (
                  <label key={o.value} title={o.label} className="cursor-pointer">
                    <input type="radio" name={`q${item.n}`} value={o.value} required className="peer sr-only" />
                    <span className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-sm text-slate-500 transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:font-bold peer-checked:text-white hover:border-brand-400">
                      {fa(o.value)}
                    </span>
                    <span className="sr-only">{o.label}</span>
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ───── بخش دوم ───── */}
      <section className={card}>
        <SectionTitle
          n={2}
          title="موقعیت‌های واقعی شغلی"
          subtitle="به هر موقعیت با زبان خودتان پاسخ دهید؛ پاسخ کوتاه هم پذیرفته می‌شود."
        />
        <div className="space-y-4">
          {SITUATIONAL_ITEMS.map((item) => (
            <label key={item.n} className="block">
              <span className="text-sm leading-7 text-slate-700">
                <span className="me-1 font-bold text-brand-700">{fa(item.n)}.</span>
                {item.text}
              </span>
              <textarea name={`s${item.n}`} required rows={3} maxLength={2000} className={input} />
            </label>
          ))}
        </div>
      </section>

      {/* ───── بخش سوم ───── */}
      <section className={card}>
        <SectionTitle n={3} title="مهارت‌های عملی" subtitle="میزان تسلط خود را صادقانه مشخص کنید؛ این بخش در ارزیابی اجرایی و کامپیوتری استفاده می‌شود." />

        <p className="text-sm leading-7 text-slate-700">
          <span className="me-1 font-bold text-brand-700">۲۹.</span>
          میزان تسلط خود را به موارد زیر از ۱ تا ۵ مشخص کنید.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SKILL_ITEMS.map((skill) => (
            <label key={skill.key} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <span className="text-sm text-slate-700">{skill.label}</span>
              <select
                name={`skill_${skill.key}`}
                required
                defaultValue=""
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-500"
              >
                <option value="" disabled>
                  انتخاب
                </option>
                {[1, 2, 3, 4, 5].map((v) => (
                  <option key={v} value={v}>
                    {fa(v)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <label className="mt-5 block">
          <span className="text-sm leading-7 text-slate-700">
            <span className="me-1 font-bold text-brand-700">۳۰.</span>
            یک پیام حرفه‌ای برای کاربری بنویسید که هزینه دوره را پرسیده، اما هنوز ثبت‌نام نکرده است.
          </span>
          <textarea name="task30" required rows={4} maxLength={2000} className={input} />
        </label>

        <div className="mt-5">
          <p className="text-sm leading-7 text-slate-700">
            <span className="me-1 font-bold text-brand-700">۳۱.</span>
            <span className="me-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">اختیاری</span>
            اگر مایل بودید، یک فایل صوتی ۶۰ تا ۹۰ ثانیه‌ای ضبط کنید و در آن خودتان را معرفی کرده و یک دوره‌ی آموزشی فرضی
            مایندمتر را به مخاطب معرفی کنید.
          </p>
          <div className="mt-3">
            <AudioRecorder />
          </div>
        </div>

        <label className="mt-5 block">
          <span className="text-sm leading-7 text-slate-700">
            <span className="me-1 font-bold text-brand-700">۳۲.</span>
            توضیح دهید برای مدیریت روزانه تماس‌ها، پیام‌ها، ثبت‌نام‌ها و پیگیری کاربران از چه روشی استفاده می‌کنید.
          </span>
          <textarea name="task32" required rows={4} maxLength={2000} className={input} />
        </label>
      </section>

      {/* ───── بخش چهارم ───── */}
      <section className={card}>
        <SectionTitle n={4} title="شرایط همکاری" subtitle="پاسخ‌های شما برای هماهنگی شرایط همکاری استفاده می‌شود." />
        <div className="space-y-4">
          {CONDITION_ITEMS.map((item) => (
            <label key={item.n} className="block">
              <span className="text-sm leading-7 text-slate-700">
                <span className="me-1 font-bold text-brand-700">{fa(item.n)}.</span>
                {item.text}
              </span>
              <textarea name={`c${item.n}`} required rows={2} maxLength={600} className={input} />
            </label>
          ))}
        </div>
      </section>

      {/* ───── اختیاری: فیلد تله ───── */}
      <div className="hidden" aria-hidden="true">
        <label>
          وب‌سایت
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <label className="flex items-start gap-3 text-sm leading-7 text-slate-700">
          <input type="checkbox" name="consent" value="yes" required className="mt-1.5 h-4 w-4 rounded border-slate-300" />
          <span>
            تأیید می‌کنم اطلاعات و فایل صوتی من فقط برای بررسی درخواست همکاری با مایندمتر استفاده می‌شود و نتیجه‌ی ارزیابی
            محرمانه است و به من نمایش داده نمی‌شود.
          </span>
        </label>

        {state.error && (
          <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm leading-6 text-rose-700" role="alert">
            {state.error}
          </p>
        )}

        <button
          disabled={pending}
          className="mt-5 w-full rounded-xl bg-brand-600 px-8 py-3 font-bold text-white hover:bg-brand-700 disabled:opacity-60 sm:w-auto"
        >
          {pending ? "در حال ارسال…" : "ارسال درخواست همکاری"}
        </button>
      </section>
    </form>
  );
}
