"use server";

/**
 * سرور بازی روزانه‌ی مرحله‌ای: محتوای هر مرحله فقط در سرور تولید و امتیاز ایستگاه‌به‌ایستگاه
 * در سرور محاسبه می‌شود. پیشرفت (مرحله، قلب، کمبو) روی تلاش روزانه‌ی کاربر (به وقت تهران) نگه داشته می‌شود.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { tehranMidnight } from "@/lib/tehran-time";
import {
  comboMultiplier,
  computeStreak,
  CONTINUE_TOKEN_COST,
  dailyGrantTokens,
  generateStage,
  gameDayKey,
  previousDayKeys,
  publicStations,
  scoreStation,
  stageClearReward,
  streakBonus,
  TOKEN_PACKS,
  WELCOME_TOKENS,
  type PublicStation,
  type Station,
} from "@/lib/daily-game";

const MIN_STATION_MS = 800;

export type DailyGameStart =
  | {
      ok: true;
      stations: PublicStation[];
      stationIndex: number;
      stage: number;
      stageVersion: number;
      hearts: number;
      combo: number;
      tokens: number;
      awaitingContinue: boolean;
      resumed: boolean;
    }
  | { ok: false; error: "auth" | "already" | "failed" };

export type StationOutcome = {
  correct: boolean;
  points: number;
  hearts: number;
  combo: number;
  multiplier: number;
  correctAnswer?: number;
  stageCleared: boolean;
  perfectStage: boolean;
  rewardTokens: number;
  gameOver: boolean;
  stage: number;
  stations?: PublicStation[];
  stageVersion?: number;
};

export type DailyGameSubmit =
  | { ok: true; outcome: StationOutcome; tokens: number; todayPoints: number }
  | { ok: false; error: "auth" | "not-started" | "already" | "too-fast" | "stale" | "gameover" | "failed" };

export type DailyGameSummary = {
  points: number;
  streak: number;
  totalPoints: number;
  stagesCleared: number;
  tokensEarned: number;
  tokensSpent: number;
  tokens: number;
};

export type DailyGameState = {
  day: string;
  played: boolean;
  pending: boolean;
  awaitingContinue: boolean;
  tokens: number;
  creditBalance: number;
  todayPoints: number;
  currentStage: number;
  finishedStage: number;
  hearts: number;
  tokensEarned: number;
  tokensSpent: number;
  totalPoints: number;
  streak: number;
  nextResetAt: Date;
  leaderboard: { name: string; points: number; isMe: boolean }[];
  allTimeLeaderboard: { name: string; points: number; isMe: boolean }[];
  myAllTimeRank: number;
  weeklyPoints: number;
};

function parseStations(value: string): Station[] | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 8) return null;
    const stations: Station[] = [];
    for (const raw of parsed) {
      if (!raw || typeof raw !== "object") return null;
      const s = raw as Record<string, unknown>;
      if (s.type === "quiz") {
        if (typeof s.q !== "string" || !Array.isArray(s.options) || s.options.length !== 4) return null;
        if (!s.options.every((o) => typeof o === "string")) return null;
        if (typeof s.answer !== "number" || !Number.isInteger(s.answer) || s.answer < 0 || s.answer > 3) return null;
        stations.push({
          type: "quiz",
          category: s.category === "film" || s.category === "general" ? s.category : "psych",
          level: typeof s.level === "number" ? s.level : 1,
          q: s.q,
          options: s.options as string[],
          answer: s.answer,
        });
      } else if (s.type === "color") {
        if (!Array.isArray(s.sequence) || s.sequence.length < 1 || s.sequence.length > 8) return null;
        if (!s.sequence.every((v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 4)) return null;
        stations.push({ type: "color", sequence: s.sequence as number[] });
      } else return null;
    }
    return stations;
  } catch {
    return null;
  }
}

async function previousDaysScored(userId: string, day: string, count = 30) {
  const keys = previousDayKeys(day, count);
  const rows = await db.dailyGameAttempt.findMany({
    where: { userId, day: { in: keys }, points: { gt: 0 } },
    select: { day: true },
  });
  const scored = new Set(rows.map((row) => row.day));
  return keys.map((key) => scored.has(key));
}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** هدیه خوش‌آمد (فقط اولین بار) و هدیه روزانه؛ داخل تراکنش صدا زده می‌شود. */
async function grantWelcomeAndDaily(tx: Tx, userId: string, day: string) {
  const anyTxn = await tx.gameTokenTransaction.findFirst({ where: { userId }, select: { id: true } });
  if (!anyTxn) {
    const anyAttempt = await tx.dailyGameAttempt.findFirst({ where: { userId }, select: { id: true } });
    if (!anyAttempt) {
      await tx.user.update({ where: { id: userId }, data: { gameTokens: { increment: WELCOME_TOKENS } } });
      await tx.gameTokenTransaction.create({ data: { userId, amount: WELCOME_TOKENS, kind: "WELCOME", note: "هدیه خوش‌آمد بازی روزانه" } });
    }
  }
  const daily = await tx.gameTokenTransaction.findFirst({ where: { userId, kind: "DAILY_GRANT", sourceId: day }, select: { id: true } });
  if (!daily) {
    const amount = dailyGrantTokens(userId, day);
    await tx.user.update({ where: { id: userId }, data: { gameTokens: { increment: amount } } });
    await tx.gameTokenTransaction.create({ data: { userId, amount, kind: "DAILY_GRANT", sourceId: day, note: "هدیه ورود روزانه بازی" } });
  }
}

async function freshTokens(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId }, select: { gameTokens: true } });
  return u?.gameTokens ?? 0;
}

/** شروع یا ادامه‌ی اجرای امروز؛ محتوای مرحله فقط پس از شروع به مرورگر می‌رسد. */
export async function startDailyGame(): Promise<DailyGameStart> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };

  const day = gameDayKey();
  let attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
  if (attempt?.status === "DONE") return { ok: false, error: "already" };

  if (!attempt) {
    try {
      attempt = await db.$transaction(async (tx) => {
        const created = await tx.dailyGameAttempt.create({
          data: {
            userId: user.id,
            day,
            challenge: JSON.stringify(generateStage(1)),
            stationStartedAt: new Date(),
          },
        });
        await grantWelcomeAndDaily(tx, user.id, day);
        return created;
      });
    } catch {
      attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
    }
  }
  if (!attempt) return { ok: false, error: "failed" };
  if (attempt.status === "DONE") return { ok: false, error: "already" };

  // هدیه روزانه برای تلاش‌های ساخته‌شده قبل از این قابلیت هم تضمین شود
  await db.$transaction(async (tx) => {
    await grantWelcomeAndDaily(tx, user.id, day);
  });

  const stations = parseStations(attempt.challenge);
  if (!stations) return { ok: false, error: "failed" };
  return {
    ok: true,
    stations: publicStations(stations),
    stationIndex: attempt.stationIndex,
    stage: attempt.currentStage,
    stageVersion: attempt.stageVersion,
    hearts: attempt.hearts,
    combo: attempt.combo,
    tokens: await freshTokens(user.id),
    awaitingContinue: attempt.hearts <= 0,
    resumed: attempt.stationIndex > 0 || attempt.currentStage > 1,
  };
}

/** ثبت پاسخ یک ایستگاه؛ امتیاز، قلب و کمبو فقط در سرور به‌روزرسانی می‌شوند. */
export async function submitStation(answer: unknown, stageVersionSent: number): Promise<DailyGameSubmit> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };

  const day = gameDayKey();
  const attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
  if (!attempt) return { ok: false, error: "not-started" };
  if (attempt.status !== "PENDING") return { ok: false, error: "already" };
  if (attempt.hearts <= 0) return { ok: false, error: "gameover" };
  if (attempt.stageVersion !== stageVersionSent) return { ok: false, error: "stale" };
  if (attempt.stationStartedAt && Date.now() - attempt.stationStartedAt.getTime() < MIN_STATION_MS) {
    return { ok: false, error: "too-fast" };
  }

  const stations = parseStations(attempt.challenge);
  if (!stations) return { ok: false, error: "failed" };
  const station = stations[attempt.stationIndex];
  if (!station) return { ok: false, error: "stale" };

  const scored = scoreStation(station, answer, attempt.combo);
  const heartsAfter = scored.correct ? attempt.hearts : attempt.hearts - 1;
  const gameOver = heartsAfter <= 0;
  const stageComplete = attempt.stationIndex >= stations.length - 1;
  const stageCleared = stageComplete && !gameOver;

  let prevAnswers: boolean[] = [];
  try {
    const parsed: unknown = attempt.answers ? JSON.parse(attempt.answers) : [];
    if (Array.isArray(parsed)) prevAnswers = parsed.filter((v): v is boolean => typeof v === "boolean");
  } catch { prevAnswers = []; }
  const stageAnswers = [...prevAnswers, scored.correct];
  const perfectStage = stageCleared && stageAnswers.every(Boolean);
  const rewardTokens = stageCleared ? stageClearReward(attempt.currentStage, perfectStage) : 0;
  const multiplier = comboMultiplier(attempt.combo);

  const now = new Date();
  let nextStations: Station[] | null = null;
  let nextStageVersion = attempt.stageVersion;

  let applied = false;
  await db.$transaction(async (tx) => {
    const touched = await tx.dailyGameAttempt.updateMany({
      where: { id: attempt.id, status: "PENDING", stationIndex: attempt.stationIndex, stageVersion: attempt.stageVersion },
      data: { stationStartedAt: now },
    });
    if (!touched.count) return;
    applied = true;
    if (stageCleared) {
      nextStations = generateStage(attempt.currentStage + 1);
      nextStageVersion = attempt.stageVersion + 1;
      await tx.dailyGameAttempt.update({
        where: { id: attempt.id },
        data: {
          challenge: JSON.stringify(nextStations),
          answers: "[]",
          stationIndex: 0,
          stageVersion: nextStageVersion,
          currentStage: attempt.currentStage + 1,
          finishedStage: attempt.currentStage,
          hearts: heartsAfter,
          combo: 0,
          stagePoints: 0,
          points: { increment: scored.points },
          tokensEarned: { increment: rewardTokens },
          stationStartedAt: now,
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: {
          ...(scored.points > 0 ? { points: { increment: scored.points } } : {}),
          gameTokens: { increment: rewardTokens },
        },
      });
      await tx.gameTokenTransaction.create({
        data: {
          userId: user.id,
          amount: rewardTokens,
          kind: perfectStage ? "PERFECT_STAGE" : "STAGE_CLEAR",
          sourceId: attempt.id,
          note: `پاک‌کردن مرحله ${attempt.currentStage}`,
        },
      });
    } else {
      await tx.dailyGameAttempt.update({
        where: { id: attempt.id },
        data: {
          answers: JSON.stringify(stageAnswers),
          stationIndex: attempt.stationIndex + 1,
          hearts: Math.max(0, heartsAfter),
          combo: scored.comboAfter,
          points: { increment: scored.points },
          stagePoints: { increment: scored.points },
          stationStartedAt: now,
        },
      });
      if (scored.points > 0) {
        await tx.user.update({ where: { id: user.id }, data: { points: { increment: scored.points } } });
      }
    }
  });
  if (!applied) return { ok: false, error: "stale" };

  return {
    ok: true,
    tokens: await freshTokens(user.id),
    todayPoints: attempt.points + scored.points,
    outcome: {
      correct: scored.correct,
      points: scored.points,
      hearts: Math.max(0, heartsAfter),
      combo: scored.comboAfter,
      multiplier,
      correctAnswer: scored.correctAnswer,
      stageCleared,
      perfectStage,
      rewardTokens,
      gameOver,
      stage: stageCleared ? attempt.currentStage + 1 : attempt.currentStage,
      stations: stageCleared && nextStations ? publicStations(nextStations) : undefined,
      stageVersion: stageCleared ? nextStageVersion : attempt.stageVersion,
    },
  };
}

/** ادامه پس از تمام‌شدن قلب‌ها با خرج یک ژتون؛ همان مرحله از نو تولید می‌شود. */
export async function continueWithToken(): Promise<
  | { ok: true; stations: PublicStation[]; stage: number; stageVersion: number; hearts: number; tokens: number }
  | { ok: false; error: "auth" | "not-started" | "already" | "not-gameover" | "no-tokens" | "failed" }
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };
  const day = gameDayKey();
  const attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
  if (!attempt) return { ok: false, error: "not-started" };
  if (attempt.status !== "PENDING") return { ok: false, error: "already" };
  if (attempt.hearts > 0) return { ok: false, error: "not-gameover" };

  const fresh = generateStage(attempt.currentStage);
  const now = new Date();
  const updated = await db.$transaction(async (tx) => {
    const claimed = await tx.user.updateMany({
      where: { id: user.id, gameTokens: { gte: CONTINUE_TOKEN_COST } },
      data: { gameTokens: { decrement: CONTINUE_TOKEN_COST } },
    });
    if (!claimed.count) return false;
    await tx.gameTokenTransaction.create({
      data: { userId: user.id, amount: -CONTINUE_TOKEN_COST, kind: "CONTINUE", sourceId: attempt.id, note: `ادامه در مرحله ${attempt.currentStage}` },
    });
    await tx.dailyGameAttempt.update({
      where: { id: attempt.id },
      data: {
        challenge: JSON.stringify(fresh),
        answers: "[]",
        stationIndex: 0,
        stageVersion: { increment: 1 },
        hearts: 3,
        combo: 0,
        stagePoints: 0,
        tokensSpent: { increment: CONTINUE_TOKEN_COST },
        stationStartedAt: now,
      },
    });
    return true;
  });
  if (!updated) return { ok: false, error: "no-tokens" };

  revalidatePath("/game");
  return {
    ok: true,
    stations: publicStations(fresh),
    stage: attempt.currentStage,
    stageVersion: attempt.stageVersion + 1,
    hearts: 3,
    tokens: await freshTokens(user.id),
  };
}

/** پایان داوطلبانه‌ی اجرای امروز و اعمال جایزه زنجیره. */
export async function endDailyGame(): Promise<{ ok: true; summary: DailyGameSummary } | { ok: false; error: "auth" | "not-started" | "already" }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };
  const day = gameDayKey();
  const attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId: user.id, day } } });
  if (!attempt) return { ok: false, error: "not-started" };
  if (attempt.status !== "PENDING") return { ok: false, error: "already" };

  const previous = await previousDaysScored(user.id, day);
  const streak = attempt.points > 0 ? computeStreak(true, previous) : computeStreak(false, previous);
  const bonus = streakBonus(streak);
  const now = new Date();
  await db.$transaction(async (tx) => {
    const claimed = await tx.dailyGameAttempt.updateMany({
      where: { id: attempt.id, status: "PENDING" },
      data: { status: "DONE", points: { increment: bonus }, finishedAt: now },
    });
    if (claimed.count && bonus > 0) {
      await tx.user.update({ where: { id: user.id }, data: { points: { increment: bonus } } });
    }
  });

  const u = await db.user.findUnique({ where: { id: user.id }, select: { points: true, gameTokens: true } });
  revalidatePath("/game");
  revalidatePath("/profile");
  return {
    ok: true,
    summary: {
      points: attempt.points + bonus,
      streak,
      totalPoints: u?.points ?? 0,
      stagesCleared: attempt.finishedStage,
      tokensEarned: attempt.tokensEarned,
      tokensSpent: attempt.tokensSpent,
      tokens: u?.gameTokens ?? 0,
    },
  };
}

/** خرید بسته ژتون: پرداخت از اعتبار موجود یا ساخت پرداخت برای صفحه /pay. */
export async function buyGameTokens(form: FormData) {
  const packId = String(form.get("packId") ?? "");
  const pack = TOKEN_PACKS.find((p) => p.id === packId);
  if (!pack) redirect("/game");
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/game");

  const current = await db.user.findUnique({ where: { id: user.id }, select: { creditBalance: true } });
  if (current && current.creditBalance >= pack.price) {
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { creditBalance: { decrement: pack.price } } }),
      db.creditTransaction.create({
        data: { userId: user.id, amount: -pack.price, kind: "SPEND_GAME_TOKENS", sourceId: pack.id, note: `خرید ${pack.label} بازی روزانه` },
      }),
      db.user.update({ where: { id: user.id }, data: { gameTokens: { increment: pack.tokens } } }),
      db.gameTokenTransaction.create({
        data: { userId: user.id, amount: pack.tokens, kind: "PACK_PURCHASE", sourceId: pack.id, note: `خرید ${pack.label}` },
      }),
    ]);
    await audit(user.id, "game.tokens.buy", { targetType: "GameTokenPurchase", targetId: pack.id, meta: { tokens: pack.tokens, price: pack.price, via: "WALLET" } });
    revalidatePath("/game");
    redirect("/game?tokens=1");
  }

  const purchase = await db.gameTokenPurchase.create({
    data: { userId: user.id, packId: pack.id, tokens: pack.tokens, amount: pack.price },
  });
  const payment = await db.payment.create({
    data: {
      userId: user.id,
      gameTokenPurchaseId: purchase.id,
      amount: pack.price,
      provider: "MANUAL",
      description: `خرید ${pack.label} بازی روزانه`.slice(0, 250),
    },
  });
  await audit(user.id, "game.tokens.buy", { targetType: "GameTokenPurchase", targetId: purchase.id, meta: { tokens: pack.tokens, price: pack.price, via: "PAYMENT", paymentId: payment.id } });
  redirect(`/pay/${payment.id}`);
}

/** وضعیت امروز، ژتون، زنجیره، امتیاز کل و جدول‌های هفتگی/همه‌تاریخ. */
export async function getDailyGameState(userId: string): Promise<DailyGameState> {
  const day = gameDayKey();
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { points: true, gameTokens: true, creditBalance: true },
  });

  const attempt = await db.dailyGameAttempt.findUnique({ where: { userId_day: { userId, day } } });
  const previous = await previousDaysScored(userId, day);
  const todayScored = Boolean(attempt && attempt.points > 0);
  const streak = computeStreak(todayScored, previous);

  const weekDays = [day, ...previousDayKeys(day, 6)];
  const weekRows = await db.dailyGameAttempt.findMany({
    where: { day: { in: weekDays }, points: { gt: 0 } },
    select: {
      points: true,
      userId: true,
      user: { select: { id: true, firstName: true, lastName: true, username: true } },
    },
    take: 4000,
  });
  const byUser = new Map<string, { name: string; points: number }>();
  const displayNameOf = (u: { firstName: string | null; lastName: string | null; username: string | null }) =>
    [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.username || "کاربر مایندمتر";
  for (const row of weekRows) {
    const current = byUser.get(row.userId);
    if (current) current.points += row.points;
    else byUser.set(row.userId, { name: displayNameOf(row.user), points: row.points });
  }
  const leaderboard = [...byUser.entries()]
    .map(([id, value]) => ({ ...value, isMe: id === userId }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 10);
  const weeklyPoints = byUser.get(userId)?.points ?? 0;

  const allTimeUsers = await db.user.findMany({
    where: { points: { gt: 0 } },
    orderBy: { points: "desc" },
    take: 10,
    select: { id: true, points: true, firstName: true, lastName: true, username: true },
  });
  const allTimeLeaderboard = allTimeUsers.map((u) => ({ name: displayNameOf(u), points: u.points, isMe: u.id === userId }));
  const myPoints = user?.points ?? 0;
  const myAllTimeRank = myPoints > 0 ? (await db.user.count({ where: { points: { gt: myPoints } } })) + 1 : 0;

  return {
    day,
    played: attempt?.status === "DONE",
    pending: attempt?.status === "PENDING",
    awaitingContinue: Boolean(attempt?.status === "PENDING" && attempt.hearts <= 0),
    tokens: user?.gameTokens ?? 0,
    creditBalance: user?.creditBalance ?? 0,
    todayPoints: attempt?.points ?? 0,
    currentStage: attempt?.currentStage ?? 1,
    finishedStage: attempt?.finishedStage ?? 0,
    hearts: attempt?.hearts ?? 3,
    tokensEarned: attempt?.tokensEarned ?? 0,
    tokensSpent: attempt?.tokensSpent ?? 0,
    totalPoints: myPoints,
    streak,
    nextResetAt: tehranMidnight(new Date(), 1),
    leaderboard,
    allTimeLeaderboard,
    myAllTimeRank,
    weeklyPoints,
  };
}
