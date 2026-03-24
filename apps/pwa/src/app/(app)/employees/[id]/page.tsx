'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { ApiError, apiGet, apiPut, apiPatch, apiPost, apiDelete } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumericInput } from '@/components/ui/numeric-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ActionMenu } from '@/components/ui/action-menu';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import {
  PERMISSIONS,
  type EmployeeDetailedInfo,
  type EmployeeFormOptionsResponse,
  type EmployeeAccountStatus,
  type PtoBalance,
  type HomeBaseResponse,
  type PayClassificationResponse,
  type BenefitsResponse,
  type EmployeeLookupItem,
  type DepartmentResponse,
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

export default function EmployeeDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { addToast } = useToast();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();

  const [employee, setEmployee] = useState<EmployeeDetailedInfo | null>(null);
  const [ptoBalance, setPtoBalance] = useState<PtoBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Dialogs
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState(false);
  const [deactivateDialogOpen, setDeactivateDialogOpen] = useState(false);
  const [deactivatingEmployee, setDeactivatingEmployee] = useState(false);

  // Form options
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [homeBases, setHomeBases] = useState<HomeBaseResponse[]>([]);
  const [payClassifications, setPayClassifications] = useState<PayClassificationResponse[]>([]);
  const [benefits, setBenefits] = useState<BenefitsResponse[]>([]);
  const [departments, setDepartments] = useState<DepartmentResponse[]>([]);

  const [form, setForm] = useState<Record<string, string>>({});

  // Compute permissions based on employee data
  const isFieldEmployee = employee?.departmentName === 'FIELD';
  const canEdit =
    isWorkspaceOwner ||
    hasPermission(PERMISSIONS.EMPLOYEES_CREATE_OFFICE) ||
    (hasPermission(PERMISSIONS.EMPLOYEES_CREATE_FIELD) && isFieldEmployee);
  const canEditAdministrativeSettings = canEdit || hasPermission(PERMISSIONS.PAYROLL_VIEW);
  const hasFullAccess = canEditAdministrativeSettings;
  const canViewPto =
    hasFullAccess || hasPermission(PERMISSIONS.EMPLOYEES_VIEW_PTO) || isWorkspaceOwner;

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
      router.push('/employees');
    } finally {
      setLoading(false);
    }
  }, [id, addToast, router]);

  useEffect(() => {
    if (!permLoading) loadData();
  }, [loadData, permLoading]);

  // Load form options when entering edit mode
  useEffect(() => {
    if (editing) {
      Promise.all([
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<EmployeeFormOptionsResponse>>('/api/employees/form-options'),
      ])
        .then(([empRes, formOptionsRes]) => {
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
          addToast('error', 'Failed to load form options');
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

  async function handleDeactivate() {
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

  async function handleReactivate() {
    try {
      await apiPatch(`/api/employees/${id}/reactivate`);
      addToast('success', 'Employee reactivated');
      loadData();
    } catch (error) {
      const message =
        error instanceof ApiError ? error.body.error : 'Failed to reactivate employee';
      addToast('error', message);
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

  if (loading || permLoading) return <PageLoading />;
  if (!employee) {
    return (
      <Card className="text-center">
        <p className="text-text-secondary text-sm">Employee not found</p>
      </Card>
    );
  }

  const accountBadge = getAccountBadge(
    employee.accountStatus ?? (employee.userId ? 'LINKED' : 'NOT_INVITED'),
  );

  // Build action menu items
  const actionItems: { label: string; onClick: () => void; variant?: 'default' | 'danger' }[] = [];
  if (canEditAdministrativeSettings && !editing) {
    actionItems.push({
      label: canEdit ? 'Edit' : 'Edit Administrative Settings',
      onClick: startEditing,
    });
  }
  if (
    canEdit &&
    (employee.accountStatus ?? (employee.userId ? 'LINKED' : 'NOT_INVITED')) !== 'LINKED'
  ) {
    actionItems.push({
      label: employee.accountStatus === 'INVITE_SENT' ? 'Resend Invite' : 'Invite via Email',
      onClick: () => setInviteDialogOpen(true),
    });
  }
  if (canEdit && employee.isActive) {
    actionItems.push({
      label: 'Deactivate',
      onClick: () => setDeactivateDialogOpen(true),
      variant: 'danger',
    });
  }
  if (canEdit && !employee.isActive) {
    actionItems.push({
      label: 'Reactivate',
      onClick: handleReactivate,
    });
  }
  if (canEdit) {
    actionItems.push({
      label: 'Delete',
      onClick: () => setDeleteDialogOpen(true),
      variant: 'danger',
    });
  }

  // Edit form select options
  const supervisorOptions = employees
    .filter((e) => e.id !== parseInt(id))
    .map((emp) => ({ value: String(emp.id), label: getFullName(emp) }));

  const departmentOptions = departments
    .filter((d) => d.isActive)
    .map((d) => ({ value: d.id, label: d.name }));

  const homeBaseOptions = homeBases
    .filter((hb) => hb.isActive)
    .map((hb) => ({ value: hb.id, label: hb.title }));

  const payClassificationOptions = payClassifications
    .filter(
      (pc) => pc.isActive && (!form.defaultHomeBaseId || pc.homeBaseId === form.defaultHomeBaseId),
    )
    .map((pc) => ({ value: pc.id, label: `${pc.title} ($${pc.hourlyRate.toFixed(3)}/hr)` }));

  const benefitsOptions = benefits
    .filter((b) => b.isActive)
    .map((b) => ({ value: b.id, label: b.title }));

  return (
    <div>
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/employees')}
            className="shrink-0 !px-2"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.75 19.5L8.25 12l7.5-7.5"
              />
            </svg>
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-text-primary truncate">
              {employee.name}
              {employee.lastName ? ` ${employee.lastName}` : ''}
            </h1>
            <p className="text-xs text-text-secondary">#{employee.employeeNumber}</p>
          </div>
        </div>
        {actionItems.length > 0 && !editing && <ActionMenu items={actionItems} />}
      </div>

      {editing ? (
        /* Edit Mode */
        <div className="flex flex-col gap-4">
          {canEdit && (
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
              </CardHeader>
              <div className="flex flex-col gap-3">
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
                  type="email"
                  value={form.companyEmail}
                  onChange={(e) => setForm({ ...form, companyEmail: e.target.value })}
                />
                <Input
                  label="Phone Number"
                  type="tel"
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                />
                <SearchableSelect
                  label="Supervisor"
                  value={form.supervisorId}
                  onChange={(val) => setForm({ ...form, supervisorId: val })}
                  options={supervisorOptions}
                  placeholder="None"
                />
                <SearchableSelect
                  label="Department"
                  value={form.departmentId}
                  onChange={(val) => setForm({ ...form, departmentId: val })}
                  options={departmentOptions}
                  placeholder="Select department"
                />
                <div>
                  <label className="text-sm font-medium text-text-primary mb-1.5 block">
                    Pay Type
                  </label>
                  <div className="flex rounded-lg border border-border bg-sidebar p-1">
                    <button
                      type="button"
                      className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
                        form.isHourly === 'true'
                          ? 'bg-white text-text-primary shadow-sm'
                          : 'text-text-secondary'
                      }`}
                      onClick={() => setForm({ ...form, isHourly: 'true' })}
                    >
                      Hourly
                    </button>
                    <button
                      type="button"
                      className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
                        form.isHourly === 'false'
                          ? 'bg-white text-text-primary shadow-sm'
                          : 'text-text-secondary'
                      }`}
                      onClick={() => setForm({ ...form, isHourly: 'false' })}
                    >
                      Salary
                    </button>
                  </div>
                </div>
                {form.isHourly === 'false' && (
                  <Input
                    label="Annual Salary"
                    type="currency"
                    value={form.annualSalary}
                    onChange={(e) => setForm({ ...form, annualSalary: e.target.value })}
                  />
                )}
              </div>
            </Card>
          )}

          {canEditAdministrativeSettings && hasFullAccess && (
            <Card>
              <CardHeader>
                <CardTitle>Classification &amp; Benefits</CardTitle>
              </CardHeader>
              <div className="flex flex-col gap-3">
                {!canEdit && (
                  <SearchableSelect
                    label="Department"
                    value={form.departmentId}
                    onChange={(val) => setForm({ ...form, departmentId: val })}
                    options={departmentOptions}
                    placeholder="Select department"
                  />
                )}
                <SearchableSelect
                  label="Home Base"
                  value={form.defaultHomeBaseId}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      defaultHomeBaseId: val,
                      defaultPayClassificationId: '',
                    })
                  }
                  options={homeBaseOptions}
                  placeholder="None"
                />
                <SearchableSelect
                  label="Pay Classification"
                  value={form.defaultPayClassificationId}
                  onChange={(val) => setForm({ ...form, defaultPayClassificationId: val })}
                  options={payClassificationOptions}
                  placeholder={
                    form.defaultHomeBaseId
                      ? 'Select pay classification'
                      : 'Select a home base first'
                  }
                />
                <SearchableSelect
                  label="Benefits Package"
                  value={form.defaultBenefitsId}
                  onChange={(val) => setForm({ ...form, defaultBenefitsId: val })}
                  options={benefitsOptions}
                  placeholder="None"
                />
                {canEdit && (
                  <>
                    <div>
                      <label className="text-sm font-medium text-text-primary mb-1.5 block">
                        Benefits Applied to PTO
                      </label>
                      <div className="flex rounded-lg border border-border bg-sidebar p-1">
                        <button
                          type="button"
                          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
                            form.benefitsAppliedToPto === 'false'
                              ? 'bg-white text-text-primary shadow-sm'
                              : 'text-text-secondary'
                          }`}
                          onClick={() => setForm({ ...form, benefitsAppliedToPto: 'false' })}
                        >
                          No
                        </button>
                        <button
                          type="button"
                          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
                            form.benefitsAppliedToPto === 'true'
                              ? 'bg-white text-text-primary shadow-sm'
                              : 'text-text-secondary'
                          }`}
                          onClick={() => setForm({ ...form, benefitsAppliedToPto: 'true' })}
                        >
                          Yes
                        </button>
                      </div>
                    </div>
                    <NumericInput
                      label="Workers Comp Rate (%)"
                      mode="decimal"
                      value={form.workersCompRate}
                      onChange={(val) => setForm({ ...form, workersCompRate: val })}
                      placeholder="0.00"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <NumericInput
                        label="2nd Shift Diff (%)"
                        mode="decimal"
                        value={form.shiftDiff2nd}
                        onChange={(val) => setForm({ ...form, shiftDiff2nd: val })}
                        placeholder="0.000"
                      />
                      <NumericInput
                        label="3rd Shift Diff (%)"
                        mode="decimal"
                        value={form.shiftDiff3rd}
                        onChange={(val) => setForm({ ...form, shiftDiff3rd: val })}
                        placeholder="0.000"
                      />
                    </div>
                    <NumericInput
                      label="Additional Hourly Rate"
                      mode="decimal"
                      value={form.additionalHourlyRate}
                      onChange={(val) => setForm({ ...form, additionalHourlyRate: val })}
                      placeholder="0.000"
                    />
                  </>
                )}
              </div>
            </Card>
          )}

          {canEdit && hasFullAccess && (
            <Card>
              <CardHeader>
                <CardTitle>PTO Allocation</CardTitle>
              </CardHeader>
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <NumericInput
                    label="Vacation Hours"
                    mode="decimal"
                    value={form.ptoVacationHours}
                    onChange={(val) => setForm({ ...form, ptoVacationHours: val })}
                    placeholder="0"
                  />
                  <NumericInput
                    label="Holiday Hours"
                    mode="decimal"
                    value={form.ptoHolidayHours}
                    onChange={(val) => setForm({ ...form, ptoHolidayHours: val })}
                    placeholder="0"
                  />
                  <NumericInput
                    label="Sick Hours"
                    mode="decimal"
                    value={form.ptoSickHours}
                    onChange={(val) => setForm({ ...form, ptoSickHours: val })}
                    placeholder="0"
                  />
                  <NumericInput
                    label="Personal Hours"
                    mode="decimal"
                    value={form.ptoPersonalHours}
                    onChange={(val) => setForm({ ...form, ptoPersonalHours: val })}
                    placeholder="0"
                  />
                </div>
              </div>
            </Card>
          )}

          <div className="flex gap-3 pb-4">
            <Button variant="outline" className="flex-1" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleSave}>
              Save Changes
            </Button>
          </div>
        </div>
      ) : (
        /* View Mode */
        <div className="flex flex-col gap-4">
          {/* Details Card */}
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <dl className="flex flex-col gap-3">
              <div>
                <dt className="text-xs text-text-secondary">Email</dt>
                <dd className="text-sm text-text-primary">{employee.companyEmail || '-'}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Phone</dt>
                <dd className="text-sm text-text-primary">{employee.phoneNumber ?? 'N/A'}</dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-text-secondary">Department</dt>
                  <dd className="text-sm mt-0.5">
                    <Badge variant="primary">{employee.departmentName}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Pay Type</dt>
                  <dd className="text-sm mt-0.5">
                    <Badge variant={employee.isHourly ? 'secondary' : 'primary'}>
                      {employee.isHourly ? 'Hourly' : 'Salary'}
                    </Badge>
                  </dd>
                </div>
              </div>
              {hasFullAccess && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs text-text-secondary">Home Base</dt>
                    <dd className="text-sm text-text-primary">
                      {employee.defaultHomeBaseTitle ?? 'Not set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-text-secondary">Pay Classification</dt>
                    <dd className="text-sm text-text-primary">
                      {employee.defaultPayClassificationTitle ?? 'Not set'}
                    </dd>
                  </div>
                </div>
              )}
              {hasFullAccess && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs text-text-secondary">Benefits Package</dt>
                    <dd className="text-sm text-text-primary">
                      {employee.defaultBenefitsTitle ?? 'Not set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-text-secondary">Workers Comp Rate</dt>
                    <dd className="text-sm text-text-primary">
                      {(employee.workersCompRate * 100).toFixed(2)}%
                    </dd>
                  </div>
                </div>
              )}
              <div>
                <dt className="text-xs text-text-secondary">Supervisor</dt>
                <dd className="text-sm text-text-primary">{employee.supervisor?.name ?? 'None'}</dd>
              </div>
              {hasFullAccess && employee.shiftDiff2nd != null && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs text-text-secondary">2nd Shift Diff</dt>
                    <dd className="text-sm text-text-primary">{employee.shiftDiff2nd}%</dd>
                  </div>
                  {employee.shiftDiff3rd != null && (
                    <div>
                      <dt className="text-xs text-text-secondary">3rd Shift Diff</dt>
                      <dd className="text-sm text-text-primary">{employee.shiftDiff3rd}%</dd>
                    </div>
                  )}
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-text-secondary">Status</dt>
                  <dd className="text-sm mt-0.5">
                    <Badge variant={employee.isActive ? 'success' : 'default'}>
                      {employee.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Account</dt>
                  <dd className="text-sm mt-0.5">
                    <Badge variant={accountBadge.variant}>{accountBadge.label}</Badge>
                  </dd>
                </div>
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

          {/* PTO Balance Card */}
          {canViewPto && ptoBalance && (
            <Card>
              <CardHeader>
                <CardTitle>PTO Balance</CardTitle>
              </CardHeader>
              <div className="grid grid-cols-2 gap-3">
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

      {/* Invite Dialog */}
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
            placeholder="employee@company.com"
          />
          <div className="flex gap-3">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setInviteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={inviting} onClick={handleInvite}>
              Send Invite
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Deactivate Confirmation */}
      <ConfirmDialog
        open={deactivateDialogOpen}
        onClose={() => setDeactivateDialogOpen(false)}
        onConfirm={handleDeactivate}
        title="Deactivate Employee"
        message={`Are you sure you want to deactivate ${employee.name}? They will be moved to the inactive list and will no longer appear in active employee views.`}
        confirmLabel="Deactivate"
        loading={deactivatingEmployee}
      />

      {/* Delete Confirmation */}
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
