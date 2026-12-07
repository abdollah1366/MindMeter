"use client";

import { useActionState, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import ArticleBlocks from "@/components/blog/ArticleBlocks";
import {
  BLOCK_LABELS,
  blocksFromLegacyBody,
  blocksToPlainText,
  emptyBlock,
  isValidSlug,
  parseTags,
  readBlocks,
  readingMinutesFromText,
  safeImageSrc,
  sanitizeBlocks,
  slugify,
  wordCountFromText,
  type BlogBlock,
  type BlogBlockType,
  type CalloutTone,
} from "@/lib/blog";
import { saveArticle, type ArticleState } from "@/server/admin";

export type ArticleEditorValue = {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  blocks: string;
  status: string;
  relatedTest: string;
  categoryId: string;
  coverImage: string;
  coverAlt: string;
  coverLink: string;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  noIndex: boolean;
  tags: string;
};

type Tab = "content" | "cover" | "seo" | "preview";

type MediaItem = { id: string; name: string; url: string };

const input =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const smallInput =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const card = "rounded-3xl border border-slate-200 bg-white p-5 sm:p-6";
const ghostButton =
  "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-50";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "content", label: "محتوا", icon: "✍️" },
  { id: "cover", label: "تصویر شاخص", icon: "🖼" },
  { id: "seo", label: "سئو و تنظیمات", icon: "🔎" },
  { id: "preview", label: "پیش‌نمایش", icon: "👁" },
];

const ADD_BLOCKS: { type: BlogBlockType; icon: string }[] = [
  { type: "paragraph", icon: "¶" },
  { type: "heading", icon: "H" },
  { type: "list", icon: "•" },
  { type: "image", icon: "🖼" },
  { type: "video", icon: "▶" },
  { type: "quote", icon: "❝" },
  { type: "callout", icon: "💡" },
  { type: "cta", icon: "🔗" },
  { type: "divider", icon: "─" },
];

const TONES: { value: CalloutTone; label: string }[] = [
  { value: "tip", label: "نکته (سبز)" },
  { value: "info", label: "اطلاعات (آبی)" },
  { value: "warning", label: "هشدار (زرد)" },
  { value: "danger", label: "توجه (قرمز)" },
];

function fa(value: number | string) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

/** ورودی تصویر با سه راه: لینک دستی، آپلود فایل و انتخاب از تصاویر قبلی. */
function ImageField({
  value,
  onChange,
  label,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  hint?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [library, setLibrary] = useState<MediaItem[] | null>(null);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = safeImageSrc(value);

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const data = new FormData();
      data.set("file", file);
      const response = await fetch("/api/admin/blog/upload", { method: "POST", body: data });
      const payload = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !payload.url) throw new Error(payload.error || "آپلود انجام نشد.");
      onChange(payload.url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "آپلود انجام نشد.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function toggleLibrary() {
    const next = !libraryOpen;
    setLibraryOpen(next);
    if (!next || library || loadingLibrary) return;
    setLoadingLibrary(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/blog/media");
      const payload = (await response.json().catch(() => ({}))) as { images?: MediaItem[]; error?: string };
      if (!response.ok) throw new Error(payload.error || "فهرست تصاویر دریافت نشد.");
      setLibrary(payload.images ?? []);
    } catch (libraryError) {
      setError(libraryError instanceof Error ? libraryError.message : "فهرست تصاویر دریافت نشد.");
    } finally {
      setLoadingLibrary(false);
    }
  }

  return (
    <div>
      <span className="text-sm text-slate-600">{label}</span>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          dir="ltr"
          placeholder="https://… یا /api/files/…"
          className={`${input} mt-0 flex-1`}
        />
        <div className="flex gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={uploading} className={ghostButton + " px-3 py-2 text-sm"}>
            {uploading ? "در حال آپلود…" : "آپلود عکس"}
          </button>
          <button type="button" onClick={() => void toggleLibrary()} className={ghostButton + " px-3 py-2 text-sm"}>
            {libraryOpen ? "بستن کتابخانه" : "کتابخانه"}
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => void upload(event.target.files?.[0])}
        />
      </div>
      {hint && <p className="mt-1 text-xs leading-6 text-slate-400">{hint}</p>}
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}

      {libraryOpen && (
        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          {loadingLibrary && <p className="text-xs text-slate-500">در حال دریافت تصاویر…</p>}
          {!loadingLibrary && library && library.length === 0 && <p className="text-xs text-slate-500">هنوز تصویری آپلود نشده است.</p>}
          {library && library.length > 0 && (
            <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
              {library.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    onChange(item.url);
                    setLibraryOpen(false);
                  }}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white transition hover:border-brand-400"
                >
                  <img src={item.url} alt={item.name} loading="lazy" className="h-16 w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {preview && (
        <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <img src={preview} alt="پیش‌نمایش تصویر" className="max-h-44 w-full object-contain" />
        </div>
      )}
    </div>
  );
}

function BlockCard({
  block,
  index,
  count,
  onUpdate,
  onMove,
  onDuplicate,
  onDelete,
}: {
  block: BlogBlock;
  index: number;
  count: number;
  onUpdate: (patch: Partial<BlogBlock>) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-calm-700 ring-1 ring-slate-200">
          {fa(index + 1)} · {BLOCK_LABELS[block.type]}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} className={ghostButton} title="انتقال به بالا">
            ↑
          </button>
          <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} className={ghostButton} title="انتقال به پایین">
            ↓
          </button>
          <button type="button" onClick={onDuplicate} className={ghostButton} title="کپی این بخش">
            کپی
          </button>
          <button type="button" onClick={onDelete} className={ghostButton + " text-rose-600 hover:border-rose-300 hover:text-rose-700"} title="حذف این بخش">
            حذف
          </button>
        </div>
      </header>

      {block.type === "paragraph" && (
        <textarea
          value={block.text}
          onChange={(event) => onUpdate({ text: event.target.value })}
          rows={4}
          placeholder="متن پاراگراف…"
          className={`${smallInput} leading-8`}
        />
      )}

      {block.type === "heading" && (
        <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
          <select value={block.level} onChange={(event) => onUpdate({ level: Number(event.target.value) === 3 ? 3 : 2 })} className={smallInput}>
            <option value={2}>تیتر اصلی (H2)</option>
            <option value={3}>زیرتیتر (H3)</option>
          </select>
          <input
            value={block.text}
            onChange={(event) => onUpdate({ text: event.target.value })}
            placeholder="متن تیتر…"
            className={smallInput}
          />
        </div>
      )}

      {block.type === "list" && (
        <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
          <select value={block.style} onChange={(event) => onUpdate({ style: event.target.value === "ordered" ? "ordered" : "bullet" })} className={smallInput}>
            <option value="bullet">نقطه‌ای</option>
            <option value="ordered">شماره‌دار</option>
          </select>
          <textarea
            value={block.items.join("\n")}
            onChange={(event) => onUpdate({ items: event.target.value.split("\n") })}
            rows={4}
            placeholder="هر خط یک آیتم"
            className={`${smallInput} leading-7`}
          />
        </div>
      )}

      {block.type === "image" && (
        <div className="space-y-3">
          <ImageField
            value={block.src}
            onChange={(value) => onUpdate({ src: value })}
            label="تصویر"
            hint="فقط JPG، PNG یا WebP تا ۸ مگابایت. برای سئو، متن جایگزین را هم پر کنید."
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              <span className="text-xs text-slate-500">متن جایگزین (alt)</span>
              <input value={block.alt} onChange={(event) => onUpdate({ alt: event.target.value })} className={smallInput} placeholder="توضیح کوتاه تصویر" />
            </label>
            <label>
              <span className="text-xs text-slate-500">اندازه‌ی نمایش</span>
              <select value={block.width} onChange={(event) => onUpdate({ width: event.target.value === "wide" ? "wide" : "normal" })} className={smallInput}>
                <option value="normal">عرض معمول</option>
                <option value="wide">عریض‌تر</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-500">زیرنویس تصویر (اختیاری)</span>
            <input value={block.caption} onChange={(event) => onUpdate({ caption: event.target.value })} className={smallInput} />
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">لینک روی تصویر (اختیاری)</span>
            <input
              value={block.link}
              onChange={(event) => onUpdate({ link: event.target.value })}
              dir="ltr"
              placeholder="https://… یا /tests/…"
              className={smallInput}
            />
          </label>
        </div>
      )}

      {block.type === "video" && (
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs text-slate-500">لینک ویدیوی آپارات</span>
            <input
              value={block.url}
              onChange={(event) => onUpdate({ url: event.target.value })}
              dir="ltr"
              placeholder="https://www.aparat.com/v/abc123"
              className={smallInput}
            />
            <span className="mt-1 block text-[11px] leading-5 text-slate-400">
              لینک صفحه یا کد embed آپارات را بگذارید؛ شناسه‌ی ویدیو خودکار استخراج می‌شود.
            </span>
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">زیرنویس ویدیو</span>
            <input value={block.caption} onChange={(event) => onUpdate({ caption: event.target.value })} className={smallInput} />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              <span className="text-xs text-slate-500">لینک مرتبط (اختیاری)</span>
              <input
                value={block.link}
                onChange={(event) => onUpdate({ link: event.target.value })}
                dir="ltr"
                placeholder="https://… یا /academy/…"
                className={smallInput}
              />
            </label>
            <label>
              <span className="text-xs text-slate-500">متن لینک</span>
              <input value={block.linkLabel} onChange={(event) => onUpdate({ linkLabel: event.target.value })} className={smallInput} placeholder="مثلاً مشاهده‌ی دوره" />
            </label>
          </div>
        </div>
      )}

      {block.type === "quote" && (
        <div className="space-y-2">
          <textarea
            value={block.text}
            onChange={(event) => onUpdate({ text: event.target.value })}
            rows={3}
            placeholder="متن نقل‌قول…"
            className={`${smallInput} leading-8`}
          />
          <input value={block.source} onChange={(event) => onUpdate({ source: event.target.value })} className={smallInput} placeholder="منبع (اختیاری)" />
        </div>
      )}

      {block.type === "callout" && (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <select value={block.tone} onChange={(event) => onUpdate({ tone: event.target.value as CalloutTone })} className={smallInput}>
              {TONES.map((tone) => (
                <option key={tone.value} value={tone.value}>
                  {tone.label}
                </option>
              ))}
            </select>
            <input value={block.title} onChange={(event) => onUpdate({ title: event.target.value })} className={smallInput} placeholder="عنوان کوتاه (اختیاری)" />
          </div>
          <textarea
            value={block.text}
            onChange={(event) => onUpdate({ text: event.target.value })}
            rows={3}
            placeholder="متن نکته یا هشدار…"
            className={`${smallInput} leading-8`}
          />
        </div>
      )}

      {block.type === "cta" && (
        <div className="space-y-2">
          <input value={block.title} onChange={(event) => onUpdate({ title: event.target.value })} className={smallInput} placeholder="عنوان فراخوان" />
          <textarea
            value={block.text}
            onChange={(event) => onUpdate({ text: event.target.value })}
            rows={2}
            placeholder="توضیح کوتاه (اختیاری)"
            className={`${smallInput} leading-7`}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={block.label} onChange={(event) => onUpdate({ label: event.target.value })} className={smallInput} placeholder="متن دکمه" />
            <input
              value={block.href}
              onChange={(event) => onUpdate({ href: event.target.value })}
              dir="ltr"
              className={smallInput}
              placeholder="https://… یا /tests/…"
            />
          </div>
        </div>
      )}

      {block.type === "divider" && <p className="text-xs text-slate-500">یک خط جداکننده بین بخش‌ها نمایش داده می‌شود.</p>}
    </article>
  );
}

export default function ArticleEditor({
  article,
  tests,
  categories,
}: {
  article: ArticleEditorValue;
  tests: { slug: string; label: string }[];
  categories: { id: string; name: string }[];
}) {
  const [state, formAction, actionPending] = useActionState<ArticleState, FormData>(saveArticle, {});
  const [transitionPending, startTransition] = useTransition();
  const pending = transitionPending || actionPending;

  const initialBlocks = useMemo(() => {
    const stored = readBlocks(article.blocks);
    return stored.length > 0 ? stored : blocksFromLegacyBody(article.body);
  }, [article.blocks, article.body]);

  const [tab, setTab] = useState<Tab>("content");
  const [blocks, setBlocks] = useState<BlogBlock[]>(initialBlocks);
  const [title, setTitle] = useState(article.title);
  const [slug, setSlug] = useState(article.slug);
  const [excerpt, setExcerpt] = useState(article.excerpt);
  const [status, setStatus] = useState(article.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT");
  const [relatedTest, setRelatedTest] = useState(article.relatedTest);
  const [categoryId, setCategoryId] = useState(article.categoryId);
  const [coverImage, setCoverImage] = useState(article.coverImage);
  const [coverAlt, setCoverAlt] = useState(article.coverAlt);
  const [coverLink, setCoverLink] = useState(article.coverLink);
  const [metaTitle, setMetaTitle] = useState(article.metaTitle);
  const [metaDescription, setMetaDescription] = useState(article.metaDescription);
  const [canonicalUrl, setCanonicalUrl] = useState(article.canonicalUrl);
  const [noIndex, setNoIndex] = useState(article.noIndex);
  const [tags, setTags] = useState(article.tags);
  const [clientError, setClientError] = useState<string | null>(null);

  const plainText = useMemo(() => blocksToPlainText(blocks), [blocks]);
  const minutes = readingMinutesFromText(plainText);
  const words = wordCountFromText(plainText);
  const tagList = parseTags(tags);
  const images = blocks.filter((block): block is Extract<BlogBlock, { type: "image" }> => block.type === "image");
  const imagesWithoutAlt = images.filter((block) => block.src && !block.alt.trim()).length;

  function updateBlock(index: number, patch: Partial<BlogBlock>) {
    setBlocks((current) =>
      current.map((block, blockIndex) => (blockIndex === index ? ({ ...block, ...patch } as BlogBlock) : block)),
    );
  }

  function addBlock(type: BlogBlockType) {
    setBlocks((current) => [...current, emptyBlock(type)]);
    setTab("content");
  }

  function moveBlock(index: number, delta: -1 | 1) {
    setBlocks((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function duplicateBlock(index: number) {
    setBlocks((current) => {
      const copy = JSON.parse(JSON.stringify(current[index])) as BlogBlock;
      const next = [...current];
      next.splice(index + 1, 0, copy);
      return next;
    });
  }

  function deleteBlock(index: number) {
    setBlocks((current) => current.filter((_, blockIndex) => blockIndex !== index));
  }

  function buildFormData(): FormData {
    const data = new FormData();
    if (article.id) data.set("id", article.id);
    data.set("title", title);
    data.set("slug", slug);
    data.set("excerpt", excerpt);
    data.set("blocks", JSON.stringify(blocks));
    data.set("status", status);
    data.set("relatedTest", relatedTest);
    data.set("categoryId", categoryId);
    data.set("coverImage", coverImage);
    data.set("coverAlt", coverAlt);
    data.set("coverLink", coverLink);
    data.set("metaTitle", metaTitle);
    data.set("metaDescription", metaDescription);
    data.set("canonicalUrl", canonicalUrl);
    data.set("noIndex", noIndex ? "on" : "");
    data.set("tags", tags);
    return data;
  }

  function validate(): string | null {
    if (title.trim().length < 3) return "عنوان مقاله را کامل وارد کنید.";
    if (!isValidSlug(slugify(slug))) return "نامک معتبر نیست؛ فقط حروف، عدد و خط تیره (حداقل ۳ نویسه).";
    if (excerpt.trim().length < 10) return "خلاصه‌ی مقاله را بنویسید (حداقل ۱۰ نویسه).";
    const result = sanitizeBlocks(blocks);
    if ("error" in result) return result.error;
    return null;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const error = validate();
    if (error) {
      setClientError(error);
      return;
    }
    setClientError(null);
    const data = buildFormData();
    startTransition(() => formAction(data));
  }

  const message = clientError || state.error;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === item.id ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-brand-50 hover:text-brand-700"
            }`}
          >
            <span aria-hidden="true" className="me-1">
              {item.icon}
            </span>
            {item.label}
          </button>
        ))}
      </div>

      {tab === "content" && (
        <>
          <section className={card}>
            <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
              <label>
                <span className="text-sm text-slate-600">عنوان مقاله *</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={200}
                  placeholder="مثلاً: اضطراب چیست و چگونه آن را مدیریت کنیم؟"
                  className={input}
                />
              </label>
              <label>
                <span className="text-sm text-slate-600">نامک (آدرس) *</span>
                <div className="mt-1 flex gap-2">
                  <input
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    dir="ltr"
                    maxLength={120}
                    placeholder="what-is-anxiety"
                    className={`${input} mt-0`}
                  />
                  <button type="button" onClick={() => setSlug(slugify(title))} className={ghostButton + " shrink-0 px-3"}>
                    از عنوان
                  </button>
                </div>
                <span className="mt-1 block text-[11px] text-slate-400" dir="ltr">
                  /blog/{slug || "…"}
                </span>
              </label>
            </div>

            <label className="mt-4 block">
              <span className="flex items-center justify-between text-sm text-slate-600">
                <span>خلاصه‌ی مقاله *</span>
                <span className={`text-xs ${excerpt.length > 160 ? "text-rose-600" : "text-slate-400"}`}>{fa(excerpt.length)} / ۱۶۰</span>
              </span>
              <textarea
                value={excerpt}
                onChange={(event) => setExcerpt(event.target.value)}
                rows={2}
                maxLength={300}
                placeholder="توضیح کوتاه برای کارت مقاله در فهرست و توضیح متای گوگل…"
                className={input}
              />
            </label>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label>
                <span className="text-sm text-slate-600">گروه مقاله</span>
                <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={input}>
                  <option value="">بدون گروه</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                {categories.length === 0 && (
                  <span className="mt-1 block text-[11px] text-slate-400">هنوز گروهی ساخته نشده؛ از «مدیریت ← وبلاگ ← گروه‌ها» بسازید.</span>
                )}
              </label>
              <label>
                <span className="text-sm text-slate-600">تست مرتبط</span>
                <select value={relatedTest} onChange={(event) => setRelatedTest(event.target.value)} className={input}>
                  <option value="">بدون تست مرتبط</option>
                  {tests.map((test) => (
                    <option key={test.slug} value={test.slug}>
                      {test.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-6 text-slate-500">
                <p>
                  {fa(minutes)} دقیقه مطالعه · {fa(words)} کلمه
                </p>
                <p>متن مقاله به‌صورت بخش‌بخش ذخیره می‌شود و در صورت نیاز بعداً قابل ویرایش است.</p>
              </div>
            </div>
          </section>

          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">بخش‌های مقاله</h2>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  برای بولد از <code dir="ltr">**متن**</code>، ایتالیک از <code dir="ltr">*متن*</code>، کد از{" "}
                  <code dir="ltr">`متن`</code> و لینک از <code dir="ltr">[متن](آدرس)</code> استفاده کنید.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">{fa(blocks.length)} بخش</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {ADD_BLOCKS.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => addBlock(item.type)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                >
                  <span aria-hidden="true" className="me-1">
                    {item.icon}
                  </span>
                  {BLOCK_LABELS[item.type]}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              {blocks.length === 0 && (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  هنوز بخشی اضافه نشده است. با دکمه‌های بالا شروع کنید.
                </p>
              )}
              {blocks.map((block, index) => (
                <BlockCard
                  key={`${block.type}-${index}`}
                  block={block}
                  index={index}
                  count={blocks.length}
                  onUpdate={(patch) => updateBlock(index, patch)}
                  onMove={(delta) => moveBlock(index, delta)}
                  onDuplicate={() => duplicateBlock(index)}
                  onDelete={() => deleteBlock(index)}
                />
              ))}
            </div>
          </section>
        </>
      )}

      {tab === "cover" && (
        <section className={card}>
          <h2 className="text-lg font-extrabold">تصویر شاخص مقاله</h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            این تصویر در فهرست مقالات، بالای صفحه و در اشتراک‌گذاری شبکه‌های اجتماعی نمایش داده می‌شود. اندازه‌ی پیشنهادی ۱۲۰۰×۶۳۰ پیکسل است.
          </p>
          <div className="mt-4 space-y-4">
            <ImageField
              value={coverImage}
              onChange={setCoverImage}
              label="تصویر شاخص"
              hint="می‌توانید عکس را آپلود کنید، از تصاویر قبلی انتخاب کنید یا لینک تصویر بگذارید."
            />
            <label className="block">
              <span className="text-sm text-slate-600">متن جایگزین تصویر (برای سئو و دسترس‌پذیری)</span>
              <input value={coverAlt} onChange={(event) => setCoverAlt(event.target.value)} className={input} maxLength={300} />
            </label>
            <label className="block">
              <span className="text-sm text-slate-600">لینک روی تصویر شاخص (اختیاری)</span>
              <input
                value={coverLink}
                onChange={(event) => setCoverLink(event.target.value)}
                dir="ltr"
                placeholder="https://… یا /tests/…"
                className={input}
              />
            </label>
          </div>
          {safeImageSrc(coverImage) && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <img src={safeImageSrc(coverImage) ?? ""} alt={coverAlt || "پیش‌نمایش تصویر شاخص"} className="max-h-72 w-full object-cover" />
            </div>
          )}
        </section>
      )}

      {tab === "seo" && (
        <section className={card}>
          <h2 className="text-lg font-extrabold">سئو و تنظیمات</h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            اگر این فیلدها خالی بمانند، عنوان و خلاصه‌ی مقاله استفاده می‌شود. پرکردن آن‌ها به دیده‌شدن در گوگل کمک می‌کند.
          </p>

          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="flex items-center justify-between text-sm text-slate-600">
                <span>عنوان سئو</span>
                <span className={`text-xs ${metaTitle.length > 70 ? "text-rose-600" : "text-slate-400"}`}>{fa(metaTitle.length)} / ۷۰</span>
              </span>
              <input value={metaTitle} onChange={(event) => setMetaTitle(event.target.value)} maxLength={90} className={input} />
            </label>

            <label className="block">
              <span className="flex items-center justify-between text-sm text-slate-600">
                <span>توضیح متای سئو</span>
                <span className={`text-xs ${metaDescription.length > 160 ? "text-rose-600" : "text-slate-400"}`}>
                  {fa(metaDescription.length)} / ۱۶۰
                </span>
              </span>
              <textarea
                value={metaDescription}
                onChange={(event) => setMetaDescription(event.target.value)}
                rows={3}
                maxLength={220}
                className={input}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className="text-sm text-slate-600">برچسب‌ها</span>
                <input
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                  placeholder="اضطراب، سلامت روان، خودمراقبتی"
                  className={input}
                />
                <span className="mt-1 block text-[11px] text-slate-400">با کاما جدا کنید؛ حداکثر ۸ برچسب.</span>
              </label>
              <label>
                <span className="text-sm text-slate-600">آدرس canonical (اختیاری)</span>
                <input
                  value={canonicalUrl}
                  onChange={(event) => setCanonicalUrl(event.target.value)}
                  dir="ltr"
                  placeholder="https://www.mindmetr.ir/blog/…"
                  className={input}
                />
                <span className="mt-1 block text-[11px] text-slate-400">اگر این مقاله جای دیگری هم منتشر شده، آدرس اصلی را بگذارید.</span>
              </label>
            </div>

            {tagList.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tagList.map((tag) => (
                  <span key={tag} className="rounded-full bg-brand-50 px-2.5 py-1 text-xs text-brand-700">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-6 text-slate-600">
              <input type="checkbox" checked={noIndex} onChange={(event) => setNoIndex(event.target.checked)} className="mt-1 h-4 w-4" />
              <span>این مقاله در موتورهای جستجو ایندکس نشود (noindex). برای محتوای موقت یا خصوصی مناسب است.</span>
            </label>

            <ul className="grid gap-2 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-2">
              {[
                { ok: title.trim().length >= 10, label: "عنوان مقاله حداقل ۱۰ نویسه" },
                { ok: excerpt.trim().length >= 50 && excerpt.trim().length <= 160, label: "خلاصه بین ۵۰ تا ۱۶۰ نویسه" },
                { ok: Boolean(coverImage.trim()), label: "تصویر شاخص انتخاب شده" },
                { ok: imagesWithoutAlt === 0, label: imagesWithoutAlt ? `${fa(imagesWithoutAlt)} تصویر بدون متن جایگزین` : "همه‌ی تصاویر متن جایگزین دارند" },
                { ok: tagList.length > 0, label: "حداقل یک برچسب" },
                { ok: metaDescription.trim().length > 0, label: "توضیح متای اختصاصی" },
              ].map((check) => (
                <li key={check.label} className={check.ok ? "text-emerald-700" : "text-slate-500"}>
                  <span aria-hidden="true" className="me-1">
                    {check.ok ? "✓" : "○"}
                  </span>
                  {check.label}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {tab === "preview" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
          <p className="mb-5 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
            این پیش‌نمایش از محتوای فعلی فرم ساخته شده است؛ تا وقتی ذخیره نکنید در سایت منتشر نمی‌شود.
          </p>
          <article className="mx-auto max-w-3xl">
            {safeImageSrc(coverImage) && (
              <img
                src={safeImageSrc(coverImage) ?? ""}
                alt={coverAlt || title}
                className="mb-6 max-h-80 w-full rounded-2xl border border-slate-200 object-cover"
              />
            )}
            {tagList.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {tagList.map((tag) => (
                  <span key={tag} className="rounded-full bg-brand-50 px-2.5 py-1 text-xs text-brand-700">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
            <h1 className="text-3xl font-extrabold leading-relaxed">{title || "بدون عنوان"}</h1>
            <p className="mt-2 text-xs text-slate-400">
              {fa(minutes)} دقیقه مطالعه · {fa(words)} کلمه
            </p>
            {excerpt && <p className="mt-4 whitespace-pre-line text-lg leading-8 text-slate-600">{excerpt}</p>}
            <div className="mt-8">
              <ArticleBlocks blocks={blocks} />
            </div>
          </article>
        </section>
      )}

      <div className="sticky bottom-3 z-10 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        {message && (
          <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-700" role="alert">
            {message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className={`rounded-full px-2.5 py-0.5 ${status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
              {status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"}
            </span>
            <span>
              {fa(minutes)} دقیقه مطالعه · {fa(words)} کلمه
            </span>
            {article.id && (
              <Link href={`/admin/blog/${article.id}/preview`} className="text-brand-700 hover:underline">
                پیش‌نمایش تمام‌صفحه
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2">
            <select value={status} onChange={(event) => setStatus(event.target.value === "PUBLISHED" ? "PUBLISHED" : "DRAFT")} className={smallInput + " w-auto"}>
              <option value="DRAFT">ذخیره به‌عنوان پیش‌نویس</option>
              <option value="PUBLISHED">انتشار</option>
            </select>
            <button
              disabled={pending}
              className="rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60"
            >
              {pending ? "در حال ذخیره…" : article.id ? "ذخیره تغییرات" : "ثبت مقاله"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
