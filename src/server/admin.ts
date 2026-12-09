"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin, ROLES } from "@/lib/auth/guards";
import { getTest } from "@/data/tests";
import { audit } from "@/lib/audit";
import { notifyLater } from "@/lib/notify";
import { blocksToPlainText, categoryFields, isValidSlug, MAX_CATEGORIES, safeImageSrc, safeUrl, sanitizeBlocks, slugify, tagsToString } from "@/lib/blog";
import { MAX_TEAM_MEMBERS, teamMemberFields } from "@/lib/team";
import { aboutPeople } from "@/data/about-people";
import { ensureTrial } from "@/lib/subscriptions";

export async function setUserRole(form: FormData) {
  const admin = await requireAdmin();
  const userId = String(form.get("userId"));
  const role = String(form.get("role"));
  if (!(role in ROLES) || userId === admin.id) return; // ادمین نقش خودش را تغییر نمی‌دهد
  const before = await db.user.update({ where: { id: userId }, data: { role } });
  await audit(admin.id, "role.change", { targetType: "User", targetId: userId, meta: { role, phoneTail: before.phone?.slice(-4) ?? "" } });
  revalidatePath("/admin/users");
}

export async function reviewClinician(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const decision = String(form.get("decision"));
  const note = String(form.get("note") ?? "").trim() || null;
  if (!["APPROVED", "REJECTED", "PENDING"].includes(decision)) return;

  const profile = await db.clinicianProfile.update({ where: { id }, data: { status: decision, reviewNote: note } });
  // متخصص تأییدشده به‌صورت خودکار دوره‌ی آزمایشی رایگان می‌گیرد.
  if (decision === "APPROVED") await ensureTrial(profile.id);
  // نقش کاربر با وضعیت تأیید هماهنگ می‌شود (ادمین‌ها نقششان حفظ می‌شود)
  const user = await db.user.findUnique({ where: { id: profile.userId } });
  if (user && user.role !== "ADMIN") {
    await db.user.update({
      where: { id: user.id },
      data: { role: decision === "APPROVED" ? profile.kind : "PATIENT" },
    });
  }
  await audit(admin.id, "clinician.review", { targetType: "ClinicianProfile", targetId: id, meta: { decision } });
  if (decision !== "PENDING") {
    notifyLater(profile.userId, {
      title: decision === "APPROVED" ? "حساب متخصص شما تأیید شد" : "درخواست عضویت متخصص تأیید نشد",
      body: decision === "APPROVED" ? "اکنون می‌توانید برنامه‌ی کاری و تعرفه‌ی خود را در پنل متخصص تنظیم کنید." : note ?? "برای اطلاعات بیشتر با پشتیبانی تماس بگیرید.",
      url: decision === "APPROVED" ? "/panel/schedule" : "/clinician/apply",
      sms: true,
    });
  }
  revalidatePath("/admin/clinicians");
  revalidatePath("/clinicians");
}

export type ArticleState = { error?: string };

export async function saveArticle(_: ArticleState, form: FormData): Promise<ArticleState> {
  const admin = await requireAdmin();
  const str = (k: string) => String(form.get(k) ?? "").trim();
  const id = str("id");
  const title = str("title");
  const slug = slugify(str("slug"));
  const excerpt = str("excerpt");
  const status = str("status") === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
  const relatedTest = str("relatedTest") || null;
  const categoryId = str("categoryId") || null;

  let rawBlocks: unknown = [];
  try {
    rawBlocks = JSON.parse(str("blocks") || "[]");
  } catch {
    return { error: "ساختار محتوای مقاله معتبر نیست." };
  }
  const sanitized = sanitizeBlocks(rawBlocks);
  if ("error" in sanitized) return { error: sanitized.error };
  const blocks = sanitized.blocks;
  const body = blocksToPlainText(blocks);
  const hasMedia = blocks.some((block) => block.type === "image" || block.type === "video" || block.type === "divider");

  const coverImageRaw = str("coverImage");
  const coverImage = coverImageRaw ? safeImageSrc(coverImageRaw) : null;
  if (coverImageRaw && !coverImage) return { error: "آدرس تصویر شاخص معتبر نیست." };
  const coverLinkRaw = str("coverLink");
  const coverLink = coverLinkRaw ? safeUrl(coverLinkRaw, { relative: true }) : null;
  if (coverLinkRaw && !coverLink) return { error: "لینک روی تصویر شاخص معتبر نیست." };
  const canonicalRaw = str("canonicalUrl");
  const canonicalUrl = canonicalRaw ? safeUrl(canonicalRaw, { absoluteOnly: true }) : null;
  if (canonicalRaw && !canonicalUrl) return { error: "آدرس canonical باید یک لینک کامل http/https باشد." };

  const coverAlt = str("coverAlt").slice(0, 300);
  const metaTitle = str("metaTitle").slice(0, 90);
  const metaDescription = str("metaDescription").slice(0, 220);
  const noIndex = str("noIndex") === "on";
  const tags = tagsToString(str("tags"));

  if (title.length < 3) return { error: "عنوان کوتاه است." };
  if (!isValidSlug(slug)) return { error: "نامک (slug) فقط می‌تواند حروف، عدد و خط تیره داشته باشد." };
  if (excerpt.length < 10) return { error: "خلاصه را وارد کنید." };
  if (body.length < 20 && !hasMedia) return { error: "متن مقاله کوتاه است." };
  if (relatedTest && !getTest(relatedTest)) return { error: "تست مرتبط معتبر نیست." };
  if (categoryId && !(await db.articleCategory.findUnique({ where: { id: categoryId }, select: { id: true } }))) {
    return { error: "گروه انتخاب‌شده معتبر نیست." };
  }

  const clash = await db.article.findFirst({ where: { slug, NOT: id ? { id } : undefined } });
  if (clash) return { error: "این نامک قبلاً استفاده شده است." };

  const existing = id ? await db.article.findUnique({ where: { id } }) : null;
  const publishedAt = status === "PUBLISHED" ? existing?.publishedAt ?? new Date() : existing?.publishedAt ?? null;
  const data = {
    title,
    slug,
    excerpt,
    body,
    blocks: JSON.stringify(blocks),
    coverImage,
    coverAlt,
    coverLink,
    metaTitle,
    metaDescription,
    canonicalUrl,
    noIndex,
    tags,
    status,
    relatedTest,
    categoryId,
    publishedAt,
  };

  if (existing) await db.article.update({ where: { id }, data });
  else await db.article.create({ data: { ...data, authorId: admin.id } });

  if (existing && existing.slug !== slug) revalidatePath(`/blog/${existing.slug}`);
  revalidatePath("/blog");
  revalidatePath(`/blog/${slug}`);
  revalidatePath("/");
  revalidatePath("/admin/blog");
  redirect("/admin/blog");
}

export async function duplicateArticle(form: FormData) {
  const admin = await requireAdmin();
  const source = await db.article.findUnique({ where: { id: String(form.get("id")) } });
  if (!source) return;

  const base = `${source.slug}-copy`.slice(0, 110);
  let slug = base;
  for (let attempt = 2; attempt <= 50; attempt++) {
    const clash = await db.article.findUnique({ where: { slug }, select: { id: true } });
    if (!clash) break;
    slug = `${base}-${attempt}`;
  }

  const copy = await db.article.create({
    data: {
      title: `${source.title} (کپی)`,
      slug,
      excerpt: source.excerpt,
      body: source.body,
      blocks: source.blocks,
      coverImage: source.coverImage,
      coverAlt: source.coverAlt,
      coverLink: source.coverLink,
      metaTitle: source.metaTitle,
      metaDescription: source.metaDescription,
      canonicalUrl: source.canonicalUrl,
      noIndex: source.noIndex,
      tags: source.tags,
      relatedTest: source.relatedTest,
      categoryId: source.categoryId,
      status: "DRAFT",
      authorId: admin.id,
    },
    select: { id: true, slug: true },
  });

  await audit(admin.id, "blog.article.duplicate", {
    targetType: "Article",
    targetId: copy.id,
    meta: { from: source.id, slug: copy.slug },
  });
  revalidatePath("/admin/blog");
  redirect(`/admin/blog/${copy.id}`);
}

export async function deleteArticle(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const article = await db.article.findUnique({ where: { id }, select: { slug: true } });
  await db.article.delete({ where: { id } });
  if (article) {
    await audit(admin.id, "blog.article.delete", { targetType: "Article", targetId: id, meta: { slug: article.slug } });
    revalidatePath(`/blog/${article.slug}`);
  }
  revalidatePath("/blog");
  revalidatePath("/");
  revalidatePath("/admin/blog");
  redirect("/admin/blog");
}

export type CategoryState = { error?: string; ok?: boolean; savedAt?: number };

/** ساخت یا ویرایش گروه مقالات؛ ادمین کامل مدیریت می‌کند. */
export async function saveCategory(_: CategoryState, form: FormData): Promise<CategoryState> {
  const admin = await requireAdmin();
  const id = String(form.get("id") ?? "").trim();
  const fields = categoryFields(form.get("name"), form.get("slug"));
  if ("error" in fields) return { error: fields.error };

  const description =
    String(form.get("description") ?? "").trim().slice(0, 300) || null;
  const rawOrder = Number(form.get("order") ?? 0);
  const order = Number.isFinite(rawOrder) ? Math.trunc(rawOrder) : 0;

  const clash = await db.articleCategory.findFirst({
    where: { slug: fields.slug, NOT: id ? { id } : undefined },
    select: { id: true },
  });
  if (clash) return { error: "این نامک قبلاً برای گروه دیگری استفاده شده است." };

  if (id) {
    const existing = await db.articleCategory.findUnique({ where: { id }, select: { id: true, slug: true } });
    if (!existing) return { error: "گروه پیدا نشد." };
    await db.articleCategory.update({ where: { id }, data: { ...fields, description, order } });
    await audit(admin.id, "blog.category.update", {
      targetType: "ArticleCategory",
      targetId: id,
      meta: { from: existing.slug, to: fields.slug },
    });
  } else {
    if ((await db.articleCategory.count()) >= MAX_CATEGORIES) {
      return { error: `حداکثر ${MAX_CATEGORIES} گروه مجاز است.` };
    }
    const created = await db.articleCategory.create({ data: { ...fields, description, order } });
    await audit(admin.id, "blog.category.create", {
      targetType: "ArticleCategory",
      targetId: created.id,
      meta: { slug: fields.slug },
    });
  }

  revalidatePath("/admin/blog");
  revalidatePath("/admin/blog/categories");
  revalidatePath("/blog");
  return { ok: true, savedAt: Date.now() };
}

/** حذف گروه؛ مقاله‌های آن بدون گروه می‌شوند (حذف نمی‌شوند). */
export async function deleteCategory(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const category = await db.articleCategory.findUnique({
    where: { id },
    select: { name: true, slug: true, _count: { select: { articles: true } } },
  });
  if (!category) return;
  await db.articleCategory.delete({ where: { id } });
  await audit(admin.id, "blog.category.delete", {
    targetType: "ArticleCategory",
    targetId: id,
    meta: { slug: category.slug, articles: category._count.articles },
  });
  revalidatePath("/admin/blog");
  revalidatePath("/admin/blog/categories");
  revalidatePath("/blog");
}

export type TeamState = { error?: string; ok?: boolean; savedAt?: number };

/** ساخت یا ویرایش عضو تیم صفحه‌ی درباره‌ما؛ فقط ادمین. */
export async function saveTeamMember(_: TeamState, form: FormData): Promise<TeamState> {
  const admin = await requireAdmin();
  const id = String(form.get("id") ?? "").trim();
  const parsed = teamMemberFields({
    name: form.get("name"),
    role: form.get("role"),
    affiliation: form.get("affiliation"),
    image: form.get("image"),
    founder: form.get("founder") === "on",
    published: form.get("published") === "on",
    order: form.get("order"),
  });
  if ("error" in parsed) return { error: parsed.error };
  const data = parsed.fields;

  if (id) {
    const existing = await db.teamMember.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return { error: "عضو تیم پیدا نشد." };
    await db.teamMember.update({ where: { id }, data });
    await audit(admin.id, "team.member.update", { targetType: "TeamMember", targetId: id, meta: { name: data.name } });
  } else {
    if ((await db.teamMember.count()) >= MAX_TEAM_MEMBERS) {
      return { error: `حداکثر ${MAX_TEAM_MEMBERS} عضو برای صفحه‌ی درباره‌ما مجاز است.` };
    }
    const created = await db.teamMember.create({ data });
    await audit(admin.id, "team.member.create", { targetType: "TeamMember", targetId: created.id, meta: { name: data.name } });
  }

  revalidatePath("/about");
  revalidatePath("/admin/team");
  return { ok: true, savedAt: Date.now() };
}

export async function deleteTeamMember(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const member = await db.teamMember.findUnique({ where: { id }, select: { name: true } });
  if (!member) return;
  await db.teamMember.delete({ where: { id } });
  await audit(admin.id, "team.member.delete", { targetType: "TeamMember", targetId: id, meta: { name: member.name } });
  revalidatePath("/about");
  revalidatePath("/admin/team");
}

/** اگر هنوز عضوی در پایگاه داده نباشد، همراهان فعلی صفحه‌ی درباره‌ما را برای ویرایش وارد می‌کند. */
export async function importDefaultTeam() {
  const admin = await requireAdmin();
  if ((await db.teamMember.count()) > 0) return;
  await db.teamMember.createMany({
    data: aboutPeople.map((person, index) => ({
      name: person.name,
      role: person.role,
      affiliation: person.affiliation ?? null,
      founder: person.founder ?? false,
      order: index,
    })),
  });
  await audit(admin.id, "team.member.import", { targetType: "TeamMember", meta: { count: aboutPeople.length } });
  revalidatePath("/about");
  revalidatePath("/admin/team");
  redirect("/admin/team");
}

export async function updateTestSetting(form: FormData) {
  await requireAdmin();
  const slug = String(form.get("slug"));
  if (!getTest(slug)) return;
  const field = String(form.get("field"));
  const value = String(form.get("value")) === "true";
  if (field !== "enabled" && field !== "featured") return;
  await db.testSetting.upsert({ where: { slug }, create: { slug, [field]: value }, update: { [field]: value } });
  revalidatePath("/admin/tests");
  revalidatePath("/", "layout");
}

export async function updateTestPrice(form: FormData) {
  await requireAdmin();
  const slug = String(form.get("slug"));
  if (!getTest(slug)) return;
  const raw = String(form.get("price") ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^\d]/g, "");
  const price = Math.min(100_000_000, Number(raw || 0));
  // زرین‌پال کمتر از ۱۰۰۰ تومان را نمی‌پذیرد
  const value = price > 0 && price < 1000 ? 1000 : price;
  await db.testSetting.upsert({ where: { slug }, create: { slug, price: value }, update: { price: value } });
  revalidatePath("/admin/tests");
  revalidatePath("/", "layout");
}

/** اجرای دستی یادآوری‌ها از داشبورد (در production باید cron هم تنظیم شود) */
export async function runRemindersNow() {
  await requireAdmin();
  const { runReminders } = await import("@/lib/reminders");
  const r = await runReminders();
  redirect(`/admin?reminders=${r.sent}`);
}
