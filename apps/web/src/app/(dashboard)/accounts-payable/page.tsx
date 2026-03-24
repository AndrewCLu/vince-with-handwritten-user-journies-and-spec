'use client';

import { useEffect, useState } from 'react';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Card } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionMenu } from '@/components/ui/action-menu';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { Checkbox } from '@/components/ui/checkbox';
import { formatCurrency, formatDate } from '@/lib/utils';
import type {
  CustomerListItem,
  CustomerDetailResponse,
  CommittedCostResponse,
  EmployeeLookupItem,
  ApiSuccessResponse,
  UnifiedExpenseEntry,
  ExpenseCategoryResponse,
} from '@spectra/shared';
import {
  EXPENSE_CATEGORY_API_PATH,
  EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST,
} from '@spectra/shared';

type View =
  | { level: 'customers' }
  | { level: 'projects'; customerId: number; customerName: string }
  | {
      level: 'detail';
      customerId: number;
      customerName: string;
      projectId: number;
      projectName: string;
      jobNumber: string;
    };

const emptyCcForm = {
  vendorName: '',
  useCustomVendor: false,
  description: '',
  poNumber: '',
  poAmount: '',
  amountInvoiced: '',
  poDate: '',
  retainagePercentage: '0',
  retainedAmount: '0',
};

const emptyExpForm = {
  category: '',
  employeeId: '',
  date: '',
  vendor: '',
  amount: '',
  poNumber: '',
  applyToCommittedCost: false,
  committedCostEntryId: '',
};

export default function AccountsPayablePage() {
  const { addToast } = useToast();

  // Navigation
  const [view, setView] = useState<View>({ level: 'customers' });

  // Customer list
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [customersLoading, setCustomersLoading] = useState(true);

  // Customer detail (projects)
  const [customerDetail, setCustomerDetail] = useState<CustomerDetailResponse | null>(null);
  const [customerLoading, setCustomerLoading] = useState(false);

  // Employees and categories (for expense form)
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategoryResponse[]>([]);

  // Project data
  const [committedCosts, setCommittedCosts] = useState<CommittedCostResponse[]>([]);
  const [expenses, setExpenses] = useState<UnifiedExpenseEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Committed cost dialog
  const [ccDialogOpen, setCcDialogOpen] = useState(false);
  const [ccSubmitting, setCcSubmitting] = useState(false);
  const [editingCommittedCostId, setEditingCommittedCostId] = useState<string | null>(null);
  const [ccForm, setCcForm] = useState(emptyCcForm);

  // Expense dialog
  const [expDialogOpen, setExpDialogOpen] = useState(false);
  const [expSubmitting, setExpSubmitting] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expForm, setExpForm] = useState(emptyExpForm);

  // Delete confirmation
  const [deleteCommittedCostId, setDeleteCommittedCostId] = useState<string | null>(null);
  const [deleteExpenseId, setDeleteExpenseId] = useState<string | null>(null);

  // Load customers and employees on mount
  useEffect(() => {
    Promise.all([
      apiGet<ApiSuccessResponse<CustomerListItem[]>>('/api/customers'),
      apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories'),
    ])
      .then(([custRes, empRes, catRes]) => {
        setCustomers(custRes.data);
        setEmployees(empRes.data);
        setExpenseCategories(catRes.data);
      })
      .catch(() => addToast('error', 'Failed to load data'))
      .finally(() => setCustomersLoading(false));
  }, [addToast]);

  function navigateToCustomer(customerId: number, customerName: string) {
    setView({ level: 'projects', customerId, customerName });
    setCustomerLoading(true);
    apiGet<ApiSuccessResponse<CustomerDetailResponse>>(`/api/customers/${customerId}`)
      .then((res) => setCustomerDetail(res.data))
      .catch(() => addToast('error', 'Failed to load customer'))
      .finally(() => setCustomerLoading(false));
  }

  function navigateToProject(
    customerId: number,
    customerName: string,
    projectId: number,
    projectName: string,
    jobNumber: string,
  ) {
    setView({ level: 'detail', customerId, customerName, projectId, projectName, jobNumber });
    loadProjectData(projectId);
  }

  async function loadProjectData(projectId: number) {
    setDataLoading(true);
    Promise.all([
      apiGet<ApiSuccessResponse<CommittedCostResponse[]>>('/api/committed-costs', {
        projectId: String(projectId),
      }).catch(() => ({ data: [] as CommittedCostResponse[] })),
      apiGet<ApiSuccessResponse<UnifiedExpenseEntry[]>>('/api/expenses', {
        projectId: String(projectId),
        includeDrafts: 'true',
      }).catch(() => ({ data: [] as UnifiedExpenseEntry[] })),
    ])
      .then(([ccRes, expRes]) => {
        setCommittedCosts(ccRes.data);
        setExpenses(expRes.data);
      })
      .finally(() => setDataLoading(false));
  }

  const committedCostVendorOptions = Array.from(
    new Set(
      [
        ...committedCosts.map((cost) => cost.vendorName),
        ...expenses.map((expense) => expense.vendorOrName),
      ].filter((vendor): vendor is string => Boolean(vendor)),
    ),
  )
    .sort((a, b) => a.localeCompare(b))
    .map((vendor) => ({ value: vendor, label: vendor }));

  function getCommittedCostInvoicedAmount(cost: CommittedCostResponse): number {
    if (cost.amountInvoiced != null) return cost.amountInvoiced;
    return cost.invoices.reduce((sum, invoice) => sum + invoice.invoiceAmount, 0);
  }

  function openCreateCommittedCostDialog() {
    setEditingCommittedCostId(null);
    setCcForm(emptyCcForm);
    setCcDialogOpen(true);
  }

  function openEditCommittedCostDialog(cost: CommittedCostResponse) {
    const hasSuggestedVendor = committedCostVendorOptions.some(
      (option) => option.value === cost.vendorName,
    );

    setEditingCommittedCostId(cost.id);
    setCcForm({
      vendorName: cost.vendorName,
      useCustomVendor: !hasSuggestedVendor,
      description: cost.description ?? '',
      poNumber: cost.poNumber ?? '',
      poAmount: cost.poAmount != null ? String(cost.poAmount) : '',
      amountInvoiced: String(getCommittedCostInvoicedAmount(cost)),
      poDate: cost.poDate ? cost.poDate.slice(0, 10) : '',
      retainagePercentage: String(cost.retainagePercentage),
      retainedAmount: String(cost.retainedAmount),
    });
    setCcDialogOpen(true);
  }

  async function handleApproveExpense(expense: UnifiedExpenseEntry) {
    if (view.level !== 'detail') return;
    try {
      const apiPath = EXPENSE_CATEGORY_API_PATH[expense.category];
      await apiPost(`${apiPath}/${expense.id}/approve`);
      addToast('success', 'Expense approved');
      await loadProjectData(view.projectId);
    } catch {
      addToast('error', 'Failed to approve expense');
    }
  }

  async function handleSaveCommittedCost() {
    if (view.level !== 'detail') return;
    const vendorName = ccForm.vendorName.trim();
    if (!vendorName) {
      addToast('error', 'Vendor is required');
      return;
    }

    setCcSubmitting(true);
    try {
      const payload = {
        projectId: view.projectId,
        vendorName,
        description: ccForm.description.trim() || null,
        poNumber: ccForm.poNumber || null,
        poAmount: ccForm.poAmount ? parseFloat(ccForm.poAmount) : null,
        amountInvoiced: ccForm.amountInvoiced ? parseFloat(ccForm.amountInvoiced) : null,
        poDate: ccForm.poDate || null,
        retainagePercentage: parseFloat(ccForm.retainagePercentage) || 0,
        retainedAmount: ccForm.retainedAmount ? parseFloat(ccForm.retainedAmount) : 0,
      };

      if (editingCommittedCostId) {
        await apiPut(`/api/committed-costs/${editingCommittedCostId}`, payload);
      } else {
        await apiPost('/api/committed-costs', payload);
      }
      addToast(
        'success',
        editingCommittedCostId ? 'Committed cost updated' : 'Committed cost created',
      );
      setCcDialogOpen(false);
      setEditingCommittedCostId(null);
      setCcForm(emptyCcForm);
      await loadProjectData(view.projectId);
    } catch {
      addToast(
        'error',
        editingCommittedCostId
          ? 'Failed to update committed cost'
          : 'Failed to create committed cost',
      );
    } finally {
      setCcSubmitting(false);
    }
  }

  async function handleDeleteCommittedCost(ccId: string) {
    if (view.level !== 'detail') return;
    try {
      await apiDelete(`/api/committed-costs/${ccId}`);
      addToast('success', 'Committed cost deleted');
      setCommittedCosts((prev) => prev.filter((cc) => cc.id !== ccId));
    } catch {
      addToast('error', 'Failed to delete committed cost');
    }
  }

  function openCreateExpenseDialog() {
    setEditingExpenseId(null);
    setExpForm(emptyExpForm);
    setExpDialogOpen(true);
  }

  function openEditExpenseDialog(expense: UnifiedExpenseEntry) {
    setEditingExpenseId(expense.id);
    // Use expenseCategoryId if available, otherwise find system category by entryType
    const catId =
      expense.expenseCategoryId ??
      expenseCategories.find((c) => c.entryType === expense.category)?.id ??
      '';
    setExpForm({
      category: catId,
      employeeId: expense.employeeId ? String(expense.employeeId) : '',
      date: expense.date ? expense.date.slice(0, 10) : '',
      vendor: expense.vendorOrName,
      amount: String(expense.amount),
      poNumber: expense.poNumber ?? '',
      applyToCommittedCost: Boolean(expense.committedCostEntryId),
      committedCostEntryId: expense.committedCostEntryId ?? '',
    });
    setExpDialogOpen(true);
  }

  async function handleSaveExpense() {
    if (view.level !== 'detail') return;
    setExpSubmitting(true);
    try {
      const committedCostId =
        expForm.applyToCommittedCost && expForm.committedCostEntryId
          ? expForm.committedCostEntryId
          : null;

      const selectedCat = expenseCategories.find((c) => c.id === expForm.category);
      const entryType = selectedCat?.entryType as keyof typeof EXPENSE_CATEGORY_API_PATH | null;
      const supportsCC = entryType
        ? (EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[
            entryType as keyof typeof EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST
          ] ?? false)
        : false;

      const base = {
        projectId: view.projectId,
        employeeId: expForm.employeeId ? parseInt(expForm.employeeId) : null,
        amount: parseFloat(expForm.amount),
        poNumber: expForm.poNumber || null,
      };

      let payload: Record<string, unknown>;
      if (entryType === 'subcontractor') {
        payload = {
          ...base,
          subcontractorName: expForm.vendor,
          date: expForm.date || null,
          ...(supportsCC ? { committedCostEntryId: committedCostId } : {}),
        };
      } else {
        payload = {
          ...base,
          vendor: expForm.vendor,
          date: expForm.date,
          ...(supportsCC ? { committedCostEntryId: committedCostId } : {}),
        };
      }

      // For material entries, include the category ID
      if (entryType === 'material' || !entryType) {
        payload.expenseCategoryId = expForm.category || null;
      }

      const apiPath = entryType ? EXPENSE_CATEGORY_API_PATH[entryType] : '/api/material-entries';
      if (editingExpenseId) {
        await apiPut(`${apiPath}/${editingExpenseId}`, payload);
      } else {
        await apiPost(apiPath, payload);
      }

      addToast('success', editingExpenseId ? 'Expense updated' : 'Expense created');
      setExpDialogOpen(false);
      setEditingExpenseId(null);
      setExpForm(emptyExpForm);
      await loadProjectData(view.projectId);
    } catch {
      addToast('error', editingExpenseId ? 'Failed to update expense' : 'Failed to create expense');
    } finally {
      setExpSubmitting(false);
    }
  }

  async function handleDeleteExpense(expense: UnifiedExpenseEntry) {
    if (view.level !== 'detail') return;
    try {
      const apiPath = EXPENSE_CATEGORY_API_PATH[expense.category];
      await apiDelete(`${apiPath}/${expense.id}`);
      addToast('success', 'Expense deleted');
      setExpenses((prev) => prev.filter((e) => e.id !== expense.id));
    } catch {
      addToast('error', 'Failed to delete expense');
    }
  }

  // --- Customers list ---
  if (view.level === 'customers') {
    if (customersLoading) return <PageLoading />;

    return (
      <div>
        <h1 className="mb-1 text-2xl font-bold text-text-primary">Accounts Payable</h1>
        <p className="mb-6 text-sm text-text-secondary">
          {customers.length} customer{customers.length !== 1 ? 's' : ''}
        </p>
        <Table
          columns={[
            { key: 'customerNumber', header: 'Customer #', sortable: true },
            { key: 'name', header: 'Customer Name', sortable: true },
            { key: 'address', header: 'Address', sortable: true },
            {
              key: 'createdAt',
              header: 'Created',
              sortable: true,
              render: (item: Record<string, unknown>) => formatDate(item.createdAt as string),
            },
          ]}
          data={customers as unknown as Record<string, unknown>[]}
          onRowClick={(item) => navigateToCustomer(item.id as number, item.name as string)}
          emptyMessage="No customers found"
          defaultSortKey="customerNumber"
          defaultSortDirection="asc"
          persistSortKey="ap:customers"
        />
      </div>
    );
  }

  // --- Customer projects ---
  if (view.level === 'projects') {
    if (customerLoading || !customerDetail) return <PageLoading />;

    const activeProjects = customerDetail.projects.filter((p) => !p.isCompleted);
    const archivedProjects = customerDetail.projects.filter((p) => p.isCompleted);

    return (
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-4"
          onClick={() => setView({ level: 'customers' })}
        >
          &larr; Back to Customers
        </Button>

        <h1 className="mb-1 text-2xl font-bold text-text-primary">{view.customerName}</h1>
        <p className="mb-6 text-sm text-text-secondary">
          Accounts Payable &mdash; Select a project
        </p>

        <div className="flex flex-col gap-8">
          <div>
            <h2 className="mb-4 text-lg font-semibold text-text-primary">Active Projects</h2>
            <Table
              columns={[
                { key: 'jobNumber', header: 'Job #', sortable: true },
                { key: 'name', header: 'Project Name', sortable: true },
                {
                  key: 'startDate',
                  header: 'Start Date',
                  sortable: true,
                  render: (item: Record<string, unknown>) =>
                    formatDate(item.startDate as string | null),
                },
                {
                  key: 'completionDeadline',
                  header: 'Deadline',
                  sortable: true,
                  render: (item: Record<string, unknown>) =>
                    formatDate(item.completionDeadline as string | null),
                },
              ]}
              data={activeProjects as unknown as Record<string, unknown>[]}
              onRowClick={(item) =>
                navigateToProject(
                  view.customerId,
                  view.customerName,
                  item.id as number,
                  item.name as string,
                  item.jobNumber as string,
                )
              }
              emptyMessage="No active projects"
              persistSortKey="ap:active-projects"
            />
          </div>

          {archivedProjects.length > 0 && (
            <div>
              <h2 className="mb-4 text-lg font-semibold text-text-primary">Completed Projects</h2>
              <Table
                columns={[
                  { key: 'jobNumber', header: 'Job #', sortable: true },
                  { key: 'name', header: 'Project Name', sortable: true },
                  {
                    key: 'startDate',
                    header: 'Start Date',
                    sortable: true,
                    render: (item: Record<string, unknown>) =>
                      formatDate(item.startDate as string | null),
                  },
                  {
                    key: 'completionDeadline',
                    header: 'Deadline',
                    sortable: true,
                    render: (item: Record<string, unknown>) =>
                      formatDate(item.completionDeadline as string | null),
                  },
                ]}
                data={archivedProjects as unknown as Record<string, unknown>[]}
                onRowClick={(item) =>
                  navigateToProject(
                    view.customerId,
                    view.customerName,
                    item.id as number,
                    item.name as string,
                    item.jobNumber as string,
                  )
                }
                emptyMessage="No completed projects"
                persistSortKey="ap:completed-projects"
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Project detail ---
  const pendingExpenses = expenses.filter(
    (e) => e.isSentToAccountsPayable && !e.isApprovedByAccountsPayable,
  );
  const totalCommitted = committedCosts.reduce((sum, cc) => sum + (cc.poAmount ?? 0), 0);
  const totalInvoiced = committedCosts.reduce(
    (sum, cc) => sum + getCommittedCostInvoicedAmount(cc),
    0,
  );
  const totalPaid = committedCosts.reduce(
    (sum, cc) => sum + cc.invoices.reduce((s, inv) => s + (inv.paidAmount ?? 0), 0),
    0,
  );

  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        className="mb-4"
        onClick={() => navigateToCustomer(view.customerId, view.customerName)}
      >
        &larr; Back to {view.customerName}
      </Button>

      <h1 className="mb-1 text-2xl font-bold text-text-primary">
        {view.jobNumber} &mdash; {view.projectName}
      </h1>
      <p className="mb-6 text-sm text-text-secondary">Accounts Payable</p>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-text-secondary">Total Committed</p>
          <p className="text-xl font-bold text-text-primary">{formatCurrency(totalCommitted)}</p>
        </Card>
        <Card>
          <p className="text-xs text-text-secondary">Total Invoiced</p>
          <p className="text-xl font-bold text-accent">{formatCurrency(totalInvoiced)}</p>
        </Card>
        <Card>
          <p className="text-xs text-text-secondary">Total Paid</p>
          <p className="text-xl font-bold text-success">{formatCurrency(totalPaid)}</p>
        </Card>
      </div>

      {dataLoading ? (
        <PageLoading />
      ) : (
        <div className="flex flex-col gap-8">
          {pendingExpenses.length > 0 && (
            <div>
              <h2 className="mb-4 text-lg font-semibold text-text-primary">Pending Approval</h2>
              <Table
                columns={[
                  {
                    key: 'category',
                    header: 'Category',
                    render: (item: Record<string, unknown>) => {
                      const exp = item as unknown as UnifiedExpenseEntry;
                      return <Badge variant="default">{exp.expenseCategoryName}</Badge>;
                    },
                  },
                  {
                    key: 'date',
                    header: 'Date',
                    sortable: true,
                    render: (item: Record<string, unknown>) =>
                      (item as unknown as UnifiedExpenseEntry).date
                        ? formatDate((item as unknown as UnifiedExpenseEntry).date!)
                        : '\u2014',
                  },
                  { key: 'employeeFirstName', header: 'First Name', sortable: true },
                  { key: 'employeeLastName', header: 'Last Name', sortable: true },
                  { key: 'vendorOrName', header: 'Vendor / Name', sortable: true },
                  {
                    key: 'amount',
                    header: 'Amount',
                    render: (item: Record<string, unknown>) =>
                      formatCurrency(item.amount as number),
                  },
                  { key: 'poNumber', header: 'PO #' },
                  {
                    key: 'actions',
                    header: '',
                    sortable: false,
                    render: (item: Record<string, unknown>) => (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApproveExpense(item as unknown as UnifiedExpenseEntry);
                        }}
                      >
                        Approve
                      </Button>
                    ),
                  },
                ]}
                data={pendingExpenses as unknown as Record<string, unknown>[]}
                emptyMessage="No pending expenses"
                persistSortKey="ap:pending-approval"
              />
            </div>
          )}

          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text-primary">Committed Costs</h2>
              <Button size="sm" onClick={openCreateCommittedCostDialog}>
                Create Committed Cost
              </Button>
            </div>
            <Table
              columns={[
                { key: 'vendorName', header: 'Vendor', sortable: true },
                {
                  key: 'description',
                  header: 'Description',
                  render: (item: Record<string, unknown>) => {
                    const description = (item.description as string | null) ?? '';
                    if (!description) return '-';
                    return description.length > 50 ? `${description.slice(0, 50)}...` : description;
                  },
                },
                { key: 'poNumber', header: 'PO #' },
                {
                  key: 'poAmount',
                  header: 'PO Amount',
                  render: (item: Record<string, unknown>) =>
                    item.poAmount != null ? formatCurrency(item.poAmount as number) : '-',
                },
                {
                  key: 'retainagePercentage',
                  header: 'Retainage %',
                  render: (item: Record<string, unknown>) => `${item.retainagePercentage}%`,
                },
                {
                  key: 'retainedAmount',
                  header: 'Retainage Amount',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency((item.retainedAmount as number) ?? 0),
                },
                {
                  key: 'amountInvoiced',
                  header: 'Amount Invoiced',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(
                      getCommittedCostInvoicedAmount(item as unknown as CommittedCostResponse),
                    ),
                },
                {
                  key: 'actions',
                  header: '',
                  sortable: false,
                  render: (item: Record<string, unknown>) => (
                    <ActionMenu
                      items={[
                        {
                          label: 'Edit',
                          onClick: () =>
                            openEditCommittedCostDialog(item as unknown as CommittedCostResponse),
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteCommittedCostId(item.id as string),
                          variant: 'danger',
                        },
                      ]}
                    />
                  ),
                },
              ]}
              data={committedCosts as unknown as Record<string, unknown>[]}
              emptyMessage="No committed costs"
              persistSortKey="ap:committed-costs"
            />
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text-primary">All Expenses</h2>
              <Button size="sm" onClick={openCreateExpenseDialog}>
                Add Expense
              </Button>
            </div>
            <Table
              columns={[
                {
                  key: 'category',
                  header: 'Category',
                  sortable: true,
                  render: (item: Record<string, unknown>) => {
                    const exp = item as unknown as UnifiedExpenseEntry;
                    return <Badge variant="default">{exp.expenseCategoryName}</Badge>;
                  },
                },
                {
                  key: 'date',
                  header: 'Date',
                  sortable: true,
                  render: (item: Record<string, unknown>) => {
                    const exp = item as unknown as UnifiedExpenseEntry;
                    return exp.date ? formatDate(exp.date) : '\u2014';
                  },
                },
                { key: 'employeeFirstName', header: 'First Name', sortable: true },
                { key: 'employeeLastName', header: 'Last Name', sortable: true },
                { key: 'vendorOrName', header: 'Vendor / Name', sortable: true },
                {
                  key: 'amount',
                  header: 'Amount',
                  render: (item: Record<string, unknown>) => formatCurrency(item.amount as number),
                },
                { key: 'poNumber', header: 'PO #' },
                {
                  key: 'committedCost',
                  header: 'Linked PO',
                  render: (item: Record<string, unknown>) => {
                    const exp = item as unknown as UnifiedExpenseEntry;
                    if (!exp.committedCostEntryId)
                      return <span className="text-text-secondary">--</span>;
                    const linked = committedCosts.find((cc) => cc.id === exp.committedCostEntryId);
                    return (
                      <span className="text-xs text-primary">
                        {linked
                          ? `${linked.vendorName}${linked.poNumber ? ` (${linked.poNumber})` : ''}`
                          : 'Linked'}
                      </span>
                    );
                  },
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (item: Record<string, unknown>) => {
                    const exp = item as unknown as UnifiedExpenseEntry;
                    return (
                      <Badge
                        variant={
                          exp.isApprovedByAccountsPayable
                            ? 'success'
                            : exp.isSentToAccountsPayable
                              ? 'warning'
                              : 'secondary'
                        }
                      >
                        {exp.isApprovedByAccountsPayable
                          ? 'Approved'
                          : exp.isSentToAccountsPayable
                            ? 'Pending'
                            : 'Draft'}
                      </Badge>
                    );
                  },
                },
                {
                  key: 'actions',
                  header: '',
                  sortable: false,
                  render: (item: Record<string, unknown>) => {
                    const exp = item as unknown as UnifiedExpenseEntry;
                    return (
                      <ActionMenu
                        items={[
                          {
                            label: 'Edit',
                            onClick: () => openEditExpenseDialog(exp),
                          },
                          ...(!exp.isApprovedByAccountsPayable
                            ? [
                                {
                                  label: 'Delete',
                                  onClick: () => setDeleteExpenseId(exp.id),
                                  variant: 'danger' as const,
                                },
                              ]
                            : []),
                        ]}
                      />
                    );
                  },
                },
              ]}
              data={expenses as unknown as Record<string, unknown>[]}
              emptyMessage="No expenses"
              persistSortKey="ap:expenses"
            />
          </div>
        </div>
      )}

      {/* Committed Cost Dialog */}
      <Dialog
        open={ccDialogOpen}
        onClose={() => {
          setCcDialogOpen(false);
          setEditingCommittedCostId(null);
        }}
        title={editingCommittedCostId ? 'Edit Committed Cost' : 'Create Committed Cost'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Vendor"
            value={ccForm.useCustomVendor ? '__custom__' : ccForm.vendorName}
            onChange={(e) =>
              setCcForm((prev) => ({
                ...prev,
                useCustomVendor: e.target.value === '__custom__',
                vendorName: e.target.value === '__custom__' ? '' : e.target.value,
              }))
            }
            options={[
              ...committedCostVendorOptions,
              { value: '__custom__', label: 'Other (enter manually)' },
            ]}
            placeholder="Select vendor"
          />
          {ccForm.useCustomVendor && (
            <Input
              label="Custom Vendor Name"
              value={ccForm.vendorName}
              onChange={(e) => setCcForm({ ...ccForm, vendorName: e.target.value })}
              required
            />
          )}
          <Input
            label="Description"
            value={ccForm.description}
            onChange={(e) => setCcForm({ ...ccForm, description: e.target.value })}
          />
          <Input
            label="PO Number"
            value={ccForm.poNumber}
            onChange={(e) => setCcForm({ ...ccForm, poNumber: e.target.value })}
          />
          <Input
            label="PO Amount"
            type="currency"
            step="0.01"
            min="0"
            value={ccForm.poAmount}
            onChange={(e) => setCcForm({ ...ccForm, poAmount: e.target.value })}
          />
          <Input
            label="Amount Invoiced"
            type="currency"
            step="0.01"
            min="0"
            value={ccForm.amountInvoiced}
            onChange={(e) => setCcForm({ ...ccForm, amountInvoiced: e.target.value })}
          />
          <DateInput
            label="PO Date"
            value={ccForm.poDate}
            onChange={(e) => setCcForm({ ...ccForm, poDate: e.target.value })}
          />
          <Input
            label="Retainage %"
            type="number"
            step="0.1"
            min="0"
            max="100"
            value={ccForm.retainagePercentage}
            onChange={(e) => setCcForm({ ...ccForm, retainagePercentage: e.target.value })}
          />
          <Input
            label="Retainage Amount"
            type="currency"
            step="0.01"
            min="0"
            value={ccForm.retainedAmount}
            onChange={(e) => setCcForm({ ...ccForm, retainedAmount: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCcDialogOpen(false);
                setEditingCommittedCostId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={ccSubmitting} onClick={handleSaveCommittedCost}>
              {editingCommittedCostId ? 'Save Changes' : 'Create'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Add Expense Dialog */}
      <Dialog
        open={expDialogOpen}
        onClose={() => {
          setExpDialogOpen(false);
          setEditingExpenseId(null);
        }}
        title={editingExpenseId ? 'Edit Expense' : 'Add Expense'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Cost Category"
            value={expForm.category}
            onChange={(e) => {
              const newCat = e.target.value;
              setExpForm((prev) => ({
                ...prev,
                category: newCat,
                applyToCommittedCost: false,
                committedCostEntryId: '',
              }));
            }}
            options={expenseCategories
              .filter((c) => c.entryType !== null)
              .map((c) => ({ value: c.id, label: c.name }))}
            disabled={!!editingExpenseId}
          />
          <Select
            label="Employee"
            value={expForm.employeeId}
            onChange={(e) => setExpForm({ ...expForm, employeeId: e.target.value })}
            options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
            placeholder="Select employee"
          />
          <DateInput
            label="Date"
            value={expForm.date}
            onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
            required
          />
          <Input
            label={
              expenseCategories.find((c) => c.id === expForm.category)?.entryType ===
              'subcontractor'
                ? 'Subcontractor Name'
                : 'Vendor'
            }
            value={expForm.vendor}
            onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })}
            required
          />
          <Input
            label="Amount"
            type="currency"
            step="0.01"
            min="0"
            value={expForm.amount}
            onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
            required
          />
          <Input
            label="PO #"
            value={expForm.poNumber}
            onChange={(e) => setExpForm({ ...expForm, poNumber: e.target.value })}
          />
          {(() => {
            const et = expenseCategories.find((c) => c.id === expForm.category)?.entryType;
            return (
              et &&
              EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST[
                et as keyof typeof EXPENSE_CATEGORY_SUPPORTS_COMMITTED_COST
              ]
            );
          })() && (
            <>
              <Checkbox
                id="apply-to-committed-cost"
                checked={expForm.applyToCommittedCost}
                onChange={(checked) =>
                  setExpForm({
                    ...expForm,
                    applyToCommittedCost: checked,
                    committedCostEntryId: checked ? expForm.committedCostEntryId : '',
                  })
                }
                label="Apply to Committed Costs"
                size="sm"
              />
              {expForm.applyToCommittedCost && (
                <Select
                  label="Committed Cost"
                  value={expForm.committedCostEntryId}
                  onChange={(e) => setExpForm({ ...expForm, committedCostEntryId: e.target.value })}
                  options={committedCosts.map((cc) => ({
                    value: cc.id,
                    label: `${cc.vendorName}${cc.poNumber ? ` (PO: ${cc.poNumber})` : ''}${cc.poAmount != null ? ` - ${formatCurrency(cc.poAmount)}` : ''}`,
                  }))}
                  placeholder="Select a committed cost"
                />
              )}
            </>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setExpDialogOpen(false);
                setEditingExpenseId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={expSubmitting} onClick={handleSaveExpense}>
              {editingExpenseId ? 'Save Changes' : 'Create'}
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteCommittedCostId}
        onClose={() => setDeleteCommittedCostId(null)}
        onConfirm={async () => {
          if (deleteCommittedCostId) {
            await handleDeleteCommittedCost(deleteCommittedCostId);
            setDeleteCommittedCostId(null);
          }
        }}
        title="Delete Committed Cost"
        message="Are you sure you want to delete this committed cost? This action cannot be undone."
      />

      <ConfirmDialog
        open={!!deleteExpenseId}
        onClose={() => setDeleteExpenseId(null)}
        onConfirm={async () => {
          if (deleteExpenseId) {
            const exp = expenses.find((e) => e.id === deleteExpenseId);
            if (exp) await handleDeleteExpense(exp);
            setDeleteExpenseId(null);
          }
        }}
        title="Delete Expense"
        message="Are you sure you want to delete this expense? This action cannot be undone."
      />
    </div>
  );
}
