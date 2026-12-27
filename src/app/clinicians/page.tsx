import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { CLINICIAN_KIND, clinicianFullName } from "@/lib/clinicians";
import { toPersianDigits } from "@/lib/scoring";
import Avatar from "@/components/Avatar";

export const metadata: Metadata = { title: "متخصصان" };

export default async function CliniciansPage({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const sp = await searchParams;
  const cityFilter = (sp.city ?? "").trim();

  const all = await db.clinicianProfile.findMany({
    where: { status: "APPROVED" },
    include: { user: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "asc" },
  });

  const cityCounts = new Map<string, number>();
  for (const c of all) {
    const city = c.city?.trim();
    if (city) cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
  }
  const cities = [...cityCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fa"));
  const list = cityFilter ? all.filter((c) => c.city?.trim() === cityFilter) : all;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">روانشناسان و پزشکان</h1>
          <p className="mt-2 text-slate-500">متخصصان تأییدشده‌ی مایندمتر. می‌توانید پرونده‌ی تست‌های خود را با آن‌ها به اشتراک بگذارید.</p>
        </div>
        <Link href="/clinician/apply" className="text-sm text-brand-600 hover:underline">
          متخصص هستید؟ عضو شوید ←
        </Link>
      </div>

      {cities.length > 0 && (
        <nav className="mt-5 flex flex-wrap gap-2" aria-label="فیلتر بر اساس شهر">
          <Link
            href="/clinicians"
            className={`rounded-full px-4 py-2 text-xs font-bold ${!cityFilter ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-brand-300"}`}
          >
            همه شهرها ({toPersianDigits(all.length)})
          </Link>
          {cities.map(([city, count]) => (
            <Link
              key={city}
              href={`/clinicians?city=${encodeURIComponent(city)}`}
              className={`rounded-full px-4 py-2 text-xs font-bold ${cityFilter === city ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-brand-300"}`}
            >
              {city} ({toPersianDigits(count)})
            </Link>
          ))}
        </nav>
      )}

      {list.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          {cityFilter ? `متخصص تأییدشده‌ای در «${cityFilter}» ثبت نشده است.` : "به‌زودی متخصصان به این فهرست اضافه می‌شوند."}
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <Link key={c.id} href={`/clinicians/${c.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-brand-400">
              <div className="flex items-center gap-3">
                <Avatar avatarId={c.avatarId} name={c.user.firstName} size={48} />
                <div className="min-w-0">
                  <p className="font-bold">{clinicianFullName(c, c.user)}</p>
                  <p className="text-xs text-slate-500">{CLINICIAN_KIND[c.kind]}</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-slate-600">{c.specialty}</p>
              <p className="mt-2 text-xs text-slate-400">
                {c.city?.trim() ? `📍 ${c.city.trim()}` : "شهر ثبت نشده"}
                {c.yearsExperience ? ` · ${toPersianDigits(c.yearsExperience)} سال سابقه` : ""}
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
