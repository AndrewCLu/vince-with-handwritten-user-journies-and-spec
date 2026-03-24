'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useSession, signOut } from '@/lib/auth-client';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Loading } from '@/components/ui/loading';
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

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  requiredPermission?: Permission;
  requiredAnyPermission?: Permission[];
}

const navItems: NavItem[] = [
  {
    href: '/',
    label: 'Home',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
        />
      </svg>
    ),
  },
  {
    href: '/employees',
    label: 'Employees',
    requiredAnyPermission: [PERMISSIONS.EMPLOYEES_VIEW_TAB],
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
    href: '/projects',
    label: 'Customers',
    requiredAnyPermission: [PERMISSIONS.CUSTOMERS_VIEW, PERMISSIONS.PROJECTS_VIEW],
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
        />
      </svg>
    ),
  },
  {
    href: '/calendar',
    label: 'Calendar',
    requiredPermission: PERMISSIONS.CALENDAR_VIEW,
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
    href: '/time',
    label: 'Time Entries',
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
    requiredAnyPermission: [PERMISSIONS.EXPENSES_CREATE_SUBMIT, PERMISSIONS.AP_APPROVE_EXPENSES],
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
    requiredAnyPermission: [PERMISSIONS.DAILY_LOGS_VIEW, PERMISSIONS.DAILY_LOGS_CREATE_EDIT],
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
    href: '/tm-sheets',
    label: 'T&M Sheets',
    requiredAnyPermission: [PERMISSIONS.TM_CREATE_EDIT, PERMISSIONS.TM_FINALIZE_SIGNATURES],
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
    href: '/accounts-receivable',
    label: 'Accounts Receivable',
    requiredPermission: PERMISSIONS.AR_VIEW,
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
    href: '/accounts-payable',
    label: 'Accounts Payable',
    requiredPermission: PERMISSIONS.AP_VIEW,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    requiredPermission: PERMISSIONS.PAYROLL_VIEW,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    href: '/my-payroll',
    label: 'My Payroll',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
        />
      </svg>
    ),
  },
  {
    href: '/approvals',
    label: 'Approvals',
    requiredAnyPermission: [PERMISSIONS.APPROVALS_VIEW],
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
    href: '/alerts',
    label: 'Alerts',
    requiredAnyPermission: [PERMISSIONS.ALERTS_VIEW],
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

function DashboardContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, isPending: sessionLoading } = useSession();
  const {
    permissions,
    employeeName,
    isSupervisor,
    isWorkspaceOwner,
    loading: permissionsLoading,
    hasPermission: ctxHasPermission,
    hasAnyPermission: ctxHasAnyPermission,
  } = usePermissions();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [unreadAlertCount, setUnreadAlertCount] = useState(0);
  const [approvalCount, setApprovalCount] = useState(0);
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
    if (pathname.startsWith('/employees') && !ctxHasPermission(PERMISSIONS.EMPLOYEES_VIEW_TAB)) {
      router.replace('/');
    }
    if (
      pathname.startsWith('/projects') &&
      !ctxHasAnyPermission([PERMISSIONS.CUSTOMERS_VIEW, PERMISSIONS.PROJECTS_VIEW])
    ) {
      router.replace('/');
    }
    if (
      pathname.startsWith('/payroll') &&
      pathname !== '/my-payroll' &&
      !ctxHasPermission(PERMISSIONS.PAYROLL_VIEW)
    ) {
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
    if (pathname.startsWith('/calendar') && !ctxHasPermission(PERMISSIONS.CALENDAR_VIEW)) {
      router.replace('/');
    }
    if (pathname.startsWith('/accounts-receivable') && !ctxHasPermission(PERMISSIONS.AR_VIEW)) {
      router.replace('/');
    }
    if (pathname.startsWith('/accounts-payable') && !ctxHasPermission(PERMISSIONS.AP_VIEW)) {
      router.replace('/');
    }
  }, [
    pathname,
    permissionsLoading,
    router,
    permissions,
    isSupervisor,
    isWorkspaceOwner,
    ctxHasPermission,
    ctxHasAnyPermission,
  ]);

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

  async function handleSignOut() {
    await signOut();
    router.push('/login');
  }

  if (sessionLoading || permissionsLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loading size="lg" message="Loading..." />
      </div>
    );
  }

  const activeSession = session;

  if (!activeSession) return null;

  const hasPermissionCheck = (permission?: Permission) => {
    if (!permission) return true;
    return permissions.includes(permission);
  };

  const hasAnyPermissionCheck = (perms?: Permission[]) => {
    if (!perms) return true;
    return perms.some((p) => permissions.includes(p));
  };

  const visibleNavItems = navItems.filter((item) => {
    // Admin nav visible if user is owner, has any admin permission, or manage permissions
    if (item.href === '/admin') {
      return (
        isWorkspaceOwner || hasAnyAdminPermission(permissions) || canManagePermissions(permissions)
      );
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
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className={cn(
            'flex flex-col border-r border-border bg-sidebar transition-all duration-200',
            sidebarCollapsed ? 'w-16' : 'w-64',
          )}
        >
          {/* Logo area */}
          <div className="flex h-16 items-center justify-between border-b border-border px-4">
            {!sidebarCollapsed && (
              <Image
                src="/spectra-logo.png"
                alt="Spectra Electrical Construction"
                width={160}
                height={40}
                className="object-contain"
                priority
              />
            )}
            <Button
              variant="ghost"
              size="sm"
              className="p-1.5"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {sidebarCollapsed ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M13 5l7 7-7 7M5 5l7 7-7 7"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
                  />
                )}
              </svg>
            </Button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="flex flex-col gap-1">
              {visibleNavItems.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors relative',
                      isActive(item.href)
                        ? 'bg-primary/10 text-primary'
                        : 'text-text-secondary hover:bg-border/50 hover:text-text-primary',
                    )}
                    title={sidebarCollapsed ? item.label : undefined}
                  >
                    <span className="relative">
                      {item.icon}
                      {item.href === '/alerts' && unreadAlertCount > 0 && sidebarCollapsed && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                          {unreadAlertCount > 99 ? '99+' : unreadAlertCount}
                        </span>
                      )}
                      {item.href === '/approvals' && approvalCount > 0 && sidebarCollapsed && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                          {approvalCount > 99 ? '99+' : approvalCount}
                        </span>
                      )}
                    </span>
                    {!sidebarCollapsed && (
                      <>
                        <span className="flex-1">{item.label}</span>
                        {item.href === '/alerts' && unreadAlertCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
                            {unreadAlertCount > 99 ? '99+' : unreadAlertCount}
                          </span>
                        )}
                        {item.href === '/approvals' && approvalCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
                            {approvalCount > 99 ? '99+' : approvalCount}
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* User section */}
          <div className="border-t border-border p-3">
            {!sidebarCollapsed ? (
              <div className="flex items-center gap-3">
                <Link
                  href="/account"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary hover:ring-2 hover:ring-primary/30 transition-all"
                  title="My Account"
                >
                  {(employeeName || activeSession.user.name || 'U').charAt(0).toUpperCase()}
                </Link>
                <Link
                  href="/account"
                  className="flex-1 min-w-0 hover:opacity-80 transition-opacity"
                  title="My Account"
                >
                  <p className="truncate text-sm font-medium text-text-primary">
                    {employeeName || activeSession.user.name}
                  </p>
                  <p className="truncate text-xs text-text-secondary">{activeSession.user.email}</p>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  className="p-1.5 hover:text-danger"
                  onClick={handleSignOut}
                  title="Sign out"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <Link
                  href="/account"
                  className="flex w-full items-center justify-center p-2 rounded-lg hover:bg-border/50 transition-colors"
                  title="My Account"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
                    {(employeeName || activeSession.user.name || 'U').charAt(0).toUpperCase()}
                  </div>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full p-2 hover:text-danger"
                  onClick={handleSignOut}
                  title="Sign out"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                </Button>
              </div>
            )}
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-8">{children}</div>
        </main>
      </div>

      <BugReporter />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();

  return (
    <PermissionsProvider sessionActive={!!session}>
      <DashboardContent>{children}</DashboardContent>
    </PermissionsProvider>
  );
}
