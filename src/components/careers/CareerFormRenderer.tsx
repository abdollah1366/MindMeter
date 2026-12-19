"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import AudioRecorder from "@/components/AudioRecorder";
import { toPersianDigits } from "@/lib/scoring";
import {
  DEFAULT_AI_CONSENT,
  DEFAULT_APPLICATION_CONSENT,
  DEFAULT_AUDIO_CONSENT,
  DEFAULT_TALENT_POOL_CONSENT,
  type CareerAnswers,
  type CareerAnswerValue,
  type CareerFieldErrors,
  type CareerFormDefinition,
  type CareerQuestionDef,
  type CareerQuestionType,
} from "@/lib/careers/types";
import { isQuestionActive, isQuestionVisible, validateAnswers } from "@/lib/careers/validation";
import { saveCareerDraft, submitCareerApplication, type CareerSubmitState } from "@/server/careers";

const inputCls =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50";
const cardCls = "rounded-3xl border border-slate-200 bg-white p-4 sm:p-6";
const primaryBtn =
  "rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60";
const secondaryBtn =
  "rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-60";

const LIKERT_DEFAULT = ["کاملاً مخالفم", "مخالفم", "نظری ندارم", "موافقم", "کاملاً موافقم"];
const SKILL_DEFAULT = ["خیلی کم", "کم", "متوسط", "زیاد", "خیلی زیاد"];

type Props = {
  positionSlug: string;
  positionTitle: string;
  formKey: string;
  definition: CareerFormDefinition;
  initialAnswers: CareerAnswers;
  initialStep?: number;
  requiresTalentPoolConsent?: boolean;
  backHref?: string;
};

type Consents = {
  consentApplication: boolean;
  consentAI: boolean;
  consentAudio: boolean;
  consentTalentPool: boolean;
};

function fa(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return toPersianDigits(String(value));
}

function isFilled(value: CareerAnswerValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function isFileQuestion(q: CareerQuestionDef): boolean {
  return q.type === "FILE";
}

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) || 1;
}

function sanitizeInitial(raw: CareerAnswers): CareerAnswers {
  const out: CareerAnswers = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (typeof k !== "string" || k.length > 80) continue;
    if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
    else if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === "string");
    else if (typeof v === "object") {
      const numeric: Record<string, number> = {};
      for (const [sk, sv] of Object.entries(v)) if (typeof sv === "number" && Number.isFinite(sv)) numeric[sk] = sv;
      out[k] = numeric;
    }
  }
  return out;
}

// ───────────────────────────── نمایش پاسخ در بازبینی ─────────────────────────────

function optionLabel(q: CareerQuestionDef, id: string): string {
  const opt = (q.options ?? []).find((o) => o.id === id);
  return opt?.label ?? id;
}

function formatAnswer(q: CareerQuestionDef, value: CareerAnswerValue | undefined): string {
  if (!isFilled(value)) return "بدون پاسخ";
  if (q.type === "LIKERT_5") {
    const n = Number(value);
    const labels = q.scaleLabels ?? LIKERT_DEFAULT;
    return `${fa(n)} — ${labels[n - 1] ?? ""}`;
  }
  if (q.type === "SINGLE_CHOICE" || q.type === "FOUR_OPTION" || q.type === "YES_NO") {
    return optionLabel(q, String(value));
  }
  if (q.type === "MULTI_CHOICE") {
    const arr = Array.isArray(value) ? value : [];
    return arr.map((id) => optionLabel(q, String(id))).join("، ");
  }
  if (q.type === "NUMERIC_SCALE") return fa(Number(value));
  if (q.type === "SKILL_RATING" && value && typeof value === "object" && !Array.isArray(value)) {
    const map = value as Record<string, number>;
    const skills = q.skills ?? [];
    return skills.map((s) => `${s.label}: ${fa(map[s.key] ?? "—")}`).join(" | ");
  }
  if (q.type === "TEXT" || q.type === "TEXTAREA") return String(value);
  if (q.type === "AUDIO") return "فایل صوتی (در صورت انتخاب در فرم ارسال می‌شود)";
  return String(value);
}

// ───────────────────────────── رندر یک سؤال ─────────────────────────────

type QuestionProps = {
  q: CareerQuestionDef;
  index: number;
  value: CareerAnswerValue | undefined;
  error?: string;
  answers: CareerAnswers;
  shuffleSeed: number;
  onChange: (key: string, value: CareerAnswerValue, clearError?: boolean) => void;
  onFileChange?: (key: string, name: string | null) => void;
  selectedFileName?: string | null;
};

function QuestionField({ q, index, value, error, shuffleSeed, onChange, onFileChange, selectedFileName }: QuestionProps) {
  const id = `career-q-${q.key}`;
  const errId = `${id}-error`;
  const describedBy = error ? errId : undefined;
  const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy } as const;
  const legend = (
    <legend className="text-sm leading-7 text-slate-700">
      <span className="me-1 font-bold text-brand-700">{fa(q.number ?? index)}.</span>
      {q.text}
      {q.required ? <span className="ms-1 text-rose-600" aria-hidden="true">*</span> : <span className="ms-1 text-xs text-slate-400">(اختیاری)</span>}
    </legend>
  );
  const help = q.helpText ? <p className="mt-1 text-xs leading-6 text-slate-500">{q.helpText}</p> : null;
  const privacy = q.privacyNote ? <p className="mt-1 text-xs leading-6 text-slate-400">{q.privacyNote}</p> : null;
  const errorNode = error ? (
    <p id={errId} role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700">
      {error}
    </p>
  ) : null;

  if (q.type === "LIKERT_5") {
    const labels = q.scaleLabels && q.scaleLabels.length === 5 ? q.scaleLabels : LIKERT_DEFAULT;
    return (
      <fieldset id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4" aria-describedby={describedBy}>
        {legend}
        {help}
        <div className="mt-3 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={q.text}>
          {labels.map((label, i) => {
            const n = i + 1;
            const checked = Number(value) === n;
            return (
              <label key={n} className="cursor-pointer text-center">
                <input type="radio" name={`likert-${q.key}`} value={n} checked={checked} onChange={() => onChange(q.key, n)} className="peer sr-only" />
                <span
                  className={`flex h-9 items-center justify-center rounded-lg border text-sm transition peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:font-bold peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300 ${
                    checked ? "border-brand-600 bg-brand-600 font-bold text-white" : "border-slate-200 bg-white text-slate-600 hover:border-brand-400"
                  }`}
                  aria-hidden="true"
                >
                  {fa(n)}
                </span>
                <span className="mt-1 block text-[10px] leading-4 text-slate-500 sm:text-xs">{label}</span>
                <span className="sr-only">{label}</span>
              </label>
            );
          })}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (q.type === "SINGLE_CHOICE" || q.type === "FOUR_OPTION" || q.type === "YES_NO") {
    const active = (q.options ?? []).filter((o) => o.active !== false);
    const options = q.shuffleOptions ? shuffleWithSeed(active, shuffleSeed ^ hashString(q.key)) : active;
    return (
      <fieldset id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4" aria-describedby={describedBy}>
        {legend}
        {help}
        <div className="mt-2 grid gap-2">
          {options.map((o) => {
            const checked = String(value ?? "") === o.id;
            return (
              <label
                key={o.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm leading-6 transition ${
                  checked ? "border-brand-500 bg-brand-50 text-brand-900" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                }`}
              >
                <input
                  type="radio"
                  name={`choice-${q.key}`}
                  value={o.id}
                  checked={checked}
                  onChange={() => onChange(q.key, o.id)}
                  className="mt-1 h-4 w-4 accent-brand-600"
                />
                <span>{o.label}</span>
              </label>
            );
          })}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (q.type === "MULTI_CHOICE") {
    const active = (q.options ?? []).filter((o) => o.active !== false);
    const options = q.shuffleOptions ? shuffleWithSeed(active, shuffleSeed ^ hashString(q.key)) : active;
    const current = Array.isArray(value) ? value.map(String) : [];
    const maxSel = q.maxSelections ?? active.length;
    const atMax = current.length >= maxSel;
    return (
      <fieldset id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4" aria-describedby={describedBy}>
        {legend}
        {help}
        <p className="mt-1 text-xs text-slate-400">
          {q.maxSelections ? `حداکثر ${fa(q.maxSelections)} گزینه` : "چند گزینه می‌توانید انتخاب کنید."}
        </p>
        <div className="mt-2 grid gap-2">
          {options.map((o) => {
            const checked = current.includes(o.id);
            const disabled = !checked && atMax;
            return (
              <label
                key={o.id}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm leading-6 transition ${
                  checked ? "border-brand-500 bg-brand-50 text-brand-900" : disabled ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400" : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                }`}
              >
                <input
                  type="checkbox"
                  name={`multi-${q.key}`}
                  value={o.id}
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) => {
                    const next = e.target.checked ? [...current, o.id] : current.filter((x) => x !== o.id);
                    onChange(q.key, Array.from(new Set(next)).slice(0, maxSel));
                  }}
                  className="mt-1 h-4 w-4 accent-brand-600"
                />
                <span>{o.label}</span>
              </label>
            );
          })}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (q.type === "NUMERIC_SCALE") {
    const min = q.min ?? 1;
    const max = q.max ?? 5;
    const step = q.step ?? 1;
    return (
      <div id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4">
        <label htmlFor={`${id}-input`} className="text-sm leading-7 text-slate-700">
          <span className="me-1 font-bold text-brand-700">{fa(q.number ?? index)}.</span>
          {q.text}
          {q.required ? <span className="ms-1 text-rose-600" aria-hidden="true">*</span> : <span className="ms-1 text-xs text-slate-400">(اختیاری)</span>}
        </label>
        {help}
        <input
          {...common}
          id={`${id}-input`}
          type="number"
          inputMode="decimal"
          dir="ltr"
          min={min}
          max={max}
          step={step}
          value={typeof value === "number" && Number.isFinite(value) ? String(value) : ""}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(q.key, raw === "" ? null : Number(raw));
          }}
          className={inputCls + " max-w-48 text-center"}
          placeholder={`${fa(min)} تا ${fa(max)}`}
        />
        <p className="mt-1 text-xs text-slate-400">بازه‌ی مجاز: {fa(min)} تا {fa(max)}</p>
        {errorNode}
      </div>
    );
  }

  if (q.type === "SKILL_RATING") {
    const skills = q.skills ?? [];
    const min = q.min ?? 1;
    const max = q.max ?? 5;
    const map = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, number>) : {};
    return (
      <fieldset id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4" aria-describedby={describedBy}>
        {legend}
        {help}
        <div className="mt-2 space-y-2">
          {skills.map((s, idx) => {
            const sid = `${id}-${s.key}`;
            const current = typeof map[s.key] === "number" ? String(map[s.key]) : "";
            return (
              <div key={s.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-surface p-2.5 sm:flex-nowrap">
                <label htmlFor={sid} className="text-sm text-slate-700">
                  {fa(idx + 1)}. {s.label}
                </label>
                <select
                  id={sid}
                  value={current}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const next = { ...map };
                    if (raw === "") delete next[s.key];
                    else next[s.key] = Number(raw);
                    onChange(q.key, next);
                  }}
                  className="w-40 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-500"
                >
                  <option value="">انتخاب کنید…</option>
                  {Array.from({ length: max - min + 1 }, (_, i) => i + min).map((n) => (
                    <option key={n} value={n}>
                      {fa(n)} — {SKILL_DEFAULT[n - 1] ?? ""}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (q.type === "TEXTAREA") {
    const text = typeof value === "string" ? value : "";
    const minLen = q.minLength ?? 0;
    return (
      <div id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4">
        <label htmlFor={`${id}-input`} className="text-sm leading-7 text-slate-700">
          <span className="me-1 font-bold text-brand-700">{fa(q.number ?? index)}.</span>
          {q.text}
          {q.required ? <span className="ms-1 text-rose-600" aria-hidden="true">*</span> : <span className="ms-1 text-xs text-slate-400">(اختیاری)</span>}
        </label>
        {help}
        <textarea
          {...common}
          id={`${id}-input`}
          rows={text.length > 500 ? 9 : text.length > 160 ? 6 : q.text.length > 120 ? 5 : 4}
          value={text}
          maxLength={q.maxLength ?? 2500}
          onChange={(e) => onChange(q.key, e.target.value)}
          className={inputCls + " leading-7"}
          placeholder={q.placeholder ?? "پاسخ خود را بنویسید…"}
        />
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            {minLen > 0 ? `حداقل ${fa(minLen)} نویسه` : "پاسخ روشن و با ذکر نمونه"}
            {q.maxLength ? ` — حداکثر ${fa(q.maxLength)} نویسه` : ""}
          </span>
          <span className={minLen > 0 && text.trim().length > 0 && text.trim().length < minLen ? "font-bold text-amber-700" : ""}>
            {fa(text.trim().length)} نویسه
          </span>
        </div>
        {privacy}
        {errorNode}
      </div>
    );
  }

  if (q.type === "FILE") {
    return (
      <div id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4">
        <label htmlFor={`${id}-input`} className="text-sm leading-7 text-slate-700">
          <span className="me-1 font-bold text-brand-700">{fa(q.number ?? index)}.</span>
          {q.text}
          {q.required ? <span className="ms-1 text-rose-600" aria-hidden="true">*</span> : <span className="ms-1 text-xs text-slate-400">(اختیاری)</span>}
        </label>
        {help}
        <input
          id={`${id}-input`}
          type="file"
          name={`file_${q.key}`}
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onFileChange?.(q.key, e.target.files?.[0]?.name ?? null)}
          className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
        />
        <p className="mt-1 text-xs text-slate-400">فرمت مجاز: PDF، JPG، PNG یا WebP — حداکثر ۵ مگابایت. فایل فقط برای مدیران مجاز قابل مشاهده است.</p>
        {selectedFileName && <p className="mt-1 text-xs font-bold text-emerald-700">فایل انتخاب‌شده: {selectedFileName}</p>}
        {privacy}
        {errorNode}
      </div>
    );
  }

  if (q.type === "AUDIO") {
    return (
      <fieldset id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4" aria-describedby={describedBy}>
        {legend}
        {help}
        <p className="mt-1 text-xs leading-6 text-brand-800">
          این بخش اختیاری است؛ اگر فایلی ارسال نکنید هیچ جریمه یا امتیاز منفی ندارد. مدت مجاز فایل ۶۰ تا ۹۰ ثانیه است.
        </p>
        <div className="mt-3">
          <AudioRecorder />
        </div>
        {errorNode}
      </fieldset>
    );
  }

  // TEXT
  const text = typeof value === "string" ? value : "";
  return (
    <div id={id} className="rounded-2xl border border-slate-100 p-3 sm:p-4">
      <label htmlFor={`${id}-input`} className="text-sm leading-7 text-slate-700">
        <span className="me-1 font-bold text-brand-700">{fa(q.number ?? index)}.</span>
        {q.text}
        {q.required ? <span className="ms-1 text-rose-600" aria-hidden="true">*</span> : <span className="ms-1 text-xs text-slate-400">(اختیاری)</span>}
      </label>
      {help}
      <input
        {...common}
        id={`${id}-input`}
        type="text"
        value={text}
        maxLength={q.maxLength ?? 600}
        onChange={(e) => onChange(q.key, e.target.value)}
        className={inputCls}
        placeholder={q.placeholder ?? ""}
      />
      {privacy}
      {errorNode}
    </div>
  );
}

// ───────────────────────────── فرم اصلی ─────────────────────────────

export default function CareerFormRenderer({
  positionSlug,
  positionTitle,
  formKey,
  definition,
  initialAnswers,
  initialStep = 0,
  requiresTalentPoolConsent = false,
  backHref = "/careers",
}: Props) {
  const router = useRouter();
  const [state, formAction, actionPending] = useActionState<CareerSubmitState, FormData>(submitCareerApplication, {});
  const [transitionPending, startTransition] = useTransition();
  const pending = transitionPending || actionPending;

  const sections = useMemo(() => definition.sections.filter((s) => s.questions.some((q) => isQuestionActive(q))), [definition]);
  const totalSteps = sections.length + 1; // + بازبینی
  const reviewStep = sections.length;
  const [answers, setAnswers] = useState<CareerAnswers>(() => sanitizeInitial(initialAnswers ?? {}));
  const [step, setStep] = useState(() => {
    const s = Number.isInteger(initialStep) ? (initialStep as number) : 0;
    return Math.min(Math.max(0, s), sections.length);
  });
  const [clientErrors, setClientErrors] = useState<CareerFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [fileNames, setFileNames] = useState<Record<string, string | null>>({});
  const [consents, setConsents] = useState<Consents>({ consentApplication: false, consentAI: false, consentAudio: false, consentTalentPool: false });
  const [shuffleSeed] = useState(() => Math.floor(Math.random() * 1_000_000) + 1);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirtyRef = useRef(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const savedOkRef = useRef(false);

  const hasAudioQuestion = useMemo(
    () => sections.some((s) => s.questions.some((q) => isQuestionActive(q) && q.type === "AUDIO")),
    [sections],
  );

  const errors: CareerFieldErrors = { ...clientErrors, ...(state.fieldErrors ?? {}) };

  // هدایت امن در صورت نیاز به ورود/تأیید موبایل/تکمیل پروفایل
  useEffect(() => {
    if (state.redirectTo && state.redirectTo.startsWith("/careers")) router.push(state.redirectTo);
    else if (state.redirectTo && (state.redirectTo.startsWith("/login?") || state.redirectTo.startsWith("/careers/"))) router.push(state.redirectTo);
  }, [state.redirectTo, router]);

  // پیمایش به نخستین خطای سرور
  useEffect(() => {
    if (state.error || Object.keys(state.fieldErrors ?? {}).length > 0) {
      errorSummaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [state]);

  // ذخیره‌ی خودکار پیش‌نویس (فقط پس از تغییر واقعی کاربر)
  useEffect(() => {
    if (!dirtyRef.current || savedOkRef.current) return;
    setSaveStatus("saving");
    const timer = window.setTimeout(async () => {
      try {
        const res = await saveCareerDraft({ scopeKey: `pos:${positionSlug}`, answers, currentStep: step });
        setSaveStatus(res.ok ? "saved" : "error");
      } catch {
        setSaveStatus("error");
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [answers, step, positionSlug]);

  function updateAnswer(key: string, value: CareerAnswerValue) {
    dirtyRef.current = true;
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setClientErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFormError(null);
  }

  function selectStep(next: number) {
    dirtyRef.current = true;
    setStep(Math.min(Math.max(0, next), reviewStep));
    setClientErrors({});
    setFormError(null);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const visibleBySection = useMemo(
    () =>
      sections.map((section) => ({
        ...section,
        questions: section.questions.filter((q) => isQuestionActive(q) && isQuestionVisible(q, answers)),
      })),
    [sections, answers],
  );

  const requiredStats = useMemo(() => {
    let total = 0;
    let answered = 0;
    for (const s of visibleBySection) {
      for (const q of s.questions) {
        if (!q.required && q.type !== "FILE") continue;
        total++;
        if (q.type === "FILE") {
          if (fileNames[q.key]) answered++;
        } else if (q.type === "AUDIO") {
          answered++;
        } else if (isFilled(answers[q.key])) {
          answered++;
        }
      }
    }
    return { total, answered };
  }, [visibleBySection, answers, fileNames]);

  const progressPct = Math.round((step / Math.max(1, totalSteps - 1)) * 100);

  function findSectionOfQuestion(key: string): number {
    const idx = sections.findIndex((s) => s.questions.some((q) => q.key === key));
    return idx < 0 ? 0 : idx;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || savedOkRef.current) return;
    const formEl = event.currentTarget;
    const fd = new FormData(formEl);

    // اعتبارسنجی سمت کلاینت برای تجربه‌ی بهتر؛ اعتبارسنجی نهایی در سرور هم انجام می‌شود.
    const validation = validateAnswers(definition, answers);
    const nextErrors: CareerFieldErrors = { ...validation.errors };

    for (const s of visibleBySection) {
      for (const q of s.questions) {
        if (q.type === "FILE" && q.required) {
          const f = fd.get(`file_${q.key}`);
          if (!f || typeof f === "string" || f.size === 0) nextErrors[q.key] = "بارگذاری این فایل الزامی است.";
        }
      }
    }

    const audioFile = fd.get("audio");
    const hasAudioFile = hasAudioQuestion && audioFile !== null && typeof audioFile !== "string" && audioFile.size > 0;
    if (hasAudioFile) {
      if (!consents.consentAudio) nextErrors.consentAudio = "برای ارسال فایل صوتی، رضایت تحلیل تکمیلی صوت را تأیید کنید.";
      const durRaw = String(fd.get("audioDuration") ?? "");
      const dur = Number(durRaw);
      if (!durRaw || !Number.isFinite(dur) || dur < 55 || dur > 95) {
        const audioQ = sections.flatMap((s) => s.questions).find((q) => q.type === "AUDIO");
        if (audioQ) nextErrors[audioQ.key] = "مدت فایل صوتی باید بین ۶۰ تا ۹۰ ثانیه باشد.";
      }
    }
    if (!consents.consentApplication) nextErrors.consentApplication = "برای ارسال، رضایت پردازش درخواست را تأیید کنید.";
    if (!consents.consentAI) nextErrors.consentAI = "رضایت تحلیل هوشمند با بازبینی انسانی را تأیید کنید.";
    if (requiresTalentPoolConsent && !consents.consentTalentPool) {
      nextErrors.consentTalentPool = "این موقعیت فقط برای بانک استعدادها پذیرش دارد؛ رضایت جداگانه‌ی آن لازم است.";
    }

    if (Object.keys(nextErrors).length > 0) {
      dirtyRef.current = true;
      if (hasAudioFile && !consents.consentAudio) {
        setStep(reviewStep);
        setClientErrors(nextErrors);
      } else if (hasAudioFile && nextErrors[Object.keys(nextErrors)[0]] && Object.keys(nextErrors).every((k) => k.startsWith("consent") || sections.some((s) => s.questions.some((q) => q.key === k && q.type === "AUDIO")))) {
        setStep(reviewStep);
        setClientErrors(nextErrors);
      } else {
        const firstKey = Object.keys(nextErrors).find((k) => !k.startsWith("consent") && !k.startsWith("audio")) ?? Object.keys(nextErrors)[0];
        if (firstKey && firstKey.startsWith("consent")) {
          setStep(reviewStep);
          setClientErrors(nextErrors);
        } else {
          const target = findSectionOfQuestion(firstKey);
          setStep(target);
          setClientErrors(nextErrors);
          window.setTimeout(() => {
            document.getElementById(`career-q-${firstKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 60);
        }
      }
      setFormError("لطفاً خطاهای مشخص‌شده را برطرف کنید؛ پاسخ‌های شما حفظ شده است.");
      window.setTimeout(() => errorSummaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 40);
      return;
    }

    setClientErrors({});
    setFormError(null);
    fd.set("positionSlug", positionSlug);
    fd.set("answers", JSON.stringify(answers));
    startTransition(() => formAction(fd));
  }

  // ───── نتیجه‌ی موفق ─────
  if (state.ok && state.trackingCode) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center sm:p-8">
        <p className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-600 text-2xl text-white" aria-hidden="true">✓</p>
        <h2 className="mt-4 text-2xl font-extrabold text-emerald-900">درخواست شما با موفقیت ثبت شد</h2>
        <p className="mt-3 text-sm leading-7 text-emerald-900">
          کد پیگیری شما:{" "}
          <span dir="ltr" className="inline-block rounded-lg bg-white px-3 py-1 font-mono font-bold tracking-wider">
            {state.trackingCode}
          </span>
        </p>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-emerald-800">
          این کد را نگه دارید. وضعیت درخواست «{positionTitle}» را می‌توانید از پرتال همکاری یا صفحه‌ی پیگیری ببینید. ارزیابی‌های داخلی
          محرمانه‌اند و در پرتال نمایش داده نمی‌شوند. در صورت نیاز به مصاحبه یا مدرک بیشتر، از طریق پرتال و پیامک اطلاع‌رسانی می‌شود.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/careers/my" className={primaryBtn}>
            پرتال درخواست‌های من
          </Link>
          <Link href="/careers/track" className="rounded-xl border border-emerald-300 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100">
            پیگیری با کد
          </Link>
          <Link href="/careers" className="rounded-xl border border-emerald-200 bg-transparent px-5 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100">
            سایر فرصت‌ها
          </Link>
        </div>
      </div>
    );
  }

  const isReview = step === reviewStep;
  const activeSection = isReview ? null : visibleBySection[step] ?? sections[step];
  const serverFieldErrors = state.fieldErrors ?? {};

  function consentErrorNode(key: keyof CareerFieldErrors) {
    return errors[key] ? (
      <p role="alert" className="mt-1 text-xs font-bold text-rose-700">
        {errors[key]}
      </p>
    ) : null;
  }

  const consentBox =
    "flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-sm leading-7 text-slate-700";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {/* تله‌ی ربات‌ها */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label>
          وب‌سایت
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {/* نوار بالای فرم */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500">موقعیت: {positionTitle}</p>
            <p className="text-sm font-extrabold text-slate-800">{definition.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {typeof definition.estimatedMinutes === "number" && (
              <span className="rounded-full bg-surface px-3 py-1 text-slate-500">حدود {fa(definition.estimatedMinutes)} دقیقه</span>
            )}
            <span className="rounded-full bg-brand-50 px-3 py-1 text-brand-700">
              {fa(requiredStats.answered)} از {fa(requiredStats.total)} سؤال الزامی
            </span>
            <span aria-live="polite" className={`rounded-full px-3 py-1 ${saveStatus === "error" ? "bg-amber-50 text-amber-800" : saveStatus === "saved" ? "bg-emerald-50 text-emerald-700" : "bg-surface text-slate-500"}`}>
              {saveStatus === "saving" ? "در حال ذخیره‌ی پیش‌نویس…" : saveStatus === "saved" ? "پیش‌نویس ذخیره شد" : saveStatus === "error" ? "ذخیره‌ی خودکار انجام نشد؛ پاسخ‌ها در همین صفحه می‌مانند." : "ذخیره‌ی خودکار فعال است"}
            </span>
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={isReview ? 100 : progressPct} aria-label="پیشرفت تکمیل فرم">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${isReview ? 100 : Math.max(4, progressPct)}%` }} />
        </div>
        <nav aria-label="مراحل فرم" className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {sections.map((s, idx) => (
            <button
              key={s.key}
              type="button"
              onClick={() => selectStep(idx)}
              aria-current={step === idx ? "step" : undefined}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                step === idx ? "bg-brand-600 text-white" : "bg-surface text-slate-600 hover:bg-brand-50 hover:text-brand-700"
              }`}
            >
              {fa(idx + 1)}. {s.title}
            </button>
          ))}
          <button
            type="button"
            onClick={() => selectStep(reviewStep)}
            aria-current={isReview ? "step" : undefined}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              isReview ? "bg-brand-600 text-white" : "bg-surface text-slate-600 hover:bg-brand-50 hover:text-brand-700"
            }`}
          >
            {fa(reviewStep + 1)}. بازبینی و ارسال
          </button>
        </nav>
      </div>

      {definition.description && step === 0 && (
        <div className="rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm leading-7 text-brand-900">
          <p>{definition.description}</p>
          {definition.instructions && definition.instructions.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pe-5 text-xs leading-6">
              {definition.instructions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {(formError || state.error) && (
        <div ref={errorSummaryRef} role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-7 text-rose-800">
          <p className="font-bold">{formError ?? state.error}</p>
          {state.code === "DUPLICATE" && (
            <p className="mt-1 text-xs">
              {state.duplicateTrackingCode ? (
                <>
                  کد پیگیری درخواست فعال شما: <span dir="ltr" className="font-mono font-bold">{state.duplicateTrackingCode}</span> —{" "}
                </>
              ) : null}
              <Link href="/careers/my" className="font-bold underline">
                مشاهده در پرتال همکاری
              </Link>
            </p>
          )}
          {Object.keys(serverFieldErrors).length > 0 && (
            <p className="mt-1 text-xs">پاسخ‌های شما حفظ شده‌اند؛ موارد دارای خطا در همان مرحله مشخص شده‌اند.</p>
          )}
        </div>
      )}

      {/* محتوای مرحله‌ی جاری */}
      {!isReview && activeSection && (
        <section className={cardCls} aria-labelledby={`career-section-${step}`}>
          <div className="mb-4 flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-extrabold text-brand-700">{fa(step + 1)}</span>
            <div>
              <h2 id={`career-section-${step}`} className="text-lg font-extrabold text-slate-800">
                {activeSection.title}
              </h2>
              {activeSection.description && <p className="mt-1 text-sm leading-6 text-slate-500">{activeSection.description}</p>}
            </div>
          </div>

          {activeSection.questions.length === 0 ? (
            <p className="rounded-xl bg-surface p-4 text-sm text-slate-500">در این مرحله با توجه به پاسخ‌های قبلی سؤالی برای نمایش نیست. به مرحله‌ی بعد بروید.</p>
          ) : (
            <div className="space-y-4">
              {activeSection.questions.map((q, idx) => (
                <QuestionField
                  key={q.key}
                  q={q}
                  index={idx + 1}
                  value={answers[q.key]}
                  error={errors[q.key]}
                  answers={answers}
                  shuffleSeed={shuffleSeed}
                  onChange={updateAnswer}
                  onFileChange={(key, name) => {
                    dirtyRef.current = true;
                    setFileNames((prev) => ({ ...prev, [key]: name }));
                    setClientErrors((prev) => {
                      if (!(key in prev)) return prev;
                      const next = { ...prev };
                      delete next[key];
                      return next;
                    });
                  }}
                  selectedFileName={fileNames[q.key] ?? null}
                />
              ))}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => selectStep(step - 1)} disabled={step === 0} className={secondaryBtn}>
              مرحله‌ی قبل
            </button>
            <div className="flex flex-wrap gap-2">
              {step < sections.length - 1 ? (
                <button type="button" onClick={() => selectStep(step + 1)} className={primaryBtn}>
                  مرحله‌ی بعد
                </button>
              ) : null}
              <button type="button" onClick={() => selectStep(reviewStep)} className={step === sections.length - 1 ? primaryBtn : secondaryBtn}>
                رفتن به بازبینی و ارسال
              </button>
            </div>
          </div>
        </section>
      )}

      {isReview && (
        <section className={cardCls} aria-labelledby="career-review-title">
          <div className="mb-4 flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-extrabold text-brand-700">{fa(reviewStep + 1)}</span>
            <div>
              <h2 id="career-review-title" className="text-lg font-extrabold text-slate-800">
                بازبینی پاسخ‌ها و تأیید نهایی
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                لطفاً پاسخ‌ها را مرور کنید. با دکمه‌ی «ویرایش» می‌توانید هر بخش را اصلاح کنید؛ پاسخ‌ها تا زمان ارسال موفق حفظ می‌شوند.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {visibleBySection.map((s, sIdx) => (
              <div key={s.key} className="rounded-2xl border border-slate-100 p-3 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-800">
                    {fa(sIdx + 1)}. {s.title}
                  </h3>
                  <button type="button" onClick={() => selectStep(sIdx)} className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 hover:border-brand-300 hover:text-brand-700">
                    ویرایش
                  </button>
                </div>
                <dl className="mt-2 space-y-2.5">
                  {s.questions.map((q, qIdx) => {
                    const err = errors[q.key];
                    return (
                      <div key={q.key} className={`rounded-xl p-2.5 ${err ? "bg-rose-50" : "bg-surface"}`}>
                        <dt className="text-xs leading-6 text-slate-600">
                          <span className="me-1 font-bold text-brand-700">{fa(q.number ?? qIdx + 1)}.</span>
                          {q.text}
                        </dt>
                        <dd className="mt-1 whitespace-pre-line break-words text-sm leading-7 text-slate-800">
                          {q.type === "FILE" ? (fileNames[q.key] ? `فایل انتخاب‌شده: ${fileNames[q.key]}` : q.required ? "فایلی انتخاب نشده است" : "بدون فایل") : formatAnswer(q, answers[q.key])}
                        </dd>
                        {err && <p role="alert" className="mt-1 text-xs font-bold text-rose-700">{err}</p>}
                      </div>
                    );
                  })}
                </dl>
              </div>
            ))}
          </div>

          {/* رضایت‌نامه‌ها */}
          <div className="mt-5 space-y-3 rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
            <h3 className="text-sm font-extrabold text-slate-800">رضایت‌نامه‌ها و تأیید نهایی</h3>

            <label className={consentBox}>
              <input
                type="checkbox"
                checked={consents.consentApplication}
                onChange={(e) => {
                  setConsents((p) => ({ ...p, consentApplication: e.target.checked }));
                  setClientErrors((p) => ({ ...p, consentApplication: "" }));
                }}
                className="mt-1.5 h-4 w-4 accent-brand-600"
              />
              <span>
                {definition.applicationConsentText ?? DEFAULT_APPLICATION_CONSENT}
                <span className="ms-1 text-rose-600" aria-hidden="true">*</span>
              </span>
            </label>
            {consentErrorNode("consentApplication")}

            <label className={consentBox}>
              <input
                type="checkbox"
                checked={consents.consentAI}
                onChange={(e) => {
                  setConsents((p) => ({ ...p, consentAI: e.target.checked }));
                  setClientErrors((p) => ({ ...p, consentAI: "" }));
                }}
                className="mt-1.5 h-4 w-4 accent-brand-600"
              />
              <span>
                {definition.aiConsentText ?? DEFAULT_AI_CONSENT}
                <span className="ms-1 text-rose-600" aria-hidden="true">*</span>
              </span>
            </label>
            {consentErrorNode("consentAI")}

            {hasAudioQuestion && (
              <>
                <label className={consentBox}>
                  <input
                    type="checkbox"
                    checked={consents.consentAudio}
                    onChange={(e) => {
                      setConsents((p) => ({ ...p, consentAudio: e.target.checked }));
                      setClientErrors((p) => ({ ...p, consentAudio: "" }));
                    }}
                    className="mt-1.5 h-4 w-4 accent-brand-600"
                  />
                  <span>
                    {definition.audioConsentText ?? DEFAULT_AUDIO_CONSENT}
                    <span className="ms-1 text-xs text-slate-400">(فقط در صورت ارسال فایل صوتی لازم است)</span>
                  </span>
                </label>
                {consentErrorNode("consentAudio")}
              </>
            )}

            <label className={consentBox}>
              <input
                type="checkbox"
                checked={consents.consentTalentPool}
                onChange={(e) => {
                  setConsents((p) => ({ ...p, consentTalentPool: e.target.checked }));
                  setClientErrors((p) => ({ ...p, consentTalentPool: "" }));
                }}
                className="mt-1.5 h-4 w-4 accent-brand-600"
              />
              <span>
                {definition.talentPoolConsentText ?? DEFAULT_TALENT_POOL_CONSENT}
                {requiresTalentPoolConsent ? <span className="ms-1 text-rose-600" aria-hidden="true">*</span> : <span className="ms-1 text-xs text-slate-400">(اختیاری)</span>}
              </span>
            </label>
            {consentErrorNode("consentTalentPool")}

            <p className="text-xs leading-6 text-slate-500">
              این فرم ابزار غربالگری اولیه‌ی همکاری است، نه آزمون روان‌شناختی اعتبارسنجی‌شده. نتیجه‌ی ارزیابی قطعی استخدام نیست و هیچ تضمینی برای
              همکاری یا درآمد ایجاد نمی‌کند. اطلاعات شما محرمانه نگهداری می‌شود و امتیاز یا تحلیل داخلی در پرتال متقاضی نمایش داده نمی‌شود.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => selectStep(sections.length - 1)} className={secondaryBtn}>
              مرحله‌ی قبل
            </button>
            <button type="submit" disabled={pending} className={primaryBtn}>
              {pending ? "در حال ارسال درخواست…" : "ارسال نهایی درخواست"}
            </button>
          </div>
        </section>
      )}

      {!isReview && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-500">
          <span>
            {dirtyRef.current ? "تغییرات شما به‌صورت خودکار در پیش‌نویس ذخیره می‌شود." : "پاسخ‌های شما پس از تایپ به‌صورت خودکار ذخیره می‌شود."}
          </span>
          <div className="flex gap-2">
            <Link href={backHref} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:text-brand-700">
              بازگشت به موقعیت
            </Link>
            <Link href="/careers/my" className="rounded-lg border border-slate-200 px-3 py-1.5 hover:text-brand-700">
              پرتال من
            </Link>
          </div>
        </div>
      )}
    </form>
  );
}
