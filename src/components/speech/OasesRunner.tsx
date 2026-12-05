"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toPersianDigits } from "@/lib/scoring";
import {
  OASES_FORMS,
  OASES_SCORE_MAX,
  OASES_SCORE_MIN,
  OASES_SECTIONS,
} from "@/lib/speech/oases-types";
import { saveOasesAssessment } from "@/server/oases";

export type OasesPatientOption = {
  id: string;
  name: string;
  age: number | null;
  sex: string | null;
};

type Props = {
  patients: OasesPatientOption[];
  initialPatientId?: string;
};

const SEX_LABEL: Record<string, string> = {
  MALE: "مرد",
  FEMALE: "زن",
  OTHER: "سایر",
};

function parseScoreText(text: string): number | null {
  if (!text.trim()) return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  if (value < OASES_SCORE_MIN || value > OASES_SCORE_MAX) return null;
  return Math.round(value * 100) / 100;
}

export default function OasesRunner({ patients, initialPatientId }: Props) {
  const router = useRouter();
  const fallback =
    patients.find((patient) => patient.id === initialPatientId)?.id ??
    patients[0]?.id ??
    "";
  const [patientId, setPatientId] = useState(fallback);
  const [formId, setFormId] = useState<string>(OASES_FORMS[0].id);
  const [sections, setSections] = useState<Record<string, string>>(() =>
    Object.fromEntries(OASES_SECTIONS.map((section) => [section.id, "1"])),
  );
  const [overallScore, setOverallScore] = useState("1");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedPatient = patients.find((patient) => patient.id === patientId) ?? null;
  const selectedForm = OASES_FORMS.find((form) => form.id === formId) ?? OASES_FORMS[0];

  async function submit() {
    if (saving) return;
    if (!selectedPatient) {
      setError("لطفاً پرونده‌ی مراجع را انتخاب کنید.");
      return;
    }

    const sectionScores: { id: string; label: string; score: number }[] = [];
    for (const section of OASES_SECTIONS) {
      const score = parseScoreText(sections[section.id]);
      if (score === null) {
        setError(`نمره‌ی ${section.label} باید عددی بین ۱ و ۵ باشد.`);
        return;
      }
      sectionScores.push({ id: section.id, label: section.label, score });
    }
    const overall = parseScoreText(overallScore);
    if (overall === null) {
      setError("نمره‌ی کل باید عددی بین ۱ و ۵ باشد.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await saveOasesAssessment({
        patientId: selectedPatient.id,
        formId: selectedForm.id,
        sections: sectionScores,
        overallScore: overall,
        notes: notes.trim() || null,
        status: "FINAL",
      });
      if (response.ok) {
        router.push(`/speech/oases/result/${response.id}`);
        router.refresh();
        return;
      }
      setError(
        response.reason === "auth"
          ? "برای ثبت ارزیابی باید وارد شوید."
          : response.reason === "forbidden"
            ? "دسترسی به پرونده‌ی این مراجع مجاز نیست."
            : "اطلاعات ارزیابی معتبر نیست.",
      );
    } catch {
      setError("ثبت ارزیابی ناموفق بود.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 font-sans">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <label htmlFor="oases-patient" className="text-sm font-bold text-slate-700">
          مراجع
        </label>
        <p className="mt-1 text-xs text-slate-500">
          فقط مراجعانی که پرونده‌شان را با شما به اشتراک گذاشته‌اند.
        </p>
        <select
          id="oases-patient"
          value={patientId}
          onChange={(event) => {
            setPatientId(event.target.value);
            setError("");
          }}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
        >
          {patients.map((patient) => (
            <option key={patient.id} value={patient.id}>
              {patient.name}
              {patient.age !== null ? ` — ${toPersianDigits(patient.age)} سال` : ""}
              {patient.sex ? ` — ${SEX_LABEL[patient.sex] ?? patient.sex}` : ""}
            </option>
          ))}
        </select>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <label htmlFor="oases-form" className="text-sm font-bold text-slate-700">
          نسخه‌ی فرم OASES
        </label>
        <p className="mt-1 text-xs text-slate-500">
          نسخه‌ای را انتخاب کنید که برای سن مراجع اجرا شده است.
        </p>
        <select
          id="oases-form"
          value={formId}
          onChange={(event) => setFormId(event.target.value)}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
        >
          {OASES_FORMS.map((form) => (
            <option key={form.id} value={form.id}>
              {form.label} — {toPersianDigits(form.itemCount)} گویه
            </option>
          ))}
        </select>
        <div className="mt-3 rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900/80">
          این صفحه گویه‌های OASES را بازتولید نمی‌کند. فرم رسمی را تهیه کنید، آن را با
          مراجع تکمیل کنید و سپس نمره‌های بخش‌ها و نمره‌ی کل را از برگه‌ی امتیازدهی رسمی
          در اینجا ثبت کنید.
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-extrabold text-slate-800">نمره‌های بخش‌ها</h2>
        <p className="mt-2 text-sm leading-7 text-slate-600">
          هر بخش در نسخه‌های جدید OASES روی مقیاس ۱ تا ۵ گزارش می‌شود. نمره را همان‌طور
          که در برگه‌ی رسمی آمده وارد کنید؛ سامانه آن را بازمحاسبه نمی‌کند.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {OASES_SECTIONS.map((section) => (
            <div key={section.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label
                htmlFor={`oases-section-${section.id}`}
                className="text-sm font-bold text-slate-800"
              >
                {section.label}
              </label>
              <input
                id={`oases-section-${section.id}`}
                type="number"
                min={OASES_SCORE_MIN}
                max={OASES_SCORE_MAX}
                step="0.01"
                value={sections[section.id]}
                onChange={(event) =>
                  setSections((previous) => ({
                    ...previous,
                    [section.id]: event.target.value,
                  }))
                }
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <label htmlFor="oases-overall" className="text-sm font-bold text-slate-700">
          نمره‌ی کل تأثیر (Overall Impact Score)
        </label>
        <p className="mt-1 text-xs text-slate-500">
          مقدار گزارش‌شده در برگه‌ی رسمی، بین ۱ و ۵. سامانه میانگین یا نمره‌ی جدیدی
          محاسبه نمی‌کند.
        </p>
        <input
          id="oases-overall"
          type="number"
          min={OASES_SCORE_MIN}
          max={OASES_SCORE_MAX}
          step="0.01"
          value={overallScore}
          onChange={(event) => setOverallScore(event.target.value)}
          className="mt-2 w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <label htmlFor="oases-notes" className="text-sm font-bold text-slate-700">
          توضیحات ارزیاب (اختیاری)
        </label>
        <textarea
          id="oases-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={4}
          maxLength={2000}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-brand-500"
          placeholder="الگوهای تأثیر، موقعیت‌های دشوار و توضیح‌های تکمیلی"
        />
      </section>

      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={saving || !selectedPatient}
          className="rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-brand-300"
        >
          {saving ? "در حال ثبت…" : "ثبت ارزیابی"}
        </button>
        <Link href="/panel" className="text-sm text-slate-500 hover:text-brand-600">
          انصراف
        </Link>
      </div>
    </div>
  );
}
