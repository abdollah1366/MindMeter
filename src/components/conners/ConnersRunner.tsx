"use client";

/**
 * رانر کانرز برای پاسخ‌دهنده (والد/معلم/خود فرد):
 * ۱) مشخصات ۲) گویه‌ها (تکی یا فهرست کامل) ۳) مرور و ثبت نهایی.
 * پاسخ‌ها و مشخصات به‌صورت خودکار در پیش‌نویس سروری جلسه ذخیره می‌شوند.
 * نمره‌گذاری فقط در سرور انجام می‌شود؛ این کامپوننت فقط پاسخ جمع می‌کند.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { completeConnersSessionAction, saveConnersDraftAction } from "@/server/conners";
import type { ConnersRunnerLoad } from "@/lib/conners/conners.server";
import { toPersianDigits } from "@/lib/scoring";
import JalaliDatePicker from "@/components/JalaliDatePicker";

type DemoState = Record<string, string>;

const SEX_OPTIONS = [
  { value: "MALE", label: "مرد/پسر" },
  { value: "FEMALE", label: "زن/دختر" },
  { value: "OTHER", label: "سایر" },
  { value: "UNKNOWN", label: "ترجیح می‌دهم ذکر نکنم" },
];

const fa = (n: number | string): string => toPersianDigits(String(n));

export default function ConnersRunner({
  data,
  accessToken,
}: {
  data: ConnersRunnerLoad;
  accessToken: string | null;
}) {
  const { session, test } = data;
  const respondentType = session.respondentType;
  const isTeacher = respondentType === "TEACHER";
  const isSelf = respondentType === "SELF";

  const [step, setStep] = useState<"demo" | "items" | "review" | "done">("demo");
  const [answers, setAnswers] = useState<Record<string, number>>(() => data.draft?.answers ?? {});
  const [index, setIndex] = useState<number>(() => {
    const ci = data.draft?.currentIndex ?? 0;
    return Math.min(Math.max(0, ci), Math.max(0, test.questions.length - 1));
  });
  const [viewMode, setViewMode] = useState<"single" | "all">("single");
  const [demo, setDemo] = useState<DemoState>(() => {
    const base: DemoState = {
      subjectName: data.draft?.demographics.subjectName ?? session.subjectDisplayName,
      birthDate: data.draft?.demographics.birthDate ?? session.subjectBirthDate ?? "",
      sex: data.draft?.demographics.sex ?? (session.subjectSex !== "UNKNOWN" ? session.subjectSex : ""),
      grade: data.draft?.demographics.grade ?? session.grade ?? "",
      respondentName: data.draft?.demographics.respondentName ?? session.respondentName ?? "",
      respondentRelation: data.draft?.demographics.respondentRelation ?? "",
      teacherAcquaintance: data.draft?.demographics.teacherAcquaintance ?? "",
      observationConditions: data.draft?.demographics.observationConditions ?? "",
      adultEducation: data.draft?.demographics.adultEducation ?? "",
      adultEmployment: data.draft?.demographics.adultEmployment ?? "",
      maritalStatus: data.draft?.demographics.maritalStatus ?? "",
      fieldOfStudy: data.draft?.demographics.fieldOfStudy ?? "",
      priorDiagnosis: data.draft?.demographics.priorDiagnosis ?? "",
      medicationStatus: data.draft?.demographics.medicationStatus ?? "",
    };
    return base;
  });
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(data.completedResultId);
  const hydratedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const answeredCount = Object.keys(answers).length;
  const total = test.questions.length;
  const missingIds = test.questions.filter((q) => answers[q.id] === undefined).map((q) => q.id);

  const persist = useCallback(
    async (nextAnswers: Record<string, number>, nextDemo: DemoState, nextIndex: number) => {
      setSaveState("saving");
      const res = await saveConnersDraftAction({
        sessionId: session.id,
        token: accessToken,
        answers: nextAnswers,
        demographics: nextDemo,
        currentIndex: nextIndex,
      });
      setSaveState(res.ok ? "saved" : "error");
    },
    [accessToken, session.id],
  );

  // ذخیره خودکار با وقفه کوتاه پس از هر تغییر (رد کردن مقدار اولیه هنگام mount)
  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    if (step === "done") return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void persist(answers, demo, index);
    }, 800);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [answers, demo, index, persist, step]);

  function setDemoField(key: string, value: string) {
    setDemo((d) => ({ ...d, [key]: value }));
  }

  function choose(questionId: string, value: number) {
    setAnswers((a) => {
      const next = { ...a, [questionId]: value };
      return next;
    });
    if (viewMode === "single") {
      setIndex((i) => Math.min(i + 1, total - 1));
    }
  }

  const current = test.questions[index];

  async function handleSubmit() {
    setSubmitting(true);
    setSubmitError(null);
    const res = await completeConnersSessionAction({
      sessionId: session.id,
      token: accessToken,
      answers,
      demographics: demo,
    });
    setSubmitting(false);
    if (res.ok && res.resultId) {
      setResultId(res.resultId);
      setStep("done");
    } else {
      setSubmitError(res.error ?? "ثبت پاسخ‌ها انجام نشد.");
    }
  }

  if (step === "done" || session.status === "COMPLETED") {
    return (
      <div className="mx-auto w-full max-w-2xl rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-4xl" aria-hidden="true">✓</p>
        <h1 className="mt-3 text-xl font-extrabold text-emerald-900">پاسخ شما ثبت شد</h1>
        <p className="mt-2 text-sm leading-7 text-emerald-800">
          پاسخ‌ها برای بررسی در اختیار متخصص قرار گرفت. نتیجه‌گیری بالینی نیازمند بررسی متخصص است و این ثبت به‌تنهایی به معنای تشخیص نیست.
        </p>
        {data.canViewResult && resultId && (
          <Link
            href={`/conners/results/${resultId}`}
            className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
          >
            مشاهده گزارش
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="rounded-3xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">{test.title}</h1>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              پاسخ‌دهنده: {respondentType === "PARENT" ? "والد/سرپرست" : respondentType === "TEACHER" ? "معلم" : "خود فرد"}
              {" · "}زمان تقریبی: {fa(test.estimatedMinutes)} دقیقه
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-600" role="status">
            {saveState === "saving" ? "در حال ذخیره…" : saveState === "saved" ? "ذخیره شد" : saveState === "error" ? "خطا در ذخیره خودکار" : "ذخیره خودکار فعال"}
          </span>
        </div>
        <div className="mt-3" aria-hidden="true">
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand-600 transition-all"
              style={{ width: `${total ? Math.round((answeredCount / total) * 100) : 0}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {fa(answeredCount)} از {fa(total)} گویه پاسخ داده شده است
          </p>
        </div>
        {/* مراحل */}
        <ol className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold" aria-label="مراحل تکمیل">
          {(
            [
              ["demo", "مشخصات"],
              ["items", "پاسخ به گویه‌ها"],
              ["review", "مرور و ثبت نهایی"],
            ] as const
          ).map(([key, label]) => (
            <li
              key={key}
              className={`rounded-full px-3 py-1 ${step === key ? "bg-brand-600 text-white" : "bg-surface text-slate-500"}`}
              aria-current={step === key ? "step" : undefined}
            >
              {label}
            </li>
          ))}
        </ol>
      </header>

      {step === "demo" && (
        <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5" aria-label="مشخصات">
          <p className="text-sm font-bold text-slate-800">مشخصات آزمودنی و پاسخ‌دهنده</p>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            اطلاعات زیر برای انتخاب هنجار مناسب و ثبت دقیق نتیجه استفاده می‌شود. موارد ستاره‌دار الزامی‌اند.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">
              نام آزمودنی *
              <input
                value={demo.subjectName ?? ""}
                onChange={(e) => setDemoField("subjectName", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                maxLength={120}
                required
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              تاریخ تولد آزمودنی *
              <JalaliDatePicker
                name="birthDate"
                value={demo.birthDate ?? ""}
                onChange={(iso) => setDemoField("birthDate", iso)}
                placeholder="تاریخ تولد (شمسی)"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                required
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              جنسیت آزمودنی *
              <select
                value={demo.sex ?? ""}
                onChange={(e) => setDemoField("sex", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                required
              >
                <option value="">انتخاب کنید…</option>
                {SEX_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            {!isSelf && (
              <label className="block text-xs font-bold text-slate-700">
                پایه تحصیلی
                <input
                  value={demo.grade ?? ""}
                  onChange={(e) => setDemoField("grade", e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                  maxLength={60}
                  placeholder="مثلاً: سوم ابتدایی"
                />
              </label>
            )}
            {respondentType === "PARENT" && (
              <>
                <label className="block text-xs font-bold text-slate-700">
                  نام پاسخ‌دهنده *
                  <input
                    value={demo.respondentName ?? ""}
                    onChange={(e) => setDemoField("respondentName", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    maxLength={120}
                    required
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  نسبت با کودک *
                  <select
                    value={demo.respondentRelation ?? ""}
                    onChange={(e) => setDemoField("respondentRelation", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    required
                  >
                    <option value="">انتخاب کنید…</option>
                    <option value="مادر">مادر</option>
                    <option value="پدر">پدر</option>
                    <option value="سرپرست قانونی">سرپرست قانونی</option>
                    <option value="سایر">سایر</option>
                  </select>
                </label>
              </>
            )}
            {isTeacher && (
              <>
                <label className="block text-xs font-bold text-slate-700">
                  نام معلم *
                  <input
                    value={demo.respondentName ?? ""}
                    onChange={(e) => setDemoField("respondentName", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    maxLength={120}
                    required
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  مدت آشنایی با کودک *
                  <select
                    value={demo.teacherAcquaintance ?? ""}
                    onChange={(e) => setDemoField("teacherAcquaintance", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    required
                  >
                    <option value="">انتخاب کنید…</option>
                    <option value="کمتر از یک ماه">کمتر از یک ماه</option>
                    <option value="یک تا شش ماه">یک تا شش ماه</option>
                    <option value="بیش از شش ماه">بیش از شش ماه</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  شرایط مشاهده کودک
                  <textarea
                    value={demo.observationConditions ?? ""}
                    onChange={(e) => setDemoField("observationConditions", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    rows={2}
                    maxLength={1000}
                    placeholder="مثلاً کلاس حضوری، تعداد دانش‌آموزان، موقعیت‌های مشاهده"
                  />
                </label>
              </>
            )}
            {isSelf && (
              <>
                <label className="block text-xs font-bold text-slate-700">
                  سطح تحصیلات
                  <input
                    value={demo.adultEducation ?? ""}
                    onChange={(e) => setDemoField("adultEducation", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    maxLength={120}
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  وضعیت اشتغال
                  <input
                    value={demo.adultEmployment ?? ""}
                    onChange={(e) => setDemoField("adultEmployment", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    maxLength={120}
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  وضعیت تأهل
                  <select
                    value={demo.maritalStatus ?? ""}
                    onChange={(e) => setDemoField("maritalStatus", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                  >
                    <option value="">انتخاب کنید…</option>
                    <option value="مجرد">مجرد</option>
                    <option value="متأهل">متأهل</option>
                    <option value="سایر">سایر</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  رشته تحصیلی
                  <input
                    value={demo.fieldOfStudy ?? ""}
                    onChange={(e) => setDemoField("fieldOfStudy", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    maxLength={120}
                  />
                </label>
              </>
            )}
            {(respondentType === "PARENT" || isSelf) && (
              <>
                <label className="block text-xs font-bold text-slate-700">
                  سابقه تشخیص قبلی <span className="font-normal text-slate-400">(اختیاری)</span>
                  <input
                    value={demo.priorDiagnosis ?? ""}
                    onChange={(e) => setDemoField("priorDiagnosis", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                    maxLength={500}
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  وضعیت مصرف دارو <span className="font-normal text-slate-400">(اختیاری)</span>
                  <select
                    value={demo.medicationStatus ?? ""}
                    onChange={(e) => setDemoField("medicationStatus", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-400"
                  >
                    <option value="">انتخاب کنید…</option>
                    <option value="مصرف نمی‌کند">مصرف نمی‌کند</option>
                    <option value="مصرف می‌کند">مصرف می‌کند</option>
                    <option value="نمی‌داند">نمی‌داند</option>
                  </select>
                </label>
              </>
            )}
          </div>
          {demoError && (
            <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold leading-6 text-rose-800">
              {demoError}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              if (test.slug === "m-chat-rf" && demo.birthDate) {
                const b = new Date(`${demo.birthDate}T00:00:00`);
                if (Number.isFinite(b.getTime())) {
                  const now = new Date();
                  let months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
                  if (now.getDate() < b.getDate()) months -= 1;
                  if (months < 16 || months > 30) {
                    setDemoError("این آزمون برای کودکان ۱۶ تا ۳۰ ماهه است.");
                    return;
                  }
                }
              }
              if (isSelf && demo.birthDate) {
                const b = new Date(`${demo.birthDate}T00:00:00`);
                if (Number.isFinite(b.getTime())) {
                  const now = new Date();
                  let age = now.getFullYear() - b.getFullYear();
                  const m = now.getMonth() - b.getMonth();
                  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
                  if (age < 18) {
                    setDemoError("این آزمون برای افراد ۱۸ سال به بالا است.");
                    return;
                  }
                }
              }
              setDemoError(null);
              setStep("items");
            }}
            className="mt-5 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
          >
            ادامه به گویه‌ها
          </button>
        </section>
      )}

      {step === "items" && (
        <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5" aria-label="گویه‌های آزمون">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-6 text-slate-500">{test.instructions}</p>
            <div className="flex gap-1" role="group" aria-label="نحوه نمایش گویه‌ها">
              <button
                type="button"
                onClick={() => setViewMode("single")}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${viewMode === "single" ? "bg-brand-600 text-white" : "bg-surface text-slate-600"}`}
                aria-pressed={viewMode === "single"}
              >
                تک‌گویه
              </button>
              <button
                type="button"
                onClick={() => setViewMode("all")}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${viewMode === "all" ? "bg-brand-600 text-white" : "bg-surface text-slate-600"}`}
                aria-pressed={viewMode === "all"}
              >
                همه گویه‌ها
              </button>
            </div>
          </div>

          {viewMode === "single" && current && (
            <fieldset className="mt-4">
              <legend className="text-sm font-bold leading-7 text-slate-800">
                گویه {fa(index + 1)} از {fa(total)}: {current.text}
              </legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {(current.options ?? test.options).map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold ${
                      answers[current.id] === opt.value
                        ? "border-brand-500 bg-brand-50 text-brand-800"
                        : "border-slate-200 bg-white text-slate-700 hover:border-brand-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name={current.id}
                      value={opt.value}
                      checked={answers[current.id] === opt.value}
                      onChange={() => choose(current.id, opt.value)}
                      className="accent-brand-600"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  disabled={index === 0}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-40"
                >
                  گویه قبلی
                </button>
                {index < total - 1 ? (
                  <button
                    type="button"
                    onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
                    className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700"
                  >
                    گویه بعدی
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep("review")}
                    className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700"
                  >
                    مرور و ثبت نهایی
                  </button>
                )}
              </div>
            </fieldset>
          )}

          {viewMode === "all" && (
            <div className="mt-4 space-y-4">
              {test.questions.map((question, qi) => (
                <fieldset key={question.id} className="rounded-2xl border border-slate-100 p-3">
                  <legend className="text-sm font-bold leading-7 text-slate-800">
                    {fa(qi + 1)}. {question.text}
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(question.options ?? test.options).map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                          answers[question.id] === opt.value
                            ? "border-brand-500 bg-brand-50 text-brand-800"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        <input
                          type="radio"
                          name={question.id}
                          value={opt.value}
                          checked={answers[question.id] === opt.value}
                          onChange={() => choose(question.id, opt.value)}
                          className="accent-brand-600"
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <button
                type="button"
                onClick={() => setStep("review")}
                className="rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
              >
                مرور و ثبت نهایی
              </button>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStep("demo")}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:border-brand-300"
            >
              بازگشت به مشخصات
            </button>
          </div>
        </section>
      )}

      {step === "review" && (
        <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5" aria-label="مرور پاسخ‌ها">
          <h2 className="text-base font-extrabold text-slate-900">مرور پیش از ثبت نهایی</h2>
          {missingIds.length ? (
            <div role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
              <p className="font-extrabold">{fa(missingIds.length)} گویه بدون پاسخ مانده است و ثبت نهایی ممکن نیست:</p>
              <p className="mt-1">
                {missingIds.map((id) => `گویه ${fa(test.questions.findIndex((q) => q.id === id) + 1)}`).join("، ")}
              </p>
              <button
                type="button"
                onClick={() => {
                  setViewMode("single");
                  const firstMissing = test.questions.findIndex((q) => answers[q.id] === undefined);
                  if (firstMissing >= 0) setIndex(firstMissing);
                  setStep("items");
                }}
                className="mt-2 rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
              >
                رفتن به اولین گویه بدون پاسخ
              </button>
            </div>
          ) : (
            <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs font-bold leading-6 text-emerald-800">
              همه‌ی {fa(total)} گویه پاسخ داده شده‌اند. پس از ثبت نهایی، پاسخ‌ها قابل ویرایش نخواهند بود.
            </p>
          )}
          <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl bg-surface p-3">
              <dt className="text-slate-500">نام آزمودنی</dt>
              <dd className="mt-0.5 font-bold text-slate-800">{demo.subjectName || "—"}</dd>
            </div>
            <div className="rounded-xl bg-surface p-3">
              <dt className="text-slate-500">پاسخ‌دهنده</dt>
              <dd className="mt-0.5 font-bold text-slate-800">{demo.respondentName || "—"}</dd>
            </div>
          </dl>
          {submitError && (
            <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-6 text-rose-800">
              {submitError}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStep("items")}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-bold text-slate-700 hover:border-brand-300"
            >
              بازگشت و ویرایش پاسخ‌ها
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || missingIds.length > 0}
              className="rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting ? "در حال ثبت…" : "ثبت نهایی پاسخ‌ها"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
