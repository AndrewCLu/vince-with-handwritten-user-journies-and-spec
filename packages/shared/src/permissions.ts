// ─── Permission Keys ────────────────────────────────────────────────────────
// Each key is a boolean toggle stored in the EmployeePermission join table.
// There are no enforced roles — role presets are a UI-only concept.

export const PERMISSIONS = {
  // Timesheets & Time Tracking
  TIMESHEETS_VIEW_BASIC: 'timesheets:view_basic',
  TIMESHEETS_VIEW_DETAILED: 'timesheets:view_detailed',
  TIMESHEETS_ENTER_EDIT: 'timesheets:enter_edit',
  TIMESHEETS_APPROVE: 'timesheets:approve',
  TIMESHEETS_VIEW_SUMMARIES: 'timesheets:view_summaries',
  TIMESHEETS_EDIT_ADMIN_COLUMNS: 'timesheets:edit_admin_columns',

  // Payroll
  PAYROLL_VIEW: 'payroll:view',
  PAYROLL_PROCESS: 'payroll:process',
  PAYROLL_EDIT: 'payroll:edit',
  PAYROLL_EXPORT_QB: 'payroll:export_qb',
  PAYROLL_KICKBACK: 'payroll:kickback',
  PAYROLL_MANAGE_TIME_OFF: 'payroll:manage_time_off',

  // Projects & Jobs
  PROJECTS_VIEW: 'projects:view',
  PROJECTS_CREATE_EDIT: 'projects:create_edit',
  PROJECTS_CLOSE_REOPEN: 'projects:close_reopen',
  PROJECTS_VIEW_FINANCIALS: 'projects:view_financials',

  // Customers
  CUSTOMERS_VIEW: 'customers:view',
  CUSTOMERS_CREATE_EDIT: 'customers:create_edit',
  CUSTOMERS_MANAGE_REPS: 'customers:manage_reps',

  // Employees
  EMPLOYEES_VIEW_TAB: 'employees:view_tab',
  EMPLOYEES_VIEW_PTO: 'employees:view_pto',
  EMPLOYEES_VIEW_EDIT_FULL: 'employees:view_edit_full',
  EMPLOYEES_CREATE_FIELD: 'employees:create_field',
  EMPLOYEES_CREATE_OFFICE: 'employees:create_office',
  EMPLOYEES_DEACTIVATE_REACTIVATE: 'employees:deactivate_reactivate',

  // Accounts Receivable
  AR_VIEW: 'ar:view',
  AR_MANAGE_BILLING: 'ar:manage_billing',
  AR_CLOSE_JOBS: 'ar:close_jobs',

  // Accounts Payable
  AP_VIEW: 'ap:view',
  AP_MANAGE_COSTS: 'ap:manage_costs',
  AP_APPROVE_EXPENSES: 'ap:approve_expenses',

  // T&M Sheets
  TM_CREATE_EDIT: 'tm:create_edit',
  TM_FINALIZE_SIGNATURES: 'tm:finalize_signatures',

  // Daily Logs
  DAILY_LOGS_CREATE_EDIT: 'daily_logs:create_edit',
  DAILY_LOGS_VIEW: 'daily_logs:view',

  // Credit Card Expenses
  EXPENSES_CREATE_SUBMIT: 'expenses:create_submit',
  EXPENSES_APPROVE: 'expenses:approve',

  // Calendar
  CALENDAR_VIEW: 'calendar:view',
  CALENDAR_CREATE_EDIT: 'calendar:create_edit',
  CALENDAR_MANAGE_ACCESS: 'calendar:manage_access',

  // Alerts & Approvals
  ALERTS_VIEW: 'alerts:view',
  APPROVALS_VIEW: 'approvals:view',
  APPROVALS_APPROVE: 'approvals:approve',

  // Admin
  ADMIN_MANAGE_HOME_BASES: 'admin:manage_home_bases',
  ADMIN_MANAGE_PAY_CLASSIFICATIONS: 'admin:manage_pay_classifications',
  ADMIN_MANAGE_BENEFITS: 'admin:manage_benefits',
  ADMIN_MANAGE_DEPARTMENTS: 'admin:manage_departments',
  ADMIN_MANAGE_QB_MAPPINGS: 'admin:manage_qb_mappings',
  ADMIN_MANAGE_USERS: 'admin:manage_users',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);

// ─── Permission Labels ──────────────────────────────────────────────────────

export const PERMISSION_LABELS: Record<Permission, string> = {
  [PERMISSIONS.TIMESHEETS_VIEW_BASIC]: 'View timesheets',
  [PERMISSIONS.TIMESHEETS_VIEW_DETAILED]: 'View timesheet admin columns',
  [PERMISSIONS.TIMESHEETS_ENTER_EDIT]: 'Enter/edit time entries',
  [PERMISSIONS.TIMESHEETS_APPROVE]: 'Approve timesheets (supervisor level)',
  [PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES]: 'View per-employee timesheet breakdowns',
  [PERMISSIONS.TIMESHEETS_EDIT_ADMIN_COLUMNS]: 'Edit admin-only timesheet columns',

  [PERMISSIONS.PAYROLL_VIEW]: 'View payroll',
  [PERMISSIONS.PAYROLL_PROCESS]: 'Process/run payroll',
  [PERMISSIONS.PAYROLL_EDIT]: 'Edit payroll entries',
  [PERMISSIONS.PAYROLL_EXPORT_QB]: 'Export QuickBooks CSV',
  [PERMISSIONS.PAYROLL_KICKBACK]: 'Kick back timesheets to PM',
  [PERMISSIONS.PAYROLL_MANAGE_TIME_OFF]: 'Manage time off requests',

  [PERMISSIONS.PROJECTS_VIEW]: 'View projects',
  [PERMISSIONS.PROJECTS_CREATE_EDIT]: 'Create/edit projects',
  [PERMISSIONS.PROJECTS_CLOSE_REOPEN]: 'Close/reopen projects',
  [PERMISSIONS.PROJECTS_VIEW_FINANCIALS]: 'View project financials',

  [PERMISSIONS.CUSTOMERS_VIEW]: 'View customers',
  [PERMISSIONS.CUSTOMERS_CREATE_EDIT]: 'Create/edit customers',
  [PERMISSIONS.CUSTOMERS_MANAGE_REPS]: 'Manage customer representatives',

  [PERMISSIONS.EMPLOYEES_VIEW_TAB]: 'View employees tab',
  [PERMISSIONS.EMPLOYEES_VIEW_PTO]: 'View employee PTO',
  [PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL]: 'View/edit full employee profiles',
  [PERMISSIONS.EMPLOYEES_CREATE_FIELD]: 'Create field employees',
  [PERMISSIONS.EMPLOYEES_CREATE_OFFICE]: 'Create office employees',
  [PERMISSIONS.EMPLOYEES_DEACTIVATE_REACTIVATE]: 'Deactivate/reactivate employees',

  [PERMISSIONS.AR_VIEW]: 'View AR dashboard',
  [PERMISSIONS.AR_MANAGE_BILLING]: 'Manage billing entries',
  [PERMISSIONS.AR_CLOSE_JOBS]: 'Close out jobs from AR',

  [PERMISSIONS.AP_VIEW]: 'View AP dashboard',
  [PERMISSIONS.AP_MANAGE_COSTS]: 'Manage committed costs',
  [PERMISSIONS.AP_APPROVE_EXPENSES]: 'Approve expenses (AP)',

  [PERMISSIONS.TM_CREATE_EDIT]: 'Create/edit T&M sheets',
  [PERMISSIONS.TM_FINALIZE_SIGNATURES]: 'Finalize and collect signatures',

  [PERMISSIONS.DAILY_LOGS_CREATE_EDIT]: 'Create/edit daily logs',
  [PERMISSIONS.DAILY_LOGS_VIEW]: 'View daily logs',

  [PERMISSIONS.EXPENSES_CREATE_SUBMIT]: 'Create/submit expenses',
  [PERMISSIONS.EXPENSES_APPROVE]: 'Approve expenses (credit card)',

  [PERMISSIONS.CALENDAR_VIEW]: 'View calendar',
  [PERMISSIONS.CALENDAR_CREATE_EDIT]: 'Create/edit calendar events',
  [PERMISSIONS.CALENDAR_MANAGE_ACCESS]: 'Manage calendar access for others',

  [PERMISSIONS.ALERTS_VIEW]: 'View alerts',
  [PERMISSIONS.APPROVALS_VIEW]: 'View approvals',
  [PERMISSIONS.APPROVALS_APPROVE]: 'Approve items',

  [PERMISSIONS.ADMIN_MANAGE_HOME_BASES]: 'Manage home bases',
  [PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS]: 'Manage pay classifications',
  [PERMISSIONS.ADMIN_MANAGE_BENEFITS]: 'Manage benefits packages',
  [PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS]: 'Manage departments',
  [PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS]: 'Manage QB account mappings',
  [PERMISSIONS.ADMIN_MANAGE_USERS]: 'Manage users & permissions',
};

// ─── Permission Groups (for UI display) ─────────────────────────────────────

export interface PermissionGroup {
  label: string;
  permissions: Permission[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    label: 'Timesheets & Time Tracking',
    permissions: [
      PERMISSIONS.TIMESHEETS_VIEW_BASIC,
      PERMISSIONS.TIMESHEETS_VIEW_DETAILED,
      PERMISSIONS.TIMESHEETS_ENTER_EDIT,
      PERMISSIONS.TIMESHEETS_APPROVE,
      PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES,
      PERMISSIONS.TIMESHEETS_EDIT_ADMIN_COLUMNS,
    ],
  },
  {
    label: 'Payroll',
    permissions: [
      PERMISSIONS.PAYROLL_VIEW,
      PERMISSIONS.PAYROLL_PROCESS,
      PERMISSIONS.PAYROLL_EDIT,
      PERMISSIONS.PAYROLL_EXPORT_QB,
      PERMISSIONS.PAYROLL_KICKBACK,
      PERMISSIONS.PAYROLL_MANAGE_TIME_OFF,
    ],
  },
  {
    label: 'Projects & Jobs',
    permissions: [
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.PROJECTS_CREATE_EDIT,
      PERMISSIONS.PROJECTS_CLOSE_REOPEN,
      PERMISSIONS.PROJECTS_VIEW_FINANCIALS,
    ],
  },
  {
    label: 'Customers',
    permissions: [
      PERMISSIONS.CUSTOMERS_VIEW,
      PERMISSIONS.CUSTOMERS_CREATE_EDIT,
      PERMISSIONS.CUSTOMERS_MANAGE_REPS,
    ],
  },
  {
    label: 'Employees',
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW_TAB,
      PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL,
      PERMISSIONS.EMPLOYEES_CREATE_FIELD,
      PERMISSIONS.EMPLOYEES_CREATE_OFFICE,
    ],
  },
  {
    label: 'Accounts Receivable',
    permissions: [PERMISSIONS.AR_VIEW, PERMISSIONS.AR_MANAGE_BILLING, PERMISSIONS.AR_CLOSE_JOBS],
  },
  {
    label: 'Accounts Payable',
    permissions: [
      PERMISSIONS.AP_VIEW,
      PERMISSIONS.AP_MANAGE_COSTS,
      PERMISSIONS.AP_APPROVE_EXPENSES,
    ],
  },
  {
    label: 'T&M Sheets',
    permissions: [PERMISSIONS.TM_CREATE_EDIT, PERMISSIONS.TM_FINALIZE_SIGNATURES],
  },
  {
    label: 'Daily Logs',
    permissions: [PERMISSIONS.DAILY_LOGS_CREATE_EDIT, PERMISSIONS.DAILY_LOGS_VIEW],
  },
  {
    label: 'Credit Card Expenses',
    permissions: [PERMISSIONS.EXPENSES_CREATE_SUBMIT, PERMISSIONS.EXPENSES_APPROVE],
  },
  {
    label: 'Calendar',
    permissions: [
      PERMISSIONS.CALENDAR_VIEW,
      PERMISSIONS.CALENDAR_CREATE_EDIT,
      PERMISSIONS.CALENDAR_MANAGE_ACCESS,
    ],
  },
  {
    label: 'Alerts & Approvals',
    permissions: [
      PERMISSIONS.ALERTS_VIEW,
      PERMISSIONS.APPROVALS_VIEW,
      PERMISSIONS.APPROVALS_APPROVE,
    ],
  },
  {
    label: 'Admin',
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW_PTO,
      PERMISSIONS.EMPLOYEES_DEACTIVATE_REACTIVATE,
      PERMISSIONS.ADMIN_MANAGE_HOME_BASES,
      PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS,
      PERMISSIONS.ADMIN_MANAGE_BENEFITS,
      PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS,
      PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS,
      PERMISSIONS.ADMIN_MANAGE_USERS,
    ],
  },
];

// ─── Role Presets (UI shortcuts only) ───────────────────────────────────────

export interface RolePreset {
  key: string;
  label: string;
  permissions: Permission[];
}

const FOREMAN_PERMISSIONS: Permission[] = [
  PERMISSIONS.TIMESHEETS_ENTER_EDIT,
  PERMISSIONS.TIMESHEETS_VIEW_BASIC,
  PERMISSIONS.TM_CREATE_EDIT,
  PERMISSIONS.EXPENSES_CREATE_SUBMIT,
  PERMISSIONS.DAILY_LOGS_CREATE_EDIT,
  PERMISSIONS.DAILY_LOGS_VIEW,
  PERMISSIONS.PROJECTS_VIEW,
  PERMISSIONS.CALENDAR_VIEW,
];

const PROJECT_MANAGER_PERMISSIONS: Permission[] = [
  ...FOREMAN_PERMISSIONS,
  PERMISSIONS.TIMESHEETS_VIEW_DETAILED,
  PERMISSIONS.TIMESHEETS_APPROVE,
  PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES,
  PERMISSIONS.TIMESHEETS_EDIT_ADMIN_COLUMNS,
  PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL,
  PERMISSIONS.EMPLOYEES_VIEW_TAB,
  PERMISSIONS.EMPLOYEES_VIEW_PTO,
  PERMISSIONS.PROJECTS_CREATE_EDIT,
  PERMISSIONS.PROJECTS_VIEW_FINANCIALS,
  PERMISSIONS.APPROVALS_VIEW,
  PERMISSIONS.APPROVALS_APPROVE,
  PERMISSIONS.ALERTS_VIEW,
  PERMISSIONS.CALENDAR_CREATE_EDIT,
  PERMISSIONS.PAYROLL_MANAGE_TIME_OFF,
];

const PAYROLL_PERMISSIONS: Permission[] = [
  ...PROJECT_MANAGER_PERMISSIONS,
  PERMISSIONS.PAYROLL_VIEW,
  PERMISSIONS.PAYROLL_PROCESS,
  PERMISSIONS.PAYROLL_EDIT,
  PERMISSIONS.PAYROLL_EXPORT_QB,
  PERMISSIONS.PAYROLL_KICKBACK,
];

const AR_PERMISSIONS: Permission[] = [
  PERMISSIONS.AR_VIEW,
  PERMISSIONS.AR_MANAGE_BILLING,
  PERMISSIONS.AR_CLOSE_JOBS,
  PERMISSIONS.PROJECTS_VIEW,
  PERMISSIONS.CUSTOMERS_VIEW,
  PERMISSIONS.ALERTS_VIEW,
];

const AP_PERMISSIONS: Permission[] = [
  PERMISSIONS.AP_VIEW,
  PERMISSIONS.AP_MANAGE_COSTS,
  PERMISSIONS.AP_APPROVE_EXPENSES,
  PERMISSIONS.PROJECTS_VIEW,
  PERMISSIONS.CUSTOMERS_VIEW,
  PERMISSIONS.ALERTS_VIEW,
];

const ADMIN_PERMISSIONS: Permission[] = [...ALL_PERMISSIONS];

export const ROLE_PRESETS: RolePreset[] = [
  { key: 'foreman', label: 'Foreman', permissions: FOREMAN_PERMISSIONS },
  { key: 'project_manager', label: 'Project Manager', permissions: PROJECT_MANAGER_PERMISSIONS },
  { key: 'payroll', label: 'Payroll', permissions: PAYROLL_PERMISSIONS },
  { key: 'ar', label: 'Accounts Receivable', permissions: AR_PERMISSIONS },
  { key: 'ap', label: 'Accounts Payable', permissions: AP_PERMISSIONS },
  { key: 'admin', label: 'Admin', permissions: ADMIN_PERMISSIONS },
];

// ─── Permission Dependencies ────────────────────────────────────────────────
// When a permission is enabled, all its dependencies are auto-enabled.
// When a dependency is disabled, all permissions that depend on it are also disabled.

export const PERMISSION_DEPENDENCIES: Partial<Record<Permission, Permission[]>> = {
  // Timesheets
  [PERMISSIONS.TIMESHEETS_APPROVE]: [PERMISSIONS.TIMESHEETS_VIEW_DETAILED],
  [PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES]: [PERMISSIONS.TIMESHEETS_VIEW_DETAILED],
  [PERMISSIONS.TIMESHEETS_EDIT_ADMIN_COLUMNS]: [PERMISSIONS.TIMESHEETS_VIEW_DETAILED],

  // Payroll
  [PERMISSIONS.PAYROLL_PROCESS]: [
    PERMISSIONS.PAYROLL_VIEW,
    PERMISSIONS.TIMESHEETS_VIEW_DETAILED,
    PERMISSIONS.TIMESHEETS_VIEW_SUMMARIES,
  ],
  [PERMISSIONS.PAYROLL_EDIT]: [PERMISSIONS.PAYROLL_VIEW],
  [PERMISSIONS.PAYROLL_EXPORT_QB]: [PERMISSIONS.PAYROLL_VIEW],
  [PERMISSIONS.PAYROLL_KICKBACK]: [PERMISSIONS.PAYROLL_VIEW],

  // Projects
  [PERMISSIONS.PROJECTS_CREATE_EDIT]: [PERMISSIONS.PROJECTS_VIEW],
  [PERMISSIONS.PROJECTS_CLOSE_REOPEN]: [PERMISSIONS.PROJECTS_VIEW],
  [PERMISSIONS.PROJECTS_VIEW_FINANCIALS]: [PERMISSIONS.PROJECTS_VIEW],

  // Customers
  [PERMISSIONS.CUSTOMERS_CREATE_EDIT]: [PERMISSIONS.CUSTOMERS_VIEW],
  [PERMISSIONS.CUSTOMERS_MANAGE_REPS]: [PERMISSIONS.CUSTOMERS_VIEW],

  // Employees
  [PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL]: [PERMISSIONS.EMPLOYEES_VIEW_TAB],
  [PERMISSIONS.EMPLOYEES_CREATE_FIELD]: [PERMISSIONS.EMPLOYEES_VIEW_TAB],
  [PERMISSIONS.EMPLOYEES_CREATE_OFFICE]: [
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL,
  ],
  [PERMISSIONS.EMPLOYEES_DEACTIVATE_REACTIVATE]: [PERMISSIONS.EMPLOYEES_VIEW_TAB],

  // AR
  [PERMISSIONS.AR_MANAGE_BILLING]: [PERMISSIONS.AR_VIEW],
  [PERMISSIONS.AR_CLOSE_JOBS]: [PERMISSIONS.AR_VIEW],

  // AP
  [PERMISSIONS.AP_MANAGE_COSTS]: [PERMISSIONS.AP_VIEW],
  [PERMISSIONS.AP_APPROVE_EXPENSES]: [PERMISSIONS.AP_VIEW],

  // T&M
  [PERMISSIONS.TM_FINALIZE_SIGNATURES]: [PERMISSIONS.TM_CREATE_EDIT],

  // Calendar
  [PERMISSIONS.CALENDAR_CREATE_EDIT]: [PERMISSIONS.CALENDAR_VIEW],
  [PERMISSIONS.CALENDAR_MANAGE_ACCESS]: [PERMISSIONS.CALENDAR_VIEW],

  // Approvals
  [PERMISSIONS.APPROVALS_APPROVE]: [PERMISSIONS.APPROVALS_VIEW],

  // Admin
  [PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS]: [PERMISSIONS.ADMIN_MANAGE_HOME_BASES],
};

// ─── Dependency Helpers ─────────────────────────────────────────────────────

/**
 * Given a permission, returns all permissions that must also be enabled (transitive).
 */
export function getAllDependencies(permission: Permission): Permission[] {
  const deps = new Set<Permission>();
  const stack = [...(PERMISSION_DEPENDENCIES[permission] ?? [])];
  while (stack.length > 0) {
    const dep = stack.pop()!;
    if (!deps.has(dep)) {
      deps.add(dep);
      const transitive = PERMISSION_DEPENDENCIES[dep];
      if (transitive) {
        stack.push(...transitive);
      }
    }
  }
  return [...deps];
}

/**
 * Given a permission being removed, returns all permissions that depend on it (transitive).
 */
export function getDependents(permission: Permission): Permission[] {
  const dependents = new Set<Permission>();
  const stack = [permission];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const [perm, deps] of Object.entries(PERMISSION_DEPENDENCIES)) {
      if ((deps as Permission[]).includes(current) && !dependents.has(perm as Permission)) {
        dependents.add(perm as Permission);
        stack.push(perm as Permission);
      }
    }
  }
  return [...dependents];
}

/**
 * Given a set of permissions, resolves all dependencies so the set is consistent.
 * Returns the expanded set with all required dependencies included.
 */
export function resolvePermissionsWithDependencies(permissions: Permission[]): Permission[] {
  const resolved = new Set(permissions);
  for (const perm of permissions) {
    for (const dep of getAllDependencies(perm)) {
      resolved.add(dep);
    }
  }
  return [...resolved];
}

// ─── Role Preset Helpers ────────────────────────────────────────────────────

/**
 * Determines which role presets are fully satisfied by the given permissions.
 * Returns matches with extra permission count (permissions beyond the preset).
 */
export function getMatchingRolePresets(
  permissions: string[],
): { preset: RolePreset; extraCount: number }[] {
  const permSet = new Set(permissions);
  const matches: { preset: RolePreset; extraCount: number }[] = [];

  for (const preset of ROLE_PRESETS) {
    const allPresetPermsPresent = preset.permissions.every((p) => permSet.has(p));
    if (allPresetPermsPresent) {
      const extraCount = permissions.filter(
        (p) => !preset.permissions.includes(p as Permission),
      ).length;
      matches.push({ preset, extraCount });
    }
  }

  return matches;
}

// ─── Permission Check Helpers ───────────────────────────────────────────────
// These do NOT include any automatic bypass. The workspace owner bypass is
// handled at the middleware level (backend) and context level (frontend).

export function hasPermission(permissions: string[], permission: Permission): boolean {
  return permissions.includes(permission);
}

export function hasAnyPermission(permissions: string[], required: Permission[]): boolean {
  return required.some((p) => permissions.includes(p));
}

export function hasAllPermissions(permissions: string[], required: Permission[]): boolean {
  return required.every((p) => permissions.includes(p));
}

// ─── Feature-Specific Helpers ───────────────────────────────────────────────

export function canViewEmployeesTab(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.EMPLOYEES_VIEW_TAB);
}

export function canCreateEmployees(permissions: string[]): boolean {
  return (
    permissions.includes(PERMISSIONS.EMPLOYEES_CREATE_FIELD) ||
    permissions.includes(PERMISSIONS.EMPLOYEES_CREATE_OFFICE)
  );
}

export function canCreateAllEmployees(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.EMPLOYEES_CREATE_OFFICE);
}

export function canViewFullProfiles(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL);
}

export function canViewCustomers(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.CUSTOMERS_VIEW);
}

export function canEditCustomers(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.CUSTOMERS_CREATE_EDIT);
}

export function canViewProjectFinancials(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.PROJECTS_VIEW_FINANCIALS);
}

export function canViewAlerts(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.ALERTS_VIEW);
}

export function canViewApprovals(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.APPROVALS_VIEW);
}

export function canAccessAlertsOrApprovals(permissions: string[]): boolean {
  return canViewAlerts(permissions) || canViewApprovals(permissions);
}

export function canManagePermissions(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.ADMIN_MANAGE_USERS);
}

export function hasAnyAdminPermission(permissions: string[]): boolean {
  return hasAnyPermission(permissions, [
    PERMISSIONS.ADMIN_MANAGE_HOME_BASES,
    PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS,
    PERMISSIONS.ADMIN_MANAGE_BENEFITS,
    PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS,
    PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS,
    PERMISSIONS.ADMIN_MANAGE_USERS,
  ]);
}

// ─── Old → New Permission Migration Map ─────────────────────────────────────
// Used by the database migration to convert existing permission strings.

export const PERMISSION_MIGRATION_MAP: Record<string, Permission[]> = {
  'employees:view_field': [PERMISSIONS.EMPLOYEES_VIEW_TAB, PERMISSIONS.EMPLOYEES_VIEW_PTO],
  'employees:view_all': [
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_PTO,
    PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL,
  ],
  'employees:create_field': [
    PERMISSIONS.EMPLOYEES_CREATE_FIELD,
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_PTO,
  ],
  'employees:create_all': [
    PERMISSIONS.EMPLOYEES_CREATE_FIELD,
    PERMISSIONS.EMPLOYEES_CREATE_OFFICE,
    PERMISSIONS.EMPLOYEES_VIEW_TAB,
    PERMISSIONS.EMPLOYEES_VIEW_PTO,
    PERMISSIONS.EMPLOYEES_VIEW_EDIT_FULL,
  ],
  'projects:view': [PERMISSIONS.PROJECTS_VIEW, PERMISSIONS.CUSTOMERS_VIEW],
  'projects:manager': [
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_CREATE_EDIT,
    PERMISSIONS.APPROVALS_VIEW,
    PERMISSIONS.APPROVALS_APPROVE,
    PERMISSIONS.ALERTS_VIEW,
  ],
  'projects:create': [PERMISSIONS.PROJECTS_CREATE_EDIT],
  'projects:close': [PERMISSIONS.PROJECTS_CLOSE_REOPEN],
  'projects:view_financials': [PERMISSIONS.PROJECTS_VIEW_FINANCIALS],
  'customers:create': [
    PERMISSIONS.CUSTOMERS_CREATE_EDIT,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CUSTOMERS_MANAGE_REPS,
  ],
  accounts_receivable: [
    PERMISSIONS.AR_VIEW,
    PERMISSIONS.AR_MANAGE_BILLING,
    PERMISSIONS.AR_CLOSE_JOBS,
  ],
  accounts_payable: [
    PERMISSIONS.AP_VIEW,
    PERMISSIONS.AP_MANAGE_COSTS,
    PERMISSIONS.AP_APPROVE_EXPENSES,
  ],
  payroll: [
    PERMISSIONS.PAYROLL_VIEW,
    PERMISSIONS.PAYROLL_PROCESS,
    PERMISSIONS.PAYROLL_EDIT,
    PERMISSIONS.PAYROLL_EXPORT_QB,
    PERMISSIONS.PAYROLL_KICKBACK,
  ],
  'calendar:view': [PERMISSIONS.CALENDAR_VIEW],
  'calendar:edit': [PERMISSIONS.CALENDAR_CREATE_EDIT, PERMISSIONS.CALENDAR_MANAGE_ACCESS],
  admin: ALL_PERMISSIONS,
};
