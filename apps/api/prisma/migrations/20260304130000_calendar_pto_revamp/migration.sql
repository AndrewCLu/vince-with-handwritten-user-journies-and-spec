-- CreateEnum
CREATE TYPE "CalendarEventCategory" AS ENUM ('PTO', 'MEETING', 'HOLIDAY', 'TRAINING', 'OTHER');

-- CreateEnum
CREATE TYPE "TimeOffType" AS ENUM ('VACATION', 'SICK', 'PERSONAL', 'HOLIDAY');

-- CreateEnum
CREATE TYPE "TimeOffRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED');

-- Add new alert types
ALTER TYPE "AlertType" ADD VALUE 'TIME_OFF_REQUEST';
ALTER TYPE "AlertType" ADD VALUE 'TIME_OFF_DECISION';

-- AlterTable: Add category to CalendarEvent
ALTER TABLE "CalendarEvent" ADD COLUMN "category" "CalendarEventCategory" NOT NULL DEFAULT 'OTHER';

-- Data migration: map events from Vacation sub-calendar to PTO category
UPDATE "CalendarEvent"
SET "category" = 'PTO'
WHERE "subCalendarId" IN (SELECT "id" FROM "SubCalendar" WHERE "name" = 'Vacation');

-- AlterTable: Remove old columns from CalendarEvent
ALTER TABLE "CalendarEvent" DROP COLUMN IF EXISTS "status";
ALTER TABLE "CalendarEvent" DROP COLUMN IF EXISTS "statusChangedByUserId";
ALTER TABLE "CalendarEvent" DROP COLUMN IF EXISTS "statusChangedAt";
ALTER TABLE "CalendarEvent" DROP COLUMN IF EXISTS "subCalendarId";

-- DropTable
DROP TABLE IF EXISTS "SubCalendar";

-- DropEnum (CalendarEventStatus is no longer used)
DROP TYPE IF EXISTS "CalendarEventStatus";

-- CreateTable
CREATE TABLE "TimeOffRequest" (
    "id" TEXT NOT NULL,
    "type" "TimeOffType" NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "status" "TimeOffRequestStatus" NOT NULL DEFAULT 'PENDING',
    "employeeId" INTEGER NOT NULL,
    "requestedByEmployeeId" INTEGER NOT NULL,
    "supervisorEmployeeId" INTEGER NOT NULL,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "calendarEventId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeOffRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TimeOffRequest_calendarEventId_key" ON "TimeOffRequest"("calendarEventId");

-- AddForeignKey
ALTER TABLE "TimeOffRequest" ADD CONSTRAINT "TimeOffRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOffRequest" ADD CONSTRAINT "TimeOffRequest_requestedByEmployeeId_fkey" FOREIGN KEY ("requestedByEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOffRequest" ADD CONSTRAINT "TimeOffRequest_supervisorEmployeeId_fkey" FOREIGN KEY ("supervisorEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOffRequest" ADD CONSTRAINT "TimeOffRequest_calendarEventId_fkey" FOREIGN KEY ("calendarEventId") REFERENCES "CalendarEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
