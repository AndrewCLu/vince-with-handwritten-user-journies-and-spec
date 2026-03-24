-- AlterTable
ALTER TABLE "RentalEntry" ADD COLUMN     "isDraft" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SubcontractorEntry" ADD COLUMN     "isDraft" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ToolsGeneralExpenseEntry" ADD COLUMN     "isDraft" BOOLEAN NOT NULL DEFAULT false;
