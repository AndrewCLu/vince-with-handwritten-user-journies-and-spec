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
import type {
  PayrollEntryResponse,
  PayrollBenefitSnapshotResponse,
  TimeEntryResponse,
  ApiSuccessResponse,
} from '@spectra/shared';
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
  if (!entry) return <div className="text-text-secondary text-sm">Payroll entry not found</div>;

  const totalHours = entry.totalStHours + entry.totalOtHours + entry.totalDtHours;
  const totalPtoHours =
    entry.ptoVacationHours + entry.ptoHolidayHours + entry.ptoSickHours + entry.ptoPersonalHours;
  const benefitSnapshots = entry.benefitSnapshots.filter((s) => !s.isDeduction);
  const deductionSnapshots = entry.benefitSnapshots.filter((s) => s.isDeduction);
  const totalCost =
    entry.totalLaborCost + entry.totalPtoCost + entry.totalBenefitsCost + entry.payrollTaxAmount;

  // Compute per-shift breakdown from time entries
  const shiftBreakdown = computeShiftBreakdown(entry.timeEntries ?? []);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold text-text-primary leading-tight">
            {entry.employeeName}
          </h1>
          <p className="text-xs text-text-secondary">Employee #{entry.employeeNumber}</p>
        </div>
        <div className="flex gap-2 ml-2 shrink-0">
          {isEditMode ? (
            <>
              <Button variant="secondary" size="sm" onClick={cancelEditMode} disabled={saving}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveEdit} loading={saving}>
                Save
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={enterEditMode}>
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push(`/payroll/${payrollRunId}`)}
              >
                Back
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {/* Employee Details */}
        <Card>
          <CardTitle>Employee Details</CardTitle>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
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
                    className="w-24 !py-1.5 !text-sm"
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
            <div className="col-span-2">
              <dt className="text-xs text-text-secondary">QB Code</dt>
              <dd className="text-sm">
                {isEditMode ? (
                  <Input
                    type="text"
                    value={editValues.qbAccountNumber}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, qbAccountNumber: e.target.value }))
                    }
                    className="w-24 !py-1.5 !text-sm"
                    placeholder="e.g. 56"
                  />
                ) : editingQbCode ? (
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Input
                      type="text"
                      value={qbCodeValue}
                      onChange={(e) => setQbCodeValue(e.target.value)}
                      className="w-24 !py-1.5 !text-sm"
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
                  <span className="flex items-center gap-1.5">
                    <span className="font-medium">{entry.qbAccountNumber ?? '-'}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-1 py-0 text-xs text-primary"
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

        {/* Time Entries */}
        {entry.timeEntries && entry.timeEntries.length > 0 && (
          <Card>
            <CardTitle>Time Entries</CardTitle>
            <div className="mt-3 flex flex-col gap-1.5">
              {entry.timeEntries.map((te) => (
                <div
                  key={te.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-text-primary">{formatDate(te.date)}</p>
                    <p className="text-xs text-text-secondary">
                      {WeekdayLabels[te.weekday as WeekdayType]} &middot;{' '}
                      {ShiftLabels[(te.shift as ShiftType) ?? 'FIRST']} &middot;{' '}
                      {te.projectJobNumber ?? 'PTO'}
                    </p>
                  </div>
                  <div className="flex gap-3 text-xs text-text-secondary">
                    {te.standardTimeHours > 0 && <span>ST {te.standardTimeHours}</span>}
                    {te.overtimeHours > 0 && <span>OT {te.overtimeHours}</span>}
                    {te.doubleTimeHours > 0 && <span>DT {te.doubleTimeHours}</span>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Hours Summary - Shift Breakdown */}
        <Card>
          <CardTitle>Hours Summary</CardTitle>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-2 pr-3 text-xs font-medium text-text-secondary" />
                  <th className="pb-2 px-2 text-center text-xs font-medium text-text-secondary">
                    ST
                  </th>
                  <th className="pb-2 px-2 text-center text-xs font-medium text-text-secondary">
                    OT
                  </th>
                  <th className="pb-2 px-2 text-center text-xs font-medium text-text-secondary">
                    DT
                  </th>
                  <th className="pb-2 pl-2 text-center text-xs font-medium text-text-secondary">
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
                      <td className="py-2 pr-3 text-sm text-text-primary">{ShiftLabels[shift]}</td>
                      <td className="py-2 px-2 text-center tabular-nums">{row.st || '-'}</td>
                      <td className="py-2 px-2 text-center tabular-nums">{row.ot || '-'}</td>
                      <td className="py-2 px-2 text-center tabular-nums">{row.dt || '-'}</td>
                      <td className="py-2 pl-2 text-center font-medium tabular-nums">{rowTotal}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-border font-semibold">
                  <td className="pt-2 pr-3 text-sm text-text-primary">Total</td>
                  <td className="pt-2 px-2 text-center tabular-nums">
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
                        className="w-16 text-center !py-1 !text-sm"
                      />
                    ) : (
                      entry.totalStHours || '-'
                    )}
                  </td>
                  <td className="pt-2 px-2 text-center tabular-nums">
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
                        className="w-16 text-center !py-1 !text-sm"
                      />
                    ) : (
                      entry.totalOtHours || '-'
                    )}
                  </td>
                  <td className="pt-2 px-2 text-center tabular-nums">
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
                        className="w-16 text-center !py-1 !text-sm"
                      />
                    ) : (
                      entry.totalDtHours || '-'
                    )}
                  </td>
                  <td className="pt-2 pl-2 text-center tabular-nums">{totalHours}</td>
                </tr>
                {totalPtoHours > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-2 pr-3 text-sm text-text-primary">PTO</td>
                    <td colSpan={3} className="py-2 px-2 text-center tabular-nums">
                      {totalPtoHours} hrs
                    </td>
                    <td className="py-2 pl-2 text-center">
                      <Badge variant={entry.benefitsAppliedToPto ? 'primary' : 'secondary'}>
                        {entry.benefitsAppliedToPto ? 'Yes' : 'No'}
                      </Badge>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* PTO Breakdown */}
        {(totalPtoHours > 0 || isEditMode) && (
          <Card>
            <CardTitle>PTO Hours</CardTitle>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {isEditMode ? (
                <>
                  <div className="rounded-lg border border-border p-3 text-center">
                    <p className="text-xs text-text-secondary">Vacation</p>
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
                      className="mt-1 text-center !py-1 !text-sm"
                    />
                  </div>
                  <div className="rounded-lg border border-border p-3 text-center">
                    <p className="text-xs text-text-secondary">Holiday</p>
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
                      className="mt-1 text-center !py-1 !text-sm"
                    />
                  </div>
                  <div className="rounded-lg border border-border p-3 text-center">
                    <p className="text-xs text-text-secondary">Sick</p>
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
                      className="mt-1 text-center !py-1 !text-sm"
                    />
                  </div>
                  <div className="rounded-lg border border-border p-3 text-center">
                    <p className="text-xs text-text-secondary">Personal</p>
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
                      className="mt-1 text-center !py-1 !text-sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <HoursTile label="Vacation" value={entry.ptoVacationHours} />
                  <HoursTile label="Holiday" value={entry.ptoHolidayHours} />
                  <HoursTile label="Sick" value={entry.ptoSickHours} />
                  <HoursTile label="Personal" value={entry.ptoPersonalHours} />
                </>
              )}
              <div className="col-span-2">
                <HoursTile label="Total PTO" value={totalPtoHours} bold />
              </div>
            </div>
          </Card>
        )}

        {/* Cost Summary */}
        <Card>
          <CardTitle>Cost Summary</CardTitle>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <CostTile label="Labor" value={entry.totalLaborCost} />
            <CostTile label="PTO" value={entry.totalPtoCost} />
            <CostTile label="Benefits" value={entry.totalBenefitsCost} />
            <CostTile label="Deductions" value={entry.totalDeductionsCost} />
            <CostTile label="Payroll Tax" value={entry.payrollTaxAmount} />
            <div className="rounded-lg border border-primary/30 bg-primary-50 p-3">
              <p className="text-xs text-primary-700">Total Cost</p>
              <p className="text-base font-bold text-primary">{formatCurrency(totalCost)}</p>
            </div>
          </div>
        </Card>

        {/* Benefits Breakdown */}
        {benefitSnapshots.length > 0 && (
          <Card>
            <CardTitle>Benefits Breakdown</CardTitle>
            <div className="mt-3 flex flex-col gap-1.5">
              {benefitSnapshots.map((snap) => (
                <BenefitRow key={snap.id} snapshot={snap} />
              ))}
            </div>
          </Card>
        )}

        {/* Deductions Breakdown */}
        {deductionSnapshots.length > 0 && (
          <Card>
            <CardTitle>Deductions Breakdown</CardTitle>
            <div className="mt-3 flex flex-col gap-1.5">
              {deductionSnapshots.map((snap) => (
                <BenefitRow key={snap.id} snapshot={snap} />
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function HoursTile({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className="rounded-lg border border-border p-3 text-center">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className={`text-base ${bold ? 'font-bold' : 'font-semibold'}`}>{value} hrs</p>
    </div>
  );
}

function CostTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className="text-base font-semibold">{formatCurrency(value)}</p>
    </div>
  );
}

function BenefitRow({ snapshot }: { snapshot: PayrollBenefitSnapshotResponse }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
      <div>
        <p className="text-sm font-medium text-text-primary">{snapshot.title}</p>
        <p className="text-xs text-text-secondary">
          {snapshot.isHourly ? 'Per Hour' : 'Percentage'} &middot;{' '}
          {snapshot.isHourly ? formatCurrency(snapshot.rate, 3) : `${snapshot.rate}%`} &middot;{' '}
          {snapshot.totalHoursApplied} hrs
        </p>
      </div>
      <p className="text-sm font-semibold text-text-primary">
        {formatCurrency(snapshot.calculatedAmount)}
      </p>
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
