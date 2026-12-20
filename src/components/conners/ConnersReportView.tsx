import ConnersCharts from "@/components/conners/ConnersCharts";
import { DEMO_DISCLAIMER } from "@/lib/conners/types";
import type { ConnersScaleScore } from "@/lib/conners/scoring";
import type { ConnersInterpretationContent } from "@/lib/conners/interpretation";
import { RESPONDENT_LABEL, SEX_LABEL, faDate, faDateTime, faNum } from "@/lib/conners/ui";

const ADULT_SECTIONS: Record<string, { title: string; domains: string[] }> = {
  inattention: {
    title: "تفسیر کمبود توجه",
    domains: ["توجه پایدار", "تمرکز", "حواس‌پرتی", "فراموشکاری", "سازمان‌دهی فعالیت‌ها", "مدیریت زمان", "تکمیل وظایف", "توجه به جزئیات"],
  },
  hyperactivity_impulsivity: {
    title: "تفسیر بیش‌فعالی و تکانشگری",
    domains: ["بی‌قراری", "فعالیت حرکتی", "پرحرفی", "کنترل تکانه", "تحمل انتظار", "قطع صحبت دیگران", "دشواری در انجام فعالیت‌های آرام"],
  },
  adhd_index: {
    title: "تفسیر شاخص ADHD",
    domains: ["الگوی کلی نشانه‌های مرتبط با ADHD بر اساس این شاخص ارزیابی می‌شود و باید در کنار سایر شاخص‌ها و مصاحبه بالینی تفسیر شود."],
  },
  adhd_total_symptoms: {
    title: "تفسیر نشانگان کلی ADHD",
    domains: ["ترکیب نشانه‌های کمبود توجه و بیش‌فعالی/تکانشگری؛ این نمره مجموع دو شاخص اول است و جایگزین شاخص ADHD نیست."],
  },
};

export type ConnersReportData = {
  id: string;
  testTitle: string;
  testCode: string;
  respondentType: string;
  licenseStatus: string;
  definitionVersion: string;
  scoringKeyVersion: string;
  scoringEngineVersion: string;
  normSource: string;
  completedAtISO: string;
  subject: {
    displayName: string;
    birthDateISO: string | null;
    sex: string | null;
    ageYears: number | null;
    grade: string | null;
  };
  snapshot: {
    respondentName: string | null;
    respondentRelation: string | null;
    teacherAcquaintance: string | null;
    observationConditions: string | null;
    adultEducation: string | null;
    adultEmployment: string | null;
    priorDiagnosis: string | null;
    medicationStatus: string | null;
    timepointLabel: string;
    administrationMode: string;
  };
  scores: ConnersScaleScore[];
  complete: boolean;
  interpretation: {
    status: string;
    content: ConnersInterpretationContent | null;
    specialistNote: string | null;
    approvedByName: string | null;
    approvedAtISO: string | null;
  } | null;
  comparisonNotes: string[] | null;
};

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-xs font-bold leading-6 text-slate-800">{value || "—"}</dd>
    </div>
  );
}

export default function ConnersReportView({ data }: { data: ConnersReportData }) {
  const isDemo = data.licenseStatus === "DEMO_ONLY";
  const approved = data.interpretation?.status === "APPROVED" ? data.interpretation : null;
  const reportNo = data.id.slice(-10).toUpperCase();
  const limitations = approved?.content?.limitations?.length
    ? approved.content.limitations
    : [
        "این گزارش جایگزین مصاحبه و قضاوت بالینی نیست و به‌تنهایی مبنای تشخیص اختلال نقص توجه/بیش‌فعالی قرار نمی‌گیرد.",
        "نمرات خام دو فرم والد و معلم مستقیماً با هم مقایسه نمی‌شوند؛ مقایسه صرفاً روی نمره استاندارد است.",
        ...(isDemo ? [DEMO_DISCLAIMER] : []),
        ...(data.testCode === "CAARS-S:SV"
          ? ["این پرسشنامه ابزار غربالگری است و نتیجه آن به تنهایی معادل تشخیص قطعی ADHD نیست."]
          : []),
      ];

  return (
    <article className="print-area rounded-3xl border border-slate-200 bg-white p-5 sm:p-8" aria-label="گزارش کانرز">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-bold text-brand-700">مایندمتر — گزارش ارزیابی کانرز</p>
          <h1 className="mt-1 text-xl font-extrabold text-slate-900">{data.testTitle}</h1>
          <p dir="ltr" className="mt-1 text-left text-[11px] text-slate-500">
            {data.testCode} · Report {reportNo}
          </p>
        </div>
        <dl className="grid gap-1 text-[11px] text-slate-500">
          <div>تاریخ اجرا: <span className="font-bold text-slate-700">{faDateTime(data.completedAtISO)}</span></div>
          <div>نوع پاسخ‌دهنده: <span className="font-bold text-slate-700">{RESPONDENT_LABEL[data.respondentType] ?? data.respondentType}</span></div>
          <div>نقطه زمانی: <span className="font-bold text-slate-700">{data.snapshot.timepointLabel}</span></div>
        </dl>
      </header>

      {isDemo && (
        <p role="note" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold leading-6 text-amber-900">
          {DEMO_DISCLAIMER}
        </p>
      )}

      <section aria-label="مشخصات آزمودنی" className="mt-5">
        <h2 className="text-sm font-extrabold text-slate-900">مشخصات آزمودنی و اجرا</h2>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Row label="نام آزمودنی" value={data.subject.displayName} />
          <Row label="تاریخ تولد" value={data.subject.birthDateISO ? faDate(data.subject.birthDateISO) : null} />
          <Row label="سن هنگام اجرا" value={data.subject.ageYears !== null ? `${faNum(data.subject.ageYears)} سال` : null} />
          <Row label="جنسیت" value={data.subject.sex ? (SEX_LABEL[data.subject.sex] ?? data.subject.sex) : null} />
          <Row label="پایه تحصیلی" value={data.subject.grade} />
          <Row label="نام پاسخ‌دهنده" value={data.snapshot.respondentName} />
          <Row label="نسبت پاسخ‌دهنده" value={data.snapshot.respondentRelation} />
          <Row label="مدت آشنایی معلم با کودک" value={data.snapshot.teacherAcquaintance} />
          <Row label="شرایط مشاهده" value={data.snapshot.observationConditions} />
          <Row label="تحصیلات" value={data.snapshot.adultEducation} />
          <Row label="اشتغال" value={data.snapshot.adultEmployment} />
          <Row label="سابقه تشخیص قبلی (اختیاری)" value={data.snapshot.priorDiagnosis} />
          <Row label="وضعیت مصرف دارو (اختیاری)" value={data.snapshot.medicationStatus} />
          <Row label="وضعیت تکمیل پاسخ‌ها" value={data.complete ? "کامل" : "ناقص (برخی شاخص‌ها نمره ندارند)"} />
        </dl>
      </section>

      <section aria-label="جدول نمرات" className="mt-6">
        <h2 className="text-sm font-extrabold text-slate-900">نمرات شاخص‌ها</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="p-2 text-start">شاخص</th>
                <th className="p-2 text-start">نمره خام</th>
                <th className="p-2 text-start">نمره T</th>
                <th className="p-2 text-start">صدک</th>
                <th className="p-2 text-start">طبقه</th>
                <th className="p-2 text-start">گروه هنجار</th>
              </tr>
            </thead>
            <tbody>
              {data.scores.map((s) => (
                <tr key={s.key} className="border-t border-slate-100">
                  <td className="p-2 font-bold leading-6 text-slate-800">{s.title}</td>
                  <td className="p-2 text-slate-700">
                    {s.raw !== null ? `${faNum(s.raw)} از ${faNum(s.maxRaw)}` : `ناقص (${faNum(s.answeredCount)} از ${faNum(s.totalItems)} گویه)`}
                  </td>
                  <td className="p-2 font-extrabold text-brand-700">{s.tScore !== null ? faNum(s.tScore) : "—"}</td>
                  <td className="p-2 text-slate-700">{s.percentile !== null ? `${faNum(s.percentile)}٪` : "—"}</td>
                  <td className="p-2">
                    {s.bandLabel ? (
                      <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-slate-700">{s.bandLabel}</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-2 text-slate-500">{s.normGroupLabel ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] leading-6 text-slate-500">
          نمره کل عمومی برای این مقیاس گزارش نمی‌شود؛ تفسیر بر اساس نیمرخ شاخص‌ها و در مقایسه با هنجار مربوط انجام می‌شود.
          {data.scores.some((s) => s.isDemoNorm) && " هنجارهای این اجرا نمایشی‌اند (DEMO)."}
        </p>
      </section>

      <section aria-label="نمودار نیمرخ بالینی" className="mt-6">
        <h2 className="text-sm font-extrabold text-slate-900">نمودار نیمرخ بالینی (T)</h2>
        <div className="mt-3">
          <ConnersCharts scores={data.scores} />
        </div>
      </section>

      {data.testCode === "CAARS-S:SV" && (
        <section aria-label="تفسیر شاخص‌های بزرگسالان" className="mt-6 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">تفسیر شاخص‌ها</h2>
          {Object.entries(ADULT_SECTIONS).map(([key, sec]) => {
            const s = data.scores.find((x) => x.key === key);
            if (!s || (s.bandKey !== "ELEVATED" && s.bandKey !== "VERY_ELEVATED")) return null;
            return (
              <div key={key} className="rounded-2xl border border-slate-100 p-4">
                <h3 className="text-xs font-extrabold text-slate-800">{sec.title}</h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  نمره T: {faNum(s.tScore)} — {s.bandLabel} (خام: {s.raw !== null ? `${faNum(s.raw)} از ${faNum(s.maxRaw)}` : "ناقص"})
                </p>
                <ul className="mt-1 list-inside list-disc text-xs leading-6 text-slate-600">
                  {sec.domains.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            );
          })}
          <div className="rounded-2xl border border-slate-100 bg-surface p-4">
            <h3 className="text-xs font-extrabold text-slate-800">جمع‌بندی و پیشنهادهای تخصصی</h3>
            <ul className="mt-1 list-inside list-disc space-y-1 text-xs leading-6 text-slate-600">
              <li>اولویت بررسی شاخص‌های افزایش‌یافته در مصاحبه بالینی</li>
              <li>بررسی عملکرد اجرایی و تأثیر نشانه‌ها بر عملکرد شغلی، تحصیلی و اجتماعی</li>
              <li>بررسی عوامل همراه مؤثر بر توجه و تمرکز، مانند اضطراب، افسردگی و اختلالات خواب</li>
              <li>در صورت نیاز، ارزیابی تکمیلی توجه و تمرکز با ابزارهای مکمل</li>
            </ul>
          </div>
        </section>
      )}

      {data.comparisonNotes && data.comparisonNotes.length > 0 && (
        <section aria-label="مقایسه والد و معلم" className="mt-6">
          <h2 className="text-sm font-extrabold text-slate-900">مقایسه گزارش والد و معلم (نمره استاندارد)</h2>
          <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-6 text-slate-700">
            {data.comparisonNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="تفسیر متخصص" className="mt-6">
        <h2 className="text-sm font-extrabold text-slate-900">تفسیر متخصص</h2>
        {approved?.content ? (
          <div className="mt-2 space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs leading-7 text-slate-800">
            <p className="whitespace-pre-wrap break-words">{approved.content.summary}</p>
            {approved.content.comparisonNote && <p>{approved.content.comparisonNote}</p>}
            {approved.content.longitudinalNote && <p>{approved.content.longitudinalNote}</p>}
            {approved.specialistNote && (
              <p className="whitespace-pre-wrap break-words">
                <span className="font-bold">یادداشت متخصص: </span>
                {approved.specialistNote}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              تأیید شده توسط {approved.approvedByName ?? "متخصص"} — {faDateTime(approved.approvedAtISO)}
            </p>
          </div>
        ) : (
          <p className="mt-2 rounded-xl bg-surface p-3 text-xs leading-6 text-slate-500">
            تفسیر نهایی متخصص هنوز تأیید نشده است. نمرات بالا داده‌های خام اجرا هستند و پیش‌نویس تفسیر (در صورت وجود) فقط برای متخصص نمایش داده می‌شود.
          </p>
        )}
      </section>

      <section aria-label="محدودیت‌های تفسیر" className="mt-6">
        <h2 className="text-sm font-extrabold text-slate-900">محدودیت‌های تفسیر</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-6 text-slate-700">
          {limitations.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
          <li>اختلاف گزارش والد و معلم به‌تنهایی نشانه‌ی بی‌اعتباری هیچ‌یک از پاسخ‌دهندگان نیست و می‌تواند تفاوت واقعی رفتار در خانه و مدرسه را نشان دهد.</li>
        </ul>
      </section>

      <footer className="mt-8 border-t border-slate-200 pt-4 text-[11px] leading-6 text-slate-500">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>
            شناسه گزارش: <span dir="ltr" className="font-mono">{reportNo}</span>
            {" · "}نسخه تعریف: <span dir="ltr" className="font-mono">{data.definitionVersion}</span>
            {" · "}نسخه کلید: <span dir="ltr" className="font-mono">{data.scoringKeyVersion}</span>
            {" · "}موتور: <span dir="ltr" className="font-mono">{data.scoringEngineVersion}</span>
            {" · "}منبع هنجار: <span dir="ltr" className="font-mono">{data.normSource}</span>
          </p>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <p>نام و امضای متخصص: <span className="mr-2 inline-block min-w-40 border-b border-slate-300">&nbsp;</span></p>
          <p>تاریخ تأیید نهایی: <span className="mr-2 inline-block min-w-32 border-b border-slate-300">&nbsp;</span></p>
        </div>
        <p className="mt-4">این گزارش محرمانه است و فقط برای تیم درمان و صاحب پرونده قابل استفاده است.</p>
      </footer>
    </article>
  );
}
