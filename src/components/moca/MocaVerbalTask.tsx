"use client";

import { useState } from "react";
import { normalizePersianTranscript } from "@/lib/moca/normalize-fa";
import { technicalFlag, type MocaTechnicalFlag } from "@/lib/moca/failures";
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
}) {
  const [mode, setMode] = useState<"audio" | "text">("audio");
  const [recording, setRecording] = useState<MocaRecordingOutcome | null>(null);
  const [typedText, setTypedText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const effectiveCueLevel: MocaCueLevel | null =
    cueLevel ?? (task.domain === "delayedRecall" ? "spontaneous" : null);

  const submit = () => {
    setError(null);
    const qualityFlags: string[] = [];
    let record: MocaVerbalResponseRecord;

    if (mode === "audio") {
      if (!recording) {
        setError("ابتدا پاسخ صوتی را ضبط کنید یا حالت متنی را انتخاب کنید.");
        return;
      }
      if (recording.quality.flags.includes("excessive-noise")) {
        onTechnicalFailure(technicalFlag("excessive-noise", task.itemKey));
        return;
      }
      qualityFlags.push(...recording.quality.flags);
      if (recording.uploadError) qualityFlags.push("connection-lost");
      record = {
        itemKey: task.itemKey,
        domain: task.domain,
        mode: "audio",
        transcriptOriginal: null,
        transcriptNormalized: null,
        recordingUploadId: recording.uploadId,
        durationMs: recording.durationMs,
        missing: false,
        cueLevel: effectiveCueLevel,
        qualityFlags,
      };
    } else {
      const normalized = normalizePersianTranscript(typedText);
      record = {
        itemKey: task.itemKey,
        domain: task.domain,
        mode: "text",
        transcriptOriginal: typedText,
        transcriptNormalized: normalized.normalized,
        recordingUploadId: null,
        durationMs: null,
        missing: false,
        cueLevel: effectiveCueLevel,
        qualityFlags: [],
      };
    }

    const validation = validateMocaVerbalResponse(record);
    if (!validation.ok) {
      setError(validation.errors.join(" "));
      return;
    }
    onResponse(validation.value);
  };

  const submitMissing = () => {
    onResponse({
      itemKey: task.itemKey,
      domain: task.domain,
      mode: "text",
      transcriptOriginal: null,
      transcriptNormalized: null,
      recordingUploadId: null,
      durationMs: null,
      missing: true,
      cueLevel: effectiveCueLevel,
      qualityFlags: [],
    });
  };

  const normalizedPreview = typedText.trim() ? normalizePersianTranscript(typedText) : null;

  return (
    <div className="space-y-4">
      <MocaInstructionPlayer
        clip={clip}
        policy={policy}
        onCompleted={onInstructionCompleted}
        onPlaybackFailed={() => onTechnicalFailure(technicalFlag("playback-failed", task.itemKey))}
      />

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
          onRecording={setRecording}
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
            rows={3}
            className="w-full rounded-2xl border border-slate-300 p-4 text-xl leading-9"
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
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={submit} className={primaryBtn}>
          ثبت پاسخ
        </button>
        <button type="button" onClick={submitMissing} className={secondaryBtn}>
          بدون پاسخ ادامه بده
        </button>
      </div>
    </div>
  );
}
