'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiGet, apiPatch, apiDelete } from '@/lib/api';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { TabBar } from '@/components/ui/tabs';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { usePermissions } from '@/lib/permissions-context';
import {
  PERMISSIONS,
  type EmployeeAccountStatus,
  type EmployeeDetailedInfo,
  type ApiSuccessResponse,
} from '@spectra/shared';

function getEmployeeAccountBadge(status: EmployeeAccountStatus) {
  switch (status) {
    case 'LINKED':
      return { label: 'Linked', variant: 'primary' as const };
    case 'INVITE_SENT':
      return { label: 'Invite Sent', variant: 'secondary' as const };
    default:
      return { label: 'Not Invited', variant: 'warning' as const };
  }
}

export default function EmployeesPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { hasAnyPermission, isWorkspaceOwner } = usePermissions();
  const [employees, setEmployees] = useState<EmployeeDetailedInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('active');
  const [deleteTarget, setDeleteTarget] = useState<EmployeeDetailedInfo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeDetailedInfo | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [reactivating, setReactivating] = useState(false);

  const activeEmployees = employees.filter((employee) => employee.isActive);
  const inactiveEmployees = employees.filter((employee) => !employee.isActive);
  const displayedEmployees = activeTab === 'active' ? activeEmployees : inactiveEmployees;

  const canCreate =
    isWorkspaceOwner ||
    hasAnyPermission([PERMISSIONS.EMPLOYEES_CREATE_FIELD, PERMISSIONS.EMPLOYEES_CREATE_OFFICE]);

  const loadEmployees = useCallback(() => {
    apiGet<ApiSuccessResponse<EmployeeDetailedInfo[]>>(
      '/api/employees/detailed-info?includeInactive=true',
    )
      .then((employeesRes) => {
        setEmployees(employeesRes.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  async function handleDeactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await apiPatch(`/api/employees/${deactivateTarget.id}/deactivate`);
      addToast('success', `${deactivateTarget.name} deactivated`);
      setDeactivateTarget(null);
      loadEmployees();
    } catch (error) {
      const message =
        error instanceof ApiError ? error.body.error : 'Failed to deactivate employee';
      addToast('error', message);
    } finally {
      setDeactivating(false);
    }
  }

  async function handleReactivate(employee: EmployeeDetailedInfo) {
    setReactivating(true);
    try {
      await apiPatch(`/api/employees/${employee.id}/reactivate`);
      addToast('success', `${employee.name} reactivated`);
      loadEmployees();
    } catch (error) {
      const message =
        error instanceof ApiError ? error.body.error : 'Failed to reactivate employee';
      addToast('error', message);
    } finally {
      setReactivating(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/api/employees/${deleteTarget.id}`);
      addToast('success', `${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      loadEmployees();
    } catch (error) {
      const message = error instanceof ApiError ? error.body.error : 'Failed to delete employee';
      addToast('error', message);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <PageLoading />;

  const columns = [
    {
      key: 'employeeNumber',
      header: 'Employee #',
      sortable: true,
    },
    {
      key: 'name',
      header: 'First Name',
      sortable: true,
    },
    {
      key: 'lastName',
      header: 'Last Name',
      sortable: true,
    },
    {
      key: 'companyEmail',
      header: 'Email',
      sortable: true,
      render: (item: EmployeeDetailedInfo) => item.companyEmail || '-',
    },
    {
      key: 'phoneNumber',
      header: 'Phone',
      render: (item: EmployeeDetailedInfo) => item.phoneNumber ?? '—',
    },
    {
      key: 'isHourly',
      header: 'Type',
      render: (item: EmployeeDetailedInfo) => (
        <Badge variant={item.isHourly ? 'secondary' : 'primary'}>
          {item.isHourly ? 'Hourly' : 'Salary'}
        </Badge>
      ),
    },
    {
      key: 'userId',
      header: 'Account',
      render: (item: EmployeeDetailedInfo) => {
        const badge = getEmployeeAccountBadge(
          item.accountStatus ?? (item.userId ? 'LINKED' : 'NOT_INVITED'),
        );
        return <Badge variant={badge.variant}>{badge.label}</Badge>;
      },
    },
    ...(canCreate
      ? [
          {
            key: 'actions' as const,
            header: '',
            render: (item: EmployeeDetailedInfo) => (
              <ActionMenu
                items={
                  item.isActive
                    ? [
                        {
                          label: 'Edit',
                          onClick: () => router.push(`/employees/${item.id}?edit=true`),
                        },
                        {
                          label: 'Deactivate',
                          onClick: () => setDeactivateTarget(item),
                          variant: 'danger' as const,
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteTarget(item),
                          variant: 'danger' as const,
                        },
                      ]
                    : [
                        {
                          label: 'Reactivate',
                          onClick: () => handleReactivate(item),
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteTarget(item),
                          variant: 'danger' as const,
                        },
                      ]
                }
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Employees</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {activeEmployees.length} active employee{activeEmployees.length !== 1 ? 's' : ''}
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => router.push('/employees/create')}>Create Employee</Button>
        )}
      </div>

      <TabBar
        tabs={[
          { id: 'active', label: `Active (${activeEmployees.length})` },
          { id: 'inactive', label: `Inactive (${inactiveEmployees.length})` },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        className="mb-6"
      />

      <Table<EmployeeDetailedInfo>
        columns={columns}
        data={displayedEmployees}
        onRowClick={(item) => router.push(`/employees/${item.id}`)}
        emptyMessage={
          activeTab === 'active' ? 'No active employees found' : 'No inactive employees found'
        }
        persistSortKey="employees:list"
      />

      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        title="Deactivate Employee"
        message={`Are you sure you want to deactivate ${deactivateTarget?.name}? They will be moved to the inactive list and will no longer appear in active employee views.`}
        confirmLabel="Deactivate"
        loading={deactivating}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Employee"
        message={`Are you sure you want to permanently delete ${deleteTarget?.name}? This action cannot be undone. All associated data will be affected.`}
        loading={deleting}
      />
    </div>
  );
}
