'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import type { ApiSuccessResponse, TimeSheetStatusType, TimeSheetSummary } from '@spectra/shared';
import { TimeSheetStatus, TimeSheetStatusLabels, formatTimesheetNumber } from '@spectra/shared';

function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(d: Date, n: number): Date {
  const date = new Date(d);
  date.setDate(date.getDate() + n);
  return date;
}

function toISODateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatWeekRange(monday: Date): string {
  const sunday = addDays(monday, 6);
  const monMonth = monday.toLocaleDateString('en-US', { month: 'short' });
  const sunMonth = sunday.toLocaleDateString('en-US', { month: 'short' });
  const monDay = monday.getDate();
  const sunDay = sunday.getDate();
  if (monMonth === sunMonth) {
    return `${monMonth} ${monDay} – ${sunDay}`;
  }
  return `${monMonth} ${monDay} – ${sunMonth} ${sunDay}`;
}

function getStatusBadgeVariant(status: TimeSheetStatusType | 'REJECTED'): string {
  if (status === 'REJECTED') return 'bg-red-100 text-red-700';
  if (status === TimeSheetStatus.REJECTED_BY_PAYROLL) return 'bg-red-100 text-red-700';
  if (status === TimeSheetStatus.KICKED_BACK_TO_AUTHOR) return 'bg-red-100 text-red-700';
  if (status === TimeSheetStatus.APPROVED_BY_PAYROLL) return 'bg-emerald-100 text-emerald-700';
  if (status === TimeSheetStatus.APPROVED_BY_SUPERVISOR) return 'bg-primary-100 text-primary-700';
  if (status === TimeSheetStatus.SUBMITTED) return 'bg-amber-100 text-amber-700';
  return 'bg-sidebar text-text-secondary';
}

function getDisplayStatus(sheet: TimeSheetSummary): {
  status: TimeSheetStatusType | 'REJECTED';
  label: string;
} {
  // Legacy: PENDING with kickbackNote (before new statuses)
  if (sheet.status === 'PENDING' && sheet.kickbackNote != null) {
    return { status: 'REJECTED', label: 'Rejected by Supervisor' };
  }
  return { status: sheet.status, label: TimeSheetStatusLabels[sheet.status] };
}

export default function TimeSheetsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [timeSheets, setTimeSheets] = useState<TimeSheetSummary[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<TimeSheetSummary[]>([]);
  const [weekMonday, setWeekMonday] = useState<Date>(() => getMonday(new Date()));

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const weekStart = toISODateString(weekMonday);
      const sheetsRes = await apiGet<ApiSuccessResponse<TimeSheetSummary[]>>('/api/time-sheets', {
        weekStart,
      });
      setTimeSheets(sheetsRes.data);

      try {
        const pendingRes = await apiGet<ApiSuccessResponse<TimeSheetSummary[]>>(
          '/api/time-sheets/pending-approval',
        );
        setPendingApprovals(pendingRes.data);
      } catch {
        setPendingApprovals([]);
      }
    } finally {
      setLoading(false);
    }
  }, [weekMonday]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const currentMonday = getMonday(new Date());
  const isCurrentWeek = weekMonday.getTime() === currentMonday.getTime();

  const goToPrevWeek = () => setWeekMonday((prev) => addDays(prev, -7));

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-text-secondary">Loading...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Timesheets</h1>
        <button
          type="button"
          onClick={() => router.push(`/time-sheet?weekStart=${toISODateString(weekMonday)}`)}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover"
        >
          + New Timesheet
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-border bg-card p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={goToPrevWeek}
            className="shrink-0 p-2 rounded-lg text-text-secondary active:bg-sidebar min-h-[44px]"
            aria-label="Previous week"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>

          <span className="text-sm font-semibold text-text-primary whitespace-nowrap">
            {formatWeekRange(weekMonday)}
          </span>

          {!isCurrentWeek && (
            <button
              onClick={() => setWeekMonday(currentMonday)}
              className="shrink-0 text-xs text-primary font-medium"
              type="button"
            >
              This Week
            </button>
          )}
        </div>
      </div>

      {pendingApprovals.length > 0 && (
        <div className="mb-4">
          <p className="text-sm font-medium text-text-secondary mb-2">
            Reports Pending Review ({pendingApprovals.length})
          </p>
          {pendingApprovals.map((sheet) => (
            <div
              key={sheet.id}
              className="mb-2 rounded-xl border border-border bg-card p-3 shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">
                    {sheet.employees.join(', ')}
                  </p>
                  <p className="text-xs text-text-secondary">{sheet.totalHours} hrs</p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/approvals')}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-sidebar"
                >
                  Review
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {timeSheets.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-4 text-center shadow-sm">
          <p className="text-text-secondary text-sm">No timesheets for this week.</p>
          <button
            type="button"
            onClick={() => router.push(`/time-sheet?weekStart=${toISODateString(weekMonday)}`)}
            className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-white px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-sidebar"
          >
            Add Timesheet
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {timeSheets.map((sheet) => {
            const weekStartDate = new Date(`${sheet.weekStartDate.slice(0, 10)}T12:00:00`);
            const display = getDisplayStatus(sheet);
            return (
              <div
                key={sheet.id}
                className="cursor-pointer active:bg-sidebar/40"
                onClick={() => router.push(`/time-sheet?id=${sheet.id}`)}
              >
                <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {sheet.timesheetNumber && (
                          <span className="text-[11px] font-mono text-text-secondary">
                            {formatTimesheetNumber(sheet.timesheetNumber)}
                          </span>
                        )}
                        <p className="text-sm font-semibold text-text-primary">
                          Week Ending{' '}
                          {new Date(
                            weekStartDate.getTime() + 6 * 24 * 60 * 60 * 1000,
                          ).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      {(display.status === 'REJECTED' ||
                        sheet.status === 'KICKED_BACK_TO_AUTHOR' ||
                        sheet.status === 'REJECTED_BY_PAYROLL') &&
                        sheet.kickbackNote && (
                          <p className="text-xs text-red-700 mt-1 line-clamp-2">
                            Reason: {sheet.kickbackNote}
                          </p>
                        )}
                      <p className="text-xs text-text-secondary mt-1 truncate">
                        {sheet.employees.join(', ') || 'No employees'}
                      </p>
                      <p className="text-xs text-text-secondary truncate">
                        {sheet.projects.join(', ') || 'No jobs'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeVariant(display.status)}`}
                      >
                        {display.label}
                      </span>
                      <span className="text-sm font-semibold text-text-primary">
                        {sheet.totalHours}h
                      </span>
                      <span className="text-[11px] text-text-secondary">
                        {display.status === 'REJECTED' || sheet.status === 'KICKED_BACK_TO_AUTHOR'
                          ? 'Edit & Resubmit'
                          : display.status === 'PENDING'
                            ? 'Continue Editing'
                            : 'View'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
