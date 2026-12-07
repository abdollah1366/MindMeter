/**
 * تست‌های واحد منطق وبلاگ.
 * فقط توابع خالص (بدون دیتابیس و مرورگر) بررسی می‌شوند تا در CI هم سریع اجرا شوند.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  blocksFromLegacyBody,
  blocksToPlainText,
  categoryFields,
  emptyBlock,
  extractHeadings,
  isValidSlug,
  MAX_CATEGORY_NAME,
  normalizeCategoryName,
  parseAparat,
  parseTags,
  readBlocks,
  readingMinutes,
  readingMinutesFromText,
  safeImageSrc,
  safeUrl,
  sanitizeBlocks,
  slugify,
  tagsToString,
  tokenizeInline,
  wordCountFromText,
  type BlogBlock,
} from "../src/lib/blog";

const root = process.cwd();

function readSource(relative: string) {
  return readFileSync(join(root, relative), "utf8");
}

describe("نامک (slug)", () => {
  it("فاصله و نویسه‌های ناخواسته را پاک می‌کند", () => {
    assert.equal(slugify("  سلام دنیا!  "), "سلام-دنیا");
    assert.equal(slugify("Hello   World"), "hello-world");
    assert.equal(slugify("a__b"), "a-b");
    assert.equal(slugify("---سلام---"), "سلام");
  });

  it("طول نامک را محدود می‌کند", () => {
    assert.ok(slugify("a".repeat(300)).length <= 120);
  });

  it("نامک معتبر را می‌پذیرد و نامعتبر را رد می‌کند", () => {
    assert.equal(isValidSlug("سلام-دنیا"), true);
    assert.equal(isValidSlug("what-is-anxiety"), true);
    assert.equal(isValidSlug("ab"), false);
    assert.equal(isValidSlug("a b"), false);
    assert.equal(isValidSlug("a/b"), false);
  });
});

describe("برچسب‌ها", () => {
  it("برچسب‌ها را با کاما و ویرگول فارسی جدا و تکراری‌ها را حذف می‌کند", () => {
    assert.deepEqual(parseTags("اضطراب, سلامت روان، اضطراب\nخودمراقبتی"), [
      "اضطراب",
      "سلامت روان",
      "خودمراقبتی",
    ]);
  });

  it("حداکثر ۸ برچسب و طول هر برچسب را محدود می‌کند", () => {
    const many = Array.from({ length: 12 }, (_, index) => `برچسب${index}`).join(",");
    assert.equal(parseTags(many).length, 8);
    assert.ok(parseTags("x".repeat(100))[0].length <= 30);
  });

  it("برچسب‌ها را برای ذخیره به رشته تبدیل می‌کند", () => {
    assert.equal(tagsToString(" یکی , دو ، یکی "), "یکی, دو");
  });
});

describe("لینک و آدرس امن", () => {
  it("آدرس‌های http/https و داخلی را می‌پذیرد", () => {
    assert.equal(safeUrl("https://example.com/x"), "https://example.com/x");
    assert.equal(safeUrl("http://example.com"), "http://example.com/");
    assert.equal(safeUrl("/blog/hello"), "/blog/hello");
  });

  it("آدرس‌های خطرناک و پروتکل-نسبی را رد می‌کند", () => {
    assert.equal(safeUrl("javascript:alert(1)"), null);
    assert.equal(safeUrl("data:image/png;base64,AAAA"), null);
    assert.equal(safeUrl("//evil.example.com/x"), null);
    assert.equal(safeUrl("https://localhost/x"), null);
    assert.equal(safeImageSrc("  "), null);
  });

  it("در حالت absoluteOnly مسیر داخلی را رد می‌کند", () => {
    assert.equal(safeUrl("https://example.com/x", { absoluteOnly: true }), "https://example.com/x");
    assert.equal(safeUrl("/blog/hello", { absoluteOnly: true }), null);
  });
});

describe("ویدیوی آپارات", () => {
  it("لینک صفحه، لینک embed و شناسه‌ی خام را می‌شناسد", () => {
    const expected = {
      hash: "p7s0P",
      watchUrl: "https://www.aparat.com/v/p7s0P",
      embedUrl: "https://www.aparat.com/video/video/embed/videohash/p7s0P/vt/frame",
    };
    assert.deepEqual(parseAparat("https://www.aparat.com/v/p7s0P"), expected);
    assert.deepEqual(
      parseAparat("https://www.aparat.com/video/video/embed/videohash/p7s0P/vt/frame"),
      expected,
    );
    assert.deepEqual(parseAparat("https://www.aparat.com/v/p7s0P?share=1"), expected);
    assert.deepEqual(parseAparat("p7s0P"), expected);
  });

  it("دامنه‌ی غیرآپارات و لینک ناقص را رد می‌کند", () => {
    assert.equal(parseAparat("https://example.com/v/p7s0P"), null);
    assert.equal(parseAparat("https://www.aparat.com/v/"), null);
    assert.equal(parseAparat(""), null);
  });
});

describe("اعتبارسنجی و پاک‌سازی بخش‌ها", () => {
  it("بخش‌های معتبر را می‌پذیرد", () => {
    const result = sanitizeBlocks([
      { type: "paragraph", text: "متن" },
      { type: "heading", text: "تیتر", level: 9 },
      { type: "list", items: ["یک", "", "دو"], style: "ordered" },
      {
        type: "image",
        src: "/api/files/abc",
        alt: "تصویر",
        caption: "زیرنویس",
        link: "javascript:alert(1)",
        width: "wide",
      },
      {
        type: "video",
        url: "https://www.aparat.com/v/p7s0P",
        caption: "ویدیو",
        link: "/academy/x",
        linkLabel: "دوره",
      },
      { type: "quote", text: "نقل", source: "منبع" },
      { type: "callout", tone: "unknown", title: "", text: "نکته" },
      { type: "cta", title: "فراخوان", text: "", label: "برو", href: "/tests" },
      { type: "divider" },
    ]);

    assert.ok(!("error" in result));
    if ("error" in result) return;

    assert.equal(result.blocks.length, 9);
    assert.deepEqual(result.blocks[1], { type: "heading", text: "تیتر", level: 2 });
    assert.deepEqual(result.blocks[2], { type: "list", items: ["یک", "دو"], style: "ordered" });
    assert.equal((result.blocks[3] as Extract<BlogBlock, { type: "image" }>).link, "");
    assert.equal(
      (result.blocks[4] as Extract<BlogBlock, { type: "video" }>).url,
      "https://www.aparat.com/v/p7s0P",
    );
    assert.equal((result.blocks[6] as Extract<BlogBlock, { type: "callout" }>).tone, "tip");
  });

  it("بخش‌های کاملاً خالی را بی‌صدا حذف می‌کند", () => {
    const result = sanitizeBlocks([
      { type: "paragraph", text: "  " },
      { type: "divider" },
      { type: "image", src: "", alt: "", caption: "", link: "", width: "normal" },
    ]);
    assert.ok(!("error" in result));
    if ("error" in result) return;
    assert.equal(result.blocks.length, 1);
    assert.equal(result.blocks[0].type, "divider");
  });

  it("تصویر بدون آدرس معتبر و ویدیوی غیرآپارات را رد می‌کند", () => {
    const badImage = sanitizeBlocks([{ type: "image", src: "javascript:alert(1)" }]);
    assert.ok("error" in badImage);

    const badVideo = sanitizeBlocks([{ type: "video", url: "https://example.com/v/x" }]);
    assert.ok("error" in badVideo);
  });

  it("نوع ناشناخته و ورودی غیرآرایه را رد می‌کند", () => {
    assert.ok("error" in sanitizeBlocks([{ type: "unknown" }]));
    assert.ok("error" in sanitizeBlocks("not-array"));
    assert.ok("error" in sanitizeBlocks([]));
  });

  it("سقف تعداد بخش‌ها را رعایت می‌کند", () => {
    const tooMany = Array.from({ length: 201 }, () => ({ type: "paragraph", text: "متن" }));
    assert.ok("error" in sanitizeBlocks(tooMany));
  });

  it("برای هر نوع، بخش خالی می‌سازد", () => {
    for (const type of [
      "paragraph",
      "heading",
      "list",
      "image",
      "video",
      "quote",
      "callout",
      "cta",
      "divider",
    ] as const) {
      assert.equal(emptyBlock(type).type, type);
    }
  });
});

describe("خواندن محتوای ذخیره‌شده", () => {
  it("JSON معتبر را می‌خواند و JSON خراب را نادیده می‌گیرد", () => {
    assert.equal(readBlocks('{"a":1}').length, 0);
    assert.equal(readBlocks("not-json").length, 0);
    assert.equal(readBlocks(null).length, 0);
    assert.equal(
      readBlocks('[{"type":"paragraph","text":"سلام"},{"foo":"bar"}]').length,
      1,
    );
  });
});

describe("تبدیل مقاله‌های قدیمی", () => {
  it("تیتر، فهرست و پاراگراف را از متن ساده می‌سازد", () => {
    const blocks = blocksFromLegacyBody(
      "## عنوان\n\nمتن اول\n\n- یک\n- دو\n\n### زیرتیتر\n\n1. اول\n2. دوم",
    );
    assert.equal(blocks.length, 5);
    assert.deepEqual(blocks[0], { type: "heading", text: "عنوان", level: 2 });
    assert.deepEqual(blocks[1], { type: "paragraph", text: "متن اول" });
    assert.deepEqual(blocks[2], { type: "list", items: ["یک", "دو"], style: "bullet" });
    assert.deepEqual(blocks[3], { type: "heading", text: "زیرتیتر", level: 3 });
    assert.deepEqual(blocks[4], { type: "list", items: ["اول", "دوم"], style: "ordered" });
  });

  it("متن ساده‌ی مقاله و زمان مطالعه را محاسبه می‌کند", () => {
    const blocks: BlogBlock[] = [
      { type: "paragraph", text: Array.from({ length: 400 }, () => "کلمه").join(" ") },
    ];
    assert.equal(wordCountFromText(blocksToPlainText(blocks)), 400);
    assert.equal(readingMinutes(blocks), 2);
    assert.equal(readingMinutesFromText(""), 1);
  });

  it("فهرست تیترها را با شناسه‌ی لنگر برمی‌گرداند", () => {
    const blocks: BlogBlock[] = [
      { type: "paragraph", text: "متن" },
      { type: "heading", text: "اول", level: 2 },
      { type: "heading", text: "دوم", level: 3 },
    ];
    assert.deepEqual(extractHeadings(blocks), [
      { id: "block-1", text: "اول", level: 2 },
      { id: "block-2", text: "دوم", level: 3 },
    ]);
  });
});

describe("نشانه‌گذاری درون‌متنی", () => {
  it("بولد، ایتالیک، کد و لینک را به توکن تبدیل می‌کند", () => {
    const tokens = tokenizeInline("سلام **دنیا** و *ایتالیک* و `کد` [لینک](https://example.com)");
    assert.deepEqual(
      tokens.map((token) => token.type),
      ["text", "strong", "text", "em", "text", "code", "text", "link"],
    );
    assert.equal(tokens[1].type === "strong" && tokens[1].value, "دنیا");
    assert.equal(tokens[7].type === "link" && tokens[7].href, "https://example.com/");
  });

  it("لینک داخلی را می‌پذیرد و لینک خطرناک را متن ساده می‌کند", () => {
    const internal = tokenizeInline("[تست](/tests/anxiety)");
    assert.equal(internal[0].type, "link");
    assert.equal(internal[0].type === "link" && internal[0].href, "/tests/anxiety");

    const unsafe = tokenizeInline("[بد](javascript:alert(1))");
    assert.equal(unsafe[0].type, "text");
    assert.equal(unsafe[0].type === "text" && unsafe[0].value, "[بد](javascript:alert(1))");
  });
});

describe("بررسی سطح کد (جلوگیری از افشا و مسیرهای امن)", () => {
  it("ذخیره‌ی مقاله فقط برای ادمین و با پاک‌سازی محتوا انجام می‌شود", () => {
    const source = readSource("src/server/admin.ts");
    assert.match(source, /export async function saveArticle/);
    assert.match(source, /requireAdmin\(\)/);
    assert.match(source, /sanitizeBlocks/);
    assert.match(source, /safeImageSrc/);
    assert.match(source, /safeUrl/);
  });

  it("آپلود و فهرست تصاویر وبلاگ فقط برای ادمین است", () => {
    const upload = readSource("src/app/api/admin/blog/upload/route.ts");
    const media = readSource("src/app/api/admin/blog/media/route.ts");
    assert.match(upload, /user\.role !== "ADMIN"/);
    assert.match(media, /user\.role !== "ADMIN"/);
    assert.match(upload, /kind: "BLOG_IMAGE"/);
  });

  it("فایل‌های وبلاگ عمومی‌اند اما صدای متقاضی فقط برای ادمین می‌ماند", () => {
    const source = readSource("src/app/api/files/[id]/route.ts");
    assert.match(source, /u\.kind === "APPLICANT_AUDIO"/);
    assert.match(source, /u\.kind !== "AVATAR" && u\.kind !== "BLOG_IMAGE"/);
    assert.match(source, /public, max-age=31536000, immutable/);
  });

  it("صفحه‌ی پیش‌نمایش ادمین ایندکس نمی‌شود", () => {
    const source = readSource("src/app/admin/blog/[id]/preview/page.tsx");
    assert.match(source, /robots:\s*\{\s*index:\s*false/);
    assert.match(source, /ArticleBlocks/);
  });

  it("ادیتور امکان آپلود و انتخاب از کتابخانه و ویدیوی آپارات را دارد", () => {
    const source = readSource("src/components/ArticleEditor.tsx");
    assert.match(source, /\/api\/admin\/blog\/upload/);
    assert.match(source, /\/api\/admin\/blog\/media/);
    assert.match(source, /parseAparat|لینک ویدیوی آپارات/);
    assert.match(source, /emptyBlock/);
  });

  it("صفحه‌ی عمومی مقاله محتوای بلوکی، فهرست مطالب و اشتراک‌گذاری را نشان می‌دهد", () => {
    const source = readSource("src/app/blog/[slug]/page.tsx");
    assert.match(source, /ArticleBlocks/);
    assert.match(source, /extractHeadings/);
    assert.match(source, /ShareButtons/);
    assert.match(source, /BlogViewTracker/);
    assert.match(source, /openGraph/);
  });
});

describe("گروه‌های وبلاگ", () => {
  it("نام گروه را مرتب و محدود می‌کند", () => {
    assert.equal(normalizeCategoryName("  اضطراب   و استرس "), "اضطراب و استرس");
    assert.equal(normalizeCategoryName("x".repeat(100)).length, MAX_CATEGORY_NAME);
    assert.equal(normalizeCategoryName(12), "");
    assert.equal(normalizeCategoryName(null), "");
  });

  it("نامک را از نام می‌سازد یا از ورودی می‌گیرد", () => {
    assert.deepEqual(categoryFields("اضطراب و استرس", ""), {
      name: "اضطراب و استرس",
      slug: "اضطراب-و-استرس",
    });
    assert.deepEqual(categoryFields("سلامت روان", "mental-health"), {
      name: "سلامت روان",
      slug: "mental-health",
    });
    assert.deepEqual(categoryFields("سلامت روان", "   "), {
      name: "سلامت روان",
      slug: "سلامت-روان",
    });
  });

  it("نام کوتاه یا نامک نامعتبر را رد می‌کند", () => {
    assert.ok("error" in categoryFields("ا", ""));
    assert.ok("error" in categoryFields("", ""));
    assert.deepEqual(categoryFields("سلام", "a b"), { name: "سلام", slug: "a-b" });
    assert.ok("error" in categoryFields("سلام", "a/b"));
    assert.ok("error" in categoryFields("سلام", "!!"));
  });

  it("مدل گروه در پایگاه داده با حذف امن تعریف شده است", () => {
    const schema = readSource("prisma/schema.prisma");
    assert.match(schema, /model ArticleCategory/);
    assert.match(
      schema,
      /category\s+ArticleCategory\?\s+@relation\(fields: \[categoryId\], references: \[id\], onDelete: SetNull\)/,
    );
    assert.match(schema, /@@index\(\[categoryId\]\)/);
  });

  it("مدیریت گروه‌ها فقط برای ادمین است", () => {
    const source = readSource("src/server/admin.ts");
    assert.match(source, /export async function saveCategory/);
    assert.match(source, /export async function deleteCategory/);
    assert.match(source, /categoryFields/);

    const page = readSource("src/app/admin/blog/categories/page.tsx");
    assert.match(page, /CategoryForm/);
    assert.match(page, /DeleteCategoryForm/);
    const forms = readSource("src/components/blog/CategoryForms.tsx");
    assert.match(forms, /ConfirmButton/);
    assert.match(forms, /router\.refresh/);
  });

  it("ذخیره‌ی مقاله گروه را اعتبارسنجی می‌کند و کپی مقاله آن را نگه می‌دارد", () => {
    const source = readSource("src/server/admin.ts");
    assert.match(source, /categoryId/);
    assert.match(source, /articleCategory\.findUnique/);
    assert.match(source, /categoryId: source\.categoryId/);
  });

  it("ادیتور و صفحه‌های عمومی گروه مقاله را نشان می‌دهند", () => {
    const editor = readSource("src/components/ArticleEditor.tsx");
    assert.match(editor, /categories/);
    assert.match(editor, /categoryId/);
    assert.match(editor, /گروه مقاله/);

    const list = readSource("src/app/blog/page.tsx");
    assert.match(list, /listPublishedCategories/);
    assert.match(list, /category/);

    const article = readSource("src/app/blog/[slug]/page.tsx");
    assert.match(article, /article\.category/);

    const data = readSource("src/lib/articles.ts");
    assert.match(data, /category: \{ slug: opts\.category \}/);
    assert.match(data, /export async function listPublishedCategories/);
  });
});
