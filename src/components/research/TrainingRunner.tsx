"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toPersianDigits } from "@/lib/scoring";
import {
  STROOP_COLORS,
  TRAINING_EXERCISES,
  TRAINING_PROMOTE_ACCURACY,
  makeDigitSequence,
  makeGoNoGoTrials,
  makeLettersStream,
  makeNBackStimuli,
  makeStroopTrials,
  makeSwitchTrials,
  type TrainingExerciseKey,
  type TrainingExerciseMetrics,
  type TrainingMetrics,
} from "@/lib/research-training";
import { completeTrainingSession } from "@/server/research";

const BLOCK_TITLES = ["بلوک ۱ ـ توجه", "بلوک ۲ ـ حافظه کاری", "بلوک ۳ ـ کنترل اجرایی"] as const;

function accuracyOf(correct: number, trials: number) {
  return trials ? correct / trials : 0;
}

function meanOf(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

const bigBtn =
  "rounded-2xl px-6 py-4 text-lg font-bold text-white shadow-sm transition disabled:opacity-40";
const ghostBtn =
  "rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50";

/* ---------------- تمرین ۱: توجه پایدار (CPT) ---------------- */

function SustainedAttention({ seed, onDone }: { seed: string; onDone: (m: TrainingExerciseMetrics) => void }) {
  const [round, setRound] = useState(1);
  const [index, setIndex] = useState(0);
  const [showLetter, setShowLetter] = useState<string | null>(null);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const trialsRef = useRef<{ isTarget: boolean; responded: boolean }[]>([]);
  const rtsRef = useRef<number[]>([]);
  const respondedRef = useRef(false);
  const stimulusAtRef = useRef(0);
  const doneRef = useRef(false);

  const stream = round === 1 ? makeLettersStream(36, `${seed}-att1`) : makeLettersStream(36, `${seed}-att2`);
  const windowMs = round === 1 ? 950 : 700;
  const current = stream[index];

  const advance = useCallback(() => {
    if (doneRef.current) return;
    const trial = stream[index];
    if (!trial) return;
    trialsRef.current.push({ isTarget: trial.isTarget, responded: respondedRef.current });
    respondedRef.current = false;
    setShowLetter(null);
    if (index + 1 < stream.length) {
      setIndex(index + 1);
      return;
    }
    const correct = trialsRef.current.filter((t) => t.isTarget === t.responded).length;
    const acc = accuracyOf(correct, trialsRef.current.length);
    if (round === 1 && acc >= TRAINING_PROMOTE_ACCURACY) {
      setRound(2);
      setIndex(0);
      trialsRef.current = [];
      rtsRef.current = [];
      return;
    }
    doneRef.current = true;
    onDone({
      trials: trialsRef.current.length,
      correct,
      accuracy: Math.round(accuracyOf(correct, trialsRef.current.length) * 10000) / 10000,
      meanRtMs: meanOf(rtsRef.current),
      levelReached: round,
    });
  }, [index, onDone, round, stream]);

  useEffect(() => {
    if (!current || doneRef.current) return;
    setShowLetter(current.letter);
    stimulusAtRef.current = performance.now();
    const timer = window.setTimeout(advance, windowMs);
    return () => window.clearTimeout(timer);
  }, [advance, current, windowMs]);

  const respond = () => {
    if (respondedRef.current || !current) return;
    respondedRef.current = true;
    rtsRef.current.push(Math.round(performance.now() - stimulusAtRef.current));
    setFlash(current.isTarget ? "ok" : "bad");
    window.setTimeout(() => setFlash(null), 250);
  };

  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-500">
        کوشش {toPersianDigits(Math.min(index + 1, stream.length))} از {toPersianDigits(stream.length)} ـ مرحله {toPersianDigits(round)}
      </p>
      <div className="flex h-48 items-center justify-center rounded-2xl bg-slate-950 text-white">
        <span className="font-mono text-8xl" aria-live="polite">
          {showLetter ?? " "}
        </span>
      </div>
      <button
        type="button"
        onPointerDown={respond}
        className={`${bigBtn} ${flash === "ok" ? "bg-emerald-600" : flash === "bad" ? "bg-rose-600" : "bg-brand-600 hover:bg-brand-700"}`}
      >
        هدف!
      </button>
      <p className="text-xs text-slate-500">فقط برای حرف X کلیک کنید؛ برای بقیه‌ی حروف چیزی نزنید.</p>
    </div>
  );
}

/* ---------------- تمرین ۲: توجه انتخابی (استروپ) ---------------- */

function Stroop({ seed, onDone }: { seed: string; onDone: (m: TrainingExerciseMetrics) => void }) {
  const [round, setRound] = useState(1);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<"ok" | "bad" | null>(null);
  const correctRef = useRef(0);
  const rtsRef = useRef<number[]>([]);
  const stimulusAtRef = useRef(0);
  const lockedRef = useRef(false);
  const doneRef = useRef(false);

  const trials = round === 1 ? makeStroopTrials(24, `${seed}-st1`, 0.5) : makeStroopTrials(24, `${seed}-st2`, 0.8);
  const current = trials[index];

  useEffect(() => {
    stimulusAtRef.current = performance.now();
    lockedRef.current = false;
  }, [index, round]);

  const answer = (key: string) => {
    if (!current || lockedRef.current || doneRef.current) return;
    lockedRef.current = true;
    const ok = key === current.ink.key;
    if (ok) {
      correctRef.current++;
      rtsRef.current.push(Math.round(performance.now() - stimulusAtRef.current));
    }
    setFeedback(ok ? "ok" : "bad");
    window.setTimeout(() => {
      setFeedback(null);
      if (index + 1 < trials.length) {
        setIndex(index + 1);
        return;
      }
      const acc = accuracyOf(correctRef.current, trials.length);
      if (round === 1 && acc >= TRAINING_PROMOTE_ACCURACY) {
        setRound(2);
        setIndex(0);
        correctRef.current = 0;
        rtsRef.current = [];
        return;
      }
      doneRef.current = true;
      onDone({
        trials: trials.length,
        correct: correctRef.current,
        accuracy: Math.round(acc * 10000) / 10000,
        meanRtMs: meanOf(rtsRef.current),
        levelReached: round,
      });
    }, 300);
  };

  if (!current) return null;
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-500">
        کوشش {toPersianDigits(index + 1)} از {toPersianDigits(trials.length)} ـ مرحله {toPersianDigits(round)}
      </p>
      <div className="flex h-48 items-center justify-center rounded-2xl bg-slate-950">
        <span className="text-6xl font-extrabold" style={{ color: current.ink.hex }} aria-live="polite">
          {current.word.label}
        </span>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {STROOP_COLORS.map((color) => (
          <button
            key={color.key}
            type="button"
            onClick={() => answer(color.key)}
            style={{ backgroundColor: color.hex }}
            className={`${bigBtn} min-w-28`}
          >
            {color.label}
          </button>
        ))}
      </div>
      {feedback && <p className={`font-bold ${feedback === "ok" ? "text-emerald-600" : "text-rose-600"}`}>{feedback === "ok" ? "درست" : "اشتباه"}</p>}
      <p className="text-xs text-slate-500">رنگِ نوشته مهم است، نه معنای کلمه.</p>
    </div>
  );
}

/* ---------------- تمرین ۳: n-back دیداری‌ـ‌فضایی ---------------- */

function WMNBack({ seed, onDone }: { seed: string; onDone: (m: TrainingExerciseMetrics) => void }) {
  const [round, setRound] = useState(1);
  const [index, setIndex] = useState(0);
  const [asking, setAsking] = useState(false);
  const [feedback, setFeedback] = useState<"ok" | "bad" | null>(null);
  const correctRef = useRef(0);
  const askedRef = useRef(0);
  const rtsRef = useRef<number[]>([]);
  const askAtRef = useRef(0);
  const doneRef = useRef(false);

  const n = round;
  const trials = makeNBackStimuli(n, 22, `${seed}-nb${n}`);
  const current = trials[index];
  const needsAsk = index >= n;

  const finish = useCallback(
    (correctTotal: number, askedTotal: number) => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone({
        trials: askedTotal,
        correct: correctTotal,
        accuracy: Math.round(accuracyOf(correctTotal, askedTotal) * 10000) / 10000,
        meanRtMs: meanOf(rtsRef.current),
        levelReached: round,
      });
    },
    [onDone, round],
  );

  const next = useCallback(
    (wasCorrect: boolean | null) => {
      if (wasCorrect !== null && needsAsk) {
        askedRef.current++;
        if (wasCorrect) {
          correctRef.current++;
          rtsRef.current.push(Math.round(performance.now() - askAtRef.current));
        }
      }
      setFeedback(null);
      setAsking(false);
      if (index + 1 < trials.length) {
        setIndex(index + 1);
        return;
      }
      const acc = accuracyOf(correctRef.current, askedRef.current);
      if (round === 1 && acc >= TRAINING_PROMOTE_ACCURACY) {
        setRound(2);
        setIndex(0);
        correctRef.current = 0;
        askedRef.current = 0;
        rtsRef.current = [];
        return;
      }
      finish(correctRef.current, askedRef.current);
    },
    [finish, index, needsAsk, round, trials.length],
  );

  useEffect(() => {
    if (!current || doneRef.current) return;
    if (needsAsk) {
      const showTimer = window.setTimeout(() => {
        setAsking(true);
        askAtRef.current = performance.now();
      }, 1100);
      const missTimer = window.setTimeout(() => {
        if (!doneRef.current) {
          setFeedback("bad");
          window.setTimeout(() => next(false), 350);
        }
      }, 4200);
      return () => {
        window.clearTimeout(showTimer);
        window.clearTimeout(missTimer);
      };
    }
    const timer = window.setTimeout(() => next(null), 1100);
    return () => window.clearTimeout(timer);
  }, [current, needsAsk, next]);

  const answer = (saysMatch: boolean) => {
    if (!asking || !current) return;
    const ok = saysMatch === current.isMatch;
    setFeedback(ok ? "ok" : "bad");
    window.setTimeout(() => next(ok), 400);
  };

  if (!current) return null;
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-500">
        مرحله n={toPersianDigits(n)} ـ کوشش {toPersianDigits(index + 1)} از {toPersianDigits(trials.length)}
      </p>
      <div className="mx-auto grid w-56 grid-cols-3 gap-2" dir="ltr">
        {Array.from({ length: 9 }, (_, cell) => (
          <div
            key={cell}
            className={`aspect-square rounded-xl ${cell === current.cell ? "bg-brand-500" : "bg-slate-200"}`}
          />
        ))}
      </div>
      {asking ? (
        <div className="space-y-2">
          <p className="font-bold">آیا این خانه با {toPersianDigits(n)} خانه‌ی قبل یکی است؟</p>
          <div className="flex justify-center gap-3">
            <button type="button" onClick={() => answer(true)} className={`${bigBtn} bg-emerald-600`}>
              بله
            </button>
            <button type="button" onClick={() => answer(false)} className={`${bigBtn} bg-rose-600`}>
              خیر
            </button>
          </div>
        </div>
      ) : (
        <p className="h-8 text-sm text-slate-400">به جای روشن‌شدن دقت کنید…</p>
      )}
      {feedback && <p className={`font-bold ${feedback === "ok" ? "text-emerald-600" : "text-rose-600"}`}>{feedback === "ok" ? "درست" : "اشتباه"}</p>}
    </div>
  );
}

/* ---------------- تمرین ۴: فراخنای ارقام معکوس ---------------- */

function DigitSpan({ seed, onDone }: { seed: string; onDone: (m: TrainingExerciseMetrics) => void }) {
  const [length, setLength] = useState(3);
  const [roundNo, setRoundNo] = useState(1);
  const [phase, setPhase] = useState<"show" | "recall" | "feedback">("show");
  const [shownIndex, setShownIndex] = useState(0);
  const [entered, setEntered] = useState<number[]>([]);
  const [lastOk, setLastOk] = useState<boolean | null>(null);
  const correctRef = useRef(0);
  const streakRef = useRef(0);
  const wrongStreakRef = useRef(0);
  const doneRef = useRef(false);

  const sequence = makeDigitSequence(length, `${seed}-ds-${roundNo}-${length}`);

  useEffect(() => {
    if (phase !== "show" || doneRef.current) return;
    if (shownIndex < sequence.length) {
      const timer = window.setTimeout(() => setShownIndex((value) => value + 1), 750);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setPhase("recall");
      setEntered([]);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [phase, sequence, shownIndex]);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone({
      trials: roundNo,
      correct: correctRef.current,
      accuracy: Math.round(accuracyOf(correctRef.current, roundNo) * 10000) / 10000,
      meanRtMs: null,
      levelReached: length,
    });
  };

  const confirm = () => {
    if (phase !== "recall") return;
    const expected = [...sequence].reverse();
    const ok = entered.length === expected.length && entered.every((digit, i) => digit === expected[i]);
    setLastOk(ok);
    setPhase("feedback");
    if (ok) {
      correctRef.current++;
      streakRef.current++;
      wrongStreakRef.current = 0;
    } else {
      wrongStreakRef.current++;
      streakRef.current = 0;
    }
    window.setTimeout(() => {
      setLastOk(null);
      if (roundNo >= 10) {
        finish();
        return;
      }
      let nextLength = length;
      if (streakRef.current >= 2 && length < 8) {
        nextLength = length + 1;
        streakRef.current = 0;
      } else if (wrongStreakRef.current >= 2 && length > 2) {
        nextLength = length - 1;
        wrongStreakRef.current = 0;
      }
      setLength(nextLength);
      setRoundNo(roundNo + 1);
      setShownIndex(0);
      setPhase("show");
    }, 1200);
  };

  const shown = sequence.slice(0, shownIndex);
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-500">
        دور {toPersianDigits(roundNo)} ـ طول رشته: {toPersianDigits(length)} رقم
      </p>
      <span data-digit-sequence={sequence.join("")} className="hidden" />
      <div className="flex h-36 items-center justify-center rounded-2xl bg-slate-950 text-white" dir="ltr">
        <span className="font-mono text-6xl tracking-widest" aria-live="polite">
          {phase === "show" ? (shown.length ? String(shown[shown.length - 1]) : " ") : phase === "recall" ? "؟" : [...sequence].reverse().join("")}
        </span>
      </div>
      {phase === "show" && <p className="text-sm text-slate-500">ارقام را به خاطر بسپارید…</p>}
      {phase === "recall" && (
        <div className="space-y-3">
          <p className="font-bold">ارقام را به ترتیب معکوس وارد کنید:</p>
          <p className="min-h-8 font-mono text-3xl tracking-widest" dir="ltr">
            {entered.map((d) => toPersianDigits(d)).join(" ")}
          </p>
          <div className="mx-auto grid max-w-xs grid-cols-4 gap-2" dir="ltr">
            {[2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
              <button
                key={digit}
                type="button"
                data-digit={digit}
                onClick={() => setEntered((value) => (value.length < sequence.length ? [...value, digit] : value))}
                className="rounded-xl bg-slate-100 py-3 font-mono text-xl font-bold hover:bg-slate-200"
              >
                {toPersianDigits(digit)}
              </button>
            ))}
          </div>
          <div className="flex justify-center gap-2">
            <button type="button" onClick={() => setEntered((value) => value.slice(0, -1))} className={ghostBtn}>
              پاک کردن
            </button>
            <button type="button" onClick={confirm} disabled={entered.length !== sequence.length} className={`${bigBtn} bg-brand-600 disabled:opacity-40`}>
              تأیید
            </button>
          </div>
        </div>
      )}
      {phase === "feedback" && (
        <p className={`font-bold ${lastOk ? "text-emerald-600" : "text-rose-600"}`}>
          {lastOk ? "درست!" : `اشتباه — ترتیب درست: ${[...sequence].reverse().map((d) => toPersianDigits(d)).join(" ")}`}
        </p>
      )}
    </div>
  );
}

/* ---------------- تمرین ۵: برو/نرو ---------------- */

function GoNoGo({ seed, onDone }: { seed: string; onDone: (m: TrainingExerciseMetrics) => void }) {
  const [round, setRound] = useState(1);
  const [index, setIndex] = useState(0);
  const correctRef = useRef(0);
  const rtsRef = useRef<number[]>([]);
  const respondedRef = useRef(false);
  const stimulusAtRef = useRef(0);
  const doneRef = useRef(false);

  const trials = round === 1 ? makeGoNoGoTrials(40, `${seed}-gng1`, 0.2) : makeGoNoGoTrials(40, `${seed}-gng2`, 0.4);
  const current = trials[index];

  const advance = useCallback(() => {
    if (doneRef.current) return;
    const trial = trials[index];
    if (!trial) return;
    const ok = trial.stimulus === "go" ? respondedRef.current : !respondedRef.current;
    if (ok) correctRef.current++;
    respondedRef.current = false;
    if (index + 1 < trials.length) {
      setIndex(index + 1);
      return;
    }
    const acc = accuracyOf(correctRef.current, trials.length);
    if (round === 1 && acc >= TRAINING_PROMOTE_ACCURACY) {
      setRound(2);
      setIndex(0);
      correctRef.current = 0;
      rtsRef.current = [];
      return;
    }
    doneRef.current = true;
    onDone({
      trials: trials.length,
      correct: correctRef.current,
      accuracy: Math.round(acc * 10000) / 10000,
      meanRtMs: meanOf(rtsRef.current),
      levelReached: round,
    });
  }, [index, onDone, round, trials]);

  useEffect(() => {
    if (!current || doneRef.current) return;
    stimulusAtRef.current = performance.now();
    const timer = window.setTimeout(advance, 850);
    return () => window.clearTimeout(timer);
  }, [advance, current]);

  const respond = () => {
    if (respondedRef.current || !current) return;
    respondedRef.current = true;
    if (current.stimulus === "go") rtsRef.current.push(Math.round(performance.now() - stimulusAtRef.current));
  };

  if (!current) return null;
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-500">
        کوشش {toPersianDigits(index + 1)} از {toPersianDigits(trials.length)} ـ مرحله {toPersianDigits(round)}
      </p>
      <div className="flex h-48 items-center justify-center rounded-2xl bg-slate-950">
        <div
          aria-live="polite"
          className={current.stimulus === "go" ? "h-28 w-28 rounded-full bg-emerald-500" : "h-28 w-28 rounded-lg bg-rose-600"}
        />
      </div>
      <button type="button" onPointerDown={respond} className={`${bigBtn} bg-brand-600 hover:bg-brand-700`}>
        پاسخ
      </button>
      <p className="text-xs text-slate-500">دایره‌ی سبز = پاسخ بدهید؛ مربع قرمز = اصلاً پاسخ ندهید.</p>
    </div>
  );
}

/* ---------------- تمرین ۶: تغییر قاعده ---------------- */

function RuleSwitch({ seed, onDone }: { seed: string; onDone: (m: TrainingExerciseMetrics) => void }) {
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<"ok" | "bad" | null>(null);
  const correctRef = useRef(0);
  const rtsRef = useRef<number[]>([]);
  const stimulusAtRef = useRef(0);
  const lockedRef = useRef(false);
  const doneRef = useRef(false);

  const trials = makeSwitchTrials(48, `${seed}-sw`);
  const current = trials[index];

  useEffect(() => {
    stimulusAtRef.current = performance.now();
    lockedRef.current = false;
    if (!current || doneRef.current) return;
    const timer = window.setTimeout(() => {
      if (!lockedRef.current && !doneRef.current) {
        lockedRef.current = true;
        setFeedback("bad");
        window.setTimeout(() => step(), 350);
      }
    }, 3000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const step = () => {
    setFeedback(null);
    if (index + 1 < trials.length) {
      setIndex(index + 1);
      return;
    }
    doneRef.current = true;
    onDone({
      trials: trials.length,
      correct: correctRef.current,
      accuracy: Math.round(accuracyOf(correctRef.current, trials.length) * 10000) / 10000,
      meanRtMs: meanOf(rtsRef.current),
      levelReached: 1,
    });
  };

  const answer = (key: string) => {
    if (!current || lockedRef.current || doneRef.current) return;
    lockedRef.current = true;
    const ok = key === current.correctKey;
    if (ok) {
      correctRef.current++;
      rtsRef.current.push(Math.round(performance.now() - stimulusAtRef.current));
    }
    setFeedback(ok ? "ok" : "bad");
    window.setTimeout(step, 350);
  };

  if (!current) return null;
  const ruleButtons =
    current.rule === "color"
      ? [
          { key: "red", label: "قرمز", className: "bg-rose-600" },
          { key: "blue", label: "آبی", className: "bg-blue-600" },
        ]
      : [
          { key: "circle", label: "دایره", className: "bg-emerald-600" },
          { key: "square", label: "مربع", className: "bg-amber-600" },
        ];
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-500">
        کوشش {toPersianDigits(index + 1)} از {toPersianDigits(trials.length)}
      </p>
      <p className={`inline-block rounded-full px-4 py-1.5 font-bold ${current.rule === "color" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-800"}`}>
        قاعده: {current.rule === "color" ? "بر اساس رنگ پاسخ دهید" : "بر اساس شکل پاسخ دهید"}
      </p>
      <div className="flex h-48 items-center justify-center rounded-2xl bg-slate-950">
        <div
          aria-live="polite"
          className={`${current.shape === "circle" ? "rounded-full" : "rounded-lg"} h-28 w-28 ${current.color === "red" ? "bg-rose-500" : "bg-blue-500"}`}
        />
      </div>
      <div className="flex justify-center gap-3">
        {ruleButtons.map((button) => (
          <button key={button.key} type="button" onClick={() => answer(button.key)} className={`${bigBtn} min-w-28 ${button.className}`}>
            {button.label}
          </button>
        ))}
      </div>
      {feedback && <p className={`font-bold ${feedback === "ok" ? "text-emerald-600" : "text-rose-600"}`}>{feedback === "ok" ? "درست" : "اشتباه"}</p>}
    </div>
  );
}

/* ---------------- رانر اصلی جلسه ---------------- */

export default function TrainingRunner({
  assignmentId,
  sessionNo,
  programLabel,
}: {
  assignmentId: string;
  sessionNo: number;
  programLabel: string;
}) {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);
  const [results, setResults] = useState<Partial<Record<TrainingExerciseKey, TrainingExerciseMetrics>>>({});
  const startedAtRef = useRef(0);
  const doneRef = useRef(false);

  const spec = TRAINING_EXERCISES[step];
  const allDone = step >= TRAINING_EXERCISES.length;

  const abandon = useCallback(() => {
    if (doneRef.current) return;
    const url = `/api/research/training/${assignmentId}/abandon`;
    const body = JSON.stringify({});
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
    } else {
      void fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
    }
  }, [assignmentId]);

  useEffect(() => {
    const onPageHide = () => {
      if (started && !doneRef.current) abandon();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [abandon, started]);

  const handleDone = (key: TrainingExerciseKey) => (metrics: TrainingExerciseMetrics) => {
    setResults((prev) => ({ ...prev, [key]: metrics }));
    setStep((value) => value + 1);
  };

  const start = () => {
    startedAtRef.current = performance.now();
    setStarted(true);
  };

  const stop = () => {
    if (!window.confirm("جلسه‌ی تمرین ناتمام ثبت شود و برگردید؟")) return;
    abandon();
    router.push("/research");
    router.refresh();
  };

  const metricsJson = JSON.stringify({
    ...results,
    durationMs: startedAtRef.current ? Math.round(performance.now() - startedAtRef.current) : 0,
  } satisfies TrainingMetrics);

  const renderExercise = () => {
    if (!spec) return null;
    const seed = `train-${assignmentId}`;
    switch (spec.key) {
      case "attention-sustained":
        return <SustainedAttention seed={seed} onDone={handleDone("attention-sustained")} />;
      case "attention-selective":
        return <Stroop seed={seed} onDone={handleDone("attention-selective")} />;
      case "wm-nback":
        return <WMNBack seed={seed} onDone={handleDone("wm-nback")} />;
      case "wm-digit-span":
        return <DigitSpan seed={seed} onDone={handleDone("wm-digit-span")} />;
      case "inhibition-gonogo":
        return <GoNoGo seed={seed} onDone={handleDone("inhibition-gonogo")} />;
      case "flexibility-switch":
        return <RuleSwitch seed={seed} onDone={handleDone("flexibility-switch")} />;
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">{programLabel}</p>
          <p className="font-extrabold">
            جلسه {toPersianDigits(sessionNo)}
            {started && !allDone && spec
              ? ` ـ ${spec.blockLabel}: ${spec.title}`
              : ""}
          </p>
          {started && !allDone && (
            <div className="mt-2 flex gap-1" aria-label="پیشرفت جلسه">
              {TRAINING_EXERCISES.map((item, i) => (
                <span
                  key={item.key}
                  className={`h-2 w-8 rounded-full ${i < step ? "bg-emerald-500" : i === step ? "bg-brand-500" : "bg-slate-200"}`}
                />
              ))}
            </div>
          )}
        </div>
        {started && !allDone && (
          <button type="button" onClick={stop} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-700">
            توقف جلسه
          </button>
        )}
      </div>

      {!started && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-brand-50 p-4 text-sm leading-7">
            <p className="font-bold">هر جلسه‌ی تمرین شامل سه بلوک است:</p>
            <ul className="mt-2 list-inside list-disc space-y-1">
              {BLOCK_TITLES.map((title) => (
                <li key={title}>
                  {title}:{" "}
                  {TRAINING_EXERCISES.filter((item) => item.blockLabel === title)
                    .map((item) => item.title)
                    .join("، ")}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-600">
              اگر در هر تمرین دقت‌تان به ۸۰٪ یا بیشتر برسد، مرحله‌ی سخت‌تری از همان تمرین نمایش داده می‌شود.
            </p>
          </div>
          <button type="button" onClick={start} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
            شروع تمرین‌های جلسه
          </button>
        </div>
      )}

      {started && !allDone && spec && (
        <div className="space-y-3">
          <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-bold">{spec.title}:</span> {spec.instruction}
          </div>
          {renderExercise()}
        </div>
      )}

      {allDone && (
        <div className="space-y-4">
          <p className="text-lg font-extrabold">جلسه‌ی تمرین تمام شد</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {TRAINING_EXERCISES.map((item) => {
              const result = results[item.key];
              return (
                <div key={item.key} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <p className="font-bold">{item.title}</p>
                  <p className="text-slate-600">
                    دقت: {result ? `${toPersianDigits(Math.round(result.accuracy * 100))}٪` : "—"}
                    {result ? ` (${toPersianDigits(result.correct)} از ${toPersianDigits(result.trials)})` : ""}
                  </p>
                </div>
              );
            })}
          </div>
          <form
            action={completeTrainingSession}
            onSubmit={() => {
              doneRef.current = true;
            }}
          >
            <input type="hidden" name="assignmentId" value={assignmentId} />
            <input type="hidden" name="metricsJson" value={metricsJson} />
            <button type="submit" className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
              ثبت جلسه و بازگشت
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
