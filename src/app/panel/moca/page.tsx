import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { displayName } from "@/lib/clinicians";
import { ageFrom } from "@/lib/jalali";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { resolveMocaFeatureFlags, clinicalModeMissingRequirements } from "@/lib/moca/feature-flags";
import { createMocaSessionAction } from "@/server/moca-sessions";

export const metadata: Metadata = { title: "موکا در پنل متخصص", robots: { index: false, follow: false } };

const MODE_LABELS: Record<string, string> = {
  SPECIALIST: "اجرا توسط متخصص",
  AI_SUPERVISED: "تحت نظارت هوش مصنوعی",
  RESEARCH_DEMO: "نمایشی/پژوهشی",
};

export default async function PanelMocaPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { ok, error } = await searchParams;
  const user = await getCurrentUser();
  const profile = user ? await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { id: true } }) : null;
  const flags = resolveMocaFeatureFlags();

  const [grants, sessions] = await Promise.all([
    profile
      ? db.accessGrant.findMany({
          where: { clinicianId: profile.id, revokedAt: null },
          include: { patient: { select: { id: true, firstName: true, lastName: true, username: true, birthDate: true } } },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    user
      ? db.mocaSession.findMany({
          where: { specialistId: user.id },
          orderBy: { createdAt: "desc" },
          take: 30,
          include: {
            patient: { select: { firstName: true, lastName: true, username: true } },
            version: { select: { contentVersion: true } },
            finalResult: { select: { adjustedTotalScore: true, rawTotalScore: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">پنل متخصص</p>
        <h1 className="text-2xl font-extrabold">ارزیابی شناختی مونترال (موکا)</h1>
        <p className="mt-1 text-sm text-slate-600">
          غربالگری شناختی چندحوزه‌ای — مجموع ۳۰ نمره. حالت بالینی تا احراز مجوز محتوا و اعتبارسنجی فعال نیست.
        </p>
        {!flags.clinicalModeEnabled && (
          <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm leading-7 text-amber-900">
            حالت بالینی غیرفعال است: {clinicalModeMissingRequirements(flags).join(" ")} جلسات نمایشی/پژوهشی قابل ایجادند.
          </p>
        )}
      </div>

      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">ایجاد جلسه‌ی جدید</h2>
        <form action={createMocaSessionAction} className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            مراجع
            <select name="patientId" required className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3">
              <option value="">انتخاب کنید…</option>
              {grants.map((grant) => (
                <option key={grant.patient.id} value={grant.patient.id}>
                  {displayName(grant.patient)}
                  {grant.patient.birthDate ? ` ـ ${toPersianDigits(ageFrom(grant.patient.birthDate))} ساله` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            شیوه‌ی اجرا
            <select name="administrationMode" defaultValue="RESEARCH_DEMO" className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3">
              <option value="RESEARCH_DEMO">نمایشی/پژوهشی (غیربالینی)</option>
              <option value="SPECIALIST" disabled={!flags.clinicalModeEnabled}>
                اجرای توسط متخصص {flags.clinicalModeEnabled ? "" : "(تا احراز مجوز غیرفعال)"}
              </option>
              <option value="AI_SUPERVISED" disabled={!flags.clinicalModeEnabled}>
                تحت نظارت هوش مصنوعی {flags.clinicalModeEnabled ? "" : "(تا احراز مجوز غیرفعال)"}
              </option>
            </select>
          </label>
          <label className="text-sm">
            سال‌های تحصیلات (اختیاری)
            <input name="educationYears" type="number" min={0} max={40} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3" />
          </label>
          <label className="flex items-center gap-2 self-end pb-1 text-base">
            <input type="checkbox" name="consentGranted" className="h-6 w-6 accent-brand-600" />
            رضایت آگاهانه گرفته شده است
          </label>
          <div className="md:col-span-2">
            <button type="submit" className="min-h-12 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700">
              ایجاد جلسه
            </button>
          </div>
        </form>
        {grants.length === 0 && (
          <p className="mt-2 text-sm text-slate-500">مراجع دارای دسترسی فعال ندارید؛ ابتدا از بخش مراجعان دسترسی بگیرید.</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">جلسه‌های من</h2>
        {sessions.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">هنوز جلسه‌ای ثبت نشده است.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-bold">
                    {[session.patient.firstName, session.patient.lastName].filter(Boolean).join(" ") || session.patient.username || "مراجع"}
                    <span className="mr-2 font-normal text-slate-500">
                      {MODE_LABELS[session.administrationMode] ?? session.administrationMode} ـ {session.version.contentVersion}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatTehran(session.createdAt)} ـ وضعیت: {session.status}
                    {session.finalResult
                      ? ` ـ نهایی: خام ${toPersianDigits(session.finalResult.rawTotalScore)} / تعدیل‌شده ${toPersianDigits(session.finalResult.adjustedTotalScore)}`
                      : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/speech/moca/review?session=${session.id}`} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                    بازبینی
                  </Link>
                  <Link href={`/speech/moca/report/${session.id}`} className="rounded-lg border border-brand-300 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-50">
                    گزارش
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-600">
        <p className="font-extrabold text-slate-800">ابزارهای مرتبط</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href="/speech/moca/monitor" className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50">پایش نمایشی</Link>
          <Link href="/speech/moca/validation" className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50">ابزار اعتبارسنجی</Link>
          <Link href="/moca/longitudinal" className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50">روند طولی مراجعان</Link>
        </div>
      </section>
    </div>
  );
}
