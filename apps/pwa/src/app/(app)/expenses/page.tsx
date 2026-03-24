'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatDate, formatCurrency } from '@/lib/utils';
import type { UnifiedExpenseEntry, ApiSuccessResponse } from '@spectra/shared';
import { EXPENSE_CATEGORY_API_PATH } from '@spectra/shared';

export default function ExpensesListPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [expenses, setExpenses] = useState<UnifiedExpenseEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<UnifiedExpenseEntry[]>>('/api/expenses', {
        includeDrafts: 'true',
      });
      setExpenses(res.data);
    } catch {
      addToast('error', 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleFinalizeDraft(e: React.MouseEvent, expense: UnifiedExpenseEntry) {
    e.stopPropagation();
    try {
      const apiPath = EXPENSE_CATEGORY_API_PATH[expense.category] ?? '/api/material-entries';
      await apiPut(`${apiPath}/${expense.id}`, { isDraft: false });
      addToast('success', 'Draft finalized');
      loadData();
    } catch {
      addToast('error', 'Failed to finalize draft');
    }
  }

  function getStatusBadge(item: UnifiedExpenseEntry) {
    if (item.isApprovedByAccountsPayable) return <Badge variant="success">Approved</Badge>;
    if (item.isSentToAccountsPayable) return <Badge variant="warning">Pending AP</Badge>;
    if (item.isDraft) return <Badge variant="default">Draft</Badge>;
    return <Badge variant="primary">Created</Badge>;
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Credit Card Expenses</h1>
        <Button size="sm" onClick={() => router.push('/expenses/new')}>
          + New
        </Button>
      </div>

      {expenses.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary text-sm">No expense entries found.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {expenses.map((expense) => (
            <Card
              key={expense.id}
              padding="sm"
              className="active:bg-sidebar/50 cursor-pointer"
              onClick={() => router.push(`/expenses/${expense.id}?category=${expense.category}`)}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-text-primary">
                      {expense.vendorOrName}
                    </span>
                    {getStatusBadge(expense)}
                  </div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <Badge variant="default" className="text-[10px] px-1.5 py-0">
                      {expense.expenseCategoryName}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-secondary truncate">
                    {expense.projectName
                      ? `${expense.projectJobNumber} - ${expense.projectName}`
                      : '\u2014'}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {expense.date ? formatDate(expense.date) : '\u2014'} --{' '}
                    {formatCurrency(expense.amount)}
                  </p>
                </div>
                <div className="flex gap-1 ml-2" onClick={(e) => e.stopPropagation()}>
                  {expense.isDraft && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(e) => handleFinalizeDraft(e, expense)}
                    >
                      Finalize
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
