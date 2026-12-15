"use client";

import { useEffect, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { analyzeAudioLevels, type AudioLevelSample, type AudioQualityReport } from "@/lib/moca/audio-quality";
import type { MocaTechnicalFailureKind } from "@/lib/moca/failures";

export type MocaRecordingOutcome = {
  blob: Blob;
  blobUrl: string;
  durationMs: number;
  quality: AudioQualityReport;
  /** پس از ذخیره‌ی امن روی سرور پر می‌شود؛ در حالت محلی null می‌ماند. */
  uploadId: string | null;
  uploadError: string | null;
};

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];

/**
 * ضبط‌کننده‌ی پاسخ کلامی MoCA (فاز ۳):
 *  - سطح صدا، تشخیص فعالیت گفتار (نمایش زنده)، سکوت و نویز پایش می‌شود.
 *  - پس از توقف، تحلیل کیفیت قطعی روی نمونه‌های سطح اجرا و در نتیجه برگردانده می‌شود.
 *  - با sessionId، فایل از مسیر امن /api/moca/recordings ذخیره و شناسه‌ی آن ثبت می‌شود؛
 *    فایل صوتی اصلی در Upload حفظ و فقط از /api/files با مجوز جلسه خوانده می‌شود.
 */
export default function MocaRecorder({
  sessionId,
  itemKey,
  maxDurationMs,
  onRecording,
  onRecordingStarted,
  onTechnicalFailure,
  disabled = false,
}: {
  sessionId?: string | null;
  itemKey: string;
  maxDurationMs?: number;
  onRecording: (outcome: MocaRecordingOutcome) => void;
  onRecordingStarted?: () => void;
  onTechnicalFailure?: (kind: MocaTechnicalFailureKind) => void;
  disabled?: boolean;
}) {
  const [state, setState] = useState<"idle" | "recording" | "denied" | "done" | "error">("idle");
  const [level, setLevel] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [outcome, setOutcome] = useState<MocaRecordingOutcome | null>(null);
  const [uploading, setUploading] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const samplesRef = useRef<AudioLevelSample[]>([]);
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const startedAtRef = useRef(0);
  const levelRef = useRef(0);
  const intentionalStopRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const cleanupStream = () => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  };

  useEffect(() => cleanupStream, []);

  const start = async () => {
    if (disabled || state === "recording") return;
    setOutcome(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true },
      });
      streamRef.current = stream;
      intentionalStopRef.current = false;
      // قطع شدن فیزیکی میکروفون در میانه‌ی ضبط = خرابی فنی (هرگز پاسخ شناختی نیست)
      for (const track of stream.getAudioTracks()) {
        track.addEventListener("ended", () => {
          if (intentionalStopRef.current) return;
          recorderRef.current?.stop();
          setState("error");
          onTechnicalFailure?.("microphone-unavailable");
        });
      }
      const mimeType = MIME_CANDIDATES.find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      samplesRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setState("error");
        onTechnicalFailure?.("recorder-error");
        cleanupStream();
      };
      recorder.onstop = () => void finish();
      startedAtRef.current = performance.now();
      setElapsedMs(0);

      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const ctx = new AudioCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const value of data) sum += (value - 128) ** 2;
          const rms = Math.min(1, Math.sqrt(sum / data.length) / 42);
          levelRef.current = rms;
          setLevel(rms);
          setSpeaking(rms >= 0.08);
          samplesRef.current.push({ tMs: Math.round(performance.now() - startedAtRef.current), rms });
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }

      timerRef.current = window.setInterval(() => {
        const elapsed = performance.now() - startedAtRef.current;
        setElapsedMs(Math.round(elapsed));
        if (maxDurationMs && elapsed >= maxDurationMs && recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
      }, 200);

      recorder.start(250);
      setState("recording");
      onRecordingStarted?.();
    } catch {
      setState("denied");
      onTechnicalFailure?.("microphone-unavailable");
    }
  };

  const finish = async () => {
    intentionalStopRef.current = true;
    cleanupStream();
    const blob = new Blob(chunksRef.current, { type: recorderRef.current?.mimeType || "audio/webm" });
    const durationMs = Math.round(performance.now() - startedAtRef.current);
    const quality = analyzeAudioLevels(samplesRef.current);
    const result: MocaRecordingOutcome = {
      blob,
      blobUrl: URL.createObjectURL(blob),
      durationMs,
      quality,
      uploadId: null,
      uploadError: null,
    };

    if (sessionId) {
      setUploading(true);
      try {
        const form = new FormData();
        form.append("file", blob, `recording.${blob.type.includes("mp4") ? "m4a" : "webm"}`);
        form.append("sessionId", sessionId);
        form.append("itemKey", itemKey);
        form.append("durationMs", String(durationMs));
        const response = await fetch("/api/moca/recordings", { method: "POST", body: form });
        const body = (await response.json().catch(() => ({}))) as { ok?: boolean; uploadId?: string; error?: string };
        if (!response.ok || !body.ok || !body.uploadId) {
          throw new Error(body.error ?? "upload-failed");
        }
        result.uploadId = body.uploadId;
      } catch {
        result.uploadError = "ذخیره‌ی ضبط روی سرور انجام نشد؛ فایل فقط روی این دستگاه نگه داشته شد.";
        onTechnicalFailure?.("connection-lost");
      } finally {
        setUploading(false);
      }
    }

    setOutcome(result);
    setState("done");
    onRecording(result);
  };

  const stop = () => {
    intentionalStopRef.current = true;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const remainingMs = maxDurationMs ? Math.max(0, maxDurationMs - elapsedMs) : null;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-lg font-bold text-slate-800">پاسخ صوتی شما</p>
        {state === "recording" && (
          <span className="flex items-center gap-2 text-base font-bold text-rose-600">
            <span className="h-3 w-3 animate-pulse rounded-full bg-rose-500" />
            در حال ضبط ـ {toPersianDigits(Math.round(elapsedMs / 1000))} ثانیه
            {remainingMs !== null ? ` ـ باقی‌مانده ${toPersianDigits(Math.ceil(remainingMs / 1000))} ثانیه` : ""}
          </span>
        )}
      </div>

      <div
        className="h-5 w-full overflow-hidden rounded-full bg-slate-200"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={level}
        aria-label="سطح صدا"
      >
        <div className={`h-full transition-[width] duration-100 ${speaking ? "bg-emerald-500" : "bg-slate-400"}`} style={{ width: `${Math.round(level * 100)}%` }} />
      </div>
      <p className="text-sm text-slate-500" aria-live="polite">
        {state === "recording"
          ? speaking
            ? "صدای شما در حال ضبط است… ادامه دهید."
            : "صدایی شنیده نمی‌شود؛ با صدای بلند صحبت کنید."
          : "با دکمه‌ی ضبط شروع کنید و با صدای بلند پاسخ دهید."}
      </p>

      {state === "denied" && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-base leading-7 text-rose-800">
          دسترسی به میکروفون داده نشد. می‌توانید از پاسخ متنی استفاده کنید؛ این موضوع به‌عنوان خرابی فنی ثبت می‌شود و
          به‌عنوان پاسخ شناختی شمرده نمی‌شود.
        </p>
      )}
      {state === "error" && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-base leading-7 text-rose-800">
          ضبط صدا با خطا مواجه شد. دوباره تلاش کنید یا پاسخ متنی بدهید.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {state !== "recording" ? (
          <button
            type="button"
            onClick={start}
            disabled={disabled || uploading}
            className="min-h-14 rounded-2xl bg-rose-600 px-6 text-lg font-bold text-white hover:bg-rose-700 disabled:opacity-40"
          >
            {outcome ? "ضبط دوباره" : "شروع ضبط"}
          </button>
        ) : (
          <button type="button" onClick={stop} className="min-h-14 rounded-2xl bg-slate-800 px-6 text-lg font-bold text-white hover:bg-slate-900">
            پایان ضبط
          </button>
        )}
        {uploading && <span className="self-center text-base text-slate-500">در حال ذخیره‌ی امن ضبط…</span>}
      </div>

      {outcome && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
          <audio controls src={outcome.blobUrl} className="w-full" aria-label="پخش ضبط شما" />
          <p className="text-sm leading-6 text-slate-600">
            مدت ضبط: {toPersianDigits(Math.round(outcome.durationMs / 1000))} ثانیه ـ کیفیت صدا:{" "}
            {outcome.quality.quality === "good"
              ? "خوب"
              : outcome.quality.quality === "noisy"
                ? "نویز زیاد"
                : outcome.quality.quality === "silent"
                  ? "صدایی شناسایی نشد"
                  : "گفتار کم"}
            {outcome.uploadId ? " ـ روی سرور ذخیره شد." : ""}
          </p>
          {outcome.uploadError && <p className="text-sm text-rose-700">{outcome.uploadError}</p>}
        </div>
      )}
    </div>
  );
}
