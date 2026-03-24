-- AlterTable
ALTER TABLE "CalendarEvent" ADD COLUMN     "subCalendarId" TEXT;

-- CreateTable
CREATE TABLE "SubCalendar" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#3B82F6',
    "visibleToPermissions" TEXT[],
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubCalendar_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_subCalendarId_fkey" FOREIGN KEY ("subCalendarId") REFERENCES "SubCalendar"("id") ON DELETE SET NULL ON UPDATE CASCADE;
