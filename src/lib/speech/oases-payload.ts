import {
  OASES_FORMS,
  OASES_SCORE_MAX,
  OASES_SCORE_MIN,
  OASES_SECTIONS,
  type OasesStoredResult,
} from "./oases-types";

type FormSeed = (typeof OASES_FORMS)[number];
type SectionSeed = (typeof OASES_SECTIONS)[number];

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

function parseScore(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (v < OASES_SCORE_MIN || v > OASES_SCORE_MAX) return null;
  const rounded = Math.round(v * 100) / 100;
  // حداکثر دو رقم اعشار؛ مقدارهای دقیق‌تر رد می‌شوند تا ذخیره‌سازی شفاف بماند.
  if (Math.abs(v - rounded) > 1e-9) return null;
  return rounded;
}

function parseFormId(v: unknown): FormSeed | null {
  if (typeof v !== "string") return null;
  return OASES_FORMS.find((form) => form.id === v) ?? null;
}

function parseFormRef(v: unknown): FormSeed | null {
  if (!isRecord(v)) return null;
  if (!hasOnlyKeys(v, ["id", "label", "itemCount"])) return null;
  const seed = parseFormId(v.id);
  if (!seed) return null;
  if (v.label !== seed.label || v.itemCount !== seed.itemCount) return null;
  return seed;
}

type SectionScore = { id: string; label: string; score: number };

function parseSections(raw: unknown): SectionScore[] | null {
  if (!Array.isArray(raw) || raw.length !== OASES_SECTIONS.length) return null;
  const sections: SectionScore[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item)) return null;
    if (!hasOnlyKeys(item, ["id", "label", "score"])) return null;
    const seed = OASES_SECTIONS.find((section) => section.id === item.id);
    if (!seed || seen.has(seed.id)) return null;
    seen.add(seed.id);
    if (item.label !== seed.label) return null;
    const score = parseScore(item.score);
    if (score === null) return null;
    sections.push({ id: seed.id, label: seed.label, score });
  }
  if (OASES_SECTIONS.some((section) => !seen.has(section.id))) return null;
  sections.sort(
    (a, b) =>
      OASES_SECTIONS.findIndex((section) => section.id === a.id) -
      OASES_SECTIONS.findIndex((section) => section.id === b.id),
  );
  return sections;
}

export function parseOasesInput(input: unknown): {
  patientId: string;
  form: FormSeed;
  sections: SectionScore[];
  overallScore: number;
  notes: string | null;
} | null {
  if (!isRecord(input)) return null;
  if (
    !hasOnlyKeys(input, [
      "patientId",
      "formId",
      "sections",
      "overallScore",
      "notes",
      "status",
    ])
  ) {
    return null;
  }
  if (input.status !== "FINAL") return null;
  const patientId = parseId(input.patientId);
  if (!patientId) return null;
  const form = parseFormId(input.formId);
  if (!form) return null;
  const sections = parseSections(input.sections);
  if (!sections) return null;
  const overallScore = parseScore(input.overallScore);
  if (overallScore === null) return null;
  const notes = normalizeText(input.notes, 2000);
  if (notes === undefined) return null;
  return { patientId, form, sections, overallScore, notes };
}

export function parseOasesStored(input: unknown): OasesStoredResult | null {
  if (!isRecord(input)) return null;
  if (
    !hasOnlyKeys(input, [
      "key",
      "version",
      "form",
      "sections",
      "overallScore",
      "notes",
      "evaluator",
      "assessedAt",
    ])
  ) {
    return null;
  }
  if (input.key !== "oases" || input.version !== 1) return null;
  const form = parseFormRef(input.form);
  if (!form) return null;
  const sections = parseSections(input.sections);
  if (!sections) return null;
  const overallScore = parseScore(input.overallScore);
  if (overallScore === null) return null;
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

  return {
    key: "oases",
    version: 1,
    form: { id: form.id, label: form.label, itemCount: form.itemCount },
    sections,
    overallScore,
    notes,
    evaluator: {
      clinicianProfileId: profileId,
      clinicianUserId: userId,
      kind: input.evaluator.kind,
    },
    assessedAt: assessedAt.toISOString(),
  };
}

export function buildOasesStored(
  input: {
    patientId: string;
    form: FormSeed;
    sections: SectionScore[];
    overallScore: number;
    notes: string | null;
  },
  evaluator: {
    clinicianProfileId: string;
    clinicianUserId: string;
    kind: "PSYCHOLOGIST" | "PHYSICIAN";
  },
  assessedAt: Date,
): OasesStoredResult {
  return {
    key: "oases",
    version: 1,
    form: { id: input.form.id, label: input.form.label, itemCount: input.form.itemCount },
    sections: input.sections,
    overallScore: input.overallScore,
    notes: input.notes,
    evaluator,
    assessedAt: assessedAt.toISOString(),
  };
}
