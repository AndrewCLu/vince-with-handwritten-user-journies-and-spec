'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate, cn } from '@/lib/utils';
import type {
  TimeEntryResponse,
  PayrollRunListItem,
  PayrollRunResponse,
  ApiSuccessResponse,
  BulkTimeEntryActionResponse,
  WeekdayType,
  ShiftType,
  EmployeeFormOptionsResponse,
  ProjectListItem,
  TimeSheetSummary,
} from '@spectra/shared';
import {
  Weekday,
  Shift,
  ShiftLabels,
  MAX_TIME_ENTRY_HOURS,
  formatTimesheetNumber,
} from '@spectra/shared';

// --- Constants ---

const WEEKDAY_ORDER: WeekdayType[] = [
  Weekday.MONDAY,
  Weekday.TUESDAY,
  Weekday.WEDNESDAY,
  Weekday.THURSDAY,
  Weekday.FRIDAY,
  Weekday.SATURDAY,
  Weekday.SUNDAY,
];

const SHORT_DAY_LABELS: Record<WeekdayType, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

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

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// --- Grid data structures ---

interface PayrollDayCell {
  entryId: string;
  st: number;
  ot: number;
  dt: number;
  pto: number;
}

interface PayrollGridRow {
  employeeId: number;
  projectId: number | null;
  projectJobNumber: string | null;
  projectName: string | null;
  homeBaseId: string | null;
  payClassificationId: string | null;
  benefitsId: string | null;
  shift: ShiftType;
  days: Partial<Record<WeekdayType, PayrollDayCell>>;
  entryIds: string[];
  timeSheetId: string | null;
}

interface EmployeeSection {
  employeeId: number;
  employeeName: string;
  rows: PayrollGridRow[];
  allEntryIds: string[];
  allApproved: boolean;
}

function buildEmployeeSections(entries: TimeEntryResponse[]): EmployeeSection[] {
  const employeeMap = new Map<number, { name: string; entries: TimeEntryResponse[] }>();

  for (const entry of entries) {
    if (!employeeMap.has(entry.employeeId)) {
      employeeMap.set(entry.employeeId, { name: entry.employeeName, entries: [] });
    }
    employeeMap.get(entry.employeeId)!.entries.push(entry);
  }

  const sections: EmployeeSection[] = [];

  for (const [employeeId, { name, entries: empEntries }] of employeeMap) {
    const rowMap = new Map<string, PayrollGridRow>();

    for (const entry of empEntries) {
      const rowKey = `${entry.projectId ?? 'PTO'}-${entry.shift}`;
      if (!rowMap.has(rowKey)) {
        rowMap.set(rowKey, {
          employeeId,
          projectId: entry.projectId,
          projectJobNumber: entry.projectJobNumber,
          projectName: entry.projectName,
          homeBaseId: entry.homeBaseId,
          payClassificationId: entry.payClassificationId,
          benefitsId: entry.benefitsId,
          shift: entry.shift,
          days: {},
          entryIds: [],
          timeSheetId: entry.timeSheetId ?? null,
        });
      }
      const row = rowMap.get(rowKey)!;
      row.days[entry.weekday as WeekdayType] = {
        entryId: entry.id,
        st: entry.standardTimeHours,
        ot: entry.overtimeHours,
        dt: entry.doubleTimeHours,
        pto:
          entry.ptoVacationHours +
          entry.ptoHolidayHours +
          entry.ptoSickHours +
          entry.ptoPersonalHours,
      };
      row.entryIds.push(entry.id);
      if (entry.homeBaseId) row.homeBaseId = entry.homeBaseId;
      if (entry.payClassificationId) row.payClassificationId = entry.payClassificationId;
      if (entry.benefitsId) row.benefitsId = entry.benefitsId;
    }

    const rows = Array.from(rowMap.values()).sort((a, b) => {
      const aJob = a.projectJobNumber ?? 'ZZZ';
      const bJob = b.projectJobNumber ?? 'ZZZ';
      return aJob.localeCompare(bJob);
    });

    const allEntryIds = rows.flatMap((r) => r.entryIds);
    const allApproved = empEntries.every((e) => e.status === 'APPROVED_BY_PAYROLL');

    sections.push({ employeeId, employeeName: name, rows, allEntryIds, allApproved });
  }

  return sections.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
}

// Returns the earliest week ending date that has at least one APPROVED_BY_PAYROLL entry
function getReadyWeekEndingDate(entries: TimeEntryResponse[]): string | null {
  const weekGroups = new Map<string, TimeEntryResponse[]>();
  entries.forEach((entry) => {
    const dateStr = entry.date.slice(0, 10);
    const date = new Date(dateStr + 'T12:00:00');
    const dayOfWeek = date.getDay();
    const sunday = new Date(date);
    sunday.setDate(date.getDate() + ((7 - dayOfWeek) % 7));
    const weekKey = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
    if (!weekGroups.has(weekKey)) weekGroups.set(weekKey, []);
    weekGroups.get(weekKey)!.push(entry);
  });

  const sortedWeeks = [...weekGroups.entries()].sort(
    ([a], [b]) => new Date(a).getTime() - new Date(b).getTime(),
  );

  const readyWeek = sortedWeeks.find(([, groupEntries]) =>
    groupEntries.some((entry) => entry.status === 'APPROVED_BY_PAYROLL'),
  );
  return readyWeek?.[0] ?? null;
}

// --- Hours input ---

function HoursInput({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
}) {
  return (
    <input
      type="number"
      min={0}
      max={MAX_TIME_ENTRY_HOURS}
      step={0.25}
      value={value || ''}
      placeholder="0"
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        onChange(isNaN(parsed) ? 0 : Math.min(MAX_TIME_ENTRY_HOURS, Math.max(0, parsed)));
      }}
      className={cn(
        'w-12 rounded border border-border bg-white px-1 py-0.5 text-center text-xs text-text-primary',
        'focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary',
        '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
        className,
      )}
    />
  );
}

// =============================================================================
// Main Page Component
// =============================================================================

export default function PayrollListPage() {
  const router = useRouter();
  const { addToast } = useToast();

  // Core data
  const [runs, setRuns] = useState<PayrollRunListItem[]>([]);
  const [pendingEntries, setPendingEntries] = useState<TimeEntryResponse[]>([]);
  const [localEntries, setLocalEntries] = useState<TimeEntryResponse[]>([]);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Admin dropdown options
  const [homeBases, setHomeBases] = useState<EmployeeFormOptionsResponse['homeBases']>([]);
  const [payClassifications, setPayClassifications] = useState<
    EmployeeFormOptionsResponse['payClassifications']
  >([]);
  const [benefits, setBenefits] = useState<EmployeeFormOptionsResponse['benefits']>([]);
  const [homeBaseMap, setHomeBaseMap] = useState<Record<string, string>>({});
  const [payClassMap, setPayClassMap] = useState<Record<string, string>>({});
  const [benefitsMap, setBenefitsMap] = useState<Record<string, string>>({});

  // Run payroll dialog
  const [runDialogOpen, setRunDialogOpen] = useState(false);
  const [payrollTaxRatePercent, setPayrollTaxRatePercent] = useState('7.65');
  const [submitting, setSubmitting] = useState(false);

  // Editing state
  const [editingEmployeeId, setEditingEmployeeId] = useState<number | null>(null);
  const [preEditEntries, setPreEditEntries] = useState<TimeEntryResponse[] | null>(null);
  const [dirtyEntryIds, setDirtyEntryIds] = useState<Set<string>>(new Set());
  const [savingEmployee, setSavingEmployee] = useState<number | null>(null);

  // Approve / kick back
  const [approvingEmployee, setApprovingEmployee] = useState<number | null>(null);
  const [approvedEmployees, setApprovedEmployees] = useState<Set<number>>(new Set());
  const [kickBackConfirm, setKickBackConfirm] = useState<{
    timeSheetId: string;
    timesheetNumber: number | null;
  } | null>(null);
  const [kickingBack, setKickingBack] = useState(false);

  // Timesheet number map (timeSheetId -> timesheetNumber)
  const [timesheetNumberMap, setTimesheetNumberMap] = useState<Record<string, number | null>>({});

  // Run payroll confirmation for unapproved entries
  const [runPayrollUnapprovedConfirm, setRunPayrollUnapprovedConfirm] = useState(false);

  // Week navigation for pending entries
  const [selectedWeekEnd, setSelectedWeekEnd] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [timeRes, runsRes, formOptionsRes, projectsRes, sheetsRes] = await Promise.all([
        apiGet<ApiSuccessResponse<TimeEntryResponse[]>>('/api/time').catch(() => ({
          data: [] as TimeEntryResponse[],
        })),
        apiGet<ApiSuccessResponse<PayrollRunListItem[]>>('/api/payroll').catch(() => ({
          data: [] as PayrollRunListItem[],
        })),
        apiGet<ApiSuccessResponse<EmployeeFormOptionsResponse>>(
          '/api/employees/form-options',
        ).catch(() => ({
          data: {
            homeBases: [],
            payClassifications: [],
            benefits: [],
            departments: [],
          } as EmployeeFormOptionsResponse,
        })),
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects').catch(() => ({
          data: [] as ProjectListItem[],
        })),
        apiGet<ApiSuccessResponse<TimeSheetSummary[]>>('/api/time-sheets').catch(() => ({
          data: [] as TimeSheetSummary[],
        })),
      ]);

      const activeHbs = formOptionsRes.data.homeBases.filter((hb) => hb.isActive);
      const activePcs = formOptionsRes.data.payClassifications.filter((pc) => pc.isActive);
      const activeBen = formOptionsRes.data.benefits.filter((b) => b.isActive);
      setHomeBases(activeHbs);
      setPayClassifications(activePcs);
      setBenefits(activeBen);
      setProjects(projectsRes.data);

      const hbMap: Record<string, string> = {};
      for (const hb of formOptionsRes.data.homeBases) hbMap[hb.id] = hb.title;
      setHomeBaseMap(hbMap);

      const pcMap: Record<string, string> = {};
      for (const pc of formOptionsRes.data.payClassifications) pcMap[pc.id] = pc.title;
      setPayClassMap(pcMap);

      const benMap: Record<string, string> = {};
      for (const b of formOptionsRes.data.benefits) benMap[b.id] = b.title;
      setBenefitsMap(benMap);

      // Build timesheet number map
      const tsMap: Record<string, number | null> = {};
      for (const sheet of sheetsRes.data) {
        tsMap[sheet.id] = sheet.timesheetNumber;
      }
      setTimesheetNumberMap(tsMap);

      const pending = timeRes.data.filter(
        (e) =>
          e.payrollRunId === null &&
          (e.status === 'APPROVED_BY_SUPERVISOR' ||
            e.status === 'SENT_TO_PAYROLL' ||
            e.status === 'UNDER_REVIEW_BY_PAYROLL' ||
            e.status === 'APPROVED_BY_PAYROLL'),
      );
      setPendingEntries(pending);
      setRuns(runsRes.data);
      // Reset approval state on data reload
      setApprovedEmployees(new Set());
    } catch {
      addToast('error', 'Failed to load payroll data');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setLocalEntries(pendingEntries);
  }, [pendingEntries]);

  const readyWeekEndingDate = getReadyWeekEndingDate(localEntries);

  // --- Build week groups from pending entries ---

  const weekGroups = new Map<string, TimeEntryResponse[]>();
  localEntries.forEach((entry) => {
    const dateStr = entry.date.slice(0, 10);
    const date = new Date(dateStr + 'T12:00:00');
    const dayOfWeek = date.getDay();
    const sunday = new Date(date);
    sunday.setDate(date.getDate() + ((7 - dayOfWeek) % 7));
    const weekKey = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
    if (!weekGroups.has(weekKey)) weekGroups.set(weekKey, []);
    weekGroups.get(weekKey)!.push(entry);
  });

  const sortedWeeks = [...weekGroups.entries()].sort(
    ([a], [b]) => new Date(a).getTime() - new Date(b).getTime(),
  );

  // --- Select options ---

  const homeBaseOptions = homeBases.map((hb) => ({ value: hb.id, label: hb.title }));
  const benefitsOptions = benefits.map((b) => ({ value: b.id, label: b.title }));
  const shiftOptions = Object.entries(ShiftLabels).map(([value, label]) => ({ value, label }));
  const activeProjects = projects.filter((p) => p.jobStatus === 'ACTIVE');
  const projectOptions = activeProjects.map((p) => ({ value: String(p.id), label: p.jobNumber }));
  const projectMap = new Map<string, { name: string; jobNumber: string }>();
  for (const p of projects) {
    projectMap.set(String(p.id), { name: p.name, jobNumber: p.jobNumber });
  }

  // --- Local entry editing ---

  const updateEntryField = useCallback((entryId: string, field: string, value: unknown) => {
    setLocalEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, [field]: value } : e)));
    setDirtyEntryIds((prev) => new Set(prev).add(entryId));
  }, []);

  const updateRowField = useCallback((entryIds: string[], field: string, value: unknown) => {
    setLocalEntries((prev) =>
      prev.map((e) => (entryIds.includes(e.id) ? { ...e, [field]: value } : e)),
    );
    setDirtyEntryIds((prev) => {
      const next = new Set(prev);
      for (const id of entryIds) next.add(id);
      return next;
    });
  }, []);

  async function handleSaveEmployee(employeeEntryIds: string[]) {
    const idsToSave = employeeEntryIds.filter((id) => dirtyEntryIds.has(id));
    if (idsToSave.length === 0) return;

    const employeeId = localEntries.find((e) => idsToSave.includes(e.id))?.employeeId;
    if (employeeId != null) setSavingEmployee(employeeId);

    try {
      const promises = idsToSave.map((entryId) => {
        const entry = localEntries.find((e) => e.id === entryId);
        if (!entry) return Promise.resolve();
        return apiPut(`/api/time/${entryId}`, {
          standardTimeHours: entry.standardTimeHours,
          overtimeHours: entry.overtimeHours,
          doubleTimeHours: entry.doubleTimeHours,
          homeBaseId: entry.homeBaseId,
          payClassificationId: entry.payClassificationId,
          benefitsId: entry.benefitsId,
          shift: entry.shift,
          projectId: entry.projectId,
        });
      });
      await Promise.all(promises);
      setDirtyEntryIds((prev) => {
        const next = new Set(prev);
        for (const id of idsToSave) next.delete(id);
        return next;
      });
      addToast('success', 'Changes saved');
    } catch {
      addToast('error', 'Failed to save changes');
    } finally {
      setSavingEmployee(null);
    }
  }

  // --- Approve / kick back ---

  async function handleBulkApprove(employeeId: number, entryIds: string[]) {
    setApprovingEmployee(employeeId);
    try {
      const res = await apiPost<ApiSuccessResponse<BulkTimeEntryActionResponse>>(
        '/api/time/bulk-approve',
        { timeEntryIds: entryIds },
      );
      const { succeeded, failed } = res.data;
      if (failed.length > 0) {
        addToast('info', `Approved ${succeeded.length} entries, ${failed.length} failed`);
      } else {
        addToast('success', `Approved ${succeeded.length} entries`);
      }
      setApprovedEmployees((prev) => new Set(prev).add(employeeId));
      await loadData();
    } catch {
      addToast('error', 'Failed to approve entries');
    } finally {
      setApprovingEmployee(null);
    }
  }

  async function handleTimesheetReopen() {
    if (!kickBackConfirm) return;
    setKickingBack(true);
    try {
      await apiPost(`/api/time-sheets/${kickBackConfirm.timeSheetId}/reopen`, {});
      addToast(
        'success',
        `Kicked back ${formatTimesheetNumber(kickBackConfirm.timesheetNumber)} to PM`,
      );
      setKickBackConfirm(null);
      await loadData();
    } catch {
      addToast('error', 'Failed to kick back timesheet');
    } finally {
      setKickingBack(false);
    }
  }

  // --- Run payroll ---

  function handleRunPayrollClick() {
    // Check if there are unapproved entries for the ready week
    if (readyWeekEndingDate) {
      const weekEntries = weekGroups.get(readyWeekEndingDate) ?? [];
      const hasUnapproved = weekEntries.some((e) => e.status !== 'APPROVED_BY_PAYROLL');
      if (hasUnapproved) {
        setRunPayrollUnapprovedConfirm(true);
        return;
      }
    }
    setRunDialogOpen(true);
  }

  async function handleRunPayroll() {
    setSubmitting(true);
    try {
      const payrollTaxRate = parseFloat(payrollTaxRatePercent) / 100;
      const res = await apiPost<ApiSuccessResponse<PayrollRunResponse>>('/api/payroll/run', {
        payrollTaxRate,
        ...(readyWeekEndingDate ? { weekEndingDate: readyWeekEndingDate } : {}),
      });
      addToast(
        'success',
        `Payroll run completed for week ending ${formatDate(res.data.weekEndingDate)}`,
      );
      setRunDialogOpen(false);
      setRunPayrollUnapprovedConfirm(false);
      setPayrollTaxRatePercent('7.65');
      void loadData();
    } catch (error) {
      if (error instanceof ApiError) {
        addToast('error', error.body.error);
      } else {
        addToast('error', 'Failed to run payroll. Ensure all time entries are approved.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Payroll</h1>
        <Button size="sm" onClick={handleRunPayrollClick} disabled={!readyWeekEndingDate}>
          Run Payroll
        </Button>
      </div>

      {/* Pending Review Section */}
      <div className="mb-6">
        <h2 className="mb-3 text-base font-semibold text-text-primary">Pending Review</h2>
        {(() => {
          // Determine current week ending (Sunday) to display — default to current calendar week
          const currentWeekEnd =
            selectedWeekEnd ??
            (() => {
              const now = new Date();
              const dayOfWeek = now.getDay();
              const sunday = new Date(now);
              sunday.setDate(now.getDate() + ((7 - dayOfWeek) % 7));
              return `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
            })();

          const weekEntries = weekGroups.get(currentWeekEnd) ?? [];
          const monday = getMonday(new Date(currentWeekEnd));
          const employeeSections = buildEmployeeSections(weekEntries);

          // Current week's Sunday is the max navigable week
          const now = new Date();
          const todayDow = now.getDay();
          const maxSunday = new Date(now);
          maxSunday.setDate(now.getDate() + ((7 - todayDow) % 7));
          const maxWeekEnd = `${maxSunday.getFullYear()}-${String(maxSunday.getMonth() + 1).padStart(2, '0')}-${String(maxSunday.getDate()).padStart(2, '0')}`;
          const atMax = currentWeekEnd >= maxWeekEnd;

          const navigateWeek = (direction: number) => {
            const current = new Date(currentWeekEnd + 'T12:00:00');
            current.setDate(current.getDate() + direction * 7);
            const y = current.getFullYear();
            const m = String(current.getMonth() + 1).padStart(2, '0');
            const d = String(current.getDate()).padStart(2, '0');
            setSelectedWeekEnd(`${y}-${m}-${d}`);
          };

          return (
            <>
              {/* Week navigation */}
              <div className="mb-3 flex items-center justify-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => navigateWeek(-1)}>
                  &lt;
                </Button>
                <span className="text-sm font-medium text-text-primary">
                  Week Ending {formatDate(currentWeekEnd)}
                </span>
                <Button variant="ghost" size="sm" onClick={() => navigateWeek(1)} disabled={atMax}>
                  &gt;
                </Button>
              </div>

              {weekEntries.length === 0 ? (
                <Card>
                  <p className="text-text-secondary text-sm">No pending entries for this week.</p>
                </Card>
              ) : (
                <>
                  <div className="mb-1">
                    <Badge variant="default">{weekEntries.length} entries</Badge>
                  </div>

                  {/* Employee sections */}
                  {employeeSections.map((section) => {
                    const isEditing = editingEmployeeId === section.employeeId;
                    const isApproving = approvingEmployee === section.employeeId;
                    const isSaving = savingEmployee === section.employeeId;
                    const isDirty = section.allEntryIds.some((id) => dirtyEntryIds.has(id));

                    return (
                      <Card key={section.employeeId} padding="none" className="mb-3">
                        {/* Employee header */}
                        <div className="flex items-center justify-between bg-sidebar/50 px-3 py-2 rounded-t-xl">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-text-primary">
                              {section.employeeName}
                            </h3>
                            {approvedEmployees.has(section.employeeId) && (
                              <Badge variant="success">Approved</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    if (preEditEntries) setLocalEntries(preEditEntries);
                                    setDirtyEntryIds((prev) => {
                                      const next = new Set(prev);
                                      for (const id of section.allEntryIds) next.delete(id);
                                      return next;
                                    });
                                    setEditingEmployeeId(null);
                                    setPreEditEntries(null);
                                  }}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    await handleSaveEmployee(section.allEntryIds);
                                    setEditingEmployeeId(null);
                                    setPreEditEntries(null);
                                  }}
                                  loading={isSaving}
                                  disabled={!isDirty}
                                >
                                  Save
                                </Button>
                              </>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingEmployeeId(section.employeeId);
                                  setPreEditEntries([...localEntries]);
                                }}
                              >
                                Edit
                              </Button>
                            )}
                          </div>
                        </div>

                        {/* Grid table */}
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[1560px] border-collapse text-xs">
                            <thead>
                              <tr className="bg-sidebar">
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-24">
                                  Timesheet
                                </th>
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-20">
                                  Job #
                                </th>
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-36">
                                  Project
                                </th>
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-32 bg-amber-50/40">
                                  Home Base
                                </th>
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-32 bg-amber-50/40">
                                  Pay Class
                                </th>
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-32 bg-amber-50/40">
                                  Benefits
                                </th>
                                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-24">
                                  Shift
                                </th>
                                {WEEKDAY_ORDER.map((wd, i) => (
                                  <th
                                    key={wd}
                                    colSpan={3}
                                    className="border-b border-r border-border px-1 py-2 text-center font-semibold text-text-primary w-[120px]"
                                  >
                                    <div>{SHORT_DAY_LABELS[wd]}</div>
                                    <div className="text-[10px] font-normal text-text-secondary">
                                      {formatShortDate(addDays(monday, i))}
                                    </div>
                                  </th>
                                ))}
                                <th className="border-b border-r border-border px-2 py-2 text-center font-semibold text-text-primary w-14">
                                  Total
                                </th>
                                <th className="border-b border-border px-1 py-2 text-center font-semibold text-text-primary w-10">
                                  {/* Kick back column header */}
                                </th>
                              </tr>
                              <tr className="bg-sidebar/50">
                                <th className="border-b border-r border-border" />
                                <th className="border-b border-r border-border" />
                                <th className="border-b border-r border-border" />
                                <th className="border-b border-r border-border bg-amber-50/30" />
                                <th className="border-b border-r border-border bg-amber-50/30" />
                                <th className="border-b border-r border-border bg-amber-50/30" />
                                <th className="border-b border-r border-border" />
                                {WEEKDAY_ORDER.map((wd) => (
                                  <React.Fragment key={wd}>
                                    <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                                      ST
                                    </th>
                                    <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                                      OT
                                    </th>
                                    <th className="border-b border-r border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                                      DT
                                    </th>
                                  </React.Fragment>
                                ))}
                                <th className="border-b border-border" />
                                <th className="border-b border-border" />
                              </tr>
                            </thead>
                            <tbody>
                              {section.rows.map((row, rowIdx) => {
                                const filteredPcOptions = payClassifications
                                  .filter(
                                    (pc) => !row.homeBaseId || pc.homeBaseId === row.homeBaseId,
                                  )
                                  .map((pc) => ({ value: pc.id, label: pc.title }));

                                let rowTotal = 0;
                                for (const wd of WEEKDAY_ORDER) {
                                  const cell = row.days[wd];
                                  if (cell) rowTotal += cell.st + cell.ot + cell.dt;
                                }

                                return (
                                  <tr
                                    key={`${row.projectId}-${row.shift}-${rowIdx}`}
                                    className={cn(
                                      'hover:bg-sidebar/30 transition-colors',
                                      rowIdx % 2 === 1 && 'bg-sidebar/10',
                                    )}
                                  >
                                    <td className="border-b border-r border-border px-2 py-1.5 text-text-secondary text-xs whitespace-nowrap">
                                      {row.timeSheetId
                                        ? formatTimesheetNumber(timesheetNumberMap[row.timeSheetId])
                                        : '—'}
                                    </td>
                                    <td className="border-b border-r border-border px-1 py-1">
                                      {isEditing ? (
                                        <SearchableSelect
                                          value={row.projectId ? String(row.projectId) : ''}
                                          onChange={(val) => {
                                            const numId = val ? parseInt(val, 10) : null;
                                            const project = projectMap.get(val);
                                            updateRowField(row.entryIds, 'projectId', numId);
                                            updateRowField(
                                              row.entryIds,
                                              'projectName',
                                              project?.name ?? null,
                                            );
                                            updateRowField(
                                              row.entryIds,
                                              'projectJobNumber',
                                              project?.jobNumber ?? null,
                                            );
                                          }}
                                          options={projectOptions}
                                          placeholder="PTO"
                                        />
                                      ) : (
                                        <span className="px-1 text-text-primary">
                                          {row.projectJobNumber ?? 'PTO'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="border-b border-r border-border px-2 py-1.5 text-text-primary">
                                      {row.projectName ?? 'PTO'}
                                    </td>
                                    <td className="border-b border-r border-border px-1 py-1 bg-amber-50/40">
                                      {isEditing ? (
                                        <SearchableSelect
                                          value={row.homeBaseId ?? ''}
                                          onChange={(val) => {
                                            updateRowField(row.entryIds, 'homeBaseId', val || null);
                                            if (val && row.payClassificationId) {
                                              const pcValid = payClassifications.some(
                                                (pc) =>
                                                  pc.id === row.payClassificationId &&
                                                  pc.homeBaseId === val,
                                              );
                                              if (!pcValid) {
                                                updateRowField(
                                                  row.entryIds,
                                                  'payClassificationId',
                                                  null,
                                                );
                                              }
                                            }
                                          }}
                                          options={homeBaseOptions}
                                          placeholder="—"
                                        />
                                      ) : (
                                        <span className="px-1 text-text-primary">
                                          {(row.homeBaseId && homeBaseMap[row.homeBaseId]) || '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="border-b border-r border-border px-1 py-1 bg-amber-50/40">
                                      {isEditing ? (
                                        <SearchableSelect
                                          value={row.payClassificationId ?? ''}
                                          onChange={(val) =>
                                            updateRowField(
                                              row.entryIds,
                                              'payClassificationId',
                                              val || null,
                                            )
                                          }
                                          options={filteredPcOptions}
                                          placeholder="—"
                                        />
                                      ) : (
                                        <span className="px-1 text-text-primary">
                                          {(row.payClassificationId &&
                                            payClassMap[row.payClassificationId]) ||
                                            '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="border-b border-r border-border px-1 py-1 bg-amber-50/40">
                                      {isEditing ? (
                                        <SearchableSelect
                                          value={row.benefitsId ?? ''}
                                          onChange={(val) =>
                                            updateRowField(row.entryIds, 'benefitsId', val || null)
                                          }
                                          options={benefitsOptions}
                                          placeholder="—"
                                        />
                                      ) : (
                                        <span className="px-1 text-text-primary">
                                          {(row.benefitsId && benefitsMap[row.benefitsId]) || '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="border-b border-r border-border px-1 py-1">
                                      {isEditing ? (
                                        <SearchableSelect
                                          value={row.shift}
                                          onChange={(val) =>
                                            updateRowField(
                                              row.entryIds,
                                              'shift',
                                              val || Shift.FIRST,
                                            )
                                          }
                                          options={shiftOptions}
                                          placeholder="1st"
                                        />
                                      ) : (
                                        <span className="px-1 text-text-primary">
                                          {ShiftLabels[row.shift] ?? row.shift}
                                        </span>
                                      )}
                                    </td>
                                    {WEEKDAY_ORDER.map((wd) => {
                                      const cell = row.days[wd];
                                      return (
                                        <React.Fragment key={wd}>
                                          <td className="border-b border-border px-0.5 py-1 text-center">
                                            {cell ? (
                                              isEditing ? (
                                                <HoursInput
                                                  value={cell.st}
                                                  onChange={(v) =>
                                                    updateEntryField(
                                                      cell.entryId,
                                                      'standardTimeHours',
                                                      v,
                                                    )
                                                  }
                                                />
                                              ) : (
                                                <span className="text-text-primary text-xs">
                                                  {cell.st > 0 ? cell.st : '-'}
                                                </span>
                                              )
                                            ) : (
                                              <span className="text-text-secondary">-</span>
                                            )}
                                          </td>
                                          <td className="border-b border-border px-0.5 py-1 text-center">
                                            {cell ? (
                                              isEditing ? (
                                                <HoursInput
                                                  value={cell.ot}
                                                  onChange={(v) =>
                                                    updateEntryField(
                                                      cell.entryId,
                                                      'overtimeHours',
                                                      v,
                                                    )
                                                  }
                                                />
                                              ) : (
                                                <span className="text-text-primary text-xs">
                                                  {cell.ot > 0 ? cell.ot : '-'}
                                                </span>
                                              )
                                            ) : (
                                              <span className="text-text-secondary">-</span>
                                            )}
                                          </td>
                                          <td className="border-b border-r border-border px-0.5 py-1 text-center">
                                            {cell ? (
                                              isEditing ? (
                                                <HoursInput
                                                  value={cell.dt}
                                                  onChange={(v) =>
                                                    updateEntryField(
                                                      cell.entryId,
                                                      'doubleTimeHours',
                                                      v,
                                                    )
                                                  }
                                                />
                                              ) : (
                                                <span className="text-text-primary text-xs">
                                                  {cell.dt > 0 ? cell.dt : '-'}
                                                </span>
                                              )
                                            ) : (
                                              <span className="text-text-secondary">-</span>
                                            )}
                                          </td>
                                        </React.Fragment>
                                      );
                                    })}
                                    <td className="border-b border-r border-border px-2 py-1.5 text-center font-semibold text-text-primary">
                                      {rowTotal > 0 ? rowTotal : '-'}
                                    </td>
                                    <td className="border-b border-border px-1 py-1 text-center">
                                      {row.timeSheetId && (
                                        <button
                                          type="button"
                                          title={`Kick back ${formatTimesheetNumber(timesheetNumberMap[row.timeSheetId])}`}
                                          className="inline-flex items-center justify-center rounded p-1 text-text-secondary hover:text-red-600 hover:bg-red-50 transition-colors"
                                          onClick={() =>
                                            setKickBackConfirm({
                                              timeSheetId: row.timeSheetId!,
                                              timesheetNumber:
                                                timesheetNumberMap[row.timeSheetId!] ?? null,
                                            })
                                          }
                                        >
                                          <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            width="14"
                                            height="14"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                          >
                                            <path d="M9 14 4 9l5-5" />
                                            <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
                                          </svg>
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                              {/* Daily totals row */}
                              <tr className="bg-sidebar/30 font-semibold">
                                <td
                                  colSpan={7}
                                  className="border-b border-r border-border px-2 py-1.5 text-right text-text-primary"
                                >
                                  DAILY TOTALS
                                </td>
                                {WEEKDAY_ORDER.map((wd) => {
                                  let daySt = 0;
                                  let dayOt = 0;
                                  let dayDt = 0;
                                  for (const row of section.rows) {
                                    const cell = row.days[wd];
                                    if (cell) {
                                      daySt += cell.st;
                                      dayOt += cell.ot;
                                      dayDt += cell.dt;
                                    }
                                  }
                                  return (
                                    <React.Fragment key={wd}>
                                      <td className="border-b border-border px-0.5 py-1.5 text-center text-text-primary">
                                        {daySt > 0 ? daySt : '-'}
                                      </td>
                                      <td className="border-b border-border px-0.5 py-1.5 text-center text-text-primary">
                                        {dayOt > 0 ? dayOt : '-'}
                                      </td>
                                      <td className="border-b border-r border-border px-0.5 py-1.5 text-center text-text-primary">
                                        {dayDt > 0 ? dayDt : '-'}
                                      </td>
                                    </React.Fragment>
                                  );
                                })}
                                <td className="border-b border-border px-2 py-1.5 text-center text-text-primary">
                                  {(() => {
                                    let total = 0;
                                    for (const row of section.rows) {
                                      for (const wd of WEEKDAY_ORDER) {
                                        const cell = row.days[wd];
                                        if (cell) total += cell.st + cell.ot + cell.dt;
                                      }
                                    }
                                    return total > 0 ? total : '-';
                                  })()}
                                </td>
                                <td className="border-b border-border" />
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-border">
                          <Button
                            size="sm"
                            onClick={() =>
                              handleBulkApprove(section.employeeId, section.allEntryIds)
                            }
                            disabled={approvedEmployees.has(section.employeeId) || isApproving}
                            loading={isApproving}
                          >
                            {approvedEmployees.has(section.employeeId) ? 'Approved' : 'Approve All'}
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </>
              )}
            </>
          );
        })()}
      </div>

      {/* Completed Payroll Runs */}
      <div>
        <h2 className="mb-3 text-base font-semibold text-text-primary">Completed Payroll Runs</h2>
        {runs.length === 0 ? (
          <Card>
            <p className="text-text-secondary text-sm">No payroll runs yet.</p>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {runs.map((run) => {
              const totalCost = run.totalLaborCost + run.totalBenefitsCost + run.totalPayrollTax;
              return (
                <Card
                  key={run.id}
                  padding="sm"
                  className="active:bg-sidebar/50 cursor-pointer"
                  onClick={() => router.push(`/payroll/${run.id}`)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-semibold text-text-primary">
                          Week Ending {formatDate(run.weekEndingDate)}
                        </span>
                        <Badge variant={run.isLocked ? 'success' : 'warning'}>
                          {run.isLocked ? 'Locked' : 'Unlocked'}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-secondary">
                        Run Date: {formatDate(run.runDate)}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {run.employeeCount} employee{run.employeeCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <p className="text-sm font-semibold text-text-primary">
                        {formatCurrency(totalCost)}
                      </p>
                      <p className="text-[10px] text-text-secondary">Total</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Run Payroll Dialog */}
      <Dialog open={runDialogOpen} onClose={() => setRunDialogOpen(false)} title="Run Payroll">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">
            {readyWeekEndingDate
              ? `This will run payroll for week ending ${formatDate(readyWeekEndingDate)}.`
              : 'No fully approved payroll week is ready to run yet.'}
          </p>
          <Input
            label="Payroll Tax Rate (%)"
            type="number"
            step="0.01"
            value={payrollTaxRatePercent}
            onChange={(e) => setPayrollTaxRatePercent(e.target.value)}
            required
            disabled={!readyWeekEndingDate}
          />
          <p className="text-sm text-text-secondary">
            All time entries for the week must be in &quot;Approved by Payroll&quot; status before
            running payroll.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setRunDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              loading={submitting}
              onClick={handleRunPayroll}
              disabled={!readyWeekEndingDate}
            >
              Run Payroll
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Kick Back Confirmation Dialog */}
      <ConfirmDialog
        open={!!kickBackConfirm}
        onClose={() => setKickBackConfirm(null)}
        onConfirm={handleTimesheetReopen}
        title="Kick Back to PM"
        message={
          kickBackConfirm
            ? `All entries for ${formatTimesheetNumber(kickBackConfirm.timesheetNumber)} will be kicked back to PM for review.`
            : ''
        }
        confirmLabel="Kick Back"
        loading={kickingBack}
        variant="danger"
      />

      {/* Unapproved entries confirmation when running payroll */}
      <ConfirmDialog
        open={runPayrollUnapprovedConfirm}
        onClose={() => setRunPayrollUnapprovedConfirm(false)}
        onConfirm={() => {
          setRunPayrollUnapprovedConfirm(false);
          setRunDialogOpen(true);
        }}
        title="Unapproved Entries"
        message="Some entries have not been approved for payroll. Unconfirmed entries will be excluded from this payroll run. Do you want to proceed?"
        confirmLabel="Proceed"
        variant="danger"
      />
    </div>
  );
}
