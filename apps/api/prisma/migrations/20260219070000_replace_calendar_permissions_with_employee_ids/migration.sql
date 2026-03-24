-- Replace visibleToPermissions (TEXT[]) with visibleToEmployeeIds (INT[])
ALTER TABLE "SubCalendar" ADD COLUMN "visibleToEmployeeIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- Drop the old column
ALTER TABLE "SubCalendar" DROP COLUMN "visibleToPermissions";
