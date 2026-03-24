-- AlterTable
ALTER TABLE "TimeSheet" ADD COLUMN "payrollApprovedEmployeeIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
