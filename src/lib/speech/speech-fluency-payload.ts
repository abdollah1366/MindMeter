import {
  SPEECH_FLUENCY_DOMAINS,
  SPEECH_FLUENCY_SAMPLES,
  type SpeechFluencyPerformance,
  type SpeechFluencyStoredResult,
  type SpeechFluencySummary,
} from "./speech-fluency-types";

type SampleSeed = (typeof SPEECH_FLUENCY_SAMPLES)[number];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function hasOnlyKeys(v: Record<string, unknown>, keys: readonly string[]) {
  const allowed = new Set(keys);
  return Object.keys(v).every((key) => allowed.has(key));
}

function parseId(v: unknown): string | null {
  if (typeof v !== "string") return null;
  return /^[A-Za-z0-9_-]{8,64}$/.test(v) ? v : null;
}

function normalizeText(v: unknown, max: number): string | null | undefined {
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const text = v.trim();
  if (!text) return null;
  return text.length <= max ? text : undefined;
}

function parseSampleId(v: unknown): SampleSeed | null {
  if (typeof v !== "string") return null;
  return SPEECH_FLUENCY_SAMPLES.find((sample) => sample.id === v) ?? null;
}

function parseSampleRef(v: unknown): SampleSeed | null {
  if (!isRecord(v)) return null;
  if (!hasOnlyKeys(v, ["id", "label"])) return null;
  const seed = parseSampleId(v.id);
  if (!seed) return null;
  if (v.label !== seed.label) return null;
  return seed;
}

function parseCount(v: unknown, max: number): number | null {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > max) return null;
  return v;
}

function parsePerformance(raw: unknown): SpeechFluencyPerformance | null {
  if (!isRecord(raw)) return null;
  if (
    !hasOnlyKeys(raw, [
      "durationSeconds",
      "wordsSpoken",
      "repetitions",
      "prolongations",
      "blocks",
      "interjections",
      "revisions",
    ])
  ) {
    return null;
  }
  const durationSeconds = parseCount(raw.durationSeconds, 1800);
  const wordsSpoken = parseCount(raw.wordsSpoken, 2000);
  const repetitions = parseCount(raw.repetitions, 1000);
  const prolongations = parseCount(raw.prolongations, 1000);
  const blocks = parseCount(raw.blocks, 1000);
  const interjections = parseCount(raw.interjections, 1000);
  const revisions = parseCount(raw.revisions, 1000);
  if (
    durationSeconds === null ||
    durationSeconds < 10 ||
    wordsSpoken === null ||
    wordsSpoken < 1 ||
    repetitions === null ||
    prolongations === null ||
    blocks === null ||
    interjections === null ||
    revisions === null
  ) {
    return null;
  }
  // هر رویداد لکنت دست‌کم به یک واژه‌ی گفته‌شده نسبت داده می‌شود.
  if (repetitions + prolongations + blocks > wordsSpoken) return null;
  return {
    durationSeconds,
    wordsSpoken,
    repetitions,
    prolongations,
    blocks,
    interjections,
    revisions,
  };
}

type Rating = { id: string; domain: string; label: string; score: number };

function parseRatings(raw: unknown): Rating[] | null {
  if (!Array.isArray(raw) || raw.length !== SPEECH_FLUENCY_DOMAINS.length) return null;
  const ratings: Rating[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item)) return null;
    if (!hasOnlyKeys(item, ["id", "domain", "label", "score"])) return null;
    const seed = SPEECH_FLUENCY_DOMAINS.find((domain) => domain.id === item.id);
    if (!seed || seen.has(seed.id)) return null;
    seen.add(seed.id);
    if (item.domain !== seed.domain || item.label !== seed.label) return null;
    const score = parseCount(item.score, 4);
    if (score === null) return null;
    ratings.push({ id: seed.id, domain: seed.domain, label: seed.label, score });
  }
  if (SPEECH_FLUENCY_DOMAINS.some((domain) => !seen.has(domain.id))) return null;
  ratings.sort(
    (a, b) =>
      SPEECH_FLUENCY_DOMAINS.findIndex((domain) => domain.id === a.id) -
      SPEECH_FLUENCY_DOMAINS.findIndex((domain) => domain.id === b.id),
  );
  return ratings;
}

function parseOverallSeverity(v: unknown): number | null {
  return parseCount(v, 4);
}

export function computeSpeechFluencySummary(
  performance: SpeechFluencyPerformance,
): SpeechFluencySummary {
  const stutteredEvents =
    performance.repetitions + performance.prolongations + performance.blocks;
  const otherDisfluencies = performance.interjections + performance.revisions;
  const wordsPerMinute =
    performance.durationSeconds > 0
      ? Math.round((performance.wordsSpoken / performance.durationSeconds) * 60 * 10) / 10
      : 0;
  const disfluencyPercent =
    performance.wordsSpoken > 0
      ? Math.round((stutteredEvents / performance.wordsSpoken) * 1000) / 10
      : 0;
  return { stutteredEvents, otherDisfluencies, wordsPerMinute, disfluencyPercent };
}

export function parseSpeechFluencyInput(input: unknown): {
  patientId: string;
  sample: SampleSeed;
  performance: SpeechFluencyPerformance;
  ratings: Rating[];
  overallSeverity: number;
  notes: string | null;
} | null {
  if (!isRecord(input)) return null;
  if (
    !hasOnlyKeys(input, [
      "patientId",
      "sampleId",
      "performance",
      "ratings",
      "overallSeverity",
      "notes",
      "status",
    ])
  ) {
    return null;
  }
  if (input.status !== "FINAL") return null;
  const patientId = parseId(input.patientId);
  if (!patientId) return null;
  const sample = parseSampleId(input.sampleId);
  if (!sample) return null;
  const performance = parsePerformance(input.performance);
  if (!performance) return null;
  const ratings = parseRatings(input.ratings);
  if (!ratings) return null;
  const overallSeverity = parseOverallSeverity(input.overallSeverity);
  if (overallSeverity === null) return null;
  const notes = normalizeText(input.notes, 2000);
  if (notes === undefined) return null;
  return { patientId, sample, performance, ratings, overallSeverity, notes };
}

export function parseSpeechFluencyStored(input: unknown): SpeechFluencyStoredResult | null {
  if (!isRecord(input)) return null;
  if (
    !hasOnlyKeys(input, [
      "key",
      "version",
      "sample",
      "performance",
      "ratings",
      "overallSeverity",
      "summary",
      "notes",
      "evaluator",
      "assessedAt",
    ])
  ) {
    return null;
  }
  if (input.key !== "speech-fluency" || input.version !== 1) return null;
  const sample = parseSampleRef(input.sample);
  if (!sample) return null;
  const performance = parsePerformance(input.performance);
  if (!performance) return null;
  const ratings = parseRatings(input.ratings);
  if (!ratings) return null;
  const overallSeverity = parseOverallSeverity(input.overallSeverity);
  if (overallSeverity === null) return null;
  const notes = normalizeText(input.notes, 2000);
  if (notes === undefined) return null;
  if (!isRecord(input.evaluator)) return null;
  if (!hasOnlyKeys(input.evaluator, ["clinicianProfileId", "clinicianUserId", "kind"])) {
    return null;
  }
  const profileId = parseId(input.evaluator.clinicianProfileId);
  const userId = parseId(input.evaluator.clinicianUserId);
  if (!profileId || !userId) return null;
  if (input.evaluator.kind !== "PSYCHOLOGIST" && input.evaluator.kind !== "PHYSICIAN") {
    return null;
  }
  if (typeof input.assessedAt !== "string") return null;
  const assessedAt = new Date(input.assessedAt);
  if (!Number.isFinite(assessedAt.getTime())) return null;

  // خلاصه همیشه از مشاهدات خام محاسبه می‌شود؛ مقدار ذخیره‌شده مورد اعتماد نیست.
  const summary = computeSpeechFluencySummary(performance);
  return {
    key: "speech-fluency",
    version: 1,
    sample: { id: sample.id, label: sample.label },
    performance,
    ratings,
    overallSeverity,
    summary,
    notes,
    evaluator: {
      clinicianProfileId: profileId,
      clinicianUserId: userId,
      kind: input.evaluator.kind,
    },
    assessedAt: assessedAt.toISOString(),
  };
}

export function buildSpeechFluencyStored(
  input: {
    patientId: string;
    sample: SampleSeed;
    performance: SpeechFluencyPerformance;
    ratings: Rating[];
    overallSeverity: number;
    notes: string | null;
  },
  evaluator: {
    clinicianProfileId: string;
    clinicianUserId: string;
    kind: "PSYCHOLOGIST" | "PHYSICIAN";
  },
  assessedAt: Date,
): SpeechFluencyStoredResult {
  return {
    key: "speech-fluency",
    version: 1,
    sample: { id: input.sample.id, label: input.sample.label },
    performance: input.performance,
    ratings: input.ratings,
    overallSeverity: input.overallSeverity,
    summary: computeSpeechFluencySummary(input.performance),
    notes: input.notes,
    evaluator,
    assessedAt: assessedAt.toISOString(),
  };
}
