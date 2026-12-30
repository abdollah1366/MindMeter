import ManualPaymentCard from "@/components/ManualPaymentCard";
import { paymentProviderAvailable } from "@/lib/zarinpal";
import { startPayment } from "@/server/booking";
import { toPersianDigits } from "@/lib/scoring";

type Props = {
  paymentId: string;
  amount: number;
  provider: string;
  /** برای نوبت ویزیت: مدت نگهداری زمان رزرو (دقیقه) */
  holdMinutes?: number;
};

/**
 * روش‌های پرداخت یک پرداخت:
 * - زرین‌پال فقط وقتی provider=ZARINPAL و مرچنت تنظیم شده باشد.
 * - پرداخت آزمایشی (DEV) فقط در محیط غیرتولید.
 * - پرداخت دستی (کارت به کارت) همیشه به عنوان جایگزین/روش اصلی نمایش داده می‌شود.
 */
export default function PaymentActions({ paymentId, amount, provider, holdMinutes }: Props) {
  const online = provider === "ZARINPAL" && paymentProviderAvailable("ZARINPAL");
  const dev = provider === "DEV" && paymentProviderAvailable("DEV");

  const holdNote = holdMinutes ? (
    <p className="mt-3 text-center text-xs leading-6 text-slate-400">
      این نوبت تا {toPersianDigits(holdMinutes)} دقیقه برای شما نگه داشته می‌شود.
      {dev && " در حالت توسعه پولی جابه‌جا نمی‌شود."}
    </p>
  ) : null;

  return (
    <>
      <ManualPaymentCard paymentId={paymentId} amount={amount} />
      {online || dev ? (
        <form action={startPayment} className="mt-6">
          <input type="hidden" name="paymentId" value={paymentId} />
          <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
            {dev ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
          </button>
          {holdNote}
        </form>
      ) : (
        <>
          <p className="mt-3 text-center text-xs leading-6 text-slate-400">
            در حال حاضر پرداخت آنلاین فعال نیست؛ لطفاً از پرداخت کارت به کارت استفاده کنید.
          </p>
          {holdNote}
        </>
      )}
    </>
  );
}
