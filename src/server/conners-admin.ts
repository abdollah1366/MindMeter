"use server";

/**
 * اکشن‌های مدیریت کانرز (ماژول conners):
 * وضعیت مجوز، تأیید متخصص، گیت فعال‌سازی fail-closed، اسناد مرجع خصوصی،
 * قیمت و مجموعه‌های هنجار. تا تحقق همه موانع، فعال‌سازی عمومی ممکن نیست.
 */

import { db } from "@/lib/db";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { toEnglishDigits } from "@/lib/validation";
import { toPersianDigits } from "@/lib/scoring";
import { deleteUpload, saveUpload } from "@/lib/uploads";
import { isConnersSlug } from "@/lib/conners/types";
import {
  CONNERS_LICENSE_SETTING_PREFIX,
  CONNERS_SPECIALIST_SETTING_PREFIX,
  connersActivationBlockers,
  getConnersGateState,
  saveCaarsSvItemTexts,
  saveConnersItemTexts,
  seedDemoConnersNorms,
} from "@/lib/conners/conners.server";
import type { ConnersActionState } from "@/server/conners";

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}
function clamp(v: string, max: number): string {
  return v.slice(0, max);
}
function fail(message: string): ConnersActionState {
  return { ok: false, error: message };
}

async function setSetting(key: string, value: string): Promise<void> {
  await db.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function setConnersLicenseStatusAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const slug = str(form, "testSlug");
    if (!isConnersSlug(slug)) return fail("فرم معتبر نیست.");
    const status = str(form, "licenseStatus") === "AUTHORIZED" ? "AUTHORIZED" : "DEMO_ONLY";
    const note = clamp(str(form, "licenseNote"), 1000);
    if (status === "AUTHORIZED" && note.length < 10) {
      return fail("برای ثبت مجوز انتشار، مرجع مجوز (مثلاً شماره قرارداد/مجوز ناشر) را حداقل ۱۰ نویسه بنویسید.");
    }
    await setSetting(`${CONNERS_LICENSE_SETTING_PREFIX}${slug}`, status);
    if (note) await setSetting(`connersLicenseNote:${slug}`, note);
    await db.connersNormSet.updateMany({ where: { testSlug: slug }, data: { licenseStatus: status } });
    await audit(admin.id, "conners.license.update", { targetType: "ConnersTest", targetId: slug, meta: { status } });
    return { ok: true, message: status === "AUTHORIZED" ? "مجوز انتشار ثبت شد." : "وضعیت مجوز به نمایشی برگشت." };
  } catch (error) {
    console.error("setConnersLicenseStatusAction failed", error);
    return fail("ثبت وضعیت مجوز انجام نشد.");
  }
}

export async function approveConnersSpecialistAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const slug = str(form, "testSlug");
    if (!isConnersSlug(slug)) return fail("فرم معتبر نیست.");
    const note = clamp(str(form, "specialistNote"), 1000);
    if (note.length < 10) return fail("توضیح تأیید متخصص (نام/مشخصات و مبنای تأیید) را حداقل ۱۰ نویسه بنویسید.");
    await setSetting(`${CONNERS_SPECIALIST_SETTING_PREFIX}${slug}`, admin.id);
    await setSetting(`connersSpecialistNote:${slug}`, note);
    await audit(admin.id, "conners.specialist.approve", { targetType: "ConnersTest", targetId: slug, meta: { note } });
    return { ok: true, message: "تأیید متخصص ناظر ثبت شد." };
  } catch (error) {
    console.error("approveConnersSpecialistAction failed", error);
    return fail("ثبت تأیید متخصص انجام نشد.");
  }
}

export async function setConnersActivationAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const slug = str(form, "testSlug");
    if (!isConnersSlug(slug)) return fail("فرم معتبر نیست.");
    const enable = form.get("enabled") !== null;
    if (enable) {
      const gate = await getConnersGateState(slug);
      const blockers = connersActivationBlockers(gate);
      if (blockers.length) {
        return fail(`فعال‌سازی ممکن نیست: ${blockers.join(" ")}`);
      }
    }
    await db.testSetting.upsert({
      where: { slug },
      create: { slug, enabled: enable, price: 0 },
      update: { enabled: enable },
    });
    await audit(admin.id, "conners.activation.update", { targetType: "ConnersTest", targetId: slug, meta: { enabled: enable } });
    return { ok: true, message: enable ? "آزمون فعال شد." : "آزمون غیرفعال شد." };
  } catch (error) {
    console.error("setConnersActivationAction failed", error);
    return fail("تغییر وضعیت فعال‌سازی انجام نشد.");
  }
}

export async function setConnersPriceAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const slug = str(form, "testSlug");
    if (!isConnersSlug(slug)) return fail("فرم معتبر نیست.");
    const raw = toEnglishDigits(str(form, "price")).trim();
    if (!/^\d+$/.test(raw)) return fail("قیمت باید عدد صحیح (تومان) باشد.");
    const price = Number(raw);
    if (!Number.isInteger(price) || price < 0 || price > 100_000_000) return fail("قیمت خارج از بازه مجاز است.");
    await db.testSetting.upsert({
      where: { slug },
      create: { slug, enabled: false, price },
      update: { price },
    });
    await audit(admin.id, "conners.price.update", { targetType: "ConnersTest", targetId: slug, meta: { price } });
    return { ok: true, message: "قیمت آزمون ذخیره شد." };
  } catch (error) {
    console.error("setConnersPriceAction failed", error);
    return fail("ذخیره قیمت انجام نشد.");
  }
}

const REFERENCE_KINDS = ["MANUAL", "NORMS", "VALIDATION", "LICENSE", "OTHER"] as const;

export async function uploadConnersReferenceAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const slug = str(form, "testSlug");
    if (!isConnersSlug(slug)) return fail("فرم معتبر نیست.");
    const title = clamp(str(form, "title"), 160);
    if (title.length < 2) return fail("عنوان سند را وارد کنید.");
    const kindRaw = str(form, "kind");
    const kind = (REFERENCE_KINDS as readonly string[]).includes(kindRaw) ? kindRaw : "MANUAL";
    const file = form.get("file");
    if (!file || typeof file === "string" || file.size === 0) return fail("فایلی انتخاب نشده است.");
    const saved = await saveUpload({
      ownerId: admin.id,
      kind: "CONNERS_REFERENCE",
      file,
      scopeId: slug,
      allowPdf: true,
      maxMb: 25,
    });
    if ("error" in saved) return fail(String(saved.error));
    const gate = await getConnersGateState(slug);
    const ref = await db.connersReference.create({
      data: {
        testSlug: slug,
        title,
        kind,
        uploadId: saved.upload.id,
        licenseStatus: gate.licenseStatus,
        notes: clamp(str(form, "notes"), 1000) || null,
        createdById: admin.id,
      },
      select: { id: true },
    });
    await audit(admin.id, "conners.reference.upload", { targetType: "ConnersReference", targetId: ref.id, meta: { test: slug, kind } });
    return { ok: true, message: "سند مرجع در مخزن خصوصی ذخیره شد." };
  } catch (error) {
    console.error("uploadConnersReferenceAction failed", error);
    return fail("بارگذاری سند انجام نشد.");
  }
}

export async function deleteConnersReferenceAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const id = str(form, "id");
    const ref = await db.connersReference.findUnique({ where: { id }, select: { id: true, uploadId: true } });
    if (!ref) return fail("سند یافت نشد.");
    if (ref.uploadId) await deleteUpload(ref.uploadId).catch(() => {});
    await db.connersReference.delete({ where: { id: ref.id } });
    await audit(admin.id, "conners.reference.delete", { targetType: "ConnersReference", targetId: ref.id });
    return { ok: true, message: "سند حذف شد." };
  } catch (error) {
    console.error("deleteConnersReferenceAction failed", error);
    return fail("حذف سند انجام نشد.");
  }
}

export async function seedConnersDemoNormsAction(_prev: ConnersActionState, _form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const res = await seedDemoConnersNorms(admin.id);
    await audit(admin.id, "conners.norms.seed-demo", { targetType: "ConnersNormSet", meta: res });
    return {
      ok: true,
      message: `جدول‌های هنجار نمایشی: ساخته‌شده ${res.created}، موجود ${res.skipped}. این جداول مصنوعی‌اند و برای گزارش بالینی واقعی قابل استفاده نیستند.`,
    };
  } catch (error) {
    console.error("seedConnersDemoNormsAction failed", error);
    return fail("ساخت هنجار نمایشی انجام نشد.");
  }
}

export async function activateConnersNormSetAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const id = str(form, "normSetId");
    const set = await db.connersNormSet.findUnique({ where: { id }, select: { id: true, testSlug: true } });
    if (!set) return fail("مجموعه هنجار یافت نشد.");
    await db.$transaction([
      db.connersNormSet.updateMany({ where: { testSlug: set.testSlug, isActive: true }, data: { isActive: false } }),
      db.connersNormSet.update({ where: { id: set.id }, data: { isActive: true } }),
    ]);
    await audit(admin.id, "conners.norms.activate", { targetType: "ConnersNormSet", targetId: set.id, meta: { test: set.testSlug } });
    return { ok: true, message: "مجموعه هنجار فعال شد." };
  } catch (error) {
    console.error("activateConnersNormSetAction failed", error);
    return fail("فعال‌سازی مجموعه هنجار انجام نشد.");
  }
}

/** ذخیره متن گویه‌های CAARS-S:SV از پنل مدیریت (متن‌ها فقط روی سرور و خارج از گیت ذخیره می‌شوند) */
export async function saveCaarsSvItemsAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const items: Record<string, string> = {};
    for (let i = 1; i <= 30; i++) {
      items[`q${i}`] = str(form, `q${i}`);
    }
    const instructions = str(form, "instructions") || undefined;
    const res = saveCaarsSvItemTexts({ instructions, items });
    await audit(admin.id, "conners.caars-items.save", { targetType: "ConnersTest", targetId: "conners-adult", meta: { filled: res.filled } });
    return {
      ok: true,
      message: `ذخیره شد؛ گویه‌های پرشده: ${toPersianDigits(res.filled)} از ${toPersianDigits(30)}.${res.filled === 30 ? " همه گویه‌ها کامل‌اند." : " گویه‌های خالی ذخیره نشدند."}`,
    };
  } catch (error) {
    console.error("saveCaarsSvItemsAction failed", error);
    return fail("ذخیره متن گویه‌ها انجام نشد.");
  }
}

/** ذخیره متن گویه‌های فرم والدین (۲۶ گویه) روی سرور از پنل مدیریت */
export async function saveConnersParentItemsAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const items: Record<string, string> = {};
    for (let i = 1; i <= 26; i++) {
      items[`q${i}`] = str(form, `q${i}`);
    }
    const instructions = str(form, "instructions") || undefined;
    const res = saveConnersItemTexts("conners-parent", { instructions, items }, 26);
    await audit(admin.id, "conners.parent-items.save", { targetType: "ConnersTest", targetId: "conners-parent", meta: { filled: res.filled } });
    return {
      ok: true,
      message: `ذخیره شد؛ گویه‌های پرشده: ${toPersianDigits(res.filled)} از ${toPersianDigits(26)}.${res.filled === 26 ? " همه گویه‌ها کامل‌اند." : " گویه‌های خالی ذخیره نشدند."}`,
    };
  } catch (error) {
    console.error("saveConnersParentItemsAction failed", error);
    return fail("ذخیره متن گویه‌های والدین انجام نشد.");
  }
}

/** ذخیره متن گویه‌های فرم معلمان (۲۸ گویه) روی سرور از پنل مدیریت */
export async function saveConnersTeacherItemsAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const admin = await requireAdminModule("conners");
  try {
    const items: Record<string, string> = {};
    for (let i = 1; i <= 28; i++) {
      items[`q${i}`] = str(form, `q${i}`);
    }
    const instructions = str(form, "instructions") || undefined;
    const res = saveConnersItemTexts("conners-teacher", { instructions, items }, 28);
    await audit(admin.id, "conners.teacher-items.save", { targetType: "ConnersTest", targetId: "conners-teacher", meta: { filled: res.filled } });
    return {
      ok: true,
      message: `ذخیره شد؛ گویه‌های پرشده: ${toPersianDigits(res.filled)} از ${toPersianDigits(28)}.${res.filled === 28 ? " همه گویه‌ها کامل‌اند." : " گویه‌های خالی ذخیره نشدند."}`,
    };
  } catch (error) {
    console.error("saveConnersTeacherItemsAction failed", error);
    return fail("ذخیره متن گویه‌های معلمان انجام نشد.");
  }
}
