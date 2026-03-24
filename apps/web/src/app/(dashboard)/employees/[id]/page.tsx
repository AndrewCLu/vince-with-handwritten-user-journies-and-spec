'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { ApiError, apiGet, apiPut, apiPatch, apiPost, apiDelete } from '@/lib/api';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { Checkbox } from '@/components/ui/checkbox';
import { usePermissions } from '@/lib/permissions-context';
import {
  PERMISSIONS,
  type EmployeeFormOptionsResponse,
  type EmployeeAccountStatus,
  type EmployeeDetailedInfo,
  type PtoBalance,
  type HomeBaseResponse,
  type PayClassificationResponse,
  type BenefitsResponse,
  type EmployeeLookupItem,
  type ApiSuccessResponse,
  type DepartmentResponse,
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

export default function EmployeeDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const id = params.id as string;
  const { addToast } = useToast();

  const [employee, setEmployee] = useState<EmployeeDetailedInfo | null>(null);
  const [ptoBalance, setPtoBalance] = useState<PtoBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState(false);
  const [deactivateDialogOpen, setDeactivateDialogOpen] = useState(false);
  const [deactivatingEmployee, setDeactivatingEmployee] = useState(false);
  const [reactivatingEmployee, setReactivatingEmployee] = useState(false);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [homeBases, setHomeBases] = useState<HomeBaseResponse[]>([]);
  const [payClassifications, setPayClassifications] = useState<PayClassificationResponse[]>([]);
  const [benefits, setBenefits] = useState<BenefitsResponse[]>([]);
  const [departments, setDepartments] = useState<DepartmentResponse[]>([]);
  const [editingSupervisor, setEditingSupervisor] = useState(false);
  const [supervisorValue, setSupervisorValue] = useState('');
  const [savingSupervisor, setSavingSupervisor] = useState(false);

  const [form, setForm] = useState<Record<string, string>>({});

  const { isWorkspaceOwner, hasPermission: ctxHasPermission } = usePermissions();

  // Compute permission flags based on employee data
  const isFieldEmployee = employee?.departmentName === 'FIELD';
  const canEdit =
    isWorkspaceOwner ||
    ctxHasPermission(PERMISSIONS.EMPLOYEES_CREATE_OFFICE) ||
    (ctxHasPermission(PERMISSIONS.EMPLOYEES_CREATE_FIELD) && isFieldEmployee);
  const canEditAdministrativeSettings = canEdit || ctxHasPermission(PERMISSIONS.PAYROLL_VIEW);
  const canManagePermissions = isWorkspaceOwner || ctxHasPermission(PERMISSIONS.ADMIN_MANAGE_USERS);
  const hasFullAccess = canEditAdministrativeSettings;
  const canViewPto =
    hasFullAccess || ctxHasPermission(PERMISSIONS.EMPLOYEES_VIEW_PTO) || isWorkspaceOwner;
  const canSetSupervisor = ctxHasPermission(PERMISSIONS.PROJECTS_CREATE_EDIT);

  const loadData = useCallback(async () => {
    try {
      const [empRes, ptoRes] = await Promise.all([
        apiGet<ApiSuccessResponse<EmployeeDetailedInfo>>(`/api/employees/${id}`),
        apiGet<ApiSuccessResponse<PtoBalance>>(`/api/employees/${id}/pto-balance`).catch(
          () => null,
        ),
      ]);
      setEmployee(empRes.data);
      if (ptoRes) setPtoBalance(ptoRes.data);
      setInviteEmail(empRes.data.companyEmail ?? '');
    } catch {
      addToast('error', 'Failed to load employee');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-enter edit mode when navigated with ?edit=true
  useEffect(() => {
    if (
      searchParams.get('edit') === 'true' &&
      employee &&
      !editing &&
      canEditAdministrativeSettings
    ) {
      startEditing();
      router.replace(`/employees/${id}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee, canEditAdministrativeSettings]);

  useEffect(() => {
    if (editing) {
      Promise.all([
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<EmployeeFormOptionsResponse>>('/api/employees/form-options'),
      ])
        .then(([empRes, formOptionsRes]) => {
          // Ensure the current supervisor is in the list even if filtered out by permissions
          const empList = empRes.data;
          if (employee?.supervisor && !empList.some((e) => e.id === employee.supervisor!.id)) {
            empList.push({
              id: employee.supervisor.id,
              name: employee.supervisor.name,
              employeeNumber: '',
            });
          }
          setEmployees(empList);
          setHomeBases(formOptionsRes.data.homeBases);
          setPayClassifications(formOptionsRes.data.payClassifications);
          setBenefits(formOptionsRes.data.benefits);
          setDepartments(formOptionsRes.data.departments);
        })
        .catch(() => {
          addToast('error', 'Failed to load employee form options');
        });
    }
  }, [editing, employee, addToast]);

  function startEditing() {
    if (!employee) return;
    setForm({
      name: employee.name,
      lastName: employee.lastName ?? '',
      employeeNumber: employee.employeeNumber,
      companyEmail: employee.companyEmail ?? '',
      phoneNumber: employee.phoneNumber ?? '',
      supervisorId: employee.supervisorId ? String(employee.supervisorId) : '',
      isHourly: String(employee.isHourly),
      departmentId: employee.departmentId,
      workersCompRate: String((employee.workersCompRate * 100).toFixed(2)),
      annualSalary: employee.annualSalary != null ? String(employee.annualSalary) : '',
      ptoVacationHours: employee.ptoVacationHours != null ? String(employee.ptoVacationHours) : '',
      ptoHolidayHours: employee.ptoHolidayHours != null ? String(employee.ptoHolidayHours) : '',
      ptoSickHours: employee.ptoSickHours != null ? String(employee.ptoSickHours) : '',
      ptoPersonalHours: employee.ptoPersonalHours != null ? String(employee.ptoPersonalHours) : '',
      ptoVacationDays: employee.ptoVacationDays != null ? String(employee.ptoVacationDays) : '',
      ptoHolidayDays: employee.ptoHolidayDays != null ? String(employee.ptoHolidayDays) : '',
      ptoSickDays: employee.ptoSickDays != null ? String(employee.ptoSickDays) : '',
      ptoPersonalDays: employee.ptoPersonalDays != null ? String(employee.ptoPersonalDays) : '',
      defaultHomeBaseId: employee.defaultHomeBaseId || '',
      defaultPayClassificationId: employee.defaultPayClassificationId || '',
      defaultBenefitsId: employee.defaultBenefitsId || '',
      benefitsAppliedToPto: String(employee.benefitsAppliedToPto ?? false),
      shiftDiff2nd: employee.shiftDiff2nd != null ? String(employee.shiftDiff2nd) : '',
      shiftDiff3rd: employee.shiftDiff3rd != null ? String(employee.shiftDiff3rd) : '',
      additionalHourlyRate:
        employee.additionalHourlyRate != null ? String(employee.additionalHourlyRate) : '',
      isProjectManager: String(employee.isProjectManager),
      isActive: String(employee.isActive),
    });
    setEditing(true);
  }

  async function handleSave() {
    setSubmitting(true);
    try {
      if (canEdit) {
        await apiPut(`/api/employees/${id}`, {
          name: form.name,
          lastName: form.lastName?.trim() || null,
          employeeNumber: form.employeeNumber,
          companyEmail: form.companyEmail?.trim() || null,
          phoneNumber: form.phoneNumber?.trim() || null,
          supervisorId: form.supervisorId ? parseInt(form.supervisorId) : null,
          isHourly: form.isHourly === 'true',
          departmentId: form.departmentId,
          workersCompRate: form.workersCompRate ? parseFloat(form.workersCompRate) / 100 : 0,
          annualSalary: form.annualSalary ? parseFloat(form.annualSalary) : null,
          ptoVacationHours: form.ptoVacationHours ? parseFloat(form.ptoVacationHours) : null,
          ptoHolidayHours: form.ptoHolidayHours ? parseFloat(form.ptoHolidayHours) : null,
          ptoSickHours: form.ptoSickHours ? parseFloat(form.ptoSickHours) : null,
          ptoPersonalHours: form.ptoPersonalHours ? parseFloat(form.ptoPersonalHours) : null,
          ptoVacationDays: form.ptoVacationDays ? parseFloat(form.ptoVacationDays) : null,
          ptoHolidayDays: form.ptoHolidayDays ? parseFloat(form.ptoHolidayDays) : null,
          ptoSickDays: form.ptoSickDays ? parseFloat(form.ptoSickDays) : null,
          ptoPersonalDays: form.ptoPersonalDays ? parseFloat(form.ptoPersonalDays) : null,
          defaultHomeBaseId: form.defaultHomeBaseId || null,
          defaultPayClassificationId: form.defaultPayClassificationId || null,
          defaultBenefitsId: form.defaultBenefitsId || null,
          benefitsAppliedToPto: form.benefitsAppliedToPto === 'true',
          shiftDiff2nd: form.shiftDiff2nd ? parseFloat(form.shiftDiff2nd) : null,
          shiftDiff3rd: form.shiftDiff3rd ? parseFloat(form.shiftDiff3rd) : null,
          additionalHourlyRate: form.additionalHourlyRate
            ? parseFloat(form.additionalHourlyRate)
            : null,
          isProjectManager: form.isProjectManager === 'true',
          isActive: form.isActive === 'true',
        });
      } else {
        await apiPatch(`/api/employees/${id}/administrative-settings`, {
          departmentId: form.departmentId,
          defaultHomeBaseId: form.defaultHomeBaseId || null,
          defaultPayClassificationId: form.defaultPayClassificationId || null,
          defaultBenefitsId: form.defaultBenefitsId || null,
        });
      }

      addToast('success', 'Employee updated');
      setEditing(false);
      loadData();
    } catch {
      addToast('error', 'Failed to update employee');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartEditSupervisor() {
    if (employees.length === 0) {
      const empRes =
        await apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup');
      const empList = empRes.data;
      if (employee?.supervisor && !empList.some((e) => e.id === employee.supervisor!.id)) {
        empList.push({
          id: employee.supervisor.id,
          name: employee.supervisor.name,
          employeeNumber: '',
        });
      }
      setEmployees(empList);
    }
    setSupervisorValue(employee?.supervisorId ? String(employee.supervisorId) : '');
    setEditingSupervisor(true);
  }

  async function handleSaveSupervisor() {
    setSavingSupervisor(true);
    try {
      await apiPatch(`/api/employees/${id}/supervisor`, {
        supervisorId: supervisorValue ? parseInt(supervisorValue) : null,
      });
      addToast('success', 'Supervisor updated');
      setEditingSupervisor(false);
      loadData();
    } catch {
      addToast('error', 'Failed to update supervisor');
    } finally {
      setSavingSupervisor(false);
    }
  }

  async function handleInvite() {
    setInviting(true);
    try {
      await apiPost('/api/employees/invite', {
        employeeId: parseInt(id),
        email: inviteEmail,
      });
      addToast('success', 'Invite sent');
      setInviteDialogOpen(false);
      await loadData();
    } catch {
      addToast('error', 'Failed to send invite');
    } finally {
      setInviting(false);
    }
  }

  async function handleDeleteEmployee() {
    setDeletingEmployee(true);
    try {
      await apiDelete(`/api/employees/${id}`);
      addToast('success', 'Employee deleted');
      setDeleteDialogOpen(false);
      router.push('/employees');
    } catch (error) {
      const message = error instanceof ApiError ? error.body.error : 'Failed to delete employee';
      addToast('error', message);
    } finally {
      setDeletingEmployee(false);
    }
  }

  async function handleDeactivateEmployee() {
    setDeactivatingEmployee(true);
    try {
      await apiPatch(`/api/employees/${id}/deactivate`);
      addToast('success', 'Employee deactivated');
      setDeactivateDialogOpen(false);
      loadData();
    } catch (error) {
      const message =
        error instanceof ApiError ? error.body.error : 'Failed to deactivate employee';
      addToast('error', message);
    } finally {
      setDeactivatingEmployee(false);
    }
  }

  async function handleReactivateEmployee() {
    setReactivatingEmployee(true);
    try {
      await apiPatch(`/api/employees/${id}/reactivate`);
      addToast('success', 'Employee reactivated');
      loadData();
    } catch (error) {
      const message =
        error instanceof ApiError ? error.body.error : 'Failed to reactivate employee';
      addToast('error', message);
    } finally {
      setReactivatingEmployee(false);
    }
  }

  if (loading) return <PageLoading />;
  if (!employee) return <div className="text-text-secondary">Employee not found</div>;

  return (
    <div>
      <Button variant="ghost" onClick={() => router.push('/employees')} className="mb-4">
        &larr; Back to Employees
      </Button>

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            {employee.name}
            {employee.lastName ? ` ${employee.lastName}` : ''}
          </h1>
          <p className="text-sm text-text-secondary">#{employee.employeeNumber}</p>
        </div>
        {(canEditAdministrativeSettings || canManagePermissions) && (
          <div className="flex items-center gap-2">
            {canManagePermissions && (
              <Button variant="outline" onClick={() => router.push(`/admin?employeeId=${id}`)}>
                Roles / Permissions
              </Button>
            )}
            {canEdit &&
              (employee.accountStatus ?? (employee.userId ? 'LINKED' : 'NOT_INVITED')) !==
                'LINKED' && (
                <Button variant="outline" onClick={() => setInviteDialogOpen(true)}>
                  {employee.accountStatus === 'INVITE_SENT' ? 'Resend Invite' : 'Invite via Email'}
                </Button>
              )}
            {canEditAdministrativeSettings && (
              <>
                {!editing ? (
                  <ActionMenu
                    items={[
                      {
                        label: canEdit ? 'Edit' : 'Edit Administrative Settings',
                        onClick: startEditing,
                      },
                      ...(employee.isActive && canEdit
                        ? [
                            {
                              label: 'Deactivate',
                              onClick: () => setDeactivateDialogOpen(true),
                              variant: 'danger' as const,
                            },
                          ]
                        : []),
                      ...(!employee.isActive && canEdit
                        ? [
                            {
                              label: 'Reactivate',
                              onClick: handleReactivateEmployee,
                            },
                          ]
                        : []),
                      ...(canEdit
                        ? [
                            {
                              label: 'Delete',
                              onClick: () => setDeleteDialogOpen(true),
                              variant: 'danger' as const,
                            },
                          ]
                        : []),
                    ]}
                  />
                ) : (
                  <>
                    <Button loading={submitting} onClick={handleSave}>
                      Save
                    </Button>
                    <Button variant="secondary" onClick={() => setEditing(false)}>
                      Cancel
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <div className="flex flex-col gap-6">
          {canEdit && (
            <Card>
              <CardTitle>Basic Information</CardTitle>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="First Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <Input
                  label="Last Name"
                  value={form.lastName ?? ''}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
                <Input
                  label="Employee Number"
                  value={form.employeeNumber}
                  onChange={(e) => setForm({ ...form, employeeNumber: e.target.value })}
                />
                <Input
                  label="Email"
                  value={form.companyEmail}
                  onChange={(e) => setForm({ ...form, companyEmail: e.target.value })}
                />
                <Input
                  label="Phone Number"
                  type="tel"
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                />
                <Select
                  label="Supervisor"
                  value={form.supervisorId}
                  onChange={(e) => setForm({ ...form, supervisorId: e.target.value })}
                  options={employees
                    .filter((e) => e.id !== parseInt(id))
                    .map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
                  placeholder="None"
                />
                <Select
                  label="Department"
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  options={departments
                    .filter((d) => d.isActive)
                    .map((d) => ({ value: d.id, label: d.name }))}
                  placeholder="Select department"
                />
                <Select
                  label="Pay Type"
                  value={form.isHourly}
                  onChange={(e) => setForm({ ...form, isHourly: e.target.value })}
                  options={[
                    { value: 'true', label: 'Hourly' },
                    { value: 'false', label: 'Salary' },
                  ]}
                />
                {form.isHourly === 'false' && (
                  <Input
                    label="Annual Salary"
                    type="currency"
                    value={form.annualSalary}
                    onChange={(e) => setForm({ ...form, annualSalary: e.target.value })}
                  />
                )}
                <Select
                  label="Status"
                  value={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.value })}
                  options={[
                    { value: 'true', label: 'Active' },
                    { value: 'false', label: 'Inactive' },
                  ]}
                />
                <div className="flex items-center pt-6">
                  <Checkbox
                    checked={form.isProjectManager === 'true'}
                    onChange={(checked) => setForm({ ...form, isProjectManager: String(checked) })}
                    label="Project Manager"
                  />
                </div>
              </div>
            </Card>
          )}

          {canEditAdministrativeSettings && hasFullAccess && (
            <Card>
              <CardTitle>Classification &amp; Benefits</CardTitle>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {!canEdit && (
                  <Select
                    label="Department"
                    value={form.departmentId}
                    onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                    options={departments
                      .filter((d) => d.isActive)
                      .map((d) => ({ value: d.id, label: d.name }))}
                    placeholder="Select department"
                  />
                )}
                <Select
                  label="Home Base"
                  value={form.defaultHomeBaseId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultHomeBaseId: e.target.value,
                      defaultPayClassificationId: '',
                    })
                  }
                  options={homeBases
                    .filter((hb) => hb.isActive)
                    .map((hb) => ({ value: hb.id, label: hb.title }))}
                  placeholder="None"
                />
                <Select
                  label="Pay Classification"
                  value={form.defaultPayClassificationId}
                  onChange={(e) => setForm({ ...form, defaultPayClassificationId: e.target.value })}
                  options={payClassifications
                    .filter(
                      (pc) =>
                        pc.isActive &&
                        (!form.defaultHomeBaseId || pc.homeBaseId === form.defaultHomeBaseId),
                    )
                    .map((pc) => ({
                      value: pc.id,
                      label: `${pc.title} ($${pc.hourlyRate.toFixed(3)}/hr)`,
                    }))}
                  placeholder={
                    form.defaultHomeBaseId
                      ? 'Select pay classification'
                      : 'Select a home base first'
                  }
                />
                <Select
                  label="Benefits Package"
                  value={form.defaultBenefitsId}
                  onChange={(e) => setForm({ ...form, defaultBenefitsId: e.target.value })}
                  options={benefits
                    .filter((b) => b.isActive)
                    .map((b) => ({ value: b.id, label: b.title }))}
                  placeholder="None"
                />
                {canEdit && (
                  <>
                    <Select
                      label="Benefits Applied to PTO"
                      value={form.benefitsAppliedToPto}
                      onChange={(e) => setForm({ ...form, benefitsAppliedToPto: e.target.value })}
                      options={[
                        { value: 'false', label: 'No' },
                        { value: 'true', label: 'Yes' },
                      ]}
                    />
                    <Input
                      label="Workers Comp Rate (%)"
                      type="number"
                      step="0.01"
                      value={form.workersCompRate}
                      onChange={(e) => setForm({ ...form, workersCompRate: e.target.value })}
                    />
                    <Input
                      label="2nd Shift Differential (%)"
                      type="number"
                      step="0.001"
                      value={form.shiftDiff2nd}
                      onChange={(e) => setForm({ ...form, shiftDiff2nd: e.target.value })}
                    />
                    <Input
                      label="3rd Shift Differential (%)"
                      type="number"
                      step="0.001"
                      value={form.shiftDiff3rd}
                      onChange={(e) => setForm({ ...form, shiftDiff3rd: e.target.value })}
                    />
                    <Input
                      label="Additional Hourly Rate"
                      type="number"
                      step="0.001"
                      value={form.additionalHourlyRate}
                      onChange={(e) => setForm({ ...form, additionalHourlyRate: e.target.value })}
                    />
                  </>
                )}
              </div>
            </Card>
          )}

          {canEdit && hasFullAccess && (
            <Card>
              <CardTitle>PTO Allocation</CardTitle>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Vacation Hours"
                  type="number"
                  value={form.ptoVacationHours}
                  onChange={(e) => setForm({ ...form, ptoVacationHours: e.target.value })}
                />
                <Input
                  label="Holiday Hours"
                  type="number"
                  value={form.ptoHolidayHours}
                  onChange={(e) => setForm({ ...form, ptoHolidayHours: e.target.value })}
                />
                <Input
                  label="Sick Hours"
                  type="number"
                  value={form.ptoSickHours}
                  onChange={(e) => setForm({ ...form, ptoSickHours: e.target.value })}
                />
                <Input
                  label="Personal Hours"
                  type="number"
                  value={form.ptoPersonalHours}
                  onChange={(e) => setForm({ ...form, ptoPersonalHours: e.target.value })}
                />
              </div>
            </Card>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle>Details</CardTitle>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-secondary">Email</dt>
                <dd className="text-sm text-text-primary">{employee.companyEmail || '-'}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Phone Number</dt>
                <dd className="text-sm text-text-primary">{employee.phoneNumber ?? 'N/A'}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Department</dt>
                <dd className="text-sm">
                  <Badge variant="primary">{employee.departmentName}</Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Pay Type</dt>
                <dd className="text-sm">
                  <Badge variant={employee.isHourly ? 'secondary' : 'primary'}>
                    {employee.isHourly ? 'Hourly' : 'Salary'}
                  </Badge>
                </dd>
              </div>
              {hasFullAccess && (
                <div>
                  <dt className="text-xs text-text-secondary">Home Base</dt>
                  <dd className="text-sm text-text-primary">
                    {employee.defaultHomeBaseTitle ?? 'Not set'}
                  </dd>
                </div>
              )}
              {hasFullAccess && (
                <div>
                  <dt className="text-xs text-text-secondary">Pay Classification</dt>
                  <dd className="text-sm text-text-primary">
                    {employee.defaultPayClassificationTitle ?? 'Not set'}
                  </dd>
                </div>
              )}
              {hasFullAccess && (
                <div>
                  <dt className="text-xs text-text-secondary">Benefits Package</dt>
                  <dd className="text-sm text-text-primary">
                    {employee.defaultBenefitsTitle ?? 'Not set'}
                  </dd>
                </div>
              )}
              {hasFullAccess && (
                <div>
                  <dt className="text-xs text-text-secondary">Workers Comp Rate</dt>
                  <dd className="text-sm text-text-primary">
                    {(employee.workersCompRate * 100).toFixed(2)}%
                  </dd>
                </div>
              )}
              {hasFullAccess && employee.additionalHourlyRate != null && (
                <div>
                  <dt className="text-xs text-text-secondary">Additional Hourly Rate</dt>
                  <dd className="text-sm text-text-primary">
                    ${employee.additionalHourlyRate.toFixed(3)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-text-secondary">Supervisor</dt>
                {editingSupervisor ? (
                  <dd className="flex items-center gap-2">
                    <Select
                      value={supervisorValue}
                      onChange={(e) => setSupervisorValue(e.target.value)}
                      options={employees
                        .filter((e) => e.id !== parseInt(id))
                        .map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
                      placeholder="None"
                    />
                    <Button size="sm" loading={savingSupervisor} onClick={handleSaveSupervisor}>
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditingSupervisor(false)}
                    >
                      Cancel
                    </Button>
                  </dd>
                ) : (
                  <dd className="flex items-center gap-2 text-sm text-text-primary">
                    {employee.supervisor?.name ?? 'None'}
                    {canSetSupervisor && !canEdit && (
                      <Button size="sm" variant="ghost" onClick={handleStartEditSupervisor}>
                        Edit
                      </Button>
                    )}
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Project Manager</dt>
                <dd className="text-sm">
                  <Badge variant={employee.isProjectManager ? 'primary' : 'default'}>
                    {employee.isProjectManager ? 'Yes' : 'No'}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Status</dt>
                <dd className="text-sm">
                  <Badge variant={employee.isActive ? 'success' : 'default'}>
                    {employee.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Account</dt>
                <dd className="text-sm">
                  {(() => {
                    const badge = getEmployeeAccountBadge(
                      employee.accountStatus ?? (employee.userId ? 'LINKED' : 'NOT_INVITED'),
                    );
                    return <Badge variant={badge.variant}>{badge.label}</Badge>;
                  })()}
                </dd>
              </div>
              {hasFullAccess && employee.annualSalary != null && (
                <div>
                  <dt className="text-xs text-text-secondary">Annual Salary</dt>
                  <dd className="text-sm text-text-primary">
                    ${employee.annualSalary.toLocaleString()}
                  </dd>
                </div>
              )}
            </dl>
          </Card>

          {canViewPto && ptoBalance && (
            <Card>
              <CardTitle>PTO Balance</CardTitle>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  {
                    label: 'Vacation',
                    remaining: ptoBalance.vacationRemaining,
                    total: ptoBalance.vacationTotal,
                    unit: 'hrs',
                  },
                  {
                    label: 'Holiday',
                    remaining: ptoBalance.holidayRemaining,
                    total: ptoBalance.holidayTotal,
                    unit: 'hrs',
                  },
                  {
                    label: 'Sick',
                    remaining: ptoBalance.sickRemaining,
                    total: ptoBalance.sickTotal,
                    unit: 'hrs',
                  },
                  {
                    label: 'Personal',
                    remaining: ptoBalance.personalRemaining,
                    total: ptoBalance.personalTotal,
                    unit: 'hrs',
                  },
                ].map((pto) => (
                  <div key={pto.label} className="rounded-lg border border-border p-3 text-center">
                    <p className="text-xs text-text-secondary">{pto.label}</p>
                    <p className="mt-1 text-lg font-semibold text-text-primary">
                      {pto.remaining}
                      <span className="text-sm font-normal text-text-secondary">
                        /{pto.total} {pto.unit}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      <Dialog
        open={inviteDialogOpen}
        onClose={() => setInviteDialogOpen(false)}
        title="Invite Employee via Email"
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Email Address"
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="employee@spectra.com"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setInviteDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={inviting} onClick={handleInvite}>
              Invite via Email
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={deactivateDialogOpen}
        onClose={() => setDeactivateDialogOpen(false)}
        onConfirm={handleDeactivateEmployee}
        title="Deactivate Employee"
        message={`Are you sure you want to deactivate ${employee.name}? They will be moved to the inactive list and will no longer appear in active employee views.`}
        confirmLabel="Deactivate"
        loading={deactivatingEmployee}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteEmployee}
        title="Delete Employee"
        message={`Are you sure you want to permanently delete ${employee.name}? This action cannot be undone. All associated data will be affected.`}
        loading={deletingEmployee}
      />
    </div>
  );
}
