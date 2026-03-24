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
import type { PayrollEntryResponse, TimeEntryResponse, ApiSuccessResponse } from '@spectra/shared';
import {
  WeekdayLabels,
  type WeekdayType,
  ShiftLabels,
  Shift,
  type ShiftType,
} from '@spectra/shared';

interface PayrollEmployeeDetail extends PayrollEntryResponse {
  timeEntries?: TimeEntryResponse[];
}

export default function EmployeePayrollDetailPage() {
  const router = useRouter();
  const params = useParams();
  const payrollRunId = params.payrollRunId as string;
  const employeeId = params.employeeId as string;
  const { addToast } = useToast();

  const [entry, setEntry] = useState<PayrollEmployeeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingQbCode, setEditingQbCode] = useState(false);
  const [qbCodeValue, setQbCodeValue] = useState('');
  const [savingQbCode, setSavingQbCode] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editValues, setEditValues] = useState({
    totalStHours: 0,
    totalOtHours: 0,
    totalDtHours: 0,
    ptoVacationHours: 0,
    ptoHolidayHours: 0,
    ptoSickHours: 0,
    ptoPersonalHours: 0,
    hourlyRate: 0,
    qbAccountNumber: '',
  });

  useEffect(() => {
    apiGet<ApiSuccessResponse<PayrollEmployeeDetail>>(
      `/api/payroll/${payrollRunId}/employee/${employeeId}`,
    )
      .then((res) => {
        setEntry(res.data);
        setQbCodeValue(res.data.qbAccountNumber ?? '');
      })
      .catch(() => addToast('error', 'Failed to load payroll entry'))
      .finally(() => setLoading(false));
  }, [payrollRunId, employeeId, addToast]);

  async function handleSaveQbCode() {
    if (!entry) return;
    setSavingQbCode(true);
    try {
      const res = await apiPatch<ApiSuccessResponse<PayrollEntryResponse>>(
        `/api/payroll/${payrollRunId}/entries/${entry.id}`,
        { qbAccountNumber: qbCodeValue || undefined },
      );
      setEntry((prev) => (prev ? { ...prev, qbAccountNumber: res.data.qbAccountNumber } : prev));
      setEditingQbCode(false);
      addToast('success', 'QB code updated');
    } catch {
      addToast('error', 'Failed to update QB code');
    } finally {
      setSavingQbCode(false);
    }
  }

  function enterEditMode() {
    if (!entry) return;
    setEditValues({
      totalStHours: entry.totalStHours,
      totalOtHours: entry.totalOtHours,
      totalDtHours: entry.totalDtHours,
      ptoVacationHours: entry.ptoVacationHours,
      ptoHolidayHours: entry.ptoHolidayHours,
      ptoSickHours: entry.ptoSickHours,
      ptoPersonalHours: entry.ptoPersonalHours,
      hourlyRate: entry.hourlyRate,
      qbAccountNumber: entry.qbAccountNumber ?? '',
    });
    setEditingQbCode(false);
    setIsEditMode(true);
  }

  function cancelEditMode() {
    setIsEditMode(false);
  }

  async function handleSaveEdit() {
    if (!entry) return;
    setSaving(true);
    try {
      const res = await apiPatch<ApiSuccessResponse<PayrollEntryResponse>>(
        `/api/payroll/${payrollRunId}/entries/${entry.id}`,
        {
          totalStHours: editValues.totalStHours,
          totalOtHours: editValues.totalOtHours,
          totalDtHours: editValues.totalDtHours,
          ptoVacationHours: editValues.ptoVacationHours,
          ptoHolidayHours: editValues.ptoHolidayHours,
          ptoSickHours: editValues.ptoSickHours,
          ptoPersonalHours: editValues.ptoPersonalHours,
          hourlyRate: editValues.hourlyRate,
          qbAccountNumber: editValues.qbAccountNumber || undefined,
        },
      );
      setEntry((prev) => (prev ? { ...prev, ...res.data } : prev));
      setQbCodeValue(res.data.qbAccountNumber ?? '');
      setIsEditMode(false);
      addToast('success', 'Payroll entry updated');
    } catch {
      addToast('error', 'Failed to save payroll entry');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageLoading />;
  if (!entry) return <div className="text-text-secondary">Payroll entry not found</div>;

  const totalHours = entry.totalStHours + entry.totalOtHours + entry.totalDtHours;
  const totalPtoHours =
    entry.ptoVacationHours + entry.ptoHolidayHours + entry.ptoSickHours + entry.ptoPersonalHours;
  const benefitSnapshots = entry.benefitSnapshots.filter((s) => !s.isDeduction);
  const deductionSnapshots = entry.benefitSnapshots.filter((s) => s.isDeduction);

  // Compute per-shift breakdown from time entries
  const shiftBreakdown = computeShiftBreakdown(entry.timeEntries ?? []);

  return (
    <div>
      <Button
        variant="ghost"
        onClick={() => router.push(`/payroll/${payrollRunId}`)}
        className="mb-4"
      >
        &larr; Back to Payroll Run
      </Button>

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            {entry.employeeName} - Weekly Payroll
          </h1>
          <p className="text-sm text-text-secondary">Employee #{entry.employeeNumber}</p>
        </div>
        <div className="flex gap-2">
          {isEditMode ? (
            <>
              <Button variant="secondary" onClick={cancelEditMode} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSaveEdit} loading={saving}>
                Save
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={enterEditMode}>
              Edit
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <Card>
          <CardTitle>Employee Details</CardTitle>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
            <div>
              <dt className="text-xs text-text-secondary">Home Base</dt>
              <dd className="text-sm font-medium">{entry.homeBaseTitle}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Pay Classification</dt>
              <dd className="text-sm font-medium">{entry.payClassificationTitle}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Hourly Rate</dt>
              <dd className="text-sm font-medium">
                {isEditMode ? (
                  <Input
                    type="number"
                    min={0}
                    step={0.001}
                    value={editValues.hourlyRate}
                    onChange={(e) =>
                      setEditValues((prev) => ({
                        ...prev,
                        hourlyRate: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-28"
                  />
                ) : (
                  formatCurrency(entry.hourlyRate, 3)
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Benefits to PTO</dt>
              <dd className="text-sm">
                <Badge variant={entry.benefitsAppliedToPto ? 'primary' : 'secondary'}>
                  {entry.benefitsAppliedToPto ? 'Yes' : 'No'}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">QB Code</dt>
              <dd className="text-sm">
                {isEditMode ? (
                  <Input
                    type="text"
                    value={editValues.qbAccountNumber}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, qbAccountNumber: e.target.value }))
                    }
                    className="w-24"
                    placeholder="e.g. 56"
                  />
                ) : editingQbCode ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      value={qbCodeValue}
                      onChange={(e) => setQbCodeValue(e.target.value)}
                      className="w-24"
                      placeholder="e.g. 56"
                    />
                    <Button size="sm" loading={savingQbCode} onClick={handleSaveQbCode}>
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingQbCode(false);
                        setQbCodeValue(entry.qbAccountNumber ?? '');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{entry.qbAccountNumber ?? '-'}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-0 py-0 text-xs text-primary"
                      onClick={() => setEditingQbCode(true)}
                    >
                      Edit
                    </Button>
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </Card>

        {entry.timeEntries && entry.timeEntries.length > 0 && (
          <Card padding="none">
            <div className="px-6 pt-6">
              <CardTitle>Time Entries</CardTitle>
            </div>
            <div className="mt-4">
              <Table
                columns={[
                  {
                    key: 'date',
                    header: 'Date',
                    sortable: true,
                    render: (item: Record<string, unknown>) => formatDate(item.date as string),
                  },
                  {
                    key: 'weekday',
                    header: 'Day',
                    render: (item: Record<string, unknown>) =>
                      WeekdayLabels[item.weekday as WeekdayType],
                  },
                  {
                    key: 'projectJobNumber',
                    header: 'Job #',
                    render: (item: Record<string, unknown>) =>
                      (item.projectJobNumber as string | null) ?? 'PTO',
                  },
                  {
                    key: 'shift',
                    header: 'Shift',
                    render: (item: Record<string, unknown>) =>
                      ShiftLabels[(item.shift as ShiftType) ?? 'FIRST'],
                  },
                  { key: 'standardTimeHours', header: 'ST' },
                  { key: 'overtimeHours', header: 'OT' },
                  { key: 'doubleTimeHours', header: 'DT' },
                ]}
                data={entry.timeEntries as unknown as Record<string, unknown>[]}
                persistSortKey="payroll-employee:time-entries"
              />
            </div>
          </Card>
        )}

        <Card>
          <CardTitle>Hours Summary</CardTitle>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-2 pr-4 text-xs font-medium text-text-secondary" />
                  <th className="pb-2 px-4 text-center text-xs font-medium text-text-secondary">
                    ST
                  </th>
                  <th className="pb-2 px-4 text-center text-xs font-medium text-text-secondary">
                    OT
                  </th>
                  <th className="pb-2 px-4 text-center text-xs font-medium text-text-secondary">
                    DT
                  </th>
                  <th className="pb-2 pl-4 text-center text-xs font-medium text-text-secondary">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {([Shift.FIRST, Shift.SECOND, Shift.THIRD] as ShiftType[]).map((shift) => {
                  const row = shiftBreakdown[shift];
                  const rowTotal = row.st + row.ot + row.dt;
                  if (rowTotal === 0) return null;
                  return (
                    <tr key={shift} className="border-b border-border/50">
                      <td className="py-2 pr-4 text-sm text-text-primary">{ShiftLabels[shift]}</td>
                      <td className="py-2 px-4 text-center tabular-nums">{row.st || '-'}</td>
                      <td className="py-2 px-4 text-center tabular-nums">{row.ot || '-'}</td>
                      <td className="py-2 px-4 text-center tabular-nums">{row.dt || '-'}</td>
                      <td className="py-2 pl-4 text-center font-medium tabular-nums">{rowTotal}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-border font-semibold">
                  <td className="pt-2 pr-4 text-sm text-text-primary">Total</td>
                  <td className="pt-2 px-4 text-center tabular-nums">
                    {isEditMode ? (
                      <Input
                        type="number"
                        min={0}
                        step={0.25}
                        value={editValues.totalStHours}
                        onChange={(e) =>
                          setEditValues((prev) => ({
                            ...prev,
                            totalStHours: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className="w-20 text-center"
                      />
                    ) : (
                      entry.totalStHours || '-'
                    )}
                  </td>
                  <td className="pt-2 px-4 text-center tabular-nums">
                    {isEditMode ? (
                      <Input
                        type="number"
                        min={0}
                        step={0.25}
                        value={editValues.totalOtHours}
                        onChange={(e) =>
                          setEditValues((prev) => ({
                            ...prev,
                            totalOtHours: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className="w-20 text-center"
                      />
                    ) : (
                      entry.totalOtHours || '-'
                    )}
                  </td>
                  <td className="pt-2 px-4 text-center tabular-nums">
                    {isEditMode ? (
                      <Input
                        type="number"
                        min={0}
                        step={0.25}
                        value={editValues.totalDtHours}
                        onChange={(e) =>
                          setEditValues((prev) => ({
                            ...prev,
                            totalDtHours: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className="w-20 text-center"
                      />
                    ) : (
                      entry.totalDtHours || '-'
                    )}
                  </td>
                  <td className="pt-2 pl-4 text-center tabular-nums">{totalHours}</td>
                </tr>
                {totalPtoHours > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-2 pr-4 text-sm text-text-primary">PTO</td>
                    <td colSpan={3} className="py-2 px-4 text-center tabular-nums">
                      {totalPtoHours} hrs
                    </td>
                    <td className="py-2 pl-4 text-center">
                      <Badge variant={entry.benefitsAppliedToPto ? 'primary' : 'secondary'}>
                        Benefits: {entry.benefitsAppliedToPto ? 'Yes' : 'No'}
                      </Badge>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {(totalPtoHours > 0 || isEditMode) && (
          <Card>
            <CardTitle>PTO Hours</CardTitle>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
              <div className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-text-secondary">Vacation</p>
                {isEditMode ? (
                  <Input
                    type="number"
                    min={0}
                    step={0.25}
                    value={editValues.ptoVacationHours}
                    onChange={(e) =>
                      setEditValues((prev) => ({
                        ...prev,
                        ptoVacationHours: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 text-center"
                  />
                ) : (
                  <p className="text-lg font-semibold">{entry.ptoVacationHours} hrs</p>
                )}
              </div>
              <div className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-text-secondary">Holiday</p>
                {isEditMode ? (
                  <Input
                    type="number"
                    min={0}
                    step={0.25}
                    value={editValues.ptoHolidayHours}
                    onChange={(e) =>
                      setEditValues((prev) => ({
                        ...prev,
                        ptoHolidayHours: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 text-center"
                  />
                ) : (
                  <p className="text-lg font-semibold">{entry.ptoHolidayHours} hrs</p>
                )}
              </div>
              <div className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-text-secondary">Sick</p>
                {isEditMode ? (
                  <Input
                    type="number"
                    min={0}
                    step={0.25}
                    value={editValues.ptoSickHours}
                    onChange={(e) =>
                      setEditValues((prev) => ({
                        ...prev,
                        ptoSickHours: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 text-center"
                  />
                ) : (
                  <p className="text-lg font-semibold">{entry.ptoSickHours} hrs</p>
                )}
              </div>
              <div className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-text-secondary">Personal</p>
                {isEditMode ? (
                  <Input
                    type="number"
                    min={0}
                    step={0.25}
                    value={editValues.ptoPersonalHours}
                    onChange={(e) =>
                      setEditValues((prev) => ({
                        ...prev,
                        ptoPersonalHours: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 text-center"
                  />
                ) : (
                  <p className="text-lg font-semibold">{entry.ptoPersonalHours} hrs</p>
                )}
              </div>
              <div className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-text-secondary">Total PTO</p>
                <p className="text-lg font-bold">{totalPtoHours} hrs</p>
              </div>
            </div>
          </Card>
        )}

        <Card>
          <CardTitle>Cost Summary</CardTitle>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-text-secondary">Labor Cost</p>
              <p className="text-lg font-semibold">{formatCurrency(entry.totalLaborCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-text-secondary">PTO Cost</p>
              <p className="text-lg font-semibold">{formatCurrency(entry.totalPtoCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-text-secondary">Benefits Cost</p>
              <p className="text-lg font-semibold">{formatCurrency(entry.totalBenefitsCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-text-secondary">Additional Pay</p>
              <p className="text-lg font-semibold">{formatCurrency(entry.additionalPay)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-text-secondary">Deductions</p>
              <p className="text-lg font-semibold">{formatCurrency(entry.totalDeductionsCost)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-text-secondary">Payroll Tax</p>
              <p className="text-lg font-semibold">{formatCurrency(entry.payrollTaxAmount)}</p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary-50 p-3">
              <p className="text-xs text-primary-700">Total Cost</p>
              <p className="text-lg font-bold text-primary">
                {formatCurrency(
                  entry.totalLaborCost +
                    entry.totalPtoCost +
                    entry.totalBenefitsCost +
                    entry.additionalPay +
                    entry.payrollTaxAmount,
                )}
              </p>
            </div>
          </div>
        </Card>

        {benefitSnapshots.length > 0 && (
          <Card>
            <CardTitle>Benefits Breakdown</CardTitle>
            <Table
              columns={[
                { key: 'title', header: 'Benefit', sortable: true },
                {
                  key: 'isHourly',
                  header: 'Type',
                  render: (item: Record<string, unknown>) =>
                    item.isHourly ? 'Per Hour' : 'Percentage',
                },
                {
                  key: 'rate',
                  header: 'Rate',
                  render: (item: Record<string, unknown>) =>
                    (item as unknown as { isHourly: boolean }).isHourly
                      ? formatCurrency(item.rate as number, 3)
                      : `${item.rate}%`,
                },
                { key: 'totalHoursApplied', header: 'Hours Applied' },
                {
                  key: 'calculatedAmount',
                  header: 'Amount',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(item.calculatedAmount as number),
                },
              ]}
              data={benefitSnapshots as unknown as Record<string, unknown>[]}
              persistSortKey="payroll-employee:benefits"
            />
          </Card>
        )}

        {deductionSnapshots.length > 0 && (
          <Card>
            <CardTitle>Deductions Breakdown</CardTitle>
            <Table
              columns={[
                { key: 'title', header: 'Deduction', sortable: true },
                {
                  key: 'isHourly',
                  header: 'Type',
                  render: (item: Record<string, unknown>) =>
                    item.isHourly ? 'Per Hour' : 'Percentage',
                },
                {
                  key: 'rate',
                  header: 'Rate',
                  render: (item: Record<string, unknown>) =>
                    (item as unknown as { isHourly: boolean }).isHourly
                      ? formatCurrency(item.rate as number, 3)
                      : `${item.rate}%`,
                },
                { key: 'totalHoursApplied', header: 'Hours Applied' },
                {
                  key: 'calculatedAmount',
                  header: 'Amount',
                  render: (item: Record<string, unknown>) =>
                    formatCurrency(item.calculatedAmount as number),
                },
              ]}
              data={deductionSnapshots as unknown as Record<string, unknown>[]}
              persistSortKey="payroll-employee:deductions"
            />
          </Card>
        )}
      </div>
    </div>
  );
}

type ShiftHours = { st: number; ot: number; dt: number };

function computeShiftBreakdown(timeEntries: TimeEntryResponse[]): Record<ShiftType, ShiftHours> {
  const breakdown: Record<ShiftType, ShiftHours> = {
    FIRST: { st: 0, ot: 0, dt: 0 },
    SECOND: { st: 0, ot: 0, dt: 0 },
    THIRD: { st: 0, ot: 0, dt: 0 },
  };
  for (const te of timeEntries) {
    const shift = (te.shift as ShiftType) ?? 'FIRST';
    breakdown[shift].st += te.standardTimeHours;
    breakdown[shift].ot += te.overtimeHours;
    breakdown[shift].dt += te.doubleTimeHours;
  }
  return breakdown;
}
