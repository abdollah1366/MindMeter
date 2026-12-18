/**
 * seed افزایشی سامانه‌ی فرصت‌های همکاری.
 * - دسته‌بندی‌ها و فرم‌ها/نسخه‌های منتشرشده را در صورت نبود ایجاد می‌کند.
 * - موقعیت‌های موجود را بازنویسی نمی‌کند تا تغییرات مدیر حفظ شود.
 * - هیچ داده‌ی قدیمی JobApplication را تغییر نمی‌دهد.
 *
 * اجرا: DATABASE_URL=file:./dev.db npm run seed:careers
 */
import { db } from "../src/lib/db";
import { validateFormDefinition } from "../src/lib/careers/validation";
import { buildSeedForms, CAREER_CATEGORIES, CAREER_POSITIONS } from "../src/lib/careers/seed";

async function main() {
  const forms = buildSeedForms();
  for (const f of forms) {
    const errors = validateFormDefinition(f.definition, f.scoring);
    if (errors.length) {
      throw new Error(`تعریف فرم ${f.key} نامعتبر است:\n- ${errors.join("\n- ")}`);
    }
  }

  for (const c of CAREER_CATEGORIES) {
    await db.careerCategory.upsert({
      where: { slug: c.slug },
      create: { slug: c.slug, title: c.title, description: c.description, icon: c.icon, sortOrder: c.sortOrder, active: true },
      update: {},
    });
  }

  for (const f of forms) {
    let form = await db.careerForm.findUnique({ where: { key: f.key }, include: { versions: true } });
    if (!form) {
      form = await db.careerForm.create({
        data: { key: f.key, title: f.title, description: f.description, kind: f.kind, active: true },
        include: { versions: true },
      });
    }
    if (form.versions.length > 0) continue; // نسخه‌های منتشرشده تغییرناپذیرند

    const version = await db.careerFormVersion.create({
      data: {
        formId: form.id,
        version: 1,
        status: "PUBLISHED",
        definitionJson: JSON.stringify(f.definition),
        scoringJson: JSON.stringify(f.scoring),
        publishedAt: new Date(),
      },
    });

    for (let si = 0; si < f.definition.sections.length; si++) {
      const section = f.definition.sections[si];
      const savedSection = await db.careerFormSection.create({
        data: { versionId: version.id, key: section.key, title: section.title, description: section.description ?? "", sortOrder: si },
      });
      for (let qi = 0; qi < section.questions.length; qi++) {
        const q = section.questions[qi];
        const config = {
          helpText: q.helpText ?? null,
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
          profileKey: q.profileKey ?? null,
          attachmentKind: q.attachmentKind ?? null,
          allowTextAlternative: q.allowTextAlternative ?? null,
          shuffleOptions: q.shuffleOptions ?? null,
          privacyNote: q.privacyNote ?? null,
          number: q.number ?? null,
        };
        await db.careerQuestion.create({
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
            configJson: JSON.stringify(config),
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

    await db.careerAssessmentDimension.createMany({
      data: f.scoring.dimensions.map((d, i) => ({
        versionId: version.id,
        key: d.key,
        label: d.label,
        weightPct: d.weightPct,
        sortOrder: i,
        configJson: JSON.stringify({ group: d.group ?? null, groupLabel: d.groupLabel ?? null, description: d.description ?? null }),
      })),
    });
    await db.careerScoringRule.create({
      data: { versionId: version.id, ruleVersion: f.scoring.ruleVersion, configJson: JSON.stringify(f.scoring), active: true },
    });
    console.log(`✓ فرم ${f.key} نسخه ۱ منتشر شد (${f.definition.sections.reduce((n, s) => n + s.questions.length, 0)} سؤال)`);
  }

  const categories = await db.careerCategory.findMany({ select: { id: true, slug: true } });
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));
  const formRows = await db.careerForm.findMany({ select: { id: true, key: true } });
  const formByKey = new Map(formRows.map((f) => [f.key, f.id]));

  let created = 0;
  for (const p of CAREER_POSITIONS) {
    const exists = await db.careerPosition.findUnique({ where: { slug: p.slug }, select: { id: true } });
    if (exists) continue;
    const categoryId = categoryBySlug.get(p.categorySlug);
    const formId = formByKey.get(p.formKey);
    if (!categoryId) throw new Error(`دسته‌بندی ${p.categorySlug} پیدا نشد`);
    if (!formId) throw new Error(`فرم ${p.formKey} پیدا نشد`);
    await db.careerPosition.create({
      data: {
        slug: p.slug,
        title: p.title,
        categoryId,
        formId,
        icon: p.icon,
        summary: p.summary,
        duties: p.duties,
        requirements: p.requirements,
        skills: p.skills,
        cooperationTypes: JSON.stringify(p.cooperationTypes),
        paymentModels: JSON.stringify(p.paymentModels),
        paymentTerms: p.paymentTerms,
        remotePolicy: p.remotePolicy,
        capacity: p.capacity,
        status: p.status,
        active: true,
        featured: p.featured,
        sortOrder: p.sortOrder,
      },
    });
    created++;
  }

  console.log(`✓ ${CAREER_CATEGORIES.length} دسته‌بندی، ${forms.length} فرم و ${created} موقعیت جدید ثبت شد.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
