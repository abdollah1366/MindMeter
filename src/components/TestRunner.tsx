"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PsychTest } from "@/lib/types";
import { LEVEL_LABEL, SKIP_VALUE, optionsFor, scoreTest, toPersianDigits, type Answers } from "@/lib/scoring";

const LEVEL_STYLE = { easy: "bg-emerald-50 text-emerald-700", medium: "bg-amber-50 text-amber-700", hard: "bg-rose-50 text-rose-700" };
const progressKey = (slug: string) => `mm-progress-${slug}`;

type Layout = { order: string[]; optOrder: Record<string, number[]> };

function shuffled<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * ترتیب سؤال‌ها و گزینه‌ها برای یک بار اجرا.
 * در تست‌های shuffle هر بار تصادفی است و سعی می‌شود بیش از دو سؤال پشت‌سرهم از یک بخش نیاید.
 * پاسخ‌ها با شناسه‌ی سؤال و مقدار گزینه ذخیره می‌شوند، پس ترتیب نمایش روی نمره اثری ندارد.
 */
function makeLayout(test: PsychTest): Layout {
  if (!test.shuffle) return { order: test.questions.map((q) => q.id), optOrder: {} };
  const qs = shuffled(test.questions);
  for (let i = 2; i < qs.length; i++) {
    if (qs[i].scale === qs[i - 1].scale && qs[i].scale === qs[i - 2].scale) {
      const j = qs.findIndex((q, k) => k > i && q.scale !== qs[i].scale);
      if (j > 0) [qs[i], qs[j]] = [qs[j], qs[i]];
    }
  }
  const optOrder: Record<string, number[]> = {};
  for (const q of qs) if (q.options) optOrder[q.id] = shuffled(q.options.map((o) => o.value));
  return { order: qs.map((q) => q.id), optOrder };
}
import { saveResult, setPending } from "@/lib/history";
import { saveTestResult } from "@/server/results";
import { saveClinicianTestResult } from "@/server/clinician-tests";
import { submitRemoteTest } from "@/server/clinician-links";
import ResultView from "./ResultView";
import { GlyphCell, Matrix } from "./Figure";
import { track } from "@/lib/track-client";
import { isInventory, inventorySummary } from "@/lib/inventory";

export type RunContext = { runId: string; patientName: string };

type Phase = "intro" | "questions" | "result";
type Saved = { state: "saving" } | { state: "saved"; id: string } | { state: "guest" } | { state: "error" };

/** سؤال «دو جمله‌ی متضاد»: دو جمله کنار هم و طیف پاسخ بین آن‌ها */
function PairChoice({
  a,
  b,
  options,
  selected,
  onChoose,
}: {
  a: string;
  b: string;
  options: { label: string; value: number }[];
  selected?: number;
  onChoose: (v: number) => void;
}) {
  const mid = (options.length - 1) / 2;
  return (
    <div className="mt-4" data-testid="pair">
      <div className="grid gap-3 sm:grid-cols-2">
        <p className="rounded-2xl border border-brand-200 bg-brand-50 p-4 font-bold leading-8 text-brand-800">
          <span className="me-1 text-xs font-normal text-brand-600">الف:</span>
          {a}
        </p>
        <p className="rounded-2xl border border-calm-200 bg-calm-50 p-4 font-bold leading-8 text-calm-700">
          <span className="me-1 text-xs font-normal text-calm-600">ب:</span>
          {b}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2">
        {options.map((o, i) => {
          const side = i < mid ? "a" : i > mid ? "b" : "mid";
          const strength = Math.abs(i - mid) / (mid || 1);
          const on = selected === o.value;
          const tone =
            side === "a" ? "border-brand-300 hover:bg-brand-50" : side === "b" ? "border-calm-200 hover:bg-calm-50" : "border-slate-300 hover:bg-slate-50";
          const active = side === "a" ? "bg-brand-600 text-white" : side === "b" ? "bg-calm-600 text-white" : "bg-slate-600 text-white";
          return (
            <button
              key={o.value}
              onClick={() => onChoose(o.value)}
              title={o.label}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[11px] leading-5 transition sm:text-xs ${on ? active : tone}`}
            >
              <span
                className={`rounded-full ${on ? "bg-white" : side === "a" ? "bg-brand-500" : side === "b" ? "bg-calm-500" : "bg-slate-400"}`}
                style={{ width: 8 + strength * 10, height: 8 + strength * 10 }}
              />
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function TestRunner({ test, run, remoteToken }: { test: PsychTest; run?: RunContext; remoteToken?: string }) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState<Saved>({ state: "saving" });

  const [remoteError, setRemoteError] = useState("");
  const localProgress = !run && !remoteToken;

  const total = test.questions.length;
  const [layout, setLayout] = useState<Layout>(() => ({ order: test.questions.map((q) => q.id), optOrder: {} }));
  const [resume, setResume] = useState<{ answers: Answers; index: number; layout?: Layout } | null>(null);
  const byId = Object.fromEntries(test.questions.map((q) => [q.id, q]));

  function begin(from?: { answers: Answers; index: number; layout?: Layout }) {
    const valid = from?.layout && from.layout.order.length === total && from.layout.order.every((id) => byId[id]);
    setLayout(valid ? from!.layout! : makeLayout(test));
    setAnswers(from && valid ? from.answers : {});
    setIndex(from && valid ? from.index : 0);
    setPhase("questions");
    if (!from && !remoteToken) track("test_start", { ref: test.slug });
  }

  // پیشرفت آزمون‌های طولانی در مرورگر نگه داشته می‌شود تا با بستن صفحه از دست نرود.
  // در حالت اجرای متخصص، پیشرفت ذخیره نمی‌شود تا پاسخ دو مراجع با هم قاطی نشود.
  useEffect(() => {
    if (!localProgress) return;
    try {
      const raw = localStorage.getItem(progressKey(test.slug));
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved.index === "number" && saved.index > 0 && saved.index < total) setResume(saved);
      }
    } catch {}
  }, [test.slug, total, localProgress]);

  useEffect(() => {
    if (!localProgress || phase !== "questions" || index === 0) return;
    try {
      localStorage.setItem(progressKey(test.slug), JSON.stringify({ answers, index, layout }));
    } catch {}
  }, [phase, answers, index, layout, test.slug, localProgress]);
  const question = byId[layout.order[index]] ?? test.questions[index];

  async function finish(final: Answers) {
    setPhase("result");
    setSaved({ state: "saving" });
    if (remoteToken) {
      try {
        const res = await submitRemoteTest(remoteToken, final);
        if (res.ok) {
          setSaved({ state: "saved", id: res.id });
          setAnswers({});
          return;
        }
        setRemoteError(res.reason === "credit"
          ? "برای ثبت نتیجه، متخصص باید اعتبار آزمون داشته باشد. با متخصص تماس بگیرید و سپس دوباره ثبت کنید."
          : "ثبت نتیجه ممکن نشد. اعتبار لینک و دسترسی به پرونده را بررسی کنید.");
      } catch {
        setRemoteError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
      }
      setSaved({ state: "error" });
      return;
    }
    track("test_complete", { ref: test.slug });
    try {
      if (!run) localStorage.removeItem(progressKey(test.slug));
    } catch {}

    // اجرای متخصص: نتیجه در پرونده‌ی مراجع ذخیره می‌شود و یک اعتبار کسر می‌گردد
    if (run) {
      try {
        const res = await saveClinicianTestResult(run.runId, test.slug, final);
        setSaved(res.ok ? { state: "saved", id: res.id } : { state: "error" });
      } catch {
        setSaved({ state: "error" });
      }
      return;
    }

    const scores = scoreTest(test, final);
    saveResult({
      testSlug: test.slug,
      testTitle: test.title,
      summary: isInventory(test)
        ? inventorySummary(test, scores)
        : scores.map((s) => (scores.length > 1 ? `${s.title}: ${s.result?.title}` : s.result?.title)).join("، "),
      takenAt: Date.now(),
    });
    try {
      const res = await saveTestResult(test.slug, final);
      if (res.ok) setSaved({ state: "saved", id: res.id });
      else if (res.reason === "auth") {
        setPending({ slug: test.slug, answers: final });
        setSaved({ state: "guest" });
      } else setSaved({ state: "error" });
    } catch {
      setSaved({ state: "error" });
    }
  }

  function choose(value: number) {
    const next = { ...answers, [question.id]: value };
    setAnswers(next);
    if (index < total - 1) setIndex(index + 1);
    else finish(next);
  }

  function restart() {
    begin();
  }

  if (phase === "intro") {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {run && (
          <p className="mb-4 rounded-xl bg-calm-50 p-3 text-sm leading-7 text-calm-700">
            این تست توسط شما برای مراجع «{run.patientName}» اجرا می‌شود و نتیجه در پرونده‌ی او ذخیره می‌گردد.
          </p>
        )}
        <h2 className="font-bold">راهنمای پاسخ‌دهی</h2>
        <p className="mt-3 leading-8 text-slate-600">{test.instructions}</p>
        <ul className="mt-4 list-inside list-disc space-y-1 text-sm text-slate-500">
          {test.kind === "ability" ? (
            <>
              <li>در محیطی آرام و بدون مزاحمت، در یک نوبت پاسخ دهید.</li>
              <li>از ماشین‌حساب، کاغذ یادداشت یا کمک دیگران استفاده نکنید.</li>
              <li>سؤال‌ها به‌تدریج سخت‌تر می‌شوند؛ اگر جوابی را نمی‌دانید، بهترین حدس خود را انتخاب کنید.</li>
            </>
          ) : (
            <>
              <li>در محیطی آرام و بدون عجله پاسخ دهید.</li>
              <li>اولین پاسخی که به ذهنتان می‌رسد معمولاً دقیق‌ترین است.</li>
            </>
          )}
          <li>هر زمان خواستید می‌توانید به سؤال قبلی برگردید.</li>
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          {resume && (
            <button
              onClick={() => begin(resume)}
              className="w-full rounded-xl bg-calm-600 py-3 font-bold text-white hover:bg-calm-700 sm:w-auto sm:px-8"
            >
              ادامه از سؤال {toPersianDigits(resume.index + 1)}
            </button>
          )}
          <button
            onClick={() => begin()}
            className={`w-full rounded-xl py-3 font-bold sm:w-auto sm:px-10 ${
              resume ? "border border-slate-300 bg-white text-slate-700" : "bg-brand-600 text-white hover:bg-brand-700"
            }`}
          >
            {resume ? "شروع از اول" : `شروع تست (${toPersianDigits(total)} سؤال)`}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "result") {
    if (remoteToken) {
      return (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6" aria-live="polite">
          {saved.state === "saving" && <p>در حال ثبت نتیجه…</p>}
          {saved.state === "saved" && (
            <>
              <p>نتیجهٔ آزمون در پروندهٔ شما ثبت شد.</p>
              <Link href={`/reports/${saved.id}`} className="text-brand-700 underline">مشاهدهٔ گزارش</Link>
            </>
          )}
          {saved.state === "error" && (
            <>
              <p role="alert" className="text-rose-700">{remoteError}</p>
              <button type="button" onClick={() => finish(answers)} className="rounded-xl bg-brand-600 px-4 py-2 text-white">
                تلاش دوباره برای ثبت
              </button>
            </>
          )}
        </div>
      );
    }
    return <ResultView test={test} answers={answers} saved={saved} onRestart={restart} forPatientName={run?.patientName} />;
  }

  const progress = Math.round((index / total) * 100);
  const allOptions = optionsFor(test, question);
  const skipOption = allOptions.find((o) => o.value === SKIP_VALUE);
  const baseOptions = allOptions.filter((o) => o.value !== SKIP_VALUE);
  const ordered = layout.optOrder[question.id];
  const mainOptions =
    ordered && ordered.length === baseOptions.length
      ? ordered.map((v) => baseOptions.find((o) => o.value === v)!).filter(Boolean)
      : baseOptions;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-2 flex justify-between text-xs text-slate-500">
        <span>
          سؤال {toPersianDigits(index + 1)} از {toPersianDigits(total)}
        </span>
        <span>{toPersianDigits(progress)}٪</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full bg-gradient-to-l from-brand-400 to-calm-500 transition-all" style={{ width: `${progress}%` }} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        {question.level && (
          <span className={`rounded-full px-2 py-0.5 font-medium ${LEVEL_STYLE[question.level]}`}>سطح {LEVEL_LABEL[question.level]}</span>
        )}
        {/* راهنمای طولانی فقط در صفحه‌ی شروع نمایش داده می‌شود */}
        {test.instructions.length <= 160 && <span>{test.instructions}</span>}
      </div>
      {question.textB ? (
        <PairChoice
          a={question.text}
          b={question.textB}
          options={mainOptions}
          selected={answers[question.id]}
          onChoose={choose}
        />
      ) : (
        <>
      <h2 className="mt-2 min-h-16 text-lg font-bold leading-8">{question.text}</h2>

      {question.figure && (
        <div className="mt-4">
          <Matrix figure={question.figure} id={question.id} />
        </div>
      )}

      <div
        className={`mt-5 grid gap-2 ${
          mainOptions.some((o) => o.figure)
            ? mainOptions.length > 6
              ? "grid-cols-4"
              : mainOptions.length === 6
                ? "grid-cols-3 sm:grid-cols-6"
                : "grid-cols-3 sm:grid-cols-5"
            : test.kind === "ability"
              ? "sm:grid-cols-2"
              : mainOptions.length === 2
                ? "grid-cols-2"
                : ""
        }`}
      >
        {mainOptions.map((opt, pos) => {
          const selected = answers[question.id] === opt.value;
          if (opt.figure)
            return (
              <button
                key={opt.value}
                onClick={() => choose(opt.value)}
                aria-label={`گزینه‌ی ${toPersianDigits(pos + 1)}`}
                className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                  selected ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-brand-400 hover:bg-brand-50"
                }`}
              >
                <GlyphCell glyph={opt.figure} id={`${question.id}-o${opt.value}`} size={64} />
                <span className="text-xs text-slate-500">{toPersianDigits(pos + 1)}</span>
              </button>
            );
          return (
            <button
              key={opt.value}
              onClick={() => choose(opt.value)}
              className={`rounded-xl border px-4 py-3 text-start transition ${
                selected
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-slate-200 hover:border-brand-400 hover:bg-brand-50"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
        </>
      )}
      {skipOption && (
        <button
          onClick={() => choose(skipOption.value)}
          className={`mt-3 w-full rounded-xl border border-dashed px-4 py-2.5 text-sm transition ${
            answers[question.id] === skipOption.value
              ? "border-slate-400 bg-slate-100 text-slate-700"
              : "border-slate-300 text-slate-500 hover:bg-slate-50"
          }`}
        >
          {skipOption.label}
        </button>
      )}

      {index > 0 && (
        <button onClick={() => setIndex(index - 1)} className="mt-5 text-sm text-slate-500 hover:text-brand-600">
          → سؤال قبلی
        </button>
      )}
    </div>
  );
}
