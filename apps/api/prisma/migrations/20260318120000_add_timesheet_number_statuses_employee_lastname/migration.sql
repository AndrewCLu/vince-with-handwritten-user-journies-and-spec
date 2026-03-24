-- Add lastName to Employee (optional, non-breaking)
ALTER TABLE "Employee" ADD COLUMN "lastName" TEXT;

-- Add new TimeSheetStatus enum values
ALTER TYPE "TimeSheetStatus" ADD VALUE 'REJECTED_BY_PAYROLL';
ALTER TYPE "TimeSheetStatus" ADD VALUE 'KICKED_BACK_TO_AUTHOR';

-- Add submittedAt to TimeSheet
ALTER TABLE "TimeSheet" ADD COLUMN "submittedAt" TIMESTAMP(3);

-- Add timesheetNumber to TimeSheet with autoincrement
-- Step 1: Create sequence
CREATE SEQUENCE "TimeSheet_timesheetNumber_seq";

-- Step 2: Add column as nullable first
ALTER TABLE "TimeSheet" ADD COLUMN "timesheetNumber" INTEGER;

-- Step 3: Backfill existing rows with sequential numbers ordered by createdAt
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY "createdAt") AS rn
  FROM "TimeSheet"
)
UPDATE "TimeSheet" SET "timesheetNumber" = numbered.rn
FROM numbered WHERE "TimeSheet".id = numbered.id;

-- Step 4: Set sequence to continue after max existing value
SELECT setval('"TimeSheet_timesheetNumber_seq"', COALESCE((SELECT MAX("timesheetNumber") FROM "TimeSheet"), 0) + 1, false);

-- Step 5: Set default and make non-null
ALTER TABLE "TimeSheet" ALTER COLUMN "timesheetNumber" SET DEFAULT nextval('"TimeSheet_timesheetNumber_seq"');
ALTER TABLE "TimeSheet" ALTER COLUMN "timesheetNumber" SET NOT NULL;

-- Step 6: Add unique constraint
ALTER TABLE "TimeSheet" ADD CONSTRAINT "TimeSheet_timesheetNumber_key" UNIQUE ("timesheetNumber");

-- Backfill submittedAt for existing submitted/approved timesheets using updatedAt
UPDATE "TimeSheet" SET "submittedAt" = "updatedAt"
WHERE status IN ('SUBMITTED', 'APPROVED_BY_SUPERVISOR', 'APPROVED_BY_PAYROLL');
