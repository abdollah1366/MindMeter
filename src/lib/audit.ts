import "server-only";
import { db } from "@/lib/db";

/** برچسب فارسی هر نوع رویداد برای صفحه‌های مدیریت و پرونده */
export const AUDIT_LABEL: Record<string, string> = {
  "record.view": "مشاهده‌ی پرونده‌ی مراجع",
  "report.view": "مشاهده‌ی گزارش تست",
  "note.add": "ثبت یادداشت بالینی",
  "access.grant": "اجازه‌ی دسترسی به پرونده",
  "access.revoke": "لغو دسترسی به پرونده",
  "referral.accept": "پذیرش ارجاع (دسترسی به پرونده)",
  "role.change": "تغییر نقش کاربر",
  "clinician.review": "بررسی درخواست متخصص",
  "document.view": "مشاهده‌ی مدرک متخصص",
  "certificate.toggle": "ابطال/بازگرداندن گواهی",
  "enroll.manual": "ثبت‌نام دستی در دوره",
  "course.delete": "حذف دوره",
  "norm.change": "تغییر هنجار تست",
  "coupon.create": "ساخت کد تخفیف",
  "payout.decide": "بررسی درخواست تسویه",
  "commission.change": "تغییر کمیسیون سایت",
  "wallet.adjust": "اصلاح موجودی متخصص",
  "access.invitation.accept": "رضایت مراجع برای اشتراک پرونده",
  "test.remote.complete": "ثبت آزمون از راه دور",
  "test.run": "اجرای تست برای مراجع",
  "interpretation.save": "ثبت تفسیر متخصص بر نتیجه",
  "grbas.create": "ثبت ارزیابی GRBAS برای مراجع",
  "grbas.view": "مشاهده‌ی ارزیابی GRBAS",
  "articulation.create": "ثبت ارزیابی تلفظ",
  "articulation.view": "مشاهده‌ی ارزیابی تلفظ",
  "application.submit": "ثبت درخواست همکاری",
  "application.score": "ثبت امتیاز محرمانه‌ی درخواست همکاری",
  "application.audio.view": "مشاهده‌ی فایل صوتی متقاضی همکاری",
  "phone.verify": "تأیید شماره موبایل",
  "blog.image.upload": "آپلود تصویر وبلاگ",
  "blog.article.duplicate": "کپی مقاله‌ی وبلاگ",
  "blog.article.delete": "حذف مقاله‌ی وبلاگ",
  "blog.category.create": "ساخت گروه وبلاگ",
  "blog.category.update": "ویرایش گروه وبلاگ",
  "blog.category.delete": "حذف گروه وبلاگ",
  "team.image.upload": "آپلود تصویر اعضای تیم",
  "team.member.create": "افزودن عضو تیم",
  "team.member.update": "ویرایش عضو تیم",
  "team.member.delete": "حذف عضو تیم",
  "team.member.import": "ورود اعضای پیش‌فرض تیم",
  "subscription.pay": "پرداخت اشتراک متخصص از کیف پول",
  "subscription.plan.save": "ذخیره‌ی پلن اشتراک",
  "subscription.grant": "اعطای اشتراک دستی به متخصص",
  "research.study.create": "ایجاد مطالعه‌ی پژوهش",
  "research.study.update": "تغییر تنظیمات مطالعه‌ی پژوهش",
  "research.member.add": "افزودن عضو به مطالعه‌ی پژوهش",
  "research.protocol.save": "ثبت نسخه‌ی پروتکل پژوهش",
  "research.protocol.activate": "فعال‌سازی نسخه‌ی پروتکل پژوهش",
  "research.participant.create": "افزودن شرکت‌کننده‌ی پژوهش",
  "research.session.create": "ایجاد نوبت ارزیابی پژوهش",
  "research.assignment.create": "تخصیص تکلیف ارزیابی پژوهش",
  "research.training.assign": "ثبت اتصال برنامه‌ی تمرین آینده",
  "research.training.start": "شروع جلسه‌ی تمرین شناختی",
  "research.training.complete": "تکمیل جلسه‌ی تمرین شناختی",
  "research.training.abandon": "رها شدن جلسه‌ی تمرین شناختی",
  "moca.version.seed": "ثبت نسخه‌ی محتوای MoCA",
  "moca.session.create": "ایجاد جلسه‌ی MoCA",
  "moca.session.transition": "تغییر وضعیت جلسه‌ی MoCA",
  "moca.result.finalize": "نهایی‌سازی نتیجه‌ی MoCA",
  "moca.review": "بازبینی جلسه‌ی MoCA",
  "moca.recording.upload": "ثبت ضبط صوتی جلسه‌ی MoCA",
  "moca.file.view": "مشاهده‌ی فایل جلسه‌ی MoCA",
  "moca.ai.evaluate": "اجرای ارزیابی AI برای پاسخ MoCA",
  "moca.ai.review": "بازبینی متخصص روی پیشنهاد AI در MoCA",
  "moca.session.revoke": "لغو رضایت جلسه‌ی MoCA",
  "moca.retention.update": "تغییر نگه‌داری جلسه‌ی MoCA",
  "moca.retention.purge": "پاک‌سازی دوره‌ای ضبط‌های MoCA",
  "moca.validation.create": "ثبت رکورد اعتبارسنجی MoCA",
  "moca.usability.create": "ثبت پاسخنامه‌ی قابلیت استفاده MoCA",
  "moca.export": "دریافت خروجی پژوهشی MoCA",
  "moca.report.view": "مشاهده‌ی گزارش جلسه‌ی MoCA",
  "moca.transcription.run": "اجرای رونویسی پاسخ MoCA",
  "moca.transcript.correct": "اصلاح رونویسی توسط متخصص در MoCA",
  "moca.note.save": "ذخیره یادداشت بالینی جلسه MoCA",
  "moca.report.revision": "صدور نسخه گزارش MoCA",
  "moca.interpretation.generate": "ساخت پیش‌نویس تفسیر MoCA",
  "moca.interpretation.approve": "تأیید پیش‌نویس تفسیر MoCA",
  "moca.content.import": "واردات محتوای MoCA",
  "moca.content.activate": "فعال‌سازی نسخه محتوای MoCA",
  "moca.execution.save": "ذخیره نتایج اجرای MoCA",
  "moca.asset.upload": "آپلود دارایی چندرسانه‌ای MoCA",
  "moca.stimulus.view": "مشاهده محرک آزمایشی MoCA",
  "moca.study.create": "ثبت مطالعه پژوهشی MoCA",
  "moca.study.status": "تغییر وضعیت مطالعه MoCA",
  "moca.participant.register": "ثبت شرکت‌کننده پژوهشی MoCA",
  "moca.consent.record": "ثبت رضایت پژوهشی MoCA",
  "moca.consent.withdraw": "پس‌گرفتن رضایت پژوهشی MoCA",
  "moca.speech.sample.create": "ثبت نمونه گفتار MoCA",
  "moca.transcript.human.submit": "ثبت رونویسی انسانی MoCA",
  "moca.transcript.adjudicate": "داوری رونویسی MoCA",
  "moca.speech.benchmark.run": "اجرای بنچمارک گفتار MoCA",
  "moca.usability.assessment": "ثبت ارزیابی قابلیت استفاده MoCA",
  "moca.device.test": "ثبت آزمون سازگاری دستگاه MoCA",
  "research.run.start": "شروع اجرای آزمون پژوهش",
  "research.run.complete": "تکمیل اجرای آزمون پژوهش",
  "research.run.abandon": "رها شدن اجرای آزمون پژوهش",
  "research.run.select": "انتخاب اجرای تحلیل پژوهش",
  "research.run.incomplete": "علامت‌گذاری اجرای ناقص پژوهش",
  "research.run.recompute": "محاسبه‌ی مجدد نمره‌ی پژوهش",
  "research.export": "دریافت خروجی پژوهش",
};

type Entry = { targetType?: string; targetId?: string; patientId?: string | null; meta?: Record<string, unknown> };

/**
 * ثبت یک رویداد حساس. رویدادهای «مشاهده» از یک نفر روی یک مورد در ۳۰ دقیقه فقط یک بار ثبت می‌شوند.
 * خطای ثبت هرگز کار اصلی را متوقف نمی‌کند.
 */
export async function audit(actorId: string | null, action: string, e: Entry = {}) {
  try {
    if (action.endsWith(".view")) {
      const recent = await db.auditLog.findFirst({
        where: { actorId, action, targetId: e.targetId ?? null, createdAt: { gte: new Date(Date.now() - 30 * 60_000) } },
        select: { id: true },
      });
      if (recent) return;
    }
    await db.auditLog.create({
      data: {
        actorId,
        action,
        targetType: e.targetType ?? null,
        targetId: e.targetId ?? null,
        patientId: e.patientId ?? null,
        meta: JSON.stringify(e.meta ?? {}),
      },
    });
  } catch (err) {
    console.error("audit failed", err);
  }
}
