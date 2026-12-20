/**
 * ساخت هنجار نمایشی و تنظیمات اولیه کانرز (فقط توسعه/تست زیرساخت).
 * اجرا: npm run seed:conners-demo
 * این اسکریپت آزمون‌ها را فعال نمی‌کند (enabled=false) و هنجارها مصنوعی‌اند.
 */
import { db } from "../src/lib/db";
import { seedDemoConnersNorms } from "../src/lib/conners/conners.server";
import { CONNERS_SLUGS } from "../src/lib/conners/types";

async function main() {
  const admin =
    (await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true, username: true } })) ??
    (await db.user.findFirst({ select: { id: true, username: true } }));
  if (!admin) throw new Error("کاربری برای ثبت هنجار نمایشی یافت نشد؛ ابتدا یک کاربر سازنده بسازید.");
  const res = await seedDemoConnersNorms(admin.id);
  for (const slug of CONNERS_SLUGS) {
    await db.testSetting.upsert({
      where: { slug },
      create: { slug, enabled: false, price: 0 },
      update: { enabled: false },
    });
  }
  console.log(`seed:conners-demo done — norm sets created=${res.created} skipped=${res.skipped}; test settings enabled=false for ${CONNERS_SLUGS.join(", ")}`);
}

main()
  .then(async () => {
    await db.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("seed:conners-demo failed", error);
    await db.$disconnect().catch(() => {});
    process.exit(1);
  });
