"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteCategory, saveCategory, type CategoryState } from "@/server/admin";

const input =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

export type CategoryValue = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  order: number;
};

/** فرم ساخت/ویرایش گروه؛ پس از ذخیره، فهرست را بدون رفرش دستی تازه می‌کند. */
export function CategoryForm({ category }: { category?: CategoryValue }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, run, pending] = useActionState<CategoryState, FormData>(saveCategory, {});

  useEffect(() => {
    if (!state.savedAt) return;
    formRef.current?.reset();
    if (category) router.replace("/admin/blog/categories");
    router.refresh();
  }, [state.savedAt, category, router]);

  return (
    <form
      ref={formRef}
      className="mt-4 grid gap-3"
      onSubmit={(event) => {
        // ارسال دستی تا مقادیر فرم در صورت خطا پاک نشوند
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {category && <input type="hidden" name="id" value={category.id} />}
      <label>
        <span className="text-sm text-slate-600">نام گروه *</span>
        <input name="name" required defaultValue={category?.name ?? ""} maxLength={60} placeholder="مثلاً اضطراب و استرس" className={input} />
      </label>
      <label>
        <span className="text-sm text-slate-600">نامک (اختیاری)</span>
        <input name="slug" defaultValue={category?.slug ?? ""} dir="ltr" maxLength={120} placeholder="anxiety" className={input} />
        <span className="mt-1 block text-[11px] text-slate-400">برای آدرس فیلتر بهتر است لاتین باشد؛ خالی بگذارید تا از نام ساخته شود.</span>
      </label>
      <label>
        <span className="text-sm text-slate-600">توضیح کوتاه (اختیاری)</span>
        <textarea name="description" defaultValue={category?.description ?? ""} rows={2} maxLength={300} className={input} />
      </label>
      <label>
        <span className="text-sm text-slate-600">ترتیب نمایش</span>
        <input name="order" type="number" defaultValue={category?.order ?? 0} className={input} />
        <span className="mt-1 block text-[11px] text-slate-400">عدد کوچک‌تر بالاتر نمایش داده می‌شود.</span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={pending}
          className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "در حال ذخیره…" : category ? "ذخیره‌ی تغییرات" : "ساخت گروه"}
        </button>
        {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-600">ذخیره شد.</p>}
      </div>
    </form>
  );
}

/** حذف گروه با تأیید؛ بعد از حذف فهرست تازه می‌شود. */
export function DeleteCategoryForm({ id, message }: { id: string; message: string }) {
  const router = useRouter();
  return (
    <form
      action={async (formData) => {
        await deleteCategory(formData);
        router.refresh();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <ConfirmButton message={message} className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-rose-600 hover:bg-rose-50">
        حذف
      </ConfirmButton>
    </form>
  );
}
