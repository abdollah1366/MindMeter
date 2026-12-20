import type { Metadata } from "next";
import Link from "next/link";
import { requireClinician } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { ConnersSubjectForm } from "@/components/conners/ConnersSendForms";
import { SESSION_STATUS_LABEL, SEX_LABEL, faDate, faNum } from "@/lib/conners/ui";
import { connersTimepointLabel } from "@/lib/conners/types";
import { ageYearsAt } from "@/lib/conners/scoring";
import { getTest } from "@/data/tests";

export const metadata: Metadata = { title: "آزمودنی‌های کانرز | پنل متخصص" };
export const dynamic = "force-dynamic";

export default async function PanelConnersPage() {
  const { user } = await requireClinician();
  const subjects = await db.connersSubject.findMany({
    where: { createdById: user.id },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      sessions: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, testSlug: true } },
      _count: { select: { sessions: true, results: true } },
    },
  });

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">ارزیابی کانرز</h1>
        <p className="mt-1 max-w-3xl text-xs leading-6 text-slate-500">
          آزمودنی را بسازید، سپس فرم والدین/معلمان/بزرسالان را به‌صورت لینک امن ارسال کنید. نتیجه فقط پس از تکمیل و با نمره‌گذاری سروری ثبت می‌شود.
        </p>
      </header>

      <ConnersSubjectForm />

      <section className="rounded-3xl border border-slate-200 bg-white p-5" aria-label="فهرست آزمودنی‌ها">
        <h2 className="text-sm font-extrabold text-slate-900">آزمودنی‌های من ({faNum(subjects.length)})</h2>
        {subjects.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">هنوز آزمودنی‌ای ساخته نشده است.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {subjects.map((s) => {
              const latest = s.sessions[0];
              return (
                <li key={s.id} className="rounded-2xl border border-slate-100 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link href={`/panel/conners/${s.id}`} className="text-sm font-extrabold text-brand-700 hover:underline">
                        {s.displayName}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {faNum(ageYearsAt(s.birthDate, new Date()))} سال · {SEX_LABEL[s.sex] ?? s.sex}
                        {s.grade ? ` · ${s.grade}` : ""}
                        {" · "}آخرین به‌روزرسانی: {faDate(s.updatedAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-surface px-2 py-0.5 text-slate-600">{faNum(s._count.sessions)} جلسه</span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">{faNum(s._count.results)} نتیجه</span>
                      {latest && (
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-brand-700">
                          {getTest(latest.testSlug)?.title ?? latest.testSlug}: {SESSION_STATUS_LABEL[latest.status] ?? latest.status}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-[11px] leading-6 text-slate-400">
        پاسخ‌دهندگان می‌توانند والد/سرپرست، معلم یا خود فرد باشند؛ نتیجه هر فرم فقط در پرونده همین آزمودنی و برای افراد مجاز قابل مشاهده است.
      </p>
    </div>
  );
}
