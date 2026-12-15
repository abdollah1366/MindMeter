"use client";

import { useState } from "react";
import Link from "next/link";
import { toPersianDigits } from "@/lib/scoring";
import { DEMO_STIMULUS_ASSETS, PRACTICE_ILLUSTRATION_ASSET, PRACTICE_POINT_ASSET } from "@/lib/moca/assets";
import {
  INITIAL_MOCHA_FLOW_STATE,
  MOCHA_FLOW_STEP_LABELS,
  MOCHA_FLOW_STEPS,
  canAdvanceMocaFlow,
  mocaFlowStepIndex,
  nextMocaFlowStep,
  type MocaFlowState,
  type MocaFlowStep,
} from "@/lib/moca/flow";
import MocaDrawingCanvas from "./MocaDrawingCanvas";
import { MocaDeviceCheck, MocaMicCheck, MocaSpeakerCheck } from "./MocaDeviceChecks";
import MocaExecutionScreen, { type MocaExecutionSummary } from "./MocaExecutionScreen";
import MocaStimulusRenderer from "./MocaStimulusRenderer";
import { saveMocaExecutionResultsAction } from "@/server/moca-responses";
import MocaGuideImage from "./MocaGuideImage";

const primaryBtn =
  "min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40";
const secondaryBtn =
  "min-h-14 rounded-2xl border border-slate-300 bg-white px-5 text-base font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

/**
 * جریان اجرای MoCA: خوش‌آمد ← رضایت ← بررسی دستگاه/میکروفون/بلندگو ← تمرین ← اجرا ← پایان.
 * بدون sessionId حالت نمایشی است و چیزی ذخیره نمی‌شود؛ با sessionId نتایج خام در پایان
 * با saveMocaExecutionResultsAction روی جلسه ذخیره می‌شوند (حسابرسی فاز ۶).
 */
export default function MocaAssessmentFlow({ sessionId }: { sessionId?: string }) {
  const [step, setStep] = useState<MocaFlowStep>("welcome");
  const [state, setState] = useState<MocaFlowState>(INITIAL_MOCHA_FLOW_STATE);
  const [summary, setSummary] = useState<MocaExecutionSummary | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const [drawingDone, setDrawingDone] = useState(false);

  const stepIndex = mocaFlowStepIndex(step);
  const canAdvance = canAdvanceMocaFlow(step, state);
  const next = () => {
    const target = nextMocaFlowStep(step);
    if (target) setStep(target);
  };
  const back = () => {
    const previous = MOCHA_FLOW_STEPS[stepIndex - 1];
    if (previous) setStep(previous);
  };
  const reset = () => {
    setStep("welcome");
    setState(INITIAL_MOCHA_FLOW_STATE);
    setSummary(null);
    setTapCount(0);
    setDrawingDone(false);
  };

  return (
    <div className="moca-root space-y-5">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-base leading-7 text-amber-900">
        {sessionId ? (
          <>
            <span className="font-extrabold">اجرای جلسه:</span> نتایج خام پس از پایان اجرا روی همین جلسه ذخیره می‌شود و
            برای بازبینی متخصص آماده خواهد بود؛ نمره‌ای در طول اجرا نمایش داده نمی‌شود.
          </>
        ) : (
          <>
            <span className="font-extrabold">حالت نمایشی:</span> این محیط فقط برای نمایش رابط و موتور محرک است؛ محرک‌ها
            واقعی نیستند، داده‌ای ذخیره نمی‌شود و نتیجه‌ی بالینی ندارد.
          </>
        )}
      </div>

      <ol className="flex flex-wrap gap-1.5" aria-label="مراحل">
        {MOCHA_FLOW_STEPS.map((candidate, i) => (
          <li
            key={candidate}
            aria-current={candidate === step ? "step" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${
              i === stepIndex ? "bg-brand-600 text-white" : i < stepIndex ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"
            }`}
          >
            {toPersianDigits(i + 1)}. {MOCHA_FLOW_STEP_LABELS[candidate]}
          </li>
        ))}
      </ol>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        {step === "welcome" && (
          <div className="space-y-4 text-center">
            <h2 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">به ارزیابی شناختی مونترال خوش آمدید</h2>
            <p className="mx-auto max-w-2xl text-lg leading-9 text-slate-700">
              در این ارزیابی کوتاه، چند تمرین کوتاه برای بررسی توجه، حافظه، زبان و جهت‌یابی انجام می‌شود. لازم نیست
              نگران باشید؛ اگر خسته شدید می‌توانید استراحت کنید و از متخصص کمک بگیرید.
            </p>
            <ul className="mx-auto max-w-xl space-y-2 text-right text-base leading-8 text-slate-700">
              <li>• اول رضایت شما گرفته می‌شود و دستگاه بررسی می‌شود.</li>
              <li>• بعد با لمس و نقاشی تمرین می‌کنید.</li>
              <li>• در طول آزمون، درست یا غلط بودن پاسخ‌ها نمایش داده نمی‌شود.</li>
            </ul>
            <button type="button" onClick={next} className={primaryBtn}>
              شروع
            </button>
          </div>
        )}

        {step === "consent" && (
          <div className="space-y-4">
            <h2 className="text-2xl font-extrabold text-slate-900">رضایت آگاهانه</h2>
            <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-base leading-8 text-slate-700">
              <p>در حالت نمایشی، هیچ داده‌ای از شما ذخیره یا ارسال نمی‌شود و می‌توانید هر وقت بخواهید متوقف شوید.</p>
              <p>در اجرای بالینی (فازهای بعد)، پیش از شروع درباره‌ی هدف ارزیابی، نحوه‌ی نگهداری داده‌ها و حق انصراف‌تان توضیح داده می‌شود و رضایت شما ثبت خواهد شد.</p>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 text-lg leading-8 text-slate-800">
              <input
                type="checkbox"
                checked={state.consentGranted}
                onChange={(event) => setState((prev) => ({ ...prev, consentGranted: event.target.checked }))}
                className="mt-1.5 h-7 w-7 shrink-0 accent-brand-600"
              />
              <span>توضیحات را خواندم و با شرکت در این محیط نمایشی موافقم.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={back} className={secondaryBtn}>
                بازگشت
              </button>
              <button type="button" disabled={!canAdvance} onClick={next} className={primaryBtn}>
                ادامه
              </button>
            </div>
          </div>
        )}

        {step === "device-check" && (
          <div className="space-y-4">
            <h2 className="text-2xl font-extrabold text-slate-900">بررسی دستگاه</h2>
            <MocaDeviceCheck
              onChecked={(report) => {
                setState((prev) => ({ ...prev, deviceChecked: report.ready }));
                if (report.ready) next();
              }}
            />
            <button type="button" onClick={back} className={secondaryBtn}>
              بازگشت
            </button>
          </div>
        )}

        {step === "mic-check" && (
          <div className="space-y-4">
            <h2 className="text-2xl font-extrabold text-slate-900">بررسی میکروفون</h2>
            <MocaMicCheck
              onResult={(result) => {
                setState((prev) => ({ ...prev, micResult: result }));
                next();
              }}
            />
            <button type="button" onClick={back} className={secondaryBtn}>
              بازگشت
            </button>
          </div>
        )}

        {step === "speaker-check" && (
          <div className="space-y-4">
            <h2 className="text-2xl font-extrabold text-slate-900">بررسی بلندگو</h2>
            <MocaSpeakerCheck
              onHeard={() => {
                setState((prev) => ({ ...prev, speakerHeard: true }));
                next();
              }}
            />
            <button type="button" onClick={back} className={secondaryBtn}>
              بازگشت
            </button>
          </div>
        )}

        {step === "practice" && (
          <div className="space-y-5">
            <h2 className="text-2xl font-extrabold text-slate-900">تمرین لمس و نقاشی</h2>
            <MocaStimulusRenderer asset={PRACTICE_ILLUSTRATION_ASSET} />
            <div className="space-y-2 rounded-2xl border border-slate-200 p-4">
              <p className="text-lg font-bold text-slate-800">تمرین اتصال نقاط</p>
              <p className="text-base leading-7 text-slate-600">نقاط را به ترتیب شماره وصل کنید؛ نقطه‌ی درست بعدی مشخص نمی‌شود.</p>
              <MocaStimulusRenderer asset={PRACTICE_POINT_ASSET} />
            </div>
            <div className="space-y-2 rounded-2xl border border-slate-200 p-4">
              <p className="text-lg font-bold text-slate-800">تمرین لمس</p>
              <button
                type="button"
                onClick={() => setTapCount((value) => Math.min(3, value + 1))}
                className="min-h-16 w-full rounded-2xl bg-brand-600 px-6 text-xl font-bold text-white hover:bg-brand-700"
              >
                اینجا بزنید ({toPersianDigits(tapCount)} از {toPersianDigits(3)})
              </button>
              {tapCount >= 3 && <p className="text-base text-emerald-700">لمس درست کار می‌کند.</p>}
            </div>
            <MocaDrawingCanvas
              title="تمرین نقاشی"
              instruction="یک شکل ساده بکشید؛ مثلاً یک خانه یا یک ستاره. از دکمه‌ی «ثبت نقاشی» استفاده کنید."
              allowErase
              allowUndo
              onCapture={() => {
                setDrawingDone(true);
                setState((prev) => ({ ...prev, practiceDone: true }));
              }}
            />
            {drawingDone && <p className="text-base text-emerald-700">نقاشی تمرینی ثبت شد.</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={back} className={secondaryBtn}>
                بازگشت
              </button>
              <button type="button" disabled={!canAdvance} onClick={next} className={primaryBtn}>
                ادامه به اجرای نمایشی
              </button>
            </div>
          </div>
        )}

        {step === "execution" && (
          <div className="space-y-3">
            <h2 className="text-2xl font-extrabold text-slate-900">اجرای نمایشی</h2>
            <MocaExecutionScreen
              assets={DEMO_STIMULUS_ASSETS}
              sessionId={sessionId ?? null}
              onFinish={(result) => {
                setSummary(result);
                setStep("completion");
              }}
            />
          </div>
        )}

        {step === "completion" && (
          <div className="space-y-4 text-center">
            <div className="mx-auto max-w-sm">
              <MocaGuideImage assetId="assessment-complete" />
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900">پایان محیط نمایشی</h2>
            {summary && (
              <div className="mx-auto grid max-w-lg gap-2 text-right sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">قلم‌های طی‌شده</p>
                  <p className="text-xl font-extrabold">{toPersianDigits(summary.totalItems)}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">پاسخ ثبت‌شده</p>
                  <p className="text-xl font-extrabold">{toPersianDigits(summary.answered)}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">بدون پاسخ</p>
                  <p className="text-xl font-extrabold">{toPersianDigits(summary.missing)}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">نقاشی‌های ثبت‌شده</p>
                  <p className="text-xl font-extrabold">{toPersianDigits(summary.drawingCount)}</p>
                </div>
              </div>
            )}
            <p className="mx-auto max-w-2xl text-base leading-8 text-slate-600">
              این اجرا نمایشی بود و هیچ نمره یا نتیجه‌ی بالینی تولید نشد. اجرای واقعی پس از ورود محتوای مجاز و با
              نظارت متخصص، در فازهای بعد فعال می‌شود.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {sessionId && summary && (
                <form action={saveMocaExecutionResultsAction}>
                  <input type="hidden" name="sessionId" value={sessionId} />
                  <input
                    type="hidden"
                    name="resultsJson"
                    value={JSON.stringify(
                      summary.results.map(({ itemKey, result }) => ({
                        itemKey,
                        answered: result.answered,
                        verbalRecords: result.verbalRecords ?? [],
                        drawing: result.drawing ?? null,
                        attentionTrace: result.attentionTrace ?? null,
                        pointOrder: result.pointOrder ?? null,
                        trail: result.trail ?? null,
                        stimulus: result.stimulus ?? null,
                      })),
                    )}
                  />
                  <button type="submit" className={primaryBtn}>
                    ذخیره‌ی نتایج اجرا روی جلسه
                  </button>
                </form>
              )}
              <button type="button" onClick={reset} className={primaryBtn}>
                شروع دوباره‌ی نمایشی
              </button>
              <Link href="/speech/moca" className={secondaryBtn}>
                بازگشت به صفحه‌ی موکا
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
