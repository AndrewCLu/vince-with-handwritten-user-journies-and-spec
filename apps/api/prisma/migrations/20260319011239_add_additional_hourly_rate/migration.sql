-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "additionalHourlyRate" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "PayrollEntry" ADD COLUMN     "additionalPay" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TimeEntry" ADD COLUMN     "additionalHourlyRate" DOUBLE PRECISION;
