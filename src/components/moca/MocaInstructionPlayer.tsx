"use client";

import { useEffect, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import {
  applyPlaybackEvent,
  createPlaybackLog,
  remainingReplays,
  type MocaInstructionClip,
  type MocaInstructionPolicy,
  type MocaPlaybackEvent,
  type MocaPlaybackLog,
} from "@/lib/moca/instructions";

/**
 * پخش‌کننده‌ی دستور صوتی MoCA (فاز ۳).
 * شیوه‌ها: ضبط‌شده‌ی مجاز (prerecorded)، گفتار مصنوعی تأییدشده (tts)، یا متن (text-only).
 * سقف تکرار از سیاست نسخه می‌آید و در دفتر رویداد اعمال می‌شود؛ خرابی پخش
 * به کنترلر گزارش می‌شود تا قلم پرچم فنی بگیرد (هرگز نقص شناختی تلقی نمی‌شود).
 */
export default function MocaInstructionPlayer({
  clip,
  policy,
  onCompleted,
  onPlaybackFailed,
  onPlayStarted,
  onPlayEnded,
  onPlaybackEvent,
  disabled = false,
}: {
  clip: MocaInstructionClip;
  policy: MocaInstructionPolicy;
  onCompleted: () => void;
  onPlaybackFailed?: () => void;
  onPlayStarted?: () => void;
  onPlayEnded?: () => void;
  /** ثبت رویداد پخش (شروع/پایان/خطا/تکرار) برای همگام‌سازی و پرچم فنی — فاز ۷. */
  onPlaybackEvent?: (event: MocaPlaybackEvent) => void;
  disabled?: boolean;
}) {
  const [log, setLog] = useState<MocaPlaybackLog>(() => createPlaybackLog(clip.instructionId));
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [readyToProceed, setReadyToProceed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const firstStartRef = useRef<number | null>(null);
  const proceedTimerRef = useRef(0);

  useEffect(() => {
    setLog(createPlaybackLog(clip.instructionId));
    setPlaying(false);
    setEnded(false);
    setReadyToProceed(false);
    setMessage(null);
    firstStartRef.current = null;
    window.speechSynthesis?.cancel();
  }, [clip.instructionId]);

  useEffect(
    () => () => {
      window.clearTimeout(proceedTimerRef.current);
      window.speechSynthesis?.cancel();
    },
    [],
  );

  const apply = (event: Omit<MocaPlaybackEvent, "instructionId" | "atMs" | "actor"> & Partial<Pick<MocaPlaybackEvent, "actor">>) => {
    const full: MocaPlaybackEvent = {
      instructionId: clip.instructionId,
      atMs: Math.round(performance.now()),
      actor: event.actor ?? "patient",
      type: event.type,
    };
    const result = applyPlaybackEvent(log, full, policy);
    if (result.accepted) {
      setLog(result.log);
      onPlaybackEvent?.(full);
    }
    else setMessage(result.reasonFa ?? "این اقدام ممکن نیست.");
    return result;
  };

  const markEnded = () => {
    setPlaying(false);
    setEnded(true);
    onPlayEnded?.();
    const elapsed = firstStartRef.current === null ? clip.minPlayMs : performance.now() - firstStartRef.current;
    const wait = Math.max(0, clip.minPlayMs - elapsed);
    window.clearTimeout(proceedTimerRef.current);
    proceedTimerRef.current = window.setTimeout(() => setReadyToProceed(true), wait);
  };

  const failPlayback = () => {
    apply({ type: "play-failed", actor: "system" });
    setPlaying(false);
    setMessage("پخش دستور انجام نشد؛ متن دستور نمایش داده می‌شود و قلم برای بررسی متخصص پرچم می‌خورد.");
    onPlaybackFailed?.();
    // پس از خرابی پخش، متن دستور جایگزین می‌شود و ادامه (با پرچم فنی) ممکن می‌ماند.
    markEnded();
  };

  const play = async () => {
    if (playing || disabled) return;
    const isReplay = log.plays > 0;
    const started = apply({ type: isReplay ? "replay-requested" : "play-started" });
    if (!started.accepted) return;
    if (isReplay) {
      const replayStart = apply({ type: "play-started" });
      if (!replayStart.accepted) return;
    }
    if (firstStartRef.current === null) firstStartRef.current = performance.now();
    setMessage(null);
    setPlaying(true);
    onPlayStarted?.();

    try {
      if (clip.kind === "prerecorded" && clip.path) {
        const audio = audioRef.current;
        if (!audio) throw new Error("no-audio-element");
        await audio.play();
      } else if (clip.kind === "tts" && clip.textFa) {
        if (!("speechSynthesis" in window)) throw new Error("no-tts");
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(clip.textFa);
        utterance.lang = "fa-IR";
        utterance.rate = 0.92;
        utterance.onend = () => {
          apply({ type: "play-ended", actor: "system" });
          markEnded();
        };
        utterance.onerror = () => failPlayback();
        window.speechSynthesis.speak(utterance);
      } else {
        // text-only: نمایش متن به مدت minPlayMs نقش پخش را دارد.
        window.setTimeout(() => {
          apply({ type: "play-ended", actor: "system" });
          markEnded();
        }, Math.max(400, clip.minPlayMs));
      }
    } catch {
      failPlayback();
    }
  };

  const stop = () => {
    if (clip.kind === "tts") window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    setPlaying(false);
  };

  const remaining = remainingReplays(log, policy);
  const showText = clip.kind !== "prerecorded" || log.failed;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-bold text-slate-500">دستورالعمل</p>
      {clip.kind === "prerecorded" && clip.path && (
        <audio
          ref={audioRef}
          src={clip.path}
          preload="auto"
          onEnded={() => {
            apply({ type: "play-ended", actor: "system" });
            markEnded();
          }}
          onError={() => failPlayback()}
        />
      )}
      {showText && (
        <p className="rounded-xl bg-white p-4 text-xl font-bold leading-9 text-slate-900" aria-live="polite">
          {clip.textFa ?? "دستور صوتی در دسترس نیست."}
        </p>
      )}
      {message && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-base leading-7 text-rose-800">
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {playing ? (
          <button type="button" onClick={stop} disabled={disabled} className="min-h-14 rounded-2xl border border-slate-300 bg-white px-6 text-lg font-bold text-slate-700 disabled:opacity-40">
            توقف
          </button>
        ) : (
          <button
            type="button"
            onClick={play}
            disabled={disabled || remaining === 0}
            className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:opacity-40"
          >
            {log.plays === 0 ? "پخش دستور" : "تکرار دستور"}
          </button>
        )}
        <span className="text-sm text-slate-500">
          تکرار باقی‌مانده: {toPersianDigits(remaining)}
        </span>
        <button
          type="button"
          disabled={disabled || !readyToProceed}
          onClick={onCompleted}
          className="min-h-14 rounded-2xl bg-slate-800 px-6 text-lg font-bold text-white hover:bg-slate-900 disabled:opacity-40"
        >
          دستور را شنیدم؛ ادامه
        </button>
      </div>
      {ended && !readyToProceed && <p className="text-sm text-slate-400">چند لحظه صبر کنید…</p>}
    </div>
  );
}
