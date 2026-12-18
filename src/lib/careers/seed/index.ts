import { buildGeneralForm, buildSpecializedForms } from "./forms";
import { buildSupportDefinition, buildSupportScoring, SUPPORT_FORM_KEY } from "./support";
import type { SeedForm } from "./support";

export { CAREER_CATEGORIES, CAREER_POSITIONS } from "./positions";
export type { SeedCategory, SeedPosition } from "./positions";
export { SUPPORT_FORM_KEY, BEHAVIORAL_DIMENSION, BEHAVIORAL_FACETS, OPEN_CRITERIA } from "./support";
export type { SeedForm } from "./support";

/** همه‌ی فرم‌های اولیه: فرم ۳۸ سؤالی پشتیبانی، فرم عمومی و ۹ فرم تخصصی. */
export function buildSeedForms(): SeedForm[] {
  const support: SeedForm = {
    key: SUPPORT_FORM_KEY,
    title: "فرم همکاری تیم پشتیبانی و امور اداری",
    description: buildSupportDefinition().description,
    kind: "SUPPORT_LEGACY",
    definition: buildSupportDefinition(),
    scoring: buildSupportScoring(),
  };
  return [support, buildGeneralForm(), ...buildSpecializedForms()];
}
