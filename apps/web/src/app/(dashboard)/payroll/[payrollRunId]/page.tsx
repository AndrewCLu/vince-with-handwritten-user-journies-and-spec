'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardTitle } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { PayrollRunResponse, ApiSuccessResponse } from '@spectra/shared';

export default function PayrollRunDetailPage() {
  const router = useRouter();
  const params = useParams();
  const payrollRunId = params.payrollRunId as string;
  const { addToast } = useToast();

  const [run, setRun] = useState<PayrollRunResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingTaxRate, setEditingTaxRate] = useState(false);
  const [taxRatePercent, setTaxRatePercent] = useState('');
  const [savingTaxRate, setSavingTaxRate] = useState(false);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payrollRunId]);

  async function loadData() {
    try {
      const res = await apiGet<ApiSuccessResponse<PayrollRunResponse>>(
        `/api/payroll/${payrollRunId}`,
      );
      setRun(res.data);
      setTaxRatePercent((res.data.payrollTaxRate * 100).toFixed(2));
    } catch {
      addToast('error', 'Failed to load payroll run');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveTaxRate() {
    setSavingTaxRate(true);
    try {
      const payrollTaxRate = parseFloat(taxRatePercent) / 100;
      await apiPatch(`/api/payroll/${payrollRunId}/payroll-tax-rate`, { payrollTaxRate });
      addToast('success', 'Payroll tax rate updated');
      setEditingTaxRate(false);
      loadData();
    } catch {
      addToast('error', 'Failed to update payroll tax rate');
    } finally {
      setSavingTaxRate(false);
    }
  }

  async function handleExportCsv() {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/payroll/${payrollRunId}/export-csv`,
        { credentials: 'include' },
      );
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payroll-${payrollRunId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to export CSV');
    }
  }

  if (loading) return <PageLoading />;
  if (!run) return <div className="text-text-secondary">Payroll run not found</div>;

  return (
    <div>
      <Button variant="ghost" onClick={() => router.push('/payroll')} className="mb-4">
        &larr; Back to Payroll
      </Button>

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Payroll Run - Week Ending {formatDate(run.weekEndingDate)}
          </h1>
          <p className="text-sm text-text-secondary">Run Date: {formatDate(run.runDate)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportCsv}>
            Generate QuickBooks CSV
          </Button>
          <Badge variant={run.isLocked ? 'success' : 'warning'}>
            {run.isLocked ? 'Locked' : 'Unlocked'}
          </Badge>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <Card>
          <CardTitle>Run Details</CardTitle>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-text-secondary">Week Ending</dt>
              <dd className="text-sm font-medium">{formatDate(run.weekEndingDate)}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Run Date</dt>
              <dd className="text-sm font-medium">{formatDate(run.runDate)}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Status</dt>
              <dd className="text-sm">
                <Badge variant={run.isLocked ? 'success' : 'warning'}>
                  {run.isLocked ? 'Locked' : 'Unlocked'}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Payroll Tax Rate</dt>
              <dd className="text-sm">
                {editingTaxRate ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      step="0.01"
                      value={taxRatePercent}
                      onChange={(e) => setTaxRatePercent(e.target.value)}
                      className="w-24"
                    />
                    <span className="text-text-secondary">%</span>
                    <Button size="sm" loading={savingTaxRate} onClick={handleSaveTaxRate}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingTaxRate(false)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{(run.payrollTaxRate * 100).toFixed(2)}%</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-0 py-0 text-xs text-primary"
                      onClick={() => setEditingTaxRate(true)}
                    >
                      Edit
                    </Button>
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardTitle>Summary</CardTitle>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-6">
            <div className="rounded-lg border border-border p-3 text-center">
              <p className="text-xs text-text-secondary">Labor Cost</p>
              <p className="text-lg font-semibold">{formatCurrency(run.totalLaborCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3 text-center">
              <p className="text-xs text-text-secondary">PTO Cost</p>
              <p className="text-lg font-semibold">{formatCurrency(run.totalPtoCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3 text-center">
              <p className="text-xs text-text-secondary">Benefits</p>
              <p className="text-lg font-semibold">{formatCurrency(run.totalBenefitsCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3 text-center">
              <p className="text-xs text-text-secondary">Additional Pay</p>
              <p className="text-lg font-semibold">{formatCurrency(run.totalAdditionalPay)}</p>
            </div>
            <div className="rounded-lg border border-border p-3 text-center">
              <p className="text-xs text-text-secondary">Payroll Tax</p>
              <p className="text-lg font-semibold">{formatCurrency(run.totalPayrollTax)}</p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary-50 p-3 text-center">
              <p className="text-xs text-primary-700">Total</p>
              <p className="text-lg font-bold text-primary">
                {formatCurrency(
                  run.totalLaborCost +
                    run.totalPtoCost +
                    run.totalBenefitsCost +
                    run.totalAdditionalPay +
                    run.totalPayrollTax,
                )}
              </p>
            </div>
          </div>
        </Card>

        <Card padding="none">
          <div className="px-6 pt-6">
            <CardTitle>Employees ({run.entries.length})</CardTitle>
          </div>
          <div className="mt-4">
            <Table
              columns={[
                { key: 'employeeFirstName', header: 'First Name', sortable: true },
                { key: 'employeeLastName', header: 'Last Name', sortable: true },
                { key: 'employeeNumber', header: 'Employee #', sortable: true },
                {
                  key: 'qbAccountNumber',
                  header: 'QB Code',
                  render: (item: Record<string, unknown>) =>
                    (item.qbAccountNumber as string | null) ?? '-',
                },
                {
                  key: 'totalHours',
                  header: 'Hours',
                  render: (item: Record<string, unknown>) => {
                    const st = item.totalStHours as number;
                    const ot = item.totalOtHours as number;
                    const dt = item.totalDtHours as number;
                    return (st + ot + dt).toFixed(1);
                  },
                },
                {
                  key: 'totalLaborCost',
                  header: 'Labor',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(item.totalLaborCost as number),
                },
                {
                  key: 'totalBenefitsCost',
                  header: 'Benefits',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(item.totalBenefitsCost as number),
                },
                {
                  key: 'additionalPay',
                  header: 'Addl Pay',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(item.additionalPay as number),
                },
                {
                  key: 'payrollTaxAmount',
                  header: 'Tax',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(item.payrollTaxAmount as number),
                },
                {
                  key: 'total',
                  header: 'Total',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(
                      (item.totalLaborCost as number) +
                        (item.totalPtoCost as number) +
                        (item.totalBenefitsCost as number) +
                        (item.additionalPay as number) +
                        (item.payrollTaxAmount as number),
                    ),
                },
              ]}
              data={run.entries as unknown as Record<string, unknown>[]}
              onRowClick={(item) => {
                const entry = item as unknown as { employeeId: number };
                router.push(`/payroll/${payrollRunId}/employee/${entry.employeeId}`);
              }}
              emptyMessage="No entries"
              persistSortKey="payroll-run:employees"
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
