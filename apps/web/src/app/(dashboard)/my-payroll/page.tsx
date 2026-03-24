'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiGet, apiPost } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Card, CardTitle } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { Textarea } from '@/components/ui/textarea';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import type {
  MyPayrollHistoryEntry,
  PtoBalance,
  ApiSuccessResponse,
  TimeOffRequestResponse,
} from '@spectra/shared';
import { TIME_OFF_TYPE_LABELS, type TimeOffType } from '@spectra/shared';

export default function MyPayrollPage() {
  const { addToast } = useToast();
  const { employeeId: ctxEmployeeId } = usePermissions();
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<MyPayrollHistoryEntry[]>([]);
  const [ptoBalance, setPtoBalance] = useState<PtoBalance | null>(null);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [timeOffRequests, setTimeOffRequests] = useState<TimeOffRequestResponse[]>([]);

  // PTO request dialog
  const [showPtoDialog, setShowPtoDialog] = useState(false);
  const [ptoForm, setPtoForm] = useState({
    type: 'VACATION' as TimeOffType,
    startDate: '',
    endDate: '',
    notes: '',
  });
  const [ptoSubmitting, setPtoSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [payrollRes, timeOffRes] = await Promise.all([
        apiGet<ApiSuccessResponse<MyPayrollHistoryEntry[]>>('/api/payroll/my-history'),
        apiGet<ApiSuccessResponse<TimeOffRequestResponse[]>>('/api/time-off'),
      ]);
      setEmployeeId(ctxEmployeeId);
      setEntries(payrollRes.data);
      setTimeOffRequests(timeOffRes.data);

      if (ctxEmployeeId) {
        const ptoRes = await apiGet<ApiSuccessResponse<PtoBalance>>(
          `/api/employees/${ctxEmployeeId}/pto-balance`,
        );
        setPtoBalance(ptoRes.data);
      }
    } catch {
      addToast('error', 'Failed to load payroll data');
    } finally {
      setLoading(false);
    }
  }, [addToast, ctxEmployeeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openPtoDialog() {
    setPtoForm({
      type: 'VACATION',
      startDate: '',
      endDate: '',
      notes: '',
    });
    setShowPtoDialog(true);
  }

  async function handleSubmitPto() {
    if (!ptoForm.startDate || !ptoForm.endDate || !employeeId) {
      addToast('error', 'Please fill in all required fields');
      return;
    }

    setPtoSubmitting(true);
    try {
      await apiPost('/api/time-off', {
        type: ptoForm.type,
        startDate: ptoForm.startDate + 'T00:00:00',
        endDate: ptoForm.endDate + 'T23:59:59',
        employeeId,
        notes: ptoForm.notes.trim() || null,
      });
      addToast('success', 'Time-off request submitted');
      setShowPtoDialog(false);
      await loadData();
    } catch {
      addToast('error', 'Failed to submit time-off request');
    } finally {
      setPtoSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  const statusBadgeVariant = (status: string): 'default' | 'success' | 'danger' | 'warning' => {
    if (status === 'APPROVED') return 'success';
    if (status === 'DENIED') return 'danger';
    if (status === 'PENDING') return 'warning';
    return 'default';
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-text-primary">My Payroll</h1>
        <Button onClick={openPtoDialog}>Request Time Off</Button>
      </div>

      {ptoBalance && (
        <Card className="mb-6">
          <CardTitle>PTO Balance</CardTitle>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              {
                label: 'Vacation',
                remaining: ptoBalance.vacationRemaining,
                total: ptoBalance.vacationTotal,
              },
              {
                label: 'Holiday',
                remaining: ptoBalance.holidayRemaining,
                total: ptoBalance.holidayTotal,
              },
              { label: 'Sick', remaining: ptoBalance.sickRemaining, total: ptoBalance.sickTotal },
              {
                label: 'Personal',
                remaining: ptoBalance.personalRemaining,
                total: ptoBalance.personalTotal,
              },
            ].map((pto) => (
              <div key={pto.label} className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-text-secondary">{pto.label}</p>
                <p className="mt-1 text-lg font-semibold text-text-primary">
                  {pto.remaining}
                  <span className="text-sm font-normal text-text-secondary">/{pto.total} hrs</span>
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {timeOffRequests.length > 0 && (
        <Card className="mb-6">
          <CardTitle>Time Off Requests</CardTitle>
          <div className="mt-4">
            <Table
              columns={[
                {
                  key: 'type',
                  header: 'Type',
                  render: (item: Record<string, unknown>) =>
                    TIME_OFF_TYPE_LABELS[item.type as TimeOffType] ?? item.type,
                },
                {
                  key: 'employeeFirstName',
                  header: 'First Name',
                },
                {
                  key: 'employeeLastName',
                  header: 'Last Name',
                },
                {
                  key: 'startDate',
                  header: 'Dates',
                  render: (item: Record<string, unknown>) => {
                    const start = new Date(item.startDate as string).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    });
                    const end = new Date(item.endDate as string).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    });
                    return start === end ? end : `${start} - ${end}`;
                  },
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (item: Record<string, unknown>) => (
                    <Badge variant={statusBadgeVariant(item.status as string)}>
                      {item.status as string}
                    </Badge>
                  ),
                },
                {
                  key: 'createdAt',
                  header: 'Requested',
                  render: (item: Record<string, unknown>) =>
                    new Date(item.createdAt as string).toLocaleDateString(),
                },
              ]}
              data={timeOffRequests as unknown as Record<string, unknown>[]}
              emptyMessage="No time-off requests"
              persistSortKey="my-payroll:time-off-requests"
            />
          </div>
        </Card>
      )}

      <Card>
        <CardTitle>Payroll History</CardTitle>
        <div className="mt-4">
          <Table
            columns={[
              {
                key: 'weekEndingDate',
                header: 'Week Ending',
                sortable: true,
                render: (item: Record<string, unknown>) =>
                  new Date(item.weekEndingDate as string).toLocaleDateString(),
              },
              {
                key: 'totalStHours',
                header: 'ST Hours',
                sortable: true,
                render: (item: Record<string, unknown>) => (item.totalStHours as number).toFixed(1),
              },
              {
                key: 'totalOtHours',
                header: 'OT Hours',
                sortable: true,
                render: (item: Record<string, unknown>) => (item.totalOtHours as number).toFixed(1),
              },
              {
                key: 'totalDtHours',
                header: 'DT Hours',
                sortable: true,
                render: (item: Record<string, unknown>) => (item.totalDtHours as number).toFixed(1),
              },
              {
                key: 'totalLaborCost',
                header: 'Gross Pay',
                sortable: true,
                render: (item: Record<string, unknown>) =>
                  `$${(item.totalLaborCost as number).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              },
              {
                key: 'totalBenefitsCost',
                header: 'Benefits',
                sortable: true,
                render: (item: Record<string, unknown>) =>
                  `$${(item.totalBenefitsCost as number).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              },
              {
                key: 'totalDeductionsCost',
                header: 'Deductions',
                sortable: true,
                render: (item: Record<string, unknown>) =>
                  `$${(item.totalDeductionsCost as number).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              },
            ]}
            data={entries as unknown as Record<string, unknown>[]}
            emptyMessage="No payroll history found"
            persistSortKey="my-payroll:history"
          />
        </div>
      </Card>

      {/* PTO Request Dialog */}
      <Dialog open={showPtoDialog} onClose={() => setShowPtoDialog(false)} title="Request Time Off">
        <div className="space-y-4">
          <Select
            label="Type"
            value={ptoForm.type}
            onChange={(e) => setPtoForm((f) => ({ ...f, type: e.target.value as TimeOffType }))}
            options={Object.entries(TIME_OFF_TYPE_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
          />

          <div className="grid grid-cols-2 gap-4">
            <DateInput
              label="Start Date"
              value={ptoForm.startDate}
              onChange={(e) => setPtoForm((f) => ({ ...f, startDate: e.target.value }))}
            />
            <DateInput
              label="End Date"
              value={ptoForm.endDate}
              onChange={(e) => setPtoForm((f) => ({ ...f, endDate: e.target.value }))}
            />
          </div>

          <Textarea
            label="Notes (optional)"
            value={ptoForm.notes}
            onChange={(e) => setPtoForm((f) => ({ ...f, notes: e.target.value }))}
            rows={3}
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowPtoDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitPto} loading={ptoSubmitting} disabled={ptoSubmitting}>
              Submit Request
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
