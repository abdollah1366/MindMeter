import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import "@fontsource/lalezar/400.css";
import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/600-italic.css";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { toPersianDigits } from "@/lib/scoring";
import { normalizeCertificateCode } from "@/lib/academy";
import { associationCertificateFee } from "@/lib/academy-server";
import { certificateVerifyUrl, toEnglishInstructorName, toEnglishName } from "@/lib/certificate";
import { requestAssociationCertificate } from "@/server/academy";
import { formatToman } from "@/lib/tehran-time";
import PrintButton from "@/components/PrintButton";
import CertificateDocument, { type CertificateDocData } from "@/components/CertificateDocument";

export const metadata: Metadata = { title: "گواهی پایان دوره", robots: { index: false } };

type Props = {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ view?: string }>;
};

type ViewMode = "both" | "fa" | "en";

export default async function CertificatePage({ params, searchParams }: Props) {
  const code = normalizeCertificateCode(decodeURIComponent((await params).code));
  const cert = code
    ? await db.certificate.findUnique({
        where: { code },
        include: { course: { select: { slug: true, titleEn: true } } },
      })
    : null;
  if (!cert) notFound();

  const sp = await searchParams;
  const view: ViewMode = sp.view === "fa" || sp.view === "en" || sp.view === "both" ? sp.view : "both";
  const user = await getCurrentUser();
  const owner = user?.id === cert.userId;
  const revoked = Boolean(cert.revokedAt);
  // کد ملی فقط به صاحب گواهی کامل نشان داده می‌شود؛ در استعلام عمومی چهار رقم آخر
  const nationalId = cert.nationalId ? (owner ? cert.nationalId : `******${cert.nationalId.slice(-4)}`) : null;
  const showAssociationLogo = cert.associationStatus === "APPROVED" && !revoked;
  const assocFee = owner && !revoked && cert.associationStatus !== "APPROVED" && cert.associationStatus !== "PENDING_APPROVAL"
    ? await associationCertificateFee()
    : 0;
  const pendingPayment = owner && cert.associationStatus === "AWAITING_PAYMENT"
    ? await db.payment.findFirst({ where: { certificateId: cert.id, status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { id: true } })
    : null;

  const qrSvg = await QRCode.toString(certificateVerifyUrl(cert.code), {
    type: "svg",
    margin: 1,
    width: 240,
    errorCorrectionLevel: "H",
    color: { dark: "#0e2a3f", light: "#ffffff" },
  });

  const doc: CertificateDocData = {
    code: cert.code,
    fullName: cert.fullName,
    fullNameEn: toEnglishName(cert.fullName, cert.fullNameEn),
    nationalId,
    courseTitle: cert.courseTitle,
    courseTitleEn: cert.courseTitleEn.trim() || cert.course.titleEn.trim() || cert.courseTitle,
    instructorName: cert.instructorName,
    instructorNameEn: toEnglishInstructorName(cert.instructorName, cert.instructorNameEn),
    hours: cert.hours,
    score: cert.score,
    issuedAt: cert.issuedAt,
    associationLogo: showAssociationLogo,
    qrSvg,
  };

  const showFa = view === "both" || view === "fa";
  const showEn = view === "both" || view === "en";
  const tabCls = (active: boolean) =>
    `mm-cert-toolbar-tab ${active ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`;

  return (
    <div className="mm-cert-root mx-auto max-w-5xl">
      <style>{`@media print { @page { size: A4 landscape; margin: 0; } }`}</style>

      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
            revoked ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg ${revoked ? "bg-rose-100" : "bg-emerald-100"}`}>
            {revoked ? "✗" : "✓"}
          </span>
          <span>
            <span className="block text-sm font-extrabold">
              {revoked ? "این گواهی باطل شده است." : "این گواهی معتبر است و توسط آکادمی مایندمتر صادر شده است."}
            </span>
            <span className="mt-0.5 block text-xs opacity-80">
              کد استعلام: <span dir="ltr">{cert.code}</span>
              {!owner && " · استعلام از طریق QR کد"}
            </span>
          </span>
        </div>

        {owner && !revoked && (
          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1" aria-label="انتخاب زبان گواهی">
              <Link href={`/certificates/${cert.code}?view=both`} className={tabCls(view === "both")}>هر دو</Link>
              <Link href={`/certificates/${cert.code}?view=fa`} className={tabCls(view === "fa")}>فارسی</Link>
              <Link href={`/certificates/${cert.code}?view=en`} className={tabCls(view === "en")}>English</Link>
            </nav>
            <PrintButton label={view === "both" ? "چاپ هر دو گواهی" : view === "fa" ? "چاپ گواهی فارسی" : "چاپ English Certificate"} />
          </div>
        )}
      </div>

      {owner && !revoked && (
        <p className="no-print mb-5 text-xs leading-6 text-slate-500">
          دو نسخه‌ی جداگانه‌ی فارسی و انگلیسی برای شما صادر شده است. با دکمه‌ی چاپ، هر گواهی در یک صفحه‌ی A4 افقی جداگانه چاپ یا به PDF ذخیره می‌شود. با اسکن QR کد روی هر گواهی، صفحه‌ی استعلام و تأیید اعتبار باز می‌شود.
        </p>
      )}

      <div className="mm-cert-stack space-y-8">
        {showFa && (
          <section className="mm-cert-print-page">
            {view === "both" && (
              <p className="no-print mb-2 text-center text-xs font-bold tracking-wide text-slate-400">نسخه‌ی فارسی</p>
            )}
            <div className={revoked ? "mm-cert-revoked" : ""}>
              <CertificateDocument lang="fa" data={doc} />
            </div>
          </section>
        )}

        {showEn && (
          <section className="mm-cert-print-page">
            {view === "both" && (
              <p className="no-print mb-2 text-center text-xs font-bold tracking-[0.2em] text-slate-400">ENGLISH VERSION</p>
            )}
            <div className={revoked ? "mm-cert-revoked" : ""}>
              <CertificateDocument lang="en" data={doc} />
            </div>
          </section>
        )}
      </div>

      {owner && !revoked && (
        <section className="no-print mt-6 rounded-3xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-600" aria-label="گواهی با آرم انجمن">
          {cert.associationStatus === "APPROVED" ? (
            <p className="font-bold text-emerald-700">این گواهی با آرم انجمن روان‌پزشکی ایران صادر شده است و آرم انجمن در بالای هر دو نسخه‌ی فارسی و انگلیسی نمایش داده می‌شود.</p>
          ) : cert.associationStatus === "PENDING_APPROVAL" ? (
            <p className="font-bold text-amber-700">درخواست آرم انجمن ثبت شده و در انتظار تأیید مدیر است؛ پس از تأیید، آرم انجمن روی هر دو گواهی قرار می‌گیرد.</p>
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
                  با پرداخت هزینه{assocFee > 0 ? ` (${formatToman(assocFee)})` : " (در حال حاضر بدون هزینه)"}، درخواست شما ثبت می‌شود و پس از تأیید مدیر، آرم انجمن در کنار آرم مایندمتر روی هر دو گواهی فارسی و انگلیسی قرار می‌گیرد. این گزینه اختیاری است و گواهی فعلی بدون آن هم معتبر است.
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

      <div className="no-print mt-5 flex flex-wrap items-center justify-center gap-4 text-sm">
        <Link href={`/academy/${cert.course.slug}`} className="text-brand-700 hover:underline">صفحه‌ی دوره</Link>
        <Link href="/certificates" className="text-slate-500 hover:text-brand-700 hover:underline">استعلام گواهی دیگر</Link>
        {owner && <span className="text-xs text-slate-400">شماره‌ی گواهی: {toPersianDigits(cert.code)}</span>}
      </div>
    </div>
  );
}
