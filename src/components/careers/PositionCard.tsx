import Link from "next/link";
import { isPositionAccepting, parseStringList, positionStatusMeta } from "@/lib/careers/status";
import { toPersianDigits } from "@/lib/scoring";

export type PositionCardData = {
  slug: string;
  title: string;
  icon: string;
  summary: string;
  status: string;
  active: boolean;
  cooperationTypes: string;
  paymentModels: string;
  remotePolicy: string;
  capacity: number | null;
  featured?: boolean;
  category?: { title: string; slug: string } | null;
};

/** کارت موقعیت همکاری؛ همه‌ی داده‌ها از پایگاه داده می‌آید و مدیر آن‌ها را مدیریت می‌کند. */
export default function PositionCard({ p }: { p: PositionCardData }) {
  const meta = positionStatusMeta(p.status);
  const accepting = isPositionAccepting(p);
  const coop = parseStringList(p.cooperationTypes).slice(0, 3);
  const pay = parseStringList(p.paymentModels).slice(0, 2);
  const isBank = p.status === "TALENT_BANK";

  return (
    <article className="flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-5 transition hover:border-brand-200 hover:shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-xl" aria-hidden="true">
          {p.icon || "💼"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.style}`}>{meta.label}</span>
            {p.featured && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">پیشنهاد ویژه</span>}
          </div>
          <h3 className="mt-1.5 text-base font-extrabold leading-7 text-slate-900">{p.title}</h3>
          {p.category && <p className="text-xs text-slate-500">{p.category.title}</p>}
        </div>
      </div>

      <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-600">{p.summary}</p>

      <dl className="mt-3 space-y-1 text-xs leading-6 text-slate-500">
        {coop.length > 0 && (
          <div className="flex gap-1">
            <dt className="shrink-0 font-bold text-slate-600">نوع همکاری:</dt>
            <dd>{coop.join("، ")}</dd>
          </div>
        )}
        {pay.length > 0 && (
          <div className="flex gap-1">
            <dt className="shrink-0 font-bold text-slate-600">مدل پرداخت:</dt>
            <dd>{pay.join("، ")}</dd>
          </div>
        )}
        {p.remotePolicy && (
          <div className="flex gap-1">
            <dt className="shrink-0 font-bold text-slate-600">دورکاری:</dt>
            <dd className="line-clamp-2">{p.remotePolicy}</dd>
          </div>
        )}
        {typeof p.capacity === "number" && p.capacity > 0 && (
          <div className="flex gap-1">
            <dt className="shrink-0 font-bold text-slate-600">ظرفیت:</dt>
            <dd>{toPersianDigits(p.capacity)} نفر</dd>
          </div>
        )}
      </dl>

      {isBank && (
        <p className="mt-2 rounded-xl bg-brand-50 px-3 py-1.5 text-[11px] leading-5 text-brand-800">
          این موقعیت جذب فعال نیست؛ ثبت فقط با رضایت جداگانه برای بانک استعدادها انجام می‌شود.
        </p>
      )}
      {!accepting && meta.label !== "بانک استعدادها" && (
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-1.5 text-[11px] leading-5 text-slate-500">{meta.description}</p>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Link
          href={`/careers/positions/${p.slug}`}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-brand-300 hover:text-brand-700"
        >
          جزئیات موقعیت
        </Link>
        {accepting && (
          <Link
            href={`/careers/apply/${p.slug}`}
            className="rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-700"
          >
            {isBank ? "ثبت در بانک استعدادها" : "ثبت درخواست"}
          </Link>
        )}
      </div>
    </article>
  );
}
