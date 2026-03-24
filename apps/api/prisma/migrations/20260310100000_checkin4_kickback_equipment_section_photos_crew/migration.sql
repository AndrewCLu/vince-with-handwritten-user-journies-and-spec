-- AlterTable
ALTER TABLE "TimeSheet" ADD COLUMN "kickbackNote" TEXT;

-- AlterTable
ALTER TABLE "DailyLogEntry" ADD COLUMN "crewDescription" TEXT;
ALTER TABLE "DailyLogEntry" ADD COLUMN "crewSize" INTEGER;

-- AlterTable
ALTER TABLE "TmSheet" ADD COLUMN "laborPhotos" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TmSheet" ADD COLUMN "materialPhotos" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TmSheet" ADD COLUMN "equipmentPhotos" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TmSheet" ADD COLUMN "subcontractorPhotos" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TmSheet" ADD COLUMN "otherPhotos" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "Equipment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);
