'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPost } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { isOfflineError, queueOfflineSubmission } from '@/lib/offline-submissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { NumericInput } from '@/components/ui/numeric-input';
import { Select } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { FileUpload } from '@/components/ui/file-upload';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatCurrency } from '@/lib/utils';
import type {
  ProjectListItem,
  EmployeeLookupItem,
  ApiSuccessResponse,
  ExtractReceiptResponse,
  ExpenseCategory,
  CommittedCostResponse,
  ExpenseCategoryResponse,
} from '@spectra/shared';
import {
  MAX_EXPENSE_VENDOR_LENGTH,
  isValidIsoDateString,
  EXPENSE_CATEGORY_API_PATH,
  EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST,
} from '@spectra/shared';

export default function NewExpensePage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { employeeId: myEmployeeId, loading: permLoading } = usePermissions();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryResponse[]>([]);
  const [committedCosts, setCommittedCosts] = useState<CommittedCostResponse[]>([]);
  const [customerId, setCustomerId] = useState('');

  const [form, setForm] = useState({
    categoryId: '',
    projectId: '',
    employeeId: '',
    date: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`,
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    receiptUrl: null as string | null,
    applyToCommittedCost: false,
    committedCostEntryId: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  function normalizeExpenseDate(value: string): string {
    return isValidIsoDateString(value) ? value : '';
  }

  function handleVendorInputChange(rawValue: string) {
    if (rawValue.length > MAX_EXPENSE_VENDOR_LENGTH) {
      addToast('error', `Vendor must be at most ${MAX_EXPENSE_VENDOR_LENGTH} characters`);
    }

    setForm((prev) => ({
      ...prev,
      vendor: rawValue.slice(0, MAX_EXPENSE_VENDOR_LENGTH),
    }));
  }

  const fetchData = useCallback(async () => {
    try {
      const [projRes, empRes, catRes] = await Promise.all([
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories'),
      ]);
      setProjects(projRes.data);
      setEmployees(empRes.data);
      setCategories(catRes.data);
      // Default to first category (typically 'material')
      const defaultCat = catRes.data.find((c) => c.entryType === 'material') ?? catRes.data[0];
      setForm((prev) => ({
        ...prev,
        ...(defaultCat && !prev.categoryId ? { categoryId: defaultCat.id } : {}),
        ...(myEmployeeId ? { employeeId: String(myEmployeeId) } : {}),
      }));
    } catch {
      addToast('error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [addToast, myEmployeeId]);

  useEffect(() => {
    if (!permLoading) fetchData();
  }, [fetchData, permLoading]);

  // Load committed costs when project changes
  useEffect(() => {
    if (!form.projectId) {
      setCommittedCosts([]);
      return;
    }
    apiGet<ApiSuccessResponse<CommittedCostResponse[]>>('/api/committed-costs', {
      projectId: form.projectId,
    })
      .then((res) => setCommittedCosts(res.data))
      .catch(() => setCommittedCosts([]));
  }, [form.projectId]);

  async function handleExpenseOcr(fileKey: string) {
    try {
      const { data } = await apiPost<{ data: ExtractReceiptResponse }>('/api/ocr/extract-receipt', {
        fileUrl: fileKey,
      });
      setForm((prev) => ({
        ...prev,
        ...(data.vendor && data.confidence.vendor > 0.7 && !prev.vendor
          ? { vendor: data.vendor }
          : {}),
        ...(data.amount && data.confidence.amount > 0.7 && !prev.amount
          ? { amount: String(data.amount) }
          : {}),
        ...(data.date && data.confidence.date > 0.7 && !prev.date ? { date: data.date } : {}),
        ...(data.poNumber && data.confidence.poNumber > 0.7 && !prev.poNumber
          ? { poNumber: data.poNumber }
          : {}),
      }));
    } catch {
      /* OCR is best-effort */
    }
  }

  // Resolve the selected category object from the categories list
  const selectedCategory = categories.find((c) => c.id === form.categoryId) ?? null;
  const selectedEntryType = (selectedCategory?.entryType ?? null) as ExpenseCategory | null;

  async function handleCreate(isDraft = false) {
    const trimmedVendor = form.vendor.trim();
    const parsedAmount = Number.parseFloat(form.amount);
    const newErrors: Record<string, string> = {};

    if (trimmedVendor.length > MAX_EXPENSE_VENDOR_LENGTH) {
      newErrors.vendor = `Vendor must be at most ${MAX_EXPENSE_VENDOR_LENGTH} characters`;
    }
    // Custom categories (no entryType) make project optional; system categories other than material require a project
    const projectRequired = selectedEntryType !== null && selectedEntryType !== 'material';
    if (projectRequired && !form.projectId) {
      newErrors.projectId = 'Project is required for this category';
    }
    if (!isDraft) {
      if (!form.date) {
        newErrors.date = 'Date is required';
      }
      if (!trimmedVendor) {
        newErrors.vendor = newErrors.vendor || 'Vendor is required';
      }
      if (!form.amount) {
        newErrors.amount = 'Amount is required';
      }
    }
    if (form.date && !isValidIsoDateString(form.date)) {
      newErrors.date = 'Please enter a valid date';
    }
    if (form.amount && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      newErrors.amount = 'Please enter a valid amount greater than 0';
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    const committedCostId =
      form.applyToCommittedCost && form.committedCostEntryId ? form.committedCostEntryId : null;

    const base: Record<string, unknown> = {
      projectId: form.projectId ? Number.parseInt(form.projectId, 10) : null,
      ...(form.employeeId ? { employeeId: Number.parseInt(form.employeeId, 10) } : {}),
      amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
      poNumber: form.poNumber || null,
      description: form.description.trim() || null,
      receiptUrl: form.receiptUrl,
    };

    let payload: Record<string, unknown>;
    let apiPath: string;

    if (selectedEntryType === null) {
      // Custom category -- route to material-entries with expenseCategoryId
      payload = {
        ...base,
        vendor: trimmedVendor,
        date: form.date,
        expenseCategoryId: form.categoryId,
      };
      apiPath = '/api/material-entries';
    } else if (selectedEntryType === 'subcontractor') {
      payload = {
        ...base,
        subcontractorName: trimmedVendor,
        date: form.date || null,
        ...(EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[selectedEntryType]
          ? { committedCostEntryId: committedCostId }
          : {}),
      };
      apiPath = EXPENSE_CATEGORY_API_PATH[selectedEntryType];
    } else {
      payload = {
        ...base,
        vendor: trimmedVendor,
        date: form.date,
        ...(EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[selectedEntryType]
          ? { committedCostEntryId: committedCostId }
          : {}),
      };
      apiPath = EXPENSE_CATEGORY_API_PATH[selectedEntryType];
    }

    payload.isDraft = isDraft;

    setSubmitting(true);
    try {
      await apiPost(apiPath, payload);
      addToast('success', isDraft ? 'Draft saved' : 'Expense created');
      router.push('/expenses');
    } catch (error) {
      if (isOfflineError(error)) {
        const queued = queueOfflineSubmission({
          type: 'create-material-entry',
          payload,
        });
        addToast(
          'info',
          queued
            ? isDraft
              ? 'You are offline. Expense draft saved locally and will sync when you reconnect.'
              : 'You are offline. Expense saved locally and will sync when you reconnect.'
            : 'You are offline. This expense is already queued and will sync when you reconnect.',
        );
        return;
      }

      addToast('error', 'Failed to create expense');
    } finally {
      setSubmitting(false);
    }
  }

  const activeProjects = projects.filter(
    (p) => !p.isCompleted && p.customerIsActive && p.jobStatus !== 'CANCELLED',
  );
  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([id, name]) => ({
    value: String(id),
    label: name,
  }));
  const filteredProjects = customerId
    ? activeProjects.filter((p) => p.customerId === parseInt(customerId))
    : activeProjects;
  const projectOptions = filteredProjects.map((p) => ({
    value: String(p.id),
    label: `${p.jobNumber} - ${p.name}`,
  }));

  const employeeOptions = employees.map((e) => ({
    value: String(e.id),
    label: `${getFullName(e)} (${e.employeeNumber})`,
  }));

  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));

  const supportsCommittedCost =
    selectedEntryType !== null &&
    EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[selectedEntryType] &&
    !!form.projectId;

  // Determine labels based on selected category
  const isSubcontractor = selectedEntryType === 'subcontractor';
  const isCustomCategory = selectedEntryType === null;
  const isMaterial = selectedEntryType === 'material';
  const projectLabel = isMaterial || isCustomCategory ? 'Project (optional)' : 'Project';

  if (loading || permLoading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">New Expense</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/expenses')}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex flex-col gap-3">
            <Select
              label="Cost Category"
              value={form.categoryId}
              onChange={(e) => {
                setForm((prev) => ({
                  ...prev,
                  categoryId: e.target.value,
                  applyToCommittedCost: false,
                  committedCostEntryId: '',
                }));
              }}
              options={categoryOptions}
            />
            <FileUpload
              label="Receipt"
              folder="expenses"
              accept="image/*,.pdf"
              value={form.receiptUrl}
              onChange={(v) => setForm({ ...form, receiptUrl: v as string | null })}
              onUploaded={handleExpenseOcr}
            />
            <SearchableSelect
              label="Employee"
              value={form.employeeId}
              onChange={(val) => setForm({ ...form, employeeId: val })}
              options={employeeOptions}
              placeholder="Select employee"
            />
            <SearchableSelect
              label="Customer"
              value={customerId}
              onChange={(val) => {
                setCustomerId(val);
                setForm({
                  ...form,
                  projectId: '',
                  applyToCommittedCost: false,
                  committedCostEntryId: '',
                });
              }}
              options={customerOptions}
              placeholder="Select customer"
            />
            <SearchableSelect
              label={projectLabel}
              value={form.projectId}
              onChange={(val) => {
                setForm({
                  ...form,
                  projectId: val,
                  applyToCommittedCost: false,
                  committedCostEntryId: '',
                });
                setErrors((prev) => ({ ...prev, projectId: '' }));
              }}
              options={projectOptions}
              placeholder={customerId ? 'Select project' : 'Select customer first'}
              error={errors.projectId}
            />
            <DateInput
              label="Date"
              value={form.date}
              min="1900-01-01"
              max="9999-12-31"
              onChange={(e) => {
                setForm({ ...form, date: normalizeExpenseDate(e.target.value) });
                setErrors((prev) => ({ ...prev, date: '' }));
              }}
              error={errors.date}
              required
            />
            <Input
              label={isSubcontractor ? 'Subcontractor Name' : 'Vendor'}
              value={form.vendor}
              onChange={(e) => {
                handleVendorInputChange(e.target.value);
                setErrors((prev) => ({ ...prev, vendor: '' }));
              }}
              error={errors.vendor}
              maxLength={MAX_EXPENSE_VENDOR_LENGTH}
              required
            />
            <NumericInput
              label="Amount"
              mode="currency"
              value={form.amount}
              onChange={(amount) => {
                setForm({ ...form, amount });
                setErrors((prev) => ({ ...prev, amount: '' }));
              }}
              error={errors.amount}
              placeholder="$0.00"
            />
            <Input
              label="PO #"
              value={form.poNumber}
              onChange={(e) => setForm({ ...form, poNumber: e.target.value })}
            />
            <Textarea
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Add context for this expense"
            />

            {supportsCommittedCost && (
              <>
                <Checkbox
                  label="Apply to Committed Cost"
                  checked={form.applyToCommittedCost}
                  onChange={(checked) =>
                    setForm((prev) => ({
                      ...prev,
                      applyToCommittedCost: checked,
                      committedCostEntryId: checked ? prev.committedCostEntryId : '',
                    }))
                  }
                />
                {form.applyToCommittedCost && (
                  <Select
                    label="Committed Cost"
                    value={form.committedCostEntryId}
                    onChange={(e) => setForm({ ...form, committedCostEntryId: e.target.value })}
                    options={committedCosts.map((cc) => ({
                      value: cc.id,
                      label: `${cc.vendorName}${cc.poNumber ? ` (PO: ${cc.poNumber})` : ''}${cc.poAmount ? ` - ${formatCurrency(cc.poAmount)}` : ''}`,
                    }))}
                    placeholder="Select committed cost"
                  />
                )}
              </>
            )}
          </div>
        </Card>

        <div className="flex gap-3 pb-4">
          <Button
            variant="outline"
            className="flex-1"
            loading={submitting}
            onClick={() => handleCreate(true)}
          >
            Save Draft
          </Button>
          <Button className="flex-1" loading={submitting} onClick={() => handleCreate(false)}>
            Submit
          </Button>
        </div>
      </div>
    </div>
  );
}
