import type { Metadata } from "next";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import ClinicianFiles from "@/components/ClinicianFiles";
import { requireClinician } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { CLINICIAN_KIND, CLINICIAN_STATUS, displayName, clinicianFullName } from "@/lib/clinicians";
import { ageFrom, formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { getTest } from "@/data/tests";

export const metadata: Metadata = { title: "پروفایل من", robots: { index: false } };

const SEX: Record<string, string> = { MALE: "مرد", FEMALE: "زن", OTHER: "سایر" };

export default async function PanelProfilePage() {
  const { user, profile } = await requireClinician();

  const grants = await db.accessGrant.findMany({
    where: { clinicianId: profile.id, revokedAt: null },
    include: {
      patient: {
        include: {
          results: { orderBy: { createdAt: "desc" }, take: 1 },
          _count: { select: { results: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const status = CLINICIAN_STATUS[profile.status];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">پروفایل من</h1>
          <p className="mt-1 text-sm text-slate-500">اطلاعات حرفه‌ای، عکس و دسترسی به پرونده‌های مراجعان.</p>
        </div>
        <Link href={`/clinicians/${profile.id}`} className="text-sm text-brand-700 hover:underline">
          مشاهده‌ی پروفایل عمومی ←
        </Link>
      </div>

      <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar avatarId={profile.avatarId} name={user.firstName} size={76} />
          <div className="min-w-0">
            <p className="text-lg font-extrabold">
              {clinicianFullName(profile, user)}
            </p>
            <p className="mt-0.5 text-sm text-slate-500">
              {CLINICIAN_KIND[profile.kind] ?? profile.kind} · {profile.specialty}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-2.5 py-0.5 ${status?.style ?? "bg-slate-100 text-slate-500"}`}>{status?.label ?? profile.status}</span>
              {profile.city && <span className="text-slate-400">📍 {profile.city}</span>}
              {profile.yearsExperience !== null && <span className="text-slate-400">{toPersianDigits(profile.yearsExperience)} سال سابقه</span>}
              <span className="text-slate-400">عضویت از {formatJalali(profile.createdAt)}</span>
            </div>
          </div>
        </div>
        {profile.bio && <p className="mt-4 whitespace-pre-line text-sm leading-8 text-slate-600">{profile.bio}</p>}
      </section>

      <section className="mt-6" aria-labelledby="patient-records">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="patient-records" className="text-lg font-extrabold">
              دسترسی به پرونده‌های مراجعان
            </h2>
            <p className="mt-1 text-sm leading-7 text-slate-500">
              فقط مراجعانی که خودشان پرونده‌شان را با شما به اشتراک گذاشته‌اند در این فهرست هستند؛ دسترسی هر زمان توسط خودشان قابل لغو است.
            </p>
          </div>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
            {toPersianDigits(grants.length)} مراجع
          </span>
        </div>

        {grants.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm leading-7 text-slate-500">
            هنوز مراجعی پرونده‌اش را با شما به اشتراک نگذاشته است.
            <br />
            مراجعان از صفحه‌ی عمومی پروفایل شما می‌توانند دسترسی بدهند.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-surface text-slate-500">
                <tr>
                  <th className="p-3 text-start">مراجع</th>
                  <th className="p-3 text-start">سن / جنس</th>
                  <th className="p-3 text-start">تعداد تست</th>
                  <th className="p-3 text-start">آخرین تست</th>
                  <th className="p-3 text-start">تاریخ اشتراک</th>
                  <th className="p-3 text-start">پرونده</th>
                </tr>
              </thead>
              <tbody>
                {grants.map(({ patient, createdAt }) => (
                  <tr key={patient.id} className="border-t border-slate-100 hover:bg-brand-50/40">
                    <td className="p-3">
                      <Link href={`/panel/patients/${patient.id}`} className="font-medium text-brand-700 hover:underline">
                        {displayName(patient)}
                      </Link>
                    </td>
                    <td className="p-3 text-slate-600">
                      {patient.birthDate ? toPersianDigits(ageFrom(patient.birthDate)) : "-"} / {patient.sex ? SEX[patient.sex] ?? patient.sex : "-"}
                    </td>
                    <td className="p-3">{toPersianDigits(patient._count.results)}</td>
                    <td className="p-3 text-slate-600">
                      {patient.results[0]
                        ? `${getTest(patient.results[0].testSlug)?.code ?? patient.results[0].testSlug} · ${formatJalali(patient.results[0].createdAt)}`
                        : "-"}
                    </td>
                    <td className="p-3 text-slate-500">{formatJalali(createdAt)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2 text-xs">
                        <Link
                          href={`/panel/patients/${patient.id}`}
                          className="rounded-lg bg-brand-50 px-2.5 py-1.5 font-bold text-brand-700 hover:bg-brand-100"
                        >
                          مشاهده
                        </Link>
                        <Link
                          href={`/panel/tests?patient=${patient.id}`}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700"
                        >
                          اجرای تست
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <h2 className="mt-8 text-lg font-extrabold">عکس پروفایل و مدارک</h2>
      <ClinicianFiles userId={user.id} avatarId={profile.avatarId} firstName={user.firstName} />
    </>
  );
}
