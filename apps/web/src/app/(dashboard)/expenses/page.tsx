'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { getFullName } from '@spectra/shared';
import { ApiError, apiGet, apiPost, apiPut, apiDelete, resolveStorageFileUrl } from '@/lib/api';
import { ImageLightbox } from '@/components/ui/image-lightbox';
import { ActionMenu } from '@/components/ui/action-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FileUpload } from '@/components/ui/file-upload';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Card } from '@/components/ui/card';
import { ReceiptPdfButton } from '@/components/ui/receipt-pdf-button';
import { formatDate, formatCurrency } from '@/lib/utils';
import type {
  ProjectListItem,
  EmployeeLookupItem,
  ApiSuccessResponse,
  ExtractReceiptResponse,
  UnifiedExpenseEntry,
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

export default function ExpensesPage() {
  const { addToast } = useToast();
  const [expenses, setExpenses] = useState<UnifiedExpenseEntry[]>([]);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryResponse[]>([]);
  const [committedCosts, setCommittedCosts] = useState<CommittedCostResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<UnifiedExpenseEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedExpenseEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [receiptThumbnails, setReceiptThumbnails] = useState<Record<string, string>>({});
  const [customerId, setCustomerId] = useState('');
  const [filterEmployeeId, setFilterEmployeeId] = useState('');
  const [filterProjectId, setFilterProjectId] = useState('');
  const [filterVendor, setFilterVendor] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const emptyForm = {
    category: '',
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
  };
  const [form, setForm] = useState(emptyForm);

  // Derive the selected category object from the categories list
  const selectedCat = useMemo(
    () => categories.find((c) => c.id === form.category) ?? null,
    [categories, form.category],
  );

  const categoryOptions = useMemo(() => {
    return categories.map((c) => ({ value: c.id, label: c.name }));
  }, [categories]);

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

  const loadData = useCallback(async () => {
    try {
      const queryParams: Record<string, string> = { includeDrafts: 'true' };
      if (filterEmployeeId) queryParams.employeeId = filterEmployeeId;
      if (filterProjectId) queryParams.projectId = filterProjectId;
      if (filterVendor) queryParams.vendor = filterVendor;
      if (filterStartDate) queryParams.startDate = filterStartDate;
      if (filterEndDate) queryParams.endDate = filterEndDate;

      const [expRes, projRes, empRes, catRes] = await Promise.all([
        apiGet<ApiSuccessResponse<UnifiedExpenseEntry[]>>('/api/expenses', queryParams),
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories'),
      ]);
      setExpenses(expRes.data);
      setProjects(projRes.data);
      setEmployees(empRes.data);
      setCategories(catRes.data);
    } catch {
      addToast('error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [addToast, filterEmployeeId, filterProjectId, filterVendor, filterStartDate, filterEndDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Load committed costs when project changes in the form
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

  // Resolve receipt storage keys to pre-signed URLs for thumbnails
  useEffect(() => {
    const expensesWithReceipts = expenses.filter((e) => e.receiptUrl);
    if (expensesWithReceipts.length === 0) return;

    let cancelled = false;
    async function resolveUrls() {
      const results: Record<string, string> = {};
      await Promise.all(
        expensesWithReceipts.map(async (e) => {
          try {
            const url = await resolveStorageFileUrl(e.receiptUrl!);
            results[e.id] = url;
          } catch {
            /* skip failed resolutions */
          }
        }),
      );
      if (!cancelled) setReceiptThumbnails(results);
    }
    void resolveUrls();
    return () => {
      cancelled = true;
    };
  }, [expenses]);

  async function handleReceiptClick(expense: UnifiedExpenseEntry) {
    if (!expense.receiptUrl) return;
    const url = receiptThumbnails[expense.id] ?? (await resolveStorageFileUrl(expense.receiptUrl));
    setLightboxUrl(url);
  }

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

  /** Resolve the API path for the given category. Custom categories route to material-entries. */
  function resolveApiPath(cat: ExpenseCategoryResponse | null): string {
    if (cat?.entryType && cat.entryType in EXPENSE_CATEGORY_API_PATH) {
      return EXPENSE_CATEGORY_API_PATH[cat.entryType as ExpenseCategory];
    }
    return '/api/material-entries';
  }

  function buildPayload() {
    const trimmedVendor = form.vendor.trim();
    const parsedAmount = Number.parseFloat(form.amount);
    const committedCostId =
      form.applyToCommittedCost && form.committedCostEntryId ? form.committedCostEntryId : null;

    const entryType = selectedCat?.entryType as ExpenseCategory | null;
    const supportsCC =
      entryType !== null && EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[entryType] === true;

    const base = {
      projectId: form.projectId ? parseInt(form.projectId) : null,
      employeeId: form.employeeId ? parseInt(form.employeeId) : null,
      amount: parsedAmount,
      poNumber: form.poNumber || null,
      description: form.description.trim() || null,
      receiptUrl: form.receiptUrl,
    };

    if (entryType === 'subcontractor') {
      return {
        ...base,
        subcontractorName: trimmedVendor,
        date: form.date || null,
        ...(supportsCC ? { committedCostEntryId: committedCostId } : {}),
      };
    }

    return {
      ...base,
      vendor: trimmedVendor,
      date: form.date,
      ...(supportsCC ? { committedCostEntryId: committedCostId } : {}),
      // Include expenseCategoryId for material-entries (custom categories or material)
      ...(entryType === null || entryType === 'material'
        ? { expenseCategoryId: form.category || null }
        : {}),
    };
  }

  async function handleCreate(isDraft = false) {
    const trimmedVendor = form.vendor.trim();
    if (!trimmedVendor || trimmedVendor.length > MAX_EXPENSE_VENDOR_LENGTH) {
      addToast('error', `Vendor must be between 1 and ${MAX_EXPENSE_VENDOR_LENGTH} characters`);
      return;
    }
    if (!isValidIsoDateString(form.date)) {
      addToast('error', 'Please enter a valid date');
      return;
    }

    const entryType = selectedCat?.entryType as ExpenseCategory | null;
    // Project is required for system categories except material
    if (entryType !== null && entryType !== 'material' && !form.projectId) {
      addToast('error', 'Project is required for this category');
      return;
    }

    const parsedAmount = Number.parseFloat(form.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      addToast('error', 'Please enter a valid amount greater than 0');
      return;
    }

    setSubmitting(true);
    try {
      const apiPath = resolveApiPath(selectedCat);
      const payload = buildPayload();

      await apiPost(apiPath, { ...payload, isDraft });

      addToast('success', isDraft ? 'Draft saved' : 'Expense created');
      closeDialog();
      loadData();
    } catch {
      addToast('error', 'Failed to create expense');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFinalizeDraft(expense: UnifiedExpenseEntry) {
    try {
      const cat = categories.find((c) => c.id === expense.expenseCategoryId);
      const apiPath = resolveApiPath(cat ?? null);
      await apiPut(`${apiPath}/${expense.id}`, { isDraft: false });
      addToast('success', 'Draft finalized');
      loadData();
    } catch {
      addToast('error', 'Failed to finalize draft');
    }
  }

  function openEditDialog(expense: UnifiedExpenseEntry) {
    setEditingExpense(expense);
    const proj = expense.projectId ? projects.find((p) => p.id === expense.projectId) : null;
    setCustomerId(proj ? String(proj.customerId) : '');

    // Determine category ID: prefer expenseCategoryId from the expense,
    // fall back to finding the system category matching the legacy category field
    let categoryId = expense.expenseCategoryId ?? '';
    if (!categoryId) {
      const systemMatch = categories.find((c) => c.entryType === expense.category);
      if (systemMatch) categoryId = systemMatch.id;
    }

    setForm({
      category: categoryId,
      projectId: expense.projectId ? String(expense.projectId) : '',
      employeeId: expense.employeeId ? String(expense.employeeId) : '',
      date: expense.date ? expense.date.split('T')[0] : '',
      vendor: expense.vendorOrName,
      amount: String(expense.amount),
      poNumber: expense.poNumber ?? '',
      description: expense.description ?? '',
      receiptUrl: expense.receiptUrl,
      applyToCommittedCost: !!expense.committedCostEntryId,
      committedCostEntryId: expense.committedCostEntryId ?? '',
    });
    setDialogOpen(true);
  }

  async function handleUpdate() {
    if (!editingExpense) return;
    const trimmedVendor = form.vendor.trim();
    if (!trimmedVendor || trimmedVendor.length > MAX_EXPENSE_VENDOR_LENGTH) {
      addToast('error', `Vendor must be between 1 and ${MAX_EXPENSE_VENDOR_LENGTH} characters`);
      return;
    }
    if (!isValidIsoDateString(form.date)) {
      addToast('error', 'Please enter a valid date');
      return;
    }
    const parsedAmount = Number.parseFloat(form.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      addToast('error', 'Please enter a valid amount greater than 0');
      return;
    }

    setSubmitting(true);
    try {
      // Route based on the original entry type, not the newly selected category,
      // because changing entry type would require moving between database tables.
      const originalCat =
        categories.find((c) => c.id === (editingExpense.expenseCategoryId ?? '')) ??
        categories.find((c) => c.entryType === editingExpense.category) ??
        null;
      const apiPath = resolveApiPath(originalCat);
      const payload = buildPayload();
      await apiPut(`${apiPath}/${editingExpense.id}`, payload);
      addToast('success', 'Expense updated');
      closeDialog();
      loadData();
    } catch {
      addToast('error', 'Failed to update expense');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      // Resolve the delete target's category for API routing
      const deleteCat =
        categories.find((c) => c.id === (deleteTarget.expenseCategoryId ?? '')) ??
        categories.find((c) => c.entryType === deleteTarget.category) ??
        null;
      const apiPath = resolveApiPath(deleteCat);
      await apiDelete(`${apiPath}/${deleteTarget.id}`);
      addToast('success', 'Expense deleted');
      setDeleteTarget(null);
      loadData();
    } catch (error) {
      const message = error instanceof ApiError ? error.body.error : 'Failed to delete expense';
      addToast('error', message);
    } finally {
      setDeleting(false);
    }
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditingExpense(null);
    setForm(emptyForm);
    setCustomerId('');
    setCommittedCosts([]);
  }

  if (loading) return <PageLoading />;

  const columns = [
    {
      key: 'category',
      header: 'Category',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => (
        <Badge variant="default">{item.expenseCategoryName}</Badge>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => (item.date ? formatDate(item.date) : '\u2014'),
    },
    {
      key: 'createdAt',
      header: 'Date Created',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => formatDate(item.createdAt),
    },
    {
      key: 'employeeFirstName',
      header: 'First Name',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => item.employeeFirstName || '-',
    },
    {
      key: 'employeeLastName',
      header: 'Last Name',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => item.employeeLastName || '-',
    },
    {
      key: 'projectName',
      header: 'Project',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => item.projectName || '\u2014',
    },
    {
      key: 'vendorOrName',
      header: 'Vendor / Name',
      sortable: true,
    },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      render: (item: UnifiedExpenseEntry) => formatCurrency(item.amount),
    },
    {
      key: 'poNumber',
      header: 'PO #',
      render: (item: UnifiedExpenseEntry) => item.poNumber || '-',
    },
    {
      key: 'status',
      header: 'Status',
      render: (item: UnifiedExpenseEntry) => {
        if (item.isApprovedByAccountsPayable) return <Badge variant="success">Approved</Badge>;
        if (item.isSentToAccountsPayable) return <Badge variant="warning">Pending AP</Badge>;
        if (item.isDraft) return <Badge variant="default">Draft</Badge>;
        return <Badge variant="primary">Created</Badge>;
      },
    },
    {
      key: 'receipt',
      header: 'Receipt',
      sortable: false,
      render: (item: UnifiedExpenseEntry) =>
        item.receiptUrl ? (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => handleReceiptClick(item)} className="block">
              {receiptThumbnails[item.id] ? (
                <img
                  src={receiptThumbnails[item.id]}
                  alt="Receipt"
                  className="h-8 w-8 rounded object-cover border border-border cursor-pointer hover:opacity-80 transition-opacity"
                />
              ) : (
                <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-bg-secondary text-xs text-text-secondary">
                  ...
                </span>
              )}
            </button>
            {receiptThumbnails[item.id] && <ReceiptPdfButton src={receiptThumbnails[item.id]} />}
          </div>
        ) : (
          <span className="text-text-tertiary">-</span>
        ),
    },
    {
      key: 'actions',
      header: '',
      sortable: false,
      render: (item: UnifiedExpenseEntry) => (
        <ActionMenu
          items={[
            { label: 'Edit', onClick: () => openEditDialog(item) },
            ...(item.isDraft
              ? [{ label: 'Finalize', onClick: () => handleFinalizeDraft(item) }]
              : []),
            {
              label: 'Delete',
              onClick: () => setDeleteTarget(item),
              variant: 'danger' as const,
            },
          ]}
        />
      ),
    },
  ];

  const entryType = selectedCat?.entryType as ExpenseCategory | null;
  const supportsCommittedCost =
    entryType !== null &&
    EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[entryType] === true &&
    !!form.projectId;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Credit Card Expenses</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {expenses.length} entr{expenses.length !== 1 ? 'ies' : 'y'}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingExpense(null);
            setForm(emptyForm);
            setDialogOpen(true);
          }}
        >
          Add Expense
        </Button>
      </div>

      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48">
            <SearchableSelect
              label="Employee"
              value={filterEmployeeId}
              onChange={(val) => setFilterEmployeeId(val)}
              options={employees.map((e) => ({
                value: String(e.id),
                label: `${getFullName(e)} (${e.employeeNumber})`,
              }))}
              placeholder="All employees"
            />
          </div>
          <div className="w-56">
            <SearchableSelect
              label="Project"
              value={filterProjectId}
              onChange={(val) => setFilterProjectId(val)}
              options={projects.map((p) => ({
                value: String(p.id),
                label: `${p.jobNumber} - ${p.name}`,
              }))}
              placeholder="All projects"
            />
          </div>
          <div className="w-40">
            <Input
              label="Vendor"
              value={filterVendor}
              onChange={(e) => setFilterVendor(e.target.value)}
              placeholder="Search vendor"
            />
          </div>
          <div className="w-36">
            <DateInput
              label="From"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
            />
          </div>
          <div className="w-36">
            <DateInput
              label="To"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
            />
          </div>
          {(filterEmployeeId ||
            filterProjectId ||
            filterVendor ||
            filterStartDate ||
            filterEndDate) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilterEmployeeId('');
                setFilterProjectId('');
                setFilterVendor('');
                setFilterStartDate('');
                setFilterEndDate('');
              }}
            >
              Clear Filters
            </Button>
          )}
        </div>
      </Card>

      {expenses.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary">No expenses found.</p>
        </Card>
      ) : (
        <Table<UnifiedExpenseEntry>
          columns={columns}
          data={expenses}
          emptyMessage="No expenses found"
          persistSortKey="expenses:list"
        />
      )}

      <Dialog
        open={dialogOpen}
        onClose={closeDialog}
        title={editingExpense ? 'Edit Expense' : 'Add Expense'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Cost Category"
            value={form.category}
            onChange={(e) => {
              const newCatId = e.target.value;
              setForm((prev) => ({
                ...prev,
                category: newCatId,
                applyToCommittedCost: false,
                committedCostEntryId: '',
              }));
            }}
            options={categoryOptions}
            placeholder="Select category"
          />
          <FileUpload
            label="Receipt"
            folder="expenses"
            accept="image/*,.pdf"
            value={form.receiptUrl}
            onChange={(v) => setForm({ ...form, receiptUrl: v as string | null })}
            onUploaded={handleExpenseOcr}
          />
          <Select
            label="Employee"
            value={form.employeeId}
            onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
            options={employees.map((emp) => ({
              value: String(emp.id),
              label: `${getFullName(emp)} (${emp.employeeNumber})`,
            }))}
            placeholder="Select employee"
          />
          {/* Hide customer/project selectors when a custom category (no entryType) is selected */}
          {(entryType !== null || !form.category) && (
            <>
              <Select
                label="Customer"
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setForm({
                    ...form,
                    projectId: '',
                    applyToCommittedCost: false,
                    committedCostEntryId: '',
                  });
                }}
                options={(() => {
                  const active = projects.filter(
                    (p) => !p.isCompleted && p.customerIsActive && p.jobStatus !== 'CANCELLED',
                  );
                  const cMap = new Map<number, string>();
                  for (const p of active) {
                    if (!cMap.has(p.customerId)) cMap.set(p.customerId, p.customerName);
                  }
                  return Array.from(cMap.entries()).map(([id, name]) => ({
                    value: String(id),
                    label: name,
                  }));
                })()}
                placeholder="Select customer"
              />
              <Select
                label="Project"
                value={form.projectId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    projectId: e.target.value,
                    applyToCommittedCost: false,
                    committedCostEntryId: '',
                  })
                }
                options={(() => {
                  const active = projects.filter(
                    (p) => !p.isCompleted && p.customerIsActive && p.jobStatus !== 'CANCELLED',
                  );
                  const filtered = customerId
                    ? active.filter((p) => p.customerId === parseInt(customerId))
                    : active;
                  return filtered.map((p) => ({
                    value: String(p.id),
                    label: `${p.jobNumber} - ${p.name}`,
                  }));
                })()}
                placeholder={customerId ? 'Select project' : 'Select customer first'}
              />
            </>
          )}
          <DateInput
            label="Date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: normalizeExpenseDate(e.target.value) })}
            required
          />
          <Input
            label={entryType === 'subcontractor' ? 'Subcontractor Name' : 'Vendor'}
            value={form.vendor}
            onChange={(e) => handleVendorInputChange(e.target.value)}
            maxLength={MAX_EXPENSE_VENDOR_LENGTH}
            required
          />
          <CurrencyInput
            label="Amount"
            value={form.amount}
            onValueChange={(amount) => setForm({ ...form, amount })}
            placeholder="$0.00"
            required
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

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeDialog}>
              Cancel
            </Button>
            {editingExpense ? (
              <Button loading={submitting} onClick={handleUpdate}>
                Save Changes
              </Button>
            ) : (
              <>
                <Button variant="outline" loading={submitting} onClick={() => handleCreate(true)}>
                  Save as Draft
                </Button>
                <Button loading={submitting} onClick={() => handleCreate(false)}>
                  Submit
                </Button>
              </>
            )}
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Expense"
        message={`Are you sure you want to delete the ${deleteTarget?.vendorOrName ? `"${deleteTarget.vendorOrName}"` : ''} expense for ${deleteTarget ? formatCurrency(deleteTarget.amount) : ''}? This cannot be undone.`}
        loading={deleting}
      />

      {lightboxUrl && (
        <ImageLightbox src={lightboxUrl} alt="Receipt" onClose={() => setLightboxUrl(null)} />
      )}
    </div>
  );
}
