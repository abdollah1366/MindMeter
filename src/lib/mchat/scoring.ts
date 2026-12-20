/**
 * نمره‌گذاری M-CHAT-R/F (غربالگری اوتیسم کودکان نوپا) — قطعی و سمت سرور.
 * گویه‌های ۲، ۵ و ۱۲ معکوس‌اند (بله=۱)؛ بقیه گویه‌ها خیر=۱.
 * پاسخ ناقص/نامعتبر خطا می‌دهد و هرگز صفر فرض نمی‌شود.
 */

export type MchatAnswer = "YES" | "NO";

export const REVERSE_ITEMS = new Set([2, 5, 12]);

export function mchatAgeMonths(birthDate: Date, at: Date): number {
  let months = (at.getFullYear() - birthDate.getFullYear()) * 12 + (at.getMonth() - birthDate.getMonth());
  if (at.getDate() < birthDate.getDate()) months -= 1;
  return Math.max(0, months);
}

export function scoreMCHAT(answers: Record<number, MchatAnswer>) {
  if (Object.keys(answers).length !== 20) {
    throw new Error("INCOMPLETE_ASSESSMENT");
  }
  const itemScores: { itemId: number; answer: MchatAnswer; score: number }[] = [];
  for (let id = 1; id <= 20; id++) {
    const answer = answers[id];
    if (answer !== "YES" && answer !== "NO") {
      throw new Error(`INVALID_ANSWER_${id}`);
    }
    const score = REVERSE_ITEMS.has(id) ? Number(answer === "YES") : Number(answer === "NO");
    itemScores.push({ itemId: id, answer, score });
  }
  const totalScore = itemScores.reduce((sum, item) => sum + item.score, 0);
  const elevatedItems = itemScores.filter((item) => item.score === 1).map((item) => item.itemId);
  const riskLevel = totalScore <= 2 ? "LOW" : totalScore <= 7 ? "MODERATE" : "HIGH";
  return {
    version: "M-CHAT-R",
    scoringVersion: "1.0.0",
    totalScore,
    maxScore: 20,
    riskLevel,
    itemScores,
    elevatedItems,
    followUpRequired: totalScore >= 3 && totalScore <= 7,
    specialistReferral: totalScore >= 3,
    screeningStatus: totalScore <= 2 ? "NEGATIVE" : totalScore <= 7 ? "FOLLOW_UP_REQUIRED" : "POSITIVE",
  };
}

export type MchatScoreOutput = ReturnType<typeof scoreMCHAT>;
