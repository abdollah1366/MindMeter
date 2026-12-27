import type { Metadata } from "next";
import ManualPaymentCard from "@/components/ManualPaymentCard";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { displayName, clinicianFullName } from "@/lib/clinicians";
import { formatTehran, formatToman } from "@/lib/tehran-time";
import { PAYMENT_HOLD_MIN, releaseStaleHolds } from "@/lib/scheduling";
import { toPersianDigits } from "@/lib/scoring";
import { startPayment } from "@/server/booking";
import { afterPaymentPath } from "@/lib/payments";
import { getTest } from "@/data/tests";
import { clinicianPlan, planCountsLabel } from "@/lib/clinician-plans";
import { formatJalali } from "@/lib/jalali";

export const metadata: Metadata = { title: "پرداخت" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ failed?: string }> };

export default async function PayPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { failed } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/pay/${id}`);
  await releaseStaleHolds();
  const payment = await db.payment.findUnique({
    where: { id },
    include: {
      appointment: { include: { clinician: { include: { user: true } } } },
      enrollment: { include: { course: true } },
      testPurchase: true,
      clinicianPlan: true,
      subscription: { include: { plan: true } },
      certificate: { select: { code: true, courseTitle: true, associationStatus: true } },
      gameTokenPurchase: { select: { tokens: true, status: true, packId: true } },
    },
  });
  if (!payment || payment.userId !== user.id) notFound();
  if (payment.status === "PAID") redirect(await afterPaymentPath(payment));
  if (payment.subscription) return <SubscriptionPay payment={payment} subscription={payment.subscription} failed={Boolean(failed)} />;
  if (payment.clinicianPlan) return <PlanPay payment={payment} plan={payment.clinicianPlan} failed={Boolean(failed)} />;
  if (payment.testPurchase) return <TestPay payment={payment} purchase={payment.testPurchase} failed={Boolean(failed)} />;
  if (payment.certificate) return <CertificatePay payment={payment} certificate={payment.certificate} failed={Boolean(failed)} />;
  if (payment.gameTokenPurchase) return <GameTokenPay payment={payment} purchase={payment.gameTokenPurchase} failed={Boolean(failed)} />;
  const e = payment.enrollment;
  if (payment.enrollmentId) return <CoursePay payment={payment} enrollment={e} failed={Boolean(failed)} />;
  const a = payment.appointment;
  const expired = !a || a.status !== "PENDING_PAYMENT";

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">پرداخت هزینه‌ی ویزیت</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        {a && (
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">متخصص</dt>
              <dd className="font-medium">
                {clinicianFullName(a.clinician, a.clinician.user)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">زمان</dt>
              <dd className="font-medium">{formatTehran(a.startsAt)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
              <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
              <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
            </div>
          </dl>
        )}

        {failed && !expired && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}

        {expired ? (
          <div className="mt-6 text-sm leading-7 text-slate-600">
            <p className="rounded-xl bg-amber-50 p-3 text-amber-800">
              مهلت پرداخت این نوبت تمام شده و زمان آزاد شده است. لطفاً دوباره نوبت بگیرید.
            </p>
            {a && (
              <Link href={`/clinicians/${a.clinicianId}#booking`} className="mt-4 inline-block rounded-xl bg-brand-600 px-5 py-2 text-white">
                رزرو دوباره
              </Link>
            )}
          </div>
        ) : (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              <p className="mt-3 text-center text-xs leading-6 text-slate-400">
                این نوبت تا {toPersianDigits(PAYMENT_HOLD_MIN)} دقیقه برای شما نگه داشته می‌شود.
                {payment.provider === "DEV" && " در حالت توسعه پولی جابه‌جا نمی‌شود."}
              </p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

function CoursePay({
  payment,
  enrollment: e,
  failed,
}: {
  payment: { id: string; amount: number; provider: string };
  enrollment: { status: string; couponCode: string | null; course: { title: string; slug: string; price: number } } | null;
  failed: boolean;
}) {
  const payable = e?.status === "PENDING_PAYMENT";
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">پرداخت شهریه‌ی دوره</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        {e && (
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">دوره</dt>
              <dd className="font-medium">{e.course.title}</dd>
            </div>
            {e.couponCode && (
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">کد تخفیف</dt>
                <dd className="font-medium" dir="ltr">{e.couponCode}</dd>
              </div>
            )}
            {e.course.price !== payment.amount && (
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">قیمت دوره</dt>
                <dd className="text-slate-400 line-through">{formatToman(e.course.price)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
              <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
              <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
            </div>
          </dl>
        )}
        {failed && payable && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}
        {payable ? (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              {payment.provider === "DEV" && <p className="mt-3 text-center text-xs text-slate-400">در حالت توسعه پولی جابه‌جا نمی‌شود.</p>}
            </form>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">این پرداخت دیگر معتبر نیست. لطفاً از صفحه‌ی دوره دوباره ثبت‌نام کنید.</p>
        )}
        {e && (
          <Link href={`/academy/${e.course.slug}`} className="mt-4 block text-center text-sm text-slate-500 hover:text-brand-600">
            بازگشت به صفحه‌ی دوره
          </Link>
        )}
      </div>
    </div>
  );
}

function TestPay({
  payment,
  purchase,
  failed,
}: {
  payment: { id: string; amount: number; provider: string };
  purchase: { testSlug: string; status: string };
  failed: boolean;
}) {
  const test = getTest(purchase.testSlug);
  const payable = purchase.status === "PENDING_PAYMENT";
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">پرداخت هزینه‌ی آزمون</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">آزمون</dt>
            <dd className="text-end font-medium">{test?.title ?? purchase.testSlug}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">تعداد اجرا</dt>
            <dd className="font-medium">یک بار</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
            <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
            <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
          </div>
        </dl>
        {failed && payable && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}
        {payable ? (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              {payment.provider === "DEV" && <p className="mt-3 text-center text-xs text-slate-400">در حالت توسعه پولی جابه‌جا نمی‌شود.</p>}
            </form>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">این پرداخت دیگر معتبر نیست.</p>
        )}
        <Link href={`/tests/${purchase.testSlug}`} className="mt-4 block text-center text-sm text-slate-500 hover:text-brand-600">
          بازگشت به صفحه‌ی آزمون
        </Link>
      </div>
    </div>
  );
}

function CertificatePay({
  payment,
  certificate,
  failed,
}: {
  payment: { id: string; amount: number; provider: string };
  certificate: { code: string; courseTitle: string; associationStatus: string };
  failed: boolean;
}) {
  const payable = certificate.associationStatus === "AWAITING_PAYMENT";
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">پرداخت گواهی با آرم انجمن روان‌پزشکی ایران</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">دوره</dt>
            <dd className="text-end font-medium">{certificate.courseTitle}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">کد گواهی</dt>
            <dd className="font-mono font-medium" dir="ltr">{certificate.code}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
            <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
            <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs leading-6 text-slate-500">
          پس از پرداخت موفق، درخواست شما برای تأیید مدیر ثبت می‌شود و آرم انجمن روان‌پزشکی ایران هم‌راه با آرم مایندمتر روی گواهی قرار می‌گیرد.
        </p>
        {failed && payable && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}
        {payable ? (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              {payment.provider === "DEV" && <p className="mt-3 text-center text-xs text-slate-400">در حالت توسعه پولی جابه‌جا نمی‌شود.</p>}
            </form>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">این پرداخت دیگر معتبر نیست.</p>
        )}
        <Link href={`/certificates/${certificate.code}`} className="mt-4 block text-center text-sm text-slate-500 hover:text-brand-600">
          بازگشت به گواهی
        </Link>
      </div>
    </div>
  );
}

function GameTokenPay({
  payment,
  purchase,
  failed,
}: {
  payment: { id: string; amount: number; provider: string };
  purchase: { tokens: number; status: string; packId: string };
  failed: boolean;
}) {
  const payable = purchase.status === "PENDING_PAYMENT";
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">خرید ژتون بازی روزانه</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">بسته</dt>
            <dd className="font-medium">{toPersianDigits(purchase.tokens)} ژتون</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
            <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
            <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
          </div>
        </dl>
        {failed && payable && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}
        {payable ? (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              {payment.provider === "DEV" && <p className="mt-3 text-center text-xs text-slate-400">در حالت توسعه پولی جابه‌جا نمی‌شود.</p>}
            </form>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">این پرداخت دیگر معتبر نیست.</p>
        )}
        <Link href="/game" className="mt-4 block text-center text-sm text-slate-500 hover:text-brand-600">
          بازگشت به بازی روزانه
        </Link>
      </div>
    </div>
  );
}

function SubscriptionPay({
  payment,
  subscription,
  failed,
}: {
  payment: { id: string; amount: number; provider: string };
  subscription: { status: string; startsAt: Date; endsAt: Date; plan: { name: string; days: number } | null };
  failed: boolean;
}) {
  const payable = subscription.status === "PENDING";
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">پرداخت اشتراک متخصص</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">پلن</dt>
            <dd className="text-end font-medium">{subscription.plan?.name ?? "اشتراک متخصص"}</dd>
          </div>
          {subscription.plan && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">مدت</dt>
              <dd className="font-medium">{toPersianDigits(subscription.plan.days)} روز</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
            <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
            <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
          </div>
        </dl>
        {failed && payable && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}
        {payable ? (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              {payment.provider === "DEV" && <p className="mt-3 text-center text-xs text-slate-400">در حالت توسعه پولی جابه‌جا نمی‌شود.</p>}
            </form>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">این پرداخت دیگر معتبر نیست. لطفاً از صفحه‌ی اشتراک دوباره اقدام کنید.</p>
        )}
        <Link href="/panel/subscription" className="mt-4 block text-center text-sm text-slate-500 hover:text-brand-600">
          بازگشت به اشتراک من
        </Link>
      </div>
    </div>
  );
}

function PlanPay({
  payment,
  plan,
  failed,
}: {
  payment: { id: string; amount: number; provider: string };
  plan: { kind: string; status: string; expiresAt: Date | null };
  failed: boolean;
}) {
  const def = clinicianPlan(plan.kind);
  const payable = plan.status === "PENDING_PAYMENT";
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-extrabold">پرداخت بسته‌ی تست متخصص</h1>
      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6">
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">بسته</dt>
            <dd className="text-end font-medium">{def?.title ?? "بسته‌ی تست"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">تعداد تست</dt>
            <dd className="font-medium">{planCountsLabel(plan)}</dd>
          </div>
          {plan.expiresAt && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">اعتبار تا</dt>
              <dd className="font-medium">{formatJalali(plan.expiresAt)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
            <dt className="text-slate-500">مبلغ قابل پرداخت</dt>
            <dd className="text-lg font-extrabold text-brand-700">{formatToman(payment.amount)}</dd>
          </div>
        </dl>
        {failed && payable && (
          <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.</p>
        )}
        {payable ? (
          <>
            <ManualPaymentCard paymentId={payment.id} amount={payment.amount} />
            <form action={startPayment} className="mt-6">
              <input type="hidden" name="paymentId" value={payment.id} />
              <button className="w-full rounded-xl bg-slate-100 py-3 font-bold text-slate-700 hover:bg-slate-200">
                {payment.provider === "DEV" ? "پرداخت آزمایشی (حالت توسعه)" : "یا پرداخت آنلاین با زرین‌پال"}
              </button>
              {payment.provider === "DEV" && <p className="mt-3 text-center text-xs text-slate-400">در حالت توسعه پولی جابه‌جا نمی‌شود.</p>}
            </form>
          </>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">این پرداخت دیگر معتبر نیست. لطفاً از پنل متخصص بسته‌ی دیگری انتخاب کنید.</p>
        )}
        <Link href="/panel/tests" className="mt-4 block text-center text-sm text-slate-500 hover:text-brand-600">
          بازگشت به پنل متخصص
        </Link>
      </div>
    </div>
  );
}
