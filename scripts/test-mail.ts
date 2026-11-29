import nodemailer from "nodemailer";

/** تست دستی ارسال ایمیل: npm run mail:test (پس از تنظیم SMTP در .env) */

const loadEnvFile = (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile;
if (loadEnvFile) {
  try {
    loadEnvFile(".env");
  } catch {
    // فایل .env اختیاری است؛ متغیرها ممکن است توسط محیط اجرا تنظیم شده باشند.
  }
}

async function main() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT?.trim() || "587");
  if (!host || !Number.isInteger(port) || port <= 0) {
    throw new Error("SMTP_HOST و SMTP_PORT را در .env تنظیم کنید.");
  }

  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  const to = process.env.MAIL_TEST_TO?.trim() || "info@mindmetr.ir";
  const from = process.env.MAIL_FROM?.trim() || `"مایندمتر" <info@mindmetr.ir>`;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  const info = await transport.sendMail({
    from,
    to,
    subject: "تست ارسال ایمیل مایندمتر",
    text: `اگر این ایمیل را دریافت کردید، تنظیمات SMTP سایت www.mindmetr.ir بهدرستی کار میکند.\n\nزمان: ${new Date().toISOString()}`,
  });

  console.log(`✓ ایمیل تست به ${to} ارسال شد (${info.messageId})`);
  console.log(`  SMTP: ${host}:${port} (secure=${secure})`);
}

main().catch((error) => {
  console.error("✗ تست ایمیل ناموفق:", error instanceof Error ? error.message : error);
  process.exit(1);
});
