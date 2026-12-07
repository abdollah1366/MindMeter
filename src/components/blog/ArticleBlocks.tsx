import Link from "next/link";
import {
  parseAparat,
  safeImageSrc,
  safeUrl,
  tokenizeInline,
  type BlogBlock,
  type CalloutTone,
  type InlineToken,
} from "@/lib/blog";

function isExternal(href: string) {
  return /^https?:\/\//i.test(href);
}

function Inline({ text }: { text: string }) {
  const tokens: InlineToken[] = tokenizeInline(text);
  return (
    <>
      {tokens.map((token, index) => {
        switch (token.type) {
          case "strong":
            return (
              <strong key={index} className="font-extrabold text-ink">
                {token.value}
              </strong>
            );
          case "em":
            return <em key={index}>{token.value}</em>;
          case "code":
            return (
              <code key={index} dir="ltr" className="mx-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800">
                {token.value}
              </code>
            );
          case "link":
            return isExternal(token.href) ? (
              <a
                key={index}
                href={token.href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-800"
              >
                {token.value}
              </a>
            ) : (
              <Link
                key={index}
                href={token.href}
                className="font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-800"
              >
                {token.value}
              </Link>
            );
          default:
            return <span key={index}>{token.value}</span>;
        }
      })}
    </>
  );
}

const CALLOUT: Record<CalloutTone, { box: string; title: string; icon: string; label: string }> = {
  info: { box: "border-sky-200 bg-sky-50 text-sky-950", title: "text-sky-900", icon: "ℹ️", label: "اطلاعات" },
  tip: { box: "border-emerald-200 bg-emerald-50 text-emerald-950", title: "text-emerald-900", icon: "💡", label: "نکته" },
  warning: { box: "border-amber-200 bg-amber-50 text-amber-950", title: "text-amber-900", icon: "⚠️", label: "هشدار" },
  danger: { box: "border-rose-200 bg-rose-50 text-rose-950", title: "text-rose-900", icon: "⛔", label: "توجه" },
};

function MediaLink({ href, label }: { href: string; label: string }) {
  const safe = safeUrl(href, { relative: true });
  if (!safe) return null;
  return isExternal(safe) ? (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:text-brand-800 hover:underline"
    >
      {label || "مشاهده‌ی لینک"} <span aria-hidden="true">↗</span>
    </a>
  ) : (
    <Link href={safe} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:text-brand-800 hover:underline">
      {label || "مشاهده‌ی لینک"} <span aria-hidden="true">←</span>
    </Link>
  );
}

function ImageBlock({ block }: { block: Extract<BlogBlock, { type: "image" }> }) {
  const src = safeImageSrc(block.src);
  if (!src) return null;
  const link = safeUrl(block.link, { relative: true });

  const image = (
    <img
      src={src}
      alt={block.alt || block.caption || ""}
      loading="lazy"
      decoding="async"
      className="w-full rounded-2xl border border-slate-200 bg-slate-50 object-cover"
    />
  );

  return (
    <figure className={block.width === "wide" ? "sm:-mx-8 lg:-mx-12" : undefined}>
      {link ? (
        isExternal(link) ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="block transition hover:opacity-95">
            {image}
          </a>
        ) : (
          <Link href={link} className="block transition hover:opacity-95">
            {image}
          </Link>
        )
      ) : (
        image
      )}
      {(block.caption || block.alt) && (
        <figcaption className="mt-2 text-center text-xs leading-6 text-slate-500">
          <Inline text={block.caption || block.alt} />
        </figcaption>
      )}
    </figure>
  );
}

function VideoBlock({ block }: { block: Extract<BlogBlock, { type: "video" }> }) {
  const aparat = parseAparat(block.url);
  if (!aparat) return null;

  return (
    <figure>
      <div className="aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
        <iframe
          src={aparat.embedUrl}
          title={block.caption || "ویدیوی آپارات"}
          className="h-full w-full"
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs leading-6 text-slate-500">
        <span>
          <Inline text={block.caption || "ویدیوی آپارات"} />
        </span>
        {block.link ? <MediaLink href={block.link} label={block.linkLabel || "لینک مرتبط"} /> : null}
      </figcaption>
    </figure>
  );
}

/** رندر مشترک محتوای بلوکی؛ هم در صفحه‌ی عمومی و هم در پیش‌نمایش ادمین استفاده می‌شود. */
export default function ArticleBlocks({ blocks }: { blocks: BlogBlock[] }) {
  return (
    <div className="space-y-5 leading-9 text-slate-700">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case "paragraph":
            return (
              <p key={key} className="whitespace-pre-line">
                <Inline text={block.text} />
              </p>
            );
          case "heading":
            return block.level === 3 ? (
              <h3 key={key} id={`block-${index}`} className="scroll-mt-28 pt-2 text-lg font-extrabold text-ink">
                <Inline text={block.text} />
              </h3>
            ) : (
              <h2 key={key} id={`block-${index}`} className="scroll-mt-28 pt-3 text-2xl font-extrabold text-ink">
                <Inline text={block.text} />
              </h2>
            );
          case "list":
            return block.style === "ordered" ? (
              <ol key={key} className="list-inside list-decimal space-y-1.5 ps-2">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <Inline text={item} />
                  </li>
                ))}
              </ol>
            ) : (
              <ul key={key} className="list-inside list-disc space-y-1.5 ps-2">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <Inline text={item} />
                  </li>
                ))}
              </ul>
            );
          case "image":
            return <ImageBlock key={key} block={block} />;
          case "video":
            return <VideoBlock key={key} block={block} />;
          case "quote":
            return (
              <blockquote key={key} className="rounded-2xl border-s-4 border-brand-300 bg-brand-50/60 px-5 py-4">
                <p className="whitespace-pre-line text-lg font-medium leading-9 text-calm-800">
                  <Inline text={block.text} />
                </p>
                {block.source && <footer className="mt-2 text-sm text-slate-500">— {block.source}</footer>}
              </blockquote>
            );
          case "callout": {
            const tone = CALLOUT[block.tone] ?? CALLOUT.tip;
            return (
              <aside key={key} className={`rounded-2xl border p-4 sm:p-5 ${tone.box}`}>
                <p className={`flex items-center gap-2 text-sm font-extrabold ${tone.title}`}>
                  <span aria-hidden="true">{tone.icon}</span>
                  {block.title || tone.label}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm leading-8">
                  <Inline text={block.text} />
                </p>
              </aside>
            );
          }
          case "cta": {
            const href = safeUrl(block.href, { relative: true });
            if (!href) return null;
            return (
              <section key={key} className="rounded-3xl bg-gradient-to-l from-brand-600 to-calm-700 p-6 text-white sm:p-8">
                <p className="text-lg font-extrabold">{block.title}</p>
                {block.text && (
                  <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-8 text-brand-100">
                    <Inline text={block.text} />
                  </p>
                )}
                {isExternal(href) ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-50"
                  >
                    {block.label} ↗
                  </a>
                ) : (
                  <Link
                    href={href}
                    className="mt-4 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-50"
                  >
                    {block.label} ←
                  </Link>
                )}
              </section>
            );
          }
          case "divider":
            return <hr key={key} className="my-2 border-slate-200" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
