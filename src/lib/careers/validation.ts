/**
 * اعتبارسنجی خالص فرم‌های همکاری، قواعد نمایش شرطی و تعریف فرم.
 * هیچ وابستگی به دیتابیس یا مرورگر ندارد.
 */
import {
  CAREER_QUESTION_TYPES,
  DEFAULT_SCORE_BANDS,
  type CareerAnswerValue,
  type CareerAnswers,
  type CareerFieldErrors,
  type CareerFormDefinition,
  type CareerQuestionDef,
  type CareerQuestionType,
  type ScoringConfig,
  type VisibilityRule,
} from "./types";

export function isQuestionActive(q: CareerQuestionDef): boolean {
  return q.active !== false;
}

function isFilled(value: CareerAnswerValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function compareRule(rule: VisibilityRule, answers: CareerAnswers): boolean {
  const actual = answers[rule.questionKey];
  switch (rule.operator) {
    case "answered":
      return isFilled(actual);
    case "notAnswered":
      return !isFilled(actual);
    case "equals":
      if (Array.isArray(actual)) return actual.includes(String(rule.value ?? ""));
      return String(actual ?? "") === String(rule.value ?? "");
    case "notEquals":
      if (Array.isArray(actual)) return !actual.includes(String(rule.value ?? ""));
      return String(actual ?? "") !== String(rule.value ?? "");
    case "includes": {
      const needle = String(rule.value ?? "");
      if (Array.isArray(actual)) return actual.includes(needle);
      if (typeof actual === "string") return actual.includes(needle);
      if (typeof actual === "object" && actual) return needle in actual;
      return false;
    }
    default:
      return false;
  }
}

/** همه‌ی قواعد نمایش باید برقرار باشند (AND). نبود قاعده یعنی نمایش. */
export function isQuestionVisible(q: CareerQuestionDef, answers: CareerAnswers): boolean {
  const rules = q.visibility ?? [];
  if (!rules.length) return true;
  return rules.every((rule) => compareRule(rule, answers));
}

/** همه‌ی سؤالات فعال و قابل مشاهده به ترتیب فرم. */
export function visibleQuestions(def: CareerFormDefinition, answers: CareerAnswers): { sectionKey: string; sectionIndex: number; question: CareerQuestionDef }[] {
  const out: { sectionKey: string; sectionIndex: number; question: CareerQuestionDef }[] = [];
  def.sections.forEach((section, sectionIndex) => {
    for (const question of section.questions) {
      if (!isQuestionActive(question)) continue;
      if (!isQuestionVisible(question, answers)) continue;
      out.push({ sectionKey: section.key, sectionIndex, question });
    }
  });
  return out;
}

export function allQuestions(def: CareerFormDefinition): CareerQuestionDef[] {
  return def.sections.flatMap((s) => s.questions);
}

export function findQuestion(def: CareerFormDefinition, key: string): CareerQuestionDef | undefined {
  for (const section of def.sections) {
    const found = section.questions.find((q) => q.key === key);
    if (found) return found;
  }
  return undefined;
}

function optionsOf(q: CareerQuestionDef) {
  return (q.options ?? []).filter((o) => o.active !== false);
}

function validateSkillRating(q: CareerQuestionDef, value: unknown, errors: CareerFieldErrors) {
  const skills = (q.skills ?? []).filter((s) => s.key);
  if (!skills.length) {
    errors[q.key] = "این سؤال مهارتی تنظیم نشده است.";
    return undefined;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    if (q.required) errors[q.key] = "میزان تسلط خود را در همه‌ی موارد مشخص کنید.";
    return undefined;
  }
  const input = value as Record<string, unknown>;
  const out: Record<string, number> = {};
  let any = false;
  let missing = false;
  for (const skill of skills) {
    const raw = input[skill.key];
    if (raw === undefined || raw === null || raw === "") {
      missing = true;
      continue;
    }
    const n = typeof raw === "number" ? raw : Number(raw);
    const min = skill.min ?? q.min ?? 1;
    const max = skill.max ?? q.max ?? 5;
    if (!Number.isFinite(n) || n < min || n > max) {
      errors[q.key] = `امتیاز «${skill.label}» باید عددی بین ${min} تا ${max} باشد.`;
      return undefined;
    }
    out[skill.key] = n;
    any = true;
  }
  if (q.required && missing) {
    errors[q.key] = "میزان تسلط خود را در همه‌ی موارد مشخص کنید.";
    return undefined;
  }
  return any ? out : undefined;
}

/**
 * اعتبارسنجی پاسخ‌ها بر اساس تعریف نسخه‌ی فرم.
 * فایل‌ها و صوت در این تابع بررسی نمی‌شوند (در سرور با FormData کنترل می‌شوند).
 */
export function validateAnswers(
  def: CareerFormDefinition,
  rawAnswers: CareerAnswers,
): { ok: boolean; errors: CareerFieldErrors; cleaned: CareerAnswers } {
  const errors: CareerFieldErrors = {};
  const cleaned: CareerAnswers = {};

  for (const section of def.sections) {
    for (const q of section.questions) {
      if (!isQuestionActive(q)) continue;
      if (!isQuestionVisible(q, rawAnswers)) continue;
      const value = rawAnswers[q.key];

      if (q.type === "AUDIO" || q.type === "FILE") {
        // فایل‌ها جداگانه و در سمت سرور بررسی می‌شوند؛ در پاسخ متنی ذخیره نمی‌شوند.
        continue;
      }

      if (q.type === "MULTI_CHOICE") {
        const active = new Map(optionsOf(q).map((o) => [o.id, o]));
        const list = Array.isArray(value) ? [...new Set(value.map(String))] : [];
        if (!list.length) {
          if (q.required) errors[q.key] = "حداقل یک گزینه را انتخاب کنید.";
          continue;
        }
        if (list.some((id) => !active.has(id))) {
          errors[q.key] = "گزینه‌ی انتخاب‌شده معتبر نیست.";
          continue;
        }
        const minSel = Math.max(q.required ? 1 : 0, q.minSelections ?? 0);
        const maxSel = q.maxSelections ?? active.size;
        if (list.length < minSel) {
          errors[q.key] = `حداقل ${minSel} گزینه را انتخاب کنید.`;
          continue;
        }
        if (list.length > maxSel) {
          errors[q.key] = `حداکثر ${maxSel} گزینه قابل انتخاب است.`;
          continue;
        }
        cleaned[q.key] = list;
        continue;
      }

      if (q.type === "SINGLE_CHOICE" || q.type === "FOUR_OPTION" || q.type === "YES_NO") {
        const active = optionsOf(q);
        const id = value === null || value === undefined ? "" : String(value);
        if (!id) {
          if (q.required) errors[q.key] = "یک گزینه را انتخاب کنید.";
          continue;
        }
        if (!active.some((o) => o.id === id)) {
          errors[q.key] = "گزینه‌ی انتخاب‌شده معتبر نیست.";
          continue;
        }
        cleaned[q.key] = id;
        continue;
      }

      if (q.type === "LIKERT_5") {
        if (value === null || value === undefined || value === "") {
          if (q.required) errors[q.key] = "یکی از گزینه‌های طیف را انتخاب کنید.";
          continue;
        }
        const n = typeof value === "number" ? value : Number(value);
        if (!Number.isInteger(n) || n < 1 || n > 5) {
          errors[q.key] = "پاسخ باید عددی صحیح بین ۱ تا ۵ باشد.";
          continue;
        }
        cleaned[q.key] = n;
        continue;
      }

      if (q.type === "NUMERIC_SCALE") {
        if (value === null || value === undefined || value === "") {
          if (q.required) errors[q.key] = "مقدار عددی را وارد کنید.";
          continue;
        }
        const n = typeof value === "number" ? value : Number(value);
        const min = q.min ?? 1;
        const max = q.max ?? 5;
        if (!Number.isFinite(n) || n < min || n > max) {
          errors[q.key] = `مقدار باید عددی بین ${min} تا ${max} باشد.`;
          continue;
        }
        cleaned[q.key] = n;
        continue;
      }

      if (q.type === "SKILL_RATING") {
        const result = validateSkillRating(q, value, errors);
        if (result) cleaned[q.key] = result;
        continue;
      }

      if (q.type === "TEXT" || q.type === "TEXTAREA") {
        const text = typeof value === "string" ? value.trim() : value === null || value === undefined ? "" : String(value).trim();
        if (!text) {
          if (q.required) errors[q.key] = "پاسخ این سؤال الزامی است.";
          continue;
        }
        if (q.maxLength && text.length > q.maxLength) {
          errors[q.key] = `پاسخ حداکثر ${q.maxLength} نویسه می‌تواند باشد.`;
          continue;
        }
        if (q.minLength && text.length < q.minLength) {
          errors[q.key] = `پاسخ حداقل ${q.minLength} نویسه می‌تواند باشد.`;
          continue;
        }
        cleaned[q.key] = text;
        continue;
      }

      // نوع ناشناخته
      errors[q.key] = "نوع سؤال در تعریف فرم معتبر نیست.";
    }
  }

  return { ok: Object.keys(errors).length === 0, errors, cleaned };
}

export function isQuestionType(value: string): value is CareerQuestionType {
  return (CAREER_QUESTION_TYPES as readonly string[]).includes(value);
}

function isScoringType(type: CareerQuestionType) {
  return ["SINGLE_CHOICE", "MULTI_CHOICE", "FOUR_OPTION", "YES_NO", "LIKERT_5", "NUMERIC_SCALE", "SKILL_RATING", "TEXT", "TEXTAREA"].includes(type);
}

/**
 * اعتبارسنجی تعریف فرم پیش از ذخیره‌ی پیش‌نویس یا انتشار.
 * خطاها به فارسی برگردانده می‌شوند تا در فرم‌ساز نمایش داده شوند.
 */
export function validateFormDefinition(def: CareerFormDefinition, scoring?: ScoringConfig): string[] {
  const errors: string[] = [];
  if (!def.title?.trim()) errors.push("عنوان فرم الزامی است.");
  if (!Array.isArray(def.sections) || def.sections.length === 0) {
    errors.push("فرم باید حداقل یک بخش داشته باشد.");
    return errors;
  }

  const sectionKeys = new Set<string>();
  const questionKeys = new Set<string>();
  const all: CareerQuestionDef[] = [];

  for (const [si, section] of def.sections.entries()) {
    if (!section.key?.trim()) errors.push(`بخش ${si + 1}: کلید بخش الزامی است.`);
    if (sectionKeys.has(section.key)) errors.push(`کلید بخش «${section.key}» تکراری است.`);
    sectionKeys.add(section.key);
    if (!section.title?.trim()) errors.push(`بخش ${si + 1}: عنوان بخش الزامی است.`);
    if (!Array.isArray(section.questions) || section.questions.length === 0) {
      errors.push(`بخش «${section.title || si + 1}»: حداقل یک سؤال لازم است.`);
      continue;
    }
    for (const q of section.questions) {
      const where = `سؤال «${q.text || q.key || "بدون کلید"}»`;
      if (!q.key?.trim()) errors.push(`بخش «${section.title}»: کلید سؤال الزامی است.`);
      else if (questionKeys.has(q.key)) errors.push(`کلید سؤال «${q.key}» تکراری است.`);
      else questionKeys.add(q.key);
      if (!q.text?.trim()) errors.push(`کلید ${q.key}: متن سؤال الزامی است.`);
      if (!isQuestionType(q.type)) {
        errors.push(`${where}: نوع سؤال معتبر نیست.`);
        continue;
      }
      if (q.weight !== undefined && (!Number.isFinite(q.weight) || q.weight <= 0)) {
        errors.push(`${where}: وزن سؤال باید عددی بزرگ‌تر از صفر باشد.`);
      }
      if (q.dimensionKey && q.dimensionKey.trim() && !scoring) {
        errors.push(`${where}: مؤلفه‌ی امتیازدهی تعریف شده اما قواعد امتیازدهی ارسال نشده است.`);
      }
      if (["SINGLE_CHOICE", "MULTI_CHOICE", "FOUR_OPTION", "YES_NO"].includes(q.type)) {
        const opts = q.options ?? [];
        const active = opts.filter((o) => o.active !== false);
        if (active.length < 2) errors.push(`${where}: حداقل دو گزینه‌ی فعال لازم است.`);
        if (q.type === "FOUR_OPTION" && active.length !== 4) errors.push(`${where}: سؤال چهارگزینه‌ای باید دقیقاً چهار گزینه‌ی فعال داشته باشد.`);
        if (q.type === "YES_NO" && (active.length !== 2 || !active.some((o) => o.id === "yes") || !active.some((o) => o.id === "no"))) {
          errors.push(`${where}: سؤال بله/خیر باید گزینه‌های yes و no داشته باشد.`);
        }
        const ids = new Set<string>();
        for (const o of opts) {
          if (!o.id?.trim()) errors.push(`${where}: شناسه‌ی گزینه الزامی است.`);
          else if (ids.has(o.id)) errors.push(`${where}: شناسه‌ی گزینه «${o.id}» تکراری است.`);
          ids.add(o.id);
          if (!o.label?.trim()) errors.push(`${where}: متن گزینه‌ی «${o.id || "؟"}» الزامی است.`);
          if (!Number.isFinite(o.score)) errors.push(`${where}: امتیاز گزینه‌ی «${o.label || o.id}» باید عدد باشد.`);
        }
      }
      if (q.type === "NUMERIC_SCALE") {
        const min = q.min ?? 1;
        const max = q.max ?? 5;
        if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) errors.push(`${where}: بازه‌ی طیف عددی نامعتبر است.`);
      }
      if (q.type === "SKILL_RATING") {
        const skills = q.skills ?? [];
        if (!skills.length) errors.push(`${where}: حداقل یک مهارت برای ماتریس مهارت لازم است.`);
        const sKeys = new Set<string>();
        for (const s of skills) {
          if (!s.key?.trim() || !s.label?.trim()) errors.push(`${where}: کلید و عنوان هر مهارت الزامی است.`);
          if (sKeys.has(s.key)) errors.push(`${where}: کلید مهارت «${s.key}» تکراری است.`);
          sKeys.add(s.key);
        }
      }
      if (q.aiAnalysis) {
        if (!["TEXT", "TEXTAREA"].includes(q.type)) errors.push(`${where}: تحلیل هوشمند فقط برای پاسخ‌های تشریحی/متنی پشتیبانی می‌شود.`);
        const cKeys = new Set<string>();
        for (const c of q.aiCriteria ?? []) {
          if (!c.key?.trim() || !c.label?.trim()) errors.push(`${where}: کلید و عنوان معیار تحلیل الزامی است.`);
          if (cKeys.has(c.key)) errors.push(`${where}: کلید معیار «${c.key}» تکراری است.`);
          cKeys.add(c.key);
        }
        if (!(q.aiCriteria ?? []).length) errors.push(`${where}: برای تحلیل هوشمند حداقل یک معیار لازم است.`);
      }
      if (q.visibility?.length) {
        for (const rule of q.visibility) {
          if (!rule.questionKey) errors.push(`${where}: سؤال مرجع در نمایش شرطی مشخص نشده است.`);
        }
      }
      all.push(q);
    }
  }

  // ارجاع نمایش شرطی باید به سؤال موجود در همان فرم باشد (نه خودش)
  for (const q of all) {
    for (const rule of q.visibility ?? []) {
      if (rule.questionKey === q.key) errors.push(`سؤال «${q.key}»: نمایش شرطی نمی‌تواند به خود سؤال وابسته باشد.`);
      else if (rule.questionKey && !questionKeys.has(rule.questionKey)) {
        errors.push(`سؤال «${q.key}»: سؤال مرجع نمایش شرطی «${rule.questionKey}» در فرم وجود ندارد.`);
      }
    }
  }

  if (scoring) {
    if (!scoring.ruleVersion?.trim()) errors.push("نسخه‌ی قواعد امتیازدهی الزامی است.");
    if (!Array.isArray(scoring.dimensions)) errors.push("فهرست مؤلفه‌های امتیازدهی نامعتبر است.");
    else if (scoring.dimensions.length > 0) {
      const dimKeys = new Set<string>();
      let sum = 0;
      for (const d of scoring.dimensions) {
        if (!d.key?.trim() || !d.label?.trim()) errors.push("کلید و عنوان هر مؤلفه‌ی امتیازدهی الزامی است.");
        if (dimKeys.has(d.key)) errors.push(`کلید مؤلفه‌ی «${d.key}» تکراری است.`);
        dimKeys.add(d.key);
        if (!Number.isFinite(d.weightPct) || d.weightPct <= 0) errors.push(`وزن مؤلفه‌ی «${d.label || d.key}» باید بزرگ‌تر از صفر باشد.`);
        sum += Number.isFinite(d.weightPct) ? d.weightPct : 0;
      }
      if (Math.abs(sum - 100) > 0.01) errors.push(`مجموع وزن مؤلفه‌ها باید دقیقاً ۱۰۰ درصد باشد (فعلی: ${Math.round(sum * 100) / 100}).`);
      for (const q of all) {
        if (q.dimensionKey && q.dimensionKey.trim() && !dimKeys.has(q.dimensionKey)) {
          errors.push(`سؤال «${q.key}»: مؤلفه‌ی «${q.dimensionKey}» در قواعد امتیازدهی تعریف نشده است.`);
        }
        for (const s of q.skills ?? []) {
          if (s.dimensionKey && s.dimensionKey.trim() && !dimKeys.has(s.dimensionKey)) {
            errors.push(`سؤال «${q.key}»: مؤلفه‌ی مهارت «${s.dimensionKey}» تعریف نشده است.`);
          }
        }
      }
    }
    if (scoring.ignoreAudioInScore === false) errors.push("صوت اختیاری نباید در امتیاز اصلی وارد شود؛ گزینه‌ی ignoreAudioInScore باید true باشد.");
    const bands = scoring.bands ?? [];
    if (bands.length) {
      for (const b of bands) {
        if (!b.key?.trim() || !b.label?.trim()) errors.push("کلید و برچسب هر بازه‌ی امتیاز الزامی است.");
        if (!Number.isFinite(b.min) || !Number.isFinite(b.max) || b.max <= b.min) errors.push(`بازه‌ی «${b.label || b.key}» نامعتبر است.`);
      }
    }
  }

  // اطمینان از اینکه سؤال امتیازدهی‌شونده‌ی بدون مؤلفه در فرم وجود ندارد؟ مجاز است (بدون امتیاز می‌ماند) اما اطلاع‌رسانی می‌شود.
  for (const q of all) {
    if (isScoringType(q.type) && !q.dimensionKey && q.type !== "SKILL_RATING" && !(q.skills ?? []).some((s) => s.dimensionKey)) {
      // سؤال بدون مؤلفه معتبر است (فقط اطلاعاتی)؛ خطا نیست.
    }
  }
  return errors;
}

export function defaultScoringConfig(): ScoringConfig {
  return { ruleVersion: "1", dimensions: [], bands: DEFAULT_SCORE_BANDS, ignoreAudioInScore: true };
}
