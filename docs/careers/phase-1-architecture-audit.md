# گزارش فاز ۱ — بررسی معماری، شکاف‌ها و برنامه‌ی مهاجرت سامانه‌ی فرصت‌های همکاری

تاریخ بررسی: ۱۴۰۵/۰۹/۲۷ (2026-12-18)
محدوده: مخزن محلی `MindMeter` — بدون اتصال به پایگاه داده‌ی تولید، بدون ارسال پیامک واقعی، بدون ارسال داده به سرویس خارجی هوش مصنوعی و بدون Push/Deploy.

## ۱. خلاصه‌ی اجرایی

- معماری فعلی: Next.js 16.4.6 (App Router)، React 19، TypeScript، Prisma 6.19.3 و SQLite؛ احراز هویت با کوکی امضاشده JWT، ورود با نام کاربری/رمز، تأیید شماره با کد یک‌بارمصرف ۶ رقمی و پیامک کاوه‌نگار؛ پنل مدیریت با نقش‌های `ADMIN`/`SECRETARY` و مجوز ماژولی؛ آپلود خصوصی با اعتبارسنجی امضای فایل؛ سوابق ممیزی در `AuditLog`.
- وضعیت فعلی مسیر `/careers`: تنها یک صفحه‌ی عمومی با فرم ثابت ۳۸ سؤالی (`JobApplicationForm`) و اکشن عمومی `submitJobApplication` است. هیچ موقعیت شغلی، دسته‌بندی، پروفایل همکاری، پیش‌نویس، پرتال متقاضی، مصاحبه، دوره‌ی آزمایشی، بانک استعداد یا داشبورد جذب وجود ندارد.
- داده‌های فعلی: مدل‌های `JobApplication` و `JobApplicationScore` در Prisma وجود دارند. پاسخ‌های رفتاری/موقعیتی/مهارتی/شرایط به‌صورت JSON و صوت به‌صورت `Upload(kind=APPLICANT_AUDIO)` نگهداری می‌شوند. این مدل‌ها و رکوردهای موجود حذف یا بازنویسی نمی‌شوند.
- تصمیم معماری: `JobApplication` به‌عنوان جدول اصلی درخواست همکاری حفظ و به‌صورت افزایشی (Additive) توسعه داده می‌شود؛ مدل‌های جدید careers در کنار آن اضافه می‌شوند. فرم‌های پویا با «نسخه‌ی منتشرشده‌ی تغییرناپذیر» (`CareerFormVersion.definitionJson/scoringJson`) و پاسخ‌های متصل به نسخه ذخیره می‌شوند.

## ۲. یافته‌های بررسی کد

### ۲.۱ احراز هویت و موبایل
- `src/lib/auth/session.ts`: کوکی `mm_session`، JWT با `AUTH_SECRET`، `getCurrentUser`، `isProfileComplete`.
- `src/server/auth.ts`: `signUp` و `signIn`؛ `safeNext` فقط `startsWith("/") && !startsWith("//")` را می‌پذیرد. `signIn` برای پروفایل ناقص کاربر را به `/profile?next=...` می‌فرستد.
- `src/server/phone.ts`: اکشن `phoneOtpStep` با `issueOtp/verifyOtp`، ارسال با `sendOtpSms`، ذخیره‌ی `phone` و `phoneVerifiedAt`، هدایت به `next` امن.
- `src/lib/auth/otp.ts`: طول ۶ رقم، اعتبار ۲ دقیقه، ارسال مجدد ۶۰ ثانیه، حداکثر ۵ کد در ساعت، حداکثر ۵ تلاش، هش HMAC-SHA256، مصرف یک‌باره، حالت کد ثابت فقط در توسعه.
- کد OTP فعلی برای careers قابل استفاده است؛ نیاز به تغییر الگوریتم OTP نیست. فقط باید در مسیر careers، هدایت پس از ورود/ثبت‌نام/تأیید موبایل به موقعیت انتخابی حفظ شود و بازگشت امن بررسی شود.

### ۲.۲ پیامک و اعلان
- `src/lib/sms.ts`: `sendOtpSms` (قالب `KAVENEGAR_OTP_TEMPLATE`) و `sendTextSms` (خط `KAVENEGAR_SENDER`). در نبود تنظیمات، در توسعه فقط چاپ در ترمینال و در production خطا/خاموش.
- `src/lib/notify.ts`: اعلان داخل سایت + Push + اختیار پیامک.
- هیچ صف پیامک، کنترل تکرار (dedupe) یا ثبت وضعیت تحویل برای پیامک‌های غیر OTP وجود ندارد. نیاز به مدل `CareerNotification` با `dedupeKey` یکتا، وضعیت `QUEUED/SENDING/SENT/FAILED/SKIPPED` و worker قابل فراخوانی دارد.

### ۲.۳ فرم فعلی و امتیازدهی
- `src/app/careers/page.tsx` → `src/components/JobApplicationForm.tsx`: فرم تک‌صفحه‌ای بدون احراز هویت، بدون پیش‌نویس، بدون نوار پیشرفت و بدون مرور نهایی.
- `src/server/applications.ts`: `submitJobApplication` عمومی، تله‌ی ربات، محدودیت ۵ درخواست در ساعت بر اساس هش IP، ذخیره‌ی صوت با `saveApplicantAudio`، ایجاد `JobApplication`، بدون اتصال به کاربر. `saveApplicationScore` امتیاز دستی ۷ ویژگی (۰ تا ۵) را با `JobApplicationScore` ذخیره می‌کند.
- `src/lib/applicant.ts`: ۲۰ سؤال لیکرت، ۸ موقعیت تشریحی، ۷ مهارت، ۶ شرط همکاری، ۸ سؤال معکوس (۲،۴،۶،۸،۱۱،۱۳،۱۵،۱۹)، وزن‌های قدیمی ۷ ویژگی و `computeFinalScore`. این منطق برای سازگاری صفحه‌های قدیمی حفظ می‌شود، اما موتور جدید careers مستقل، نسخه‌بندی‌شده و مبتنی بر تعریف فرم خواهد بود.
- `src/components/AudioRecorder.tsx` و `strict sniffAudio`: شناسایی نوع واقعی WebM/Ogg/WAV/MP4/MP3 و محدوده‌ی ۶۰–۹۰ ثانیه (با تلورانس ۵۵–۹۵) و حداکثر ۵ مگابایت. قابل استفاده‌ی مجدد است.
- شکاف‌ها: نبود نوع سؤال چهارگزینه‌ای/چندگزینه‌ای/بله‌وخیر/طیف عددی/ماتریس مهارت در سرور، نبود نرمال‌سازی ۰–۱۰۰، نبود مؤلفه‌های وزنی جدید، نبود وضعیت «ناقص» به‌جای صفر، نبود تحلیل غیرهم‌زمان پاسخ‌های تشریحی، نبود تاریخچه‌ی اصلاح امتیاز.

### ۲.۴ پنل مدیریت و مجوزها
- `src/lib/auth/permissions.ts`: ماژول‌های `ADMIN_MODULES` و `SECRETARY_DEFAULT_MODULES`؛ `canAccessAdminModule` برای `ADMIN` (خالی = همه) و `SECRETARY` (فهرست صریح).
- `src/app/admin/layout.tsx`: منوی مدیریت بر اساس مجوز ماژول؛ فقط `ADMIN`/`SECRETARY`.
- `/admin/applications` و `/admin/applications/[id]`: فهرست/جزئیات درخواست‌های قدیمی، فیلتر نام/تلفن/کد پیگیری و فرم امتیاز ۷ ویژگی. این صفحات برای رکوردهای قدیمی حفظ می‌شوند.
- شکاف‌ها: نبود `/admin/careers`، داشبورد شاخص‌های واقعی، مدیریت دسته/موقعیت/مدل همکاری، فرم‌ساز، مقایسه، خروجی کنترل‌شده، بانک استعداد، مصاحبه، دوره‌ی آزمایشی و گزارش‌گیری.

### ۲.۵ آپلود و فایل خصوصی
- `src/lib/uploads.ts`: `UPLOAD_DIR` بیرون `public`، `saveUpload` با بازسازی تصویر، `saveApplicantAudio`، `deleteUpload`.
- `src/app/api/files/[id]/route.ts`: کنترل دسترسی بر اساس `Upload.kind`:
  - تصاویر عمومی: AVATAR/BLOG_IMAGE/TEAM_IMAGE
  - DOCUMENT: مالک یا ADMIN
  - CHAT: دو طرف نوبت
  - APPLICANT_AUDIO: فقط ADMIN + ثبت audit
  - MOCA_AUDIO/DRAWING: مالک/متخصص مجاز/ADMIN
- شکاف‌ها: پشتیبانی از دسترسی منشی مجاز به ماژول careers، نوع `CAREER_DOCUMENT`، بررسی مالکیت از طریق درخواست/پیوست و ثبت audit برای مشاهده‌ی مدارک careers وجود ندارد. هدرهای فعلی `Cache-Control: private, no-store` مناسب‌اند.

### ۲.۶ پایگاه داده
- `prisma/schema.prisma` با provider `sqlite`؛ `User`، `OtpCode`، `Upload`، `Notification`، `AuditLog`، `JobApplication` و `JobApplicationScore` موجودند.
- `JobApplication` ستون‌های `fullName, age, education, workHistory, phone, availability, language, languageLevel, behavioral, situational, skills, task30, task32, conditions, audioUploadId, audioDuration, status, adminNote, ipHash` دارد؛ `jobApplicationScores` در `User` فقط برای امتیازدهنده است.
- `age` در مدل فعلی اجباری است؛ برای جلوگیری از جمع‌آوری سن در درخواست‌های جدید بدون شکستن رکوردهای قدیمی، باید اختیاری/پیش‌فرض‌دار شود (مقدار رکوردهای قبلی دست‌نخورده می‌ماند).
- هیچ مدل careers دیگری وجود ندارد.

### ۲.۷ هوش مصنوعی
- در کد فعلی، سرویس خارجی عمومی برای تحلیل متن پاسخ‌های همکاری وجود ندارد. ماژول MoCA دارای لایه‌ی داخلی/پروتکلی و flagهای مجزا است؛ careers نباید flagهای MoCA را تغییر دهد یا از داده‌های بالینی استفاده کند.
- نیاز به لایه‌ی جدید `careers-ai` با: تماس خارجی فقط در صورت تنظیم صریح محیطی (`CAREERS_AI_PROVIDER=openai-compatible`) و موافقت‌نامه/سیاست مشخص، تحلیل محلی مبتنی بر معیار در توسعه، اعتبارسنجی سخت JSON، مقاوم‌سازی در برابر Prompt Injection، عدم استنباط ویژگی‌های حساس، ذخیره‌ی وضعیت و خطا، عدم توقف ثبت درخواست در خطا.

### ۲.۸ تست‌ها و اسکریپت‌ها
- `scripts/test-applicant.ts` منطق و ساختار فرم قدیمی را بررسی می‌کند. باید سبز بماند.
- الگوی تست: `node --import tsx --test scripts/test-*.ts`. برای careers تست‌های خالص موتور + تست‌های یکپارچه با SQLite جداگانه اضافه می‌شود.

## ۳. فهرست شکاف‌ها و نگاشت به فازها

| شکاف | فاز |
|---|---|
| مدل‌های careers، پروفایل همکاری، پیش‌نویس، اتصال کاربر/موقعیت/نسخه‌ی فرم به درخواست | ۲ |
| اجبار ورود/موبایل تأییدشده، بازگشت امن، محدودیت نرخ، جلوگیری از درخواست فعال تکراری | ۲ |
| صفحه‌ی اصلی `/careers`، دسته‌بندی‌ها، کارت/جزئیات موقعیت، فرم‌های اختصاصی، انتقال فرم ۳۸ سؤالی به `/careers/support` | ۳ |
| موتور امتیازدهی نسخه‌بندی‌شده، انواع سؤال، معکوس، چهارگزینه‌ای، نرمال‌سازی، وزن‌ها، ناقص، تحلیل‌پذیری | ۴ |
| تحلیل غیرهم‌زمان پاسخ‌های تشریحی، اعتبارسنجی JSON، بازبینی/اصلاح دستی، STT اختیاری صوت | ۵ |
| داشبورد، مدیریت موقعیت/دسته/مدل همکاری، فرم‌ساز، مقایسه/فیلتر، جزئیات، بانک استعداد، مصاحبه، دوره‌ی آزمایشی، خروجی امن | ۶ |
| پرتال «درخواست‌های همکاری من»، پیش‌نویس، مدارک تکمیلی، پیام‌ها، انصراف، رضایت/حذف | ۷ |
| امنیت، audit، تست‌های ۲۶ سناریو، مستندات و کنترل نهایی | ۸ |

## ۴. برنامه‌ی مهاجرت ایمن پایگاه داده

### ۴.۱ اصول
1. مهاجرت فقط افزایشی (Additive) است: ستون‌های جدید `nullable` یا دارای `default`؛ هیچ ستون/جدول/رکورد موجودی حذف یا بازنویسی نمی‌شود.
2. هیچ مهاجرتی روی `prisma/dev.db` تولید یا سرور اجرا نمی‌شود؛ ابتدا نسخه‌ی پشتیبان فایل SQLite گرفته می‌شود و migration در محیط محلی/آزمایشی با داده‌ی ساختگی تأیید می‌گردد.
3. `JobApplication` حفظ می‌شود و ستون‌های جدید زیر به آن اضافه می‌شود:
   - `userId String?` (FK to User, SetNull)
   - `positionId String?` (FK to CareerPosition, SetNull)
   - `formVersionId String?` (FK to CareerFormVersion, SetNull)
   - `profileId String?` (FK to CareerProfile, SetNull)
   - `source String @default("LEGACY")` (`LEGACY` | `CAREERS`)
   - `activeSlot String? @unique` (برای جلوگیری از درخواست فعال تکراری؛ رکوردهای قدیمی null)
   - `trackingCode String?` (همان reference برای رکوردهای جدید؛ رکوردهای قدیمی null)
   - `age` از اجباری به `Int @default(0)` تغییر می‌کند؛ مقدار رکوردهای قدیمی حفظ می‌شود و در فرم‌های جدید سن جمع‌آوری نمی‌شود.
4. مدل‌های جدید careers اضافه می‌شوند: `CareerCategory`, `CareerPosition`, `CareerProfile`, `CareerForm`, `CareerFormVersion`, `CareerFormSection`, `CareerQuestion`, `CareerQuestionOption`, `CareerAnswer`, `CareerAssessmentDimension`, `CareerAssessment`, `CareerAssessmentResult`, `CareerAIAnalysis`, `CareerAnalysisReview`, `CareerAttachment`, `CareerConsent`, `CareerInterview`, `CareerInterviewEvaluation`, `CareerTrialPeriod`, `CareerTrialTask`, `CareerPracticalAssessment`, `CareerStatusHistory`, `CareerAdminNote`, `CareerTalentPool`, `CareerTalentContact`, `CareerNotification`, `CareerDraft`, `CareerDataRequest`, `CareerAuditLog`.
5. وضعیت‌های قدیمی `NEW/REVIEWED/SHORTLISTED/REJECTED` در نمایش/فیلتر با وضعیت‌های جدید نگاشت می‌شوند (`NEW`≈`SUBMITTED`، `REVIEWED`≈`AWAITING_REVIEW`، `SHORTLISTED`≈`INTERVIEW_INVITED`، `REJECTED`≈`REJECTED`) و رکوردهای قدیمی بدون تغییر داده قابل مشاهده می‌مانند. اکشن‌های قدیمی `/admin/applications` برای سازگاری حفظ می‌شوند اما مسیر اصلی جدید `/admin/careers` است.
6. داده‌های seed (دسته‌ها، موقعیت‌ها، فرم‌ها/نسخه‌ها) فقط با اسکریپت idempotent `npm run seed:careers` و پس از تأیید مالک روی هر محیط اجرا می‌شود؛ در تولید بدون تأیید اجرا نمی‌شود.

### ۴.۲ مراحل مهاجرت پیشنهادی (پس از تأیید مالک برای تولید)
1. توقف موقت PM2 app `mindmeter` یا ایجاد نسخه‌ی پشتیبان اتمی از `prisma/dev.db`.
2. اجرای `npx prisma generate` و `npx prisma db push` (یا migration SQL بازبینی‌شده) روی کپی پایگاه داده.
3. بررسی سلامت: شمارش `JobApplication` قدیمی قبل/بعد برابر باشد؛ نمونه رکورد قدیمی در `/admin/applications` و `/admin/careers` دیده شود.
4. اجرای idempotent `seed:careers` در صورت تأیید؛ ثبت snapshot نسخه‌ها و موقعیت‌ها.
5. راه‌اندازی مجدد سرویس و تست دود؛ در صورت خطا بازگردانی فایل پشتیبان SQLite و کد قبلی.

### ۴.۳ بازگشت‌پذیری (Rollback)
- کد: `git revert <commit>` یا بازگشت به کامیت قبلی؛ تغییرات فقط افزایشی است.
- داده: بازگردانی فایل `prisma/dev.db` از نسخه‌ی پشتیبان تهیه‌شده پیش از مهاجرت. چون ستون‌های قدیمی حذف/تغییر معنایی نمی‌شوند، رکوردهای قدیمی حتی بدون rollback نیز خوانا می‌مانند.

## ۵. تصمیمات امنیتی و حریم خصوصی

- همه‌ی اکشن‌ها/APIهای درخواست careers در سمت سرور: `getCurrentUser` + `phoneVerifiedAt` + مالکیت؛ پاسخ‌های عمومی/متقاضی هرگز شامل امتیاز، تحلیل AI، یادداشت مدیر، رتبه یا اولویت نیستند.
- دسترسی مدیر careers با `requireAdminModule("careers")`؛ ماژول جدید به `ADMIN_MODULES` اضافه می‌شود و برای `ADMIN` بدون مجوز صریح همه‌چیز مجاز است. منشی‌ها فقط با اعطای صریح.
- فایل‌ها: نوع `CAREER_DOCUMENT` فقط برای مالک، مدیر careers یا پیوست مجاز؛ `APPLICANT_AUDIO` فقط مدیر careers با ثبت audit. هیچ فایل خصوصی از `public` سرو نمی‌شود.
- ایمیل/پیامک: فقط قالب‌های از پیش تعریف‌شده و بدون داده‌ی حساس اضافی؛ صف با dedupe و بدون ارسال واقعی در توسعه.
- هوش مصنوعی: متن پاسخ به‌عنوان داده‌ی غیرقابل‌اعتماد داخل JSON/quote؛ بدون PII (نام/تلفن/ایمیل) در ارسال خارجی؛ خروجی JSON اعتبارسنجی سخت؛ عدم استنباط اختلال/شخصیت/سلامت/قومیت/مذهب؛ نتیجه فقط پیشنهادی و نیازمند بازبینی انسانی؛ خطا مانع ثبت نیست.
- سیاست نگهداری: پیش‌نویس‌ها قابل حذف توسط کاربر/مدیر؛ پیوست‌ها/صوت با سیاست نگهداری و امکان درخواست حذف؛ رضایت‌نامه‌ها با نسخه‌ی متن و زمان ثبت می‌شوند.
- محدودیت نرخ: OTP موجود + محدودیت درخواست بر اساس کاربر و هش IP + محدودیت ذخیره‌ی پیش‌نویس + محدودیت رهگیری عمومی.

## ۶. وضعیت فاز

- وضعیت: **تکمیل‌شده (فاز ۱ — بررسی و طراحی)**.
- تغییر کد کاربردی در این فاز: ندارد (فقط گزارش).
- تغییر پایگاه داده: ندارد.
- تست: بررسی ایستا/مطالعه‌ی کد؛ تست‌های موجود پس از پیاده‌سازی فازهای بعدی اجرا و گزارش می‌شوند.
- ریسک‌های باقی‌مانده: نیاز به تأیید مالک برای هرگونه migration تولید، ارسال پیامک واقعی، فعال‌سازی سرویس خارجی AI، Push/Deploy.
- کامیت محلی: در پایان همین فاز ثبت می‌شود.
