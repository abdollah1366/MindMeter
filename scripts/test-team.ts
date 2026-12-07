/**
 * تست‌های واحد مدیریت تیم صفحه‌ی درباره‌ما، عکس متخصص و دسترسی پروفایل پنل.
 * فقط منطق خالص و بررسی سطح کد؛ بدون دیتابیس و مرورگر.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { aboutPeople } from "../src/data/about-people";
import {
  MAX_TEAM_AFFILIATION,
  MAX_TEAM_NAME,
  MAX_TEAM_ROLE,
  normalizeTeamText,
  teamMemberFields,
} from "../src/lib/team";

const root = process.cwd();
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("اعضای تیم صفحه‌ی درباره‌ما", () => {
  it("فهرست پیش‌فرض نام یکتا و نقش معتبر دارد", () => {
    assert.ok(aboutPeople.length >= 6);
    assert.equal(new Set(aboutPeople.map((person) => person.name)).size, aboutPeople.length);
    for (const person of aboutPeople) {
      assert.ok(person.name.length > 2);
      assert.ok(person.role.length > 2);
    }
    assert.equal(aboutPeople.filter((person) => person.founder).length, 1);
  });

  it("متن را مرتب و محدود می‌کند", () => {
    assert.equal(normalizeTeamText("  دکتر   علی  ", MAX_TEAM_NAME), "دکتر علی");
    assert.equal(normalizeTeamText("x".repeat(300), MAX_TEAM_ROLE).length, MAX_TEAM_ROLE);
    assert.equal(normalizeTeamText(5, MAX_TEAM_NAME), "");
    assert.equal(normalizeTeamText(null, MAX_TEAM_NAME), "");
  });

  it("ورودی معتبر را پاک‌سازی می‌کند", () => {
    const result = teamMemberFields({
      name: "دکتر نمونه",
      role: "روان‌شناسی بالینی",
      affiliation: "دانشگاه علوم پزشکی",
      image: "/api/files/abc",
      founder: true,
      published: true,
      order: "3",
    });
    assert.ok("fields" in result);
    if (!("fields" in result)) return;
    assert.deepEqual(result.fields, {
      name: "دکتر نمونه",
      role: "روان‌شناسی بالینی",
      affiliation: "دانشگاه علوم پزشکی",
      image: "/api/files/abc",
      founder: true,
      published: true,
      order: 3,
    });
  });

  it("نام یا نقش کوتاه و تصویر ناامن را رد می‌کند", () => {
    assert.ok("error" in teamMemberFields({ name: "ا", role: "نقش" }));
    assert.ok("error" in teamMemberFields({ name: "نام معتبر", role: " " }));
    assert.ok("error" in teamMemberFields({ name: "نام معتبر", role: "نقش", image: "javascript:alert(1)" }));
    assert.ok("error" in teamMemberFields({ name: "نام معتبر", role: "نقش", image: "//evil.example.com/x" }));
  });

  it("تصویر خالی مجاز است و پیش‌فرض‌ها درست‌اند", () => {
    const result = teamMemberFields({ name: "نام معتبر", role: "نقش معتبر", affiliation: "x".repeat(300) });
    assert.ok("fields" in result);
    if (!("fields" in result)) return;
    assert.equal(result.fields.image, null);
    assert.equal(result.fields.affiliation?.length, MAX_TEAM_AFFILIATION);
    assert.equal(result.fields.published, true);
    assert.equal(result.fields.founder, false);
  });
});

describe("مدیریت تیم و آپلود تصویر", () => {
  it("مدل TeamMember در پایگاه داده وجود دارد", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(schema, /model TeamMember/);
    assert.match(schema, /@@index\(\[published, order\]\)/);
  });

  it("اکشن‌های مدیریت تیم فقط برای ادمین هستند", () => {
    const source = read("src/server/admin.ts");
    for (const name of ["saveTeamMember", "deleteTeamMember", "importDefaultTeam"]) {
      const start = source.indexOf(`export async function ${name}`);
      assert.ok(start > 0, name);
      assert.match(source.slice(start, start + 500), /requireAdmin\(\)/, name);
    }
  });

  it("آپلود تصویر تیم فقط برای ادمین و با نوع TEAM_IMAGE است", () => {
    const source = read("src/app/api/admin/team/upload/route.ts");
    assert.match(source, /user\.role !== "ADMIN"/);
    assert.match(source, /kind: "TEAM_IMAGE"/);
  });

  it("تصویر تیم عمومی سرو می‌شود", () => {
    const source = read("src/app/api/files/[id]/route.ts");
    assert.match(source, /u\.kind !== "AVATAR" && u\.kind !== "BLOG_IMAGE" && u\.kind !== "TEAM_IMAGE"/);
    assert.match(source, /u\.kind === "TEAM_IMAGE"/);
  });

  it("صفحه‌ی درباره‌ما از پایگاه داده می‌خواند و مدیریت ادمین دارد", () => {
    const about = read("src/app/about/page.tsx");
    assert.match(about, /db\.teamMember\.findMany/);
    assert.match(about, /aboutPeople/);
    const admin = read("src/app/admin/team/page.tsx");
    assert.match(admin, /TeamMemberForm/);
    assert.match(admin, /importDefaultTeam/);
    const form = read("src/components/team/TeamMemberForm.tsx");
    assert.match(form, /\/api\/admin\/team\/upload/);
    assert.match(form, /safeImageSrc/);
  });
});

describe("متخصص: عکس و دسترسی به پرونده", () => {
  it("فرم عضویت عکس اختیاری می‌گیرد و اکشن آن را ذخیره می‌کند", () => {
    const form = read("src/components/ClinicianApplyForm.tsx");
    assert.match(form, /name="avatar"/);
    assert.match(form, /type="file"/);
    assert.ok(!/name="avatar"[\s\S]{0,160}required/.test(form));

    const action = read("src/server/clinician.ts");
    assert.match(action, /kind: "AVATAR"/);
    assert.match(action, /avatarId/);
  });

  it("پروفایل پنل فقط پرونده‌های دارای دسترسی اعطاشده را نشان می‌دهد", () => {
    const page = read("src/app/panel/profile/page.tsx");
    assert.match(page, /requireClinician/);
    assert.match(page, /revokedAt: null/);
    assert.match(page, /accessGrant/);
    assert.match(page, /\/panel\/patients\//);

    const layout = read("src/app/panel/layout.tsx");
    assert.match(layout, /\/panel\/profile/);
  });
});
