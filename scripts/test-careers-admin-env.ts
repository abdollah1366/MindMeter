/**
 * تنظیمات محیط تست یکپارچه‌ی Careers Admin — باید اولین import فایل تست باشد.
 * DATABASE_URL پیش‌فرض روی دیتابیس توسعه‌ی محلی (file:./dev.db) می‌ماند و استفاده از
 * دیتابیس production (mindmetr) عمداً مسدود است.
 */
const url = process.env.DATABASE_URL ?? "file:./dev.db";
if (/mindmetr|prod/i.test(url)) {
  throw new Error(
    "Refusing to run careers-admin integration tests against a production DATABASE_URL. Use the local dev database (file:./dev.db).",
  );
}
process.env.DATABASE_URL = url;
process.env.AUTH_SECRET ??= "careers-admin-test-secret-0123456789";
// ارسال واقعی پیامک در تست هرگز فعال نیست مگر صریحاً توسط اپراتور محیط تست تنظیم شده باشد
if (process.env.CAREERS_SMS_SEND === undefined) process.env.CAREERS_SMS_SEND = "false";
