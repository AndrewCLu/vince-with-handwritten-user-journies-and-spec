-- CreateEnum
CREATE TYPE "CalendarEventStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED');

-- AlterTable
ALTER TABLE "CalendarEvent" ADD COLUMN     "status" "CalendarEventStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "statusChangedAt" TIMESTAMP(3),
ADD COLUMN     "statusChangedByUserId" TEXT;

-- AlterTable
ALTER TABLE "SubCalendar" ALTER COLUMN "visibleToEmployeeIds" SET DEFAULT ARRAY[]::INTEGER[];
