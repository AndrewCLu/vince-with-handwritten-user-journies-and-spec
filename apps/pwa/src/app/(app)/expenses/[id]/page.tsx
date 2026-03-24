'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { apiGet, apiPut, resolveStorageFileUrl } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { NumericInput } from '@/components/ui/numeric-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ImageLightbox } from '@/components/ui/image-lightbox';
import { ReceiptPdfButton } from '@/components/ui/receipt-pdf-button';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/utils';
import type { ApiSuccessResponse, ExpenseCategory, ExpenseCategoryResponse } from '@spectra/shared';
import { EXPENSE_CATEGORY_LABELS, EXPENSE_CATEGORY_API_PATH } from '@spectra/shared';

// Common shape returned by all 4 entry GET endpoints
interface EntryResponse {
  id: string;
  projectId: number | null;
  projectName: string | null;
  projectJobNumber: string | null;
  employeeId: number | null;
  employeeName: string | null;
  amount: number;
  poNumber: string | null;
  description: string | null;
  receiptUrl: string | null;
  committedCostEntryId?: string | null;
  expenseCategoryId?: string | null;
  isSentToAccountsPayable: boolean;
  isApprovedByAccountsPayable: boolean;
  isDraft?: boolean;
  createdAt: string;
  // Material/Rental/ToolsGeneral have vendor; Subcontractor has subcontractorName
  vendor?: string;
  subcontractorName?: string;
  date?: string | null;
  expenseCategoryName?: string | null;
}

function getVendorOrName(entry: EntryResponse): string {
  return entry.vendor ?? entry.subcontractorName ?? '';
}

export default function ExpenseDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const expenseId = params.id as string;
  const category = (searchParams.get('category') || 'material') as ExpenseCategory;
  const apiPath = EXPENSE_CATEGORY_API_PATH[category];

  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [expense, setExpense] = useState<EntryResponse | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [categories, setCategories] = useState<ExpenseCategoryResponse[]>([]);
  const [editForm, setEditForm] = useState({
    date: '',
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    expenseCategoryId: '',
  });

  const fetchData = useCallback(async () => {
    try {
      const [res, catRes] = await Promise.all([
        apiGet<ApiSuccessResponse<EntryResponse>>(`${apiPath}/${expenseId}`),
        apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories'),
      ]);
      setExpense(res.data);
      setCategories(catRes.data);
    } catch {
      addToast('error', 'Failed to load expense');
      router.push('/expenses');
    } finally {
      setLoading(false);
    }
  }, [expenseId, apiPath, addToast, router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    let cancelled = false;

    async function loadReceiptUrl() {
      if (!expense?.receiptUrl) {
        setReceiptUrl(null);
        return;
      }

      try {
        const resolvedUrl = await resolveStorageFileUrl(expense.receiptUrl);
        if (!cancelled) {
          setReceiptUrl(resolvedUrl);
        }
      } catch {
        if (!cancelled) {
          setReceiptUrl(null);
        }
      }
    }

    void loadReceiptUrl();

    return () => {
      cancelled = true;
    };
  }, [expense?.receiptUrl]);

  async function handleFinalize() {
    try {
      await apiPut(`/api/material-entries/${expenseId}`, { isDraft: false });
      addToast('success', 'Expense finalized');
      fetchData();
    } catch {
      addToast('error', 'Failed to finalize');
    }
  }

  function getStatusBadge(item: EntryResponse) {
    if (item.isApprovedByAccountsPayable) return <Badge variant="success">Approved</Badge>;
    if (item.isSentToAccountsPayable) return <Badge variant="warning">Pending AP</Badge>;
    if (item.isDraft) return <Badge variant="default">Draft</Badge>;
    return <Badge variant="primary">Created</Badge>;
  }

  function handleStartEdit() {
    if (!expense) return;

    setEditForm({
      date: expense.date ? expense.date.slice(0, 10) : '',
      vendor: getVendorOrName(expense),
      amount: expense.amount.toFixed(2),
      poNumber: expense.poNumber ?? '',
      description: expense.description ?? '',
      expenseCategoryId: expense.expenseCategoryId ?? '',
    });
    setIsEditing(true);
  }

  function handleCancelEdit() {
    setIsEditing(false);
  }

  async function handleSaveEdit() {
    if (!expense) return;

    const trimmedVendor = editForm.vendor.trim();
    if (!trimmedVendor) {
      addToast('error', 'Vendor / name is required');
      return;
    }

    const parsedAmount = Number.parseFloat(editForm.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      addToast('error', 'Amount must be greater than zero');
      return;
    }

    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {
        amount: parsedAmount,
        poNumber: editForm.poNumber.trim() || null,
        description: editForm.description.trim() || null,
      };

      if (category === 'subcontractor') {
        payload.subcontractorName = trimmedVendor;
        payload.date = editForm.date || null;
      } else {
        payload.vendor = trimmedVendor;
        payload.date = editForm.date;
      }

      // Include category for material entries
      if (category === 'material' && editForm.expenseCategoryId) {
        payload.expenseCategoryId = editForm.expenseCategoryId;
      }

      const response = await apiPut<ApiSuccessResponse<EntryResponse>>(
        `${apiPath}/${expenseId}`,
        payload,
      );
      setExpense(response.data);
      setIsEditing(false);
      addToast('success', 'Expense updated');
    } catch {
      addToast('error', 'Failed to update expense');
    } finally {
      setIsSaving(false);
    }
  }

  if (loading) return <PageLoading />;
  if (!expense) return null;

  const canEdit = !expense.isApprovedByAccountsPayable;
  const vendorLabel = category === 'subcontractor' ? 'Subcontractor' : 'Vendor';

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold text-text-primary">Expense</h1>
          {getStatusBadge(expense)}
        </div>
        <div className="flex items-center gap-2">
          {canEdit && !isEditing && (
            <Button variant="outline" size="sm" onClick={handleStartEdit}>
              Edit
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => router.push('/expenses')}>
            Back
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {receiptUrl && (
          <Card padding="sm">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-text-secondary">Receipt</p>
              <ReceiptPdfButton src={receiptUrl} />
            </div>
            <button type="button" onClick={() => setLightboxOpen(true)} className="w-full">
              <img
                src={receiptUrl}
                alt="Receipt"
                className="w-full max-h-[300px] object-contain rounded border border-border cursor-pointer hover:opacity-80 transition-opacity"
              />
            </button>
          </Card>
        )}

        {lightboxOpen && receiptUrl && (
          <ImageLightbox src={receiptUrl} alt="Receipt" onClose={() => setLightboxOpen(false)} />
        )}

        {isEditing ? (
          <>
            <Card>
              <div className="flex flex-col gap-3">
                {category === 'material' && categories.length > 0 && (
                  <Select
                    label="Category"
                    value={editForm.expenseCategoryId}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, expenseCategoryId: e.target.value }))
                    }
                    options={categories.map((c) => ({ value: c.id, label: c.name }))}
                    placeholder="Select category"
                  />
                )}
                <DateInput
                  label="Date"
                  value={editForm.date}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, date: e.target.value }))}
                  required
                />
                <Input
                  label={vendorLabel}
                  value={editForm.vendor}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, vendor: e.target.value }))}
                  required
                />
                <NumericInput
                  label="Amount"
                  mode="currency"
                  value={editForm.amount}
                  onChange={(amount) => setEditForm((prev) => ({ ...prev, amount }))}
                  placeholder="$0.00"
                />
                <Input
                  label="PO #"
                  value={editForm.poNumber}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, poNumber: e.target.value }))}
                />
                <Textarea
                  label="Description"
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Add context for this expense"
                />
              </div>
            </Card>
            <div className="flex gap-3 pb-4">
              <Button
                variant="outline"
                className="flex-1"
                onClick={handleCancelEdit}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleSaveEdit} loading={isSaving}>
                Save Changes
              </Button>
            </div>
          </>
        ) : (
          <Card>
            <div className="flex flex-col gap-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Category</span>
                <Badge variant="default">
                  {expense.expenseCategoryName || EXPENSE_CATEGORY_LABELS[category]}
                </Badge>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Date</span>
                <span className="text-sm font-medium text-text-primary">
                  {expense.date ? formatDate(expense.date) : '\u2014'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Employee</span>
                <span className="text-sm font-medium text-text-primary">
                  {expense.employeeName || '\u2014'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Project</span>
                <span className="text-sm font-medium text-text-primary">
                  {expense.projectName
                    ? `${expense.projectJobNumber} - ${expense.projectName}`
                    : '\u2014'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">{vendorLabel}</span>
                <span className="text-sm font-medium text-text-primary">
                  {getVendorOrName(expense)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Amount</span>
                <span className="text-sm font-bold text-text-primary">
                  {formatCurrency(expense.amount)}
                </span>
              </div>
              {expense.poNumber && (
                <div className="flex justify-between items-center">
                  <span className="text-sm text-text-secondary">PO #</span>
                  <span className="text-sm font-medium text-text-primary">{expense.poNumber}</span>
                </div>
              )}
              {expense.description && (
                <div className="border-t border-border pt-3 mt-1">
                  <p className="text-sm text-text-secondary">Description</p>
                  <p className="text-sm text-text-primary mt-1">{expense.description}</p>
                </div>
              )}
            </div>
          </Card>
        )}

        {expense.isDraft && category === 'material' && !isEditing && (
          <div className="flex gap-3 pb-4">
            <Button className="flex-1" onClick={handleFinalize}>
              Finalize
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
