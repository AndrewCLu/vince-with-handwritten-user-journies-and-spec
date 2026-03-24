-- CreateTable
CREATE TABLE "TmOtherEntry" (
    "id" TEXT NOT NULL,
    "tmSheetId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitOfMeasure" TEXT,
    "total" DOUBLE PRECISION,
    "date" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmOtherEntry_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "TmOtherEntry" ADD CONSTRAINT "TmOtherEntry_tmSheetId_fkey" FOREIGN KEY ("tmSheetId") REFERENCES "TmSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
