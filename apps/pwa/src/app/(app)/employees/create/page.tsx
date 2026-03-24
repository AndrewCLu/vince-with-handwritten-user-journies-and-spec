'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumericInput } from '@/components/ui/numeric-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import type {
  CreateEmployeeRequest,
  EmployeeLookupItem,
  EmployeeFormOptionsResponse,
  HomeBaseResponse,
  PayClassificationResponse,
  BenefitsResponse,
  DepartmentResponse,
  ApiSuccessResponse,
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

  const [form, setForm] = useState({
    name: '',
    lastName: '',
    employeeNumber: '',
    companyEmail: '',
    phoneNumber: '',
    supervisorId: '',
    isHourly: 'true',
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

  async function handleSubmit() {
    if (!validate()) return;
    setSubmitting(true);

    const payload: CreateEmployeeRequest = {
      name: form.name,
      lastName: form.lastName?.trim() || null,
      employeeNumber: form.employeeNumber,
      companyEmail: form.companyEmail.trim() || null,
      phoneNumber: form.phoneNumber.trim() || null,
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
      isActive: true,
    };

    try {
      await apiPost('/api/employees', payload);
      addToast('success', 'Employee created successfully');
      router.push('/employees');
    } catch (error) {
      const message = error instanceof ApiError ? error.body.error : 'Failed to create employee';
      addToast('error', message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  const supervisorOptions = employees.map((emp) => ({
    value: String(emp.id),
    label: `${getFullName(emp)} (${emp.employeeNumber})`,
  }));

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
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">New Employee</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/employees')}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {/* Basic Information */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-3">
            <Input
              label="First Name"
              value={form.name}
              onChange={(e) => updateForm('name', e.target.value)}
              error={errors.name}
              required
            />
            <Input
              label="Last Name"
              value={form.lastName}
              onChange={(e) => updateForm('lastName', e.target.value)}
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
            <SearchableSelect
              label="Supervisor"
              value={form.supervisorId}
              onChange={(val) => updateForm('supervisorId', val)}
              options={supervisorOptions}
              placeholder="None"
            />
            <SearchableSelect
              label="Department"
              value={form.departmentId}
              onChange={(val) => updateForm('departmentId', val)}
              options={departmentOptions}
              placeholder="Select department"
              error={errors.departmentId}
            />
          </div>
        </Card>

        {/* Compensation */}
        <Card>
          <CardHeader>
            <CardTitle>Compensation</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-3">
            <div>
              <label className="text-sm font-medium text-text-primary mb-1.5 block">Pay Type</label>
              <div className="flex rounded-lg border border-border bg-sidebar p-1">
                <button
                  type="button"
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
                    form.isHourly === 'true'
                      ? 'bg-white text-text-primary shadow-sm'
                      : 'text-text-secondary'
                  }`}
                  onClick={() => updateForm('isHourly', 'true')}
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
                  onClick={() => updateForm('isHourly', 'false')}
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
                onChange={(e) => updateForm('annualSalary', e.target.value)}
              />
            )}
            <NumericInput
              label="Workers Comp Rate (%)"
              mode="decimal"
              value={form.workersCompRate}
              onChange={(val) => updateForm('workersCompRate', val)}
              placeholder="0.00"
            />
            <div className="grid grid-cols-2 gap-3">
              <NumericInput
                label="2nd Shift Diff (%)"
                mode="decimal"
                value={form.shiftDiff2nd}
                onChange={(val) => updateForm('shiftDiff2nd', val)}
                placeholder="0.000"
              />
              <NumericInput
                label="3rd Shift Diff (%)"
                mode="decimal"
                value={form.shiftDiff3rd}
                onChange={(val) => updateForm('shiftDiff3rd', val)}
                placeholder="0.000"
              />
            </div>
          </div>
        </Card>

        {/* PTO Allocation */}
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
                onChange={(val) => updateForm('ptoVacationHours', val)}
                placeholder="0"
              />
              <NumericInput
                label="Holiday Hours"
                mode="decimal"
                value={form.ptoHolidayHours}
                onChange={(val) => updateForm('ptoHolidayHours', val)}
                placeholder="0"
              />
              <NumericInput
                label="Sick Hours"
                mode="decimal"
                value={form.ptoSickHours}
                onChange={(val) => updateForm('ptoSickHours', val)}
                placeholder="0"
              />
              <NumericInput
                label="Personal Hours"
                mode="decimal"
                value={form.ptoPersonalHours}
                onChange={(val) => updateForm('ptoPersonalHours', val)}
                placeholder="0"
              />
            </div>
          </div>
        </Card>

        {/* Classification & Benefits */}
        <Card>
          <CardHeader>
            <CardTitle>Classification &amp; Benefits</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-3">
            <SearchableSelect
              label="Home Base"
              value={form.defaultHomeBaseId}
              onChange={(val) => {
                updateForm('defaultHomeBaseId', val);
                updateForm('defaultPayClassificationId', '');
              }}
              options={homeBaseOptions}
              placeholder="Select home base"
            />
            <SearchableSelect
              label="Pay Classification"
              value={form.defaultPayClassificationId}
              onChange={(val) => updateForm('defaultPayClassificationId', val)}
              options={payClassificationOptions}
              placeholder={
                form.defaultHomeBaseId ? 'Select pay classification' : 'Select a home base first'
              }
            />
            <SearchableSelect
              label="Benefits Package"
              value={form.defaultBenefitsId}
              onChange={(val) => updateForm('defaultBenefitsId', val)}
              options={benefitsOptions}
              placeholder="Select benefits"
            />
            <div>
              <label className="text-sm font-medium text-text-primary mb-1.5 block">
                Apply Benefits to PTO
              </label>
              <div className="flex rounded-lg border border-border bg-sidebar p-1">
                <button
                  type="button"
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
                    form.benefitsAppliedToPto === 'false'
                      ? 'bg-white text-text-primary shadow-sm'
                      : 'text-text-secondary'
                  }`}
                  onClick={() => updateForm('benefitsAppliedToPto', 'false')}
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
                  onClick={() => updateForm('benefitsAppliedToPto', 'true')}
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        </Card>

        {/* Submit */}
        <div className="flex gap-3 pb-4">
          <Button variant="outline" className="flex-1" onClick={() => router.push('/employees')}>
            Cancel
          </Button>
          <Button className="flex-1" loading={submitting} onClick={handleSubmit}>
            Create Employee
          </Button>
        </div>
      </div>
    </div>
  );
}
