'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useSession } from '@/lib/auth-client';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Loading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { syncQueuedOfflineSubmissions } from '@/lib/offline-submissions';
import { PermissionsProvider, usePermissions } from '@/lib/permissions-context';
import {
  PERMISSIONS,
  canViewAlerts,
  canViewApprovals,
  hasAnyAdminPermission,
  canManagePermissions,
  type Permission,
} from '@spectra/shared';
import { BugReporter } from '@/components/bug-reporter';

interface TabItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  requiredPermission?: Permission;
  requiredAnyPermission?: Permission[];
}

const tabItems: TabItem[] = [
  {
    href: '/',
    label: 'Home',
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
        />
      </svg>
    ),
  },
  {
    href: '/timesheets',
    label: 'Time',
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
  {
    href: '/expenses',
    label: 'CC Expenses',
    requiredAnyPermission: [PERMISSIONS.EXPENSES_CREATE_SUBMIT, PERMISSIONS.AP_APPROVE_EXPENSES],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z"
        />
      </svg>
    ),
  },
  {
    href: '/daily-logs',
    label: 'Daily Logs',
    requiredAnyPermission: [PERMISSIONS.DAILY_LOGS_VIEW, PERMISSIONS.DAILY_LOGS_CREATE_EDIT],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
        />
      </svg>
    ),
  },
  {
    href: '/tm',
    label: 'T&M',
    requiredAnyPermission: [PERMISSIONS.TM_CREATE_EDIT, PERMISSIONS.TM_FINALIZE_SIGNATURES],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>
    ),
  },
  {
    href: '/employees',
    label: 'Employees',
    requiredAnyPermission: [PERMISSIONS.EMPLOYEES_VIEW_TAB],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
        />
      </svg>
    ),
  },
  {
    href: '/customers',
    label: 'Customers',
    requiredAnyPermission: [PERMISSIONS.CUSTOMERS_VIEW, PERMISSIONS.PROJECTS_VIEW],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
        />
      </svg>
    ),
  },
  {
    href: '/approvals',
    label: 'Approvals',
    requiredAnyPermission: [PERMISSIONS.APPROVALS_VIEW],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
  {
    href: '/calendar',
    label: 'Calendar',
    requiredPermission: PERMISSIONS.CALENDAR_VIEW,
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
    ),
  },
  {
    href: '/alerts',
    label: 'Alerts',
    requiredAnyPermission: [PERMISSIONS.ALERTS_VIEW],
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
        />
      </svg>
    ),
  },
  {
    href: '/payroll',
    label: 'Payroll',
    requiredPermission: PERMISSIONS.PAYROLL_VIEW,
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
  {
    href: '/admin',
    label: 'Admin',
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
        />
      </svg>
    ),
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: (
      <svg
        className="h-7 w-7"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
        />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
];

function AppContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { addToast } = useToast();
  const { data: session, isPending: sessionLoading } = useSession();
  const {
    permissions,
    isSupervisor,
    isWorkspaceOwner,
    loading: permissionsLoading,
  } = usePermissions();
  const [unreadAlertCount, setUnreadAlertCount] = useState(0);
  const [approvalCount, setApprovalCount] = useState(0);
  useEffect(() => {
    let cancelled = false;

    const runSync = async () => {
      const result = await syncQueuedOfflineSubmissions();
      if (cancelled) return;

      if (result.syncedCount > 0) {
        addToast(
          'success',
          result.syncedCount === 1
            ? '1 offline entry synced.'
            : `${result.syncedCount} offline entries synced.`,
        );
      }
    };

    void runSync();

    const handleOnline = () => {
      void runSync();
    };

    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, [addToast]);

  useEffect(() => {
    if (!sessionLoading && !session) {
      router.push('/login');
    }
  }, [session, sessionLoading, router]);

  useEffect(() => {
    if (session) {
      Promise.all([
        apiGet<{ data: { count: number } }>('/api/alerts/unread-count')
          .then((res) => setUnreadAlertCount(res.data.count))
          .catch(() => setUnreadAlertCount(0)),
        apiGet<{ data: { pendingCount: number } }>('/api/approvals/pending-count')
          .then((res) => setApprovalCount(res.data.pendingCount))
          .catch(() => setApprovalCount(0)),
      ]);
    }
  }, [session]);

  // Route guards
  useEffect(() => {
    if (permissionsLoading) return;

    if (pathname.startsWith('/alerts') && !canViewAlerts(permissions)) {
      router.replace('/');
    }
    if (pathname.startsWith('/approvals') && !canViewApprovals(permissions) && !isSupervisor) {
      router.replace('/');
    }
    if (
      pathname.startsWith('/employees') &&
      !permissions.includes(PERMISSIONS.EMPLOYEES_VIEW_TAB)
    ) {
      router.replace('/');
    }
    if (
      pathname.startsWith('/customers') &&
      !permissions.includes(PERMISSIONS.CUSTOMERS_VIEW) &&
      !permissions.includes(PERMISSIONS.PROJECTS_VIEW)
    ) {
      router.replace('/');
    }
    if (
      pathname.startsWith('/projects') &&
      !permissions.includes(PERMISSIONS.CUSTOMERS_VIEW) &&
      !permissions.includes(PERMISSIONS.PROJECTS_VIEW)
    ) {
      router.replace('/');
    }
    if (pathname.startsWith('/payroll') && !permissions.includes(PERMISSIONS.PAYROLL_VIEW)) {
      router.replace('/');
    }
    if (
      pathname.startsWith('/admin') &&
      !isWorkspaceOwner &&
      !hasAnyAdminPermission(permissions) &&
      !canManagePermissions(permissions)
    ) {
      router.replace('/');
    }
    if (pathname.startsWith('/calendar') && !permissions.includes(PERMISSIONS.CALENDAR_VIEW)) {
      router.replace('/');
    }
  }, [pathname, permissionsLoading, router, permissions, isSupervisor, isWorkspaceOwner]);

  // Poll badge counts every 30s
  useEffect(() => {
    if (!session) return;
    const interval = setInterval(() => {
      apiGet<{ data: { count: number } }>('/api/alerts/unread-count')
        .then((res) => setUnreadAlertCount(res.data.count))
        .catch(() => {});
      apiGet<{ data: { pendingCount: number } }>('/api/approvals/pending-count')
        .then((res) => setApprovalCount(res.data.pendingCount))
        .catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  }, [session]);

  if (sessionLoading || permissionsLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loading size="lg" message="Loading..." />
      </div>
    );
  }

  if (!session) return null;

  const hasPermissionCheck = (permission?: Permission) => {
    if (!permission) return true;
    return permissions.includes(permission);
  };

  const hasAnyPermissionCheck = (perms?: Permission[]) => {
    if (!perms) return true;
    return perms.some((p) => permissions.includes(p));
  };

  const visibleTabs = tabItems.filter((item) => {
    // Admin nav visible if user has any admin permission or manage permissions
    if (item.href === '/admin') {
      return hasAnyAdminPermission(permissions) || canManagePermissions(permissions);
    }
    // Supervisors can always see Approvals
    if (item.href === '/approvals' && isSupervisor) return true;
    if (!hasPermissionCheck(item.requiredPermission)) return false;
    return hasAnyPermissionCheck(item.requiredAnyPermission);
  });

  function isActive(href: string) {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  }

  const isStaging = process.env.NEXT_PUBLIC_ENVIRONMENT === 'staging';

  return (
    <div className="flex flex-col h-screen bg-background">
      {isStaging && (
        <div className="h-8 bg-amber-500 text-white text-center text-sm font-medium flex items-center justify-center">
          STAGING ENVIRONMENT
        </div>
      )}
      {/* Main content area - scrollable, with padding at bottom for tab bar */}
      <main className="flex-1 overflow-y-auto pb-24">
        <div className="px-4 py-4">{children}</div>
      </main>

      <BugReporter />

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card safe-area-bottom">
        <div className="flex items-stretch overflow-x-auto">
          {visibleTabs.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-1 min-w-[60px] flex-col items-center justify-center gap-1 py-3 px-1 text-[10px] font-medium transition-colors relative',
                  active ? 'text-primary' : 'text-text-secondary active:text-text-primary',
                )}
              >
                <span className="relative">
                  {item.icon}
                  {item.href === '/alerts' && unreadAlertCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-0.5 text-[9px] font-bold text-white">
                      {unreadAlertCount > 99 ? '99+' : unreadAlertCount}
                    </span>
                  )}
                  {item.href === '/approvals' && approvalCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-0.5 text-[9px] font-bold text-white">
                      {approvalCount > 99 ? '99+' : approvalCount}
                    </span>
                  )}
                </span>
                <span className="text-center leading-tight">{item.label}</span>
              </Link>
            );
          })}
        </div>
        {/* Safe area spacer for iOS home indicator */}
        <div className="h-[env(safe-area-inset-bottom,0px)]" />
      </nav>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();

  return (
    <PermissionsProvider sessionActive={!!session}>
      <AppContent>{children}</AppContent>
    </PermissionsProvider>
  );
}
