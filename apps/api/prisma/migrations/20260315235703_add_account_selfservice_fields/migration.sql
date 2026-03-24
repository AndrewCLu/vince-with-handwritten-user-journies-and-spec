-- DropForeignKey
ALTER TABLE "MaterialEntry" DROP CONSTRAINT "MaterialEntry_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "MaterialEntry" DROP CONSTRAINT "MaterialEntry_projectId_fkey";

-- DropForeignKey
ALTER TABLE "RentalEntry" DROP CONSTRAINT "RentalEntry_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "SubcontractorEntry" DROP CONSTRAINT "SubcontractorEntry_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "ToolsGeneralExpenseEntry" DROP CONSTRAINT "ToolsGeneralExpenseEntry_employeeId_fkey";

-- AlterTable
ALTER TABLE "TmSheet" ALTER COLUMN "laborPhotos" DROP DEFAULT,
ALTER COLUMN "materialPhotos" DROP DEFAULT,
ALTER COLUMN "equipmentPhotos" DROP DEFAULT,
ALTER COLUMN "subcontractorPhotos" DROP DEFAULT,
ALTER COLUMN "otherPhotos" DROP DEFAULT;

-- AlterTable
ALTER TABLE "session" ADD COLUMN     "rememberMe" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "emailDigestFrequency" TEXT NOT NULL DEFAULT 'daily',
ADD COLUMN     "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "pendingEmail" TEXT,
ADD COLUMN     "pendingEmailExpiresAt" TIMESTAMP(3),
ADD COLUMN     "pendingEmailToken" TEXT;

-- AddForeignKey
ALTER TABLE "MaterialEntry" ADD CONSTRAINT "MaterialEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialEntry" ADD CONSTRAINT "MaterialEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalEntry" ADD CONSTRAINT "RentalEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolsGeneralExpenseEntry" ADD CONSTRAINT "ToolsGeneralExpenseEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubcontractorEntry" ADD CONSTRAINT "SubcontractorEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
