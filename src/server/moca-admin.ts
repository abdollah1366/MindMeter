"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { validateMocaContentManifest, type MocaContentManifest } from "@/lib/moca/content";

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function back(params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  redirect(query ? `/admin/moca?${query}` : "/admin/moca");
}

/**
 * واردات امن محتوای مجاز: مانیفست نسخه‌دار اعتبارسنجی و به‌صورت نسخه‌ی جدید
 * (یا به‌روزرسانی مجوز همان نسخه) ذخیره می‌شود. هیچ محتوای بالینی بدون
 * مجوز AUTHORIZED و ارجاع مجوز فعال نمی‌شود.
 */
export async function importMocaContentAction(form: FormData) {
  const admin = await requireAdmin();
  const raw = trimmed(form, "manifestJson", 400_000);
  const licenseReference = trimmed(form, "licenseReference", 200);
  const activate = form.get("activate") === "on";

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    back({ error: "مانیفست JSON معتبر نیست." });
  }
  const manifest = parsed as MocaContentManifest;
  if (licenseReference && !manifest.licenseReference) {
    manifest.licenseReference = licenseReference;
  }
  const validation = validateMocaContentManifest(manifest);
  if (!validation.ok) {
    back({ error: `مانیفست نامعتبر است: ${validation.errors.join(" ")}` });
  }

  const version = await db.$transaction(async (tx) => {
    const row = await tx.mocaAssessmentVersion.upsert({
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
        isActive: false,
      },
      select: { id: true, contentVersion: true },
    });
    for (const item of manifest.items) {
      await tx.mocaAssessmentItem.upsert({
        where: { versionId_key: { versionId: row.id, key: item.key } },
        update: { domain: item.domain, order: item.order, maxScore: item.maxScore, kind: item.kind, stimulusRef: item.stimulusRef },
        create: {
          versionId: row.id,
          key: item.key,
          domain: item.domain,
          order: item.order,
          maxScore: item.maxScore,
          kind: item.kind,
          stimulusRef: item.stimulusRef,
        },
      });
      const existingStimulus = await tx.mocaStimulus.findFirst({
        where: { versionId: row.id, itemKey: item.key },
        select: { id: true },
      });
      if (!existingStimulus) {
        await tx.mocaStimulus.create({
          data: {
            versionId: row.id,
            itemKey: item.key,
            domain: item.domain,
            kind: item.kind === "drawing" ? "DRAWING_PROMPT" : "TEXT",
            contentRef: item.stimulusRef,
            licenseStatus: manifest.licenseStatus,
          },
        });
      }
    }
    if (activate) {
      await tx.mocaAssessmentVersion.updateMany({ where: { isActive: true }, data: { isActive: false } });
      await tx.mocaAssessmentVersion.update({ where: { id: row.id }, data: { isActive: true } });
    }
    return row;
  });

  await audit(admin.id, "moca.content.import", {
    targetType: "MocaAssessmentVersion",
    targetId: version.id,
    meta: { contentVersion: version.contentVersion, licenseStatus: manifest.licenseStatus, approvedForClinicalUse: manifest.approvedForClinicalUse, activate },
  });
  revalidatePath("/admin/moca");
  back({ ok: `نسخه‌ی ${version.contentVersion} وارد شد${activate ? " و فعال شد" : ""}.` });
}

export async function setActiveMocaVersionAction(form: FormData) {
  const admin = await requireAdmin();
  const versionId = trimmed(form, "versionId", 80);
  const version = await db.mocaAssessmentVersion.findUnique({ where: { id: versionId }, select: { id: true, contentVersion: true } });
  if (!version) back({ error: "نسخه‌ی محتوا یافت نشد." });
  await db.$transaction([
    db.mocaAssessmentVersion.updateMany({ where: { isActive: true }, data: { isActive: false } }),
    db.mocaAssessmentVersion.update({ where: { id: versionId }, data: { isActive: true } }),
  ]);
  await audit(admin.id, "moca.content.activate", { targetType: "MocaAssessmentVersion", targetId: versionId, meta: { contentVersion: version.contentVersion } });
  revalidatePath("/admin/moca");
  back({ ok: `نسخه‌ی ${version.contentVersion} فعال شد. توجه: فعال‌شدن نسخه به‌تنهایی حالت بالینی را روشن نمی‌کند؛ پرچم‌های انتشار لازم‌اند.` });
}

