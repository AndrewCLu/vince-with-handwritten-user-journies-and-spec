-- CreateEnum
CREATE TYPE "EmployeeDepartment" AS ENUM ('FIELD', 'OFFICE', 'ESTIMATING');

-- CreateEnum
CREATE TYPE "QbAccountType" AS ENUM ('GROSS_PAY', 'BENEFITS', 'PAYROLL_TAX', 'WORKERS_COMP');

-- Step 1: Add nullable employeeDepartment column
ALTER TABLE "Employee" ADD COLUMN "employeeDepartment" "EmployeeDepartment";

-- Step 2: Migrate data from isFieldEmployee to employeeDepartment
UPDATE "Employee" SET "employeeDepartment" = 'FIELD' WHERE "isFieldEmployee" = true;
UPDATE "Employee" SET "employeeDepartment" = 'OFFICE' WHERE "isFieldEmployee" = false;

-- Step 3: Set NOT NULL constraint
ALTER TABLE "Employee" ALTER COLUMN "employeeDepartment" SET NOT NULL;

-- Step 4: Drop old column
ALTER TABLE "Employee" DROP COLUMN "isFieldEmployee";

-- Step 5: Add workersCompRate to Employee
ALTER TABLE "Employee" ADD COLUMN "workersCompRate" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Step 6: Add payrollTaxRate to PayrollRun
ALTER TABLE "PayrollRun" ADD COLUMN "payrollTaxRate" DOUBLE PRECISION NOT NULL DEFAULT 0.0765;

-- CreateTable
CREATE TABLE "QbAccountMapping" (
    "id" TEXT NOT NULL,
    "department" "EmployeeDepartment" NOT NULL,
    "accountType" "QbAccountType" NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QbAccountMapping_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QbAccountMapping_department_accountType_key" ON "QbAccountMapping"("department", "accountType");
