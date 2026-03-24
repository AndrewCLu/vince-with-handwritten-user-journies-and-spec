'use client';

import { useRouter } from 'next/navigation';
import { usePermissions } from '@/lib/permissions-context';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { PERMISSIONS, type Permission } from '@spectra/shared';

interface HomeModule {
  href: string;
  label: string;
  description: string;
  requiredPermission?: Permission;
  requiredAnyPermission?: Permission[];
  icon: React.ReactNode;
  color: string;
}

const homeModules: HomeModule[] = [
  {
    href: '/timesheets',
    label: 'Time Entries',
    description: 'View weekly time entries and submit new time sheets',
    color: 'bg-indigo-50 text-indigo-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    description: 'Track and submit project credit card expenses',
    color: 'bg-purple-50 text-purple-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    description: 'View and submit daily job site logs',
    color: 'bg-sky-50 text-sky-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    href: '/tm',
    label: 'T&M Sheets',
    description: 'Manage time and materials sheets',
    color: 'bg-violet-50 text-violet-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    href: '/employees',
    label: 'Employees',
    description: 'Manage employees, roles, and permissions',
    requiredPermission: PERMISSIONS.EMPLOYEES_VIEW_TAB,
    color: 'bg-emerald-50 text-emerald-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
        />
      </svg>
    ),
  },
  {
    href: '/customers',
    label: 'Customers',
    description: 'View and manage customers and projects',
    requiredAnyPermission: [PERMISSIONS.PROJECTS_VIEW] as Permission[],
    color: 'bg-cyan-50 text-cyan-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
        />
      </svg>
    ),
  },
  {
    href: '/payroll',
    label: 'Payroll',
    description: 'Run payroll and review employee pay details',
    requiredPermission: PERMISSIONS.PAYROLL_VIEW,
    color: 'bg-green-50 text-green-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    href: '/approvals',
    label: 'Approvals',
    description: 'Review pending time sheets and expenses',
    requiredAnyPermission: [PERMISSIONS.APPROVALS_VIEW, PERMISSIONS.APPROVALS_APPROVE],
    color: 'bg-teal-50 text-teal-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    href: '/calendar',
    label: 'Calendar',
    description: 'Check schedules, events, and PTO days',
    color: 'bg-pink-50 text-pink-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    href: '/alerts',
    label: 'Alerts',
    description: 'View notifications and follow-up items',
    requiredPermission: PERMISSIONS.ALERTS_VIEW,
    color: 'bg-amber-50 text-amber-600',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    description: 'System settings, user permissions, and configuration',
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
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
        />
      </svg>
    ),
  },
  {
    href: '/settings',
    label: 'Settings',
    description: 'View account details and app information',
    color: 'bg-slate-100 text-slate-700',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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

export default function MobileHomePage() {
  const router = useRouter();
  const { employeeName, isWorkspaceOwner, hasPermission, hasAnyPermission, loading } =
    usePermissions();

  if (loading) return <PageLoading />;

  const visibleModules = homeModules.filter((module) => {
    if (isWorkspaceOwner) return true;
    const matchesRequiredPermission = module.requiredPermission
      ? hasPermission(module.requiredPermission)
      : true;
    const matchesRequiredAnyPermission = module.requiredAnyPermission
      ? hasAnyPermission(module.requiredAnyPermission)
      : true;

    return matchesRequiredPermission && matchesRequiredAnyPermission;
  });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-text-primary">
          Welcome back{employeeName ? `, ${employeeName}` : ''}
        </h1>
        <p className="mt-1 text-sm text-text-secondary">What would you like to work on today?</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visibleModules.map((module) => (
          <Card
            key={module.href}
            className="cursor-pointer transition-colors active:bg-sidebar/60"
            onClick={() => router.push(module.href)}
          >
            <div className="flex items-start gap-3">
              <div className={`rounded-lg p-2 ${module.color}`}>{module.icon}</div>
              <div>
                <h3 className="font-semibold text-sm text-text-primary">{module.label}</h3>
                <p className="mt-1 text-xs text-text-secondary">{module.description}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {visibleModules.length === 0 && (
        <Card className="text-center">
          <p className="text-sm text-text-secondary">
            No modules are available for your account. Contact an administrator for access.
          </p>
        </Card>
      )}
    </div>
  );
}
