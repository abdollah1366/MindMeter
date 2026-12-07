/**
 * منطق مشترک اعضای تیم صفحه‌ی درباره‌ما (بدون وابستگی به سرور یا React).
 */
import { safeImageSrc } from "./urls";

export const MAX_TEAM_NAME = 80;
export const MAX_TEAM_ROLE = 120;
export const MAX_TEAM_AFFILIATION = 160;
export const MAX_TEAM_MEMBERS = 60;

export type TeamMemberFields = {
  name: string;
  role: string;
  affiliation: string | null;
  image: string | null;
  founder: boolean;
  published: boolean;
  order: number;
};

export function normalizeTeamText(raw: unknown, max: number): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** اعتبارسنجی و پاک‌سازی ورودی فرم عضو تیم. */
export function teamMemberFields(input: {
  name?: unknown;
  role?: unknown;
  affiliation?: unknown;
  image?: unknown;
  founder?: unknown;
  published?: unknown;
  order?: unknown;
}): { fields: TeamMemberFields } | { error: string } {
  const name = normalizeTeamText(input.name, MAX_TEAM_NAME);
  if (name.length < 2) return { error: "نام عضو تیم باید حداقل ۲ نویسه باشد." };

  const role = normalizeTeamText(input.role, MAX_TEAM_ROLE);
  if (role.length < 2) return { error: "تخصص یا نقش عضو تیم را وارد کنید." };

  const rawImage = typeof input.image === "string" ? input.image.trim() : "";
  const image = rawImage ? safeImageSrc(rawImage) : null;
  if (rawImage && !image) return { error: "آدرس تصویر معتبر نیست؛ لینک http/https یا فایل آپلودشده بگذارید." };

  const orderRaw = Number(input.order ?? 0);
  const order = Number.isFinite(orderRaw) ? Math.trunc(orderRaw) : 0;

  return {
    fields: {
      name,
      role,
      affiliation: normalizeTeamText(input.affiliation, MAX_TEAM_AFFILIATION) || null,
      image,
      founder: input.founder === true,
      published: input.published !== false,
      order,
    },
  };
}
