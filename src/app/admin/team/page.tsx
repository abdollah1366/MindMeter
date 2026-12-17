import type { Metadata } from "next";
import { requireAdminModule } from "@/lib/auth/guards";
import Link from "next/link";
import { DeleteTeamMemberForm, TeamMemberForm } from "@/components/team/TeamMemberForm";
import { db } from "@/lib/db";
import { safeImageSrc } from "@/lib/urls";
import { toPersianDigits } from "@/lib/scoring";
import { importDefaultTeam } from "@/server/admin";

export const metadata: Metadata = { title: "تیم و همراهان" };

type Props = { searchParams: Promise<{ edit?: string }> };

export default async function AdminTeam({ searchParams }: Props) {
  await requireAdminModule("team");
  const { edit } = await searchParams;
  const members = await db.teamMember.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  const editing = edit ? members.find((member) => member.id === edit) : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">تیم و همراهان</h1>
          <p className="mt-1 text-sm text-slate-500">
            اعضای بخش «پشتوانه علمی و همراهان توسعه مایندمتر» در صفحه‌ی{" "}
            <Link href="/about" target="_blank" className="text-brand-700 hover:underline">
              درباره‌ما
            </Link>{" "}
            را مدیریت کنید؛ عکس هر نفر را همین‌جا آپلود یا عوض کنید.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
          {toPersianDigits(members.length)} نفر
        </span>
      </div>

      {members.length === 0 && (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-900">
          <p className="font-bold">هنوز عضوی در پایگاه داده نیست.</p>
          <p className="mt-1">
            صفحه‌ی درباره‌ما فعلاً همراهان پیش‌فرض را نشان می‌دهد. برای آپلود عکس از داخل سایت، ابتدا آن‌ها را وارد کنید.
          </p>
          <form action={importDefaultTeam} className="mt-3">
            <button className="rounded-xl bg-amber-900 px-4 py-2 text-xs font-bold text-white hover:bg-amber-950">
              افزودن همراهان پیش‌فرض
            </button>
          </form>
        </div>
      )}

      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_380px]">
        <ul className="space-y-3">
          {members.map((member) => {
            const image = member.image ? safeImageSrc(member.image) : null;
            return (
              <li
                key={member.id}
                className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 sm:flex-row sm:items-center ${
                  editing?.id === member.id ? "border-brand-400 bg-brand-50/40" : "border-slate-200"
                }`}
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-slate-100">
                  {image ? (
                    <img src={image} alt={member.name} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-lg font-black text-slate-300">
                      {member.name.trim()[0] ?? "؟"}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">{member.name}</p>
                  <p className="mt-0.5 text-sm text-brand-700">{member.role}</p>
                  {member.affiliation && <p className="mt-0.5 truncate text-xs text-slate-400">{member.affiliation}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">ترتیب {toPersianDigits(member.order)}</span>
                    {member.founder && <span className="rounded-full bg-sand-100 px-2 py-0.5 text-sand-800">بنیان‌گذار</span>}
                    <span className={`rounded-full px-2 py-0.5 ${member.published ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                      {member.published ? "نمایش داده می‌شود" : "پنهان"}
                    </span>
                    {!member.image && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-600">بدون عکس</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Link
                    href={`/admin/team?edit=${member.id}`}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700"
                  >
                    ویرایش
                  </Link>
                  <DeleteTeamMemberForm id={member.id} name={member.name} />
                </div>
              </li>
            );
          })}
          {members.length === 0 && (
            <li className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              پس از افزودن همراهان پیش‌فرض، اینجا فهرست آن‌ها را می‌بینید.
            </li>
          )}
        </ul>

        <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold">{editing ? "ویرایش عضو تیم" : "عضو جدید"}</h2>
            {editing && (
              <Link href="/admin/team" className="text-xs text-slate-500 hover:text-brand-700">
                انصراف
              </Link>
            )}
          </div>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            ترتیب نمایش در صفحه‌ی درباره‌ما با عدد کوچک‌تر بالاتر است. با تیک «نمایش» می‌توانید عضو را بدون حذف پنهان کنید.
          </p>
          <TeamMemberForm
            key={editing?.id ?? "new"}
            member={
              editing
                ? {
                    id: editing.id,
                    name: editing.name,
                    role: editing.role,
                    affiliation: editing.affiliation,
                    image: editing.image,
                    founder: editing.founder,
                    published: editing.published,
                    order: editing.order,
                  }
                : undefined
            }
          />
        </section>
      </div>
    </>
  );
}
