/**
 * قالب‌های متنی اعلان‌های سامانه‌ی همکاری (خالص و قابل تست).
 * هیچ امتیاز، تحلیل هوشمند یا داده‌ی داخلی در متن اعلان‌ها قرار نمی‌گیرد.
 */
import { SITE_URL } from "../site";
import { formatJalali } from "../jalali";

export type CareerNotificationTemplate =
  | "SUBMISSION_RECEIVED"
  | "ADMIN_NEW_APPLICATION"
  | "DOCUMENTS_NEEDED"
  | "INTERVIEW_INVITATION"
  | "INTERVIEW_REMINDER"
  | "PRACTICAL_INVITATION"
  | "TRIAL_INVITATION"
  | "STATUS_CHANGE"
  | "FINAL_OUTCOME"
  | "TALENT_POOL"
  | "TALENT_INVITATION"
  | "DATA_REQUEST";

export type NotificationPayload = {
  name?: string;
  positionTitle?: string;
  trackingCode?: string;
  statusLabel?: string;
  note?: string;
  scheduledAt?: string | Date;
  link?: string;
  dataRequestType?: string;
};

/** رندر متن پیامک از قالب؛ هیچ امتیاز یا تحلیل داخلی در پیام‌ها قرار نمی‌گیرد. */
export function renderNotification(template: CareerNotificationTemplate, p: NotificationPayload): string {
  const portal = `${SITE_URL}${p.link ?? "/careers/my"}`;
  const track = `${SITE_URL}/careers/track`;
  const name = p.name?.trim() || "همراه گرامی";
  const code = p.trackingCode ?? "";
  switch (template) {
    case "SUBMISSION_RECEIVED":
      return `مایندمتر: ${name}، درخواست شما برای «${p.positionTitle ?? "موقعیت انتخابی"}» ثبت شد.\nکد پیگیری: ${code}\nوضعیت را در ${track} یا ${portal} ببینید.`;
    case "ADMIN_NEW_APPLICATION":
      return `مایندمتر (مدیریت): درخواست جدید برای «${p.positionTitle ?? "-"}» ثبت شد. کد پیگیری: ${code}${p.link ? `\n${SITE_URL}${p.link}` : ""}`;
    case "DOCUMENTS_NEEDED":
      return `مایندمتر: ${name}، برای ادامه‌ی بررسی درخواست «${p.positionTitle ?? ""}» نیاز به تکمیل مدرک یا توضیح است.${p.note ? `\nتوضیح: ${p.note}` : ""}\n${portal}`;
    case "INTERVIEW_INVITATION":
    case "INTERVIEW_REMINDER":
    case "PRACTICAL_INVITATION":
    case "TRIAL_INVITATION": {
      const whenDate = p.scheduledAt ? new Date(p.scheduledAt) : null;
      const when = whenDate && Number.isFinite(whenDate.getTime()) ? `\nزمان: ${formatJalali(whenDate)}` : "";
      const label =
        template === "INTERVIEW_INVITATION"
          ? "دعوت به مصاحبه"
          : template === "INTERVIEW_REMINDER"
            ? "یادآوری مصاحبه"
            : template === "PRACTICAL_INVITATION"
              ? "دعوت به ارزیابی عملی"
              : "دعوت به دوره‌ی آزمایشی";
      return `مایندمتر: ${name}، برای «${p.positionTitle ?? ""}» ${label} ثبت شد.${when}${p.note ? `\n${p.note}` : ""}\nجزئیات در پرتال شما: ${portal}`;
    }
    case "STATUS_CHANGE":
      return `مایندمتر: ${name}، وضعیت درخواست «${p.positionTitle ?? ""}» به «${p.statusLabel ?? "به‌روزرسانی شد"}» تغییر کرد.${p.note ? `\n${p.note}` : ""}\n${portal}`;
    case "FINAL_OUTCOME":
      return `مایندمتر: ${name}، نتیجه‌ی نهایی درخواست «${p.positionTitle ?? ""}»: ${p.statusLabel ?? "ثبت شد"}.${p.note ? `\n${p.note}` : ""}\n${portal}`;
    case "TALENT_POOL":
      return `مایندمتر: ${name}، با رضایت شما اطلاعاتتان در بانک استعدادها برای فرصت‌های آینده نگهداری می‌شود. هر زمان می‌توانید از پرتال خارج شوید: ${portal}`;
    case "TALENT_INVITATION":
      return `مایندمتر: ${name}، فرصت همکاری «${p.positionTitle ?? ""}» با پروفایل شما در بانک استعدادها تطابق دارد. برای مشاهده و ثبت درخواست به ${portal} یا ${SITE_URL}/careers${p.note ? `\n${p.note}` : ""} بروید.`;
    case "DATA_REQUEST":
      return `مایندمتر: ${name}، درخواست «${p.dataRequestType === "DELETION" ? "حذف" : "اصلاح"} اطلاعات» شما ثبت شد و در حال بررسی است.`;
    default:
      return `مایندمتر: به‌روزرسانی جدیدی درباره‌ی درخواست همکاری شما وجود دارد.\n${portal}`;
  }
}
