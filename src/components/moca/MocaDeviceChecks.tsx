"use client";

import { useEffect, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { evaluateMocaDevice, type MocaDeviceReport, type MocaMicResult } from "@/lib/moca/flow";
import MocaGuideImage from "./MocaGuideImage";

const primaryBtn =
  "min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40";
const secondaryBtn =
  "min-h-14 rounded-2xl border border-slate-300 bg-white px-5 text-base font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

function StatusBadge({ status }: { status: "pass" | "warn" | "fail" }) {
  const styles = {
    pass: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
    fail: "bg-rose-50 text-rose-700 ring-rose-200",
  } as const;
  const labels = { pass: "آماده", warn: "قابل قبول با احتیاط", fail: "نامناسب" } as const;
  return (
    <span className={`inline-block shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

/** بررسی سازگاری دستگاه: لمس/اشاره‌گر، اندازه صفحه، صدا، میکروفون و بوم نقاشی. */
export function MocaDeviceCheck({
  onChecked,
}: {
  onChecked: (report: MocaDeviceReport) => void;
}) {
  const [report, setReport] = useState<MocaDeviceReport | null>(null);

  useEffect(() => {
    const hasTouch =
      window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const hasFinePointer = window.matchMedia("(pointer: fine)").matches;
    const hasWebAudio = Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
    const hasGetUserMedia = Boolean(navigator.mediaDevices?.getUserMedia);
    const canvas = document.createElement("canvas");
    const hasCanvas = Boolean(canvas.getContext);
    setReport(
      evaluateMocaDevice({
        hasTouch,
        hasFinePointer,
        screenWidth: window.innerWidth,
        screenHeight: window.innerHeight,
        hasWebAudio,
        hasGetUserMedia,
        hasCanvas,
        online: navigator.onLine,
      }),
    );
  }, []);

  return (
    <div className="space-y-4">
      <p className="text-lg leading-8 text-slate-700">
        دستگاه شما بررسی می‌شود تا مطمئن شویم لمس، صدا و نقاشی درست کار می‌کنند.
      </p>
      {!report && <p className="text-base text-slate-500">در حال بررسی…</p>}
      {report && (
        <>
          <ul className="space-y-2">
            {report.items.map((item) => (
              <li
                key={item.key}
                className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <p className="font-bold text-slate-800">{item.labelFa}</p>
                  <p className="mt-0.5 text-sm leading-6 text-slate-500">{item.detailFa}</p>
                </div>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
          {report.ready ? (
            <button type="button" onClick={() => onChecked(report)} className={primaryBtn}>
              ادامه
            </button>
          ) : (
            <div className="space-y-2">
              <p className="rounded-xl bg-rose-50 p-3 text-base leading-7 text-rose-800">
                این دستگاه برای اجرای نقاشی مناسب نیست. با تبلت یا مرورگر دیگری تلاش کنید، یا از متخصص کمک بگیرید.
              </p>
              <button type="button" onClick={() => window.location.reload()} className={secondaryBtn}>
                بررسی دوباره
              </button>
            </div>
          )}
          <p className="text-sm text-slate-500">
            نتیجه: {toPersianDigits(report.warningCount)} هشدار، {toPersianDigits(report.failureCount)} مشکل
          </p>
        </>
      )}
    </div>
  );
}

/** بررسی میکروفون: فقط سطح صدا سنجیده می‌شود؛ هیچ ضبطی ذخیره نمی‌شود. */
export function MocaMicCheck({
  onResult,
}: {
  onResult: (result: Exclude<MocaMicResult, "pending">) => void;
}) {
  const [state, setState] = useState<"idle" | "testing" | "active" | "denied">("idle");
  const [level, setLevel] = useState(0);
  const [noiseFloor, setNoiseFloor] = useState<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  };

  useEffect(() => stop, []);

  const start = async () => {
    setState("testing");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setNoiseFloor(null);
      const testStartedAt = performance.now();
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        setState("active");
        return;
      }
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
        const rms = Math.min(1, Math.sqrt(sum / data.length) / 24);
        setLevel(rms);
        // کف نویز: کمینه‌ی سطح پس از ۸۰۰ میلی‌ثانیه‌ی اول (زمانی که کاربر ساکت است).
        if (performance.now() - testStartedAt > 800) {
          setNoiseFloor((prev) => (prev === null ? rms : Math.min(prev, rms)));
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setState("active");
    } catch {
      setState("denied");
    }
  };

  const pass = () => {
    stop();
    onResult("pass");
  };

  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto max-w-sm">
        <MocaGuideImage assetId="microphone-guide" />
      </div>
      <p className="text-lg leading-8 text-slate-700">
        میکروفون شما بررسی می‌شود. وقتی فعال شد، با صدای بلند بگویید: «سلام».
      </p>
      <div className="mx-auto h-6 w-full max-w-md overflow-hidden rounded-full bg-slate-200" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={level} aria-label="سطح صدای میکروفون">
        <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} />
      </div>
      {state === "idle" && (
        <button type="button" onClick={start} className={primaryBtn}>
          شروع بررسی میکروفون
        </button>
      )}
      {state === "testing" && <p className="text-base text-slate-600">در حال گرفتن اجازه‌ی دسترسی به میکروفون…</p>}
      {state === "active" && noiseFloor !== null && noiseFloor >= 0.25 && (
        <p className="rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
          صدای محیط نسبتاً زیاد است؛ در محیط آرام‌تر کیفیت ضبط بهتر می‌شود. هشدار است و مانع ادامه نیست.
        </p>
      )}
      {state === "active" && (
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={pass} className={primaryBtn}>
            میکروفون کار می‌کند؛ ادامه
          </button>
          <button type="button" onClick={() => { stop(); onResult("skip"); }} className={secondaryBtn}>
            میکروفون در دسترس نیست؛ رد کردن
          </button>
        </div>
      )}
      {state === "denied" && (
        <div className="space-y-3">
          <p className="rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
            اجازه‌ی دسترسی به میکروفون داده نشد. می‌توانید بدون میکروفون ادامه دهید؛ این موضوع ثبت می‌شود.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={start} className={secondaryBtn}>
              تلاش دوباره
            </button>
            <button type="button" onClick={() => onResult("skip")} className={primaryBtn}>
              ادامه بدون میکروفون
            </button>
          </div>
        </div>
      )}
      <p className="text-sm text-slate-400">در این بررسی هیچ فایل صوتی ضبط یا ذخیره نمی‌شود.</p>
    </div>
  );
}

/** بررسی بلندگو: پخش یک تن نمونه با Web Audio و تأیید شنیدن توسط کاربر. */
export function MocaSpeakerCheck({ onHeard }: { onHeard: () => void }) {
  const [played, setPlayed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playTone = () => {
    setError(null);
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) throw new Error("unsupported");
      const ctx = new AudioCtor();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 880;
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.95);
      oscillator.onended = () => {
        setPlayed(true);
        void ctx.close().catch(() => undefined);
      };
    } catch {
      setError("پخش صدای نمونه در این مرورگر ممکن نیست. صدای دستگاه را بررسی کنید.");
    }
  };

  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto max-w-sm">
        <MocaGuideImage assetId="speaker-guide" />
      </div>
      <p className="text-lg leading-8 text-slate-700">
        یک صدای نمونه پخش می‌شود. اگر آن را شنیدید، دکمه‌ی «شنیدم» را بزنید.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={playTone} className={primaryBtn}>
          پخش صدای نمونه
        </button>
        <button type="button" disabled={!played} onClick={onHeard} className={secondaryBtn}>
          شنیدم؛ ادامه
        </button>
      </div>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-base text-rose-800">{error}</p>}
      {played && <p className="text-base text-emerald-700">صدای نمونه پخش شد.</p>}
    </div>
  );
}
