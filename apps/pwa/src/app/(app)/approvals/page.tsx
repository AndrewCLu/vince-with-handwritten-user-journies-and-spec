'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPut, resolveStorageFileUrl } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { CurrencyInput } from '@/components/ui/currency-input';
import { DateInput } from '@/components/ui/date-input';
import { Input } from '@/components/ui/input';
import { PageLoading } from '@/components/ui/loading';
import { ImageLightbox } from '@/components/ui/image-lightbox';
import { ReceiptPdfButton } from '@/components/ui/receipt-pdf-button';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { cn, formatCurrency } from '@/lib/utils';
import type {
  TimeSheetSummary,
  MaterialEntryResponse,
  TimeOffRequestResponse,
  ApiSuccessResponse,
  BulkApproveMaterialEntriesResponse,
  ExpenseCategoryResponse,
} from '@spectra/shared';
import { TimeSheetStatusLabels, formatTimesheetNumber } from '@spectra/shared';

const TIME_OFF_TYPE_LABELS: Record<string, string> = {
  VACATION: 'Vacation',
  SICK: 'Sick',
  PERSONAL: 'Personal',
  HOLIDAY: 'Holiday',
  OTHER: 'Other',
};

type TabValue = 'time-sheets' | 'expenses' | 'time-off';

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
  const [activeTab, setActiveTab] = useState<TabValue>('time-sheets');
  const [timeSheets, setTimeSheets] = useState<TimeSheetSummary[]>([]);
  const [expenses, setExpenses] = useState<MaterialEntryResponse[]>([]);
  const [timeOffRequests, setTimeOffRequests] = useState<TimeOffRequestResponse[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryResponse[]>([]);

  // Bulk approve state
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(new Set());
  const [bulkApproving, setBulkApproving] = useState(false);

  // Expense approval state
  const [editingExpense, setEditingExpense] = useState<MaterialEntryResponse | null>(null);
  const [editingExpenseReceiptUrl, setEditingExpenseReceiptUrl] = useState<string | null>(null);
  const [expenseReceiptUrls, setExpenseReceiptUrls] = useState<Record<string, string>>({});
  const [expenseForm, setExpenseForm] = useState({
    vendor: '',
    amount: '',
    date: '',
    poNumber: '',
    expenseCategoryId: '',
  });
  const [expenseSubmitting, setExpenseSubmitting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [sheetsRes, expenseRes, timeOffRes, catRes] = await Promise.all([
        apiGet<ApiSuccessResponse<TimeSheetSummary[]>>('/api/time-sheets/pending-approval'),
        apiGet<ApiSuccessResponse<MaterialEntryResponse[]>>('/api/material-entries'),
        apiGet<ApiSuccessResponse<TimeOffRequestResponse[]>>(
          '/api/time-off/pending-approval',
        ).catch(() => ({ data: [] as TimeOffRequestResponse[] })),
        apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories'),
      ]);
      setTimeSheets(sheetsRes.data);
      setTimeOffRequests(timeOffRes.data);
      setCategories(catRes.data);
      const pendingExpenses = expenseRes.data.filter(
        (e) => e.isSentToAccountsPayable && !e.isApprovedByAccountsPayable,
      );
      setExpenses(pendingExpenses);

      const receiptPairs = await Promise.all(
        pendingExpenses.map(async (expense) => {
          if (!expense.receiptUrl) {
            return null;
          }

          try {
            const resolvedUrl = await resolveStorageFileUrl(expense.receiptUrl);
            return [expense.id, resolvedUrl] as const;
          } catch {
            return null;
          }
        }),
      );

      const nextReceiptUrls: Record<string, string> = {};
      for (const pair of receiptPairs) {
        if (!pair) continue;
        nextReceiptUrls[pair[0]] = pair[1];
      }
      setExpenseReceiptUrls(nextReceiptUrls);
    } catch {
      addToast('error', 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchData();

    // Poll for updates every 30 seconds so approvals resolved by other users disappear
    const interval = setInterval(() => {
      fetchData();
    }, 30_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  async function openExpenseEdit(expense: MaterialEntryResponse) {
    let resolvedReceiptUrl: string | null = null;
    if (expense.receiptUrl) {
      const cachedReceiptUrl = expenseReceiptUrls[expense.id];
      if (cachedReceiptUrl) {
        resolvedReceiptUrl = cachedReceiptUrl;
      } else {
        try {
          const fetchedReceiptUrl = await resolveStorageFileUrl(expense.receiptUrl);
          resolvedReceiptUrl = fetchedReceiptUrl;
          setExpenseReceiptUrls((prev) => ({ ...prev, [expense.id]: fetchedReceiptUrl }));
        } catch {
          resolvedReceiptUrl = null;
        }
      }
    }

    setEditingExpense(expense);
    setEditingExpenseReceiptUrl(resolvedReceiptUrl);
    setExpenseForm({
      vendor: expense.vendor,
      amount: String(expense.amount),
      date: expense.date.split('T')[0],
      poNumber: expense.poNumber ?? '',
      expenseCategoryId: expense.expenseCategoryId ?? '',
    });
  }

  async function handleSaveAndApproveExpense() {
    if (!editingExpense) return;
    setExpenseSubmitting(true);
    try {
      await apiPut(`/api/material-entries/${editingExpense.id}`, {
        vendor: expenseForm.vendor.trim(),
        amount: parseFloat(expenseForm.amount || '0'),
        date: expenseForm.date,
        poNumber: expenseForm.poNumber.trim() || null,
        expenseCategoryId: expenseForm.expenseCategoryId || null,
      });
      await apiPost(`/api/material-entries/${editingExpense.id}/approve`);
      addToast('success', 'Expense approved');
      setEditingExpense(null);
      setEditingExpenseReceiptUrl(null);
      await fetchData();
    } catch {
      addToast('error', 'Failed to approve expense');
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

  // If editing an expense, show inline edit view
  if (editingExpense) {
    return (
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-text-primary">Expense Details</h1>
          <Button variant="ghost" size="sm" onClick={() => setEditingExpense(null)}>
            Back
          </Button>
        </div>

        <div className="flex flex-col gap-3">
          {(editingExpenseReceiptUrl || expenseReceiptUrls[editingExpense.id]) && (
            <Card padding="sm">
              <div className="relative">
                <img
                  src={editingExpenseReceiptUrl ?? expenseReceiptUrls[editingExpense.id]}
                  alt="Receipt"
                  className="w-full max-h-[300px] object-contain rounded border border-border cursor-pointer"
                  onClick={() =>
                    setLightboxUrl(
                      editingExpenseReceiptUrl ?? expenseReceiptUrls[editingExpense.id],
                    )
                  }
                />
                <ReceiptPdfButton
                  src={editingExpenseReceiptUrl ?? expenseReceiptUrls[editingExpense.id]}
                  className="absolute bottom-2 right-2 bg-white/90 shadow-sm border border-border"
                />
              </div>
              <p className="text-[10px] text-text-secondary text-center mt-1">
                Tap to view fullscreen
              </p>
            </Card>
          )}

          <Card padding="sm">
            <p className="text-xs text-text-secondary">
              {editingExpense.employeeName} -- {editingExpense.projectJobNumber} -{' '}
              {editingExpense.projectName}
            </p>
          </Card>

          <Card>
            <div className="flex flex-col gap-3">
              <Select
                label="Category"
                value={expenseForm.expenseCategoryId}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, expenseCategoryId: e.target.value })
                }
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
                placeholder="Select category"
              />
              <Input
                label="Vendor"
                value={expenseForm.vendor}
                onChange={(e) => setExpenseForm({ ...expenseForm, vendor: e.target.value })}
              />
              <CurrencyInput
                label="Amount ($)"
                value={expenseForm.amount}
                onValueChange={(amount) => setExpenseForm({ ...expenseForm, amount })}
                placeholder="$0.00"
              />
              <DateInput
                label="Date"
                value={expenseForm.date}
                onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
              />
              <Input
                label="PO Number"
                value={expenseForm.poNumber}
                onChange={(e) => setExpenseForm({ ...expenseForm, poNumber: e.target.value })}
              />
            </div>
          </Card>

          <div className="flex gap-3 pb-4">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setEditingExpense(null);
                setEditingExpenseReceiptUrl(null);
              }}
            >
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={handleSaveAndApproveExpense}
              loading={expenseSubmitting}
            >
              Approve
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-text-primary">Approvals</h1>
        <p className="text-xs text-text-secondary mt-1">
          {totalPending > 0
            ? `${totalPending} item${totalPending !== 1 ? 's' : ''} awaiting approval`
            : 'No pending approvals'}
        </p>
      </div>

      {/* Tab navigation */}
      <div className="mb-4 flex border-b border-border">
        <button
          className={cn(
            'flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px text-center',
            activeTab === 'time-sheets'
              ? 'border-primary text-primary'
              : 'border-transparent text-text-secondary',
          )}
          onClick={() => setActiveTab('time-sheets')}
        >
          Time Sheets ({timeSheets.length})
        </button>
        <button
          className={cn(
            'flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px text-center',
            activeTab === 'expenses'
              ? 'border-primary text-primary'
              : 'border-transparent text-text-secondary',
          )}
          onClick={() => setActiveTab('expenses')}
        >
          Expenses ({expenses.length})
        </button>
        <button
          className={cn(
            'flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px text-center',
            activeTab === 'time-off'
              ? 'border-primary text-primary'
              : 'border-transparent text-text-secondary',
          )}
          onClick={() => setActiveTab('time-off')}
        >
          Time Off ({timeOffRequests.length})
        </button>
      </div>

      {activeTab === 'time-sheets' && (
        <>
          {timeSheets.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary text-sm">No pending time sheet approvals</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {timeSheets.map((sheet) => {
                const weekStart = new Date(sheet.weekStartDate.slice(0, 10) + 'T12:00:00');
                const weekEnd = new Date(weekStart);
                weekEnd.setDate(weekStart.getDate() + 6);
                const weekEndLabel = `Week Ending ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

                return (
                  <Card
                    key={sheet.id}
                    padding="sm"
                    className="active:bg-sidebar/50 cursor-pointer"
                    onClick={() => router.push(`/approvals/time-sheet/${sheet.id}`)}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        {sheet.timesheetNumber && (
                          <span className="text-xs font-mono text-text-secondary">
                            {formatTimesheetNumber(sheet.timesheetNumber)}
                          </span>
                        )}
                        <span className="text-sm font-semibold text-text-primary">
                          {weekEndLabel}
                        </span>
                      </div>
                      <Badge variant={getStatusBadgeVariant(sheet.status)}>
                        {TimeSheetStatusLabels[sheet.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary truncate">
                      {sheet.employees.join(', ') || 'No employees'}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {sheet.totalHours}h total -- {sheet.entryCount} entries
                      {sheet.submittedAt &&
                        ` -- Submitted ${new Date(sheet.submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
                    </p>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeTab === 'expenses' && (
        <>
          {expenses.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary text-sm">No pending expense approvals</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <Checkbox
                  checked={selectedExpenseIds.size === expenses.length}
                  onChange={toggleSelectAllExpenses}
                  label="Select All"
                />
                {selectedExpenseIds.size > 0 && (
                  <Button
                    size="sm"
                    onClick={handleBulkApproveExpenses}
                    loading={bulkApproving}
                    disabled={bulkApproving}
                  >
                    Approve Selected ({selectedExpenseIds.size})
                  </Button>
                )}
              </div>
              {expenses.map((expense) => (
                <div key={expense.id} className="flex items-start gap-3">
                  <div className="pt-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedExpenseIds.has(expense.id)}
                      onChange={() => toggleExpenseSelection(expense.id)}
                    />
                  </div>
                  <Card
                    padding="sm"
                    className="active:bg-sidebar/50 cursor-pointer flex-1 min-w-0"
                    onClick={() => {
                      void openExpenseEdit(expense);
                    }}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-semibold text-text-primary">
                            {expense.vendor}
                          </span>
                          <span className="text-sm font-bold text-text-primary">
                            {formatCurrency(expense.amount)}
                          </span>
                        </div>
                        {expense.expenseCategoryName && (
                          <div className="mb-0.5">
                            <Badge variant="default" className="text-[10px] px-1.5 py-0">
                              {expense.expenseCategoryName}
                            </Badge>
                          </div>
                        )}
                        <p className="text-xs text-text-secondary truncate">
                          {expense.projectJobNumber} - {expense.projectName}
                        </p>
                        <p className="text-xs text-text-secondary">
                          {expense.employeeName} --{' '}
                          {new Date(expense.date.slice(0, 10) + 'T12:00:00').toLocaleDateString(
                            'en-US',
                            {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            },
                          )}
                        </p>
                      </div>
                      {expenseReceiptUrls[expense.id] && (
                        <div className="flex items-center gap-1 ml-2 shrink-0">
                          <img
                            src={expenseReceiptUrls[expense.id]}
                            alt="Receipt"
                            className="h-12 w-12 rounded border border-border object-cover"
                          />
                          <ReceiptPdfButton src={expenseReceiptUrls[expense.id]} />
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {activeTab === 'time-off' && (
        <>
          {timeOffRequests.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary text-sm">No pending time-off approvals</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {timeOffRequests.map((req) => {
                const start = new Date(req.startDate + 'T12:00:00').toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });
                const end = new Date(req.endDate + 'T12:00:00').toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });
                const dateRange = start === end ? end : `${start} - ${end}`;

                return (
                  <Card key={req.id} padding="sm">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-semibold text-text-primary">
                        {req.employeeName}
                      </span>
                      <Badge variant="warning">{TIME_OFF_TYPE_LABELS[req.type] ?? req.type}</Badge>
                    </div>
                    <p className="text-xs text-text-secondary">{dateRange}</p>
                    {req.requestedByEmployeeName !== req.employeeName && (
                      <p className="text-xs text-text-secondary">
                        Requested by {req.requestedByEmployeeName}
                      </p>
                    )}
                    {req.notes && (
                      <p className="text-xs text-text-secondary mt-1 line-clamp-2">{req.notes}</p>
                    )}
                    <div className="flex gap-2 mt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 text-danger border-danger"
                        onClick={() => handleTimeOffAction(req.id, 'deny')}
                      >
                        Deny
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => handleTimeOffAction(req.id, 'approve')}
                      >
                        Approve
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Fullscreen lightbox */}
      {lightboxUrl && (
        <ImageLightbox src={lightboxUrl} alt="Receipt" onClose={() => setLightboxUrl(null)} />
      )}
    </div>
  );
}
