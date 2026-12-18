# گزارش فاز ۲ — پایگاه داده، احراز هویت/موبایل، پروفایل همکاری، پیش‌نویس و درخواست‌ها (بخش سرور)

- تاریخ: ۲۰۲۶-۱۲-۱۸
- کامیت کد: `e25728d` (محلی؛ بدون Push/Deploy)
- وضعیت این فاز در لایه‌ی سرور: **تکمیل‌شده**؛ رابط کاربری عمومی/پرتال/پنل مدیر در فازهای ۳، ۶ و ۷ ساخته می‌شود و در این کامیت نیست.

## ۱. تغییرات پایگاه داده (افزایشی)

- جدول `JobApplication` فقط گسترش یافته و رکوردهای قدیمی دست‌نخورده می‌مانند:
  - `age Int @default(0)` (از `Int` بدون پیش‌فرض) تا فرم‌های جدید سن جمع‌آوری نکنند؛ رکوردهای قدیمی مقدار خود را حفظ می‌کنند.
  - ستون‌های جدید: `userId`, `positionId`, `formVersionId`, `profileId`, `source` (پیش‌فرض `LEGACY`), `trackingCode @unique`, `activeSlot @unique`.
  - ایندکس‌های `[userId, createdAt]` و `[positionId, status]`.
- ۳۰ مدل جدید `Career*` اضافه شد: دسته‌بندی، موقعیت، فرم/نسخه/بخش/سؤال/گزینه، پروفایل، پیش‌نویس، پاسخ، ابعاد و قواعد امتیازدهی، ارزیابی/نتیجه، تحلیل هوشمند و بازبینی، پیوست، رضایت‌نامه، مصاحبه/ارزیابی، ارزیابی عملی، دوره‌ی آزمایشی/وظایف، تاریخچه‌ی وضعیت، یادداشت مدیر، بانک استعداد/تماس، اعلان، درخواست داده و گزارش ممیزی.
- قیدهای یکتایی کلیدی: `JobApplication.trackingCode`، `JobApplication.activeSlot` (جلوگیری از درخواست فعال تکراری در یک موقعیت)، `JobApplication.reference`، `CareerNotification.dedupeKey`، `CareerDraft.scopeKey`، `CareerAIAnalysis @@unique([applicationId, questionKey, kind])`، `CareerFormVersion @@unique([formId, version])`.
- قالب‌بندی قدیمی `prisma/schema.prisma` حفظ شد تا تست‌های موجود (مثل `test:phone`) نشکنند؛ دیف نهایی افزاینده است (۶۳۰ خط افزوده، ۱ خط جایگزین).

## ۲. اجرا روی پایگاه داده‌ی توسعه (فقط محلی)

- پشتیبان پیش از تغییر: `C:\Users\Administrator\AppData\Local\Temp\2\opencode\dev.db.bak-20261218-123828`
- `DATABASE_URL=file:./dev.db npx prisma db push` با موفقیت اجرا شد (بدون اجرا روی production).
- `DATABASE_URL=file:./dev.db npm run seed:careers` اجرا شد و با اجرای دوباره هیچ رکورد تکراری نساخت (idempotent).
- شمارش پس از Seed: ۱۱ دسته‌بندی، ۱۱ فرم، ۱۱ نسخه‌ی `PUBLISHED`، ۳۴ بخش، ۱۴۲ سؤال، ۱۷۳ گزینه، ۳۹ بُعد امتیازدهی، ۱۱ قاعده‌ی امتیازدهی، ۳۱ موقعیت.
- توزیع وضعیت موقعیت‌ها: `RECRUITING` ۱۰، `LIMITED` ۹، `TALENT_BANK` ۹، `COMING_SOON` ۳ (هیچ موقعیتی به‌صورت پیش‌فرض «در حال جذب» کامل نیست و فعال‌بودن دسته‌بندی به‌معنای جذب فعال نیست).
- در پایگاه داده‌ی محلی توسعه، تعداد رکوردهای `JobApplication` صفر بود؛ بنابراین مهاجرت داده‌ی قدیمی روی نمونه‌ی محلی قابل مشاهده نبود. تست‌های یکپارچه‌ی فاز ۸ باید رکورد `LEGACY` بسازند و نمایش آن در `/admin/applications` و عدم نمایش در `/admin/careers` را بسنجند.

## ۳. اکشن‌ها و کتابخانه‌های سرور

- `src/server/careers.ts`:
  - `saveCareerProfile`: ذخیره‌ی پروفایل همکاری کاربر واردشده با اعتبارسنجی سرور، محدودیت طول/URL و بازگشت امن به `next`.
  - `saveCareerDraft`: ذخیره‌ی پیش‌نویس با کلید محدوده‌ی `pos:<slug>` یا `form:<key>` و `scopeKey = userId:scope`، همراه با rate limit.
  - `submitCareerApplication`: بررسی honeypot، احراز هویت، تأیید موبایل، کامل‌بودن پروفایل، پذیرش موقعیت، نسخه‌ی منتشرشده‌ی فرم، اعتبارسنجی پاسخ‌ها، رضایت‌نامه‌ها، rate limit، جلوگیری از درخواست فعال تکراری، ذخیره‌ی صوت اختیاری (۶۰ تا ۹۰ ثانیه) و فایل‌های مدرک (`CAREER_DOCUMENT`، PDF/تصویر، حداکثر ۵ مگابایت)، ساخت `JobApplication` با `source="CAREERS"`، `trackingCode` و `activeSlot`، ثبت پاسخ‌ها/رضایت‌ها/تاریخچه/تحلیل‌های `PENDING`، محاسبه‌ی اولیه‌ی امتیاز، صف اعلان‌ها و اجرای پس‌زمینه‌ی خط لوله (با `after` و fallback). خروجی موفق فقط شامل `{ ok, trackingCode, reference }` است.
  - `withdrawCareerApplication`، `createCareerDataRequest` (درخواست اصلاح/حذف)، `grantTalentPoolConsent` (رضایت جداگانه) و `removeFromTalentPoolSelf` با بررسی مالکیت سمت سرور.
- کتابخانه‌های کمکی: `src/lib/careers/server.ts` (محدودیت نرخ، `safeCareersNext`، تولید کد پیگیری/رفرنس، هش متن، گزارش ممیزی، تبدیل JSON امن) و `src/lib/careers/forms.server.ts` (بارگذاری نسخه‌ی منتشرشده و `publishFormVersion` که همیشه نسخه‌ی جدید می‌سازد و نسخه‌های قبلی را تغییر نمی‌دهد).
- دسترسی فایل‌های خصوصی: `/api/files/[id]` برای `CAREER_DOCUMENT` فقط مالک یا مدیر مجاز ماژول `careers` (با ثبت `careerAuditLog`) و برای `APPLICANT_AUDIO` فقط مدیر.
- ماژول `careers` در RBAC پنل مدیریت و ناوبری `/admin/careers` اضافه شد؛ صفحات قدیمی `/admin/applications` فقط رکوردهای `LEGACY` را نشان می‌دهند و جزئیات غیرقدیمی به `/admin/careers/applications/[id]` هدایت می‌شود (این صفحه در فاز ۶ ساخته می‌شود).

## ۴. تست‌ها

- `npm run test:careers`: ۳۳ تست، همه موفق (جزئیات در گزارش فازهای ۴ و ۵).
- `npm run test:phone`: ۹ تست، همه موفق.
- `npm run test:applicant`: ۳۳ تست، همه موفق. یک بررسی قدیمی در این تست رشته‌ی `requireAdmin()` را در `src/server/applications.ts` جست‌وجو می‌کرد که از کامیت قبلی (`18573f6`) به `requireAdminModule("applications")` تغییر کرده بود؛ تست برای پذیرش نگهبان جدید به‌روزرسانی شد (بدون تضعیف بررسی: وجود یکی از دو نگهبان ادمین لازم است).
- `npx tsc --noEmit`: بدون خطا.

## ۵. یادداشت‌های امنیتی و موارد باقی‌مانده

- هیچ ارسال پیامک واقعی انجام نشد؛ ارسال فقط با `CAREERS_SMS_SEND="true"` فعال می‌شود و پیش‌فرض خاموش است.
- هیچ داده‌ای به سرویس هوش مصنوعی خارجی ارسال نشد؛ پیش‌فرض تحلیل‌گر محلی قطعی است.
- Push/Deploy و اجرای مهاجرت روی پایگاه داده‌ی production انجام نشده و نیازمند تأیید صریح مالک است.
- باقی‌مانده برای فازهای بعد: همه‌ی صفحات و کامپوننت‌های کلاینت (فاز ۳ و ۷)، صفحات و اکشن‌های پنل مدیریت و خروجی CSV/XLSX (فاز ۶)، تست‌های یکپارچه‌ی پایگاه‌داده و مستندات نهایی (فاز ۸).
