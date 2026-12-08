import { ALL_FREQUENT_QUESTIONS } from "../data/support-topics";

// Deliberate allowlist. Do not copy a ticket body into a suggested response.
const DRAFTS: ReadonlyMap<string, string> = new Map([
  ["c1", "سلام. لطفاً شمارهٔ واردشده را بررسی کنید و بعد از کمی صبر یک‌بار دیگر درخواست کد بدهید. اگر پیامک نرسید، بفرمایید در کدام مرحله (ورود یا بازیابی رمز) مشکل داشتید. لطفاً خود کد تأیید یا رمز عبورتان را در تیکت نفرستید."],
  ["c3", "سلام. از صفحهٔ نتیجهٔ آزمون، «گزارش چاپی» را باز کنید. در پنجرهٔ چاپ، به‌جای چاپگر گزینهٔ ذخیره به‌صورت PDF را انتخاب کنید. اگر گزینه را پیدا نکردید، نوع دستگاه و مرورگرتان را بفرمایید؛ نیازی به ارسال نتیجهٔ آزمون نیست."],
  ["c7", "سلام. در صفحهٔ ورود روی «فراموشی رمز عبور» بزنید و مراحل بازیابی را دنبال کنید. لطفاً رمز یا کد تأیید را در تیکت ارسال نکنید."],
  ["a1", "سلام. از بخش «آکادمی» وارد صفحهٔ دورهٔ موردنظر شوید. توضیحات دوره را ببینید و گزینهٔ ثبت‌نام همان صفحه را بزنید. اگر گزینهٔ ثبت‌نام را نمی‌بینید، نام دوره را بفرمایید تا راهنمایی کنیم."],
  ["a3", "سلام. شرایط صدور گواهی در صفحهٔ همان دوره نوشته شده است. اگر دوره آزمون پایانی دارد، شرایط تکمیل دوره و حد نصاب آزمون را در توضیحات آن بررسی کنید."],
  ["a5", "سلام. لطفاً صفحهٔ درس را یک‌بار تازه کنید و اتصال اینترنت را بررسی کنید. اگر ویدئو هنوز باز نمی‌شود، نام دوره، شمارهٔ جلسه و متن خطا را همین‌جا بفرستید. نیازی به ارسال رمز یا اطلاعات پرداخت نیست."],
]);

type TicketForDraft = {
  topic: string;
  subject: string;
  status: string;
  priority: string;
  paymentId: string | null;
  messages: readonly { body: string; isStaff: boolean }[];
};

function normalize(text: string) {
  return text.normalize("NFC").replace(/ي/g, "ی").replace(/ك/g, "ک")
    .replace(/[\s\u200c]+/gu, " ").trim().replace(/[؟?!\.]+$/u, "").trim();
}

export function suggestSupportReply(ticket: TicketForDraft): string | undefined {
  if (
    ticket.status !== "OPEN" || ticket.priority === "HIGH" || ticket.paymentId !== null ||
    ticket.messages.length !== 1 || ticket.messages[0].isStaff
  ) return;

  // Suggest only for a clear, single FAQ. A modified body can introduce new or
  // sensitive information, so leave it to the person reading the ticket.
  const subject = normalize(ticket.subject);
  if (!subject || normalize(ticket.messages[0].body) !== subject) return;
  const question = ALL_FREQUENT_QUESTIONS.find((item) =>
    item.topic === ticket.topic && DRAFTS.has(item.id) && normalize(item.question) === subject,
  );
  return question ? DRAFTS.get(question.id) : undefined;
}
