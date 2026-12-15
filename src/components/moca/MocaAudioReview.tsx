"use client";

import { useEffect, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

/**
 * بازبینی صوتی متخصص (فاز ۱۳): سرعت پخش، seek، نمایش مدت و waveform تنبل
 * (فقط پس از اولین پخش decode می‌شود تا همه ضبط‌ها هم‌زمان دانلود نشوند).
 * فایل اصلی دست‌نخورده است؛ اعتماد STT شاخص شناختی نیست.
 */
export default function MocaAudioReview({
  src,
  durationMs,
  confidence,
  qualityFlags,
  vadSpeechMs,
}: {
  src: string;
  durationMs: number | null;
  confidence: number | null;
  qualityFlags: string[];
  vadSpeechMs: number | null;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [timeMs, setTimeMs] = useState(0);
  const [totalMs, setTotalMs] = useState<number | null>(durationMs);
  const [speed, setSpeed] = useState<number>(1);
  const [waveReady, setWaveReady] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setTimeMs(Math.round(audio.currentTime * 1000));
    const onMeta = () => {
      if (Number.isFinite(audio.duration)) setTotalMs(Math.round(audio.duration * 1000));
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
    };
  }, []);

  const loadWaveform = async () => {
    if (waveReady) return;
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const res = await fetch(src);
      const buffer = await res.arrayBuffer();
      const ctx = new Ctor();
      const decoded = await ctx.decodeAudioData(buffer);
      const canvas = canvasRef.current;
      if (canvas) {
        const channel = decoded.getChannelData(0);
        const width = canvas.width;
        const height = canvas.height;
        const g = canvas.getContext("2d");
        if (g) {
          g.fillStyle = "#e0f2fe";
          g.fillRect(0, 0, width, height);
          g.fillStyle = "#0284c7";
          const block = Math.max(1, Math.floor(channel.length / width));
          for (let x = 0; x < width; x++) {
            let peak = 0;
            for (let i = 0; i < block; i++) {
              const v = Math.abs(channel[x * block + i] ?? 0);
              if (v > peak) peak = v;
            }
            const h = Math.max(2, peak * height);
            g.fillRect(x, (height - h) / 2, 1, h);
          }
        }
      }
      await ctx.close().catch(() => undefined);
      setWaveReady(true);
    } catch {
      // waveform اختیاری است؛ پخش‌کننده‌ی ساده همچنان کار می‌کند.
    }
  };

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    await loadWaveform();
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const seek = (valueMs: number) => {
    const audio = audioRef.current;
    if (!audio || !totalMs) return;
    audio.currentTime = Math.min(Math.max(0, valueMs / 1000), (totalMs - 1) / 1000);
    setTimeMs(Math.min(valueMs, totalMs));
  };

  const fmt = (ms: number | null) =>
    ms === null ? "—" : `${toPersianDigits(Math.floor(ms / 60000))}:${toPersianDigits(Math.floor((ms % 60000) / 1000)).padStart(2, "۰")}`;

  return (
    <div className="space-y-2 rounded-xl bg-slate-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          className="min-h-12 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700"
          aria-label={playing ? "توقف پخش" : "پخش ضبط پاسخ"}
        >
          {playing ? "توقف" : "پخش ضبط"}
        </button>
        <label className="text-sm font-bold text-slate-700">
          سرعت
          <select
            value={speed}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSpeed(v);
              if (audioRef.current) audioRef.current.playbackRate = v;
            }}
            className="ms-1 min-h-11 rounded-lg border border-slate-300 bg-white px-2"
            aria-label="سرعت پخش"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>{toPersianDigits(String(s).replace(".", "٫"))}×</option>
            ))}
          </select>
        </label>
        <span className="text-sm text-slate-600" dir="ltr">
          {fmt(timeMs)} / {fmt(totalMs)}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={totalMs ?? 0}
        value={Math.min(timeMs, totalMs ?? 0)}
        onChange={(e) => seek(Number(e.target.value))}
        className="w-full accent-brand-600"
        aria-label="موقعیت در ضبط"
      />
      <canvas ref={canvasRef} width={720} height={72} className="h-16 w-full rounded-lg" aria-label="موج‌نمای ضبط" role="img" />
      <audio ref={audioRef} src={src} preload="none" onEnded={() => setPlaying(false)} />
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
          اعتماد رونویسی: {confidence === null ? "—" : `${toPersianDigits(Math.round(confidence * 100))}٪ (شاخص شناختی نیست)`}
        </span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
          گفتار تشخیص‌داده‌شده (VAD): {vadSpeechMs === null ? "—" : `${toPersianDigits(Math.round(vadSpeechMs))}ms`}
        </span>
        {qualityFlags.map((f) => (
          <span key={f} className="rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-900" dir="ltr">{f}</span>
        ))}
      </div>
    </div>
  );
}
