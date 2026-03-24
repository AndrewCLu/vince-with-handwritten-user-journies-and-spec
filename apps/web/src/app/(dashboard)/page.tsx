'use client';

import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { usePermissions } from '@/lib/permissions-context';
import { PERMISSIONS, type Permission } from '@spectra/shared';

interface ModuleCard {
  href: string;
  label: string;
  description: string;
  requiredPermission?: Permission;
  /** If set, user must have at least one of these permissions */
  requiredAnyPermission?: Permission[];
  icon: React.ReactNode;
  color: string;
}

const modules: ModuleCard[] = [
  {
    href: '/employees',
    label: 'Employees',
    description: 'View and manage employee records, PTO, and permissions',
    requiredPermission: PERMISSIONS.EMPLOYEES_VIEW_TAB,
    color: 'bg-blue-50 text-blue-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
        />
      </svg>
    ),
  },
  {
    href: '/projects',
    label: 'Customers',
    description: 'Manage customers, track projects, labor, materials, and financials',
    requiredAnyPermission: [PERMISSIONS.PROJECTS_VIEW, PERMISSIONS.CUSTOMERS_CREATE_EDIT],
    color: 'bg-green-50 text-green-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
        />
      </svg>
    ),
  },
  {
    href: '/calendar',
    label: 'Calendar',
    description: 'View and manage company calendar events and PTO',
    requiredPermission: PERMISSIONS.CALENDAR_VIEW,
    color: 'bg-pink-50 text-pink-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
    ),
  },
  {
    href: '/time',
    label: 'Time Entries',
    description: 'View and manage employee time entries across projects',
    color: 'bg-indigo-50 text-indigo-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
  {
    href: '/expenses',
    label: 'Credit Card Expenses',
    description: 'Track and manage credit card expenses and receipts',
    color: 'bg-purple-50 text-purple-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z"
        />
      </svg>
    ),
  },
  {
    href: '/daily-logs',
    label: 'Daily Logs',
    description: 'View daily job site logs, weather, and subcontractor activity',
    color: 'bg-sky-50 text-sky-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
        />
      </svg>
    ),
  },
  {
    href: '/tm-sheets',
    label: 'T&M Sheets',
    description: 'Manage time and materials sheets for extra work',
    color: 'bg-violet-50 text-violet-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>
    ),
  },
  {
    href: '/accounts-receivable',
    label: 'Accounts Receivable',
    description: 'Manage billing entries and track payments',
    requiredPermission: PERMISSIONS.AR_VIEW,
    color: 'bg-emerald-50 text-emerald-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
  {
    href: '/accounts-payable',
    label: 'Accounts Payable',
    description: 'Review committed costs, expenses, and approvals',
    requiredPermission: PERMISSIONS.AP_VIEW,
    color: 'bg-orange-50 text-orange-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
        />
      </svg>
    ),
  },
  {
    href: '/payroll',
    label: 'Payroll',
    description: 'Run payroll, review time entries, and export to QuickBooks',
    requiredPermission: PERMISSIONS.PAYROLL_VIEW,
    color: 'bg-cyan-50 text-cyan-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"
        />
      </svg>
    ),
  },
  {
    href: '/approvals',
    label: 'Approvals',
    description: 'Review and approve time entries and expenses',
    requiredAnyPermission: [PERMISSIONS.APPROVALS_VIEW, PERMISSIONS.ALERTS_VIEW],
    color: 'bg-teal-50 text-teal-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
  {
    href: '/alerts',
    label: 'Alerts',
    description: 'View notifications and system alerts',
    requiredAnyPermission: [PERMISSIONS.ALERTS_VIEW, PERMISSIONS.APPROVALS_VIEW],
    color: 'bg-amber-50 text-amber-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
        />
      </svg>
    ),
  },
  {
    href: '/admin',
    label: 'Admin',
    description: 'Manage users, permissions, and system settings',
    requiredAnyPermission: [
      PERMISSIONS.ADMIN_MANAGE_HOME_BASES,
      PERMISSIONS.ADMIN_MANAGE_PAY_CLASSIFICATIONS,
      PERMISSIONS.ADMIN_MANAGE_BENEFITS,
      PERMISSIONS.ADMIN_MANAGE_DEPARTMENTS,
      PERMISSIONS.ADMIN_MANAGE_QB_MAPPINGS,
      PERMISSIONS.ADMIN_MANAGE_USERS,
    ],
    color: 'bg-rose-50 text-rose-600',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
        />
      </svg>
    ),
  },
];

export default function DashboardHomePage() {
  const router = useRouter();
  const {
    employeeName,
    loading,
    isWorkspaceOwner,
    hasPermission: ctxHasPermission,
    hasAnyPermission: ctxHasAnyPermission,
  } = usePermissions();

  if (loading) return <PageLoading />;

  const checkPermission = (permission?: Permission) => {
    if (!permission) return true;
    return isWorkspaceOwner || ctxHasPermission(permission);
  };

  const checkAnyPermission = (perms?: Permission[]) => {
    if (!perms) return true;
    return isWorkspaceOwner || ctxHasAnyPermission(perms);
  };

  const visibleModules = modules.filter((m) => {
    if (m.requiredAnyPermission) return checkAnyPermission(m.requiredAnyPermission);
    return checkPermission(m.requiredPermission);
  });

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-text-primary">
          Welcome back{employeeName ? `, ${employeeName}` : ''}
        </h1>
        <p className="mt-1 text-text-secondary">What would you like to work on today?</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleModules.map((module) => (
          <Card
            key={module.href}
            className="cursor-pointer transition-all hover:shadow-md hover:border-primary/30"
            onClick={() => router.push(module.href)}
          >
            <div className="flex items-start gap-4">
              <div className={`rounded-lg p-2.5 ${module.color}`}>{module.icon}</div>
              <div>
                <h3 className="font-semibold text-text-primary">{module.label}</h3>
                <p className="mt-1 text-sm text-text-secondary">{module.description}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {visibleModules.length === 0 && (
        <Card className="text-center">
          <p className="text-text-secondary">
            No modules are available for your account. Contact an administrator for access.
          </p>
        </Card>
      )}
    </div>
  );
}
