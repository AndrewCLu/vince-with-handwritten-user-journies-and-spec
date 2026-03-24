'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TabBar } from '@/components/ui/tabs';
import type { ApiSuccessResponse, TimeSheetSummary, TimeSheetStatusType } from '@spectra/shared';
import { TimeSheetStatus, TimeSheetStatusLabels, formatTimesheetNumber } from '@spectra/shared';

// --- Week date helpers ---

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
  const monStr = monday.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const sunStr = sunday.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${monStr} \u2013 ${sunStr}`;
}

// --- Status helpers ---

function getStatusBadgeVariant(
  status: TimeSheetStatusType | 'REJECTED',
): 'default' | 'primary' | 'warning' | 'success' | 'danger' {
  if (status === 'REJECTED') return 'danger';
  if (status === TimeSheetStatus.REJECTED_BY_PAYROLL) return 'danger';
  if (status === TimeSheetStatus.KICKED_BACK_TO_AUTHOR) return 'danger';
  if (status === TimeSheetStatus.APPROVED_BY_PAYROLL) return 'success';
  if (status === TimeSheetStatus.APPROVED_BY_SUPERVISOR) return 'primary';
  if (status === TimeSheetStatus.SUBMITTED) return 'warning';
  return 'default';
}

function getDisplayStatus(sheet: TimeSheetSummary): {
  status: TimeSheetStatusType | 'REJECTED';
  label: string;
} {
  // Legacy: PENDING with kickbackNote (before new statuses were introduced)
  if (sheet.status === 'PENDING' && sheet.kickbackNote != null) {
    return { status: 'REJECTED', label: 'Rejected by Supervisor' };
  }
  return { status: sheet.status, label: TimeSheetStatusLabels[sheet.status] };
}

// =============================================================================
// Main Page Component
// =============================================================================

export default function TimeSheetsListPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [timeSheets, setTimeSheets] = useState<TimeSheetSummary[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<TimeSheetSummary[]>([]);
  const [hasSubordinates, setHasSubordinates] = useState(false);
  const [activeTab, setActiveTab] = useState<'my-time' | 'reports'>('my-time');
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
        setHasSubordinates(pendingRes.data.length > 0);
      } catch {
        setPendingApprovals([]);
        setHasSubordinates(false);
      }
    } finally {
      setLoading(false);
    }
  }, [weekMonday]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // --- Week navigation ---

  const currentMonday = getMonday(new Date());
  const isCurrentWeek = weekMonday.getTime() === currentMonday.getTime();

  const goToPrevWeek = () => setWeekMonday((prev) => addDays(prev, -7));
  const goToNextWeek = () => {
    const next = addDays(weekMonday, 7);
    if (next <= currentMonday) setWeekMonday(next);
  };
  const goToThisWeek = () => setWeekMonday(currentMonday);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-text-secondary">Loading...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Page header */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-text-primary">Timesheets</h1>
        <Button
          variant="primary"
          onClick={() => router.push(`/time/sheet?weekStart=${toISODateString(weekMonday)}`)}
        >
          + New Timesheet
        </Button>
      </div>

      {/* Tab switcher (only when user has subordinates) */}
      {hasSubordinates && (
        <TabBar
          tabs={[
            { id: 'my-time', label: 'My Timesheets' },
            {
              id: 'reports',
              label: `My Reports${pendingApprovals.length > 0 ? ` (${pendingApprovals.length})` : ''}`,
            },
          ]}
          activeTab={activeTab}
          onTabChange={(id) => setActiveTab(id as 'my-time' | 'reports')}
          className="mb-6"
        />
      )}

      {/* My Reports tab */}
      {activeTab === 'reports' && hasSubordinates && (
        <div>
          <p className="text-sm text-text-secondary mb-4">
            Time sheets submitted by your direct reports that need review.
          </p>
          {pendingApprovals.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary">No time sheets pending your review.</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {pendingApprovals.map((ts) => (
                <Card key={ts.id} padding="md">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-text-primary">{ts.employees.join(', ')}</p>
                      <p className="text-sm text-text-secondary">
                        Week Ending{' '}
                        {addDays(new Date(ts.weekStartDate), 6).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}{' '}
                        &middot; {ts.totalHours} hrs
                      </p>
                      <p className="text-xs text-text-secondary mt-1">
                        {ts.projects.slice(0, 3).join(', ')}
                        {ts.projects.length > 3 ? '...' : ''}
                      </p>
                    </div>
                    <a
                      href={`/approvals/time-sheet/${ts.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Review
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* My Timesheets tab */}
      {activeTab === 'my-time' && (
        <>
          {/* Week navigation */}
          <Card className="mb-6" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={goToPrevWeek}
                  aria-label="Previous week"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.75 19.5L8.25 12l7.5-7.5"
                    />
                  </svg>
                </Button>
                <span className="min-w-[260px] text-center text-sm font-semibold text-text-primary">
                  {formatWeekRange(weekMonday)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={goToNextWeek}
                  disabled={isCurrentWeek}
                  aria-label="Next week"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8.25 4.5l7.5 7.5-7.5 7.5"
                    />
                  </svg>
                </Button>
                {!isCurrentWeek && (
                  <Button variant="ghost" size="sm" onClick={goToThisWeek}>
                    This Week
                  </Button>
                )}
              </div>
              <p className="text-xs text-text-secondary">
                Payroll Week Ending:{' '}
                <span className="font-medium text-text-primary">
                  {addDays(weekMonday, 6).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </p>
            </div>
          </Card>

          {/* Timesheet list */}
          {timeSheets.length === 0 ? (
            <Card className="text-center py-8">
              <p className="text-text-secondary mb-3">No timesheets for this week.</p>
              <Button
                variant="outline"
                onClick={() => router.push(`/time/sheet?weekStart=${toISODateString(weekMonday)}`)}
              >
                Create Timesheet
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {timeSheets.map((sheet) => {
                const weekStartDate = new Date(`${sheet.weekStartDate.slice(0, 10)}T12:00:00`);
                const weekEndDate = new Date(weekStartDate.getTime() + 6 * 24 * 60 * 60 * 1000);
                const display = getDisplayStatus(sheet);

                return (
                  <Card
                    key={sheet.id}
                    padding="md"
                    className="cursor-pointer transition-colors hover:bg-sidebar/30"
                    onClick={() => router.push(`/time/sheet?id=${sheet.id}`)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3 mb-1">
                          {sheet.timesheetNumber && (
                            <span className="text-xs font-mono text-text-secondary">
                              {formatTimesheetNumber(sheet.timesheetNumber)}
                            </span>
                          )}
                          <Badge variant={getStatusBadgeVariant(display.status)}>
                            {display.label}
                          </Badge>
                          <span className="text-sm text-text-secondary">
                            {sheet.totalHours} hrs &middot; {sheet.entryCount} entries
                          </span>
                        </div>
                        {(display.status === 'REJECTED' ||
                          sheet.status === 'KICKED_BACK_TO_AUTHOR' ||
                          sheet.status === 'REJECTED_BY_PAYROLL') &&
                          sheet.kickbackNote && (
                            <p className="text-sm text-red-700 mt-1">
                              <span className="font-semibold">Reason:</span> {sheet.kickbackNote}
                            </p>
                          )}
                        <p className="text-sm text-text-primary mt-1 truncate">
                          {sheet.employees.join(', ') || 'No employees'}
                        </p>
                        <p className="text-xs text-text-secondary truncate">
                          {sheet.projects.join(', ') || 'No jobs'}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <p className="text-sm font-semibold text-text-primary">
                          Week Ending{' '}
                          {weekEndDate.toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </p>
                        <span className="text-xs text-primary">
                          {display.status === 'REJECTED' || sheet.status === 'KICKED_BACK_TO_AUTHOR'
                            ? 'Edit & Resubmit'
                            : display.status === 'PENDING'
                              ? 'Continue Editing'
                              : 'View'}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
