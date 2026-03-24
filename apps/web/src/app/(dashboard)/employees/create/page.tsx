'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import type {
  CreateEmployeeRequest,
  EmployeeLookupItem,
  EmployeeFormOptionsResponse,
  HomeBaseResponse,
  PayClassificationResponse,
  BenefitsResponse,
  ApiSuccessResponse,
  DepartmentResponse,
} from '@spectra/shared';

export default function CreateEmployeePage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [homeBases, setHomeBases] = useState<HomeBaseResponse[]>([]);
  const [payClassifications, setPayClassifications] = useState<PayClassificationResponse[]>([]);
  const [benefits, setBenefits] = useState<BenefitsResponse[]>([]);
  const [departments, setDepartments] = useState<DepartmentResponse[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    lastName: '',
    employeeNumber: '',
    companyEmail: '',
    phoneNumber: '',
    supervisorId: '',
    isHourly: 'true',
    isProjectManager: false,
    departmentId: '',
    workersCompRate: '',
    annualSalary: '',
    ptoVacationHours: '',
    ptoHolidayHours: '',
    ptoSickHours: '',
    ptoPersonalHours: '',
    ptoVacationDays: '',
    ptoHolidayDays: '',
    ptoSickDays: '',
    ptoPersonalDays: '',
    defaultHomeBaseId: '',
    defaultPayClassificationId: '',
    defaultBenefitsId: '',
    benefitsAppliedToPto: 'false',
    shiftDiff2nd: '',
    shiftDiff3rd: '',
  });

  useEffect(() => {
    Promise.all([
      apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      apiGet<ApiSuccessResponse<EmployeeFormOptionsResponse>>('/api/employees/form-options'),
    ])
      .then(([empRes, formOptionsRes]) => {
        setEmployees(empRes.data);
        setHomeBases(formOptionsRes.data.homeBases);
        setPayClassifications(formOptionsRes.data.payClassifications);
        setBenefits(formOptionsRes.data.benefits);
        setDepartments(formOptionsRes.data.departments);
      })
      .catch(() => addToast('error', 'Failed to load form data'))
      .finally(() => setLoading(false));
  }, [addToast]);

  function updateForm(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
    setSubmitError(null);
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!form.name.trim()) newErrors.name = 'Name is required';
    if (!form.employeeNumber.trim()) newErrors.employeeNumber = 'Employee number is required';
    if (form.companyEmail.trim() && !/\S+@\S+\.\S+/.test(form.companyEmail))
      newErrors.companyEmail = 'Invalid email format';
    if (!form.departmentId) newErrors.departmentId = 'Department is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setSubmitError(null);

    const payload: CreateEmployeeRequest = {
      name: form.name,
      lastName: form.lastName?.trim() || null,
      employeeNumber: form.employeeNumber,
      companyEmail: form.companyEmail.trim() || null,
      phoneNumber: form.phoneNumber.trim() || null,
      supervisorId: form.supervisorId ? parseInt(form.supervisorId) : null,
      isHourly: form.isHourly === 'true',
      isProjectManager: form.isProjectManager,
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
      isActive: true,
    };

    try {
      await apiPost('/api/employees', payload);
      addToast('success', 'Employee created successfully');
      router.push('/employees');
    } catch (error) {
      const message = error instanceof ApiError ? error.body.error : 'Failed to create employee';
      setSubmitError(message);
      if (error instanceof ApiError) {
        addToast('error', error.body.error);
      } else {
        addToast('error', 'Failed to create employee');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-4">
          &larr; Back
        </Button>
        <h1 className="text-2xl font-bold text-text-primary">Create Employee</h1>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Card>
          <CardTitle>Basic Information</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="First Name"
              value={form.name}
              onChange={(e) => updateForm('name', e.target.value)}
              error={errors.name}
            />
            <Input
              label="Last Name"
              value={form.lastName ?? ''}
              onChange={(e) => updateForm('lastName', e.target.value)}
              required
            />
            <Input
              label="Employee Number"
              value={form.employeeNumber}
              onChange={(e) => updateForm('employeeNumber', e.target.value)}
              error={errors.employeeNumber}
              required
            />
            <Input
              label="Email"
              type="email"
              value={form.companyEmail}
              onChange={(e) => updateForm('companyEmail', e.target.value)}
              error={errors.companyEmail}
            />
            <Input
              label="Phone Number"
              type="tel"
              value={form.phoneNumber}
              onChange={(e) => updateForm('phoneNumber', e.target.value)}
            />
            <Select
              label="Supervisor"
              value={form.supervisorId}
              onChange={(e) => updateForm('supervisorId', e.target.value)}
              options={employees.map((emp) => ({
                value: String(emp.id),
                label: `${getFullName(emp)} (${emp.employeeNumber})`,
              }))}
              placeholder="None"
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Compensation</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Department"
              value={form.departmentId}
              onChange={(e) => updateForm('departmentId', e.target.value)}
              error={errors.departmentId}
              options={departments
                .filter((d) => d.isActive)
                .map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Select department"
            />
            <Select
              label="Pay Type"
              value={form.isHourly}
              onChange={(e) => updateForm('isHourly', e.target.value)}
              options={[
                { value: 'true', label: 'Hourly' },
                { value: 'false', label: 'Salary' },
              ]}
            />
            <div className="flex items-center pt-6">
              <Checkbox
                checked={form.isProjectManager}
                onChange={(checked) => setForm((prev) => ({ ...prev, isProjectManager: checked }))}
                label="Project Manager"
              />
            </div>
            {form.isHourly === 'false' && (
              <Input
                label="Annual Salary"
                type="currency"
                value={form.annualSalary}
                onChange={(e) => updateForm('annualSalary', e.target.value)}
              />
            )}
            <Input
              label="Workers Comp Rate (%)"
              type="number"
              step="0.01"
              value={form.workersCompRate}
              onChange={(e) => updateForm('workersCompRate', e.target.value)}
            />
            <Input
              label="2nd Shift Differential (%)"
              type="number"
              step="0.001"
              value={form.shiftDiff2nd}
              onChange={(e) => updateForm('shiftDiff2nd', e.target.value)}
            />
            <Input
              label="3rd Shift Differential (%)"
              type="number"
              step="0.001"
              value={form.shiftDiff3rd}
              onChange={(e) => updateForm('shiftDiff3rd', e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>PTO Allocation</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Vacation Hours"
              type="number"
              value={form.ptoVacationHours}
              onChange={(e) => updateForm('ptoVacationHours', e.target.value)}
            />
            <Input
              label="Holiday Hours"
              type="number"
              value={form.ptoHolidayHours}
              onChange={(e) => updateForm('ptoHolidayHours', e.target.value)}
            />
            <Input
              label="Sick Hours"
              type="number"
              value={form.ptoSickHours}
              onChange={(e) => updateForm('ptoSickHours', e.target.value)}
            />
            <Input
              label="Personal Hours"
              type="number"
              value={form.ptoPersonalHours}
              onChange={(e) => updateForm('ptoPersonalHours', e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Classification &amp; Benefits</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Home Base"
              value={form.defaultHomeBaseId}
              onChange={(e) => {
                updateForm('defaultHomeBaseId', e.target.value);
                updateForm('defaultPayClassificationId', '');
              }}
              options={homeBases
                .filter((hb) => hb.isActive)
                .map((hb) => ({ value: hb.id, label: hb.title }))}
              placeholder="Select home base"
            />
            <Select
              label="Pay Classification"
              value={form.defaultPayClassificationId}
              onChange={(e) => updateForm('defaultPayClassificationId', e.target.value)}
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
                form.defaultHomeBaseId ? 'Select pay classification' : 'Select a home base first'
              }
            />
            <Select
              label="Benefits Package"
              value={form.defaultBenefitsId}
              onChange={(e) => updateForm('defaultBenefitsId', e.target.value)}
              options={benefits
                .filter((b) => b.isActive)
                .map((b) => ({ value: b.id, label: b.title }))}
              placeholder="Select benefits"
            />
            <Select
              label="Apply Benefits to PTO"
              value={form.benefitsAppliedToPto}
              onChange={(e) => updateForm('benefitsAppliedToPto', e.target.value)}
              options={[
                { value: 'false', label: 'No' },
                { value: 'true', label: 'Yes' },
              ]}
            />
          </div>
        </Card>

        {submitError ? <p className="text-sm text-danger">{submitError}</p> : null}

        <div className="flex items-center gap-3">
          <Button type="submit" loading={submitting}>
            Create Employee
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
