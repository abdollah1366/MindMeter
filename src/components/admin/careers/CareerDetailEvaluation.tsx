import type { ReactNode } from "react";
import type { AppDetail } from "@/lib/careers/admin-queries";
import type { AnalysisOutput, CriterionResult } from "@/lib/careers/analysis";
import type { CareerFormDefinition } from "@/lib/careers/types";
import { AI_STATUS_LABEL, HUMAN_DECISION_NOTE } from "@/lib/careers/admin";
import { ADMIN_BTN, ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { saveManualAnalysisScoreAction, retryAnalysisAction } from "@/server/careers-admin";

type ScoreLine = { questionKey: string; type: string; raw: number; min: number; max: number; weight: number; complete: boolean; reason?: string };
type ComponentsMeta = { bandLabel?: string | null; bandAction?: string | null; pendingOpenQuestionKeys?: string[] };
type StoredAnalysis = Partial<AnalysisOutput> & { transcript?: string; note?: string };

const STATUS_LABEL: Record<string, string> = { COMPLETE: "کامل", PARTIAL: "ناقص (برخی وزن‌ها بدون پاسخ/تحلیل)", NOT_SCORED: "ارزیابی‌نشده" };

function num(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return fa(value.toFixed(digits));
}

function radarPoints(values: number[], cx: number, cy: number, radius: number): string {
  const n = values.length;
  return values
    .map((v, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const r = (Math.max(0, Math.min(100, v)) / 100) * radius;
      return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
    })
    .join(" ");
}

function RadarChart({ axes }: { axes: { label: string; value: number }[] }) {
  const size = 280;
  const cx = 140;
  const cy = 140;
  const radius = 92;
  const n = axes.length;
  const rings = [25, 50, 75, 100];
  const labelAnchor = (i: number): "start" | "middle" | "end" => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const x = Math.cos(angle);
    if (x > 0.3) return "start";
    if (x < -0.3) return "end";
    return "middle";
  };
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="نمودار راداری امتیاز مؤلفه‌های ارزیابی" className="mx-auto h-auto w-full max-w-[320px]">
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={radarPoints(axes.map(() => ring), cx, cy, radius)}
          fill={ring === 100 ? "#f8fafc" : "none"}
          stroke="#e2e8f0"
          strokeWidth="1"
        />
      ))}
      {axes.map((_, i) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
        return (
          <line
            key={`axis-${i}`}
            x1={cx}
            y1={cy}
            x2={cx + radius * Math.cos(angle)}
            y2={cy + radius * Math.sin(angle)}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={radarPoints(axes.map((a) => a.value), cx, cy, radius)}
        fill="rgba(37, 99, 235, 0.18)"
        stroke="#1d4ed8"
        strokeWidth="2"
      />
      {axes.map((axis, i) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
        const x = cx + radius * Math.cos(angle);
        const y = cy + radius * Math.sin(angle);
        const lx = cx + (radius + 18) * Math.cos(angle);
        const ly = cy + (radius + 18) * Math.sin(angle);
        return (
          <g key={`pt-${i}`}>
            <circle cx={x} cy={y} r="3" fill="#1d4ed8" />
            <text x={lx} y={ly} textAnchor={labelAnchor(i)} dominantBaseline="middle" fontSize="9" fill="#334155" fontWeight="700">
              {axis.label.length > 16 ? `${axis.label.slice(0, 15)}…` : axis.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] | undefined }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="mt-3">
      <h4 className="text-xs font-extrabold text-slate-700">{title}</h4>
      <ul className="mt-1 list-inside list-disc space-y-1 text-xs leading-6 text-slate-600">
        {items.map((item, i) => (
          <li key={i} className="whitespace-pre-wrap break-words">{item}</li>
        ))}
      </ul>
    </div>
  );
}

function CriterionTable({ criteria }: { criteria: CriterionResult[] | undefined }) {
  if (!criteria || criteria.length === 0) return null;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-slate-500">
          <tr>
            <th className="p-2 text-start">معیار</th>
            <th className="p-2 text-start">امتیاز پیشنهادی (۰ تا ۵)</th>
            <th className="p-2 text-start">استدلال</th>
            <th className="p-2 text-start">شواهد از متن پاسخ</th>
          </tr>
        </thead>
        <tbody>
          {criteria.map((c, i) => (
            <tr key={`${c.key}-${i}`} className="border-t border-slate-100 align-top">
              <td className="p-2 font-bold leading-6 text-slate-700">{c.label}</td>
              <td className="whitespace-nowrap p-2 font-extrabold text-brand-700">{num(c.score)}</td>
              <td className="p-2 leading-6 text-slate-600">{c.rationale || "—"}</td>
              <td className="p-2 leading-6 text-slate-500">{c.evidence || "شواهد مستقیمی نقل نشد."}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * ارزیابی کمی و تحلیل‌های هوشمند درخواست (بخش محرمانه‌ی پنل مدیریت).
 * نمایش نسخه‌ی فعلی و نسخه‌های قبلی، نمودار راداری، جزئیات خطی، تحلیل‌های پیشنهادی و فرم امتیاز دستی.
 */
export default function CareerDetailEvaluation({ app, definition }: { app: AppDetail; definition: CareerFormDefinition | null }) {
  const current = app.careerAssessments.find((a) => a.isCurrent) ?? app.careerAssessments[0] ?? null;
  const prior = app.careerAssessments.filter((a) => !current || a.id !== current.id);
  const meta = parseStoredJson<ComponentsMeta>(current?.componentsJson, {});
  const pendingKeys = Array.isArray(meta.pendingOpenQuestionKeys) ? meta.pendingOpenQuestionKeys : [];
  const questionText = (key: string): string => {
    if (!definition) return key;
    for (const s of definition.sections) {
      const q = s.questions.find((item) => item.key === key);
      if (q) return q.number ? `سؤال ${fa(q.number)}: ${q.text}` : q.text;
    }
    return key;
  };
  const scoredAxes = current
    ? current.results
        .filter((r) => r.normalizedScore !== null && r.normalizedScore !== undefined)
        .map((r) => ({ label: r.label, value: r.normalizedScore ?? 0 }))
    : [];
  const failedAnalyses = app.careerAIAnalyses.filter((a) => a.status === "FAILED");

  return (
    <div className="space-y-5">
      <p className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-xs font-bold leading-7 text-brand-900" role="note">
        {HUMAN_DECISION_NOTE}
      </p>

      <section className={ADMIN_CARD} aria-label="ارزیابی فعلی">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">ارزیابی کمی (نسخه‌ی فعلی)</h2>
            <p className="mt-1 text-[11px] leading-6 text-slate-500">
              محاسبه‌شده با موتور نسخه‌دار و تعریف تغییرناپذیر نسخه‌ی فرم زمان ثبت؛ امتیاز خام هر مؤلفه با
              <span dir="ltr" className="mx-1 font-mono text-[10px]">100 × (Raw − Min) / (Max − Min)</span>
              نرمال و با وزن مؤلفه ترکیب می‌شود.
            </p>
          </div>
          {current && (
            <div className="rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-center">
              <p className="text-[11px] text-brand-700">امتیاز کل از ۱۰۰</p>
              <p className="text-3xl font-extrabold text-brand-800">{num(current.totalScore)}</p>
              <p className="mt-1 text-[11px] font-bold text-brand-700">{meta.bandLabel ?? current.bandKey ?? "بدون باند"}</p>
            </div>
          )}
        </div>

        {!current ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-xs text-slate-500">
            هنوز ارزیابی‌ای برای این درخواست ثبت نشده است. با ثبت تحلیل‌ها یا امتیاز دستی، ارزیابی قابل محاسبه است.
          </p>
        ) : (
          <>
            <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl bg-surface p-3">
                <dt className="text-slate-500">وضعیت ارزیابی</dt>
                <dd className="mt-0.5 font-extrabold text-slate-800">{STATUS_LABEL[current.status] ?? current.status}</dd>
              </div>
              <div className="rounded-xl bg-surface p-3">
                <dt className="text-slate-500">وزن تکمیل‌شده</dt>
                <dd className="mt-0.5 font-extrabold text-slate-800">{num(current.completedWeightPct, 1)}٪</dd>
              </div>
              <div className="rounded-xl bg-surface p-3">
                <dt className="text-slate-500">نسخه‌ی ارزیابی / قانون</dt>
                <dd className="mt-0.5 font-extrabold text-slate-800">#{fa(current.revision)} · {current.ruleVersion}</dd>
              </div>
              <div className="rounded-xl bg-surface p-3">
                <dt className="text-slate-500">زمان محاسبه</dt>
                <dd className="mt-0.5 font-extrabold text-slate-800">{faDateTime(current.createdAt)}</dd>
              </div>
            </dl>

            {current.status === "PARTIAL" && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
                <p className="font-extrabold">این ارزیابی ناقص است؛ پاسخ‌های بدون امتیاز هرگز صفر حساب نمی‌شوند.</p>
                {pendingKeys.length > 0 ? (
                  <ul className="mt-1 list-inside list-disc">
                    {pendingKeys.map((k) => (
                      <li key={k}>{questionText(k)}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1">برخی سؤالات الزامی بدون پاسخ یا بدون تحلیل مانده‌اند؛ جزئیات هر مؤلفه را ببینید.</p>
                )}
                {meta.bandAction && <p className="mt-1 text-[11px] opacity-80">اقدام پیشنهادی: {meta.bandAction}</p>}
              </div>
            )}
            {current.status !== "PARTIAL" && meta.bandAction && (
              <p className="mt-3 rounded-xl bg-surface p-3 text-xs leading-6 text-slate-600">اقدام پیشنهادی باند (غیرالزام‌آور): {meta.bandAction}</p>
            )}

            {scoredAxes.length >= 3 ? (
              <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-3">
                <h3 className="text-sm font-extrabold text-slate-800">نمودار راداری مؤلفه‌های امتیازدار (۰ تا ۱۰۰ نرمال‌شده)</h3>
                <RadarChart axes={scoredAxes} />
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-surface p-3 text-xs leading-6 text-slate-500">
                برای رسم نمودار راداری حداقل سه مؤلفه‌ی امتیازدار لازم است؛ در حال حاضر {fa(scoredAxes.length)} مؤلفه امتیاز نرمال دارد و جزئیات در جدول زیر آمده است.
              </p>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="p-2 text-start">مؤلفه</th>
                    <th className="p-2 text-start">وزن</th>
                    <th className="p-2 text-start">خام</th>
                    <th className="p-2 text-start">کمینه / بیشینه</th>
                    <th className="p-2 text-start">نرمال (۰–۱۰۰)</th>
                    <th className="p-2 text-start">سهم وزنی</th>
                    <th className="p-2 text-start">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {current.results.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100 align-top">
                      <td className="p-2 font-bold leading-6 text-slate-700">{r.label}</td>
                      <td className="whitespace-nowrap p-2 text-slate-600">{num(r.weightPct, 2)}٪</td>
                      <td className="p-2 text-slate-600">{num(r.rawScore)}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{num(r.minScore)} / {num(r.maxScore)}</td>
                      <td className="p-2 font-extrabold text-brand-700">{num(r.normalizedScore)}</td>
                      <td className="p-2 text-slate-600">{num(r.weightedContribution)}</td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.complete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                          {r.complete ? "کامل" : "ناقص"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <details className="mt-3 rounded-xl border border-slate-100 p-3 text-xs">
              <summary className="cursor-pointer font-extrabold text-slate-700">جزئیات خطی امتیازدهی هر مؤلفه</summary>
              <div className="mt-3 space-y-3">
                {current.results.map((r) => {
                  const lines = parseStoredJson<ScoreLine[]>(r.detailsJson, []);
                  const details = Array.isArray(lines) ? lines : (parseStoredJson<{ details?: ScoreLine[] }>(r.detailsJson, {}).details ?? []);
                  return (
                    <div key={`d-${r.id}`} className="rounded-xl bg-surface p-3">
                      <p className="font-extrabold text-slate-700">{r.label}</p>
                      {details.length === 0 ? (
                        <p className="mt-1 text-slate-400">خطی ثبت نشده است.</p>
                      ) : (
                        <div className="mt-2 overflow-x-auto">
                          <table className="w-full text-[11px]">
                            <thead className="text-slate-500">
                              <tr>
                                <th className="p-1.5 text-start">سؤال</th>
                                <th className="p-1.5 text-start">نوع</th>
                                <th className="p-1.5 text-start">خام</th>
                                <th className="p-1.5 text-start">کمینه/بیشینه</th>
                                <th className="p-1.5 text-start">وزن</th>
                                <th className="p-1.5 text-start">کامل</th>
                                <th className="p-1.5 text-start">توضیح</th>
                              </tr>
                            </thead>
                            <tbody>
                              {details.map((line, i) => (
                                <tr key={`${line.questionKey}-${i}`} className="border-t border-slate-200/60">
                                  <td className="p-1.5 font-mono text-[10px] text-slate-600" dir="ltr">{line.questionKey}</td>
                                  <td className="p-1.5 text-slate-500">{line.type}</td>
                                  <td className="p-1.5 text-slate-700">{num(line.raw)}</td>
                                  <td className="p-1.5 text-slate-500">{num(line.min)} / {num(line.max)}</td>
                                  <td className="p-1.5 text-slate-500">{num(line.weight)}</td>
                                  <td className="p-1.5">{line.complete ? "بله" : "خیر"}</td>
                                  <td className="p-1.5 leading-5 text-slate-500">{line.reason ?? "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          </>
        )}

        {prior.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-extrabold text-slate-800">نسخه‌های قبلی ارزیابی (حفظ‌شده، تغییرناپذیر)</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[620px] text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="p-2 text-start">نسخه</th>
                    <th className="p-2 text-start">وضعیت</th>
                    <th className="p-2 text-start">امتیاز کل</th>
                    <th className="p-2 text-start">باند</th>
                    <th className="p-2 text-start">وزن تکمیل‌شده</th>
                    <th className="p-2 text-start">قانون</th>
                    <th className="p-2 text-start">زمان</th>
                  </tr>
                </thead>
                <tbody>
                  {prior.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="p-2 text-slate-700">#{fa(p.revision)}</td>
                      <td className="p-2 text-slate-600">{STATUS_LABEL[p.status] ?? p.status}</td>
                      <td className="p-2 font-bold text-slate-700">{num(p.totalScore)}</td>
                      <td className="p-2 text-slate-600">{p.bandKey ? parseStoredJson<ComponentsMeta>(p.componentsJson, {}).bandLabel ?? p.bandKey : "—"}</td>
                      <td className="p-2 text-slate-600">{num(p.completedWeightPct, 1)}٪</td>
                      <td className="p-2 text-slate-500">{p.ruleVersion}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{faDateTime(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section className={ADMIN_CARD} aria-label="تحلیل‌های هوشمند پاسخ‌های تشریحی">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">تحلیل هوشمند پاسخ‌های تشریحی و صوت (پیشنهادی)</h2>
            <p className="mt-1 max-w-3xl text-[11px] leading-6 text-slate-500">
              خروجی تحلیل‌گر فقط پیشنهاد است و نیازمند بازبینی انسانی؛ ممکن است توسط مدیر اصلاح شود. تحلیل هرگز برای تشخیص سلامت روان، شخصیت، قومیت، مذهب یا ویژگی‌های حساس استفاده نمی‌شود و متن پاسخ‌ها به‌عنوان ورودی غیرقابل‌اعتماد پردازش می‌شود.
            </p>
          </div>
          {failedAnalyses.length > 0 && (
            <AdminActionForm
              action={retryAnalysisAction}
              hidden={{ applicationId: app.id }}
              submitLabel="تلاش مجدد تحلیل‌های ناموفق"
              pendingLabel="در حال ارسال به صف…"
              className="flex flex-wrap items-center gap-2"
              buttonClassName="rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
            />
          )}
        </div>

        {app.careerAIAnalyses.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-xs text-slate-500">تحلیلی برای این درخواست ثبت نشده است.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {app.careerAIAnalyses.map((a) => {
              const parsed = parseStoredJson<StoredAnalysis>(a.resultJson, {});
              const criteria = Array.isArray(parsed.criteria) ? parsed.criteria : [];
              const isAudio = a.kind === "AUDIO_SUPPLEMENTARY";
              return (
                <article key={a.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-800">{questionText(a.questionKey)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {isAudio ? "تحلیل تکمیلی فایل صوتی (بدون امتیاز اصلی)" : "تحلیل پاسخ تشریحی"}
                        {a.provider ? ` · ارائه‌دهنده: ${a.provider}` : ""}
                        {a.model ? ` · مدل: ${a.model}` : ""}
                        {" · "}کلید سؤال: <span dir="ltr" className="font-mono">{a.questionKey}</span>
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        a.status === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700"
                          : a.status === "FAILED"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {AI_STATUS_LABEL[a.status] ?? a.status}
                    </span>
                  </div>

                  <dl className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl bg-surface p-2">
                      <dt className="text-slate-500">امتیاز پیشنهادی</dt>
                      <dd className="mt-0.5 font-extrabold text-slate-700">{num(a.suggestedScore)}</dd>
                    </div>
                    <div className="rounded-xl bg-surface p-2">
                      <dt className="text-slate-500">امتیاز نهایی (پس از بازبینی/دستی)</dt>
                      <dd className="mt-0.5 font-extrabold text-brand-700">{num(a.finalScore)}</dd>
                    </div>
                    <div className="rounded-xl bg-surface p-2">
                      <dt className="text-slate-500">نیازمند بازبینی انسانی</dt>
                      <dd className="mt-0.5 font-extrabold text-slate-700">{a.humanReviewRequired ? "بله" : "خیر"}</dd>
                    </div>
                    <div className="rounded-xl bg-surface p-2">
                      <dt className="text-slate-500">تلاش‌ها / زمان اتمام</dt>
                      <dd className="mt-0.5 font-extrabold text-slate-700">{fa(a.attempts)}{a.completedAt ? ` · ${faDateTime(a.completedAt)}` : ""}</dd>
                    </div>
                  </dl>

                  {a.errorMessage && (
                    <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-6 text-rose-800">
                      {a.errorMessage}
                    </p>
                  )}

                  {a.resultJson && (
                    <>
                      <CriterionTable criteria={criteria} />
                      <ListBlock title="نقاط قوت مشاهده‌شده" items={parsed.strengths} />
                      <ListBlock title="نکات نیازمند بررسی بیشتر" items={parsed.reviewNeeds} />
                      <ListBlock title="شواهد نقل‌شده از متن پاسخ" items={parsed.extractedEvidence} />
                      <ListBlock title="سؤالات پیشنهادی مصاحبه (قابل ویرایش/انتخاب)" items={parsed.interviewQuestions} />
                      <ListBlock title="پرچم‌های احتیاطی (نیازمند توجه انسانی)" items={parsed.flags} />
                      {parsed.transcript && (
                        <div className="mt-3 rounded-xl bg-surface p-3 text-xs">
                          <h4 className="font-extrabold text-slate-700">متن پیاده‌شده‌ی صوت (تبدیل گفتار به متن)</h4>
                          <p className="mt-1 whitespace-pre-wrap break-words leading-7 text-slate-600">{parsed.transcript}</p>
                        </div>
                      )}
                      {parsed.note && <p className="mt-2 text-[11px] leading-6 text-slate-500">{parsed.note}</p>}
                    </>
                  )}

                  {!isAudio && (
                    <div className="mt-4 rounded-xl border border-slate-100 bg-surface/70 p-3">
                      <h4 className="text-xs font-extrabold text-slate-800">امتیاز دستی مدیر (۰ تا ۵) با ثبت دلیل</h4>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500">
                        هر اصلاح در تاریخچه‌ی بازبینی با نام مدیر، زمان، امتیاز قبلی/جدید و دلیل ثبت می‌شود و ارزیابی دوباره محاسبه می‌گردد.
                      </p>
                      <div className="mt-2">
                        <AdminActionForm
                          action={saveManualAnalysisScoreAction}
                          hidden={{ applicationId: app.id, analysisId: a.id }}
                          submitLabel="ثبت امتیاز دستی و بازمحاسبه"
                          pendingLabel="در حال ثبت…"
                          className="grid gap-2 sm:grid-cols-[140px_1fr_auto] sm:items-end"
                          buttonClassName={ADMIN_BTN}
                        >
                          <div>
                            <label htmlFor={`score-${a.id}`} className={ADMIN_LABEL}>امتیاز (۰ تا ۵)</label>
                            <input
                              id={`score-${a.id}`}
                              name="score"
                              type="number"
                              min={0}
                              max={5}
                              step={0.01}
                              required
                              defaultValue={a.finalScore ?? a.suggestedScore ?? ""}
                              className={ADMIN_INPUT}
                            />
                          </div>
                          <div>
                            <label htmlFor={`reason-${a.id}`} className={ADMIN_LABEL}>دلیل اصلاح / امتیاز دستی (حداقل ۸ نویسه)</label>
                            <textarea
                              id={`reason-${a.id}`}
                              name="reason"
                              rows={2}
                              minLength={8}
                              maxLength={1000}
                              required
                              placeholder="مثلاً: پاسخ نمونه‌ی عملی دقیق‌تری دارد؛ امتیاز پیشنهادی کمتر برآورد شده است."
                              className={ADMIN_INPUT}
                            />
                          </div>
                        </AdminActionForm>
                      </div>

                      {a.reviews.length > 0 && (
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full text-[11px]">
                            <thead className="text-slate-500">
                              <tr>
                                <th className="p-1.5 text-start">مدیر</th>
                                <th className="p-1.5 text-start">قبلی</th>
                                <th className="p-1.5 text-start">جدید</th>
                                <th className="p-1.5 text-start">دلیل</th>
                                <th className="p-1.5 text-start">زمان</th>
                              </tr>
                            </thead>
                            <tbody>
                              {a.reviews.map((rv) => (
                                <tr key={rv.id} className="border-t border-slate-200/60 align-top">
                                  <td className="p-1.5 font-bold text-slate-700">{rv.adminName}</td>
                                  <td className="p-1.5 text-slate-500">{num(rv.previousFinalScore)}</td>
                                  <td className="p-1.5 font-extrabold text-brand-700">{num(rv.newScore)}</td>
                                  <td className="p-1.5 leading-5 text-slate-600">{rv.reason}</td>
                                  <td className="whitespace-nowrap p-1.5 text-slate-500">{faDateTime(rv.createdAt)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                  {isAudio && a.reviewedAt && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      بازبینی‌شده در {faDateTime(a.reviewedAt)}{a.reviewReason ? ` — ${a.reviewReason}` : ""}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
