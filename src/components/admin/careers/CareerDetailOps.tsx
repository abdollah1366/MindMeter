import type { AppDetail } from "@/lib/careers/admin-queries";
import JalaliDatePicker from "@/components/JalaliDatePicker";
import {
  INTERVIEW_CRITERIA,
  INTERVIEW_OUTCOME_LABEL,
  INTERVIEW_STATUS_LABEL,
  INTERVIEW_TYPE_LABEL,
  PRACTICAL_STATUS_LABEL,
  TRIAL_OUTCOME_LABEL,
  TRIAL_STATUS_LABEL,
} from "@/lib/careers/admin";
import {
  ADMIN_BTN,
  ADMIN_CARD,
  ADMIN_INPUT,
  ADMIN_LABEL,
  fa,
  faDate,
  faDateInput,
  faDateTime,
  formatToman,
  isHttpUrl,
  parseStoredJson,
} from "@/lib/careers/admin-ui";
import { isTerminalApplicationStatus, normalizeApplicationStatus } from "@/lib/careers/status";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import {
  addTrialReportAction,
  createTrialAction,
  finishTrialAction,
  recordInterviewResultAction,
  recordPracticalResultAction,
  scheduleInterviewAction,
  schedulePracticalAction,
  sendInterviewReminderAction,
} from "@/server/careers-admin-ops";

const SCORE_OPTIONS = [1, 2, 3, 4, 5];

function badge(text: string, tone: "slate" | "emerald" | "amber" | "rose" | "brand" = "slate") {
  const cls =
    tone === "emerald"
      ? "bg-emerald-50 text-emerald-700"
      : tone === "amber"
        ? "bg-amber-50 text-amber-800"
        : tone === "rose"
          ? "bg-rose-50 text-rose-700"
          : tone === "brand"
            ? "bg-brand-50 text-brand-700"
            : "bg-slate-100 text-slate-600";
  return <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${cls}`}>{text}</span>;
}

/**
 * بخش‌های فرایند بررسی درخواست: مصاحبه‌ها، ارزیابی عملی و دوره‌ی آزمایشی.
 * همه‌ی فرم‌ها به اکشن‌های سروری دارای کنترل ماژول careers متصل‌اند؛ هیچ نتیجه‌ای به رد خودکار منجر نمی‌شود.
 */
export default function CareerDetailOps({ app, defaultTrialDays }: { app: AppDetail; defaultTrialDays: number }) {
  const now = new Date();
  const fromStatus = normalizeApplicationStatus(app.status);
  const appActive = fromStatus !== "DRAFT" && !isTerminalApplicationStatus(fromStatus);
  const plannedOrActiveTrials = app.careerTrialPeriods.filter((t) => t.status === "PLANNED" || t.status === "ACTIVE");
  const canCreateTrial = appActive && plannedOrActiveTrials.length === 0;

  return (
    <div className="space-y-5">
      {/* ───────────────────────────── مصاحبه‌ها ───────────────────────────── */}
      <section className={ADMIN_CARD} id="interviews" aria-label="مصاحبه‌ها">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">مصاحبه‌ها</h2>
            <p className="mt-1 text-[11px] leading-6 text-slate-500">
              زمان‌بندی، دعوت‌نامه‌ی یکتا، یادآوری، معیارهای پنج‌گانه و نتیجه‌ی مصاحبه. نتیجه‌ی مصاحبه فقط ثبت می‌شود و باعث رد خودکار نمی‌شود.
            </p>
          </div>
          <span className="text-[11px] text-slate-500">{fa(app.careerInterviews.length)} مصاحبه</span>
        </div>

        {app.careerInterviews.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-xs text-slate-500">هنوز مصاحبه‌ای برای این درخواست زمان‌بندی نشده است.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {app.careerInterviews.map((iv) => {
              const questions = parseStoredJson<string[]>(iv.questionsJson, []);
              const evByKey = new Map(iv.evaluations.map((e) => [e.criterionKey, e]));
              const remindable = iv.status === "SCHEDULED" && iv.scheduledAt.getTime() > now.getTime() && !iv.reminderSentAt;
              const canRecord = iv.status !== "CANCELLED" && appActive;
              return (
                <article key={iv.id} className="rounded-2xl border border-slate-100 p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-slate-800">
                        مصاحبه‌ی {INTERVIEW_TYPE_LABEL[iv.type] ?? iv.type} — {iv.interviewerName}
                      </p>
                      <p className="mt-1 leading-6 text-slate-600">
                        زمان: <span className="font-bold text-slate-800">{faDateTime(iv.scheduledAt)}</span> · مدت: {fa(iv.durationMin)} دقیقه
                      </p>
                      {iv.interviewerId && <p className="mt-0.5 text-[11px] text-slate-500">شناسه‌ی مصاحبه‌گر: <span dir="ltr" className="font-mono">{iv.interviewerId}</span></p>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {badge(INTERVIEW_STATUS_LABEL[iv.status] ?? iv.status, iv.status === "COMPLETED" ? "emerald" : iv.status === "SCHEDULED" ? "brand" : "slate")}
                      {iv.outcome && badge(INTERVIEW_OUTCOME_LABEL[iv.outcome] ?? iv.outcome, iv.outcome === "CONTINUE" ? "emerald" : iv.outcome === "HOLD" ? "amber" : "rose")}
                    </div>
                  </div>

                  {iv.onlineLink && isHttpUrl(iv.onlineLink) && (
                    <p className="mt-2 leading-6">
                      پیوند مصاحبه:{" "}
                      <a href={iv.onlineLink} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-700 hover:underline">
                        {iv.onlineLink}
                      </a>
                    </p>
                  )}
                  {iv.location && <p className="mt-1 leading-6 text-slate-600">محل برگزاری: {iv.location}</p>}
                  <p className="mt-1 text-[11px] text-slate-500">
                    ثبت دعوت‌نامه: {iv.invitationSentAt ? faDateTime(iv.invitationSentAt) : "—"} · یادآوری: {iv.reminderSentAt ? faDateTime(iv.reminderSentAt) : "ارسال نشده"}
                  </p>

                  {questions.length > 0 && (
                    <div className="mt-2 rounded-xl bg-surface p-3">
                      <p className="font-bold text-slate-700">سؤالات مصاحبه</p>
                      <ol className="mt-1 list-inside list-decimal space-y-1 leading-6 text-slate-600">
                        {questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {iv.evaluations.length > 0 && (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-[11px]">
                        <thead className="text-slate-500">
                          <tr>
                            <th className="p-1.5 text-start">معیار</th>
                            <th className="p-1.5 text-start">امتیاز</th>
                          </tr>
                        </thead>
                        <tbody>
                          {iv.evaluations.map((ev) => (
                            <tr key={ev.id} className="border-t border-slate-100">
                              <td className="p-1.5 text-slate-700">{ev.criterionLabel}</td>
                              <td className="p-1.5 font-extrabold text-brand-700">{fa(ev.score)} از {fa(ev.maxScore)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {iv.notes && (
                    <div className="mt-2 rounded-xl bg-surface p-3">
                      <p className="font-bold text-slate-700">یادداشت مصاحبه</p>
                      <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{iv.notes}</p>
                    </div>
                  )}

                  {(remindable || canRecord) && (
                    <div className="mt-3 space-y-2">
                      {remindable && (
                        <AdminActionForm
                          action={sendInterviewReminderAction}
                          hidden={{ applicationId: app.id, interviewId: iv.id }}
                          submitLabel="ثبت یادآوری مصاحبه در صف"
                          pendingLabel="در حال ثبت…"
                          className="flex flex-wrap items-center gap-2"
                          buttonClassName="rounded-xl border border-brand-200 bg-white px-4 py-2 text-xs font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
                        >
                          <p className="w-full text-[11px] leading-5 text-slate-500">
                            یادآوری فقط یک بار برای این مصاحبه (کلید یکتا) در صف اعلان‌ها ثبت می‌شود.
                          </p>
                        </AdminActionForm>
                      )}
                      {canRecord && (
                        <details className="rounded-xl border border-slate-100 p-3">
                          <summary className="cursor-pointer text-xs font-extrabold text-slate-700">ثبت / به‌روزرسانی معیارها و نتیجه‌ی مصاحبه</summary>
                          <div className="mt-3">
                            <AdminActionForm
                              action={recordInterviewResultAction}
                              hidden={{ applicationId: app.id, interviewId: iv.id }}
                              submitLabel="ثبت نتیجه‌ی مصاحبه"
                              pendingLabel="در حال ثبت…"
                              buttonClassName={ADMIN_BTN}
                            >
                              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {INTERVIEW_CRITERIA.map((c) => (
                                  <div key={c.key}>
                                    <label htmlFor={`iv-${iv.id}-${c.key}`} className={ADMIN_LABEL}>{c.label} (۱ تا ۵)</label>
                                    <select
                                      id={`iv-${iv.id}-${c.key}`}
                                      name={`score_${c.key}`}
                                      defaultValue={String(evByKey.get(c.key)?.score ?? 3)}
                                      required
                                      className={ADMIN_INPUT}
                                    >
                                      {SCORE_OPTIONS.map((n) => (
                                        <option key={n} value={n}>{fa(n)}</option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
                              </div>
                              <div>
                                <label htmlFor={`iv-${iv.id}-outcome`} className={ADMIN_LABEL}>نتیجه‌ی مصاحبه</label>
                                <select id={`iv-${iv.id}-outcome`} name="outcome" defaultValue={iv.outcome ?? ""} required className={ADMIN_INPUT}>
                                  <option value="" disabled>انتخاب کنید…</option>
                                  <option value="CONTINUE">{INTERVIEW_OUTCOME_LABEL.CONTINUE}</option>
                                  <option value="HOLD">{INTERVIEW_OUTCOME_LABEL.HOLD}</option>
                                  <option value="NOT_CONTINUE">{INTERVIEW_OUTCOME_LABEL.NOT_CONTINUE}</option>
                                </select>
                              </div>
                              <div>
                                <label htmlFor={`iv-${iv.id}-notes`} className={ADMIN_LABEL}>یادداشت و مستندات نتیجه (برای «عدم ادامه» حداقل ۱۰ نویسه)</label>
                                <textarea
                                  id={`iv-${iv.id}-notes`}
                                  name="notes"
                                  rows={3}
                                  maxLength={4000}
                                  defaultValue={iv.notes ?? ""}
                                  className={ADMIN_INPUT}
                                />
                              </div>
                              <p className="text-[11px] leading-5 text-slate-500">
                                با ثبت نتیجه، وضعیت درخواست به «مصاحبه انجام‌شده» می‌رود؛ هیچ رد خودکاری رخ نمی‌دهد و تصمیم بعدی انسانی است.
                              </p>
                            </AdminActionForm>
                          </div>
                        </details>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <details className="mt-4 rounded-xl border border-slate-100 p-3" open={app.careerInterviews.length === 0}>
          <summary className="cursor-pointer text-xs font-extrabold text-slate-700">زمان‌بندی مصاحبه‌ی جدید</summary>
          <div className="mt-3">
            {!appActive ? (
              <p className="rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
                درخواست در وضعیت پایانی یا پیش‌نویس است؛ برای زمان‌بندی مصاحبه ابتدا وضعیت آن را به یک مرحله‌ی فعال تغییر دهید.
              </p>
            ) : (
              <AdminActionForm
                action={scheduleInterviewAction}
                hidden={{ applicationId: app.id }}
                submitLabel="زمان‌بندی مصاحبه و ثبت دعوت‌نامه"
                pendingLabel="در حال زمان‌بندی…"
                buttonClassName={ADMIN_BTN}
              >
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <label htmlFor="iv-scheduledAt" className={ADMIN_LABEL}>تاریخ و ساعت مصاحبه</label>
                    <JalaliDatePicker id="iv-scheduledAt" name="scheduledAt" includeTime required className={ADMIN_INPUT} placeholder="تاریخ و ساعت (شمسی)" />
                  </div>
                  <div>
                    <label htmlFor="iv-durationMin" className={ADMIN_LABEL}>مدت (دقیقه، ۱۵ تا ۲۴۰)</label>
                    <input id="iv-durationMin" name="durationMin" type="number" min={15} max={240} step={1} defaultValue={45} required className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="iv-type" className={ADMIN_LABEL}>نوع مصاحبه</label>
                    <select id="iv-type" name="type" defaultValue="ONLINE" className={ADMIN_INPUT}>
                      <option value="ONLINE">{INTERVIEW_TYPE_LABEL.ONLINE}</option>
                      <option value="PHONE">{INTERVIEW_TYPE_LABEL.PHONE}</option>
                      <option value="IN_PERSON">{INTERVIEW_TYPE_LABEL.IN_PERSON}</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="iv-interviewerName" className={ADMIN_LABEL}>نام مصاحبه‌گر</label>
                    <input id="iv-interviewerName" name="interviewerName" type="text" minLength={2} maxLength={100} required className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="iv-interviewerId" className={ADMIN_LABEL}>شناسه‌ی کاربری مصاحبه‌گر (اختیاری)</label>
                    <input id="iv-interviewerId" name="interviewerId" type="text" maxLength={60} dir="ltr" className={ADMIN_INPUT} placeholder="cuid…" />
                  </div>
                  <div>
                    <label htmlFor="iv-onlineLink" className={ADMIN_LABEL}>پیوند آنلاین (برای مصاحبه‌ی آنلاین الزامی)</label>
                    <input id="iv-onlineLink" name="onlineLink" type="url" maxLength={300} dir="ltr" placeholder="https://…" className={ADMIN_INPUT} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="iv-location" className={ADMIN_LABEL}>نشانی محل برگزاری (برای مصاحبه‌ی حضوری الزامی)</label>
                    <input id="iv-location" name="location" type="text" maxLength={300} className={ADMIN_INPUT} />
                  </div>
                  <div className="sm:col-span-2 xl:col-span-4">
                    <label htmlFor="iv-questions" className={ADMIN_LABEL}>سؤالات مصاحبه (هر خط یک سؤال؛ حداکثر ۲۰ سؤال)</label>
                    <textarea
                      id="iv-questions"
                      name="questions"
                      rows={3}
                      placeholder={"مثلاً: تجربه‌ی خود از کار تیمی را توضیح دهید.\nچطور با بازخورد انتقادی برخورد می‌کنید؟"}
                      className={ADMIN_INPUT}
                    />
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      می‌توانید از «سؤالات پیشنهادی مصاحبه» در بخش تحلیل هوشمند استفاده و آن‌ها را ویرایش کنید.
                    </p>
                  </div>
                </div>
              </AdminActionForm>
            )}
          </div>
        </details>
      </section>

      {/* ───────────────────────────── ارزیابی عملی ───────────────────────────── */}
      <section className={ADMIN_CARD} id="practicals" aria-label="ارزیابی‌های عملی">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">ارزیابی عملی / نمونه‌کار</h2>
            <p className="mt-1 text-[11px] leading-6 text-slate-500">
              تعریف ارزیابی، ثبت دعوت‌نامه‌ی یکتا و ثبت امتیاز ۰ تا ۱۰۰ با توضیح مستند. ثبت نتیجه وضعیت درخواست را به‌صورت خودکار تغییر نمی‌دهد.
            </p>
          </div>
          <span className="text-[11px] text-slate-500">{fa(app.careerPracticalTests.length)} ارزیابی</span>
        </div>

        {app.careerPracticalTests.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-xs text-slate-500">هنوز ارزیابی عملی ثبت نشده است.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {app.careerPracticalTests.map((pr) => (
              <article key={pr.id} className="rounded-2xl border border-slate-100 p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">{pr.title}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      زمان تعیین‌شده: {pr.scheduledAt ? faDateTime(pr.scheduledAt) : "بدون زمان (دعوت آزاد)"} · ثبت: {faDateTime(pr.createdAt)}
                    </p>
                  </div>
                  {badge(PRACTICAL_STATUS_LABEL[pr.status] ?? pr.status, pr.status === "COMPLETED" ? "emerald" : pr.status === "CANCELLED" ? "rose" : "brand")}
                </div>
                {pr.instructions && (
                  <div className="mt-2 rounded-xl bg-surface p-3">
                    <p className="font-bold text-slate-700">شرح و راهنمای ارزیابی</p>
                    <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{pr.instructions}</p>
                  </div>
                )}
                {pr.resultScore !== null && (
                  <div className="mt-2 rounded-xl bg-brand-50 p-3 text-brand-900">
                    <p className="font-extrabold">امتیاز ارزیابی عملی: {fa(pr.resultScore.toFixed(2))} از ۱۰۰</p>
                    {pr.resultNote && <p className="mt-1 whitespace-pre-wrap break-words leading-6">{pr.resultNote}</p>}
                    <p className="mt-1 text-[11px] opacity-80">ثبت نتیجه: {pr.completedAt ? faDateTime(pr.completedAt) : "—"}</p>
                  </div>
                )}
                {pr.status !== "CANCELLED" && (
                  <details className="mt-3 rounded-xl border border-slate-100 p-3">
                    <summary className="cursor-pointer font-extrabold text-slate-700">ثبت / به‌روزرسانی نتیجه‌ی ارزیابی عملی</summary>
                    <div className="mt-3">
                      <AdminActionForm
                        action={recordPracticalResultAction}
                        hidden={{ applicationId: app.id, practicalId: pr.id }}
                        submitLabel="ثبت نتیجه‌ی ارزیابی عملی"
                        pendingLabel="در حال ثبت…"
                        buttonClassName={ADMIN_BTN}
                      >
                        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                          <div>
                            <label htmlFor={`pr-score-${pr.id}`} className={ADMIN_LABEL}>امتیاز (۰ تا ۱۰۰)</label>
                            <input
                              id={`pr-score-${pr.id}`}
                              name="resultScore"
                              type="number"
                              min={0}
                              max={100}
                              step={0.01}
                              required
                              defaultValue={pr.resultScore ?? ""}
                              className={ADMIN_INPUT}
                            />
                          </div>
                          <div>
                            <label htmlFor={`pr-note-${pr.id}`} className={ADMIN_LABEL}>توضیح نتیجه و مستندات (۵ تا ۲۰۰۰ نویسه)</label>
                            <textarea
                              id={`pr-note-${pr.id}`}
                              name="resultNote"
                              rows={3}
                              minLength={5}
                              maxLength={2000}
                              required
                              defaultValue={pr.resultNote ?? ""}
                              className={ADMIN_INPUT}
                            />
                          </div>
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}

        <details className="mt-4 rounded-xl border border-slate-100 p-3" open={app.careerPracticalTests.length === 0}>
          <summary className="cursor-pointer text-xs font-extrabold text-slate-700">تعریف ارزیابی عملی جدید</summary>
          <div className="mt-3">
            {!appActive ? (
              <p className="rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
                درخواست در وضعیت پایانی یا پیش‌نویس است؛ برای تعریف ارزیابی عملی ابتدا وضعیت آن را به یک مرحله‌ی فعال تغییر دهید.
              </p>
            ) : (
              <AdminActionForm
                action={schedulePracticalAction}
                hidden={{ applicationId: app.id }}
                submitLabel="ثبت ارزیابی عملی و دعوت‌نامه"
                pendingLabel="در حال ثبت…"
                buttonClassName={ADMIN_BTN}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pr-title" className={ADMIN_LABEL}>عنوان ارزیابی (۳ تا ۱۶۰ نویسه)</label>
                    <input id="pr-title" name="title" type="text" minLength={3} maxLength={160} required className={ADMIN_INPUT} placeholder="مثلاً: طراحی یک فعالیت آموزشی کوتاه" />
                  </div>
                  <div>
                    <label htmlFor="pr-scheduledAt" className={ADMIN_LABEL}>زمان ارزیابی (اختیاری؛ خالی یعنی دعوت بدون زمان)</label>
                    <JalaliDatePicker id="pr-scheduledAt" name="scheduledAt" includeTime className={ADMIN_INPUT} placeholder="تاریخ و ساعت (شمسی)" />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="pr-instructions" className={ADMIN_LABEL}>شرح، خروجی مورد انتظار و معیارها (اختیاری، تا ۳۰۰۰ نویسه)</label>
                    <textarea id="pr-instructions" name="instructions" rows={3} maxLength={3000} className={ADMIN_INPUT} />
                  </div>
                </div>
              </AdminActionForm>
            )}
          </div>
        </details>
      </section>

      {/* ───────────────────────────── دوره‌ی آزمایشی ───────────────────────────── */}
      <section className={ADMIN_CARD} id="trials" aria-label="دوره‌های آزمایشی">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">دوره‌ی آزمایشی</h2>
            <p className="mt-1 text-[11px] leading-6 text-slate-500">
              پیش‌فرض پیشنهادی {fa(defaultTrialDays)} روز (قابل تغییر بین ۱ تا ۳۰ روز). ثبت دوره فقط با جبران خدمات صریح (تومان)، شرایط توافق‌شده و تأیید صریح متقاضی مجاز است. گزارش‌های روزانه و نتیجه‌ی پایان دوره مستند ثبت می‌شوند و «پایان بدون ادامه» به رد خودکار منجر نمی‌شود.
            </p>
          </div>
          <span className="text-[11px] text-slate-500">{fa(app.careerTrialPeriods.length)} دوره</span>
        </div>

        {app.careerTrialPeriods.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-xs text-slate-500">هنوز دوره‌ی آزمایشی ثبت نشده است.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {app.careerTrialPeriods.map((tr) => {
              const open = tr.status === "PLANNED" || tr.status === "ACTIVE";
              const avgQuality = tr.tasks.length
                ? tr.tasks.reduce((sum, t) => sum + (t.qualityScore ?? 0), 0) / tr.tasks.filter((t) => t.qualityScore !== null).length
                : null;
              return (
                <article key={tr.id} className="rounded-2xl border border-slate-100 p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-slate-800">
                        دوره‌ی {fa(Math.max(1, Math.round((tr.endDate.getTime() - tr.startDate.getTime()) / 86_400_000) + 1))} روزه — سرپرست: {tr.supervisorName}
                      </p>
                      <p className="mt-1 leading-6 text-slate-600">
                        شروع: {faDate(tr.startDate)} · پایان: {faDate(tr.endDate)} · جبران خدمات توافق‌شده: <span className="font-bold text-slate-800">{formatToman(tr.compensationToman)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {badge(TRIAL_STATUS_LABEL[tr.status] ?? tr.status, tr.status === "COMPLETED" ? "emerald" : tr.status === "ACTIVE" ? "brand" : "slate")}
                      {tr.outcome && badge(TRIAL_OUTCOME_LABEL[tr.outcome] ?? tr.outcome, tr.outcome === "PASS" ? "emerald" : tr.outcome === "EXTEND" ? "amber" : "rose")}
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <div className="rounded-xl bg-surface p-3">
                      <p className="font-bold text-slate-700">شرایط توافق‌شده</p>
                      <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{tr.terms}</p>
                    </div>
                    <div className="rounded-xl bg-surface p-3">
                      <p className="font-bold text-slate-700">وظایف دوره</p>
                      <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{tr.duties}</p>
                    </div>
                  </div>
                  {tr.resultNote && (
                    <div className="mt-2 rounded-xl border border-slate-100 p-3">
                      <p className="font-bold text-slate-700">توضیح نتیجه‌ی پایان دوره</p>
                      <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{tr.resultNote}</p>
                    </div>
                  )}

                  <div className="mt-3">
                    <p className="font-bold text-slate-700">
                      گزارش‌های روزانه و ارزیابی کیفیت ({fa(tr.tasks.length)} گزارش
                      {avgQuality !== null && Number.isFinite(avgQuality) ? ` · میانگین کیفیت ${fa(avgQuality.toFixed(2))} از ۵` : ""})
                    </p>
                    {tr.tasks.length === 0 ? (
                      <p className="mt-1 text-[11px] text-slate-400">گزارشی ثبت نشده است.</p>
                    ) : (
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full text-[11px]">
                          <thead className="text-slate-500">
                            <tr>
                              <th className="p-1.5 text-start">تاریخ</th>
                              <th className="p-1.5 text-start">گزارش</th>
                              <th className="p-1.5 text-start">کیفیت</th>
                              <th className="p-1.5 text-start">یادداشت سرپرست</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tr.tasks.map((task) => (
                              <tr key={task.id} className="border-t border-slate-100 align-top">
                                <td className="whitespace-nowrap p-1.5 text-slate-500">{faDate(task.reportDate)}</td>
                                <td className="p-1.5 leading-6 text-slate-700">{task.reportText}</td>
                                <td className="whitespace-nowrap p-1.5 font-bold text-brand-700">{task.qualityScore !== null ? `${fa(task.qualityScore)} از ۵` : "—"}</td>
                                <td className="p-1.5 leading-6 text-slate-500">{task.supervisorNote ?? "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {open && (
                    <div className="mt-3 grid gap-3 lg:grid-cols-2">
                      <details className="rounded-xl border border-slate-100 p-3" open={tr.status === "ACTIVE"}>
                        <summary className="cursor-pointer font-extrabold text-slate-700">ثبت گزارش روزانه</summary>
                        <div className="mt-3">
                          <AdminActionForm
                            action={addTrialReportAction}
                            hidden={{ applicationId: app.id, trialId: tr.id }}
                            submitLabel="ثبت گزارش روزانه"
                            pendingLabel="در حال ثبت…"
                            buttonClassName={ADMIN_BTN}
                          >
                            <div>
                              <label htmlFor={`tr-report-${tr.id}`} className={ADMIN_LABEL}>متن گزارش (۱۰ تا ۳۰۰۰ نویسه)</label>
                              <textarea id={`tr-report-${tr.id}`} name="reportText" rows={3} minLength={10} maxLength={3000} required className={ADMIN_INPUT} />
                            </div>
                            <div>
                              <label htmlFor={`tr-quality-${tr.id}`} className={ADMIN_LABEL}>کیفیت عملکرد (۱ تا ۵)</label>
                              <select id={`tr-quality-${tr.id}`} name="qualityScore" defaultValue="4" required className={ADMIN_INPUT}>
                                {SCORE_OPTIONS.map((n) => (
                                  <option key={n} value={n}>{fa(n)}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label htmlFor={`tr-supnote-${tr.id}`} className={ADMIN_LABEL}>یادداشت سرپرست (اختیاری، تا ۱۰۰۰ نویسه)</label>
                              <textarea id={`tr-supnote-${tr.id}`} name="supervisorNote" rows={2} maxLength={1000} className={ADMIN_INPUT} />
                            </div>
                          </AdminActionForm>
                        </div>
                      </details>

                      <details className="rounded-xl border border-slate-100 p-3">
                        <summary className="cursor-pointer font-extrabold text-slate-700">بستن دوره و ثبت نتیجه</summary>
                        <div className="mt-3">
                          <AdminActionForm
                            action={finishTrialAction}
                            hidden={{ applicationId: app.id, trialId: tr.id }}
                            submitLabel="ثبت نتیجه و بستن دوره"
                            pendingLabel="در حال ثبت…"
                            confirmText="نتیجه‌ی دوره ثبت و بسته می‌شود. مطمئن هستید؟"
                            buttonClassName={ADMIN_BTN}
                          >
                            <div>
                              <label htmlFor={`tr-outcome-${tr.id}`} className={ADMIN_LABEL}>نتیجه‌ی پایان دوره</label>
                              <select id={`tr-outcome-${tr.id}`} name="outcome" defaultValue="PASS" required className={ADMIN_INPUT}>
                                <option value="PASS">{TRIAL_OUTCOME_LABEL.PASS}</option>
                                <option value="EXTEND">{TRIAL_OUTCOME_LABEL.EXTEND}</option>
                                <option value="END">{TRIAL_OUTCOME_LABEL.END}</option>
                              </select>
                            </div>
                            <div>
                              <label htmlFor={`tr-result-${tr.id}`} className={ADMIN_LABEL}>توضیح نتیجه (۵ تا ۲۰۰۰ نویسه)</label>
                              <textarea id={`tr-result-${tr.id}`} name="resultNote" rows={3} minLength={5} maxLength={2000} required className={ADMIN_INPUT} />
                            </div>
                            <p className="text-[11px] leading-5 text-slate-500">
                              نتیجه‌ی «موفق» وضعیت را به «مذاکره‌ی قرارداد» می‌برد. «نیاز به تمدید» و «پایان بدون ادامه» فقط ثبت می‌شوند و هیچ رد خودکاری انجام نمی‌دهند.
                            </p>
                          </AdminActionForm>
                        </div>
                      </details>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {canCreateTrial && (
          <details className="mt-4 rounded-xl border border-slate-100 p-3" open={app.careerTrialPeriods.length === 0}>
            <summary className="cursor-pointer text-xs font-extrabold text-slate-700">تعریف دوره‌ی آزمایشی جدید</summary>
            <div className="mt-3">
              <AdminActionForm
                action={createTrialAction}
                hidden={{ applicationId: app.id }}
                submitLabel="برنامه‌ریزی دوره‌ی آزمایشی و ثبت دعوت‌نامه"
                pendingLabel="در حال ثبت…"
                buttonClassName={ADMIN_BTN}
              >
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <div>
                    <label htmlFor="trial-days" className={ADMIN_LABEL}>مدت دوره (روز، ۱ تا ۳۰؛ پیش‌فرض سازمان {fa(defaultTrialDays)} روز)</label>
                    <input id="trial-days" name="days" type="number" min={1} max={30} step={1} defaultValue={defaultTrialDays} className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="trial-start" className={ADMIN_LABEL}>تاریخ شروع</label>
                    <JalaliDatePicker id="trial-start" name="startDate" required defaultValue={faDateInput(new Date())} className={ADMIN_INPUT} placeholder="تاریخ شروع (شمسی)" />
                  </div>
                  <div>
                    <label htmlFor="trial-comp" className={ADMIN_LABEL}>جبران خدمات توافق‌شده (تومان، عدد صریح)</label>
                    <input id="trial-comp" name="compensationToman" type="text" inputMode="numeric" required dir="ltr" placeholder="مثلاً 5000000" className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="trial-supervisor" className={ADMIN_LABEL}>نام سرپرست دوره</label>
                    <input id="trial-supervisor" name="supervisorName" type="text" minLength={2} maxLength={100} required className={ADMIN_INPUT} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="trial-duties" className={ADMIN_LABEL}>وظایف و شرح کار دوره (۳ تا ۲۰۰۰ نویسه)</label>
                    <textarea id="trial-duties" name="duties" rows={2} minLength={3} maxLength={2000} required className={ADMIN_INPUT} />
                  </div>
                  <div className="sm:col-span-2 xl:col-span-3">
                    <label htmlFor="trial-terms" className={ADMIN_LABEL}>شرایط توافق‌شده (۲۰ تا ۳۰۰۰ نویسه؛ شامل ساعت‌ها، تعهدات، جبران خدمات و شرایط خاتمه)</label>
                    <textarea id="trial-terms" name="terms" rows={3} minLength={20} maxLength={3000} required className={ADMIN_INPUT} />
                  </div>
                  <label htmlFor="trial-terms-agreed" className="flex items-start gap-2 rounded-xl bg-surface p-3 text-[11px] font-bold leading-6 text-slate-700 sm:col-span-2 xl:col-span-3">
                    <input id="trial-terms-agreed" name="termsAgreed" type="checkbox" value="yes" required className="mt-1" />
                    <span>تأیید می‌کنم متقاضی با شرایط فوق، مدت دوره و جبران خدمات توافق‌شده صریحاً موافقت کرده و رضایت او ثبت شده است.</span>
                  </label>
                </div>
              </AdminActionForm>
            </div>
          </details>
        )}
        {appActive && !canCreateTrial && (
          <p className="mt-3 rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
            برای این درخواست یک دوره‌ی آزمایشی برنامه‌ریزی‌شده یا فعال وجود دارد؛ برای تعریف دوره‌ی جدید ابتدا دوره‌ی فعلی را ببندید.
          </p>
        )}
      </section>
    </div>
  );
}
