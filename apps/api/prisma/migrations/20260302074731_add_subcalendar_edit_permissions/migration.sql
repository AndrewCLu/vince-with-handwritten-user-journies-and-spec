-- AlterTable
ALTER TABLE "SubCalendar" ADD COLUMN     "editableByEmployeeIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
