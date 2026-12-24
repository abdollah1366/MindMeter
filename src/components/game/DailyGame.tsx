"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  comboMultiplier,
  CONTINUE_TOKEN_COST,
  GAME_COLORS,
  QUESTION_CATEGORY_LABEL,
  STATIONS_PER_STAGE,
  TOKEN_PACKS,
  type PublicStation,
} from "@/lib/daily-game";
import { toPersianDigits } from "@/lib/scoring";
import { formatToman } from "@/lib/tehran-time";
import {
  buyGameTokens,
  continueWithToken,
  endDailyGame,
  startDailyGame,
  submitStation,
  type DailyGameSummary,
} from "@/server/daily-game";

type Phase = "idle" | "playing" | "gameover" | "done";

export type DailyGameInitial = {
  played: boolean;
  awaitingContinue: boolean;
  tokens: number;
  creditBalance: number;
  todayPoints: number;
  currentStage: number;
  finishedStage: number;
  hearts: number;
  tokensEarned: number;
  tokensSpent: number;
  streak: number;
  totalPoints: number;
};

function countdownText(iso: string) {
  const diff = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return "به‌زودی";
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(minutes)} دقیقه`;
}

export default function DailyGame({
  initial,
  nextResetAt,
}: {
  initial: DailyGameInitial;
  nextResetAt: string;
}) {
  const [phase, setPhase] = useState<Phase>(initial.played ? "done" : initial.awaitingContinue ? "gameover" : "idle");
  const [stations, setStations] = useState<PublicStation[] | null>(null);
  const [stationIndex, setStationIndex] = useState(0);
  const [stage, setStage] = useState(initial.currentStage);
  const [stageVersion, setStageVersion] = useState(0);
  const [hearts, setHearts] = useState(initial.hearts);
  const [combo, setCombo] = useState(0);
  const [tokens, setTokens] = useState(initial.tokens);
  const [todayPoints, setTodayPoints] = useState(initial.todayPoints);
  const [feedback, setFeedback] = useState<{ correct: boolean; points: number; correctAnswer?: number; chosen?: number } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<DailyGameSummary | null>(null);
  const [activeColor, setActiveColor] = useState<number | null>(null);
  const [colorPicks, setColorPicks] = useState<number[]>([]);
  const [countdown, setCountdown] = useState(() => countdownText(nextResetAt));

  const router = useRouter();
  const runToken = useRef(0);
  const timers = useRef<number[]>([]);

  const station: PublicStation | null = stations ? stations[stationIndex] ?? null : null;
  const colorShowing = station?.type === "color" && activeColor !== null;
  const colorInputActive = station?.type === "color" && !feedback && phase === "playing";

  useEffect(() => {
    return () => {
      runToken.current += 1;
      for (const t of timers.current) window.clearTimeout(t);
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

  async function showColorSequence(seq: number[], token: number, stageNum: number) {
    const onMs = Math.max(360, 640 - stageNum * 35);
    setActiveColor(-1);
    await wait(420);
    for (const c of seq) {
      if (token !== runToken.current) return;
      setActiveColor(c);
      await wait(onMs);
      if (token !== runToken.current) return;
      setActiveColor(null);
      await wait(180);
    }
    if (token !== runToken.current) return;
    setActiveColor(null);
    setColorPicks([]);
  }

  function maybeShowColor(st: PublicStation | null, idx: number, list: PublicStation[] | null, token: number, stageNum: number) {
    const cur = st ?? (list ? list[idx] ?? null : null);
    if (cur?.type === "color") void showColorSequence(cur.sequence, token, stageNum);
    else setActiveColor(null);
  }

  async function start() {
    setError(null);
    setFeedback(null);
    setBanner(null);
    setBusy(true);
    const token = ++runToken.current;
    const res = await startDailyGame();
    if (token !== runToken.current) return;
    setBusy(false);
    if (!res.ok) {
      if (res.error === "already") {
        setPhase("done");
        router.refresh();
      } else if (res.error === "auth") {
        setError("برای بازی روزانه ابتدا وارد حساب شوید.");
      } else {
        setError("شروع بازی ممکن نشد؛ دوباره تلاش کنید.");
      }
      return;
    }
    setStations(res.stations);
    setStationIndex(res.stationIndex);
    setStage(res.stage);
    setStageVersion(res.stageVersion);
    setHearts(res.hearts);
    setCombo(res.combo);
    setTokens(res.tokens);
    if (res.awaitingContinue) {
      setPhase("gameover");
      return;
    }
    setPhase("playing");
    maybeShowColor(res.stations[res.stationIndex] ?? null, res.stationIndex, res.stations, token, res.stage);
  }

  async function answerCurrent(answer: number | number[]) {
    if (busy || phase !== "playing" || !station) return;
    setBusy(true);
    setError(null);
    const token = ++runToken.current;
    const chosen = typeof answer === "number" ? answer : undefined;
    const res = await submitStation(answer, stageVersion);
    if (token !== runToken.current) return;
    setBusy(false);
    if (!res.ok) {
      if (res.error === "stale" || res.error === "not-started") {
        setError("مرحله تغییر کرده است؛ بازی را از ابتدا بارگذاری می‌کنیم.");
        void start();
      } else if (res.error === "gameover" || res.error === "already") {
        setPhase(res.error === "gameover" ? "gameover" : "done");
        router.refresh();
      } else if (res.error === "too-fast") {
        setError("کمی صبر کنید و دوباره پاسخ دهید.");
        if (station.type === "color") maybeShowColor(station, stationIndex, stations, token, stage);
      } else {
        setError("ثبت پاسخ انجام نشد؛ دوباره تلاش کنید.");
      }
      return;
    }

    const o = res.outcome;
    setTokens(res.tokens);
    setTodayPoints(res.todayPoints);
    setHearts(o.hearts);
    setCombo(o.combo);
    setFeedback({ correct: o.correct, points: o.points, correctAnswer: o.correctAnswer, chosen });
    await wait(o.correct ? 800 : 1100);
    if (token !== runToken.current) return;
    setFeedback(null);

    if (o.gameOver) {
      setPhase("gameover");
      return;
    }
    if (o.stageCleared && o.stations) {
      setBanner(
        o.perfectStage
          ? `مرحله ${toPersianDigits(o.stage - 1)} بی‌نقص پاک شد! +${toPersianDigits(o.rewardTokens)} ژتون جایزه`
          : `مرحله ${toPersianDigits(o.stage - 1)} پاک شد! +${toPersianDigits(o.rewardTokens)} ژتون جایزه`,
      );
      setStations(o.stations);
      setStationIndex(0);
      setStage(o.stage);
      if (o.stageVersion) setStageVersion(o.stageVersion);
      await wait(1500);
      if (token !== runToken.current) return;
      setBanner(null);
      maybeShowColor(o.stations[0] ?? null, 0, o.stations, token, o.stage);
      return;
    }
    const nextIdx = stationIndex + 1;
    setStationIndex(nextIdx);
    maybeShowColor(null, nextIdx, stations, token, stage);
  }

  async function continueFlow() {
    setBusy(true);
    setError(null);
    const token = ++runToken.current;
    const res = await continueWithToken();
    if (token !== runToken.current) return;
    setBusy(false);
    if (!res.ok) {
      if (res.error === "no-tokens") setError("ژتون کافی ندارید؛ از بسته‌های زیر بخرید یا بازی امروز را پایان دهید.");
      else if (res.error === "already") { setPhase("done"); router.refresh(); }
      else setError("ادامه ممکن نشد؛ دوباره تلاش کنید.");
      return;
    }
    setStations(res.stations);
    setStationIndex(0);
    setStage(res.stage);
    setStageVersion(res.stageVersion);
    setHearts(res.hearts);
    setCombo(0);
    setTokens(res.tokens);
    setFeedback(null);
    setPhase("playing");
    maybeShowColor(res.stations[0] ?? null, 0, res.stations, token, res.stage);
  }

  async function endFlow() {
    setBusy(true);
    const token = ++runToken.current;
    const res = await endDailyGame();
    if (token !== runToken.current) return;
    setBusy(false);
    if (res.ok) {
      setSummary(res.summary);
      setTokens(res.summary.tokens);
      setTodayPoints(res.summary.points);
      setPhase("done");
      router.refresh();
    } else {
      setError("پایان بازی ثبت نشد؛ دوباره تلاش کنید.");
    }
  }

  const mult = comboMultiplier(combo);
  const doneSummary: DailyGameSummary | null =
    summary ??
    (phase === "done"
      ? {
          points: initial.todayPoints,
          streak: initial.streak,
          totalPoints: initial.totalPoints,
          stagesCleared: initial.finishedStage,
          tokensEarned: initial.tokensEarned,
          tokensSpent: initial.tokensSpent,
          tokens,
        }
      : null);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8" aria-label="بازی روزانه">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">چالش مرحله‌ای امروز</h2>
          <p className="mt-1 text-sm leading-7 text-slate-500">
            در هر مرحله به سؤال‌های روان‌شناسی، فیلم و اطلاعات عمومی پاسخ بده و دنباله‌ی رنگی را تکرار کن.
            پاسخ درست متوالی کمبو و امتیاز بیشتر می‌سازد؛ هر اشتباه یک قلب کم می‌کند.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-center">
          <div className="rounded-2xl bg-surface px-4 py-2">
            <p className="text-[11px] text-slate-500">مرحله</p>
            <p className="text-lg font-extrabold text-brand-700">{toPersianDigits(stage)}</p>
          </div>
          <div className="rounded-2xl bg-surface px-4 py-2">
            <p className="text-[11px] text-slate-500">قلب</p>
            <p className="text-lg font-extrabold text-rose-600">{"♥".repeat(Math.max(0, hearts)) || "—"}</p>
          </div>
          <div className="rounded-2xl bg-amber-50 px-4 py-2">
            <p className="text-[11px] text-amber-700">ژتون</p>
            <p className="text-lg font-extrabold text-amber-800">{toPersianDigits(tokens)}</p>
          </div>
          <div className="rounded-2xl bg-surface px-4 py-2">
            <p className="text-[11px] text-slate-500">امتیاز امروز</p>
            <p className="text-lg font-extrabold text-calm-700">{toPersianDigits(todayPoints)}</p>
          </div>
        </div>
      </div>

      {phase !== "done" && (
        <div className="mt-4 flex h-2 gap-1" aria-hidden="true">
          {Array.from({ length: STATIONS_PER_STAGE }, (_, i) => (
            <span key={i} className={`flex-1 rounded-full ${stations && i < stationIndex ? "bg-emerald-400" : i === stationIndex && phase === "playing" ? "bg-brand-400" : "bg-slate-200"}`} />
          ))}
        </div>
      )}

      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-xs leading-6 text-rose-700">{error}</p>}
      {banner && <p className="mt-4 rounded-2xl bg-emerald-50 p-4 text-center text-sm font-extrabold text-emerald-700">{banner}</p>}

      {phase === "idle" && (
        <div className="mt-5">
          <p className="rounded-2xl bg-surface p-4 text-sm leading-7 text-slate-600">
            امروز {toPersianDigits(initial.finishedStage)} مرحله را پاک کرده‌اید. با شروع بازی، مرحله‌ها یکی پس از دیگری می‌آیند؛
            هر مرحله ۵ ایستگاه دارد. اگر قلب‌هایتان تمام شود، با یک ژتون می‌توانید همان مرحله را از نو ادامه دهید.
          </p>
          <button type="button" disabled={busy} onClick={() => void start()} className="mt-4 w-full rounded-2xl bg-brand-600 px-5 py-3 font-bold text-white transition hover:bg-brand-700 disabled:opacity-60">
            {busy ? "در حال شروع…" : "شروع بازی امروز"}
          </button>
        </div>
      )}

      {phase === "playing" && station && (
        <div className="mt-5">
          {station.type === "quiz" ? (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold text-brand-700">
                  {QUESTION_CATEGORY_LABEL[station.category]} · سطح {toPersianDigits(station.level)}
                </span>
                {combo > 0 && <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-700">کمبو ×{toPersianDigits(mult)}</span>}
                <span className="text-[11px] text-slate-400">ایستگاه {toPersianDigits(stationIndex + 1)} از {toPersianDigits(STATIONS_PER_STAGE)}</span>
              </div>
              <p className="mt-3 text-base font-extrabold leading-8 text-slate-800">{station.q}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {station.options.map((opt, i) => {
                  const isChosen = feedback?.chosen === i;
                  const isCorrect = feedback && feedback.correctAnswer === i;
                  const cls = feedback && isCorrect
                    ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                    : feedback && isChosen && !feedback.correct
                      ? "border-rose-400 bg-rose-50 text-rose-800"
                      : "border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50";
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={busy || Boolean(feedback)}
                      onClick={() => void answerCurrent(i)}
                      className={`rounded-2xl border px-4 py-3 text-right text-sm leading-6 transition ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">حافظه‌ی رنگی</span>
                {combo > 0 && <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-700">کمبو ×{toPersianDigits(mult)}</span>}
                <span className="text-[11px] text-slate-400">
                  {colorShowing ? "دنباله را به خاطر بسپارید…" : `دنباله را تکرار کنید: ${toPersianDigits(colorPicks.length)} از ${toPersianDigits(station.sequence.length)}`}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="دکمه‌های رنگ">
                {GAME_COLORS.map((color) => {
                  const isActive = activeColor === color.id;
                  const picked = colorPicks.filter((c) => c === color.id).length;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      disabled={busy || Boolean(feedback) || colorShowing || activeColor === -1}
                      onClick={() => {
                        if (busy || feedback || activeColor !== null) return;
                        const next = [...colorPicks, color.id];
                        setColorPicks(next);
                        if (next.length >= station.sequence.length) void answerCurrent(next);
                      }}
                      className={`h-20 rounded-2xl text-sm font-bold text-white transition sm:h-24 ${isActive ? color.activeClass : color.buttonClass} ${colorInputActive ? "cursor-pointer" : "cursor-not-allowed opacity-80"}`}
                    >
                      {isActive ? "●" : color.label}
                      {picked > 0 && <span className="ms-1 text-xs opacity-80">×{toPersianDigits(picked)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {feedback && (
            <p className={`mt-4 rounded-2xl p-4 text-sm font-bold ${feedback.correct ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
              {feedback.correct
                ? `✓ درست! +${toPersianDigits(feedback.points)} امتیاز`
                : "✗ اشتباه بود؛ یک قلب کم شد."}
            </p>
          )}

          <div className="mt-4 text-left">
            <button type="button" disabled={busy} onClick={() => void endFlow()} className="text-xs font-bold text-slate-500 hover:underline disabled:opacity-60">
              پایان بازی امروز
            </button>
          </div>
        </div>
      )}

      {phase === "gameover" && (
        <div className="mt-5 rounded-3xl border border-rose-200 bg-rose-50/60 p-5 text-center">
          <p className="text-4xl" aria-hidden="true">♥</p>
          <h3 className="mt-2 text-lg font-extrabold text-rose-800">قلب‌هایتان تمام شد!</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-rose-700">
            امتیاز امروزتان ({toPersianDigits(todayPoints)}) حفظ می‌شود. می‌توانید با خرج {toPersianDigits(CONTINUE_TOKEN_COST)} ژتون، همین مرحله را از نو شروع کنید؛ یا بازی امروز را پایان دهید.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={busy || tokens < CONTINUE_TOKEN_COST}
              onClick={() => void continueFlow()}
              className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              ادامه با {toPersianDigits(CONTINUE_TOKEN_COST)} ژتون (موجودی: {toPersianDigits(tokens)})
            </button>
            <button type="button" disabled={busy} onClick={() => void endFlow()} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60">
              پایان بازی امروز
            </button>
          </div>
          {tokens < CONTINUE_TOKEN_COST && <p className="mt-2 text-xs text-rose-600">ژتون کافی ندارید؛ از بسته‌های زیر بخرید.</p>}
        </div>
      )}

      {phase === "done" && doneSummary && (
        <div className="mt-5">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-brand-50 p-4 text-center">
              <p className="text-xs text-slate-500">امتیاز امروز</p>
              <p className="mt-1 text-3xl font-black text-brand-700">{toPersianDigits(doneSummary.points)}</p>
            </div>
            <div className="rounded-2xl bg-calm-50 p-4 text-center">
              <p className="text-xs text-slate-500">مرحله‌های پاک‌شده</p>
              <p className="mt-1 text-3xl font-black text-calm-700">{toPersianDigits(doneSummary.stagesCleared)}</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-4 text-center">
              <p className="text-xs text-slate-500">زنجیره‌ی روزانه</p>
              <p className="mt-1 text-3xl font-black text-amber-700">{toPersianDigits(doneSummary.streak)}</p>
              <p className="mt-1 text-[11px] text-slate-400">روز متوالی</p>
            </div>
            <div className="rounded-2xl bg-surface p-4 text-center">
              <p className="text-xs text-slate-500">ژتون</p>
              <p className="mt-1 text-3xl font-black text-slate-700">{toPersianDigits(doneSummary.tokens)}</p>
              <p className="mt-1 text-[11px] text-slate-400">+{toPersianDigits(doneSummary.tokensEarned)} امروز · −{toPersianDigits(doneSummary.tokensSpent)}</p>
            </div>
          </div>
          <p className="mt-4 rounded-2xl bg-surface p-4 text-sm leading-7 text-slate-600">
            امتیاز کل شما: <b className="text-brand-700">{toPersianDigits(doneSummary.totalPoints)}</b> · بازی بعدی تا <b>{countdown}</b> دیگر.
            فردا هم سر بزنید تا زنجیره‌تان نشکند و هدیه‌ی روزانه‌ی ژتون بگیرید.
          </p>
        </div>
      )}

      <section className="mt-6 rounded-3xl border border-amber-200 bg-amber-50/60 p-5" aria-label="خرید ژتون">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-amber-900">فروشگاه ژتون بازی</h3>
          <p className="text-xs text-amber-800">
            موجودی ژتون: <b>{toPersianDigits(tokens)}</b> · اعتبار حساب: <b>{formatToman(initial.creditBalance)}</b>
          </p>
        </div>
        <p className="mt-1 text-[11px] leading-6 text-amber-800/80">
          ژتون برای ادامه‌ی بازی پس از تمام‌شدن قلب‌هاست. با پاک‌کردن هر مرحله و هدیه‌ی روزانه هم ژتون می‌گیرید؛ اگر ژتونی نماند، می‌توانید بسته بخرید (از اعتبار حساب یا پرداخت آنلاین/کارت).
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {TOKEN_PACKS.map((pack) => (
            <form key={pack.id} action={buyGameTokens} className="rounded-2xl border border-amber-200 bg-white p-3 text-center">
              <input type="hidden" name="packId" value={pack.id} />
              <p className="text-lg font-black text-amber-800">{toPersianDigits(pack.tokens)} ژتون</p>
              <p className="text-xs text-slate-500">{formatToman(pack.price)}</p>
              <button className="mt-2 w-full rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700">
                خرید
              </button>
            </form>
          ))}
        </div>
      </section>
    </section>
  );
}
