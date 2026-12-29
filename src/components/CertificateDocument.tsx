import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { certificateHours, formatEnglishDate } from "@/lib/certificate";

export type CertificateLang = "fa" | "en";

export type CertificateDocData = {
  code: string;
  fullName: string;
  fullNameEn: string;
  /** کد ملی کامل یا ماسک‌شده با ارقام لاتین؛ در نسخه فارسی به ارقام فارسی تبدیل می‌شود */
  nationalId: string | null;
  courseTitle: string;
  courseTitleEn: string;
  instructorName: string;
  instructorNameEn: string;
  hours: number;
  score: number | null;
  issuedAt: Date;
  associationLogo: boolean;
  qrSvg: string;
};

export default function CertificateDocument({ lang, data }: { lang: CertificateLang; data: CertificateDocData }) {
  const isFa = lang === "fa";
  const { theory, practical } = certificateHours(data.hours);
  const code = data.code;
  const patternId = `mm-cert-grid-${lang}`;

  const name = isFa ? data.fullName : data.fullNameEn || data.fullName;
  const courseTitle = isFa ? data.courseTitle : data.courseTitleEn || data.courseTitle;
  const instructor = isFa ? data.instructorName : data.instructorNameEn || data.instructorName;
  const dateText = isFa ? formatJalali(data.issuedAt) : formatEnglishDate(data.issuedAt);
  const nationalId = data.nationalId ? (isFa ? toPersianDigits(data.nationalId) : data.nationalId) : null;
  const scoreText = data.score == null ? null : isFa ? toPersianDigits(data.score) : String(data.score);
  const theoryText = isFa ? `${toPersianDigits(theory)} ساعت` : `${theory} ${theory === 1 ? "Hour" : "Hours"}`;
  const practicalText = isFa ? `${toPersianDigits(practical)} ساعت` : `${practical} ${practical === 1 ? "Hour" : "Hours"}`;

  return (
    <div className={`mm-cert-page ${isFa ? "mm-cert-fa" : "mm-cert-en"}`}>
      <article className="mm-cert-sheet" dir={isFa ? "rtl" : "ltr"} lang={isFa ? "fa" : "en"} aria-label={isFa ? "گواهی پایان دوره فارسی" : "English Certificate of Completion"}>
        {/* نقش پس‌زمینه */}
        <svg className="mm-cert-pattern" viewBox="0 0 1200 848" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M24 1 L47 24 L24 47 L1 24 Z" fill="none" stroke="#c9a55c" strokeOpacity="0.14" strokeWidth="0.8" />
              <circle cx="24" cy="24" r="2.2" fill="#0f766e" fillOpacity="0.09" />
            </pattern>
          </defs>
          <rect width="1200" height="848" fill={`url(#${patternId})`} />
          <path d="M0 0 C 210 150 390 150 600 0" fill="none" stroke="#c9a55c" strokeOpacity="0.13" strokeWidth="2" />
          <path d="M1200 848 C 990 698 810 698 600 848" fill="none" stroke="#0f766e" strokeOpacity="0.10" strokeWidth="2" />
          <circle cx="1050" cy="140" r="170" fill="none" stroke="#c9a55c" strokeOpacity="0.12" strokeWidth="1.5" />
          <circle cx="1050" cy="140" r="140" fill="none" stroke="#c9a55c" strokeOpacity="0.09" strokeWidth="1" strokeDasharray="3 7" />
          <circle cx="150" cy="710" r="150" fill="none" stroke="#0f766e" strokeOpacity="0.10" strokeWidth="1.5" />
        </svg>

        {/* واترمارک مدال */}
        <svg className="mm-cert-watermark" viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="110" cy="110" r="102" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="110" cy="110" r="91" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 5" />
          <circle cx="110" cy="110" r="72" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M110 22 L123 88 L188 64 L142 108 L198 132 L128 121 L110 198 L92 121 L22 132 L78 108 L32 64 L97 88 Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <text x="110" y="104" textAnchor="middle" fontSize="34" fontFamily="Cinzel, Georgia, serif" fontWeight="700" fill="currentColor">MM</text>
          <text x="110" y="127" textAnchor="middle" fontSize="8.5" letterSpacing="3.2" fontFamily="Cinzel, Georgia, serif" fill="currentColor">ACADEMY</text>
        </svg>

        <span className="mm-cert-corner mm-cert-corner-tl" aria-hidden="true" />
        <span className="mm-cert-corner mm-cert-corner-tr" aria-hidden="true" />
        <span className="mm-cert-corner mm-cert-corner-bl" aria-hidden="true" />
        <span className="mm-cert-corner mm-cert-corner-br" aria-hidden="true" />
        <span className="mm-cert-frame" aria-hidden="true" />

        <div className="mm-cert-inner">
          <header className="mm-cert-head">
            <div className="mm-cert-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-512.png" alt={isFa ? "مایندمتر" : "MindMeter"} />
              <div>
                <strong>{isFa ? "آکادمی مایندمتر" : "MindMeter Academy"}</strong>
                <span>{isFa ? "MINDMETER ACADEMY" : "PSYCHOLOGY • EDUCATION • VERIFIED"}</span>
              </div>
            </div>
            <div className="mm-cert-head-right">
              {data.associationLogo && (
                <span className="mm-cert-assoc">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/association-psychiatry.png" alt={isFa ? "انجمن روان‌پزشکی ایران" : "Iran Psychiatric Association"} />
                </span>
              )}
              <span className="mm-cert-ref">
                <span>{isFa ? "کد استعلام" : "Certificate ID"}</span>
                <code>{code}</code>
              </span>
            </div>
          </header>

          <div className="mm-cert-titles">
            <p className="mm-cert-kicker">{isFa ? "MINDMETER ACADEMY • OFFICIAL CERTIFICATE" : "MINDMETER ACADEMY • OFFICIAL CERTIFICATE"}</p>
            <h1 className="mm-cert-title">{isFa ? "گواهی پایان دوره" : "Certificate of Completion"}</h1>
            <p className="mm-cert-subtitle">{isFa ? "Certificate of Completion" : "Awarded for successful completion of the professional course"}</p>
            <div className="mm-cert-rule" aria-hidden="true"><span /></div>
          </div>

          <section className="mm-cert-body">
            <p className="mm-cert-present">{isFa ? "بدین‌وسیله گواهی می‌شود" : "This is to certify that"}</p>
            <p className="mm-cert-name">{name}</p>
            {nationalId && (
              <p className="mm-cert-nid">
                {isFa ? "کد ملی" : "National ID"}: <span dir={isFa ? "rtl" : "ltr"}>{nationalId}</span>
              </p>
            )}
            <p className="mm-cert-course">
              {isFa ? (
                <>دوره‌ی آموزشی <b>«{courseTitle}»</b> را با موفقیت به پایان رسانده است.</>
              ) : (
                <>has successfully completed the professional course <b>“{courseTitle}”</b>.</>
              )}
            </p>
            {scoreText && (
              <p className="mm-cert-score">
                {isFa ? `نمره‌ی آزمون پایانی: ${scoreText} از ۱۰۰` : `Final Assessment Score: ${scoreText} / 100`}
              </p>
            )}
            <div className="mm-cert-hours">
              <div className="mm-cert-hour">
                <span>{isFa ? "آموزش تئوری" : "Theory Training"}</span>
                <strong>{theoryText}</strong>
              </div>
              <div className="mm-cert-hour">
                <span>{isFa ? "آموزش عملی" : "Practical Training"}</span>
                <strong>{practicalText}</strong>
              </div>
            </div>
          </section>

          <footer className="mm-cert-foot">
            <div className="mm-cert-sign">
              <span className="mm-cert-line" aria-hidden="true" />
              <strong>{instructor}</strong>
              <span>{isFa ? "مدرس دوره" : "Course Instructor"}</span>
            </div>

            <div className="mm-cert-qr">
              <div className="mm-cert-qrbox" dangerouslySetInnerHTML={{ __html: data.qrSvg }} />
              <div className="mm-cert-qrtext">
                <strong>{isFa ? "استعلام اصالت گواهی" : "Verify this Certificate"}</strong>
                <span>{isFa ? "با اسکن QR کد، اعتبار گواهی را در سایت مایندمتر ببینید" : "Scan the QR code to verify this certificate at mindmetr.ir"}</span>
                <code>{code}</code>
              </div>
            </div>

            <div className="mm-cert-date">
              <span className="mm-cert-line" aria-hidden="true" />
              <strong>{dateText}</strong>
              <span>{isFa ? "تاریخ صدور" : "Date of Issue"}</span>
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
}
