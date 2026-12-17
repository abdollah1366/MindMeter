"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { validateMocaContentManifest, type MocaContentManifest } from "@/lib/moca/content";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, basename } from "node:path";
import { createHash } from "node:crypto";
import { ALL_MULTIMEDIA_ENTRIES, sanitizeSvg, sniffImageKind } from "@/lib/moca/multimedia";
import { sniffAudio } from "@/lib/applicant";
import { UPLOAD_DIR } from "@/lib/uploads";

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
  const admin = await requireAdminModule("moca");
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
  const admin = await requireAdminModule("moca");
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

/**
 * آپلود دارایی چندرسانه‌ای ثبت‌شده (فاز ۷): فقط شناسه‌های مانیفست پذیرفته می‌شوند و
 * فایل دقیقاً با نام ثبت‌شده ذخیره می‌شود (نام دلخواه آپلودر مسیر را عوض نمی‌کند).
 * دارایی بالینی فقط در فضای خصوصی uploads/moca-authorized می‌رود؛ فرمت از روی
 * بایت‌های واقعی فایل سنجیده می‌شود. همه‌ی آپلودها ممیزی می‌شوند.
 */
export async function uploadMocaMediaAssetAction(form: FormData) {
  const admin = await requireAdminModule("moca");
  const assetId = trimmed(form, "assetId", 140);
  const licenseReference = trimmed(form, "licenseReference", 200);
  const entry = ALL_MULTIMEDIA_ENTRIES.find((candidate) => candidate.assetId === assetId);
  if (!entry) back({ error: "شناسه‌ی دارایی در مانیفست یافت نشد." });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) back({ error: "فایلی انتخاب نشده است." });
  const maxBytes = entry.assetType === "image" ? 10 * 1024 * 1024 : 25 * 1024 * 1024;
  if (file.size > maxBytes) back({ error: `حجم فایل از سقف ${entry.assetType === "image" ? "۱۰" : "۲۵"}MB بیشتر است.` });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const registeredExt = basename(entry.filePath).split(".").pop()?.toLowerCase() ?? "";
  if (entry.assetType === "image") {
    const kind = sniffImageKind(bytes);
    const expected = registeredExt === "webp" ? "webp" : registeredExt === "png" ? "png" : "svg";
    if (kind !== expected) {
      back({ error: `فرمت واقعی فایل (${kind ?? "ناشناخته"}) با پسوند ثبت‌شده‌ی .${registeredExt} نمی‌خواند؛ تبدیل لازم است.` });
    }
  } else {
    const sniffed = sniffAudio(bytes);
    if (!sniffed || sniffed.ext !== registeredExt) {
      back({ error: `فرمت واقعی صوت (${sniffed?.ext ?? "ناشناخته"}) با پسوند ثبت‌شده‌ی .${registeredExt} نمی‌خواند.` });
    }
  }

  let toWrite: Uint8Array = bytes;
  if (registeredExt === "svg") {
    const text = new TextDecoder("utf-8").decode(bytes);
    const sanitized = sanitizeSvg(text);
    if (!sanitized.ok) back({ error: "فایل SVG معتبر نیست یا پاک‌سازی ممکن نشد؛ آپلود رد شد." });
    toWrite = new TextEncoder().encode(sanitized.svg);
  }
  const destination = entry.filePath.startsWith("/moca-assets/")
    ? join(process.cwd(), "public", entry.filePath)
    : join(UPLOAD_DIR, entry.filePath);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, toWrite);
  const hash = createHash("sha256").update(toWrite).digest("hex");
  await audit(admin.id, "moca.asset.upload", {
    targetType: "MocaMultimediaAsset",
    targetId: entry.assetId,
    meta: { usage: entry.usage, licenseReference: licenseReference || null, bytes: bytes.length, sha256: hash },
  });
  revalidatePath("/admin/moca");
  back({
    ok: `دارایی ${entry.assetId} ذخیره شد (SHA-256: ${hash.slice(0, 12)}…). توجه: آپلود به‌تنهایی مجوز بالینی نمی‌سازد؛ مانیفست و پرچم‌های انتشار جداگانه لازم‌اند.`,
  });
}

