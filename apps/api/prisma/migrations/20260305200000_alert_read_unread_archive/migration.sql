-- Add per-user read tracking to AlertRecipient
ALTER TABLE "AlertRecipient" ADD COLUMN "readAt" TIMESTAMP(3);

-- Migrate existing data:
-- ARCHIVED alerts were "marked as read" in the old system.
-- Set readAt on all recipients of ARCHIVED alerts, then change status back to ACTIVE.
UPDATE "AlertRecipient" SET "readAt" = a."archivedAt"
FROM "Alert" a
WHERE "AlertRecipient"."alertId" = a."id" AND a."status" = 'ARCHIVED';

UPDATE "Alert" SET "status" = 'ACTIVE' WHERE "status" = 'ARCHIVED';

-- TRASHED alerts were "archived" in the old system.
-- Change their status to ARCHIVED in the new model.
UPDATE "Alert" SET "status" = 'ARCHIVED' WHERE "status" = 'TRASHED';

-- Remove TRASHED from the enum
ALTER TYPE "AlertStatus" RENAME TO "AlertStatus_old";
CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'ARCHIVED');
ALTER TABLE "Alert" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Alert" ALTER COLUMN "status" TYPE "AlertStatus" USING ("status"::text::"AlertStatus");
ALTER TABLE "Alert" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
DROP TYPE "AlertStatus_old";
