import type { ReactNode } from "react";
import type { AppDetail } from "@/lib/careers/admin-queries";
import type { CareerAnswerValue, CareerFormDefinition, CareerQuestionDef } from "@/lib/careers/types";
import { CAREER_QUESTION_TYPE_LABEL } from "@/lib/careers/types";
import { ADMIN_CARD, fa, faDate, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";

const CONSENT_LABEL: Record<string, string> = {
  APPLICATION_PROCESSING: "پردازش درخواست همکاری",
  AI_ANALYSIS: "تحلیل هوشمند پاسخ‌های تشریحی",
  AUDIO_STT: "تبدیل گفتار به متن فایل صوتی اختیاری",
  TALENT_POOL: "نگهداری در بانک استعدادها",
};

const ATTACHMENT_KIND_LABEL: Record<string, string> = {
  RESUME: "رزومه",
  PORTFOLIO: "نمونه‌کار",
  CERTIFICATE: "گواهی / مدرک",
  SUPPLEMENTARY: "مدرک تکمیلی",
  OTHER: "سایر",
};

function optionLabel(q: CareerQuestionDef, id: string): string {
  const opt = q.options?.find((o) => o.id === id);
  return opt ? `${opt.label}` : id;
}

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return "—";
  if (size < 1024) return `${fa(size)} بایت`;
  if (size < 1024 * 1024) return `${fa((size / 1024).toFixed(0))} کیلوبایت`;
  return `${fa((size / (1024 * 1024)).toFixed(1))} مگابایت`;
}

function renderAnswer(q: CareerQuestionDef, value: CareerAnswerValue | undefined): ReactNode {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
    if (q.type === "AUDIO") return <span className="text-slate-400">فایل صوتی ثبت نشده است.</span>;
    if (q.type === "FILE") return <span className="text-slate-400">فایلی بارگذاری نشده است.</span>;
    return <span className="text-slate-400">بدون پاسخ{q.required ? " (سؤال الزامی)" : ""}</span>;
  }
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (typeof value === "number") {
    if (q.type === "LIKERT_5") return `${fa(value)} از ۵`;
    return fa(value);
  }
  if (typeof value === "string") {
    if (q.options?.some((o) => o.id === value)) return optionLabel(q, value);
    if (q.type === "YES_NO") return value === "yes" ? "بله" : value === "no" ? "خیر" : value;
    return <span className="whitespace-pre-wrap break-words leading-7">{value}</span>;
  }
  if (Array.isArray(value)) {
    if (!value.length) return <span className="text-slate-400">بدون پاسخ</span>;
    return (
      <ul className="list-inside list-disc space-y-1 leading-7">
        {value.map((item, i) => (
          <li key={`${item}-${i}`}>{typeof item === "string" && q.options?.some((o) => o.id === item) ? optionLabel(q, item) : String(item)}</li>
        ))}
      </ul>
    );
  }
  if (typeof value === "object") {
    const rec = value as Record<string, unknown>;
    if (q.type === "AUDIO" || (rec.uploaded === true && !q.skills?.length)) {
      const duration = typeof rec.duration === "number" ? ` (مدت اعلامی: ${fa(rec.duration)} ثانیه)` : "";
      return `فایل صوتی بارگذاری شده است${duration}.`;
    }
    if (q.type === "SKILL_RATING" && q.skills?.length) {
      return (
        <ul className="space-y-1 leading-7">
          {q.skills.map((s) => {
            const raw = rec[s.key];
            const score = typeof raw === "number" ? raw : null;
            const max = s.max ?? 5;
            return (
              <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-2 py-1">
                <span className="text-slate-600">{s.label}</span>
                <span className="font-bold text-slate-800">{score === null ? "بدون پاسخ" : `${fa(score)} از ${fa(max)}`}</span>
              </li>
            );
          })}
        </ul>
      );
    }
    return (
      <pre dir="ltr" className="overflow-x-auto rounded-lg bg-surface p-2 text-left font-mono text-[10px] leading-5 text-slate-600">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }
  return String(value);
}

/**
 * نمایش کامل پروفایل، پاسخ‌های فرم تخصصی (بر اساس تعریف تغییرناپذیر نسخه‌ی فرم)، پیوست‌ها و رضایت‌نامه‌های متقاضی.
 * فقط در پنل مدیریت همکاری استفاده می‌شود؛ این داده‌ها عمومی نیستند.
 */
export default function CareerDetailAnswers({ app, definition }: { app: AppDetail; definition: CareerFormDefinition | null }) {
  const answerValues = new Map<string, CareerAnswerValue>();
  for (const row of app.careerAnswers) {
    answerValues.set(row.questionKey, parseStoredJson<CareerAnswerValue>(row.valueJson, row.valueJson));
  }
  const seenKeys = new Set<string>();
  const profile = app.profile;
  const languages = parseStoredJson<{ language?: string; level?: string }[]>(profile?.languagesJson, []);
  const skills = parseStoredJson<string[]>(profile?.skillsJson, []);
  const computerSkills = parseStoredJson<string[]>(profile?.computerSkillsJson, []);

  return (
    <div className="space-y-5">
      <section className={ADMIN_CARD} aria-label="پروفایل همکاری متقاضی">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">پروفایل همکاری</h2>
          {profile?.completedAt && <span className="text-[11px] text-slate-500">تکمیل پروفایل: {faDateTime(profile.completedAt)}</span>}
        </div>
        {!profile ? (
          <p className="mt-3 rounded-xl bg-surface p-3 text-xs text-slate-500">پروفایل همکاری ثبت نشده است (رکورد قدیمی یا بدون پروفایل).</p>
        ) : (
          <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["نام کامل پروفایل", profile.fullName],
              ["ایمیل", profile.email || "—"],
              ["کشور / استان / شهر", [profile.country, profile.province, profile.city].filter(Boolean).join(" / ")],
              ["سطح تحصیلات", profile.educationLevel],
              ["رشته‌ی تحصیلی", profile.fieldOfStudy],
              ["دانشگاه", profile.university || "—"],
              ["وضعیت تحصیلی", profile.graduationStatus],
              ["ساعت‌های در دسترس", profile.availabilityHours],
              ["نوع همکاری موردنظر", profile.cooperationType],
              ["تاریخ شروع احتمالی", profile.startDate || "—"],
              ["حق‌الزحمه‌ی موردانتظار", profile.expectedCompensation || "—"],
              ["منبع آشنایی", profile.referralSource || "—"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-surface px-3 py-2">
                <dt className="text-[11px] text-slate-500">{label}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words font-bold leading-6 text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {profile && (
          <>
            <div className="mt-3 grid gap-3 text-xs md:grid-cols-3">
              <div className="rounded-xl border border-slate-100 p-3">
                <h3 className="font-bold text-slate-700">زبان‌ها</h3>
                {languages.length ? (
                  <ul className="mt-1 space-y-1 leading-6 text-slate-600">
                    {languages.map((l, i) => (
                      <li key={i}>{l.language} — {l.level}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-400">ثبت نشده</p>
                )}
              </div>
              <div className="rounded-xl border border-slate-100 p-3">
                <h3 className="font-bold text-slate-700">مهارت‌ها</h3>
                {skills.length ? (
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {skills.map((s, i) => (
                      <li key={`${s}-${i}`} className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-slate-600">{s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-400">ثبت نشده</p>
                )}
              </div>
              <div className="rounded-xl border border-slate-100 p-3">
                <h3 className="font-bold text-slate-700">مهارت‌های رایانه‌ای</h3>
                {computerSkills.length ? (
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {computerSkills.map((s, i) => (
                      <li key={`${s}-${i}`} className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-slate-600">{s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-400">ثبت نشده</p>
                )}
              </div>
            </div>
            <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
              {[
                ["سوابق کاری", profile.workHistory],
                ["سوابق پژوهشی", profile.researchHistory],
                ["سوابق تدریس", profile.teachingHistory],
                ["متن رزومه / معرفی", profile.resumeText],
              ]
                .filter(([, value]) => Boolean(value && String(value).trim()))
                .map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-surface p-3">
                    <h3 className="font-bold text-slate-700">{label}</h3>
                    <p className="mt-1 whitespace-pre-wrap break-words leading-7 text-slate-600">{value}</p>
                  </div>
                ))}
            </div>
            {(profile.portfolioUrl || profile.websiteUrl || profile.linkedinUrl) && (
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {profile.portfolioUrl && (
                  <a href={profile.portfolioUrl} target="_blank" rel="noopener noreferrer nofollow" className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-brand-700 hover:border-brand-300">
                    نمونه‌کار / پورتفولیو
                  </a>
                )}
                {profile.websiteUrl && (
                  <a href={profile.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-brand-700 hover:border-brand-300">
                    وب‌سایت
                  </a>
                )}
                {profile.linkedinUrl && (
                  <a href={profile.linkedinUrl} target="_blank" rel="noopener noreferrer nofollow" className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-brand-700 hover:border-brand-300">
                    لینکدین
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <section className={ADMIN_CARD} aria-label="پاسخ‌های فرم تخصصی">
        <h2 className="text-base font-extrabold text-slate-900">پاسخ‌های فرم تخصصی</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          این پاسخ‌ها بر اساس تعریف تغییرناپذیر نسخه‌ی فرم زمان ثبت نمایش داده می‌شوند
          {app.formVersion ? ` (${app.formVersion.form.title} — نسخه‌ی ${fa(app.formVersion.version)}).` : "."}
        </p>
        {!definition ? (
          <p className="mt-3 rounded-xl bg-surface p-3 text-xs text-slate-500">نسخه‌ی فرم این درخواست در دسترس نیست؛ پاسخ‌های خام در پایین نمایش داده می‌شوند.</p>
        ) : (
          <div className="mt-4 space-y-5">
            {definition.sections.map((section) => {
              const visibleQuestions = section.questions.filter((q) => q.active !== false || answerValues.has(q.key));
              if (!visibleQuestions.length) return null;
              return (
                <div key={section.key}>
                  <h3 className="border-b border-slate-100 pb-2 text-sm font-extrabold text-slate-800">{section.title}</h3>
                  <ol className="mt-2 space-y-2">
                    {visibleQuestions.map((q) => {
                      seenKeys.add(q.key);
                      const value = answerValues.get(q.key);
                      const typeLabel = CAREER_QUESTION_TYPE_LABEL[q.type] ?? q.type;
                      return (
                        <li key={q.key} className="rounded-xl border border-slate-100 bg-surface/60 p-3 text-xs">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="font-bold leading-6 text-slate-800">
                              {q.number ? `${fa(q.number)}. ` : ""}
                              {q.text}
                            </p>
                            <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500">{typeLabel}</span>
                          </div>
                          {q.helpText && <p className="mt-1 text-[11px] leading-5 text-slate-400">{q.helpText}</p>}
                          <div className="mt-2 text-slate-700">{renderAnswer(q, value)}</div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>
        )}
        {(() => {
          const leftovers = app.careerAnswers.filter((r) => !seenKeys.has(r.questionKey));
          if (!leftovers.length) return null;
          return (
            <div className="mt-4">
              <h3 className="text-sm font-extrabold text-slate-800">سایر پاسخ‌های ذخیره‌شده</h3>
              <ul className="mt-2 space-y-2 text-xs">
                {leftovers.map((r) => (
                  <li key={r.id} className="rounded-xl border border-slate-100 p-3">
                    <p dir="ltr" className="text-start font-mono text-[10px] text-slate-400">{r.questionKey}</p>
                    <div className="mt-1 text-slate-700">
                      {renderAnswer({ key: r.questionKey, type: "TEXT", text: r.questionKey }, parseStoredJson<CareerAnswerValue>(r.valueJson, r.valueJson))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={ADMIN_CARD} aria-label="فایل‌ها و پیوست‌ها">
          <h2 className="text-base font-extrabold text-slate-900">پیوست‌ها و فایل صوتی</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            فایل‌ها خصوصی‌اند و فقط از طریق مسیر دارای کنترل مجوز و حسابرسی قابل دریافت‌اند. باز شدن لینک‌ها در پنل مدیریت ثبت می‌شود.
          </p>
          {app.audioUpload ? (
            <div className="mt-3 rounded-xl bg-surface p-3 text-xs">
              <p className="font-bold text-slate-700">فایل صوتی اختیاری (سؤال معرفی صوتی)</p>
              <a href={`/api/files/${app.audioUpload.id}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-bold text-brand-700 hover:underline">
                مشاهده / دریافت فایل
              </a>
              <p className="mt-1 text-[11px] text-slate-500">
                {app.audioUpload.name} · {formatBytes(app.audioUpload.size)} · {app.audioUpload.mime}
                {app.audioDuration ? ` · مدت اعلامی ${fa(app.audioDuration)} ثانیه` : ""}
              </p>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">این فایل فقط مکمل بررسی است، در امتیاز اصلی اثری ندارد و ارزیابی آن هیچ ویژگی صوتی/زیستی را تحلیل نمی‌کند.</p>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">فایل صوتی ثبت نشده است.</p>
          )}
          {app.careerAttachments.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">پیوستی ثبت نشده است.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="p-2 text-start">نوع</th>
                    <th className="p-2 text-start">برچسب / فایل</th>
                    <th className="p-2 text-start">حجم</th>
                    <th className="p-2 text-start">تاریخ</th>
                    <th className="p-2 text-start">دریافت</th>
                  </tr>
                </thead>
                <tbody>
                  {app.careerAttachments.map((att) => (
                    <tr key={att.id} className="border-t border-slate-100">
                      <td className="p-2 text-slate-600">{ATTACHMENT_KIND_LABEL[att.kind] ?? att.kind}</td>
                      <td className="p-2">
                        <p className="font-bold text-slate-700">{att.label || "—"}</p>
                        <p className="text-[10px] text-slate-400">{att.upload.name} · {att.visibility === "PRIVATE" ? "خصوصی" : att.visibility}</p>
                      </td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{formatBytes(att.upload.size)}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{faDate(att.createdAt)}</td>
                      <td className="p-2">
                        <a href={`/api/files/${att.uploadId}`} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-700 hover:underline">
                          مشاهده
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={ADMIN_CARD} aria-label="رضایت‌نامه‌ها">
          <h2 className="text-base font-extrabold text-slate-900">رضایت‌نامه‌ها و مجوزهای پردازش</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">رضایت‌نامه‌ها با نسخه‌ی متن و هش متن ثبت شده‌اند؛ لغو رضایت در ستون «لغو» مشخص می‌شود.</p>
          {app.careerConsents.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">رضایت‌نامه‌ای ثبت نشده است.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="p-2 text-start">نوع</th>
                    <th className="p-2 text-start">وضعیت</th>
                    <th className="p-2 text-start">زمان ثبت</th>
                    <th className="p-2 text-start">لغو</th>
                    <th className="p-2 text-start">نسخه</th>
                  </tr>
                </thead>
                <tbody>
                  {app.careerConsents.map((c) => (
                    <tr key={c.id} className="border-t border-slate-100">
                      <td className="p-2 leading-6 text-slate-700">{CONSENT_LABEL[c.type] ?? c.type}</td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.granted && !c.revokedAt ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                          {c.granted ? (c.revokedAt ? "لغو‌شده" : "داده‌شده") : "رد‌شده"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{faDateTime(c.grantedAt)}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{c.revokedAt ? faDateTime(c.revokedAt) : "—"}</td>
                      <td className="p-2 text-slate-400">
                        {c.textVersion}
                        {c.textHash && <span dir="ltr" className="ms-1 font-mono text-[9px]">{c.textHash.slice(0, 8)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
