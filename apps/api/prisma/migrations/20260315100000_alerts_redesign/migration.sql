-- Step 1: Add new columns to AlertRecipient
ALTER TABLE "AlertRecipient" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TABLE "AlertRecipient" ADD COLUMN "trashedAt" TIMESTAMP(3);

-- Step 2: Migrate existing archived state from Alert to AlertRecipient
-- For any Alert with status='ARCHIVED', set archivedAt on ALL its AlertRecipient rows
UPDATE "AlertRecipient" ar
SET "archivedAt" = a."archivedAt"
FROM "Alert" a
WHERE ar."alertId" = a."id"
  AND a."status" = 'ARCHIVED'
  AND a."archivedAt" IS NOT NULL;

-- For archived alerts without an archivedAt timestamp, use createdAt as fallback
UPDATE "AlertRecipient" ar
SET "archivedAt" = a."createdAt"
FROM "Alert" a
WHERE ar."alertId" = a."id"
  AND a."status" = 'ARCHIVED'
  AND a."archivedAt" IS NULL
  AND ar."archivedAt" IS NULL;

-- Step 3: Add createdByUserId to Alert
ALTER TABLE "Alert" ADD COLUMN "createdByUserId" TEXT;
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Step 4: Drop old columns from Alert
ALTER TABLE "Alert" DROP COLUMN "status";
ALTER TABLE "Alert" DROP COLUMN "archivedByUserId";
ALTER TABLE "Alert" DROP COLUMN "archivedAt";

-- Step 5: Drop the AlertStatus enum
DROP TYPE "AlertStatus";

-- Step 6: Create AlertPreference table
CREATE TABLE "AlertPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "alertType" "AlertType" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "AlertPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AlertPreference_userId_alertType_key" ON "AlertPreference"("userId", "alertType");
ALTER TABLE "AlertPreference" ADD CONSTRAINT "AlertPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
