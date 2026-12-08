BEGIN;

-- AlterTable
ALTER TABLE "ClinicianTestRun" ADD COLUMN "remoteExpiresAt" DATETIME;
ALTER TABLE "ClinicianTestRun" ADD COLUMN "remoteGrantAt" DATETIME;
ALTER TABLE "ClinicianTestRun" ADD COLUMN "remoteTokenHash" TEXT;

-- CreateTable
CREATE TABLE "PatientInvitation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clinicianId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "phone" TEXT,
    "phoneHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "acceptedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientInvitation_clinicianId_fkey" FOREIGN KEY ("clinicianId") REFERENCES "ClinicianProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PatientInvitation_tokenHash_key" ON "PatientInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "PatientInvitation_clinicianId_createdAt_idx" ON "PatientInvitation"("clinicianId", "createdAt");

-- CreateIndex
CREATE INDEX "PatientInvitation_phoneHash_createdAt_idx" ON "PatientInvitation"("phoneHash", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClinicianTestRun_remoteTokenHash_key" ON "ClinicianTestRun"("remoteTokenHash");

COMMIT;
