-- AlterTable
ALTER TABLE "TmSheet" ADD COLUMN "spectraSignerEmployeeId" INTEGER;
ALTER TABLE "TmSheet" ADD COLUMN "spectraSignerName" TEXT;
ALTER TABLE "TmSheet" ADD COLUMN "spectraSignatureUrl" TEXT;

-- AddForeignKey
ALTER TABLE "TmSheet" ADD CONSTRAINT "TmSheet_spectraSignerEmployeeId_fkey" FOREIGN KEY ("spectraSignerEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
