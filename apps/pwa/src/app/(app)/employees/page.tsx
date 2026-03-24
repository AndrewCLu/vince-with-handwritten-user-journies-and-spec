'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import {
  PERMISSIONS,
  type EmployeeAccountStatus,
  type EmployeeDetailedInfo,
  type ApiSuccessResponse,
} from '@spectra/shared';

function getAccountBadge(status: EmployeeAccountStatus) {
  switch (status) {
    case 'LINKED':
      return { label: 'Linked', variant: 'primary' as const };
    case 'INVITE_SENT':
      return { label: 'Invite Sent', variant: 'secondary' as const };
    default:
      return { label: 'Not Invited', variant: 'warning' as const };
  }
}

export default function EmployeesListPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const {
    hasPermission,
    hasAnyPermission,
    isWorkspaceOwner,
    loading: permLoading,
  } = usePermissions();
  const [employees, setEmployees] = useState<EmployeeDetailedInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'inactive'>('active');

  const canViewEmployees = isWorkspaceOwner || hasPermission(PERMISSIONS.EMPLOYEES_VIEW_TAB);
  const canCreate =
    isWorkspaceOwner ||
    hasAnyPermission([PERMISSIONS.EMPLOYEES_CREATE_FIELD, PERMISSIONS.EMPLOYEES_CREATE_OFFICE]);

  const loadData = useCallback(async () => {
    try {
      if (!canViewEmployees && !canCreate) {
        addToast('error', 'You do not have permission to view employees');
        router.push('/');
        return;
      }
      const employeesRes = await apiGet<ApiSuccessResponse<EmployeeDetailedInfo[]>>(
        '/api/employees/detailed-info?includeInactive=true',
      );
      setEmployees(employeesRes.data);
    } catch {
      addToast('error', 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [addToast, router, canViewEmployees, canCreate]);

  useEffect(() => {
    if (!permLoading) loadData();
  }, [loadData, permLoading]);

  if (loading || permLoading) return <PageLoading />;

  const activeEmployees = employees.filter((e) => e.isActive);
  const inactiveEmployees = employees.filter((e) => !e.isActive);
  const displayedEmployees = activeTab === 'active' ? activeEmployees : inactiveEmployees;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Employees</h1>
        {canCreate && (
          <Button size="sm" onClick={() => router.push('/employees/create')}>
            + New
          </Button>
        )}
      </div>

      <div className="mb-4 flex rounded-lg border border-border bg-sidebar p-1">
        <button
          type="button"
          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
            activeTab === 'active' ? 'bg-white text-text-primary shadow-sm' : 'text-text-secondary'
          }`}
          onClick={() => setActiveTab('active')}
        >
          Active ({activeEmployees.length})
        </button>
        <button
          type="button"
          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
            activeTab === 'inactive'
              ? 'bg-white text-text-primary shadow-sm'
              : 'text-text-secondary'
          }`}
          onClick={() => setActiveTab('inactive')}
        >
          Inactive ({inactiveEmployees.length})
        </button>
      </div>

      {displayedEmployees.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary text-sm">
            {activeTab === 'active' ? 'No active employees found.' : 'No inactive employees found.'}
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {displayedEmployees.map((emp) => {
            const accountBadge = getAccountBadge(
              emp.accountStatus ?? (emp.userId ? 'LINKED' : 'NOT_INVITED'),
            );
            return (
              <Card
                key={emp.id}
                padding="sm"
                className="active:bg-sidebar/50 cursor-pointer"
                onClick={() => router.push(`/employees/${emp.id}`)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-text-primary truncate">
                        {emp.name}
                      </span>
                      <Badge variant={emp.isActive ? 'success' : 'default'}>
                        {emp.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary">
                      #{emp.employeeNumber}
                      {emp.companyEmail ? <> &middot; {emp.companyEmail}</> : null}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <Badge variant="primary">{emp.departmentName}</Badge>
                      <Badge variant={accountBadge.variant}>{accountBadge.label}</Badge>
                    </div>
                  </div>
                  <svg
                    className="h-4 w-4 text-text-secondary shrink-0 mt-1"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
