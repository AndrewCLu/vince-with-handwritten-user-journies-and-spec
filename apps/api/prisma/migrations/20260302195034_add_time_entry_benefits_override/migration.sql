-- AlterTable
ALTER TABLE "TimeEntry" ADD COLUMN     "benefitsId" TEXT;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_benefitsId_fkey" FOREIGN KEY ("benefitsId") REFERENCES "Benefits"("id") ON DELETE SET NULL ON UPDATE CASCADE;
