-- Rename employees:view_limited to employees:view_pto
UPDATE "EmployeePermission"
SET "permissionName" = 'employees:view_pto'
WHERE "permissionName" = 'employees:view_limited';
