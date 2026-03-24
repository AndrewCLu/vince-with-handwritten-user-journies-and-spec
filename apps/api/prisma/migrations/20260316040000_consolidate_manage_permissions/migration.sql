-- Consolidate employees:manage_permissions into admin:manage_users
-- Users who had employees:manage_permissions but not admin:manage_users get admin:manage_users
INSERT INTO "EmployeePermission" ("id", "employeeId", "permissionName")
SELECT gen_random_uuid(), ep."employeeId", 'admin:manage_users'
FROM "EmployeePermission" ep
WHERE ep."permissionName" = 'employees:manage_permissions'
AND NOT EXISTS (
  SELECT 1 FROM "EmployeePermission" ep2
  WHERE ep2."employeeId" = ep."employeeId"
  AND ep2."permissionName" = 'admin:manage_users'
);

-- Remove the old permission
DELETE FROM "EmployeePermission"
WHERE "permissionName" = 'employees:manage_permissions';
