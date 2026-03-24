'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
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
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'}/api/payroll/${payrollRunId}/export-csv`,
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
      addToast('success', 'CSV downloaded');
    } catch {
      addToast('error', 'Failed to export CSV');
    }
  }

  if (loading) return <PageLoading />;
  if (!run) return <div className="text-text-secondary text-sm">Payroll run not found</div>;

  const totalCost =
    run.totalLaborCost + run.totalPtoCost + run.totalBenefitsCost + run.totalPayrollTax;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-bold text-text-primary leading-tight">
          Week Ending {formatDate(run.weekEndingDate)}
        </h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/payroll')}>
          Back
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {/* Run Details */}
        <Card>
          <CardTitle>Run Details</CardTitle>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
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
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Input
                      type="number"
                      step="0.01"
                      value={taxRatePercent}
                      onChange={(e) => setTaxRatePercent(e.target.value)}
                      className="w-20 !py-1.5 !text-sm"
                    />
                    <span className="text-text-secondary text-xs">%</span>
                    <Button size="sm" loading={savingTaxRate} onClick={handleSaveTaxRate}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingTaxRate(false)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <span className="font-medium">{(run.payrollTaxRate * 100).toFixed(2)}%</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-1 py-0 text-xs text-primary"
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

        {/* Summary */}
        <Card>
          <CardTitle>Summary</CardTitle>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <SummaryTile label="Labor Cost" value={formatCurrency(run.totalLaborCost)} />
            <SummaryTile label="PTO Cost" value={formatCurrency(run.totalPtoCost)} />
            <SummaryTile label="Benefits" value={formatCurrency(run.totalBenefitsCost)} />
            <SummaryTile label="Payroll Tax" value={formatCurrency(run.totalPayrollTax)} />
            <div className="col-span-2 rounded-lg border border-primary/30 bg-primary-50 p-3 text-center">
              <p className="text-xs text-primary-700">Total</p>
              <p className="text-lg font-bold text-primary">{formatCurrency(totalCost)}</p>
            </div>
          </div>
        </Card>

        {/* Export button */}
        <Button variant="outline" onClick={handleExportCsv} className="w-full">
          Generate QuickBooks CSV
        </Button>

        {/* Employees */}
        <div>
          <h2 className="text-base font-semibold text-text-primary mb-2">
            Employees ({run.entries.length})
          </h2>
          <div className="flex flex-col gap-2">
            {run.entries.length === 0 ? (
              <Card className="text-center">
                <p className="text-text-secondary text-sm">No entries</p>
              </Card>
            ) : (
              run.entries.map((entry) => {
                const entryTotal =
                  entry.totalLaborCost +
                  entry.totalPtoCost +
                  entry.totalBenefitsCost +
                  entry.payrollTaxAmount;
                const totalHours = entry.totalStHours + entry.totalOtHours + entry.totalDtHours;
                return (
                  <Card
                    key={entry.id}
                    padding="sm"
                    className="active:bg-sidebar/50 cursor-pointer"
                    onClick={() =>
                      router.push(`/payroll/${payrollRunId}/employee/${entry.employeeId}`)
                    }
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-text-primary">
                          {entry.employeeName}
                        </p>
                        <p className="text-xs text-text-secondary">#{entry.employeeNumber}</p>
                        <p className="text-xs text-text-secondary mt-0.5">
                          {totalHours.toFixed(1)} hrs
                        </p>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <p className="text-sm font-semibold text-text-primary">
                          {formatCurrency(entryTotal)}
                        </p>
                        <p className="text-[10px] text-text-secondary">
                          Labor {formatCurrency(entry.totalLaborCost)}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-3 text-center">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className="text-base font-semibold">{value}</p>
    </div>
  );
}
