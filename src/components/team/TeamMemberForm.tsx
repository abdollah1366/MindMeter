"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmButton from "@/components/ConfirmButton";
import { safeImageSrc } from "@/lib/urls";
import { deleteTeamMember, saveTeamMember, type TeamState } from "@/server/admin";

const input =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const ghost =
  "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-50";

export type TeamMemberValue = {
  id: string;
  name: string;
  role: string;
  affiliation: string | null;
  image: string | null;
  founder: boolean;
  published: boolean;
  order: number;
};

/** فرم ساخت/ویرایش عضو تیم با آپلود تصویر؛ بعد از ذخیره فهرست را تازه می‌کند. */
export function TeamMemberForm({ member }: { member?: TeamMemberValue }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, run, pending] = useActionState<TeamState, FormData>(saveTeamMember, {});
  const [image, setImage] = useState(member?.image ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!state.savedAt) return;
    formRef.current?.reset();
    setImage("");
    if (member) router.replace("/admin/team");
    router.refresh();
  }, [state.savedAt, member, router]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const data = new FormData();
      data.set("file", file);
      const response = await fetch("/api/admin/team/upload", { method: "POST", body: data });
      const payload = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !payload.url) throw new Error(payload.error || "آپلود انجام نشد.");
      setImage(payload.url);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "آپلود انجام نشد.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const preview = safeImageSrc(image);

  return (
    <form
      ref={formRef}
      className="mt-4 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {member && <input type="hidden" name="id" value={member.id} />}
      <input type="hidden" name="image" value={image} />

      <label>
        <span className="text-sm text-slate-600">نام و عنوان *</span>
        <input name="name" required defaultValue={member?.name ?? ""} maxLength={80} placeholder="مثلاً دکتر علی اصغرزاده" className={input} />
      </label>
      <label>
        <span className="text-sm text-slate-600">تخصص / نقش *</span>
        <input name="role" required defaultValue={member?.role ?? ""} maxLength={120} placeholder="روان‌شناسی بالینی" className={input} />
      </label>
      <label>
        <span className="text-sm text-slate-600">وابستگی یا توضیح کوتاه</span>
        <input name="affiliation" defaultValue={member?.affiliation ?? ""} maxLength={160} placeholder="عضو هیئت علمی دانشگاه…" className={input} />
      </label>

      <div>
        <span className="text-sm text-slate-600">تصویر</span>
        <div className="mt-1 flex items-center gap-3">
          {preview ? (
            <img src={preview} alt="پیش‌نمایش تصویر" className="h-16 w-16 rounded-full border border-slate-200 object-cover" />
          ) : (
            <span className="grid h-16 w-16 place-items-center rounded-full bg-slate-100 text-xs text-slate-400">بدون عکس</span>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className={ghost}>
              {uploading ? "در حال آپلود…" : "آپلود عکس"}
            </button>
            {image && (
              <button type="button" onClick={() => setImage("")} className={ghost + " text-rose-600 hover:border-rose-300 hover:text-rose-700"}>
                حذف عکس
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => void upload(event.target.files?.[0])}
          />
        </div>
        <input
          value={image}
          onChange={(event) => setImage(event.target.value)}
          dir="ltr"
          placeholder="یا لینک تصویر: https://… یا /api/files/…"
          className={input}
        />
        <p className="mt-1 text-[11px] leading-5 text-slate-400">JPG، PNG یا WebP تا ۸ مگابایت؛ تصویر مربعی برش می‌خورد.</p>
        {uploadError && <p className="mt-1 text-xs text-rose-600">{uploadError}</p>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="text-sm text-slate-600">ترتیب نمایش</span>
          <input name="order" type="number" defaultValue={member?.order ?? 0} className={input} />
        </label>
        <div className="grid content-center gap-2 pt-5 text-sm text-slate-600">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="founder" defaultChecked={member?.founder ?? false} className="h-4 w-4" />
            بنیان‌گذار (نشان ویژه)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="published" defaultChecked={member?.published ?? true} className="h-4 w-4" />
            نمایش در صفحه‌ی درباره‌ما
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60">
          {pending ? "در حال ذخیره…" : member ? "ذخیره‌ی تغییرات" : "افزودن عضو"}
        </button>
        {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-600">ذخیره شد.</p>}
      </div>
    </form>
  );
}

/** حذف عضو تیم با تأیید و تازه‌سازی فهرست. */
export function DeleteTeamMemberForm({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <form
      action={async (formData) => {
        await deleteTeamMember(formData);
        router.refresh();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <ConfirmButton
        message={`«${name}» از صفحه‌ی درباره‌ما حذف شود؟ تصویر آپلودشده‌ی آن در پوشه‌ی فایل‌ها می‌ماند.`}
        className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-rose-600 hover:bg-rose-50"
      >
        حذف
      </ConfirmButton>
    </form>
  );
}
