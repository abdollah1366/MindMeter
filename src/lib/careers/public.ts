/**
 * آماده‌سازی تعریف فرم برای نمایش در کلاینت.
 * وزن‌ها، معیارهای هوشمند، کلیدواژه‌ها و امتیاز گزینه‌ها هرگز به مرورگر ارسال نمی‌شوند.
 */
import type { CareerFormDefinition, CareerQuestionDef } from "./types";

function publicQuestion(q: CareerQuestionDef): CareerQuestionDef {
  return {
    key: q.key,
    number: q.number,
    type: q.type,
    text: q.text,
    helpText: q.helpText,
    placeholder: q.placeholder,
    required: q.required,
    // امتیاز و rationale گزینه‌ها داخلی است؛ مقدار نمایشی صفر جایگزین می‌شود.
    options: q.options?.map((o) => ({ id: o.id, label: o.label, active: o.active, score: 0 })),
    min: q.min,
    max: q.max,
    step: q.step,
    minLength: q.minLength,
    maxLength: q.maxLength,
    minSelections: q.minSelections,
    maxSelections: q.maxSelections,
    scaleLabels: q.scaleLabels,
    skills: q.skills?.map((s) => ({ key: s.key, label: s.label, min: s.min, max: s.max })),
    visibility: q.visibility,
    active: q.active,
    shuffleOptions: q.shuffleOptions,
    privacyNote: q.privacyNote,
  };
}

export function toPublicFormDefinition(def: CareerFormDefinition): CareerFormDefinition {
  return {
    key: def.key,
    title: def.title,
    description: def.description,
    instructions: def.instructions,
    estimatedMinutes: def.estimatedMinutes,
    sections: def.sections.map((s) => ({
      key: s.key,
      title: s.title,
      description: s.description,
      questions: s.questions.map(publicQuestion),
    })),
    applicationConsentText: def.applicationConsentText,
    aiConsentText: def.aiConsentText,
    audioConsentText: def.audioConsentText,
    talentPoolConsentText: def.talentPoolConsentText,
  };
}
