
-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'TRASHED');

-- AlterEnum
ALTER TYPE "AlertType" ADD VALUE 'PROJECT_COMPLETED';

-- DropForeignKey
ALTER TABLE "Alert" DROP CONSTRAINT "Alert_userId_fkey";

-- DropForeignKey
ALTER TABLE "TimeEntry" DROP CONSTRAINT "TimeEntry_projectId_fkey";

-- AlterTable
ALTER TABLE "Alert" DROP COLUMN "isRead",
DROP COLUMN "userId",
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "archivedByUserId" TEXT,
ADD COLUMN     "linkUrl" TEXT,
ADD COLUMN     "linkedApprovalId" TEXT,
ADD COLUMN     "status" "AlertStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "ChangeOrderEntry" DROP COLUMN "approvedAmount",
DROP COLUMN "proposedAmount",
DROP COLUMN "totalDbMaterial",
DROP COLUMN "totalGeneralExpenses",
DROP COLUMN "totalQuotedMaterial",
DROP COLUMN "totalRentals",
DROP COLUMN "totalSubcontractors",
ADD COLUMN     "amount" DOUBLE PRECISION,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "isApproved" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "materialAmount" DOUBLE PRECISION,
ADD COLUMN     "rentalAmount" DOUBLE PRECISION,
ADD COLUMN     "subcontractorAmount" DOUBLE PRECISION,
ADD COLUMN     "toolsGeneralAmount" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "CommittedCostEntry" ADD COLUMN     "costType" TEXT;

-- AlterTable: Customer - add customerNumber (nullable first, backfill, then NOT NULL)
ALTER TABLE "Customer" ADD COLUMN "customerNumber" TEXT;
UPDATE "Customer" SET "customerNumber" = 'CUST-' || "id" WHERE "customerNumber" IS NULL;
ALTER TABLE "Customer" ALTER COLUMN "customerNumber" SET NOT NULL;

-- AlterTable
ALTER TABLE "CustomerRepresentative" ADD COLUMN     "canReceiveTmEmail" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "phoneNumber" TEXT;

-- AlterTable
ALTER TABLE "ExpenseEntry" ADD COLUMN     "committedCostEntryId" TEXT,
ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "Project" DROP COLUMN "billingDueDate",
ADD COLUMN     "dateClosed" TIMESTAMP(3),
ADD COLUMN     "estimateMaterialAmount" DOUBLE PRECISION,
ADD COLUMN     "estimateNumber" TEXT,
ADD COLUMN     "estimateRentalAmount" DOUBLE PRECISION,
ADD COLUMN     "estimateSubcontractorAmount" DOUBLE PRECISION,
ADD COLUMN     "estimateToolsGeneralAmount" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "TimeEntry" ALTER COLUMN "projectId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "TimeSheet" DROP COLUMN "shift";

-- AlterTable
ALTER TABLE "TmSheet" ADD COLUMN     "signerName" TEXT;

-- CreateTable
CREATE TABLE "MaterialEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "receiptUrl" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "vendor" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "poNumber" TEXT,
    "description" TEXT,
    "committedCostEntryId" TEXT,
    "isSentToAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "isApprovedByAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "receiptUrl" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "vendor" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "poNumber" TEXT,
    "description" TEXT,
    "committedCostEntryId" TEXT,
    "isSentToAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "isApprovedByAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RentalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolsGeneralExpenseEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "receiptUrl" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "vendor" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "poNumber" TEXT,
    "description" TEXT,
    "isSentToAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "isApprovedByAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToolsGeneralExpenseEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubcontractorEntry" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "subcontractorName" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "poNumber" TEXT,
    "description" TEXT,
    "receiptUrl" TEXT,
    "committedCostEntryId" TEXT,
    "isSentToAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "isApprovedByAccountsPayable" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubcontractorEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertRecipient" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "AlertRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectTmRecipient" (
    "id" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectTmRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AlertRecipient_alertId_userId_key" ON "AlertRecipient"("alertId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_customerNumber_key" ON "Customer"("customerNumber");

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_committedCostEntryId_fkey" FOREIGN KEY ("committedCostEntryId") REFERENCES "CommittedCostEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialEntry" ADD CONSTRAINT "MaterialEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialEntry" ADD CONSTRAINT "MaterialEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialEntry" ADD CONSTRAINT "MaterialEntry_committedCostEntryId_fkey" FOREIGN KEY ("committedCostEntryId") REFERENCES "CommittedCostEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalEntry" ADD CONSTRAINT "RentalEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalEntry" ADD CONSTRAINT "RentalEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalEntry" ADD CONSTRAINT "RentalEntry_committedCostEntryId_fkey" FOREIGN KEY ("committedCostEntryId") REFERENCES "CommittedCostEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolsGeneralExpenseEntry" ADD CONSTRAINT "ToolsGeneralExpenseEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolsGeneralExpenseEntry" ADD CONSTRAINT "ToolsGeneralExpenseEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubcontractorEntry" ADD CONSTRAINT "SubcontractorEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubcontractorEntry" ADD CONSTRAINT "SubcontractorEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubcontractorEntry" ADD CONSTRAINT "SubcontractorEntry_committedCostEntryId_fkey" FOREIGN KEY ("committedCostEntryId") REFERENCES "CommittedCostEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertRecipient" ADD CONSTRAINT "AlertRecipient_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertRecipient" ADD CONSTRAINT "AlertRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectTmRecipient" ADD CONSTRAINT "ProjectTmRecipient_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

