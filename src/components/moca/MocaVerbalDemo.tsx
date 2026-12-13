"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toPersianDigits } from "@/lib/scoring";
import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import {
  DEMO_VERBAL_TASKS,
  validateMocaVerbalPlan,
  type MocaVerbalResponseRecord,
} from "@/lib/moca/verbal-tasks";
import {
  createVerbalController,
  currentVerbalTask,
  transitionVerbalController,
  type MocaControllerEvent,
  type MocaControllerState,
} from "@/lib/moca/controller";
import type { MocaTechnicalFlag } from "@/lib/moca/failures";
import { MOCHA_REGISTRATION_DOMAIN, MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "@/lib/moca/types";
import MocaVerbalTask from "./MocaVerbalTask";

const primaryBtn =
  "min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40";
const secondaryBtn =
  "min-h-14 rounded-2xl border border-slate-300 bg-white px-5 text-base font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

function domainTitle(domain: MocaDomainKey): string {
  if (domain === "registration") return MOCHA_REGISTRATION_DOMAIN.titleFa;
  return MOCHA_SCORED_DOMAINS.find((item) => item.key === domain)?.titleFa ?? domain;
}

/**
 * محیط نمایشی موتور اجرای کلامی (فاز ۳): کنترلر قطعی روی تکالیف کلامی نمایشی.
 * دستور فقط از کلیپ‌های نمایشی می‌آید، ترتیب تکالیف ثابت است، سرنخ یادآوری
 * با تأخیر جدا ثبت می‌شود و خرابی فنی قلم را برای بازبینی متخصص پرچم می‌زند.
 * بدون sessionId هیچ داده‌ای به سرور ارسال نمی‌شود.
 */
export default function MocaVerbalDemo({ sessionId = null }: { sessionId?: string | null }) {
  const [state, setState] = useState<MocaControllerState>(() => createVerbalController(DEMO_VERBAL_TASKS));
  const [attempt, setAttempt] = useState(0);
  const [cueStage, setCueStage] = useState<"spontaneous" | "prompted">("spontaneous");
  const [notice, setNotice] = useState<string | null>(null);

  const planCheck = useMemo(() => validateMocaVerbalPlan(DEMO_VERBAL_TASKS), []);
  const task = currentVerbalTask(state, DEMO_VERBAL_TASKS);

  const dispatch = (event: MocaControllerEvent) => {
    const result = transitionVerbalController(state, event, DEMO_VERBAL_TASKS);
    if (result.accepted) {
      setState(result.state);
      setNotice(null);
    } else {
      setNotice(result.reasonFa ?? "این اقدام در این مرحله ممکن نیست.");
    }
    return result;
  };

  if (!planCheck.ok) {
    return (
      <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-base text-rose-800">
        برنامه‌ی تکالیف کلامی معتبر نیست: {planCheck.errors.join(" ")}
      </p>
    );
  }

  if (state.phase === "finished" || !task) {
    const delayedSpontaneous = state.responses.filter(
      (record) => record.domain === "delayedRecall" && record.cueLevel === "spontaneous" && !record.missing,
    ).length;
    const delayedPrompted = state.responses.filter(
      (record) => record.domain === "delayedRecall" && record.cueLevel !== null && record.cueLevel !== "spontaneous",
    ).length;
    return (
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h2 className="text-2xl font-extrabold">پایان اجرای نمایشی کلامی</h2>
        <div className="mx-auto grid max-w-xl gap-2 text-right sm:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm text-slate-500">پاسخ‌های ثبت‌شده</p>
            <p className="text-xl font-extrabold">{toPersianDigits(state.responses.filter((r) => !r.missing).length)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm text-slate-500">بدون پاسخ</p>
            <p className="text-xl font-extrabold">{toPersianDigits(state.responses.filter((r) => r.missing).length)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm text-slate-500">یادآوری خودانگیخته</p>
            <p className="text-xl font-extrabold">{toPersianDigits(delayedSpontaneous)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm text-slate-500">یادآوری با سرنخ (جدا)</p>
            <p className="text-xl font-extrabold">{toPersianDigits(delayedPrompted)}</p>
          </div>
        </div>
        {state.flags.length > 0 && (
          <p className="rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
            {toPersianDigits(state.flags.length)} پرچم فنی ثبت شد؛ این پرچم‌ها نقص شناختی نیستند و برای بازبینی متخصص‌اند.
          </p>
        )}
        <p className="text-base leading-8 text-slate-600">
          این محیط نمایشی است: هیچ نمره یا نتیجه‌ی بالینی تولید نشد و داده‌ای روی سرور ذخیره نشد.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setState(createVerbalController(DEMO_VERBAL_TASKS));
              setAttempt(0);
              setCueStage("spontaneous");
              setNotice(null);
            }}
            className={primaryBtn}
          >
            شروع دوباره‌ی نمایشی
          </button>
          <Link href="/speech/moca" className={secondaryBtn}>
            بازگشت به صفحه‌ی موکا
          </Link>
        </div>
      </section>
    );
  }

  const isDelayed = task.domain === "delayedRecall";
  const spontaneousDone =
    isDelayed &&
    state.responses.some((record) => record.itemKey === task.itemKey && record.cueLevel === "spontaneous");
  const promptedDone =
    isDelayed &&
    state.responses.some(
      (record) => record.itemKey === task.itemKey && record.cueLevel !== null && record.cueLevel !== "spontaneous",
    );
  const canShowCueOffer = state.phase === "completed-task" && spontaneousDone && !promptedDone;

  const handleResponse = (record: MocaVerbalResponseRecord) => {
    dispatch({ type: "RESPONSE_RECORDED", itemKey: task.itemKey, response: record, actor: "patient" });
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-extrabold text-slate-900">
            {domainTitle(task.domain)} ـ تکلیف {toPersianDigits(state.taskIndex + 1)} از {toPersianDigits(DEMO_VERBAL_TASKS.length)}
          </p>
          {isDelayed && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold text-slate-600">
              {cueStage === "prompted" ? "مرحله‌ی سرنخ" : "یادآوری خودانگیخته"}
            </span>
          )}
        </div>

        {notice && (
          <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
            {notice}
          </p>
        )}

        {state.phase === "flagged-review" ? (
          <div className="mt-4 space-y-3" role="alert">
            <p className="rounded-2xl bg-rose-50 p-4 text-lg leading-8 text-rose-800">
              {state.flags[state.flags.length - 1]?.messageFa ??
                "این قلم به دلیل فنی نیازمند بررسی متخصص است و پاسخ شناختی محسوب نمی‌شود."}
            </p>
            <button
              type="button"
              onClick={() => {
                const result = dispatch({ type: "REVIEW_ACKNOWLEDGED", itemKey: task.itemKey, actor: "specialist" });
                if (result.accepted) setAttempt((value) => value + 1);
              }}
              className={primaryBtn}
            >
              تأیید بازبینی متخصص (نمایشی) و اجرای دوباره‌ی قلم
            </button>
          </div>
        ) : state.phase === "completed-task" ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-xl bg-emerald-50 p-3 text-base text-emerald-800">پاسخ این قلم ثبت شد.</p>
            {canShowCueOffer && (
              <button
                type="button"
                onClick={() => setCueStage("prompted")}
                className={secondaryBtn}
              >
                ارائه‌ی سرنخ نمایشی و ثبت پاسخ با سرنخ
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCueStage("spontaneous");
                dispatch({ type: "ADVANCE", actor: "patient" });
              }}
              className={primaryBtn}
            >
              {state.taskIndex + 1 >= DEMO_VERBAL_TASKS.length ? "مشاهده‌ی پایان" : "قلم بعدی"}
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <MocaVerbalTask
              key={`${task.taskId}-${attempt}-${cueStage}`}
              task={task}
              clip={demoInstructionClipFor(task.itemKey)}
              policy={DEFAULT_MOCHA_INSTRUCTION_POLICY}
              sessionId={sessionId}
              cueLevel={isDelayed ? (cueStage === "prompted" ? "category" : "spontaneous") : null}
              onInstructionCompleted={() => {
                if (state.phase === "awaiting-instruction") {
                  dispatch({ type: "INSTRUCTION_COMPLETED", itemKey: task.itemKey });
                }
              }}
              onResponse={handleResponse}
              onTechnicalFailure={(flag: MocaTechnicalFlag) =>
                dispatch({ type: "TECHNICAL_FAILURE", itemKey: task.itemKey, flag })
              }
            />
          </div>
        )}
      </section>

      <p className="text-center text-sm text-slate-400">
        ترتیب تکالیف و زمان‌بندی حافظه قطعی است و با پاسخ شما تغییر نمی‌کند؛ دستور فقط از کلیپ‌های نمایشی پخش می‌شود.
      </p>
    </div>
  );
}
