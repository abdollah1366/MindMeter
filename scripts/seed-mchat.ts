/**
 * ثبت تنظیمات اولیه M-CHAT-R/F (فقط ساخت ردیف در نبود آن؛ تنظیمات مدیر حفظ می‌شود).
 * اجرا: npm run seed:mchat
 */
import { db } from "../src/lib/db";

async function main() {
  await db.testSetting.upsert({
    where: { slug: "m-chat-rf" },
    create: { slug: "m-chat-rf", enabled: true, price: 0 },
    update: {},
  });
  console.log("seed:mchat done — m-chat-rf setting ensured (existing admin settings preserved)");
}

main()
  .then(async () => {
    await db.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("seed:mchat failed", error);
    await db.$disconnect().catch(() => {});
    process.exit(1);
  });
