-- AlterTable
ALTER TABLE "MaterialEntry" ADD COLUMN "isDraft" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "ExpenseEntry";
