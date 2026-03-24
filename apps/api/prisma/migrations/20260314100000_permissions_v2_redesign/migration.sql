-- AlterTable: Add isWorkspaceOwner flag to Employee
ALTER TABLE "Employee" ADD COLUMN "isWorkspaceOwner" BOOLEAN NOT NULL DEFAULT false;

-- ─── Permission Migration ───────────────────────────────────────────────────
-- Migrate old permission strings to new granular permissions.
-- Strategy: For each old permission, insert all mapped new permissions.
-- The unique constraint on (employeeId, permissionName) prevents duplicates.

-- Create a temp table to hold the mapping
CREATE TEMP TABLE _perm_migration (
  old_name TEXT NOT NULL,
  new_name TEXT NOT NULL
);

-- employees:view_field → employees:view_tab + employees:view_limited
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('employees:view_field', 'employees:view_tab'),
  ('employees:view_field', 'employees:view_limited');

-- employees:view_all → employees:view_tab + employees:view_limited + employees:view_edit_full
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('employees:view_all', 'employees:view_tab'),
  ('employees:view_all', 'employees:view_limited'),
  ('employees:view_all', 'employees:view_edit_full');

-- employees:create_field → employees:create_field + employees:view_tab + employees:view_limited
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('employees:create_field', 'employees:create_field'),
  ('employees:create_field', 'employees:view_tab'),
  ('employees:create_field', 'employees:view_limited');

-- employees:create_all → employees:create_field + employees:create_office + employees:view_tab + employees:view_limited + employees:view_edit_full
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('employees:create_all', 'employees:create_field'),
  ('employees:create_all', 'employees:create_office'),
  ('employees:create_all', 'employees:view_tab'),
  ('employees:create_all', 'employees:view_limited'),
  ('employees:create_all', 'employees:view_edit_full');

-- projects:view → projects:view + customers:view
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('projects:view', 'projects:view'),
  ('projects:view', 'customers:view');

-- projects:manager → projects:view + projects:create_edit + approvals:view + approvals:approve + alerts:view
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('projects:manager', 'projects:view'),
  ('projects:manager', 'projects:create_edit'),
  ('projects:manager', 'approvals:view'),
  ('projects:manager', 'approvals:approve'),
  ('projects:manager', 'alerts:view');

-- projects:create → projects:create_edit
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('projects:create', 'projects:create_edit');

-- projects:close → projects:close_reopen
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('projects:close', 'projects:close_reopen');

-- projects:view_financials → projects:view_financials
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('projects:view_financials', 'projects:view_financials');

-- customers:create → customers:create_edit + customers:view + customers:manage_reps
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('customers:create', 'customers:create_edit'),
  ('customers:create', 'customers:view'),
  ('customers:create', 'customers:manage_reps');

-- accounts_receivable → ar:view + ar:manage_billing + ar:close_jobs
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('accounts_receivable', 'ar:view'),
  ('accounts_receivable', 'ar:manage_billing'),
  ('accounts_receivable', 'ar:close_jobs');

-- accounts_payable → ap:view + ap:manage_costs + ap:approve_expenses
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('accounts_payable', 'ap:view'),
  ('accounts_payable', 'ap:manage_costs'),
  ('accounts_payable', 'ap:approve_expenses');

-- payroll → payroll:view + payroll:process + payroll:edit + payroll:export_qb + payroll:kickback
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('payroll', 'payroll:view'),
  ('payroll', 'payroll:process'),
  ('payroll', 'payroll:edit'),
  ('payroll', 'payroll:export_qb'),
  ('payroll', 'payroll:kickback');

-- calendar:view → calendar:view
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('calendar:view', 'calendar:view');

-- calendar:edit → calendar:create_edit + calendar:manage_access
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('calendar:edit', 'calendar:create_edit'),
  ('calendar:edit', 'calendar:manage_access');

-- admin → ALL permissions (49 total)
INSERT INTO _perm_migration (old_name, new_name) VALUES
  ('admin', 'timesheets:view_basic'),
  ('admin', 'timesheets:view_detailed'),
  ('admin', 'timesheets:enter_edit'),
  ('admin', 'timesheets:approve'),
  ('admin', 'timesheets:view_summaries'),
  ('admin', 'timesheets:edit_admin_columns'),
  ('admin', 'payroll:view'),
  ('admin', 'payroll:process'),
  ('admin', 'payroll:edit'),
  ('admin', 'payroll:export_qb'),
  ('admin', 'payroll:kickback'),
  ('admin', 'projects:view'),
  ('admin', 'projects:create_edit'),
  ('admin', 'projects:close_reopen'),
  ('admin', 'projects:view_financials'),
  ('admin', 'customers:view'),
  ('admin', 'customers:create_edit'),
  ('admin', 'customers:manage_reps'),
  ('admin', 'employees:view_tab'),
  ('admin', 'employees:view_limited'),
  ('admin', 'employees:view_edit_full'),
  ('admin', 'employees:create_field'),
  ('admin', 'employees:create_office'),
  ('admin', 'employees:deactivate_reactivate'),
  ('admin', 'employees:manage_permissions'),
  ('admin', 'ar:view'),
  ('admin', 'ar:manage_billing'),
  ('admin', 'ar:close_jobs'),
  ('admin', 'ap:view'),
  ('admin', 'ap:manage_costs'),
  ('admin', 'ap:approve_expenses'),
  ('admin', 'tm:create_edit'),
  ('admin', 'tm:finalize_signatures'),
  ('admin', 'daily_logs:create_edit'),
  ('admin', 'daily_logs:view'),
  ('admin', 'expenses:create_submit'),
  ('admin', 'expenses:approve'),
  ('admin', 'calendar:view'),
  ('admin', 'calendar:create_edit'),
  ('admin', 'calendar:manage_access'),
  ('admin', 'alerts:view'),
  ('admin', 'approvals:view'),
  ('admin', 'approvals:approve'),
  ('admin', 'admin:manage_home_bases'),
  ('admin', 'admin:manage_pay_classifications'),
  ('admin', 'admin:manage_benefits'),
  ('admin', 'admin:manage_departments'),
  ('admin', 'admin:manage_qb_mappings'),
  ('admin', 'admin:manage_users');

-- Insert new permissions for each employee based on their old permissions.
-- ON CONFLICT DO NOTHING handles cases where multiple old permissions map to the same new permission.
INSERT INTO "EmployeePermission" ("id", "employeeId", "permissionName", "createdAt")
SELECT
  gen_random_uuid(),
  ep."employeeId",
  m.new_name,
  NOW()
FROM "EmployeePermission" ep
JOIN _perm_migration m ON m.old_name = ep."permissionName"
ON CONFLICT ("employeeId", "permissionName") DO NOTHING;

-- Delete all old permission rows (those that don't match any new permission name)
DELETE FROM "EmployeePermission"
WHERE "permissionName" IN (
  'employees:view_field',
  'employees:view_all',
  'employees:create_all',
  'projects:manager',
  'projects:create',
  'projects:close',
  'customers:create',
  'accounts_receivable',
  'accounts_payable',
  'payroll',
  'calendar:edit',
  'admin'
);

-- Note: 'employees:create_field', 'projects:view', 'projects:view_financials', 'calendar:view'
-- have the same name in old and new systems (or were already inserted as new), so they need to be
-- handled. 'employees:create_field' exists in both old and new.
-- 'projects:view' exists in both. 'projects:view_financials' exists in both. 'calendar:view' exists in both.
-- These are kept as-is since they have the same string value.

-- Clean up temp table
DROP TABLE _perm_migration;

-- ─── Set Workspace Owner ────────────────────────────────────────────────────
-- Set admin@cursive.team as the initial workspace owner.
-- Also set v.cedrone@spectra-ec.com (Vince Cedrone) to have all permissions (Admin preset).

UPDATE "Employee"
SET "isWorkspaceOwner" = true
WHERE "id" = (
  SELECT "employeeId" FROM "user" WHERE "email" = 'admin@cursive.team' LIMIT 1
);

-- Give Vince all permissions (Admin role preset) if he exists.
-- This is a no-op if Vince doesn't exist in the database yet.
INSERT INTO "EmployeePermission" ("id", "employeeId", "permissionName", "createdAt")
SELECT
  gen_random_uuid(),
  e."id",
  p.perm,
  NOW()
FROM "Employee" e
CROSS JOIN (
  VALUES
    ('timesheets:view_basic'), ('timesheets:view_detailed'), ('timesheets:enter_edit'),
    ('timesheets:approve'), ('timesheets:view_summaries'), ('timesheets:edit_admin_columns'),
    ('payroll:view'), ('payroll:process'), ('payroll:edit'),
    ('payroll:export_qb'), ('payroll:kickback'),
    ('projects:view'), ('projects:create_edit'), ('projects:close_reopen'), ('projects:view_financials'),
    ('customers:view'), ('customers:create_edit'), ('customers:manage_reps'),
    ('employees:view_tab'), ('employees:view_limited'), ('employees:view_edit_full'),
    ('employees:create_field'), ('employees:create_office'),
    ('employees:deactivate_reactivate'), ('employees:manage_permissions'),
    ('ar:view'), ('ar:manage_billing'), ('ar:close_jobs'),
    ('ap:view'), ('ap:manage_costs'), ('ap:approve_expenses'),
    ('tm:create_edit'), ('tm:finalize_signatures'),
    ('daily_logs:create_edit'), ('daily_logs:view'),
    ('expenses:create_submit'), ('expenses:approve'),
    ('calendar:view'), ('calendar:create_edit'), ('calendar:manage_access'),
    ('alerts:view'), ('approvals:view'), ('approvals:approve'),
    ('admin:manage_home_bases'), ('admin:manage_pay_classifications'),
    ('admin:manage_benefits'), ('admin:manage_departments'),
    ('admin:manage_qb_mappings'), ('admin:manage_users')
) AS p(perm)
WHERE e."companyEmail" = 'v.cedrone@spectra-ec.com'
ON CONFLICT ("employeeId", "permissionName") DO NOTHING;
