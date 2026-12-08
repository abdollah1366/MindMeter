import "server-only";
import { db } from "@/lib/db";
import { workflowTokenHash } from "@/lib/workflow-token";

export async function findInvitation(token: string) {
  const tokenHash = workflowTokenHash(token);
  if (!tokenHash) return null;
  return db.patientInvitation.findFirst({
    where: { tokenHash, acceptedAt: null, phone: { not: null }, expiresAt: { gt: new Date() }, clinician: { status: "APPROVED" } },
    include: { clinician: { include: { user: { select: { id: true, firstName: true, lastName: true, username: true } } } } },
  });
}

export async function findRemoteRun(token: string, patientId: string) {
  const remoteTokenHash = workflowTokenHash(token);
  if (!remoteTokenHash) return null;
  return db.clinicianTestRun.findFirst({
    where: { remoteTokenHash, patientId, remoteExpiresAt: { gt: new Date() }, clinician: { status: "APPROVED" } },
  });
}
