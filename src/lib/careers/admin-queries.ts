import type { Prisma } from "@prisma/client";

/** انتخاب کامل داده‌های صفحه‌ی جزئیات درخواست در پنل مدیریت همکاری (فقط سمت سرور استفاده می‌شود). */
export const APP_DETAIL_INCLUDE = {
  position: { select: { id: true, title: true, slug: true, icon: true, status: true } },
  formVersion: {
    select: {
      id: true,
      version: true,
      definitionJson: true,
      scoringJson: true,
      publishedAt: true,
      form: { select: { key: true, title: true } },
    },
  },
  profile: true,
  score: true,
  user: { select: { id: true, username: true, phone: true, firstName: true, lastName: true, phoneVerifiedAt: true } },
  audioUpload: { select: { id: true, name: true, mime: true, size: true } },
  careerAnswers: { orderBy: { createdAt: "asc" }, select: { id: true, questionKey: true, valueJson: true, createdAt: true } },
  careerConsents: { orderBy: { grantedAt: "desc" } },
  careerAttachments: {
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      kind: true,
      label: true,
      visibility: true,
      createdAt: true,
      uploadId: true,
      upload: { select: { id: true, name: true, size: true, mime: true } },
    },
  },
  careerAssessments: { orderBy: { revision: "desc" }, include: { results: { orderBy: { sortOrder: "asc" } } } },
  careerAIAnalyses: { orderBy: [{ requestedAt: "asc" }, { createdAt: "asc" }], include: { reviews: { orderBy: { createdAt: "desc" } } } },
  careerInterviews: { orderBy: { scheduledAt: "desc" }, include: { evaluations: { orderBy: { createdAt: "asc" } } } },
  careerPracticalTests: { orderBy: { createdAt: "desc" } },
  careerTrialPeriods: { orderBy: { createdAt: "desc" }, include: { tasks: { orderBy: { reportDate: "desc" } } } },
  careerStatusHistory: { orderBy: { createdAt: "desc" } },
  careerAdminNotes: { orderBy: { createdAt: "desc" } },
  careerTalentPool: { include: { contacts: { orderBy: { createdAt: "desc" } } } },
  careerDataRequests: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.JobApplicationInclude;

export type AppDetail = Prisma.JobApplicationGetPayload<{ include: typeof APP_DETAIL_INCLUDE }>;

export const TALENT_POOL_LIST_INCLUDE = {
  user: { select: { id: true, username: true, phone: true, firstName: true, lastName: true } },
  application: {
    select: {
      id: true,
      trackingCode: true,
      reference: true,
      status: true,
      position: { select: { title: true, slug: true } },
    },
  },
  contacts: { orderBy: { createdAt: "desc" }, take: 20 },
} satisfies Prisma.CareerTalentPoolInclude;

export type TalentPoolRow = Prisma.CareerTalentPoolGetPayload<{ include: typeof TALENT_POOL_LIST_INCLUDE }>;
