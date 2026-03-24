-- TmEmployeeEntry: Replace hours with ST/OT/DT
ALTER TABLE "TmEmployeeEntry" ADD COLUMN "straightTimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "TmEmployeeEntry" ADD COLUMN "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "TmEmployeeEntry" ADD COLUMN "doubleTimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Copy existing hours into straightTimeHours
UPDATE "TmEmployeeEntry" SET "straightTimeHours" = "hours";

-- Drop the old hours column
ALTER TABLE "TmEmployeeEntry" DROP COLUMN "hours";

-- TmEquipmentEntry: Add quantity
ALTER TABLE "TmEquipmentEntry" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;

-- TmMaterialEntry: New model
CREATE TABLE "TmMaterialEntry" (
    "id" TEXT NOT NULL,
    "tmSheetId" TEXT NOT NULL,
    "material" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "unitOfMeasure" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmMaterialEntry_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "TmMaterialEntry" ADD CONSTRAINT "TmMaterialEntry_tmSheetId_fkey" FOREIGN KEY ("tmSheetId") REFERENCES "TmSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AdminSetting: New model
CREATE TABLE "AdminSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminSetting_pkey" PRIMARY KEY ("key")
);
