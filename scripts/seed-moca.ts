/**
 * ثبت نسخه‌ی نمایشی MoCA در دیتابیس: `npm run seed:moca`
 *
 * فقط اسکلت نسخه (مانیفست DEMO_ONLY + قلم‌ها + محرک‌های خالی) ساخته می‌شود؛
 * هیچ داده‌ی بیمار و هیچ محتوای واقعی آزمون وارد نمی‌شود. اجرای چندباره امن است.
 */
import { PrismaClient } from "@prisma/client";

import { DEMO_MOKA_MANIFEST, validateMocaContentManifest } from "../src/lib/moca/content";

const db = new PrismaClient();

async function main() {
  const validation = validateMocaContentManifest(DEMO_MOKA_MANIFEST);
  if (!validation.ok) {
    throw new Error(`مانیفست نمایشی نامعتبر است: ${validation.errors.join(" ")}`);
  }
  const manifest = validation.manifest;

  const version = await db.mocaAssessmentVersion.upsert({
    where: { contentVersion: manifest.contentVersion },
    update: {
      language: manifest.language,
      licenseStatus: manifest.licenseStatus,
      licenseReference: manifest.licenseReference,
      approvedForClinicalUse: manifest.approvedForClinicalUse,
      approvedForResearchUse: manifest.approvedForResearchUse,
      manifestJson: JSON.stringify(manifest),
      scoringJson: JSON.stringify(manifest.scoring),
    },
    create: {
      contentVersion: manifest.contentVersion,
      language: manifest.language,
      licenseStatus: manifest.licenseStatus,
      licenseReference: manifest.licenseReference,
      approvedForClinicalUse: manifest.approvedForClinicalUse,
      approvedForResearchUse: manifest.approvedForResearchUse,
      manifestJson: JSON.stringify(manifest),
      scoringJson: JSON.stringify(manifest.scoring),
      isActive: true,
    },
  });

  for (const item of manifest.items) {
    await db.mocaAssessmentItem.upsert({
      where: { versionId_key: { versionId: version.id, key: item.key } },
      update: { domain: item.domain, order: item.order, maxScore: item.maxScore, kind: item.kind, stimulusRef: item.stimulusRef },
      create: {
        versionId: version.id,
        key: item.key,
        domain: item.domain,
        order: item.order,
        maxScore: item.maxScore,
        kind: item.kind,
        stimulusRef: item.stimulusRef,
      },
    });
    const existingStimulus = await db.mocaStimulus.findFirst({
      where: { versionId: version.id, itemKey: item.key },
      select: { id: true },
    });
    if (!existingStimulus) {
      await db.mocaStimulus.create({
        data: {
          versionId: version.id,
          itemKey: item.key,
          domain: item.domain,
          kind: item.kind === "drawing" ? "DRAWING_PROMPT" : "TEXT",
          contentRef: null,
          licenseStatus: manifest.licenseStatus,
        },
      });
    }
  }

  console.log("✅ نسخه‌ی نمایشی MoCA ثبت شد.");
  console.log(`   contentVersion: ${version.contentVersion} (${version.id})`);
  console.log(`   وضعیت مجوز: ${version.licenseStatus} — بالینی: ${version.approvedForClinicalUse ? "مجاز" : "غیرفعال"}`);
  console.log(`   قلم‌ها: ${manifest.items.length} (بدون محرک واقعی؛ stimulusRef=null)`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
