-- AlterTable: Make employee companyEmail optional
ALTER TABLE "Employee" ALTER COLUMN "companyEmail" DROP NOT NULL;

-- AlterTable: Add isActive to Customer
ALTER TABLE "Customer" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: Make employeeId optional on expense tables
ALTER TABLE "MaterialEntry" ALTER COLUMN "employeeId" DROP NOT NULL;
ALTER TABLE "RentalEntry" ALTER COLUMN "employeeId" DROP NOT NULL;
ALTER TABLE "ToolsGeneralExpenseEntry" ALTER COLUMN "employeeId" DROP NOT NULL;
ALTER TABLE "SubcontractorEntry" ALTER COLUMN "employeeId" DROP NOT NULL;
