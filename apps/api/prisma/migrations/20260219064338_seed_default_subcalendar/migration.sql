-- Insert default "General" sub-calendar visible to all calendar users
INSERT INTO "SubCalendar" ("id", "name", "color", "visibleToPermissions", "isDefault", "createdAt", "updatedAt")
VALUES ('default-general', 'General', '#3B82F6', ARRAY['calendar:view'], true, NOW(), NOW())
ON CONFLICT ("id") DO NOTHING;

-- Backfill existing events to use the default sub-calendar
UPDATE "CalendarEvent" SET "subCalendarId" = 'default-general' WHERE "subCalendarId" IS NULL;
