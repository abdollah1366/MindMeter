import "server-only";
import { db } from "@/lib/db";
import { validateFormDefinition } from "./validation";
import { DEFAULT_SCORE_BANDS, type CareerFormDefinition, type ScoringConfig } from "./types";

export type PublishedVersion = {
  id: string;
  formId: string;
  formKey: string;
  formTitle: string;
  version: number;
  definition: CareerFormDefinition;
  scoring: ScoringConfig;
};

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeScoring(raw: unknown): ScoringConfig {
  const input = raw && typeof raw === "object" ? (raw as Partial<ScoringConfig>) : {};
  const dimensions = Array.isArray(input.dimensions) ? input.dimensions : [];
  const bands = Array.isArray(input.bands) && input.bands.length ? input.bands : DEFAULT_SCORE_BANDS;
  return {
    ruleVersion: typeof input.ruleVersion === "string" && input.ruleVersion.trim() ? input.ruleVersion.trim() : "1",
    dimensions: dimensions.map((d) => ({
      key: String(d.key ?? ""),
      label: String(d.label ?? ""),
      weightPct: Number(d.weightPct),
      ...(d.group ? { group: String(d.group) } : {}),
      ...(d.groupLabel ? { groupLabel: String(d.groupLabel) } : {}),
      ...(d.description ? { description: String(d.description) } : {}),
    })),
    bands: bands.map((b) => ({ key: String(b.key), label: String(b.label), min: Number(b.min), max: Number(b.max), action: String(b.action ?? "") })),
    ignoreAudioInScore: input.ignoreAudioInScore !== false,
  };
}

export async function loadPublishedVersion(formId: string): Promise<PublishedVersion | null> {
  const row = await db.careerFormVersion.findFirst({
    where: { formId, status: "PUBLISHED" },
    orderBy: { version: "desc" },
    include: { form: { select: { key: true, title: true, active: true } } },
  });
  if (!row) return null;
  const definition = parseJson<CareerFormDefinition>(row.definitionJson, { title: row.form.title, description: "", sections: [] });
  if (row.form.key && !definition.key) definition.key = row.form.key;
  const scoring = normalizeScoring(parseJson<unknown>(row.scoringJson, {}));
  return {
    id: row.id,
    formId: row.formId,
    formKey: row.form.key,
    formTitle: row.form.title,
    version: row.version,
    definition,
    scoring,
  };
}

export async function loadPublishedFormByKey(formKey: string): Promise<PublishedVersion | null> {
  const form = await db.careerForm.findUnique({ where: { key: formKey }, select: { id: true, active: true } });
  if (!form || !form.active) return null;
  return loadPublishedVersion(form.id);
}

export async function loadPublishedVersionById(versionId: string): Promise<PublishedVersion | null> {
  const version = await db.careerFormVersion.findUnique({
    where: { id: versionId },
    include: { form: { select: { key: true, title: true } } },
  });
  if (!version || version.status !== "PUBLISHED") return null;
  const definition = parseJson<CareerFormDefinition>(version.definitionJson, { title: version.form.title, description: "", sections: [] });
  if (!definition.key) definition.key = version.form.key;
  const scoring = normalizeScoring(parseJson<unknown>(version.scoringJson, {}));
  return {
    id: version.id,
    formId: version.formId,
    formKey: version.form.key,
    formTitle: version.form.title,
    version: version.version,
    definition,
    scoring,
  };
}

export async function questionIdMap(versionId: string): Promise<Map<string, string>> {
  const rows = await db.careerQuestion.findMany({
    where: { section: { versionId } },
    select: { id: true, key: true },
  });
  return new Map(rows.map((r) => [r.key, r.id]));
}

/**
 * انتشار یک نسخه‌ی جدید تغییرناپذیر از فرم. نسخه‌های قبلی هرگز تغییر نمی‌کنند.
 * ورودی‌ها JSON خام هستند و پیش از ذخیره اعتبارسنجی می‌شوند.
 */
export async function publishFormVersion(
  formId: string,
  input: { definition: unknown; scoring: unknown },
  actorId: string,
): Promise<{ ok: true; versionId: string; version: number } | { ok: false; errors: string[] }> {
  const form = await db.careerForm.findUnique({ where: { id: formId } });
  if (!form) return { ok: false, errors: ["فرم پیدا نشد."] };
  if (!input.definition || typeof input.definition !== "object" || Array.isArray(input.definition)) {
    return { ok: false, errors: ["تعریف فرم باید یک شیء JSON معتبر باشد."] };
  }
  const defInput = input.definition as CareerFormDefinition;
  const definition: CareerFormDefinition = {
    ...defInput,
    key: form.key,
    title: typeof defInput.title === "string" ? defInput.title.trim() : form.title,
    description: typeof defInput.description === "string" ? defInput.description : form.description,
    sections: Array.isArray(defInput.sections) ? defInput.sections : [],
  };
  const scoring = normalizeScoring(input.scoring);
  if (scoring.ignoreAudioInScore !== true) {
    return { ok: false, errors: ["صوت اختیاری نباید در امتیاز اصلی وارد شود؛ مقدار ignoreAudioInScore باید true باشد."] };
  }
  scoring.ignoreAudioInScore = true;
  const errors = validateFormDefinition(definition, scoring);
  if (errors.length) return { ok: false, errors };

  const latest = await db.careerFormVersion.findFirst({ where: { formId }, orderBy: { version: "desc" }, select: { version: true } });
  const nextVersion = (latest?.version ?? 0) + 1;

  try {
    const created = await db.$transaction(async (tx) => {
      const version = await tx.careerFormVersion.create({
        data: {
          formId,
          version: nextVersion,
          status: "PUBLISHED",
          definitionJson: JSON.stringify(definition),
          scoringJson: JSON.stringify(scoring),
          createdById: actorId,
          publishedAt: new Date(),
        },
      });
      for (let si = 0; si < definition.sections.length; si++) {
        const section = definition.sections[si];
        const savedSection = await tx.careerFormSection.create({
          data: { versionId: version.id, key: section.key, title: section.title, description: section.description ?? "", sortOrder: si },
        });
        for (let qi = 0; qi < section.questions.length; qi++) {
          const q = section.questions[qi];
          await tx.careerQuestion.create({
            data: {
              sectionId: savedSection.id,
              key: q.key,
              type: q.type,
              text: q.text,
              helpText: q.helpText ?? null,
              required: q.required ?? false,
              weight: q.weight ?? 1,
              dimensionKey: q.dimensionKey ?? null,
              reverse: q.reverse ?? false,
              orderNumber: q.number ?? null,
              configJson: JSON.stringify({
                placeholder: q.placeholder ?? null,
                min: q.min ?? null,
                max: q.max ?? null,
                step: q.step ?? null,
                minLength: q.minLength ?? null,
                maxLength: q.maxLength ?? null,
                minSelections: q.minSelections ?? null,
                maxSelections: q.maxSelections ?? null,
                scaleLabels: q.scaleLabels ?? null,
                skills: q.skills ?? null,
                privacyNote: q.privacyNote ?? null,
              }),
              aiCriteriaJson: JSON.stringify(q.aiCriteria ?? []),
              visibilityJson: JSON.stringify(q.visibility ?? []),
              active: q.active !== false,
              sortOrder: qi,
              options: {
                create: (q.options ?? []).map((o, oi) => ({
                  key: o.id,
                  label: o.label,
                  score: o.score,
                  rationale: o.rationale ?? null,
                  sortOrder: oi,
                  active: o.active !== false,
                })),
              },
            },
          });
        }
      }
      await tx.careerAssessmentDimension.createMany({
        data: scoring.dimensions.map((d, i) => ({
          versionId: version.id,
          key: d.key,
          label: d.label,
          weightPct: d.weightPct,
          sortOrder: i,
          configJson: JSON.stringify({ group: d.group ?? null, groupLabel: d.groupLabel ?? null, description: d.description ?? null }),
        })),
      });
      await tx.careerScoringRule.create({
        data: { versionId: version.id, ruleVersion: scoring.ruleVersion, configJson: JSON.stringify(scoring), active: true },
      });
      await tx.careerForm.update({ where: { id: formId }, data: { title: definition.title, description: definition.description, updatedAt: new Date() } });
      return version;
    });
    return { ok: true, versionId: created.id, version: created.version };
  } catch (error) {
    console.error("publishFormVersion failed", error);
    return { ok: false, errors: ["ذخیره‌ی نسخه‌ی فرم انجام نشد."] };
  }
}
