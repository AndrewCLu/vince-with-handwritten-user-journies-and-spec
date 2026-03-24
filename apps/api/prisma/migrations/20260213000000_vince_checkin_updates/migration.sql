-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BillingStage" AS ENUM ('PENCIL_COPY', 'FINAL_INVOICE');

-- AlterEnum
ALTER TYPE "AlertType" ADD VALUE 'REMINDER_DUE';
ALTER TYPE "AlertType" ADD VALUE 'PENCIL_COPY_DUE';
ALTER TYPE "AlertType" ADD VALUE 'FINAL_INVOICE_DUE';
ALTER TYPE "AlertType" ADD VALUE 'RECURRING_BILLING_REMINDER';

-- AlterTable
ALTER TABLE "BillingEntry" ADD COLUMN     "stage" "BillingStage" NOT NULL DEFAULT 'PENCIL_COPY';

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "isFieldEmployee" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: Convert jobStatus from String to JobStatus enum
-- First drop the old column, then add new one with enum type
ALTER TABLE "Project" DROP COLUMN "jobStatus",
ADD COLUMN     "jobStatus" "JobStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "reminderDate" TIMESTAMP(3) NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
