"use client";

import { useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { normalizePersianTranscript } from "@/lib/moca/normalize-fa";
import { technicalFlag, type MocaTechnicalFlag } from "@/lib/moca/failures";
import { analyzeFluency } from "@/lib/moca/fluency";
import {
  createTaskRuntime,
  transitionTaskRuntime,
  type MocaTaskRuntimeEvent,
  type MocaTaskRuntimeState,
} from "@/lib/moca/task-runtime";
import type { MocaInstructionClip, MocaInstructionPolicy } from "@/lib/moca/instructions";
import {
  validateMocaVerbalResponse,
  type MocaCueLevel,
  type MocaVerbalResponseRecord,
  type MocaVerbalTaskSpec,
} from "@/lib/moca/verbal-tasks";
import MocaInstructionPlayer from "./MocaInstructionPlayer";
import MocaRecorder, { type MocaRecordingOutcome } from "./MocaRecorder";

const primaryBtn =
  "min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40";
const secondaryBtn =
  "min-h-14 rounded-2xl border border-slate-300 bg-white px-5 text-base font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

/**
 * گردآوری پاسخ یک تکلیف کلامی (فاز ۳): دستور صوتی، ضبط صدا یا تایپ،
 * نمایش رونویسی خام در کنار نسخه‌ی نرمال‌شده. خرابی میکروفون با جایگزین
 * متنی پوشش داده می‌شود و هرگز به‌عنوان پاسخ شناختی غلط ثبت نمی‌شود.
 */
export default function MocaVerbalTask({
  task,
  clip,
  policy,
  sessionId,
  cueLevel,
  onInstructionCompleted,
  onResponse,
  onTechnicalFailure,
  requireReviewOnFailure = true,
}: {
  task: MocaVerbalTaskSpec;
  clip: MocaInstructionClip;
  policy: MocaInstructionPolicy;
  sessionId?: string | null;
  /** برای یادآوری با تأخیر: تلاش خودانگیخته (spontaneous) یا با سرنخ (category). */
  cueLevel?: MocaCueLevel | null;
  onInstructionCompleted: () => void;
  onResponse: (record: MocaVerbalResponseRecord) => void;
  onTechnicalFailure: (flag: MocaTechnicalFlag) => void;
  /**
   * true (پیش‌فرض، اجرای کنترلر‌محور): خرابی فنی قلم را به SPECIALIST_REVIEW_REQUIRED می‌برد.
   * false (اجرای نمایشی بدون کنترلر): خرابی فقط پرچم/اطلاع است و ادامه با متن جایگزین ممکن می‌ماند.
   */
  requireReviewOnFailure?: boolean;
}) {
  const [mode, setMode] = useState<"audio" | "text">("audio");
  const [recording, setRecording] = useState<MocaRecordingOutcome | null>(null);
  const [typedText, setTypedText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [runtime, setRuntime] = useState<MocaTaskRuntimeState>(() => createTaskRuntime());
  const runtimeRef = useRef<MocaTaskRuntimeState>(runtime);
  const [instructionDone, setInstructionDone] = useState(false);
  const effectiveCueLevel: MocaCueLevel | null =
    cueLevel ?? (task.domain === "delayedRecall" ? "spontaneous" : null);

  const dispatchRuntime = (event: MocaTaskRuntimeEvent, silent = false): boolean => {
    const result = transitionTaskRuntime(runtimeRef.current, event);
    if (result.accepted) {
      runtimeRef.current = result.state;
      setRuntime(result.state);
    } else if (!silent) {
      setError(result.reasonFa ?? "این اقدام در این مرحله ممکن نیست.");
    }
    return result.accepted;
  };

  const submit = () => {
    setError(null);
    const qualityFlags: string[] = [];
    let record: MocaVerbalResponseRecord;

    if (mode === "audio") {
      if (!recording) {
        setError("ابتدا پاسخ صوتی را ضبط کنید یا حالت متنی را انتخاب کنید.");
        return;
      }
      if (recording.quality.flags.includes("excessive-noise") && requireReviewOnFailure) {
        dispatchRuntime({ type: "TECHNICAL_FAILURE" }, true);
        onTechnicalFailure(technicalFlag("excessive-noise", task.itemKey));
        return;
      }
      qualityFlags.push(...recording.quality.flags);
      if (recording.uploadError) qualityFlags.push("connection-lost");
      record = {
        itemKey: task.itemKey,
        domain: task.domain,
        sessionId: sessionId ?? null,
        mode: "audio",
        transcriptOriginal: null,
        transcriptNormalized: null,
        recordingUploadId: recording.uploadId,
        durationMs: recording.durationMs,
        missing: false,
        cueLevel: effectiveCueLevel,
        qualityFlags,
        recordedAt: new Date().toISOString(),
      };
    } else {
      const normalized = normalizePersianTranscript(typedText);
      record = {
        itemKey: task.itemKey,
        domain: task.domain,
        sessionId: sessionId ?? null,
        mode: "text",
        transcriptOriginal: typedText,
        transcriptNormalized: normalized.normalized,
        recordingUploadId: null,
        durationMs: null,
        missing: false,
        cueLevel: effectiveCueLevel,
        qualityFlags: [],
        recordedAt: new Date().toISOString(),
      };
    }

    const validation = validateMocaVerbalResponse(record);
    if (!validation.ok) {
      setError(validation.errors.join(" "));
      return;
    }
    const submitEvent = mode === "audio" ? ({ type: "RESPONSE_SUBMITTED" } as const) : ({ type: "TEXT_RESPONSE_SUBMITTED" } as const);
    if (!dispatchRuntime(submitEvent)) return;
    dispatchRuntime({ type: "PROCESSING_COMPLETED" }, true);
    onResponse(validation.value);
  };

  const submitMissing = () => {
    if (!dispatchRuntime({ type: "TEXT_RESPONSE_SUBMITTED" })) return;
    dispatchRuntime({ type: "PROCESSING_COMPLETED" }, true);
    onResponse({
      itemKey: task.itemKey,
      domain: task.domain,
      sessionId: sessionId ?? null,
      mode: "text",
      transcriptOriginal: null,
      transcriptNormalized: null,
      recordingUploadId: null,
      durationMs: null,
      missing: true,
      cueLevel: effectiveCueLevel,
      qualityFlags: [],
      recordedAt: new Date().toISOString(),
    });
  };

  const normalizedPreview = typedText.trim() ? normalizePersianTranscript(typedText) : null;
  const fluencyCapture =
    task.kind === "fluency"
      ? analyzeFluency({
          transcriptOriginal: typedText || null,
          transcriptNormalized: normalizedPreview?.normalized ?? null,
          durationMs: recording?.durationMs ?? null,
        })
      : null;

  const runtimeLabels: Record<MocaTaskRuntimeState, string> = {
    WAITING: "در انتظار پخش دستور",
    PLAYING_INSTRUCTION: "در حال پخش دستور",
    WAITING_FOR_RESPONSE: "در انتظار پاسخ",
    RECORDING: "در حال ضبط پاسخ",
    RESPONSE_CAPTURED: "پاسخ ضبط شد",
    PROCESSING: "در حال پردازش پاسخ",
    TASK_COMPLETED: "قلم تکمیل شد",
    TECHNICAL_ERROR: "خطای فنی",
    SPECIALIST_REVIEW_REQUIRED: "نیازمند بازبینی متخصص",
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        وضعیت قلم: <span className="font-bold text-slate-700">{runtimeLabels[runtime]}</span>
        <span dir="ltr" className="ms-2 font-mono text-xs text-slate-400">verbal-runtime-1 / {runtime}</span>
      </p>
      <MocaInstructionPlayer
        clip={clip}
        policy={policy}
        onCompleted={() => {
          setInstructionDone(true);
          onInstructionCompleted();
        }}
        onPlaybackFailed={() => {
          if (requireReviewOnFailure) dispatchRuntime({ type: "TECHNICAL_FAILURE" }, true);
          onTechnicalFailure(technicalFlag("playback-failed", task.itemKey));
        }}
        onPlayStarted={() => dispatchRuntime({ type: "INSTRUCTION_PLAY_STARTED" }, true)}
        onPlayEnded={() => dispatchRuntime({ type: "INSTRUCTION_PLAY_ENDED" }, true)}
      />

      {runtime === "SPECIALIST_REVIEW_REQUIRED" && (
        <div role="alert" className="space-y-2 rounded-2xl bg-rose-50 p-4">
          <p className="text-base leading-7 text-rose-800">
            این قلم به دلیل فنی نیازمند بازبینی متخصص است و پاسخ شناختی محسوب نمی‌شود.
          </p>
          <button
            type="button"
            onClick={() => {
              if (dispatchRuntime({ type: "SPECIALIST_ACKNOWLEDGED" }, true)) {
                setInstructionDone(false);
                setRecording(null);
                setError(null);
              }
            }}
            className={secondaryBtn}
          >
            تأیید بازبینی و اجرای دوباره‌ی قلم (متخصص)
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="شیوه‌ی پاسخ">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "audio"}
          onClick={() => setMode("audio")}
          className={`min-h-12 rounded-xl px-4 text-base font-bold ${mode === "audio" ? "bg-slate-800 text-white" : "border border-slate-300 bg-white text-slate-700"}`}
        >
          پاسخ صوتی
        </button>
        {task.allowTypedFallback && (
          <button
            type="button"
            role="tab"
            aria-selected={mode === "text"}
            onClick={() => setMode("text")}
            className={`min-h-12 rounded-xl px-4 text-base font-bold ${mode === "text" ? "bg-slate-800 text-white" : "border border-slate-300 bg-white text-slate-700"}`}
          >
            پاسخ متنی
          </button>
        )}
      </div>

      {mode === "audio" ? (
        <MocaRecorder
          sessionId={sessionId}
          itemKey={task.itemKey}
          maxDurationMs={task.fluencyDurationMs}
          disabled={!instructionDone}
          onRecordingStarted={() => dispatchRuntime({ type: "RECORDING_STARTED" }, true)}
          onRecording={(outcome) => {
            setRecording(outcome);
            dispatchRuntime({ type: "RECORDING_STOPPED" }, true);
          }}
          onTechnicalFailure={(kind) => {
            if (kind === "microphone-unavailable") {
              setMode("text");
              setError("میکروفون در دسترس نیست؛ می‌توانید پاسخ را بنویسید. این موضوع فنی است و پاسخ شناختی محسوب نمی‌شود.");
            } else if (kind === "connection-lost") {
              setError("اتصال هنگام ذخیره‌ی ضبط قطع شد؛ ضبط روی این دستگاه باقی مانده است.");
            } else {
              onTechnicalFailure(technicalFlag(kind, task.itemKey));
            }
          }}
        />
      ) : (
        <div className="space-y-2">
          <label className="block text-base font-bold text-slate-700" htmlFor={`verbal-text-${task.itemKey}`}>
            پاسخ خود را بنویسید:
          </label>
          <textarea
            id={`verbal-text-${task.itemKey}`}
            value={typedText}
            onChange={(event) => setTypedText(event.target.value)}
            disabled={!instructionDone}
            rows={3}
            className="w-full rounded-2xl border border-slate-300 p-4 text-xl leading-9 disabled:opacity-50"
            placeholder="متن پاسخ…"
          />
          {normalizedPreview && (
            <div className="grid gap-2 text-base sm:grid-cols-2">
              <p className="rounded-xl bg-slate-50 p-3 leading-7 text-slate-700">
                <span className="font-bold">متن اصلی شما:</span> {normalizedPreview.original}
              </p>
              <p className="rounded-xl bg-brand-50 p-3 leading-7 text-slate-700">
                <span className="font-bold">نسخه‌ی نرمال‌شده:</span> {normalizedPreview.normalized || "—"}
              </p>
            </div>
          )}
          {task.kind === "fluency" && fluencyCapture && fluencyCapture.totalCandidateCount > 0 && (
            <div className="rounded-xl bg-slate-50 p-3 text-base leading-7 text-slate-700">
              <span className="font-bold">نامزدهای روانی کلامی:</span> {fluencyCapture.candidates.map((c) => c.word).join("، ")}
              <span className="block text-sm text-slate-500">
                یکتا: {toPersianDigits(fluencyCapture.uniqueCandidateCount)} ـ کل: {toPersianDigits(fluencyCapture.totalCandidateCount)}
                {fluencyCapture.repeatedCandidates.length
                  ? ` ـ تکراری: ${fluencyCapture.repeatedCandidates.join("، ")}`
                  : ""}
                {" "}(طبقه‌بندی درست/غلط انجام نمی‌شود.)
              </span>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={submit} disabled={!instructionDone} className={primaryBtn}>
          ثبت پاسخ
        </button>
        <button type="button" onClick={submitMissing} disabled={!instructionDone} className={secondaryBtn}>
          بدون پاسخ ادامه بده
        </button>
      </div>
    </div>
  );
}
