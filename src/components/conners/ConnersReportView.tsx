import type { ReactNode } from "react";
import Link from "next/link";
import ConnersCharts from "@/components/conners/ConnersCharts";
import ConnersLongitudinalChart from "@/components/conners/ConnersLongitudinalChart";
import ConnersReportTabs from "@/components/conners/ConnersReportTabs";
import { ItemHeatmap, LongitudinalHeatmap, type HeatmapItem } from "@/components/conners/ItemHeatmap";
import {
  CompareGroupedBars,
  HorizontalBars,
  NormCurve,
  RadarChart,
  ResponseDonut,
  ScaleDonut,
  SlopeChart,
  rawPercent,
  responseDistribution,
  scaleColor,
} from "@/components/conners/charts";
import PrintButton from "@/components/PrintButton";
import { DEMO_DISCLAIMER } from "@/lib/conners/types";
import type { ConnersScaleScore } from "@/lib/conners/scoring";
import type { ConnersInterpretationContent } from "@/lib/conners/interpretation";
import { SCALE_DOMAINS } from "@/lib/conners/interpretation";
import type { ConnersCompareRow } from "@/lib/conners/compare";
import type { ConnersLongitudinalPoint } from "@/lib/conners/longitudinal";
import { buildSlopeData } from "@/lib/conners/longitudinal";
import { describeParentTeacherDifferences } from "@/lib/conners/compare";
import { getTest } from "@/data/tests";
import { RESPONDENT_LABEL, SEX_LABEL, faDate, faDateTime, faNum } from "@/lib/conners/ui";

export type ConnersReportItemRow = HeatmapItem & { scaleKey: string };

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
    maritalStatus: string | null;
    fieldOfStudy: string | null;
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
  viewerMode: "specialist" | "parent";
  previousScores: { key: string; raw: number | null; tScore: number | null }[] | null;
  compareRows: ConnersCompareRow[] | null;
  parentRawPct: Record<string, number | null>;
  teacherRawPct: Record<string, number | null>;
  longitudinalGroups: { key: string; testSlug: string; respondentType: string; points: ConnersLongitudinalPoint[] }[] | null;
  longitudinalHeatmap?: {
    sessions: { resultId: string; label: string; dateISO: string; answers: Record<string, number> }[];
    items: { itemId: number; scaleTitle: string }[];
  } | null;
  events: { dateISO: string; label: string; detail: string | null }[];
  itemRows: ConnersReportItemRow[] | null;
  topItems: { itemId: number; text: string; score: number }[];
  previousAnswers: Record<string, { answerLabel: string; score: number }> | null;
  itemScoreValues: number[];
  normCurves: { key: string; title: string; tScore: number; groupLabel: string }[] | null;
  interpretationSlot?: ReactNode;
  exportHref?: string | null;
  isChildForm: boolean;
};

const CARD = "rounded-3xl border border-slate-200 bg-white p-5";
const H2 = "text-sm font-extrabold text-slate-900";

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="rounded-xl bg-surface px-3 py-2">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-xs font-bold leading-6 text-slate-800">{value}</dd>
    </div>
  );
}

const COMPLEMENTARY: { slug: string; label: string; when: (elevatedKeys: Set<string>) => boolean }[] = [
  { slug: "d2", label: "آزمون توجه انتخابی و تمرکز (D2)", when: (k) => k.has("cognitive_problems") || k.has("inattention") },
  { slug: "stroop", label: "آزمون استروپ (کنترل تداخل و تکانشگری)", when: (k) => k.has("hyperactivity") || k.has("hyperactivity_impulsivity") },
  { slug: "gad-7", label: "پرسشنامه اضطراب (GAD-7)", when: () => true },
  { slug: "phq-9", label: "پرسشنامه افسردگی (PHQ-9)", when: () => true },
];

export default function ConnersReportView({ data }: { data: ConnersReportData }) {
  const isDemo = data.licenseStatus === "DEMO_ONLY";
  const specialist = data.viewerMode === "specialist";
  const approved = data.interpretation?.status === "APPROVED" ? data.interpretation : null;
  const draft = data.interpretation?.status === "DRAFT" ? data.interpretation : null;
  const reportNo = data.id.slice(-10).toUpperCase();
  const prevByKey = new Map((data.previousScores ?? []).map((s) => [s.key, s]));
  const elevatedKeys = new Set(data.scores.filter((s) => s.bandKey === "ELEVATED" || s.bandKey === "VERY_ELEVATED").map((s) => s.key));
  const radarAxes = data.scores
    .filter((s) => s.key !== "adhd_total_symptoms" && s.key !== "total_score")
    .map((s) => ({ key: s.key, title: s.title, tScore: s.tScore, raw: s.raw, maxRaw: s.maxRaw }));
  const previousRadarAxes = data.previousScores
    ? radarAxes.map((a) => {
        const p = data.previousScores!.find((x) => x.key === a.key);
        return { ...a, tScore: p?.tScore ?? null, raw: p?.raw ?? null };
      })
    : null;
  const distribution = responseDistribution(data.itemScoreValues.map((score) => ({ score })));
  const slopeRows = data.longitudinalGroups?.flatMap((g) => buildSlopeData(g.points)) ?? [];

  const facts: ReactNode[] = [
    <Fact key="name" label="نام آزمودنی" value={data.subject.displayName} />,
    data.subject.birthDateISO ? <Fact key="dob" label="تاریخ تولد" value={faDate(data.subject.birthDateISO)} /> : null,
    data.subject.ageYears !== null ? <Fact key="age" label="سن هنگام اجرا" value={`${faNum(data.subject.ageYears)} سال`} /> : null,
    data.subject.sex ? <Fact key="sex" label="جنسیت" value={SEX_LABEL[data.subject.sex] ?? data.subject.sex} /> : null,
    data.snapshot.respondentName ? <Fact key="resp" label={data.respondentType === "TEACHER" ? "نام معلم" : "نام پاسخ‌دهنده"} value={data.snapshot.respondentName} /> : null,
  ];
  if (data.respondentType === "PARENT") {
    if (data.snapshot.respondentRelation) facts.push(<Fact key="rel" label="نسبت با کودک" value={data.snapshot.respondentRelation} />);
    if (data.subject.grade) facts.push(<Fact key="grade" label="پایه تحصیلی" value={data.subject.grade} />);
    if (data.snapshot.priorDiagnosis) facts.push(<Fact key="prior" label="سابقه تشخیص قبلی" value={data.snapshot.priorDiagnosis} />);
    if (data.snapshot.medicationStatus) facts.push(<Fact key="med" label="وضعیت مصرف دارو" value={data.snapshot.medicationStatus} />);
  } else if (data.respondentType === "TEACHER") {
    if (data.subject.grade) facts.push(<Fact key="grade" label="پایه تحصیلی" value={data.subject.grade} />);
    if (data.snapshot.teacherAcquaintance) facts.push(<Fact key="acq" label="مدت آشنایی با کودک" value={data.snapshot.teacherAcquaintance} />);
    if (data.snapshot.observationConditions) facts.push(<Fact key="obs" label="شرایط مشاهده" value={data.snapshot.observationConditions} />);
  } else {
    if (data.snapshot.adultEducation) facts.push(<Fact key="edu" label="سطح تحصیلات" value={data.snapshot.adultEducation} />);
    if (data.snapshot.fieldOfStudy) facts.push(<Fact key="field" label="رشته تحصیلی" value={data.snapshot.fieldOfStudy} />);
    if (data.snapshot.adultEmployment) facts.push(<Fact key="emp" label="وضعیت اشتغال" value={data.snapshot.adultEmployment} />);
    if (data.snapshot.maritalStatus) facts.push(<Fact key="mar" label="وضعیت تأهل" value={data.snapshot.maritalStatus} />);
    if (data.snapshot.priorDiagnosis) facts.push(<Fact key="prior" label="سابقه تشخیص قبلی" value={data.snapshot.priorDiagnosis} />);
    if (data.snapshot.medicationStatus) facts.push(<Fact key="med" label="وضعیت مصرف دارو" value={data.snapshot.medicationStatus} />);
  }

  const limitations = approved?.content?.limitations?.length
    ? approved.content.limitations
    : [
        "این گزارش جایگزین مصاحبه و قضاوت بالینی نیست و به‌تنهایی مبنای تشخیص اختلال نقص توجه/بیش‌فعالی قرار نمی‌گیرد.",
        "نمرات خام دو فرم والد و معلم مستقیماً با هم مقایسه نمی‌شوند؛ مقایسه صرفاً روی نمره استاندارد است.",
        ...(isDemo ? [DEMO_DISCLAIMER] : []),
      ];

  const tabs: { key: string; label: string; content: ReactNode }[] = [
    {
      key: "summary",
      label: "خلاصه ارزیابی",
      content: (
        <div className="space-y-4">
          <section className={CARD} aria-label="کارت‌های خلاصه شاخص‌ها">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {data.scores.map((s) => {
                const prev = prevByKey.get(s.key);
                const rawDelta = prev && s.raw !== null && prev.raw !== null ? s.raw - prev.raw : null;
                const tDelta = prev && s.tScore !== null && prev.tScore !== null ? Math.round((s.tScore - prev.tScore) * 10) / 10 : null;
                return (
                  <article key={s.key} className="rounded-2xl border border-slate-100 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="flex items-center gap-1.5 text-xs font-extrabold leading-5 text-slate-800">
                          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: scaleColor(s.key) }} aria-hidden="true" />
                          {s.title}
                        </h3>
                        <p className="mt-1 text-[11px] leading-5 text-slate-500">
                          خام: <b className="text-slate-800">{s.raw !== null ? `${faNum(s.raw)} از ${faNum(s.maxRaw)}` : "ناقص"}</b>
                          {s.tScore !== null && <> · T: <b className="text-brand-700">{faNum(s.tScore)}</b></>}
                          {s.percentile !== null && <> · صدک {faNum(s.percentile)}٪</>}
                        </p>
                        {s.bandLabel && <p className="mt-0.5 text-[11px] font-bold text-slate-600">{s.bandLabel}</p>}
                        {(rawDelta !== null || tDelta !== null) && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            نسبت به اجرای قبلی:
                            {rawDelta !== null && <> خام {rawDelta > 0 ? "+" : ""}{faNum(rawDelta)}</>}
                            {tDelta !== null && <> · T {tDelta > 0 ? "+" : ""}{faNum(tDelta)}</>}
                          </p>
                        )}
                      </div>
                      <ScaleDonut percent={rawPercent(s.raw, s.maxRaw)} color={scaleColor(s.key)} />
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
          <section className={CARD} aria-label="مشخصات اجرا">
            <h2 className={H2}>مشخصات اجرا</h2>
            <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{facts}</dl>
            <p className="mt-2 text-[11px] leading-6 text-slate-500">
              پاسخ‌دهنده: {RESPONDENT_LABEL[data.respondentType] ?? data.respondentType} · نقطه زمانی: {data.snapshot.timepointLabel} · وضعیت تکمیل:{" "}
              {data.complete ? "کامل" : "ناقص (برخی پاسخ‌ها ثبت نشده‌اند)"}
            </p>
          </section>
          <section className={CARD} aria-label="خلاصه تفسیر">
            <h2 className={H2}>خلاصه تفسیر</h2>
            {approved?.content ? (
              <div className="mt-2 space-y-2 text-sm leading-8 text-slate-700">
                <p className="whitespace-pre-wrap break-words">{approved.content.summary}</p>
                {approved.content.profileSummary && <p>{approved.content.profileSummary}</p>}
                <p className="text-[11px] text-slate-500">
                  تأیید شده توسط {approved.approvedByName ?? "متخصص"} — {faDateTime(approved.approvedAtISO)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm leading-7 text-slate-500">
                {specialist ? "پیش‌نویس تفسیر در تب «تفسیر هوشمند» قابل بازبینی و تأیید است." : "تفسیر نهایی متخصص پس از تأیید نمایش داده می‌شود."}
              </p>
            )}
          </section>
        </div>
      ),
    },
    {
      key: "profile",
      label: "نیمرخ رفتاری",
      content: (
        <div className="space-y-4">
          <section className={`${CARD} print:break-before-page`} aria-label="نمودار راداری">
            <h2 className={H2}>نیمرخ شاخص‌ها (راداری)</h2>
            <div className="mt-3">
              <RadarChart axes={radarAxes} previous={previousRadarAxes} />
            </div>
          </section>
          <section className={CARD} aria-label="نمودار میله‌ای و نیمرخ">
            <h2 className={H2}>میله‌ها و نیمرخ نمرات</h2>
            <div className="mt-3">
              <ConnersCharts scores={data.scores} />
            </div>
          </section>
          {data.normCurves && data.normCurves.length > 0 && (
            <section className={CARD} aria-label="جایگاه در جمعیت مرجع">
              <h2 className={H2}>جایگاه در جمعیت مرجع</h2>
              <div className="mt-3 grid gap-4 lg:grid-cols-2">
                {data.normCurves.map((c) => (
                  <div key={c.key}>
                    <h3 className="text-xs font-extrabold text-slate-700">{c.title}</h3>
                    <NormCurve tScore={c.tScore} groupLabel={c.groupLabel} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ),
    },
    {
      key: "scores",
      label: "نمرات خام و استاندارد",
      content: (
        <div className="space-y-4">
          <section className={`${CARD} print:break-before-page`} aria-label="جدول نمرات">
            <h2 className={H2}>جدول نمرات</h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="p-2 text-start">شاخص</th>
                    <th className="p-2 text-start">نمره خام</th>
                    {specialist && <th className="p-2 text-start">پاسخ‌داده / کل گویه</th>}
                    <th className="p-2 text-start">درصد از حداکثر</th>
                    <th className="p-2 text-start">میانگین گویه (۰ تا ۳)</th>
                    {specialist && <th className="p-2 text-start">نمره T</th>}
                    {specialist && <th className="p-2 text-start">صدک</th>}
                    <th className="p-2 text-start">طبقه</th>
                    {specialist && <th className="p-2 text-start">گروه هنجار</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.scores.map((s) => {
                    const pct = rawPercent(s.raw, s.maxRaw);
                    return (
                      <tr key={s.key} className="border-t border-slate-100">
                        <td className="p-2 font-bold leading-6 text-slate-800">
                          <span className="me-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ backgroundColor: scaleColor(s.key) }} aria-hidden="true" />
                          {s.title}
                        </td>
                        <td className="p-2 text-slate-700">{s.raw !== null ? `${faNum(s.raw)} از ${faNum(s.maxRaw)}` : "ناقص"}</td>
                        {specialist && <td className="p-2 text-slate-600">{faNum(s.answeredCount)} از {faNum(s.totalItems)}</td>}
                        <td className="p-2 text-slate-700">{pct !== null ? `${faNum(pct)}٪` : "—"}</td>
                        <td className="p-2 font-bold text-slate-700">{s.raw !== null && s.answeredCount > 0 ? faNum(Math.round((s.raw / s.answeredCount) * 100) / 100) : "—"}</td>
                        {specialist && <td className="p-2 font-extrabold text-brand-700">{s.tScore !== null ? faNum(s.tScore) : "—"}</td>}
                        {specialist && <td className="p-2 text-slate-700">{s.percentile !== null ? `${faNum(s.percentile)}٪` : "—"}</td>}
                        <td className="p-2">{s.bandLabel ? <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-slate-700">{s.bandLabel}</span> : "—"}</td>
                        {specialist && <td className="p-2 text-slate-500">{s.normGroupLabel ?? "—"}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] leading-6 text-slate-500">
              درصد از حداکثر صرفاً نسبت نمره خام است و صدک یا احتمال ابتلا محسوب نمی‌شود. «میانگین گویه» (نمره خام تقسیم بر تعداد گویه‌های
              پاسخ‌داده‌شده، دامنه ۰ تا ۳) برای مقایسه حیطه‌ها با یکدیگر مناسب‌تر است؛ نزدیک ۰ یعنی رفتار به هیچ وجه دیده نشده و نزدیک ۳ یعنی زیاد دیده شده است.
            </p>
          </section>
          <section className={CARD} aria-label="نمودار میله‌ای افقی">
            <h2 className={H2}>مقایسه شاخص‌ها</h2>
            <div className="mt-3">
              <HorizontalBars scores={data.scores} />
            </div>
          </section>
          <section className={CARD} aria-label="توزیع پاسخ‌ها">
            <h2 className={H2}>توزیع پاسخ‌ها</h2>
            <div className="mt-3">
              <ResponseDonut distribution={distribution} />
            </div>
          </section>
        </div>
      ),
    },
    {
      key: "scales",
      label: "تحلیل شاخص‌ها",
      content: (
        <div className="space-y-3 print:break-before-page">
          {data.scores.map((s) => {
            const meta = SCALE_DOMAINS[s.key];
            if (!meta) return null;
            const elevated = s.bandKey === "ELEVATED" || s.bandKey === "VERY_ELEVATED";
            const topInScale = specialist && data.itemRows ? data.itemRows.filter((i) => i.scaleKey === s.key && i.score >= 2).sort((a, b) => b.score - a.score).slice(0, 4) : [];
            return (
              <section key={s.key} className={CARD} aria-label={meta.title}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                    <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: scaleColor(s.key) }} aria-hidden="true" />
                    {meta.title}
                  </h3>
                  <span className="text-[11px] font-bold text-slate-500">
                    خام: {s.raw !== null ? `${faNum(s.raw)} از ${faNum(s.maxRaw)}` : "ناقص"}
                    {s.tScore !== null && <> · T={faNum(s.tScore)}</>}
                    {s.bandLabel && <> · {s.bandLabel}</>}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-7 text-slate-600">
                  {elevated
                    ? "این شاخص در محدوده افزایش‌یافته قرار گرفته و بررسی حوزه‌های زیر در مصاحبه بالینی پیشنهاد می‌شود:"
                    : "حوزه‌های مرتبط با این شاخص عبارت‌اند از:"}
                </p>
                <ul className="mt-1 list-inside list-disc text-xs leading-6 text-slate-600">
                  {meta.domains.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                {topInScale.length > 0 && (
                  <div className="mt-2 rounded-xl bg-surface p-3 text-xs leading-6 text-slate-700">
                    <p className="font-extrabold text-slate-800">گویه‌های برجسته این شاخص:</p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5">
                      {topInScale.map((i) => (
                        <li key={i.itemId}>
                          گویهٔ {faNum(i.itemId)} ({i.answerLabel}، امتیاز {faNum(i.score)}): {i.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ),
    },
    {
      key: "items",
      label: "تحلیل گویه‌ها",
      content: (
        <div className="space-y-4 print:break-before-page">
          {data.itemRows && data.itemRows.length > 0 ? (
            <section className={CARD} aria-label="نقشه حرارتی پاسخ‌ها">
              <h2 className={H2}>نقشه حرارتی پاسخ گویه‌ها</h2>
              <div className="mt-3">
                <ItemHeatmap items={data.itemRows} previous={data.previousAnswers} />
              </div>
            </section>
          ) : null}
          <section className={CARD} aria-label="گویه‌های برجسته">
            <h2 className={H2}>مهم‌ترین رفتارهای گزارش‌شده</h2>
            {data.topItems.length ? (
              <ol className="mt-2 list-inside list-decimal space-y-1 text-sm leading-7 text-slate-700">
                {data.topItems.map((i) => (
                  <li key={i.itemId}>
                    <span className="font-bold">گویهٔ {faNum(i.itemId)}:</span> {i.text}
                    {specialist && <span className="text-slate-500"> (امتیاز {faNum(i.score)})</span>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm leading-7 text-slate-500">گویه‌ای با امتیاز بالا در این اجرا گزارش نشده است.</p>
            )}
            <p className="mt-2 text-[11px] leading-6 text-slate-400">
              امتیاز پایین به‌تنهایی اثبات وجود یک توانمندی خاص نیست و باید در کنار مشاهده بالینی تفسیر شود.
            </p>
          </section>
        </div>
      ),
    },
    ...(data.compareRows
      ? [
          {
            key: "compare",
            label: "مقایسه والد و معلم",
            content: (
              <section className={`${CARD} print:break-before-page`} aria-label="مقایسه والد و معلم">
                <h2 className={H2}>مقایسه گزارش والد و معلم</h2>
                <p className="mt-1 text-[11px] leading-6 text-slate-500">
                  مقایسه فقط روی نمره استاندارد انجام می‌شود؛ نمرات خام دو فرم مستقیماً مقایسه نمی‌شوند.
                </p>
                <div className="mt-3">
                  <CompareGroupedBars rows={data.compareRows} parentRawPct={data.parentRawPct} teacherRawPct={data.teacherRawPct} />
                </div>
                <ul className="mt-3 list-inside list-disc space-y-1 text-xs leading-6 text-slate-700">
                  {describeParentTeacherDifferences(data.compareRows).map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </section>
            ),
          },
        ]
      : []),
    ...(data.longitudinalGroups && data.longitudinalGroups.some((g) => g.points.length >= 2)
      ? [
          {
            key: "longitudinal",
            label: "روند طولی",
            content: (
              <div className="space-y-3 print:break-before-page">
                {data.longitudinalGroups.filter((g) => g.points.length >= 2).map((g) => {
                  const slope = buildSlopeData(g.points);
                  return (
                    <section key={g.key} className={CARD} aria-label="روند طولی درمان">
                      <h2 className={H2}>روند تغییرات — {g.testSlug}</h2>
                      <div className="mt-3">
                        <ConnersLongitudinalChart points={g.points} />
                      </div>
                      {slope.length > 0 && (
                        <div className="mt-4">
                          <h3 className="text-xs font-extrabold text-slate-700">تغییر نسبت به پیش‌آزمون ({slope[0].source === "T" ? "نمره T" : "نمره خام"})</h3>
                          <SlopeChart rows={slope} />
                          <div className="mt-2 overflow-x-auto">
                            <table className="w-full min-w-[560px] text-xs">
                              <thead className="text-slate-500">
                                <tr>
                                  <th className="p-2 text-start">شاخص</th>
                                  <th className="p-2 text-start">پیش‌آزمون</th>
                                  <th className="p-2 text-start">آخرین ارزیابی</th>
                                  <th className="p-2 text-start">اختلاف</th>
                                  <th className="p-2 text-start">درصد تغییر</th>
                                  <th className="p-2 text-start">جهت تغییر</th>
                                </tr>
                              </thead>
                              <tbody>
                                {slope.map((r) => (
                                  <tr key={r.key} className="border-t border-slate-100">
                                    <td className="p-2 font-bold text-slate-800">{r.title}</td>
                                    <td className="p-2">{r.baseline !== null ? faNum(r.baseline) : "—"}</td>
                                    <td className="p-2">{r.current !== null ? faNum(r.current) : "—"}</td>
                                    <td className="p-2 font-bold text-slate-700">{r.delta !== null ? `${r.delta > 0 ? "+" : ""}${faNum(r.delta)}` : "—"}</td>
                                    <td className="p-2">{r.pctChange !== null ? `${faNum(r.pctChange)}٪` : "—"}</td>
                                    <td className="p-2 text-slate-600">
                                      {r.direction === "decrease"
                                        ? "کاهش نشانه‌های گزارش‌شده"
                                        : r.direction === "increase"
                                          ? "افزایش نشانه‌های گزارش‌شده"
                                          : r.direction === "same"
                                            ? "بدون تغییر"
                                            : "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                      {data.longitudinalHeatmap && data.longitudinalHeatmap.sessions.length >= 2 && (
                        <div className="mt-4">
                          <h3 className="text-xs font-extrabold text-slate-700">نقشه حرارتی طولی پاسخ‌ها</h3>
                          <div className="mt-2">
                            <LongitudinalHeatmap sessions={data.longitudinalHeatmap.sessions} items={data.longitudinalHeatmap.items} />
                          </div>
                        </div>
                      )}
                      {data.events.length > 0 && (
                        <div className="mt-4">
                          <h3 className="text-xs font-extrabold text-slate-700">رویدادهای درمانی ثبت‌شده</h3>
                          <ul className="mt-1 space-y-1 text-xs leading-6 text-slate-600">
                            {data.events.map((e, i) => (
                              <li key={i}>
                                {faDate(e.dateISO)} — {e.label}
                                {e.detail ? `: ${e.detail}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <p className="mt-2 text-[11px] leading-6 text-slate-400">
                        کاهش یا افزایش نمرات صرفاً تغییر توصیفی نشانه‌های گزارش‌شده است و به‌تنهایی اثبات اثربخشی درمان محسوب نمی‌شود.
                      </p>
                    </section>
                  );
                })}
              </div>
            ),
          },
        ]
      : []),
    {
      key: "interpretation",
      label: "تفسیر هوشمند",
      content: (
        <div className="space-y-3 print:break-before-page">
          <section className={CARD} aria-label="تفسیر بالینی">
            <h2 className={H2}>تفسیر بالینی</h2>
            {approved?.content ? (
              <div className="mt-2 space-y-3 text-sm leading-8 text-slate-700">
                <p className="whitespace-pre-wrap break-words">{approved.content.summary}</p>
                {approved.content.profileSummary && <p>{approved.content.profileSummary}</p>}
                {approved.content.perScaleAnalyses?.map((ps) => (
                  <div key={ps.key} className="rounded-2xl border border-slate-100 p-3">
                    <h3 className="text-xs font-extrabold text-slate-800">{ps.title}</h3>
                    <ul className="mt-1 list-inside list-disc text-xs leading-6 text-slate-600">
                      {ps.domains.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                    {ps.topItemIds.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-500">گویه‌های برجسته: {ps.topItemIds.map((n) => faNum(n)).join("، ")}</p>
                    )}
                  </div>
                ))}
                {approved.content.homeOrSchoolNotes?.map((n, i) => (
                  <p key={i}>{n}</p>
                ))}
                {approved.content.executiveNotes?.map((n, i) => (
                  <p key={`ex-${i}`}>{n}</p>
                ))}
                {approved.content.comparisonNote && <p>{approved.content.comparisonNote}</p>}
                {approved.content.longitudinalNote && <p>{approved.content.longitudinalNote}</p>}
                <p className="text-[11px] text-slate-500">
                  تأیید شده توسط {approved.approvedByName ?? "متخصص"} — {faDateTime(approved.approvedAtISO)}
                </p>
              </div>
            ) : draft?.content && specialist ? (
              <div className="mt-2 space-y-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-sm leading-8 text-slate-700">
                <p className="text-[11px] font-extrabold text-amber-800">پیش‌نویس تفسیر — فقط برای متخصص و تا پیش از تأیید برای مراجع نمایش داده نمی‌شود:</p>
                <p className="whitespace-pre-wrap break-words">{draft.content.summary}</p>
                {draft.content.profileSummary && <p>{draft.content.profileSummary}</p>}
              </div>
            ) : (
              <p className="mt-2 text-sm leading-7 text-slate-500">
                تفسیر نهایی متخصص پس از بررسی نیمرخ و تأیید، در همین بخش نمایش داده می‌شود.
              </p>
            )}
            {data.interpretationSlot}
          </section>
        </div>
      ),
    },
    {
      key: "suggestions",
      label: "پیشنهادها",
      content: (
        <section className={`${CARD} print:break-before-page`} aria-label="پیشنهادهای تکمیلی">
          <h2 className={H2}>پیشنهادهای تکمیلی</h2>
          {(() => {
            const content = (specialist ? (draft?.content ?? approved?.content) : approved?.content) as ConnersInterpretationContent | null | undefined;
            const parentSugs = content?.parentSuggestions ?? [];
            const teacherSugs = content?.teacherSuggestions ?? [];
            const specialistSugs = content?.specialistSuggestions ?? content?.followUpSuggestions ?? [];
            const complementary = COMPLEMENTARY.filter((c) => getTest(c.slug) && c.when(elevatedKeys));
            return (
              <div className="mt-2 space-y-3 text-sm leading-7 text-slate-700">
                {parentSugs.length > 0 && data.respondentType === "PARENT" && (
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-800">برای والدین</h3>
                    <ul className="mt-1 list-inside list-disc">
                      {parentSugs.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {teacherSugs.length > 0 && data.respondentType === "TEACHER" && (
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-800">برای معلمان</h3>
                    <ul className="mt-1 list-inside list-disc">
                      {teacherSugs.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {specialistSugs.length > 0 && (
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-800">{specialist ? "برای متخصص" : "پیشنهادهای بعدی"}</h3>
                    <ul className="mt-1 list-inside list-disc">
                      {specialistSugs.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {complementary.length > 0 && (
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-800">ارزیابی‌های تکمیلی مرتبط در مایندمتر</h3>
                    <ul className="mt-1 list-inside list-disc">
                      {complementary.map((c) => (
                        <li key={c.slug}>
                          <Link href={`/tests/${c.slug}`} className="font-bold text-brand-700 hover:underline">
                            {c.label}
                          </Link>
                        </li>
                      ))}
                      <li>بررسی عوامل همراه مؤثر بر توجه و رفتار (خواب، اضطراب، خلق) در صورت نگرانی بالینی</li>
                    </ul>
                  </div>
                )}
                {!parentSugs.length && !teacherSugs.length && !specialistSugs.length && !complementary.length && (
                  <p className="text-slate-500">پیشنهاد اختصاصی بر اساس این اجرا ثبت نشده است؛ تفسیر متخصص ملاک اقدام بعدی است.</p>
                )}
              </div>
            );
          })()}
        </section>
      ),
    },
    ...(specialist
      ? [
          {
            key: "note",
            label: "یادداشت متخصص",
            content: (
              <section className={`${CARD} print:break-before-page`} aria-label="یادداشت متخصص">
                <h2 className={H2}>یادداشت و تأیید متخصص</h2>
                {data.interpretation?.specialistNote ? (
                  <p className="mt-2 whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm leading-8 text-slate-700">
                    {data.interpretation.specialistNote}
                  </p>
                ) : (
                  <p className="mt-2 text-sm leading-7 text-slate-500">یادداشت متخصصی ثبت نشده است. ویرایش پیش‌نویس و یادداشت در تب «تفسیر هوشمند» انجام می‌شود (فقط یک‌بار، بالای فرم‌ها).</p>
                )}
                <p className="mt-2 text-[11px] leading-6 text-slate-500">
                  وضعیت تفسیر: {data.interpretation?.status === "APPROVED" ? "تأیید شده" : data.interpretation ? "پیش‌نویس در انتظار تأیید" : "ثبت نشده"}
                  {approved && (
                    <>
                      {" · "}تأییدکننده: {approved.approvedByName ?? "—"} · {faDateTime(approved.approvedAtISO)}
                    </>
                  )}
                </p>
              </section>
            ),
          },
        ]
      : []),
    {
      key: "output",
      label: "خروجی و جزئیات فنی",
      content: (
        <section className={`${CARD} print:break-before-page`} aria-label="خروجی گزارش">
          <h2 className={H2}>خروجی گزارش</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <PrintButton />
            {data.exportHref && (
              <a href={data.exportHref} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand-300">
                خروجی CSV نتایج آزمودنی
              </a>
            )}
          </div>
          <details className="mt-4 rounded-2xl border border-slate-100 p-3 text-xs leading-6 text-slate-600">
            <summary className="cursor-pointer font-extrabold text-slate-700">جزئیات فنی اجرا</summary>
            <dl className="mt-2 grid gap-2 sm:grid-cols-2">
              <Fact label="نسخه تعریف فرم" value={data.definitionVersion} />
              <Fact label="نسخه کلید نمره‌گذاری" value={data.scoringKeyVersion} />
              <Fact label="نسخه موتور نمره‌گذاری" value={data.scoringEngineVersion} />
              <Fact label="منبع هنجار" value={data.normSource === "NO_NORM_SET" ? "هنجار ثبت نشده — نمرات خام" : data.normSource} />
              <Fact label="وضعیت مجوز نسخه" value={data.licenseStatus === "AUTHORIZED" ? "ثبت‌شده" : "نمایشی"} />
              <Fact label="شناسه گزارش" value={reportNo} />
            </dl>
          </details>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <h3 className={H2}>محدودیت‌های تفسیر</h3>
            <ul className="mt-1 list-inside list-disc space-y-1 text-xs leading-6 text-slate-600">
              {limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        </section>
      ),
    },
  ];

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8" aria-label="گزارش کانرز">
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

      <ConnersReportTabs tabs={tabs} />

      <footer className="mt-8 border-t border-slate-200 pt-4 text-[11px] leading-6 text-slate-500">
        <p className="no-print">
          شناسه گزارش: <span dir="ltr" className="font-mono">{reportNo}</span>
          {" · "}تاریخ اجرا: {faDateTime(data.completedAtISO)}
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
