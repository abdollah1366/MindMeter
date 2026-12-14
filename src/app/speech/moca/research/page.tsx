import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import { aggregateWerByGroup, assessResearchDataQuality } from "@/lib/moca/research-analytics";
import {
  adjudicateHumanTranscriptAction,
  createMocaSpeechSampleAction,
  createMocaStudyAction,
  createUsabilityAssessmentAction,
  recordMocaConsentAction,
  registerMocaParticipantAction,
  runSpeechBenchmarkAction,
  setMocaStudyStatusAction,
  submitHumanTranscriptAction,
  upsertDeviceTestAction,
  withdrawMocaConsentAction,
} from "@/server/moca-research";

export const metadata: Metadata = { title: "پژوهش موکا", robots: { index: false, follow: false } };

const inputCls = "mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3";
const primaryBtn = "min-h-12 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700";
const smallBtn = "min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50";

const CONSENT_TYPES: [string, string][] = [
  ["RESEARCH", "مشارکت در پژوهش"],
  ["AUDIO_RECORDING", "ضبط صدا"],
  ["DRAWING_DATA", "داده‌های نقاشی"],
  ["AI_PROCESSING", "پردازش هوش مصنوعی"],
  ["SECONDARY_RESEARCH", "استفاده پژوهشی ثانویه"],
  ["FOLLOWUP", "پیگیری"],
];

export default async function MocaResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/research");
  const isAdmin = user.role === "ADMIN";
  if (!isAdmin) {
    const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (profile?.status !== "APPROVED") notFound();
  }
  if (!resolveMocaFeatureFlags().researchEnabled) notFound();
  const { ok, error } = await searchParams;

  const studyWhere = isAdmin ? {} : { principalInvestigatorId: user.id };
  const [studies, participants, consents, samples, transcripts, runs, usabilityRows, devices, validationRecords] =
    await Promise.all([
      db.mocaResearchStudy.findMany({ where: studyWhere, orderBy: { createdAt: "desc" }, take: 20 }),
      db.mocaResearchParticipant.findMany({
        where: isAdmin ? {} : { study: { principalInvestigatorId: user.id } },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { study: { select: { titleFa: true, status: true } } },
      }),
      db.mocaResearchConsent.findMany({
        where: isAdmin ? {} : { participant: { study: { principalInvestigatorId: user.id } } },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { participant: { select: { pseudonymCode: true } } },
      }),
      db.mocaSpeechSample.findMany({
        where: isAdmin ? {} : { OR: [{ createdById: user.id }, { study: { principalInvestigatorId: user.id } }] },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { transcripts: { orderBy: { createdAt: "desc" }, take: 3 }, runs: { orderBy: { createdAt: "desc" }, take: 2 } },
      }),
      db.mocaHumanTranscript.findMany({
        where: isAdmin ? {} : { raterId: user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.mocaSpeechBenchmarkRun.findMany({
        where: isAdmin ? {} : { sample: { createdById: user.id } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.mocaUsabilityAssessment.findMany({
        where: isAdmin ? {} : { recordedById: user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.mocaDeviceTest.findMany({ orderBy: [{ deviceClass: "asc" }, { browser: "asc" }] }),
      db.mocaValidationRecord.findMany({ where: { observationStatus: "included" }, take: 500 }),
    ]);

  const sampleIds = new Set(samples.map((s) => s.id));
  const adjudicated = await db.mocaHumanTranscript.findMany({
    where: { isAdjudicated: true, sampleId: { in: [...sampleIds] } },
    select: { sampleId: true, text: true },
  });
  const refBySample = new Map(adjudicated.map((t) => [t.sampleId, t.text]));
  const latestRunBySampleModel = new Map<string, (typeof runs)[number]>();
  for (const run of runs) {
    const key = `${run.sampleId}:${run.modelId}`;
    if (!latestRunBySampleModel.has(key)) latestRunBySampleModel.set(key, run);
  }
  const werRows = [...latestRunBySampleModel.values()]
    .filter((r) => refBySample.has(r.sampleId))
    .map((r) => ({
      reference: refBySample.get(r.sampleId) as string,
      hypothesis: r.rawTranscript,
      group: r.modelId,
    }));
  const werSummary = werRows.length ? aggregateWerByGroup(werRows) : null;

  const qualityIssues = assessResearchDataQuality({
    participants: participants.map((p) => ({ id: p.id, pseudonymCode: p.pseudonymCode, studyId: p.studyId, createdAt: p.createdAt })),
    consents: consents.map((c) => ({ participantId: c.participantId, consentType: c.consentType, withdrawnAt: c.withdrawnAt })),
    validationRecords: validationRecords.map((r) => ({
      subjectCode: r.subjectCode,
      paperTotal: r.paperTotal,
      digitalTotal: r.digitalTotal,
      intervalDays: r.intervalDays,
      observationStatus: r.observationStatus,
    })),
  });

  const activeStudies = studies.filter((s) => s.status === "ACTIVE");
  const consentByParticipant = new Map<string, string[]>();
  for (const c of consents) {
    if (!c.withdrawnAt) {
      const list = consentByParticipant.get(c.participantId) ?? [];
      list.push(c.consentType);
      consentByParticipant.set(c.participantId, list);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">زیرساخت مطالعه پایلوت</p>
        <h1 className="text-2xl font-extrabold">مدیریت پژوهش موکا</h1>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          مشارکت پژوهشی فقط در مطالعه‌های ACTIVE با مرجع اخلاق و نسخه پروتکل ثبت‌شده انجام می‌شود. شناسه‌ها
          شبه‌نام‌اند؛ هویت مستقیم در خروجی پژوهشی صادر نمی‌شود. داده‌ای در این صفحه ساختگی نیست — مجموعه خالی
          صریحاً «خالی» نمایش داده می‌شود.
        </p>
      </div>

      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      <section className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">مطالعه‌های فعال</p><p className="text-xl font-extrabold">{toPersianDigits(activeStudies.length)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">شرکت‌کنندگان</p><p className="text-xl font-extrabold">{toPersianDigits(participants.length)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">نمونه‌های گفتار</p><p className="text-xl font-extrabold">{toPersianDigits(samples.length)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">مسائل کیفیت داده</p><p className="text-xl font-extrabold">{toPersianDigits(qualityIssues.length)}</p></div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">مطالعه‌ها</h2>
        {studies.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">هنوز مطالعه‌ای ثبت نشده است.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {studies.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <b>{s.titleFa}</b> ـ {s.status} ـ پروتکل: <span dir="ltr">{s.protocolVersion || "—"}</span>
                  {s.ethicsRef ? <span className="text-slate-500"> ـ اخلاق: {s.ethicsRef}</span> : <span className="font-bold text-rose-600"> ـ بدون مرجع اخلاق</span>}
                  {s.targetSampleSize ? <span className="text-slate-500"> ـ هدف: {toPersianDigits(s.targetSampleSize)}</span> : null}
                </span>
                {s.status !== "ACTIVE" && (
                  <form action={setMocaStudyStatusAction}>
                    <input type="hidden" name="studyId" value={s.id} />
                    <input type="hidden" name="status" value="ACTIVE" />
                    <button type="submit" className={smallBtn}>فعال‌سازی (با اخلاق و پروتکل)</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <form action={createMocaStudyAction} className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="text-sm">عنوان مطالعه<input name="titleFa" required className={inputCls} /></label>
          <label className="text-sm">مرجع اخلاق<input name="ethicsRef" className={inputCls} /></label>
          <label className="text-sm">نسخه پروتکل<input name="protocolVersion" dir="ltr" className={inputCls} placeholder="v1.0" /></label>
          <label className="text-sm">حجم نمونه هدف<input name="targetSampleSize" type="number" min={1} className={inputCls} /></label>
          <label className="text-sm">همکاران (با کاما)<input name="collaborators" className={inputCls} /></label>
          <label className="text-sm">سیاست نگه‌داری داده<input name="retentionPolicy" className={inputCls} /></label>
          <label className="text-sm md:col-span-3">معیارهای ورود<textarea name="inclusionCriteria" rows={2} className={inputCls} /></label>
          <label className="text-sm md:col-span-3">معیارهای خروج<textarea name="exclusionCriteria" rows={2} className={inputCls} /></label>
          <div className="md:col-span-3"><button type="submit" className={primaryBtn}>ثبت مطالعه (پیش‌نویس)</button></div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">شرکت‌کنندگان و رضایت</h2>
        {participants.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">شرکت‌کننده‌ای ثبت نشده است.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {participants.slice(0, 20).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-mono font-bold" dir="ltr">{p.pseudonymCode}</span>
                  <span className="text-slate-500"> ـ {p.study.titleFa} ({p.study.status})</span>
                  {p.age !== null ? <span> ـ {toPersianDigits(p.age)} سال</span> : null}
                  <span className="block text-xs text-slate-500">
                    رضایت‌های فعال: {(consentByParticipant.get(p.id) ?? []).join("، ") || "هیچ‌کدام"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form action={registerMocaParticipantAction} className="mt-4 grid gap-3 md:grid-cols-4">
          <label className="text-sm">مطالعه
            <select name="studyId" required className={inputCls}>
              {studies.map((s) => <option key={s.id} value={s.id}>{s.titleFa}</option>)}
            </select>
          </label>
          <label className="text-sm">سن<input name="age" type="number" min={0} max={120} className={inputCls} /></label>
          <label className="text-sm">سال‌های تحصیل<input name="educationYears" type="number" min={0} max={60} className={inputCls} /></label>
          <label className="text-sm">سطح تحصیلات<input name="educationLevel" className={inputCls} /></label>
          <label className="text-sm">لهجه/گویش<input name="accent" className={inputCls} /></label>
          <label className="text-sm">سواد دیجیتال<input name="digitalLiteracy" className={inputCls} /></label>
          <label className="text-sm">نوع دستگاه<input name="deviceType" className={inputCls} /></label>
          <label className="text-sm">جنسیت (در صورت توجیه پروتکل)<input name="sex" className={inputCls} /></label>
          <div className="flex flex-wrap gap-4 pt-6 text-sm md:col-span-4">
            <label className="flex items-center gap-2"><input type="checkbox" name="hearingLimitation" className="h-5 w-5 accent-brand-600" /> محدودیت شنوایی</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="visualLimitation" className="h-5 w-5 accent-brand-600" /> محدودیت بینایی</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="motorLimitation" className="h-5 w-5 accent-brand-600" /> محدودیت حرکتی</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="speechLimitation" className="h-5 w-5 accent-brand-600" /> محدودیت گفتاری</label>
          </div>
          <label className="text-sm md:col-span-2">شناسنامه کاربر برای نگاشت هویت جدا (نام کاربری، اختیاری)<input name="linkedUsername" dir="ltr" className={inputCls} /></label>
          <label className="text-sm md:col-span-2">سوابق مرتبط بالینی<input name="clinicalHistory" className={inputCls} /></label>
          <div className="md:col-span-4"><button type="submit" className={primaryBtn}>ثبت شرکت‌کننده (کد شبه‌نام خودکار)</button></div>
        </form>

        <form action={recordMocaConsentAction} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-4">
          <label className="text-sm">شرکت‌کننده
            <select name="participantId" required className={inputCls}>
              {participants.map((p) => <option key={p.id} value={p.id}>{p.pseudonymCode}</option>)}
            </select>
          </label>
          <label className="text-sm">نوع رضایت
            <select name="consentType" className={inputCls}>
              {CONSENT_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm">نسخه رضایت<input name="consentVersion" dir="ltr" defaultValue="1.0" className={inputCls} /></label>
          <div className="flex items-end"><button type="submit" className={primaryBtn}>ثبت رضایت</button></div>
        </form>
        {consents.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-slate-600">
            {consents.slice(0, 10).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span>{c.participant.pseudonymCode} ـ {c.consentType} v{c.version} ـ {c.withdrawnAt ? `پس‌گرفته‌شده ${formatTehran(c.withdrawnAt)}` : formatTehran(c.consentedAt)}</span>
                {!c.withdrawnAt && (
                  <form action={withdrawMocaConsentAction}>
                    <input type="hidden" name="consentId" value={c.id} />
                    <button type="submit" className="text-sm font-bold text-rose-700 underline">پس‌گرفتن</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">بنچمارک گفتار انسانی (غیربالینی)</h2>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          رونویسی انسانیِ کور انجام می‌شود: ارزیاب خروجی AI را نمی‌بیند. مرجع تحلیل، رونویسیِ داوری‌شده است.
          {werSummary ? ` WER کلی روی داده موجود: ${werSummary.overall.wer.toFixed(3)} (n=${werSummary.overall.n})` : " هنوز داده داوری‌شده کافی برای WER وجود ندارد — خالی، بدون عدد ساختگی."}
        </p>
        {samples.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">نمونه گفتاری ثبت نشده است (داده انسانی هنوز جمع‌آوری نشده — BLOCKED).</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {samples.map((s) => {
              const ref = s.transcripts.find((t) => t.isAdjudicated);
              return (
                <li key={s.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span><b>{s.category}</b> ـ {s.datasetSplit} ـ {s.promptText || "—"}{s.consentVerified ? "" : " ـ ⚠ رضایت صوت تأیید نشده"}</span>
                    <form action={runSpeechBenchmarkAction}>
                      <input type="hidden" name="sampleId" value={s.id} />
                      <button type="submit" className={smallBtn}>اجرای STT واقعی</button>
                    </form>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    رونویسی انسانی: {s.transcripts.length} نسخه {ref ? "ـ مرجع داوری‌شده موجود است" : "ـ مرجع داوری‌شده ندارد"} ـ اجراهای AI: {s.runs.length}
                  </p>
                  <form action={submitHumanTranscriptAction} className="mt-2 grid gap-2 md:grid-cols-2">
                    <input type="hidden" name="sampleId" value={s.id} />
                    <label className="text-xs font-bold">رونویسی دقیق شما (خروجی AI نمایش داده نمی‌شود)
                      <input name="text" required className={inputCls} />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs">نامفهوم<input name="markUnintelligible" className={inputCls} placeholder="بازه‌ها با کاما" /></label>
                      <label className="text-xs">مکث<input name="markPauses" className={inputCls} /></label>
                      <label className="text-xs">تکرار<input name="markRepetitions" className={inputCls} /></label>
                      <label className="text-xs">نامطمئن<input name="markUncertain" className={inputCls} /></label>
                    </div>
                    <button type="submit" className={smallBtn}>ثبت رونویسی انسانی</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <form action={createMocaSpeechSampleAction} encType="multipart/form-data" className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-4">
          <label className="text-sm">فایل صوتی<input type="file" name="file" required accept=".wav,.mp3,.ogg,.webm,.m4a" className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3 py-2" /></label>
          <label className="text-sm">دسته
            <select name="category" className={inputCls}>
              {["single-word", "short-sentence", "long-sentence", "numbers", "repeated", "hesitation", "slow", "fast", "conversational", "silence", "noise"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-sm">متن تکلیف (غیربالینی)<input name="promptText" className={inputCls} /></label>
          <label className="text-sm">تفکیک داده
            <select name="datasetSplit" className={inputCls}><option value="dev">dev</option><option value="heldout">heldout</option></select>
          </label>
          <label className="text-sm">گروه سنی<input name="ageGroup" className={inputCls} /></label>
          <label className="text-sm">لهجه<input name="accent" className={inputCls} /></label>
          <label className="text-sm">دستگاه ضبط<input name="deviceType" className={inputCls} /></label>
          <label className="text-sm">سرعت گفتار<input name="speechRate" className={inputCls} placeholder="slow/normal/fast" /></label>
          <label className="flex items-center gap-2 pt-6 text-sm md:col-span-2"><input type="checkbox" name="consentVerified" className="h-5 w-5 accent-brand-600" /> رضایت ضبط صوت تأیید شده است</label>
          <div className="md:col-span-4"><button type="submit" className={primaryBtn}>ثبت نمونه گفتار</button></div>
        </form>
        {transcripts.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            <h3 className="font-extrabold text-sm">داوری رونویسی‌ها</h3>
            <ul className="mt-1 space-y-1 text-sm text-slate-600">
              {transcripts.slice(0, 10).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>نمونه {t.sampleId.slice(-6)} ـ ارزیاب نسخه {toPersianDigits(t.version)} {t.isAdjudicated ? "ـ ★ مرجع" : ""}</span>
                  {!t.isAdjudicated && (
                    <form action={adjudicateHumanTranscriptAction}>
                      <input type="hidden" name="transcriptId" value={t.id} />
                      <button type="submit" className="text-sm font-bold text-brand-700 underline">مرجع قرار دادن</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-extrabold">قابلیت استفاده</h2>
          {usabilityRows.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">ارزیابی قابلیت استفاده‌ای ثبت نشده است.</p>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              میانگین SUS: {usabilityRows.filter((u) => u.susScore !== null).length
                ? toPersianDigits(Math.round((usabilityRows.reduce((s2, u) => s2 + (u.susScore ?? 0), 0) / usabilityRows.filter((u) => u.susScore !== null).length) * 10) / 10)
                : "—"} ـ
              تکمیل‌شده: {toPersianDigits(usabilityRows.filter((u) => u.completed).length)} ـ
              رها‌شده: {toPersianDigits(usabilityRows.filter((u) => u.abandoned).length)}
            </p>
          )}
          <form action={createUsabilityAssessmentAction} className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-sm">شرکت‌کننده
              <select name="participantId" className={inputCls}><option value="">—</option>{participants.map((p) => <option key={p.id} value={p.id}>{p.pseudonymCode}</option>)}</select>
            </label>
            <label className="text-sm">SUS (۰ تا ۱۰۰)<input name="susScore" type="number" min={0} max={100} className={inputCls} /></label>
            <label className="text-sm">کمک فنی دریافتی (دفعات)<input name="assistanceCount" type="number" min={0} defaultValue={0} className={inputCls} /></label>
            <label className="text-sm">خطای میکروفون<input name="micFailures" type="number" min={0} defaultValue={0} className={inputCls} /></label>
            <label className="text-sm">خطای پخش صوت<input name="playbackFailures" type="number" min={0} defaultValue={0} className={inputCls} /></label>
            <label className="text-sm">مشکل تعامل نقاشی<input name="drawingProblems" type="number" min={0} defaultValue={0} className={inputCls} /></label>
            <label className="text-sm">رضایت شرکت‌کننده (۱ تا ۵)<input name="participantSatisfaction" type="number" min={1} max={5} className={inputCls} /></label>
            <label className="text-sm">رضایت متخصص (۱ تا ۵)<input name="specialistSatisfaction" type="number" min={1} max={5} className={inputCls} /></label>
            <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="completed" className="h-5 w-5 accent-brand-600" /> تکمیل‌شده</label>
            <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="abandoned" className="h-5 w-5 accent-brand-600" /> رها‌شده</label>
            <div className="sm:col-span-2"><button type="submit" className={primaryBtn}>ثبت قابلیت استفاده</button></div>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-extrabold">رجیستری سازگاری دستگاه</h2>
          {devices.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">هنوز آزمونی ثبت نشده است (همه ترکیب‌ها NOT_TESTED).</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {devices.map((d) => (
                <li key={d.id} className="py-2">
                  <b dir="ltr">{d.deviceClass} · {d.browser}</b>
                  <span className="block text-xs text-slate-500">
                    میکروفون: {d.micStatus} ـ پخش: {d.playbackStatus} ـ لمس: {d.touchStatus} ـ نقاشی: {d.canvasStatus} ـ بازیابی شبکه: {d.networkRecoveryStatus} ـ RTL: {d.rtlStatus}
                    {d.testedAt ? ` ـ ${formatTehran(d.testedAt)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <form action={upsertDeviceTestAction} className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-sm">دستگاه
              <select name="deviceClass" className={inputCls}>
                {["WINDOWS_DESKTOP", "ANDROID_PHONE", "ANDROID_TABLET", "IPHONE", "IPAD"].map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            <label className="text-sm">مرورگر
              <select name="browser" className={inputCls}>
                {["CHROME", "FIREFOX", "EDGE", "SAFARI"].map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            {([["micStatus", "میکروفون"], ["playbackStatus", "پخش صوت"], ["touchStatus", "لمس"], ["canvasStatus", "بوم نقاشی"], ["networkRecoveryStatus", "بازیابی شبکه"], ["rtlStatus", "رندر RTL"]] as const).map(([name, label]) => (
              <label key={name} className="text-sm">{label}
                <select name={name} className={inputCls}>
                  <option value="NOT_TESTED">تست‌نشده</option><option value="PASS">قبول</option><option value="FAIL">مردود</option>
                </select>
              </label>
            ))}
            <label className="text-sm sm:col-span-2">یادداشت<input name="notes" className={inputCls} /></label>
            <div className="sm:col-span-2"><button type="submit" className={primaryBtn}>ثبت نتیجه آزمون دستگاه واقعی</button></div>
          </form>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">کیفیت داده پژوهشی</h2>
        {qualityIssues.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">مسئله‌ای در داده‌های موجود یافت نشد (ممکن است داده کافی برای بررسی نباشد).</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {qualityIssues.slice(0, 20).map((issue, i) => (
              <li key={i} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                <span className="font-mono text-xs" dir="ltr">{issue.code}</span> ـ {issue.detail}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-sm">
          <Link href="/speech/moca/validation" className="font-bold text-brand-700 underline">ابزار اعتبارسنجی و تحلیل توافق (همه شاخص‌ها)</Link>
          {" ـ "}
          <Link href="/api/moca/export?kind=participants&format=csv" className="font-bold text-brand-700 underline">خروجی شرکت‌کنندگان (مدیر)</Link>
        </p>
      </section>
    </div>
  );
}
