import "server-only";

import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { researchCanManage, researchCanViewGroup } from "@/lib/research-types";

export type ResearchMemberInfo = {
  role: string;
  canViewGroup: boolean;
};

export type StudyAccess = {
  user: CurrentUser;
  study: NonNullable<Awaited<ReturnType<typeof db.researchStudy.findUnique>>>;
  member: ResearchMemberInfo | null;
  isAdmin: boolean;
  canManage: boolean;
  canViewGroup: boolean;
};

export async function getResearchMembership(userId: string, studyId: string): Promise<ResearchMemberInfo | null> {
  const member = await db.researchMember.findUnique({
    where: { studyId_userId: { studyId, userId } },
    select: { role: true, canViewGroup: true },
  });
  return member;
}

export async function requireResearchUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/research/panel");
  return user;
}

export async function getAccessibleStudies(user: CurrentUser) {
  if (user.role === "ADMIN") {
    return db.researchStudy.findMany({ orderBy: { createdAt: "desc" } });
  }
  return db.researchStudy.findMany({
    where: { members: { some: { userId: user.id } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function requireStudyViewer(studyId: string): Promise<StudyAccess> {
  const user = await requireResearchUser();
  const study = await db.researchStudy.findUnique({ where: { id: studyId } });
  if (!study) notFound();
  const isAdmin = user.role === "ADMIN";
  const member = isAdmin ? null : await getResearchMembership(user.id, studyId);
  if (!isAdmin && !member) notFound();
  const canManage = isAdmin || researchCanManage(member?.role);
  const canViewGroup = isAdmin || researchCanViewGroup(member?.role, member?.canViewGroup);
  return { user, study, member, isAdmin, canManage, canViewGroup };
}

export async function requireStudyManager(studyId: string): Promise<StudyAccess> {
  const access = await requireStudyViewer(studyId);
  if (!access.canManage) notFound();
  return access;
}

/** برای API: بدون redirect؛ null یعنی کاربر وارد نشده یا عضو نیست. */
export async function apiStudyAccess(studyId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "unauthenticated" as const };
  if (user.role === "ADMIN") {
    const study = await db.researchStudy.findUnique({ where: { id: studyId } });
    if (!study) return { ok: false as const, error: "not-found" as const };
    return { ok: true as const, user, study, isAdmin: true, member: null, canManage: true, canViewGroup: true };
  }
  const study = await db.researchStudy.findUnique({ where: { id: studyId } });
  if (!study) return { ok: false as const, error: "not-found" as const };
  const member = await getResearchMembership(user.id, studyId);
  if (!member) return { ok: false as const, error: "forbidden" as const };
  return {
    ok: true as const,
    user,
    study,
    isAdmin: false,
    member,
    canManage: researchCanManage(member.role),
    canViewGroup: researchCanViewGroup(member.role, member.canViewGroup),
  };
}
