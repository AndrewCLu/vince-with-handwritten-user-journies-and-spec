'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPut, resolveStorageFileUrl } from '@/lib/api';
import { Tabs } from '@/components/ui/tabs';
import { ImageLightbox } from '@/components/ui/image-lightbox';
import { ReceiptPdfButton } from '@/components/ui/receipt-pdf-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import type {
  TimeSheetSummary,
  MaterialEntryResponse,
  ApiSuccessResponse,
  TimeOffRequestResponse,
  BulkApproveMaterialEntriesResponse,
  ExpenseCategoryResponse,
} from '@spectra/shared';
import {
  TimeSheetStatusLabels,
  TIME_OFF_TYPE_LABELS,
  formatTimesheetNumber,
  type TimeOffType,
} from '@spectra/shared';

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getStatusBadgeVariant(
  status: string,
): 'default' | 'primary' | 'success' | 'danger' | 'warning' {
  if (status === 'REJECTED_BY_PAYROLL' || status === 'KICKED_BACK_TO_AUTHOR') return 'danger';
  if (status.includes('APPROVED')) return 'success';
  if (status === 'SUBMITTED') return 'warning';
  return 'default';
}

export default function ApprovalsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [timeSheets, setTimeSheets] = useState<TimeSheetSummary[]>([]);
  const [expenses, setExpenses] = useState<MaterialEntryResponse[]>([]);
  const [timeOffRequests, setTimeOffRequests] = useState<TimeOffRequestResponse[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryResponse[]>([]);

  // Resolved receipt URLs (storage key → pre-signed URL)
  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({});

  // Expense detail dialog
  const [selectedExpense, setSelectedExpense] = useState<MaterialEntryResponse | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    vendor: '',
    amount: '',
    date: '',
    poNumber: '',
    expenseCategoryId: '',
  });
  const [expenseSubmitting, setExpenseSubmitting] = useState(false);

  // Bulk approve state
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(new Set());
  const [bulkApproving, setBulkApproving] = useState(false);

  // Lightbox state
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [sheetsRes, expenseRes, timeOffRes, catRes] = await Promise.all([
        apiGet<ApiSuccessResponse<TimeSheetSummary[]>>('/api/time-sheets/pending-approval'),
        apiGet<ApiSuccessResponse<MaterialEntryResponse[]>>('/api/material-entries'),
        apiGet<ApiSuccessResponse<TimeOffRequestResponse[]>>('/api/time-off/pending-approval'),
        apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories'),
      ]);
      setTimeSheets(sheetsRes.data);
      setCategories(catRes.data);
      const pendingExpenses = expenseRes.data.filter(
        (e) => e.isSentToAccountsPayable && !e.isApprovedByAccountsPayable,
      );
      setExpenses(pendingExpenses);
      setTimeOffRequests(timeOffRes.data);

      // Resolve receipt storage keys to pre-signed URLs
      const pairs = await Promise.all(
        pendingExpenses.map(async (expense) => {
          if (!expense.receiptUrl) return null;
          try {
            const url = await resolveStorageFileUrl(expense.receiptUrl);
            return [expense.id, url] as const;
          } catch {
            return null;
          }
        }),
      );
      const urls: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) urls[pair[0]] = pair[1];
      }
      setReceiptUrls(urls);
    } catch {
      // Errors handled silently; user sees empty state
    }
  }, []);

  useEffect(() => {
    fetchData().finally(() => setLoading(false));

    // Poll for updates every 30 seconds so approvals resolved by other users disappear
    const interval = setInterval(() => {
      fetchData();
    }, 30_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  function openExpenseDialog(expense: MaterialEntryResponse) {
    setSelectedExpense(expense);
    setExpenseForm({
      vendor: expense.vendor,
      amount: String(expense.amount),
      date: expense.date.split('T')[0],
      poNumber: expense.poNumber ?? '',
      expenseCategoryId: expense.expenseCategoryId ?? '',
    });
  }

  async function handleSaveAndApproveExpense() {
    if (!selectedExpense) return;
    setExpenseSubmitting(true);
    try {
      await apiPut(`/api/material-entries/${selectedExpense.id}`, {
        vendor: expenseForm.vendor.trim(),
        amount: parseFloat(expenseForm.amount),
        date: expenseForm.date,
        poNumber: expenseForm.poNumber.trim() || null,
        expenseCategoryId: expenseForm.expenseCategoryId || null,
      });
      await apiPost(`/api/material-entries/${selectedExpense.id}/approve`);
      setSelectedExpense(null);
      await fetchData();
    } catch {
      // Silently fail
    } finally {
      setExpenseSubmitting(false);
    }
  }

  async function handleTimeOffAction(requestId: string, action: 'approve' | 'deny') {
    try {
      await apiPost(`/api/time-off/${requestId}/${action}`);
      addToast('success', `Time-off request ${action === 'approve' ? 'approved' : 'denied'}`);
      await fetchData();
    } catch {
      addToast('error', `Failed to ${action} time-off request`);
    }
  }

  function toggleExpenseSelection(id: string) {
    setSelectedExpenseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllExpenses() {
    if (selectedExpenseIds.size === expenses.length) {
      setSelectedExpenseIds(new Set());
    } else {
      setSelectedExpenseIds(new Set(expenses.map((e) => e.id)));
    }
  }

  async function handleBulkApproveExpenses() {
    if (selectedExpenseIds.size === 0) return;
    setBulkApproving(true);
    try {
      const result = await apiPost<ApiSuccessResponse<BulkApproveMaterialEntriesResponse>>(
        '/api/material-entries/bulk-approve',
        { ids: Array.from(selectedExpenseIds) },
      );
      const { approvedCount, errors } = result.data;
      if (approvedCount > 0) {
        addToast('success', `${approvedCount} expense${approvedCount !== 1 ? 's' : ''} approved`);
      }
      if (errors.length > 0) {
        addToast(
          'error',
          `${errors.length} expense${errors.length !== 1 ? 's' : ''} could not be approved`,
        );
      }
      setSelectedExpenseIds(new Set());
      await fetchData();
    } catch {
      addToast('error', 'Failed to bulk approve expenses');
    } finally {
      setBulkApproving(false);
    }
  }

  const totalPending = timeSheets.length + expenses.length + timeOffRequests.length;

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text-primary">Approvals</h1>
        <p className="mt-1 text-text-secondary">
          {totalPending > 0
            ? `${totalPending} item${totalPending !== 1 ? 's' : ''} awaiting approval`
            : 'No pending approvals'}
        </p>
      </div>

      <Tabs
        tabs={[
          {
            id: 'time-sheets',
            label: `Time Sheets (${timeSheets.length})`,
            content: (
              <TimeSheetsTab
                timeSheets={timeSheets}
                onRowClick={(id) => router.push(`/approvals/time-sheet/${id}`)}
              />
            ),
          },
          {
            id: 'expenses',
            label: `Expenses (${expenses.length})`,
            content: (
              <ExpensesTab
                expenses={expenses}
                receiptUrls={receiptUrls}
                onRowClick={openExpenseDialog}
                onProjectClick={(projectId) => router.push(`/projects/${projectId}`)}
                selectedIds={selectedExpenseIds}
                onToggleSelect={toggleExpenseSelection}
                onToggleSelectAll={toggleSelectAllExpenses}
                onBulkApprove={handleBulkApproveExpenses}
                bulkApproving={bulkApproving}
              />
            ),
          },
          {
            id: 'time-off',
            label: `Time Off (${timeOffRequests.length})`,
            content: <TimeOffTab requests={timeOffRequests} onAction={handleTimeOffAction} />,
          },
        ]}
      />

      {/* Expense detail dialog */}
      <Dialog
        open={!!selectedExpense}
        onClose={() => setSelectedExpense(null)}
        title="Expense Details"
        className="max-w-2xl"
      >
        {selectedExpense && (
          <div className="space-y-4">
            {/* Receipt image */}
            {receiptUrls[selectedExpense.id] && (
              <div className="relative">
                <img
                  src={receiptUrls[selectedExpense.id]}
                  alt="Receipt"
                  className="w-full max-h-[300px] object-contain rounded-lg border border-border cursor-pointer"
                  onClick={() => setLightboxUrl(receiptUrls[selectedExpense.id])}
                  title="Click to view fullscreen"
                />
                <ReceiptPdfButton
                  src={receiptUrls[selectedExpense.id]}
                  className="absolute bottom-2 right-2 bg-white/90 shadow-sm border border-border"
                />
              </div>
            )}

            {/* Info row */}
            <div className="flex flex-wrap items-center gap-4 text-sm text-text-secondary">
              <span>{selectedExpense.employeeName}</span>
              <a
                href={`/projects/${selectedExpense.projectId}`}
                className="text-primary hover:text-primary/80 underline"
                onClick={(e) => {
                  e.preventDefault();
                  router.push(`/projects/${selectedExpense.projectId}`);
                }}
              >
                {selectedExpense.projectJobNumber} - {selectedExpense.projectName}
              </a>
            </div>

            {/* Category */}
            <Select
              label="Category"
              value={expenseForm.expenseCategoryId}
              onChange={(e) => setExpenseForm((f) => ({ ...f, expenseCategoryId: e.target.value }))}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Select category"
            />

            {/* Editable fields */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input
                  label="Vendor"
                  value={expenseForm.vendor}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, vendor: e.target.value }))}
                />
              </div>
              <div>
                <Input
                  label="Amount ($)"
                  type="currency"
                  step="0.01"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div>
                <DateInput
                  label="Date"
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, date: e.target.value }))}
                />
              </div>
              <div>
                <Input
                  label="PO Number"
                  value={expenseForm.poNumber}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, poNumber: e.target.value }))}
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setSelectedExpense(null)}>
                Close
              </Button>
              <Button
                onClick={handleSaveAndApproveExpense}
                loading={expenseSubmitting}
                disabled={expenseSubmitting}
              >
                Save & Approve
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Fullscreen lightbox with PDF download */}
      {lightboxUrl && (
        <ImageLightbox src={lightboxUrl} alt="Receipt" onClose={() => setLightboxUrl(null)} />
      )}
    </div>
  );
}

function TimeSheetsTab({
  timeSheets,
  onRowClick,
}: {
  timeSheets: TimeSheetSummary[];
  onRowClick: (id: string) => void;
}) {
  if (timeSheets.length === 0) {
    return (
      <Card className="text-center">
        <p className="text-text-secondary text-sm">No pending time sheet approvals</p>
      </Card>
    );
  }

  return (
    <Card padding="none" className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-collapse text-sm">
        <thead>
          <tr className="bg-sidebar">
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              #
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Week
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Employees
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Projects
            </th>
            <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
              Hours
            </th>
            <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
              Entries
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Submitted
            </th>
            <th className="border-b border-border px-4 py-3 text-center font-semibold text-text-primary">
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {timeSheets.map((sheet) => {
            const weekStart = new Date(sheet.weekStartDate.slice(0, 10) + 'T12:00:00');
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            const weekEndLabel = `Week Ending ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

            const submittedLabel = sheet.submittedAt
              ? new Date(sheet.submittedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : '—';

            return (
              <tr
                key={sheet.id}
                className="hover:bg-sidebar/30 transition-colors cursor-pointer"
                onClick={() => onRowClick(sheet.id)}
              >
                <td className="border-b border-border px-4 py-3 text-text-secondary font-mono text-xs">
                  {formatTimesheetNumber(sheet.timesheetNumber)}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {weekEndLabel}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {sheet.employees.join(', ') || '—'}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary max-w-[200px] truncate">
                  {sheet.projects.join(', ') || '—'}
                </td>
                <td className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                  {sheet.totalHours}
                </td>
                <td className="border-b border-border px-4 py-3 text-right text-text-secondary">
                  {sheet.entryCount}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-secondary text-xs">
                  {submittedLabel}
                </td>
                <td className="border-b border-border px-4 py-3 text-center">
                  <Badge variant={getStatusBadgeVariant(sheet.status)}>
                    {TimeSheetStatusLabels[sheet.status]}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function ExpensesTab({
  expenses,
  receiptUrls,
  onRowClick,
  onProjectClick,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onBulkApprove,
  bulkApproving,
}: {
  expenses: MaterialEntryResponse[];
  receiptUrls: Record<string, string>;
  onRowClick: (expense: MaterialEntryResponse) => void;
  onProjectClick: (projectId: number) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onBulkApprove: () => void;
  bulkApproving: boolean;
}): React.ReactNode {
  if (expenses.length === 0) {
    return (
      <Card className="text-center">
        <p className="text-text-secondary text-sm">No pending expense approvals</p>
      </Card>
    );
  }

  const allSelected = selectedIds.size === expenses.length;

  return (
    <div className="flex flex-col gap-3">
      {selectedIds.size > 0 && (
        <div className="flex items-center justify-end">
          <Button onClick={onBulkApprove} loading={bulkApproving} disabled={bulkApproving}>
            Approve Selected ({selectedIds.size})
          </Button>
        </div>
      )}
      <Card padding="none" className="overflow-x-auto">
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead>
            <tr className="bg-sidebar">
              <th className="border-b border-border px-4 py-3 w-10">
                <Checkbox checked={allSelected} onChange={onToggleSelectAll} size="sm" />
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary w-16">
                Receipt
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                Date
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                First Name
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                Last Name
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                Project
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                Category
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                Vendor
              </th>
              <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                Amount
              </th>
              <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                PO #
              </th>
              <th className="border-b border-border px-4 py-3 w-10" />
            </tr>
          </thead>
          <tbody>
            {expenses.map((expense) => (
              <tr
                key={expense.id}
                className="hover:bg-sidebar/30 transition-colors cursor-pointer"
                onClick={() => onRowClick(expense)}
              >
                <td
                  className="border-b border-border px-4 py-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Checkbox
                    checked={selectedIds.has(expense.id)}
                    onChange={() => onToggleSelect(expense.id)}
                    size="sm"
                  />
                </td>
                <td className="border-b border-border px-4 py-3">
                  {receiptUrls[expense.id] ? (
                    <div className="flex items-center gap-1">
                      <img
                        src={receiptUrls[expense.id]}
                        alt="Receipt"
                        className="h-10 w-10 rounded border border-border object-cover"
                      />
                      <ReceiptPdfButton src={receiptUrls[expense.id]} />
                    </div>
                  ) : (
                    <span className="text-text-secondary text-xs">--</span>
                  )}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {new Date(expense.date.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {expense.employeeFirstName}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {expense.employeeLastName}
                </td>
                <td className="border-b border-border px-4 py-3">
                  {expense.projectId ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-0 py-0 text-primary hover:text-primary/80 underline text-left"
                      onClick={(e) => {
                        e.stopPropagation();
                        onProjectClick(expense.projectId!);
                      }}
                    >
                      {expense.projectJobNumber} - {expense.projectName}
                    </Button>
                  ) : (
                    <span className="text-text-tertiary">{'\u2014'}</span>
                  )}
                </td>
                <td className="border-b border-border px-4 py-3">
                  {expense.expenseCategoryName && (
                    <Badge variant="default">{expense.expenseCategoryName}</Badge>
                  )}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {expense.vendor}
                </td>
                <td className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                  {formatCurrency(expense.amount)}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-secondary">
                  {expense.poNumber || '—'}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-secondary">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="h-4 w-4"
                  >
                    <path
                      fillRule="evenodd"
                      d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                      clipRule="evenodd"
                    />
                  </svg>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function TimeOffTab({
  requests,
  onAction,
}: {
  requests: TimeOffRequestResponse[];
  onAction: (id: string, action: 'approve' | 'deny') => void;
}) {
  if (requests.length === 0) {
    return (
      <Card className="text-center">
        <p className="text-text-secondary text-sm">No pending time-off approvals</p>
      </Card>
    );
  }

  return (
    <Card padding="none" className="overflow-x-auto">
      <table className="w-full min-w-[700px] border-collapse text-sm">
        <thead>
          <tr className="bg-sidebar">
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              First Name
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Last Name
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Requested By
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Type
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Dates
            </th>
            <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
              Notes
            </th>
            <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {requests.map((req) => {
            const start = new Date(req.startDate.slice(0, 10) + 'T12:00:00').toLocaleDateString(
              'en-US',
              {
                month: 'short',
                day: 'numeric',
              },
            );
            const end = new Date(req.endDate.slice(0, 10) + 'T12:00:00').toLocaleDateString(
              'en-US',
              {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              },
            );
            const dateRange = start === end ? end : `${start} - ${end}`;

            return (
              <tr key={req.id} className="hover:bg-sidebar/30 transition-colors">
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {req.employeeFirstName}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {req.employeeLastName}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-secondary">
                  {req.requestedByEmployeeName}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">
                  {TIME_OFF_TYPE_LABELS[req.type as TimeOffType] ?? req.type}
                </td>
                <td className="border-b border-border px-4 py-3 text-text-primary">{dateRange}</td>
                <td className="border-b border-border px-4 py-3 text-text-secondary max-w-[200px] truncate">
                  {req.notes || '—'}
                </td>
                <td className="border-b border-border px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-danger border-danger hover:bg-danger/10"
                      onClick={() => onAction(req.id, 'deny')}
                    >
                      Deny
                    </Button>
                    <Button size="sm" onClick={() => onAction(req.id, 'approve')}>
                      Approve
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
