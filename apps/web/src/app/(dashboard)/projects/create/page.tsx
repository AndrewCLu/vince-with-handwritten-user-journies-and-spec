'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiGet, apiPost, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { Card, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { getFullName } from '@spectra/shared';
import type { EmployeeLookupItem, CreateProjectRequest, ApiSuccessResponse } from '@spectra/shared';

export default function CreateProjectPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetCustomerId = searchParams.get('customerId') || '';
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    name: '',
    jobNumber: '',
    customerId: presetCustomerId,
    siteAddress: '',
    billingAddress: '',
    startDate: '',
    completionDeadline: '',
    overhead: '',
    markup: '',
    projectManagerId: '',
    estimator: '',
    estimateNumber: '',
    estimateMaterialAmount: '',
    estimateSubcontractorAmount: '',
    estimateRentalAmount: '',
    estimateToolsGeneralAmount: '',
    dateAwarded: '',
    jobStatus: 'ACTIVE',
    customerPoNumber: '',
    generalContractor: '',
    generalContractorJobNumber: '',
    generalContractorOfficePhoneNumber: '',
    generalContractorProjectManager: '',
    generalContractorProjectManagerCellNumber: '',
    generalContractorSuperIntendent: '',
    generalContractorSuperIntendentCellNumber: '',
    projectBidAmount: '',
    bidAverageHourlyRate: '',
    bidTotalHours: '',
    isRecurringBilling: 'false',
    pencilCopyMonthlyDate: '',
    invoiceMonthlyDate: '',
  });

  useEffect(() => {
    const promises: Promise<unknown>[] = [
      apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>(
        '/api/employees/lookup?isProjectManager=true',
      ),
    ];
    if (presetCustomerId) {
      promises.push(
        apiGet<ApiSuccessResponse<{ name: string }>>(`/api/customers/${presetCustomerId}`),
      );
    }
    Promise.all(promises)
      .then(([empRes, custRes]) => {
        setEmployees((empRes as ApiSuccessResponse<EmployeeLookupItem[]>).data);
        if (custRes) {
          setCustomerName((custRes as ApiSuccessResponse<{ name: string }>).data.name);
        }
      })
      .catch(() => addToast('error', 'Failed to load form data'))
      .finally(() => setLoading(false));
  }, [addToast, presetCustomerId]);

  function updateForm(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!form.name.trim()) newErrors.name = 'Project name is required';
    if (!form.jobNumber.trim()) newErrors.jobNumber = 'Job number is required';
    if (!form.customerId) newErrors.customerId = 'Customer is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  if (!presetCustomerId) {
    return (
      <div>
        <Button variant="ghost" onClick={() => router.back()} className="mb-4">
          &larr; Back
        </Button>
        <p className="text-text-secondary">Please create a project from a customer&apos;s page.</p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);

    const payload: CreateProjectRequest = {
      name: form.name,
      jobNumber: form.jobNumber,
      customerId: parseInt(form.customerId),
      siteAddress: form.siteAddress || null,
      billingAddress: form.billingAddress || null,
      startDate: form.startDate || null,
      completionDeadline: form.completionDeadline || null,
      overhead: form.overhead || null,
      markup: form.markup || null,
      projectManagerId: form.projectManagerId ? parseInt(form.projectManagerId) : null,
      estimator: form.estimator || null,
      estimateNumber: form.estimateNumber || null,
      estimateMaterialAmount: form.estimateMaterialAmount
        ? parseFloat(form.estimateMaterialAmount)
        : null,
      estimateSubcontractorAmount: form.estimateSubcontractorAmount
        ? parseFloat(form.estimateSubcontractorAmount)
        : null,
      estimateRentalAmount: form.estimateRentalAmount
        ? parseFloat(form.estimateRentalAmount)
        : null,
      estimateToolsGeneralAmount: form.estimateToolsGeneralAmount
        ? parseFloat(form.estimateToolsGeneralAmount)
        : null,
      dateAwarded: form.dateAwarded || null,
      jobStatus: (form.jobStatus as 'ACTIVE' | 'COMPLETED' | 'CANCELLED') || 'ACTIVE',
      customerPoNumber: form.customerPoNumber || null,
      generalContractor: form.generalContractor || null,
      generalContractorJobNumber: form.generalContractorJobNumber || null,
      generalContractorOfficePhoneNumber: form.generalContractorOfficePhoneNumber || null,
      generalContractorProjectManager: form.generalContractorProjectManager || null,
      generalContractorProjectManagerCellNumber:
        form.generalContractorProjectManagerCellNumber || null,
      generalContractorSuperIntendent: form.generalContractorSuperIntendent || null,
      generalContractorSuperIntendentCellNumber:
        form.generalContractorSuperIntendentCellNumber || null,
      projectBidAmount: form.projectBidAmount ? parseFloat(form.projectBidAmount) : null,
      bidAverageHourlyRate: form.bidAverageHourlyRate
        ? parseFloat(form.bidAverageHourlyRate)
        : null,
      bidTotalHours: form.bidTotalHours ? parseFloat(form.bidTotalHours) : null,
      isRecurringBilling: form.isRecurringBilling === 'true',
      pencilCopyMonthlyDate: form.pencilCopyMonthlyDate
        ? parseInt(form.pencilCopyMonthlyDate)
        : null,
      invoiceMonthlyDate: form.invoiceMonthlyDate ? parseInt(form.invoiceMonthlyDate) : null,
    };

    try {
      await apiPost('/api/projects', payload);
      addToast('success', 'Project created successfully');
      router.push(`/projects/customers/${presetCustomerId}`);
    } catch (error) {
      if (error instanceof ApiError) {
        const details = error.body.details as
          | { fieldErrors?: Record<string, string[]>; formErrors?: string[] }
          | undefined;
        if (details?.fieldErrors) {
          const newErrors: Record<string, string> = {};
          for (const [field, messages] of Object.entries(details.fieldErrors)) {
            if (messages.length > 0) {
              newErrors[field] = messages[0];
            }
          }
          setErrors((prev) => ({ ...prev, ...newErrors }));
        }
        addToast('error', error.body.error);
      } else {
        addToast('error', 'Failed to create project');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <Button variant="ghost" onClick={() => router.back()} className="mb-4">
        &larr; Back
      </Button>
      <h1 className="mb-6 text-2xl font-bold text-text-primary">Create Project</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Card>
          <CardTitle>Basic Information</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Project Name"
              value={form.name}
              onChange={(e) => updateForm('name', e.target.value)}
              error={errors.name}
              required
            />
            <Input
              label="Job Number"
              value={form.jobNumber}
              onChange={(e) => updateForm('jobNumber', e.target.value)}
              error={errors.jobNumber}
              required
            />
            <div>
              <label className="mb-1 block text-sm font-medium text-text-primary">Customer</label>
              <p className="text-sm text-text-secondary">{customerName}</p>
            </div>
            <Select
              label="Project Manager"
              value={form.projectManagerId}
              onChange={(e) => updateForm('projectManagerId', e.target.value)}
              options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
              placeholder="Select PM"
            />
            <Input
              label="Estimator"
              value={form.estimator}
              onChange={(e) => updateForm('estimator', e.target.value)}
            />
            <Select
              label="Job Status"
              value={form.jobStatus}
              onChange={(e) => updateForm('jobStatus', e.target.value)}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'COMPLETED', label: 'Completed' },
                { value: 'CANCELLED', label: 'Cancelled' },
              ]}
            />
            <Input
              label="Customer PO #"
              value={form.customerPoNumber}
              onChange={(e) => updateForm('customerPoNumber', e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Addresses</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Site Address"
              value={form.siteAddress}
              onChange={(e) => updateForm('siteAddress', e.target.value)}
            />
            <Input
              label="Billing Address"
              value={form.billingAddress}
              onChange={(e) => updateForm('billingAddress', e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Dates</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateInput
              label="Start Date"
              value={form.startDate}
              onChange={(e) => updateForm('startDate', e.target.value)}
            />
            <DateInput
              label="Completion Deadline"
              value={form.completionDeadline}
              onChange={(e) => updateForm('completionDeadline', e.target.value)}
            />
            <DateInput
              label="Date Awarded"
              value={form.dateAwarded}
              onChange={(e) => updateForm('dateAwarded', e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Financial</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Estimate Number"
              value={form.estimateNumber}
              onChange={(e) => updateForm('estimateNumber', e.target.value)}
            />
            <Input
              label="Estimate Amount"
              type="currency"
              step="0.01"
              value={form.projectBidAmount}
              onChange={(e) => updateForm('projectBidAmount', e.target.value)}
            />
            <Input
              label="Estimate Material Amount"
              type="currency"
              step="0.01"
              value={form.estimateMaterialAmount}
              onChange={(e) => updateForm('estimateMaterialAmount', e.target.value)}
            />
            <Input
              label="Estimate Subcontractor Amount"
              type="currency"
              step="0.01"
              value={form.estimateSubcontractorAmount}
              onChange={(e) => updateForm('estimateSubcontractorAmount', e.target.value)}
            />
            <Input
              label="Estimate Rental Amount"
              type="currency"
              step="0.01"
              value={form.estimateRentalAmount}
              onChange={(e) => updateForm('estimateRentalAmount', e.target.value)}
            />
            <Input
              label="Estimate Tools/General Amount"
              type="currency"
              step="0.01"
              value={form.estimateToolsGeneralAmount}
              onChange={(e) => updateForm('estimateToolsGeneralAmount', e.target.value)}
            />
            <Input
              label="Bid Avg Hourly Rate"
              type="currency"
              step="0.01"
              value={form.bidAverageHourlyRate}
              onChange={(e) => updateForm('bidAverageHourlyRate', e.target.value)}
            />
            <Input
              label="Bid Total Hours"
              type="number"
              value={form.bidTotalHours}
              onChange={(e) => updateForm('bidTotalHours', e.target.value)}
            />
            <Input
              label="Overhead"
              value={form.overhead}
              onChange={(e) => updateForm('overhead', e.target.value)}
            />
            <Input
              label="Markup"
              value={form.markup}
              onChange={(e) => updateForm('markup', e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>General Contractor</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="GC Name"
              value={form.generalContractor}
              onChange={(e) => updateForm('generalContractor', e.target.value)}
            />
            <Input
              label="GC Job #"
              value={form.generalContractorJobNumber}
              onChange={(e) => updateForm('generalContractorJobNumber', e.target.value)}
            />
            <Input
              label="GC Office Phone"
              value={form.generalContractorOfficePhoneNumber}
              onChange={(e) => updateForm('generalContractorOfficePhoneNumber', e.target.value)}
            />
            <Input
              label="GC Project Manager"
              value={form.generalContractorProjectManager}
              onChange={(e) => updateForm('generalContractorProjectManager', e.target.value)}
            />
            <Input
              label="GC PM Cell"
              value={form.generalContractorProjectManagerCellNumber}
              onChange={(e) =>
                updateForm('generalContractorProjectManagerCellNumber', e.target.value)
              }
            />
            <Input
              label="GC Superintendent"
              value={form.generalContractorSuperIntendent}
              onChange={(e) => updateForm('generalContractorSuperIntendent', e.target.value)}
            />
            <Input
              label="GC Super. Cell"
              value={form.generalContractorSuperIntendentCellNumber}
              onChange={(e) =>
                updateForm('generalContractorSuperIntendentCellNumber', e.target.value)
              }
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Billing</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Recurring Billing"
              value={form.isRecurringBilling}
              onChange={(e) => updateForm('isRecurringBilling', e.target.value)}
              options={[
                { value: 'false', label: 'No' },
                { value: 'true', label: 'Yes' },
              ]}
            />
            {form.isRecurringBilling === 'true' && (
              <>
                <Input
                  label="Pencil Copy Monthly Date (1-31)"
                  type="number"
                  min="1"
                  max="31"
                  value={form.pencilCopyMonthlyDate}
                  onChange={(e) => updateForm('pencilCopyMonthlyDate', e.target.value)}
                />
                <Input
                  label="Invoice Monthly Date (1-31)"
                  type="number"
                  min="1"
                  max="31"
                  value={form.invoiceMonthlyDate}
                  onChange={(e) => updateForm('invoiceMonthlyDate', e.target.value)}
                />
              </>
            )}
          </div>
        </Card>

        <div className="flex items-center gap-3">
          <Button type="submit" loading={submitting}>
            Create Project
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
