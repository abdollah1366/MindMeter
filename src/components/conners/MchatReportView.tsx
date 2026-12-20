import type { MchatScoreOutput } from "@/lib/mchat/scoring";
import { faDate, faDateTime, faNum } from "@/lib/conners/ui";

export type MchatReportData = {
  id: string;
  completedAtISO: string;
  subjectName: string;
  birthDateISO: string | null;
  ageMonths: number | null;
  sexLabel: string | null;
  respondentName: string | null;
  respondentRelation: string | null;
  timepointLabel: string;
  definitionVersion: string;
  scoringKeyVersion: string;
  scoringEngineVersion: string;
  score: MchatScoreOutput;
  followUp: { score: number; finalStatus: string; notes: string | null; createdAtISO: string } | null;
  itemRows: { itemId: number; text: string; answerLabel: string; score: number }[] | null;
};

const RISK_LABEL: Record<string, string> = {
  LOW: "خطر پایین",
  MODERATE: "خطر متوسط",
  HIGH: "خطر بالا",
};
const SCREENING_LABEL: Record<string, string> = {
  NEGATIVE: "منفی",
  FOLLOW_UP_REQUIRED: "نیازمند مصاحبه پیگیری",
  POSITIVE: "مثبت",
};

const RISK_TEXT: Record<string, string> = {
  LOW: "بر اساس پاسخ‌های شما، کودک در محدوده خطر پایین قرار دارد. ادامه پایش رشد، گفتار و تعامل اجتماعی کودک توصیه می‌شود. اگر کودک کمتر از ۲۴ ماه سن دارد، غربالگری مجدد پس از رسیدن به ۲۴ ماهگی پیشنهاد می‌شود. در صورت وجود نگرانی درباره رشد کودک، مراجعه به متخصص توصیه می‌شود.",
  MODERATE:
    "برخی پاسخ‌های شما نشان می‌دهند که وضعیت رشد، ارتباط و تعامل اجتماعی کودک به بررسی دقیق‌تری نیاز دارد. پیشنهاد می‌شود برای تکمیل مرحله دوم ارزیابی (مصاحبه پیگیری) به متخصص مراجعه کنید. تا قبل از انجام مصاحبه پیگیری، نتیجه نهایی غربالگری مثبت یا منفی اعلام نمی‌شود.",
  HIGH: "پاسخ‌های ثبت‌شده نشان می‌دهند که برخی رفتارهای رشدی، ارتباطی و اجتماعی کودک نیازمند ارزیابی تخصصی هستند. پیشنهاد می‌شود در اولین فرصت برای بررسی دقیق‌تر و ارزیابی نیاز به مداخلات زودهنگام به متخصص مراجعه کنید.",
};

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-xs font-bold leading-6 text-slate-800">{value || "—"}</dd>
    </div>
  );
}

export default function MchatReportView({ data }: { data: MchatReportData }) {
  const total = data.score.totalScore;
  const markerLeft = Math.min(100, Math.max(0, (total / 20) * 100));
  const reportNo = data.id.slice(-10).toUpperCase();
  return (
    <article className="print-area rounded-3xl border border-slate-200 bg-white p-5 sm:p-8" aria-label="گزارش غربالگری اوتیسم">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-bold text-brand-700">مایندمتر — گزارش غربالگری اوتیسم کودکان (M-CHAT-R/F)</p>
          <h1 className="mt-1 text-xl font-extrabold text-slate-900">نتیجه غربالگری اولیه</h1>
          <p dir="ltr" className="mt-1 text-left text-[11px] text-slate-500">M-CHAT-R/F · Report {reportNo}</p>
        </div>
        <dl className="grid gap-1 text-[11px] text-slate-500">
          <div>تاریخ اجرا: <span className="font-bold text-slate-700">{faDateTime(data.completedAtISO)}</span></div>
          <div>نقطه زمانی: <span className="font-bold text-slate-700">{data.timepointLabel}</span></div>
        </dl>
      </header>

      <section aria-label="مشخصات کودک" className="mt-5">
        <h2 className="text-sm font-extrabold text-slate-900">مشخصات کودک و اجرا</h2>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Row label="نام کودک" value={data.subjectName} />
          <Row label="تاریخ تولد" value={data.birthDateISO ? faDate(data.birthDateISO) : null} />
          <Row label="سن هنگام اجرا" value={data.ageMonths !== null ? `${faNum(data.ageMonths)} ماه` : null} />
          <Row label="جنسیت" value={data.sexLabel} />
          <Row label="نام پاسخ‌دهنده" value={data.respondentName} />
          <Row label="نسبت پاسخ‌دهنده با کودک" value={data.respondentRelation} />
        </dl>
      </section>

      <section aria-label="نمره و سطح خطر" className="mt-6">
        <h2 className="text-sm font-extrabold text-slate-900">نمره کل و سطح خطر</h2>
        <div className="mt-3 flex items-end gap-3">
          <p className="text-4xl font-extrabold text-brand-700">{faNum(total)}</p>
          <p className="pb-1 text-sm font-bold text-slate-600">از {faNum(20)}</p>
          <span
            className={`mb-1 rounded-full px-3 py-1 text-xs font-extrabold ${
              data.score.riskLevel === "LOW"
                ? "bg-emerald-50 text-emerald-700"
                : data.score.riskLevel === "MODERATE"
                  ? "bg-amber-50 text-amber-800"
                  : "bg-rose-50 text-rose-700"
            }`}
          >
            {RISK_LABEL[data.score.riskLevel] ?? data.score.riskLevel}
          </span>
        </div>
        <div className="relative mt-4" role="img" aria-label={`نشانگر نمره کودک روی مقیاس صفر تا بیست: ${total}`}>
          <div className="flex h-5 overflow-hidden rounded-full">
            <div className="bg-emerald-400" style={{ width: "15%" }} />
            <div className="bg-amber-400" style={{ width: "25%" }} />
            <div className="bg-rose-500" style={{ width: "60%" }} />
          </div>
          <div className="absolute -top-1" style={{ left: `calc(${markerLeft}% - 10px)` }} aria-hidden="true">
            <div className="h-0 w-0 border-x-8 border-t-[10px] border-x-transparent border-t-slate-800" />
          </div>
          <div className="mt-1 flex justify-between text-[10px] leading-4 text-slate-500">
            <span>۰–۲ خطر پایین</span>
            <span>۳–۷ نیازمند پیگیری</span>
            <span>۸–۲۰ خطر بالا</span>
          </div>
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-600">
          وضعیت غربالگری: <span className="font-extrabold text-slate-800">{SCREENING_LABEL[data.score.screeningStatus] ?? data.score.screeningStatus}</span>
          {" · "}تعداد گویه‌های پرخطر: <span className="font-extrabold text-slate-800">{faNum(data.score.elevatedItems.length)}</span>
          {data.score.followUpRequired && " · مصاحبه پیگیری توسط متخصص لازم است."}
          {data.score.specialistReferral && !data.score.followUpRequired && " · ارجاع برای ارزیابی تخصصی توصیه می‌شود."}
        </p>
        <p className="mt-2 whitespace-pre-wrap rounded-xl bg-surface p-3 text-xs leading-7 text-slate-700">{RISK_TEXT[data.score.riskLevel]}</p>
      </section>

      {data.followUp && (
        <section aria-label="نتیجه مصاحبه پیگیری" className="mt-6">
          <h2 className="text-sm font-extrabold text-slate-900">نتیجه نهایی پس از مصاحبه پیگیری</h2>
          <div className="mt-2 rounded-2xl border border-slate-100 bg-surface p-4 text-xs leading-7 text-slate-700">
            <p>
              نمره پیگیری: <span className="font-extrabold text-slate-900">{faNum(data.followUp.score)}</span>
              {" · "}نتیجه:{" "}
              <span className={`font-extrabold ${data.followUp.finalStatus === "POSITIVE" ? "text-rose-700" : "text-emerald-700"}`}>
                {data.followUp.finalStatus === "POSITIVE" ? "غربالگری مثبت — ارجاع برای ارزیابی تخصصی توصیه می‌شود" : "غربالگری منفی"}
              </span>
            </p>
            {data.followUp.notes && <p className="mt-1 whitespace-pre-wrap break-words">یادداشت متخصص: {data.followUp.notes}</p>}
            <p className="mt-1 text-[11px] text-slate-500">ثبت مصاحبه: {faDateTime(data.followUp.createdAtISO)}</p>
          </div>
        </section>
      )}

      {data.itemRows && (
        <section aria-label="پاسخ گویه‌ها" className="mt-6">
          <h2 className="text-sm font-extrabold text-slate-900">پاسخ گویه‌ها (نمای متخصص)</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">شماره</th>
                  <th className="p-2 text-start">گویه</th>
                  <th className="p-2 text-start">پاسخ</th>
                  <th className="p-2 text-start">امتیاز</th>
                </tr>
              </thead>
              <tbody>
                {data.itemRows.map((r) => (
                  <tr key={r.itemId} className={`border-t border-slate-100 ${r.score === 1 ? "bg-amber-50/60" : ""}`}>
                    <td className="p-2 font-mono text-slate-500">{faNum(r.itemId)}</td>
                    <td className="p-2 leading-6 text-slate-700">{r.text}</td>
                    <td className="p-2 font-bold text-slate-800">{r.answerLabel}</td>
                    <td className={`p-2 font-extrabold ${r.score === 1 ? "text-amber-800" : "text-emerald-700"}`}>{faNum(r.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-label="محدودیت‌ها" className="mt-6">
        <h2 className="text-sm font-extrabold text-slate-900">توجه</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-6 text-slate-700">
          <li>این آزمون ابزار غربالگری رشد کودک است و جایگزین تشخیص تخصصی اوتیسم نیست.</li>
          <li>نمره این غربالگری به‌تنهایی مبنای تشخیص نیست و باید در کنار ارزیابی بالینی تفسیر شود.</li>
        </ul>
      </section>

      <footer className="mt-8 border-t border-slate-200 pt-4 text-[11px] leading-6 text-slate-500">
        <p>
          شناسه گزارش: <span dir="ltr" className="font-mono">{reportNo}</span>
          {" · "}نسخه تعریف: <span dir="ltr" className="font-mono">{data.definitionVersion}</span>
          {" · "}نسخه کلید: <span dir="ltr" className="font-mono">{data.scoringKeyVersion}</span>
          {" · "}موتور: <span dir="ltr" className="font-mono">{data.scoringEngineVersion}</span>
        </p>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <p>نام و امضای متخصص: <span className="mr-2 inline-block min-w-40 border-b border-slate-300">&nbsp;</span></p>
          <p>تاریخ تأیید نهایی: <span className="mr-2 inline-block min-w-32 border-b border-slate-300">&nbsp;</span></p>
        </div>
        <p className="mt-4">این گزارش محرمانه است و فقط برای تیم درمان و صاحب پرونده قابل استفاده است.</p>
      </footer>
    </article>
  );
}
