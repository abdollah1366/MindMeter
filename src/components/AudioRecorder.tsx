"use client";

import { useEffect, useRef, useState } from "react";
import {
  AUDIO_ACCEPT_MAX_SECONDS,
  AUDIO_ACCEPT_MIN_SECONDS,
  AUDIO_MAX_MB,
  AUDIO_MAX_SECONDS,
  AUDIO_MIN_SECONDS,
  formatDuration,
} from "@/lib/applicant";

type Phase = "idle" | "recording" | "ready";

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

function pickMimeType() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function extensionFor(mime: string) {
  if (mime.includes("mp4")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg")) return "mp3";
  return "webm";
}

function audioErrorMessage(err: unknown) {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "دسترسی به میکروفون داده نشد. در تنظیمات مرورگر اجازه‌ی میکروفون را فعال کنید یا فایل صوتی را بارگذاری کنید.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "میکروفونی پیدا نشد. می‌توانید فایل صوتی آماده را بارگذاری کنید.";
  }
  return "شروع ضبط صدا ممکن نشد. می‌توانید فایل صوتی آماده را بارگذاری کنید.";
}

export default function AudioRecorder() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const elapsedRef = useRef(0);

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function stopTracks() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    return () => {
      clearTimer();
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
      stopTracks();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function resetFile() {
    if (inputRef.current) inputRef.current.value = "";
    setDuration(0);
    setPreviewUrl(null);
    setPhase("idle");
    setElapsed(0);
  }

  function assignFile(file: File) {
    if (!inputRef.current) return false;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      inputRef.current.files = transfer.files;
      return true;
    } catch {
      setError("مرورگر شما از ثبت فایل ضبط‌شده پشتیبانی نمی‌کند؛ لطفاً فایل صوتی را بارگذاری کنید.");
      return false;
    }
  }

  function finishRecording() {
    const seconds = Math.round(elapsedRef.current);
    const chunks = chunksRef.current;
    const mime = recorderRef.current?.mimeType || chunks[0]?.type || "audio/webm";
    chunksRef.current = [];
    clearTimer();
    stopTracks();

    if (seconds < AUDIO_ACCEPT_MIN_SECONDS) {
      setPhase("idle");
      setElapsed(0);
      setError(`ضبط فقط ${formatDuration(seconds)} شد؛ حداقل ${formatDuration(AUDIO_MIN_SECONDS)} لازم است. دوباره ضبط کنید.`);
      return;
    }

    const blob = new Blob(chunks, { type: mime });
    const file = new File([blob], `self-introduction.${extensionFor(mime)}`, { type: mime });
    if (!assignFile(file)) {
      setPhase("idle");
      setElapsed(0);
      setDuration(0);
      return;
    }
    setDuration(seconds);
    setElapsed(seconds);
    setPreviewUrl(URL.createObjectURL(blob));
    setPhase("ready");
    setError(null);
  }

  async function startRecording() {
    setError(null);
    resetFile();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("مرورگر شما از ضبط صدا پشتیبانی نمی‌کند؛ لطفاً فایل صوتی آماده را بارگذاری کنید.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = Date.now();
      elapsedRef.current = 0;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = finishRecording;
      recorder.start(1000);

      setPhase("recording");
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        const seconds = (Date.now() - startedAtRef.current) / 1000;
        elapsedRef.current = seconds;
        setElapsed(Math.floor(seconds));
        if (seconds >= AUDIO_MAX_SECONDS) {
          clearTimer();
          if (recorder.state !== "inactive") recorder.stop();
        }
      }, 250);
    } catch (err) {
      stopTracks();
      setError(audioErrorMessage(err));
      setPhase("idle");
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      elapsedRef.current = (Date.now() - startedAtRef.current) / 1000;
      clearTimer();
      recorderRef.current.stop();
    }
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    if (phase === "recording") {
      event.target.value = "";
      return;
    }
    setError(null);
    const file = event.target.files?.[0];
    if (!file) {
      setDuration(0);
      setPreviewUrl(null);
      setPhase("idle");
      return;
    }

    if (file.size > AUDIO_MAX_MB * 1024 * 1024) {
      setError(`حجم فایل صوتی باید کمتر از ${AUDIO_MAX_MB} مگابایت باشد.`);
      event.target.value = "";
      setDuration(0);
      return;
    }

    const looksAudio = file.type.startsWith("audio/") || /\.(webm|m4a|mp4|ogg|wav|mp3)$/i.test(file.name);
    if (!looksAudio) {
      setError("فقط فایل صوتی WebM، MP4/M4A، OGG، WAV یا MP3 پذیرفته می‌شود.");
      event.target.value = "";
      setDuration(0);
      return;
    }

    const url = URL.createObjectURL(file);
    // تا وقتی مدت فایل تأیید نشود، مقدار قبلی نباید ارسال شود.
    setDuration(0);
    setElapsed(0);
    setPreviewUrl(null);
    setPhase("idle");
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = url;

    const fail = () => {
      URL.revokeObjectURL(url);
      setError("مدت این فایل صوتی قابل تشخیص نیست؛ لطفاً آن را با دکمه‌ی ضبط، ضبط کنید.");
      event.target.value = "";
      setDuration(0);
      setPreviewUrl(null);
      setPhase("idle");
    };

    audio.onloadedmetadata = () => {
      const seconds = audio.duration;
      if (!Number.isFinite(seconds) || seconds <= 0) {
        fail();
        return;
      }
      if (seconds < AUDIO_ACCEPT_MIN_SECONDS || seconds > AUDIO_ACCEPT_MAX_SECONDS) {
        URL.revokeObjectURL(url);
        setError(`مدت فایل صوتی ${formatDuration(seconds)} است؛ باید بین ${formatDuration(AUDIO_MIN_SECONDS)} تا ${formatDuration(AUDIO_MAX_SECONDS)} باشد.`);
        event.target.value = "";
        setDuration(0);
        setPreviewUrl(null);
        setPhase("idle");
        return;
      }
      setDuration(Math.round(seconds));
      setElapsed(Math.round(seconds));
      setPreviewUrl(url);
      setPhase("ready");
    };
    audio.onerror = fail;
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-surface p-4">
      <input type="hidden" name="audioDuration" value={duration || ""} />

      <div className="flex flex-wrap items-center gap-2">
        {phase !== "recording" ? (
          <button
            type="button"
            onClick={startRecording}
            className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
          >
            {phase === "ready" ? "ضبط دوباره" : "شروع ضبط صدا"}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
          >
            پایان ضبط
          </button>
        )}

        {phase === "ready" && (
          <button
            type="button"
            onClick={() => {
              resetFile();
              setError(null);
            }}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 hover:text-rose-600"
          >
            حذف فایل صوتی
          </button>
        )}

        {phase === "recording" && (
          <span className="flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1 text-sm font-bold text-rose-700" aria-live="polite">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            {formatDuration(elapsed)} / {formatDuration(AUDIO_MAX_SECONDS)}
          </span>
        )}

        {phase === "ready" && (
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-700">
            مدت فایل: {formatDuration(duration)}
          </span>
        )}
      </div>

      {phase === "ready" && previewUrl && (
        <audio controls src={previewUrl} className="mt-3 w-full">
          مرورگر شما پخش صدا را پشتیبانی نمی‌کند.
        </audio>
      )}

      <div className="mt-3 text-xs leading-6 text-slate-500">
        <p>
          اختیاری: یک فایل {formatDuration(AUDIO_MIN_SECONDS)} تا {formatDuration(AUDIO_MAX_SECONDS)} ثانیه‌ای؛ در آن خودتان را معرفی کنید و یک
          دوره‌ی فرضی مایندمتر را به مخاطب معرفی کنید.
        </p>
        <p>اگر ضبط با میکروفون ممکن نیست، فایل صوتی آماده را بارگذاری کنید (حداکثر {AUDIO_MAX_MB} مگابایت).</p>
      </div>

      <label className="mt-3 block">
        <span className="text-sm text-slate-600">یا بارگذاری فایل صوتی</span>
        <input
          ref={inputRef}
          type="file"
          name="audio"
          accept="audio/*,.webm,.m4a,.mp4,.ogg,.wav,.mp3"
          onChange={handleFile}
          className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
        />
      </label>

      {error && (
        <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm leading-6 text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
