"use client";

import { useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { evaluateItem } from "@/lib/moca/ai/pipeline";
import { toAiEvaluationJson, type AiEvaluationResult } from "@/lib/moca/ai/types";
import type { MocaDrawingCapture } from "@/lib/moca/drawing";
import MocaDrawingCanvas from "./MocaDrawingCanvas";

const SCENARIOS = [
  { itemKey: "verbal-fluency", domain: "language" as const, maxScore: 1, label: "روانی کلامی (≥۱۱ واژه‌ی یکتا = ۱ نمره طبق روبریک نمایشی)" },
  { itemKey: "orientation-date", domain: "orientation" as const, maxScore: 1, label: "جهت‌یابی: روز ماه جاری" },
  { itemKey: "naming-1", domain: "naming" as const, maxScore: 1, label: "نام‌گذاری (بدون هدف روبریک نمایشی — پیشنهاد صادر نمی‌شود)" },
];

function ResultView({ result }: { result: AiEvaluationResult }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-4">
        <div className="rounded-2xl bg-brand-50 p-3">
          <p className="text-xs text-slate-500">پیشنهاد AI</p>
          <p className="text-xl font-extrabold">{result.suggestedScore === null ? "بدون پیشنهاد" : toPersianDigits(result.suggestedScore)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">نمره‌ی استاندارد</p>
          <p className="text-xl font-extrabold">فقط با تأیید متخصص</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">اطمینان (Heuristic)</p>
          <p className="text-xl font-extrabold">{result.confidence === null ? "—" : `${toPersianDigits(Math.round(result.confidence * 100))}٪`}</p>
        </div>
        <div className="rounded-2xl bg-amber-50 p-3">
          <p className="text-xs text-slate-500">بازبینی متخصص</p>
          <p className="text-xl font-extrabold">الزامی</p>
        </div>
      </div>
      {result.evidence.length > 0 && (
        <ul className="space-y-1 text-base text-slate-700">
          {result.evidence.map((item, index) => (
            <li key={index} className="rounded-xl bg-slate-50 px-3 py-2">
              <span className="font-mono text-sm" dir="ltr">{item.feature}</span>: {String(item.value ?? "—")}
              {item.detailFa ? <span className="block text-sm text-slate-500">{item.detailFa}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {result.qualityFlags.length > 0 && (
        <p className="text-base text-amber-800">پرچم‌ها: {result.qualityFlags.join("، ")}</p>
      )}
      {Object.keys(result.biomarkers).length > 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 p-3">
          <p className="text-sm font-bold text-slate-500">نشانگرهای آزمایشی (بدون اثر بر نمره‌ی استاندارد)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Object.entries(result.biomarkers).map(([key, value]) => (
              <span key={key} className="rounded-full bg-white px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200">
                <span dir="ltr">{key}</span>: {String(value ?? "—")}
              </span>
            ))}
          </div>
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-base font-bold text-brand-700">خروجی ساخت‌یافته (JSON)</summary>
        <pre dir="ltr" className="mt-2 overflow-x-auto rounded-2xl bg-slate-950 p-4 text-left text-xs leading-5 text-slate-100">
          {JSON.stringify(toAiEvaluationJson(result), null, 2)}
        </pre>
      </details>
    </div>
  );
}

/**
 * محیط نمایشی خط لوله‌ی AI (فاز ۴): رونویسی یا نقاشی نمونه را با روبریک
 * نمایشی ارزیابی می‌کند و پیشنهاد/شواهد/نشانگرها را جدا از نمره‌ی استاندارد نشان می‌دهد.
 */
export default function MocaAiDemo() {
  const [scenarioKey, setScenarioKey] = useState(SCENARIOS[0].itemKey);
  const [text, setText] = useState("");
  const [textResult, setTextResult] = useState<AiEvaluationResult | null>(null);
  const [drawingResult, setDrawingResult] = useState<AiEvaluationResult | null>(null);

  const scenario = SCENARIOS.find((item) => item.itemKey === scenarioKey) ?? SCENARIOS[0];

  const runText = () => {
    setTextResult(
      evaluateItem({
        itemKey: scenario.itemKey,
        domain: scenario.domain,
        maximumScore: scenario.maxScore,
        transcriptOriginal: text || null,
        missing: !text.trim(),
        evaluatedAt: new Date(),
      }),
    );
  };

  const runDrawing = (capture: MocaDrawingCapture) => {
    setDrawingResult(
      evaluateItem({
        itemKey: "clock-drawing",
        domain: "visuospatialExecutive",
        maximumScore: 3,
        drawingStrokes: capture.strokes,
      }),
    );
  };

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-xl font-extrabold">ارزیابی رونویسی با روبریک نمایشی</h2>
        <label className="block text-base font-bold text-slate-700">
          نوع قلم
          <select
            value={scenarioKey}
            onChange={(event) => {
              setScenarioKey(event.target.value);
              setTextResult(null);
            }}
            className="mt-1 min-h-14 w-full rounded-2xl border border-slate-300 px-4 text-lg"
          >
            {SCENARIOS.map((item) => (
              <option key={item.itemKey} value={item.itemKey}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-base font-bold text-slate-700" htmlFor="ai-demo-text">
          رونویسی پاسخ شما (متن خام حفظ می‌شود)
        </label>
        <textarea
          id="ai-demo-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          className="w-full rounded-2xl border border-slate-300 p-4 text-xl leading-9"
          placeholder="مثلاً: سیب، کتاب، مداد، …"
        />
        <button type="button" onClick={runText} className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700">
          اجرای خط لوله‌ی AI
        </button>
        {textResult && <ResultView result={textResult} />}
      </section>

      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-xl font-extrabold">تحلیل نقاشی نمایشی (ساعت)</h2>
        <MocaDrawingCanvas
          title="یک ساعت بکشید"
          instruction="صفحه‌ی ساعت را با عقربه‌ها رسم کنید؛ ترتیب و مکث‌ها در تحلیل هندسی ثبت می‌شوند."
          allowErase
          allowUndo
          onCapture={runDrawing}
        />
        {drawingResult && <ResultView result={drawingResult} />}
      </section>
    </div>
  );
}
