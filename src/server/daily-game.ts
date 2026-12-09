"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { tehranMidnight } from "@/lib/tehran-time";
import {
  computeStreak,
  dailyPoints,
  GAME_COLOR_COUNT,
  gameDayKey,
  generateChallenge,
  previousDayKeys,
  scoreAnswers,
} from "@/lib/daily-game";

const MIN_PLAY_MS = 2500;
const MAX_ATTEMPT_MS = 60 * 60 * 1000;

export type DailyGameStart =
  | { ok: true; challenge: number[][]; resumed: boolean }
  | { ok: false; error: "auth" | "already" | "failed" };

export type DailyGameResult = {
  correctRounds: number;
  perRound: boolean[];
  perfect: boolean;
  points: number;
  streak: number;
  totalPoints: number;
};

export type DailyGameSubmit =
  | { ok: true; result: DailyGameResult }
  | { ok: false; error: "auth" | "not-started" | "already" | "too-fast" | "expired" | "failed"; result?: DailyGameResult };

export type DailyGameState = {
  day: string;
  played: boolean;
  pending: boolean;
  result: DailyGameResult | null;
  totalPoints: number;
  streak: number;
  nextResetAt: Date;
  leaderboard: { name: string; points: number; isMe: boolean }[];
  weeklyPoints: number;
};

function parseChallenge(value: string): number[][] | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    const rounds: number[][] = [];
    for (const round of parsed) {
      if (!Array.isArray(round) || round.length < 1 || round.length > 8) return null;
      const sequence: number[] = [];
      for (const item of round) {
        if (typeof item !== "number" || !Number.isInteger(item) || item < 0 || item >= GAME_COLOR_COUNT) {
          return null;
        }
        sequence.push(item);
      }
      rounds.push(sequence);
    }
    return rounds;
  } catch {
    return null;
  }
}

async function previousDaysScored(userId: string, day: string, count = 30) {
  const keys = previousDayKeys(day, count);
  const rows = await db.dailyGameAttempt.findMany({
    where: { userId, day: { in: keys }, status: "DONE", points: { gt: 0 } },
    select: { day: true },
  });
  const scored = new Set(rows.map((row) => row.day));
  return keys.map((key) => scored.has(key));
}

async function currentStreak(userId: string, day: string, todayScored: boolean) {
  if (!todayScored) return 0;
  return computeStreak(true, await previousDaysScored(userId, day));
}

/** شروع یا ادامه‌ی بازی امروز؛ دنباله فقط پس از زدن دکمه به مرورگر می‌رسد. */
export async function startDailyGame(): Promise<DailyGameStart> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };

  const day = gameDayKey();
  let attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
  if (attempt?.status === "DONE") return { ok: false, error: "already" };

  if (!attempt) {
    try {
      attempt = await db.dailyGameAttempt.create({
        data: { userId: user.id, day, challenge: JSON.stringify(generateChallenge()), startedAt: new Date() },
      });
    } catch {
      attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
    }
  }

  if (!attempt) return { ok: false, error: "failed" };
  if (attempt.status === "DONE") return { ok: false, error: "already" };

  // اگر تلاش نیمه‌کاره بیش از یک ساعت رها شده باشد، دنباله‌ی تازه جای آن می‌نشیند.
  if (Date.now() - attempt.startedAt.getTime() > MAX_ATTEMPT_MS) {
    attempt = await db.dailyGameAttempt.update({
      where: { id: attempt.id },
      data: { challenge: JSON.stringify(generateChallenge()), startedAt: new Date(), answers: null },
    });
    return { ok: true, challenge: parseChallenge(attempt.challenge) ?? [], resumed: false };
  }

  const challenge = parseChallenge(attempt.challenge);
  if (!challenge) return { ok: false, error: "failed" };
  return { ok: true, challenge, resumed: attempt.answers !== null };
}

/** ثبت پاسخ‌ها؛ امتیاز فقط از مقایسه‌ی سرور با دنباله‌ی ذخیره‌شده محاسبه می‌شود. */
export async function submitDailyGame(answers: unknown): Promise<DailyGameSubmit> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };

  const day = gameDayKey();
  const attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
  if (!attempt) return { ok: false, error: "not-started" };
  if (attempt.status !== "PENDING") return { ok: false, error: "already" };

  const elapsed = Date.now() - attempt.startedAt.getTime();
  if (elapsed < MIN_PLAY_MS) return { ok: false, error: "too-fast" };
  if (elapsed > MAX_ATTEMPT_MS) {
    await db.dailyGameAttempt.updateMany({
      where: { id: attempt.id, status: "PENDING" },
      data: { status: "DONE", points: 0, finishedAt: new Date() },
    });
    return { ok: false, error: "expired" };
  }

  const challenge = parseChallenge(attempt.challenge);
  if (!challenge) return { ok: false, error: "failed" };

  const scored = scoreAnswers(challenge, answers);
  const previous = await previousDaysScored(user.id, day);
  const streak = scored.basePoints > 0 ? computeStreak(true, previous) : 0;
  const points = dailyPoints(scored.correctRounds, scored.perfect, streak);

  // فقط پاسخ‌های معتبر و هم‌اندازه‌ی دنباله ذخیره می‌شود.
  const safeAnswers = challenge.map((round, index) => {
    const given = Array.isArray(answers) ? answers[index] : undefined;
    if (!Array.isArray(given)) return [];
    return given.slice(0, round.length).map((item) =>
      typeof item === "number" && Number.isInteger(item) && item >= 0 && item < GAME_COLOR_COUNT ? item : -1,
    );
  });

  const now = new Date();
  const updated = await db.$transaction(async (tx) => {
    const claimed = await tx.dailyGameAttempt.updateMany({
      where: { id: attempt.id, status: "PENDING" },
      data: {
        status: "DONE",
        answers: JSON.stringify(safeAnswers),
        correctRounds: scored.correctRounds,
        points,
        finishedAt: now,
      },
    });
    if (!claimed.count) return false;
    if (points > 0) {
      await tx.user.update({ where: { id: user.id }, data: { points: { increment: points } } });
    }
    return true;
  });
  if (!updated) return { ok: false, error: "already" };

  revalidatePath("/game");
  revalidatePath("/profile");
  revalidatePath("/");

  return {
    ok: true,
    result: {
      correctRounds: scored.correctRounds,
      perRound: scored.perRound,
      perfect: scored.perfect,
      points,
      streak,
      totalPoints: user.points + points,
    },
  };
}

/** وضعیت امروز، زنجیره، امتیاز کل و جدول هفتگی. */
export async function getDailyGameState(userId: string): Promise<DailyGameState> {
  const day = gameDayKey();
  const user = await db.user.findUnique({ where: { id: userId }, select: { points: true } });

  const attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId, day } } });
  const previous = await previousDaysScored(userId, day);
  const todayScored = Boolean(attempt?.status === "DONE" && attempt.points > 0);
  const streak = computeStreak(todayScored, previous);

  const weekDays = [day, ...previousDayKeys(day, 6)];
  const weekRows = await db.dailyGameAttempt.findMany({
    where: { day: { in: weekDays }, status: "DONE", points: { gt: 0 } },
    select: {
      points: true,
      userId: true,
      user: { select: { id: true, firstName: true, lastName: true, username: true } },
    },
    take: 2000,
  });
  const byUser = new Map<string, { name: string; points: number }>();
  for (const row of weekRows) {
    const current = byUser.get(row.userId);
    const name =
      [row.user.firstName, row.user.lastName].filter(Boolean).join(" ").trim() ||
      row.user.username ||
      "کاربر مایندمتر";
    if (current) current.points += row.points;
    else byUser.set(row.userId, { name, points: row.points });
  }
  const leaderboard = [...byUser.entries()]
    .map(([id, value]) => ({ ...value, isMe: id === userId }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 10);
  const weeklyPoints = byUser.get(userId)?.points ?? 0;

  let result: DailyGameResult | null = null;
  if (attempt?.status === "DONE") {
    const challenge = parseChallenge(attempt.challenge);
    let perRound: boolean[] = [];
    if (attempt.answers && challenge) {
      try {
        perRound = scoreAnswers(challenge, JSON.parse(attempt.answers)).perRound;
      } catch {
        perRound = [];
      }
    }
    result = {
      correctRounds: attempt.correctRounds,
      perRound,
      perfect: Boolean(challenge && attempt.correctRounds === challenge.length),
      points: attempt.points,
      streak: computeStreak(attempt.points > 0, previous),
      totalPoints: user?.points ?? 0,
    };
  }

  return {
    day,
    played: attempt?.status === "DONE",
    pending: attempt?.status === "PENDING",
    result,
    totalPoints: user?.points ?? 0,
    streak,
    nextResetAt: tehranMidnight(new Date(), 1),
    leaderboard,
    weeklyPoints,
  };
}
