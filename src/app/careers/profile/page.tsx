import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { safeCareersNext } from "@/lib/careers/safety";
import CareerProfileForm, { type CareerProfileInitial } from "@/components/careers/CareerProfileForm";

export const metadata: Metadata = {
  title: "پروفایل همکاری",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ next?: string }> };

function stringList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function firstLanguage(raw: string | null | undefined): { language: string; level: string } {
  if (!raw) return { language: "", level: "" };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object") {
      const first = parsed[0] as { language?: unknown; level?: unknown };
      return {
        language: typeof first.language === "string" ? first.language : "",
        level: typeof first.level === "string" ? first.level : "",
      };
    }
  } catch {
    // بدون زبان
  }
  return { language: "", level: "" };
}

export default async function CareerProfilePage({ searchParams }: Props) {
  const { next = "" } = await searchParams;
  const safeNext = safeCareersNext(next, "");
  const selfPath = `/careers/profile${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(selfPath)}`);
  const profile = await db.careerProfile.findUnique({ where: { userId: user.id } });

  let initial: CareerProfileInitial;
  if (profile) {
    const lang = firstLanguage(profile.languagesJson);
    let otherLanguages = "";
    try {
      const extra = JSON.parse(profile.extraJson || "{}") as { otherLanguages?: unknown };
      otherLanguages = typeof extra.otherLanguages === "string" ? extra.otherLanguages : "";
    } catch {
      otherLanguages = "";
    }
    initial = {
      fullName: profile.fullName,
      email: profile.email ?? "",
      province: profile.province,
      city: profile.city,
      educationLevel: profile.educationLevel,
      fieldOfStudy: profile.fieldOfStudy,
      university: profile.university,
      graduationStatus: profile.graduationStatus,
      workHistory: profile.workHistory,
      researchHistory: profile.researchHistory,
      teachingHistory: profile.teachingHistory,
      primaryLanguage: lang.language,
      primaryLanguageLevel: lang.level,
      otherLanguages,
      skills: stringList(profile.skillsJson).join("، "),
      computerSkills: stringList(profile.computerSkillsJson),
      availabilityHours: profile.availabilityHours,
      cooperationType: profile.cooperationType,
      startDate: profile.startDate ?? "",
      expectedCompensation: profile.expectedCompensation ?? "",
      resumeText: profile.resumeText,
      portfolioUrl: profile.portfolioUrl ?? "",
      websiteUrl: profile.websiteUrl ?? "",
      linkedinUrl: profile.linkedinUrl ?? "",
      referralSource: profile.referralSource ?? "",
    };
  } else {
    initial = {
      fullName: user.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : "",
      email: "",
      province: "",
      city: "",
      educationLevel: "",
      fieldOfStudy: "",
      university: "",
      graduationStatus: "",
      workHistory: "",
      researchHistory: "",
      teachingHistory: "",
      primaryLanguage: "",
      primaryLanguageLevel: "",
      otherLanguages: "",
      skills: "",
      computerSkills: [],
      availabilityHours: "",
      cooperationType: "",
      startDate: "",
      expectedCompensation: "",
      resumeText: "",
      portfolioUrl: "",
      websiteUrl: "",
      linkedinUrl: "",
      referralSource: "",
    };
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <p className="text-xs font-bold text-brand-700">فرصت‌های همکاری مایندمتر</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{profile?.completedAt ? "ویرایش پروفایل همکاری" : "تکمیل پروفایل همکاری"}</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600">
          این پروفایل یک بار برای همه‌ی درخواست‌های همکاری شما استفاده می‌شود و در هر درخواست جدید می‌توانید آن را به‌روز کنید. لطفاً فقط اطلاعات مرتبط با همکاری را
          وارد کنید؛ فیلدهای ستاره‌دار الزامی‌اند.
        </p>
        {safeNext && (
          <p className="mt-2 rounded-xl border border-brand-100 bg-brand-50 p-3 text-xs leading-6 text-brand-900">
            پس از ذخیره‌ی موفق، به‌صورت خودکار به درخواست در حال ثبت شما بازمی‌گردید.
          </p>
        )}
        {!user.phoneVerifiedAt && (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
            شماره موبایل شما هنوز تأیید نشده است. می‌توانید پروفایل را همین حالا تکمیل کنید؛ برای ثبت نهایی درخواست، تأیید شماره موبایل لازم است.
          </p>
        )}
      </header>

      <CareerProfileForm key={profile?.updatedAt?.toISOString() ?? "new"} initial={initial} next={safeNext} hasExistingProfile={Boolean(profile?.completedAt)} />
    </div>
  );
}
