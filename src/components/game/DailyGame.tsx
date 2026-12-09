"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GAME_COLORS, GAME_ROUNDS, MAX_DAILY_POINTS } from "@/lib/daily-game";
import { toPersianDigits } from "@/lib/scoring";
import { startDailyGame, submitDailyGame, type DailyGameResult } from "@/server/daily-game";

type Phase = "idle" | "starting" | "showing" | "input" | "checking" | "done";

const ERROR_TEXT: Record<string, string> = {
  auth: "برای بازی روزانه ابتدا وارد حساب شوید.",
  already: "نتیجه‌ی امروز شما ثبت شده است؛ فردا دوباره سر بزنید.",
  "not-started": "بازی را از ابتدا شروع کنید.",
  "too-fast": "ثبت پاسخ خیلی سریع بود؛ لطفاً یک بار دیگر بازی کنید.",
  expired: "زمان این تلاش تمام شد؛ فردا دوباره بازی کنید.",
  failed: "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.",
};

function countdownText(iso: string) {
  const diff = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return "به‌زودی";
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(minutes)} دقیقه`;
}

export default function DailyGame({
  playedInitially,
  initialResult,
  nextResetAt,
}: {
  playedInitially: boolean;
  initialResult: DailyGameResult | null;
  nextResetAt: string;
}) {
  const [phase, setPhase] = useState<Phase>(playedInitially ? "done" : "idle");
  const [challenge, setChallenge] = useState<number[][] | null>(null);
  const [round, setRound] = useState(0);
  const [input, setInput] = useState<number[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<DailyGameResult | null>(initialResult);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(() => countdownText(nextResetAt));
  const router = useRouter();

  const runToken = useRef(0);
  const inputRef = useRef<number[]>([]);
  const answersRef = useRef<number[][]>([]);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      runToken.current += 1;
      for (const timer of timers.current) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const update = () => setCountdown(countdownText(nextResetAt));
    update();
    const id = window.setInterval(update, 30_000);
    return () => window.clearInterval(id);
  }, [nextResetAt]);

  function wait(ms: number) {
    return new Promise<void>((resolve) => {
      const id = window.setTimeout(resolve, ms);
      timers.current.push(id);
    });
  }

  async function showRound(sequence: number[], token: number) {
    setPhase("showing");
    setInput([]);
    inputRef.current = [];
    setActive(null);
    await wait(450);
    for (const color of sequence) {
      if (token !== runToken.current) return;
      setActive(color);
      await wait(650);
      if (token !== runToken.current) return;
      setActive(null);
      await wait(220);
    }
    if (token !== runToken.current) return;
    setPhase("input");
  }

  async function start() {
    setError(null);
    setFeedback(null);
    setResult(null);
    setPhase("starting");
    const token = ++runToken.current;
    const response = await startDailyGame();
    if (token !== runToken.current) return;
    if (!response.ok) {
      if (response.error === "already") {
        setError(ERROR_TEXT.already);
        setPhase("done");
      } else {
        setError(ERROR_TEXT[response.error] ?? "شروع بازی ممکن نشد.");
        setPhase("idle");
      }
      return;
    }
    if (response.challenge.length !== GAME_ROUNDS.length) {
      setError("دنباله‌ی بازی معتبر نیست؛ دوباره تلاش کنید.");
      setPhase("idle");
      return;
    }
    setChallenge(response.challenge);
    answersRef.current = [];
    setRound(0);
    void showRound(response.challenge[0], token);
  }

  async function finish(all: number[][], token: number) {
    setPhase("checking");
    const response = await submitDailyGame(all);
    if (token !== runToken.current) return;
    if (response.ok) {
      setResult(response.result);
      setFeedback(null);
      setPhase("done");
      // جدول هفتگی و امتیاز بالای صفحه در سرور رندر می‌شوند؛ با refresh به‌روز می‌شوند.
      router.refresh();
      return;
    }
    if (response.result) setResult(response.result);
    setError(ERROR_TEXT[response.error] ?? "ثبت نتیجه انجام نشد.");
    setPhase(response.result ? "done" : "idle");
  }

  async function pick(color: number) {
    if (phase !== "input" || !challenge) return;
    const expected = challenge[round];
    const next = [...inputRef.current, color];
    inputRef.current = next;
    setInput(next);
    if (next.length < expected.length) return;

    const correct = next.every((value, index) => value === expected[index]);
    const all = [...answersRef.current, next];
    answersRef.current = all;
    setPhase("checking");
    const token = ++runToken.current;

    if (correct) {
      setFeedback("✓ درست بود");
      if (round + 1 >= challenge.length) {
        await wait(650);
        if (token !== runToken.current) return;
        void finish(all, token);
      } else {
        await wait(750);
        if (token !== runToken.current) return;
        setRound(round + 1);
        void showRound(challenge[round + 1], token);
      }
    } else {
      setFeedback("✗ ترتیب اشتباه بود");
      await wait(750);
      if (token !== runToken.current) return;
      void finish(all, token);
    }
  }

  if (phase === "done") {
    const shown = result;
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold">نتیجه‌ی امروز</h2>
            <p className="mt-1 text-sm text-slate-500">هر روز فقط یک تلاش؛ فردا یک چالش تازه منتظر شماست.</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">ثبت‌شده</span>
        </div>

        {error && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-800">{error}</p>}

        {shown ? (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-brand-50 p-4 text-center">
                <p className="text-xs text-slate-500">امتیاز امروز</p>
                <p className="mt-1 text-3xl font-black text-brand-700">{toPersianDigits(shown.points)}</p>
                <p className="mt-1 text-[11px] text-slate-400">از حداکثر {toPersianDigits(MAX_DAILY_POINTS)}</p>
              </div>
              <div className="rounded-2xl bg-calm-50 p-4 text-center">
                <p className="text-xs text-slate-500">دورهای درست</p>
                <p className="mt-1 text-3xl font-black text-calm-700">{toPersianDigits(shown.correctRounds)}</p>
                <p className="mt-1 text-[11px] text-slate-400">از {toPersianDigits(GAME_ROUNDS.length)} دور</p>
              </div>
              <div className="rounded-2xl bg-amber-50 p-4 text-center">
                <p className="text-xs text-slate-500">زنجیره‌ی روزانه</p>
                <p className="mt-1 text-3xl font-black text-amber-700">{toPersianDigits(shown.streak)}</p>
                <p className="mt-1 text-[11px] text-slate-400">روز متوالی</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {GAME_ROUNDS.map((length, index) => {
                const ok = shown.perRound[index];
                const state = typeof ok === "boolean" ? (ok ? "ok" : "bad") : "unknown";
                return (
                  <span
                    key={length}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      state === "ok"
                        ? "bg-emerald-50 text-emerald-700"
                        : state === "bad"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    دور {toPersianDigits(index + 1)} ({toPersianDigits(length)} رنگ):{" "}
                    {state === "ok" ? "درست" : state === "bad" ? "اشتباه" : "—"}
                  </span>
                );
              })}
              {shown.perfect && <span className="rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">همه‌ی دورها درست</span>}
            </div>

            <p className="mt-5 rounded-2xl bg-surface p-4 text-sm leading-7 text-slate-600">
              امتیاز کل شما: <b className="text-brand-700">{toPersianDigits(shown.totalPoints)}</b> · بازی بعدی تا{" "}
              <b>{countdown}</b> دیگر.
            </p>
          </>
        ) : (
          <p className="mt-5 rounded-2xl bg-surface p-4 text-sm leading-7 text-slate-600">
            امروز بازی را انجام داده‌اید. بازی بعدی تا <b>{countdown}</b> دیگر.
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">چالش حافظه‌ی امروز</h2>
          <p className="mt-1 text-sm leading-7 text-slate-500">
            دنباله‌ی رنگ‌ها را به خاطر بسپارید و همان ترتیب را تکرار کنید. سه دور با طول ۳، ۴ و ۵ رنگ.
          </p>
        </div>
        <div className="rounded-2xl bg-surface px-4 py-3 text-center">
          <p className="text-[11px] text-slate-500">دور</p>
          <p className="mt-0.5 text-lg font-extrabold text-brand-700">
            {toPersianDigits(Math.min(round + 1, GAME_ROUNDS.length))} از {toPersianDigits(GAME_ROUNDS.length)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        {GAME_ROUNDS.map((length, index) => (
          <span
            key={length}
            className={`h-2 flex-1 rounded-full ${
              index < round ? "bg-emerald-400" : index === round && phase !== "idle" ? "bg-brand-400" : "bg-slate-200"
            }`}
            aria-hidden="true"
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3" aria-label="دکمه‌های رنگ">
        {GAME_COLORS.map((color) => {
          const isActive = active === color.id;
          const clickable = phase === "input";
          return (
            <button
              key={color.id}
              type="button"
              aria-label={color.label}
              aria-disabled={!clickable}
              disabled={!clickable}
              onClick={() => void pick(color.id)}
              className={`h-24 rounded-2xl text-sm font-bold text-white transition sm:h-28 ${
                isActive ? color.activeClass : color.buttonClass
              } ${clickable ? "cursor-pointer" : "cursor-not-allowed opacity-80"}`}
            >
              {isActive ? "●" : color.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 min-h-16 rounded-2xl bg-surface p-4" aria-live="polite">
        {phase === "idle" && (
          <p className="text-sm leading-7 text-slate-500">
            با زدن دکمه‌ی شروع، دنباله‌ها نمایش داده می‌شوند. هر روز فقط یک تلاش دارید.
          </p>
        )}
        {phase === "starting" && <p className="text-sm text-slate-500">در حال آماده‌سازی چالش…</p>}
        {phase === "showing" && <p className="text-sm font-bold text-brand-700">به رنگ‌ها دقت کنید…</p>}
        {phase === "input" && (
          <p className="text-sm text-slate-600">
            نوبت شماست: {toPersianDigits(input.length)} از {toPersianDigits(challenge?.[round]?.length ?? 0)} رنگ را وارد کردید.
          </p>
        )}
        {phase === "checking" && <p className="text-sm text-slate-500">در حال بررسی…</p>}
        {feedback && <p className={`mt-1 text-sm font-bold ${feedback.startsWith("✓") ? "text-emerald-700" : "text-rose-700"}`}>{feedback}</p>}
      </div>

      {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs leading-6 text-rose-700">{error}</p>}

      {phase === "idle" && (
        <button
          type="button"
          onClick={() => void start()}
          className="mt-4 w-full rounded-2xl bg-brand-600 px-5 py-3 font-bold text-white transition hover:bg-brand-700"
        >
          شروع بازی امروز
        </button>
      )}
      {phase === "starting" && (
        <button
          type="button"
          disabled
          className="mt-4 w-full rounded-2xl bg-slate-300 px-5 py-3 font-bold text-white"
        >
          در حال شروع…
        </button>
      )}

      <p className="mt-4 text-[11px] leading-6 text-slate-400">
        امتیاز این بازی برای سرگرمی و تمرین حافظه است و جایگزین ارزیابی بالینی نیست. حداکثر امتیاز روزانه{" "}
        {toPersianDigits(MAX_DAILY_POINTS)} است.
      </p>
    </section>
  );
}
