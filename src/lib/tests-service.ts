import "server-only";
import { db } from "@/lib/db";
import { getTest, tests } from "@/data/tests";
import { isConnersSlug } from "@/lib/conners/types";

/** تنظیمات ادمین (فعال/غیرفعال، پرطرفدار) روی تست‌های تعریف‌شده در کد اعمال می‌شود */
async function settings() {
  const rows = await db.testSetting.findMany();
  return new Map(rows.map((r) => [r.slug, r]));
}

export async function getVisibleTests() {
  const s = await settings();
  // تست‌های محدود (مجوزدار) فقط با لینک مستقیم در دسترس‌اند
  return tests.filter((t) => !t.restricted && s.get(t.slug)?.enabled !== false);
}

export async function getFeaturedVisibleTests() {
  const s = await settings();
  return tests.filter((t) => {
    const row = s.get(t.slug);
    return !t.restricted && row?.enabled !== false && (row?.featured ?? t.featured);
  });
}

export async function getVisibleTest(slug: string) {
  const test = getTest(slug);
  if (!test) return undefined;
  const row = await db.testSetting.findUnique({ where: { slug } });
  return row?.enabled === false ? undefined : test;
}

/**
 * همه‌ی تست‌های فعال برای اجرا توسط متخصص.
 * برخلاف فهرست عمومی، تست‌های مجوزدار (restricted) هم شامل می‌شوند
 * چون اجرای آن‌ها زیر نظر متخصص تأییدشده انجام می‌شود.
 */
export async function getRunnableTests() {
  const s = await settings();
  // کانرز و M-CHAT از مسیر اختصاصی جلسه (پنل متخصص/لینک پاسخ‌دهنده) اجرا می‌شوند، نه رانر عمومی
  return tests.filter((t) => s.get(t.slug)?.enabled !== false && !isConnersSlug(t.slug) && t.slug !== "m-chat-rf");
}

export async function getTestSettingsMap() {
  return settings();
}
