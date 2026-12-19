"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { saveCareerProfile, type CareerProfileState } from "@/server/careers";
import { EDUCATION_LEVELS, LANGUAGE_LEVELS, LANGUAGE_OPTIONS } from "@/lib/applicant";
import { COOPERATION_TYPE_OPTIONS } from "@/lib/careers/status";
import { GRADUATION_STATUSES, PROFILE_COMPUTER_SKILLS } from "@/lib/careers/types";

export type CareerProfileInitial = {
  fullName: string;
  email: string;
  province: string;
  city: string;
  educationLevel: string;
  fieldOfStudy: string;
  university: string;
  graduationStatus: string;
  workHistory: string;
  researchHistory: string;
  teachingHistory: string;
  primaryLanguage: string;
  primaryLanguageLevel: string;
  otherLanguages: string;
  skills: string;
  computerSkills: string[];
  availabilityHours: string;
  cooperationType: string;
  startDate: string;
  expectedCompensation: string;
  resumeText: string;
  portfolioUrl: string;
  websiteUrl: string;
  linkedinUrl: string;
  referralSource: string;
};

const inputCls =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const cardCls = "rounded-3xl border border-slate-200 bg-white p-4 sm:p-6";
const labelCls = "block text-sm font-bold text-slate-700";
const hintCls = "mt-1 block text-xs leading-6 text-slate-400";

function Field({
  name,
  label,
  error,
  hint,
  children,
}: {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={`cp-${name}`} className={labelCls}>
        {label}
      </label>
      {children}
      {hint && <span className={hintCls}>{hint}</span>}
      {error && (
        <p id={`cp-${name}-error`} role="alert" className="mt-1 text-xs font-bold text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

export default function CareerProfileForm({
  initial,
  next = "",
  hasExistingProfile = false,
}: {
  initial: CareerProfileInitial;
  next?: string;
  hasExistingProfile?: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<CareerProfileState, FormData>(saveCareerProfile, {});
  const summaryRef = useRef<HTMLDivElement>(null);
  const errors = state.fieldErrors ?? {};
  const v = (key: keyof CareerProfileInitial): string => {
    const fromState = state.values?.[key];
    if (typeof fromState === "string") return fromState;
    const fromInitial = initial[key];
    return typeof fromInitial === "string" ? fromInitial : "";
  };
  const checkboxCsv = state.values?.computerSkillsCsv;
  const selectedSkills = checkboxCsv !== undefined ? checkboxCsv.split(",").filter(Boolean) : initial.computerSkills;

  useEffect(() => {
    if (state.redirectTo && state.redirectTo.startsWith("/login?")) router.push(state.redirectTo);
  }, [state.redirectTo, router]);

  useEffect(() => {
    if (state.error) summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state]);

  return (
    <form action={action} noValidate className="space-y-4">
      <input type="hidden" name="next" value={next} />

      {state.ok && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold leading-7 text-emerald-800">
          ✓ پروفایل همکاری شما ذخیره شد. حالا می‌توانید درخواست همکاری ثبت کنید.
          {(next || hasExistingProfile) && (
            <span className="mt-2 block">
              <Link href={next || "/careers#positions"} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">
                {next ? "ادامه‌ی ثبت درخواست" : "مشاهده‌ی موقعیت‌های همکاری"}
              </Link>
            </span>
          )}
        </div>
      )}

      {state.error && (
        <div ref={summaryRef} role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-7 text-rose-800">
          <p className="font-bold">{state.error}</p>
          {Object.keys(errors).length > 0 && (
            <p className="mt-1 text-xs">موارد دارای خطا در همان بخش مشخص شده‌اند؛ بقیه‌ی پاسخ‌های شما حفظ شده است.</p>
          )}
        </div>
      )}

      <section className={cardCls} aria-labelledby="cp-personal">
        <h2 id="cp-personal" className="text-base font-extrabold text-slate-900">
          ۱. اطلاعات شخصی و تماس
        </h2>
        <p className="mt-1 text-xs leading-6 text-slate-500">
          فقط اطلاعات لازم برای همکاری را وارد کنید. سن، جنسیت، وضعیت تأهل و نشانی دقیق منزل پرسیده نمی‌شود و در امتیازدهی خودکار استفاده نمی‌شود.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="fullName" label="نام و نام خانوادگی *" error={errors.fullName}>
            <input
              id="cp-fullName"
              name="fullName"
              defaultValue={v("fullName")}
              required
              maxLength={80}
              autoComplete="name"
              aria-invalid={errors.fullName ? true : undefined}
              aria-describedby={errors.fullName ? "cp-fullName-error" : undefined}
              className={inputCls}
            />
          </Field>
          <Field name="email" label="ایمیل (اختیاری)" error={errors.email}>
            <input
              id="cp-email"
              name="email"
              type="email"
              dir="ltr"
              defaultValue={v("email")}
              maxLength={160}
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "cp-email-error" : undefined}
              className={inputCls}
            />
          </Field>
          <Field name="province" label="استان محل سکونت *" error={errors.province}>
            <input id="cp-province" name="province" defaultValue={v("province")} required maxLength={60} className={inputCls} aria-invalid={errors.province ? true : undefined} />
          </Field>
          <Field name="city" label="شهر محل سکونت *" error={errors.city}>
            <input id="cp-city" name="city" defaultValue={v("city")} required maxLength={60} className={inputCls} aria-invalid={errors.city ? true : undefined} />
          </Field>
        </div>
        <p className="mt-2 text-[11px] leading-6 text-slate-400">
          شماره موبایل از حساب کاربری شما (تأییدشده با پیامک) خوانده می‌شود و در این فرم وارد نمی‌گردد.
        </p>
      </section>

      <section className={cardCls} aria-labelledby="cp-education">
        <h2 id="cp-education" className="text-base font-extrabold text-slate-900">
          ۲. تحصیلات
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="educationLevel" label="سطح تحصیلات *" error={errors.educationLevel}>
            <select id="cp-educationLevel" name="educationLevel" defaultValue={v("educationLevel")} required className={inputCls} aria-invalid={errors.educationLevel ? true : undefined}>
              <option value="">انتخاب کنید…</option>
              {EDUCATION_LEVELS.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </Field>
          <Field name="fieldOfStudy" label="رشته‌ی تحصیلی *" error={errors.fieldOfStudy}>
            <input id="cp-fieldOfStudy" name="fieldOfStudy" defaultValue={v("fieldOfStudy")} required maxLength={100} className={inputCls} aria-invalid={errors.fieldOfStudy ? true : undefined} />
          </Field>
          <Field name="university" label="دانشگاه / مؤسسه (اختیاری)" error={errors.university}>
            <input id="cp-university" name="university" defaultValue={v("university")} maxLength={120} className={inputCls} />
          </Field>
          <Field name="graduationStatus" label="وضعیت تحصیلی *" error={errors.graduationStatus}>
            <select id="cp-graduationStatus" name="graduationStatus" defaultValue={v("graduationStatus")} required className={inputCls} aria-invalid={errors.graduationStatus ? true : undefined}>
              <option value="">انتخاب کنید…</option>
              {GRADUATION_STATUSES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className={cardCls} aria-labelledby="cp-experience">
        <h2 id="cp-experience" className="text-base font-extrabold text-slate-900">
          ۳. تجربه‌ی کاری، پژوهشی و آموزشی
        </h2>
        <div className="mt-4 grid gap-4">
          <Field name="workHistory" label="سابقه‌ی کاری مرتبط (اختیاری)" error={errors.workHistory} hint="نقش‌ها، مدت و دستاوردهای مشخص را کوتاه بنویسید. حداکثر ۱۵۰۰ نویسه.">
            <textarea id="cp-workHistory" name="workHistory" rows={4} defaultValue={v("workHistory")} maxLength={1500} className={inputCls + " leading-7"} aria-invalid={errors.workHistory ? true : undefined} />
          </Field>
          <Field name="researchHistory" label="سابقه‌ی پژوهشی (اختیاری)" error={errors.researchHistory} hint="پروژه‌ها، مقالات یا همکاری‌های پژوهشی مرتبط. حداکثر ۱۵۰۰ نویسه.">
            <textarea id="cp-researchHistory" name="researchHistory" rows={3} defaultValue={v("researchHistory")} maxLength={1500} className={inputCls + " leading-7"} />
          </Field>
          <Field name="teachingHistory" label="سابقه‌ی تدریس یا آموزش (اختیاری)" error={errors.teachingHistory} hint="دوره‌ها، کارگاه‌ها یا آموزش‌هایی که برگزار کرده‌اید. حداکثر ۱۵۰۰ نویسه.">
            <textarea id="cp-teachingHistory" name="teachingHistory" rows={3} defaultValue={v("teachingHistory")} maxLength={1500} className={inputCls + " leading-7"} />
          </Field>
        </div>
      </section>

      <section className={cardCls} aria-labelledby="cp-skills">
        <h2 id="cp-skills" className="text-base font-extrabold text-slate-900">
          ۴. زبان‌ها و مهارت‌ها
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="primaryLanguage" label="زبان اصلی همکاری (اختیاری)" error={errors.primaryLanguage}>
            <select id="cp-primaryLanguage" name="primaryLanguage" defaultValue={v("primaryLanguage")} className={inputCls}>
              <option value="">انتخاب کنید…</option>
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field name="primaryLanguageLevel" label="سطح تسلط (اختیاری)" error={errors.primaryLanguageLevel}>
            <select id="cp-primaryLanguageLevel" name="primaryLanguageLevel" defaultValue={v("primaryLanguageLevel")} className={inputCls}>
              <option value="">انتخاب کنید…</option>
              {LANGUAGE_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field name="otherLanguages" label="زبان‌های دیگر (اختیاری)" error={errors.otherLanguages}>
            <input id="cp-otherLanguages" name="otherLanguages" defaultValue={v("otherLanguages")} maxLength={200} className={inputCls} placeholder="مثلاً انگلیسی — متوسط" />
          </Field>
          <Field name="skills" label="مهارت‌های تخصصی (اختیاری)" error={errors.skills} hint="با ویرگول جدا کنید؛ حداکثر ۲۰ مهارت.">
            <input id="cp-skills" name="skills" defaultValue={v("skills")} maxLength={600} className={inputCls} placeholder="مثلاً تحلیل داده، تدریس آنلاین، طراحی آزمون" />
          </Field>
        </div>
        <fieldset className="mt-4">
          <legend className={labelCls}>مهارت‌های رایانه‌ای و ابزارها (اختیاری)</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PROFILE_COMPUTER_SKILLS.map((skill) => (
              <label key={skill} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:border-brand-300">
                <input type="checkbox" name="computerSkills" value={skill} defaultChecked={selectedSkills.includes(skill)} className="h-4 w-4 accent-brand-600" />
                <span>{skill}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className={cardCls} aria-labelledby="cp-availability">
        <h2 id="cp-availability" className="text-base font-extrabold text-slate-900">
          ۵. دسترس‌پذیری و مدل همکاری
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="availabilityHours" label="ساعات و روزهای در دسترس بودن *" error={errors.availabilityHours} hint="مثلاً شنبه تا چهارشنبه ۹ تا ۱۷ — حداقل ۲ نویسه.">
            <input id="cp-availabilityHours" name="availabilityHours" defaultValue={v("availabilityHours")} required maxLength={200} className={inputCls} aria-invalid={errors.availabilityHours ? true : undefined} />
          </Field>
          <Field name="cooperationType" label="مدل همکاری مورد نظر *" error={errors.cooperationType}>
            <input id="cp-cooperationType" name="cooperationType" list="cp-cooperationTypes" defaultValue={v("cooperationType")} required maxLength={80} className={inputCls} aria-invalid={errors.cooperationType ? true : undefined} />
            <datalist id="cp-cooperationTypes">
              {COOPERATION_TYPE_OPTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field name="startDate" label="زمان احتمالی شروع (اختیاری)" error={errors.startDate}>
            <input id="cp-startDate" name="startDate" defaultValue={v("startDate")} maxLength={80} className={inputCls} placeholder="مثلاً از ابتدای ماه آینده" />
          </Field>
          <Field name="expectedCompensation" label="حقوق یا دستمزد مورد انتظار (اختیاری)" error={errors.expectedCompensation} hint="این عدد توافقی است و هیچ تعهد مالی ایجاد نمی‌کند.">
            <input id="cp-expectedCompensation" name="expectedCompensation" defaultValue={v("expectedCompensation")} maxLength={120} className={inputCls} />
          </Field>
        </div>
      </section>

      <section className={cardCls} aria-labelledby="cp-portfolio">
        <h2 id="cp-portfolio" className="text-base font-extrabold text-slate-900">
          ۶. رزومه و نمونه‌کار
        </h2>
        <div className="mt-4 grid gap-4">
          <Field name="resumeText" label="خلاصه‌ی رزومه (اختیاری)" error={errors.resumeText} hint="حداکثر ۳۰۰۰ نویسه. از درج اطلاعات حساس مانند شماره‌ی حساب بانکی یا مدارک هویتی خودداری کنید.">
            <textarea id="cp-resumeText" name="resumeText" rows={5} defaultValue={v("resumeText")} maxLength={3000} className={inputCls + " leading-7"} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="portfolioUrl" label="نمونه‌کار / پورتفولیو (اختیاری)" error={errors.portfolioUrl}>
              <input id="cp-portfolioUrl" name="portfolioUrl" type="url" dir="ltr" defaultValue={v("portfolioUrl")} maxLength={300} className={inputCls} placeholder="https://…" />
            </Field>
            <Field name="websiteUrl" label="وب‌سایت یا وبلاگ (اختیاری)" error={errors.websiteUrl}>
              <input id="cp-websiteUrl" name="websiteUrl" type="url" dir="ltr" defaultValue={v("websiteUrl")} maxLength={300} className={inputCls} placeholder="https://…" />
            </Field>
            <Field name="linkedinUrl" label="لینکدین (اختیاری)" error={errors.linkedinUrl}>
              <input id="cp-linkedinUrl" name="linkedinUrl" type="url" dir="ltr" defaultValue={v("linkedinUrl")} maxLength={300} className={inputCls} placeholder="https://…" />
            </Field>
          </div>
          <Field name="referralSource" label="از کجا با مایندمتر آشنا شدید؟ (اختیاری)" error={errors.referralSource}>
            <input id="cp-referralSource" name="referralSource" defaultValue={v("referralSource")} maxLength={120} className={inputCls} />
          </Field>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-7 text-amber-900">
        <p className="max-w-2xl">
          اطلاعات پروفایل شما فقط برای بررسی درخواست‌های همکاری استفاده می‌شود و در امتیازدهی خودکار، سن، جنسیت، وضعیت تأهل یا محل سکونت دقیق به کار نمی‌رود. پس از
          ذخیره می‌توانید درخواست دهید و در هر زمان از پرتال، اطلاعات‌تان را ویرایش یا درخواست حذف ثبت کنید.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/careers" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:border-brand-300">
          بازگشت به فرصت‌ها
        </Link>
        <button type="submit" disabled={pending} className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-brand-700 disabled:opacity-60">
          {pending ? "در حال ذخیره…" : "ذخیره‌ی پروفایل همکاری"}
        </button>
      </div>
    </form>
  );
}
