-- CreateEnum
CREATE TYPE "TimeSheetStatus" AS ENUM ('PENDING', 'SUBMITTED', 'APPROVED_BY_SUPERVISOR', 'APPROVED_BY_PAYROLL');

-- CreateTable
CREATE TABLE "TimeSheet" (
    "id" TEXT NOT NULL,
    "shift" "Shift" NOT NULL DEFAULT 'FIRST',
    "weekStartDate" TIMESTAMP(3) NOT NULL,
    "status" "TimeSheetStatus" NOT NULL DEFAULT 'PENDING',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeSheet_pkey" PRIMARY KEY ("id")
);

-- AddColumn
ALTER TABLE "TimeEntry" ADD COLUMN "timeSheetId" TEXT;

-- AddForeignKey
ALTER TABLE "TimeSheet" ADD CONSTRAINT "TimeSheet_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_timeSheetId_fkey" FOREIGN KEY ("timeSheetId") REFERENCES "TimeSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
