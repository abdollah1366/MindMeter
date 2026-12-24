import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { normalizeCertificateCode } from "@/lib/academy";
import { associationCertificateFee } from "@/lib/academy-server";
import { requestAssociationCertificate } from "@/server/academy";
import { formatToman } from "@/lib/tehran-time";
import PrintButton from "@/components/PrintButton";

export const metadata: Metadata = { title: "گواهی پایان دوره", robots: { index: false } };

type Props = { params: Promise<{ code: string }> };

export default async function CertificatePage({ params }: Props) {
  const code = normalizeCertificateCode(decodeURIComponent((await params).code));
  const cert = code ? await db.certificate.findUnique({ where: { code }, include: { course: { select: { slug: true } } } }) : null;
  if (!cert) notFound();
  const user = await getCurrentUser();
  const owner = user?.id === cert.userId;
  const revoked = Boolean(cert.revokedAt);
  // کد ملی فقط به صاحب گواهی نشان داده می‌شود؛ در استعلام عمومی چهار رقم آخر
  const nid = cert.nationalId ? (owner ? toPersianDigits(cert.nationalId) : `******${toPersianDigits(cert.nationalId.slice(-4))}`) : null;
  const showAssociationLogo = cert.associationStatus === "APPROVED" && !revoked;
  const assocFee = owner && !revoked && cert.associationStatus !== "APPROVED" && cert.associationStatus !== "PENDING_APPROVAL"
    ? await associationCertificateFee()
    : 0;
  const pendingPayment = owner && cert.associationStatus === "AWAITING_PAYMENT"
    ? await db.payment.findFirst({ where: { certificateId: cert.id, status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { id: true } })
    : null;

  return (
    <div className="mx-auto max-w-4xl">
      <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } }`}</style>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className={`rounded-2xl px-4 py-2 text-sm ${revoked ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {revoked ? "✗ این گواهی باطل شده است." : "✓ این گواهی معتبر است و توسط مایندمتر صادر شده است."}
        </div>
        {owner && !revoked && <PrintButton />}
      </div>

      <article className={`print-area relative overflow-hidden rounded-3xl border-[10px] border-double border-brand-200 bg-white p-10 text-center shadow-sm ${revoked ? "opacity-50" : ""}`}>
        <svg viewBox="0 0 400 200" className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" preserveAspectRatio="none" aria-hidden>
          <circle cx="380" cy="10" r="90" fill="#0F766E" />
          <circle cx="20" cy="195" r="80" fill="#7C3AED" />
        </svg>
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-512.png" alt="مایندمتر" className="h-16 w-16 shrink-0 rounded-2xl object-contain" />
            <div className="min-w-0 flex-1 text-center">
              <p className="text-2xl font-black text-brand-700">آکادمی مایندمتر</p>
              <p className="text-xs text-slate-400" dir="ltr">www.mindmetr.ir</p>
            </div>
            {showAssociationLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/icons/association-psychiatry.png" alt="انجمن روان‌پزشکی ایران" className="h-20 w-auto shrink-0 object-contain" />
            ) : (
              <div className="h-16 w-16 shrink-0" aria-hidden="true" />
            )}
          </div>
          <h1 className="mt-6 text-4xl font-black tracking-tight text-calm-700">گواهی پایان دوره</h1>
          <p className="mt-8 text-slate-500">بدین‌وسیله گواهی می‌شود</p>
          <p className="mt-3 text-3xl font-extrabold text-ink">{cert.fullName}</p>
          {nid && <p className="mt-1 text-sm text-slate-500">کد ملی {nid}</p>}
          <p className="mt-6 leading-9 text-slate-600">
            دوره‌ی آموزشی <b className="text-ink">«{cert.courseTitle}»</b> را به مدت {toPersianDigits(cert.hours)} ساعت آموزشی
            {cert.score != null && <> با نمره‌ی {toPersianDigits(cert.score)} از ۱۰۰</>} با موفقیت به پایان رسانده است.
          </p>
          <div className="mt-10 grid grid-cols-3 items-end gap-6 text-sm">
            <div>
              <p className="font-bold">{cert.instructorName}</p>
              <p className="mt-1 border-t border-dashed border-slate-300 pt-1 text-xs text-slate-400">مدرس دوره</p>
            </div>
            <div>
              <p className="font-mono text-base font-bold tracking-widest" dir="ltr">{cert.code}</p>
              <p className="mt-1 border-t border-dashed border-slate-300 pt-1 text-xs text-slate-400">کد استعلام</p>
            </div>
            <div>
              <p className="font-bold">{formatJalali(cert.issuedAt)}</p>
              <p className="mt-1 border-t border-dashed border-slate-300 pt-1 text-xs text-slate-400">تاریخ صدور</p>
            </div>
          </div>
          <p className="mt-8 text-[11px] text-slate-400">
            برای استعلام، کد بالا را در <span dir="ltr">www.mindmetr.ir/certificates</span> وارد کنید. این گواهی آموزشی است و مجوز درمانگری یا پروانه‌ی حرفه‌ای محسوب نمی‌شود.
          </p>
        </div>
      </article>

      {owner && !revoked && (
        <section className="no-print mt-5 rounded-3xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-600" aria-label="گواهی با آرم انجمن">
          {cert.associationStatus === "APPROVED" ? (
            <p className="font-bold text-emerald-700">این گواهی با آرم انجمن روان‌پزشکی ایران صادر شده است و آرم انجمن در بالای گواهی در کنار آرم مایندمتر نمایش داده می‌شود.</p>
          ) : cert.associationStatus === "PENDING_APPROVAL" ? (
            <p className="font-bold text-amber-700">درخواست آرم انجمن ثبت شده و در انتظار تأیید مدیر است؛ پس از تأیید، آرم انجمن روی گواهی قرار می‌گیرد.</p>
          ) : cert.associationStatus === "AWAITING_PAYMENT" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>پرداخت هزینه آرم انجمن کامل نشده است.</p>
              {pendingPayment && (
                <Link href={`/pay/${pendingPayment.id}`} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
                  ادامه پرداخت
                </Link>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-extrabold text-slate-800">نسخه رسمی با آرم انجمن روان‌پزشکی ایران</p>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  با پرداخت هزینه{assocFee > 0 ? ` (${formatToman(assocFee)})` : " (در حال حاضر بدون هزینه)"}، درخواست شما ثبت می‌شود و پس از تأیید مدیر، آرم انجمن در کنار آرم مایندمتر روی گواهی قرار می‌گیرد. این گزینه اختیاری است و گواهی فعلی بدون آن هم معتبر است.
                </p>
                {cert.associationStatus === "REJECTED" && <p className="mt-1 text-xs font-bold text-rose-600">درخواست قبلی توسط مدیر رد شده است؛ می‌توانید دوباره درخواست دهید.</p>}
              </div>
              <form action={requestAssociationCertificate}>
                <input type="hidden" name="certificateId" value={cert.id} />
                <button className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
                  {assocFee > 0 ? "درخواست و پرداخت" : "درخواست (با تأیید مدیر)"}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      <div className="no-print mt-5 text-center text-sm">
        <Link href={`/academy/${cert.course.slug}`} className="text-brand-700 hover:underline">صفحه‌ی دوره</Link>
      </div>
    </div>
  );
}
