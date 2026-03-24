'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { Checkbox } from '@/components/ui/checkbox';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type {
  TimeEntryResponse,
  PayrollRunListItem,
  ApiSuccessResponse,
  PayrollRunResponse,
  BulkExportPayrollRequest,
  BulkTimeEntryActionResponse,
  WeekdayType,
  ShiftType,
  EmployeeFormOptionsResponse,
  ProjectListItem,
} from '@spectra/shared';
import {
  Weekday,
  Shift,
  ShiftLabels,
  MAX_TIME_ENTRY_HOURS,
  formatTimesheetNumber,
} from '@spectra/shared';

// --- Week date helpers ---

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

// --- Payroll grid data structures ---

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
  timesheetNumber: number | null;
}

interface EmployeeSection {
  employeeId: number;
  employeeName: string;
  rows: PayrollGridRow[];
  allEntryIds: string[];
  allApproved: boolean;
}

// --- Hours input component (matches time page pattern) ---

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

// --- Build employee sections from entries ---

function buildEmployeeSections(entries: TimeEntryResponse[]): EmployeeSection[] {
  // Group by employeeId
  const employeeMap = new Map<number, { name: string; entries: TimeEntryResponse[] }>();

  for (const entry of entries) {
    if (!employeeMap.has(entry.employeeId)) {
      employeeMap.set(entry.employeeId, {
        name: entry.employeeName,
        entries: [],
      });
    }
    employeeMap.get(entry.employeeId)!.entries.push(entry);
  }

  const sections: EmployeeSection[] = [];

  for (const [employeeId, { name, entries: empEntries }] of employeeMap) {
    // Group by projectId + shift to build rows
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
          timeSheetId: entry.timeSheetId,
          timesheetNumber: entry.timesheetNumber,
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
      // Use the admin fields from the entry (they should be consistent within a row)
      if (entry.homeBaseId) row.homeBaseId = entry.homeBaseId;
      if (entry.payClassificationId) row.payClassificationId = entry.payClassificationId;
      if (entry.benefitsId) row.benefitsId = entry.benefitsId;
      // Prefer the first non-null timesheet info found
      if (entry.timeSheetId && !row.timeSheetId) {
        row.timeSheetId = entry.timeSheetId;
        row.timesheetNumber = entry.timesheetNumber;
      }
    }

    const rows = Array.from(rowMap.values()).sort((a, b) => {
      const aJob = a.projectJobNumber ?? 'ZZZ';
      const bJob = b.projectJobNumber ?? 'ZZZ';
      return aJob.localeCompare(bJob);
    });

    const allEntryIds = rows.flatMap((r) => r.entryIds);

    sections.push({
      employeeId,
      employeeName: name,
      rows,
      allEntryIds,
      allApproved: entries.every((e) => e.status === 'APPROVED_BY_PAYROLL'),
    });
  }

  return sections.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
}

// --- Ready week detection ---

function getReadyWeekEndingDate(entries: TimeEntryResponse[]): string | null {
  const weekGroups = new Map<string, TimeEntryResponse[]>();
  entries.forEach((entry) => {
    // Parse date as local, compute Sunday using local dates, format as YYYY-MM-DD string
    const dateStr = entry.date.slice(0, 10);
    const date = new Date(dateStr + 'T12:00:00');
    const dayOfWeek = date.getDay();
    const sunday = new Date(date);
    sunday.setDate(date.getDate() + ((7 - dayOfWeek) % 7));
    const year = sunday.getFullYear();
    const month = String(sunday.getMonth() + 1).padStart(2, '0');
    const day = String(sunday.getDate()).padStart(2, '0');
    const weekKey = `${year}-${month}-${day}`;
    if (!weekGroups.has(weekKey)) weekGroups.set(weekKey, []);
    weekGroups.get(weekKey)!.push(entry);
  });

  const sortedWeeks = [...weekGroups.entries()].sort(
    ([weekA], [weekB]) => new Date(weekA).getTime() - new Date(weekB).getTime(),
  );

  const readyWeek = sortedWeeks.find(([, groupEntries]) =>
    groupEntries.every((entry) => entry.status === 'APPROVED_BY_PAYROLL'),
  );
  return readyWeek?.[0] ?? null;
}

// =============================================================================
// Main Page Component
// =============================================================================

export default function PayrollPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [pendingEntries, setPendingEntries] = useState<TimeEntryResponse[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<PayrollRunListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [runDialogOpen, setRunDialogOpen] = useState(false);
  const [payrollTaxRatePercent, setPayrollTaxRatePercent] = useState('7.65');
  const [submitting, setSubmitting] = useState(false);
  const [selectedRunIds, setSelectedRunIds] = useState<Set<string>>(new Set());
  const [exportingBulk, setExportingBulk] = useState(false);
  const [selectedWeekEnd, setSelectedWeekEnd] = useState<string | null>(null);

  // Projects list for Job # dropdown
  const [projects, setProjects] = useState<ProjectListItem[]>([]);

  // Admin dropdown options
  const [homeBases, setHomeBases] = useState<EmployeeFormOptionsResponse['homeBases']>([]);
  const [payClassifications, setPayClassifications] = useState<
    EmployeeFormOptionsResponse['payClassifications']
  >([]);
  const [benefits, setBenefits] = useState<EmployeeFormOptionsResponse['benefits']>([]);

  // Lookup maps for display
  const [homeBaseMap, setHomeBaseMap] = useState<Record<string, string>>({});
  const [payClassMap, setPayClassMap] = useState<Record<string, string>>({});
  const [benefitsMap, setBenefitsMap] = useState<Record<string, string>>({});

  // Bulk action state
  const [approvingEmployee, setApprovingEmployee] = useState<number | null>(null);
  const [kickBackConfirm, setKickBackConfirm] = useState<{
    timeSheetId: string;
    timesheetNumber: number | null;
  } | null>(null);
  const [kickingBack, setKickingBack] = useState(false);

  // Confirmation dialog for running payroll with unapproved employees
  const [runPayrollUnapprovedConfirm, setRunPayrollUnapprovedConfirm] = useState(false);

  // Local optimistic state for entries
  const [localEntries, setLocalEntries] = useState<TimeEntryResponse[]>([]);

  // Track which entry IDs have been modified (dirty) per employee
  const [dirtyEntryIds, setDirtyEntryIds] = useState<Set<string>>(new Set());
  const [savingEmployee, setSavingEmployee] = useState<number | null>(null);

  // Edit mode: only one employee at a time
  const [editingEmployeeId, setEditingEmployeeId] = useState<number | null>(null);
  // Snapshot of entries before editing, for cancel/revert
  const [preEditEntries, setPreEditEntries] = useState<TimeEntryResponse[] | null>(null);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync local entries from server data
  useEffect(() => {
    setLocalEntries(pendingEntries);
  }, [pendingEntries]);

  const readyWeekEndingDate = getReadyWeekEndingDate(localEntries);

  async function loadData() {
    try {
      const [timeRes, runsRes, formOptionsRes, projectsRes] = await Promise.all([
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
      ]);

      // Set dropdown options (active only)
      const activeHbs = formOptionsRes.data.homeBases.filter((hb) => hb.isActive);
      const activePcs = formOptionsRes.data.payClassifications.filter((pc) => pc.isActive);
      const activeBen = formOptionsRes.data.benefits.filter((b) => b.isActive);
      setHomeBases(activeHbs);
      setPayClassifications(activePcs);
      setBenefits(activeBen);

      // Store projects
      setProjects(projectsRes.data);

      // Build lookup maps
      const hbMap: Record<string, string> = {};
      for (const hb of formOptionsRes.data.homeBases) hbMap[hb.id] = hb.title;
      setHomeBaseMap(hbMap);

      const pcMap: Record<string, string> = {};
      for (const pc of formOptionsRes.data.payClassifications) pcMap[pc.id] = pc.title;
      setPayClassMap(pcMap);

      const benMap: Record<string, string> = {};
      for (const b of formOptionsRes.data.benefits) benMap[b.id] = b.title;
      setBenefitsMap(benMap);

      // Filter to show entries needing payroll attention
      const pending = timeRes.data.filter(
        (e) =>
          e.payrollRunId === null &&
          (e.status === 'APPROVED_BY_SUPERVISOR' ||
            e.status === 'SENT_TO_PAYROLL' ||
            e.status === 'UNDER_REVIEW_BY_PAYROLL' ||
            e.status === 'APPROVED_BY_PAYROLL'),
      );
      setPendingEntries(pending);
      setPayrollRuns(runsRes.data);
    } catch {
      addToast('error', 'Failed to load payroll data');
    } finally {
      setLoading(false);
    }
  }

  // --- Local edit (no auto-save) ---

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

  // Save all dirty entries for a given employee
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

  // --- Bulk approve ---

  async function handleBulkApprove(employeeId: number, entryIds: string[]) {
    setApprovingEmployee(employeeId);
    try {
      // Save any dirty entries first
      const dirtyIds = entryIds.filter((id) => dirtyEntryIds.has(id));
      if (dirtyIds.length > 0) {
        await handleSaveEmployee(entryIds);
      }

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
      await loadData();
    } catch {
      addToast('error', 'Failed to approve entries');
    } finally {
      setApprovingEmployee(null);
    }
  }

  // --- Timesheet kick-back ---

  async function handleTimesheetKickBack() {
    if (!kickBackConfirm) return;
    setKickingBack(true);
    try {
      await apiPost(`/api/time-sheets/${kickBackConfirm.timeSheetId}/reopen`);
      addToast(
        'success',
        `Timesheet ${formatTimesheetNumber(kickBackConfirm.timesheetNumber)} kicked back to supervisor`,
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

  async function handleRunPayroll(excludeUnapproved = false) {
    if (!readyWeekEndingDate) {
      addToast('error', 'No fully approved payroll week is ready to run');
      return;
    }

    setSubmitting(true);
    try {
      const payrollTaxRate = parseFloat(payrollTaxRatePercent) / 100;
      const res = await apiPost<ApiSuccessResponse<PayrollRunResponse>>('/api/payroll/run', {
        payrollTaxRate,
        weekEndingDate: readyWeekEndingDate,
        ...(excludeUnapproved ? { excludeUnapprovedEmployees: true } : {}),
      });
      addToast(
        'success',
        `Payroll run completed for week ending ${formatDate(res.data.weekEndingDate)}`,
      );
      setRunDialogOpen(false);
      setRunPayrollUnapprovedConfirm(false);
      setPayrollTaxRatePercent('7.65');
      loadData();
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

  // Called when user clicks "Run Payroll" — checks if all employees are confirmed first
  function handleRunPayrollClick() {
    if (!readyWeekEndingDate) {
      addToast('error', 'No fully approved payroll week is ready to run');
      return;
    }
    // Compute ready week entries from localEntries
    const readyWeekEntries = localEntries.filter((entry) => {
      const dateStr = entry.date.slice(0, 10);
      const date = new Date(dateStr + 'T12:00:00');
      const dayOfWeek = date.getDay();
      const sunday = new Date(date);
      sunday.setDate(date.getDate() + ((7 - dayOfWeek) % 7));
      const y = sunday.getFullYear();
      const m = String(sunday.getMonth() + 1).padStart(2, '0');
      const d = String(sunday.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}` === readyWeekEndingDate;
    });
    const readyWeekSections = buildEmployeeSections(readyWeekEntries);
    const allApproved = readyWeekSections.every((s) => s.allApproved);

    if (!allApproved) {
      setRunPayrollUnapprovedConfirm(true);
    } else {
      handleRunPayroll(false);
    }
  }

  async function handleUnlock(runId: string) {
    try {
      await apiPost(`/api/payroll/${runId}/unlock`);
      addToast('success', 'Payroll run unlocked');
      loadData();
    } catch {
      addToast('error', 'Failed to unlock payroll run');
    }
  }

  function toggleRunSelection(runId: string) {
    setSelectedRunIds((prev) => {
      const next = new Set(prev);
      if (next.has(runId)) {
        next.delete(runId);
      } else {
        next.add(runId);
      }
      return next;
    });
  }

  function toggleAllRuns() {
    if (selectedRunIds.size === payrollRuns.length) {
      setSelectedRunIds(new Set());
    } else {
      setSelectedRunIds(new Set(payrollRuns.map((r) => r.id)));
    }
  }

  async function handleBulkExport() {
    if (selectedRunIds.size === 0) {
      addToast('error', 'Select at least one payroll run to export');
      return;
    }
    setExportingBulk(true);
    try {
      const body: BulkExportPayrollRequest = {
        payrollRunIds: Array.from(selectedRunIds),
      };
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/payroll/export-bulk-csv`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'payroll-bulk-export.csv';
      a.click();
      URL.revokeObjectURL(url);
      addToast('success', `Exported ${selectedRunIds.size} payroll run(s)`);
    } catch {
      addToast('error', 'Failed to export payroll runs');
    } finally {
      setExportingBulk(false);
    }
  }

  async function handleExport(runId: string) {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/payroll/${runId}/export-csv`,
        { credentials: 'include' },
      );
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payroll-${runId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to export payroll');
    }
  }

  if (loading) return <PageLoading />;

  // Group pending entries by week ending date
  const weekGroups = new Map<string, TimeEntryResponse[]>();
  localEntries.forEach((entry) => {
    const dateStr = entry.date.slice(0, 10);
    const date = new Date(dateStr + 'T12:00:00');
    const dayOfWeek = date.getDay();
    const sunday = new Date(date);
    sunday.setDate(date.getDate() + ((7 - dayOfWeek) % 7));
    const year = sunday.getFullYear();
    const month = String(sunday.getMonth() + 1).padStart(2, '0');
    const day = String(sunday.getDate()).padStart(2, '0');
    const weekKey = `${year}-${month}-${day}`;
    if (!weekGroups.has(weekKey)) weekGroups.set(weekKey, []);
    weekGroups.get(weekKey)!.push(entry);
  });

  // Sort weeks chronologically
  const sortedWeeks = [...weekGroups.entries()].sort(
    ([a], [b]) => new Date(a).getTime() - new Date(b).getTime(),
  );

  // Build select options for dropdowns
  const homeBaseOptions = homeBases.map((hb) => ({ value: hb.id, label: hb.title }));
  const benefitsOptions = benefits.map((b) => ({ value: b.id, label: b.title }));
  const shiftOptions = Object.entries(ShiftLabels).map(([value, label]) => ({
    value,
    label,
  }));

  // Build project options and lookup map
  const activeProjects = projects.filter((p) => p.jobStatus === 'ACTIVE');
  const projectOptions = activeProjects.map((p) => ({ value: String(p.id), label: p.jobNumber }));
  const projectMap = new Map<string, { name: string; jobNumber: string }>();
  for (const p of projects) {
    projectMap.set(String(p.id), { name: p.name, jobNumber: p.jobNumber });
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-text-primary">Payroll</h1>
        <Button onClick={() => setRunDialogOpen(true)} disabled={!readyWeekEndingDate}>
          Run Payroll
        </Button>
      </div>

      {/* Pending Review Section — Employee-grouped grid */}
      <div className="mb-8">
        <h2 className="mb-4 text-lg font-semibold text-text-primary">Pending Review</h2>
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
              <div className="mb-4 flex items-center justify-center gap-4">
                <Button variant="ghost" size="sm" onClick={() => navigateWeek(-1)} className="px-2">
                  &lt;
                </Button>
                <span className="text-base font-medium text-text-primary">
                  Week Ending {formatDate(currentWeekEnd)}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigateWeek(1)}
                  disabled={atMax}
                  className="px-2"
                >
                  &gt;
                </Button>
              </div>

              {weekEntries.length === 0 ? (
                <Card>
                  <p className="text-text-secondary">No pending entries for this week.</p>
                </Card>
              ) : (
                <Card padding="none">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                    <Badge variant="secondary">{weekEntries.length} entries</Badge>
                  </div>

                  {employeeSections.map((section) => (
                    <EmployeeSectionComponent
                      key={section.employeeId}
                      section={section}
                      monday={monday}
                      homeBaseOptions={homeBaseOptions}
                      payClassifications={payClassifications}
                      payClassMap={payClassMap}
                      benefitsOptions={benefitsOptions}
                      benefitsMap={benefitsMap}
                      homeBaseMap={homeBaseMap}
                      shiftOptions={shiftOptions}
                      projectOptions={projectOptions}
                      projectMap={projectMap}
                      approvingEmployee={approvingEmployee}
                      isDirty={section.allEntryIds.some((id) => dirtyEntryIds.has(id))}
                      isSaving={savingEmployee === section.employeeId}
                      isEditing={editingEmployeeId === section.employeeId}
                      onEdit={() => {
                        setEditingEmployeeId(section.employeeId);
                        setPreEditEntries([...localEntries]);
                      }}
                      onCancelEdit={() => {
                        if (preEditEntries) {
                          setLocalEntries(preEditEntries);
                        }
                        setDirtyEntryIds((prev) => {
                          const next = new Set(prev);
                          for (const id of section.allEntryIds) next.delete(id);
                          return next;
                        });
                        setEditingEmployeeId(null);
                        setPreEditEntries(null);
                      }}
                      onSave={async () => {
                        await handleSaveEmployee(section.allEntryIds);
                        setEditingEmployeeId(null);
                        setPreEditEntries(null);
                      }}
                      onApprove={() => handleBulkApprove(section.employeeId, section.allEntryIds)}
                      onRowKickBack={(timeSheetId, timesheetNumber) =>
                        setKickBackConfirm({ timeSheetId, timesheetNumber })
                      }
                      onUpdateEntryField={updateEntryField}
                      onUpdateRowField={updateRowField}
                    />
                  ))}
                </Card>
              )}
            </>
          );
        })()}
      </div>

      {/* Completed Payroll Runs */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-text-primary">Completed Payroll Runs</h2>
          {selectedRunIds.size > 0 && (
            <Button variant="outline" loading={exportingBulk} onClick={handleBulkExport}>
              Export Selected CSV ({selectedRunIds.size})
            </Button>
          )}
        </div>
        <Table
          columns={[
            {
              key: 'select',
              header: (
                <Checkbox
                  size="sm"
                  checked={payrollRuns.length > 0 && selectedRunIds.size === payrollRuns.length}
                  onChange={() => toggleAllRuns()}
                />
              ) as unknown as string,
              sortable: false,
              render: (item: Record<string, unknown>) => (
                <span onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    size="sm"
                    checked={selectedRunIds.has(item.id as string)}
                    onChange={() => toggleRunSelection(item.id as string)}
                  />
                </span>
              ),
            },
            {
              key: 'weekEndingDate',
              header: 'Week Ending',
              sortable: true,
              render: (item: Record<string, unknown>) => formatDate(item.weekEndingDate as string),
            },
            {
              key: 'runDate',
              header: 'Run Date',
              sortable: true,
              render: (item: Record<string, unknown>) => formatDate(item.runDate as string),
            },
            { key: 'employeeCount', header: 'Employees' },
            {
              key: 'totalLaborCost',
              header: 'Labor Cost',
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
              key: 'totalPayrollTax',
              header: 'Tax',
              render: (item: Record<string, unknown>) =>
                formatCurrency(item.totalPayrollTax as number),
            },
            {
              key: 'isLocked',
              header: 'Status',
              render: (item: Record<string, unknown>) => (
                <Badge variant={item.isLocked ? 'success' : 'warning'}>
                  {item.isLocked ? 'Locked' : 'Unlocked'}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: '',
              sortable: false,
              render: (item: Record<string, unknown>) => (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExport(item.id as string);
                    }}
                  >
                    Generate QuickBooks CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUnlock(item.id as string);
                    }}
                  >
                    Unlock
                  </Button>
                </div>
              ),
            },
          ]}
          data={payrollRuns as unknown as Record<string, unknown>[]}
          onRowClick={(item) =>
            router.push(`/payroll/${(item as unknown as PayrollRunListItem).id}`)
          }
          emptyMessage="No payroll runs yet"
          persistSortKey="payroll:runs"
        />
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
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRunDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={submitting}
              onClick={handleRunPayrollClick}
              disabled={!readyWeekEndingDate}
            >
              Run Payroll
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Kick Back Confirmation Dialog (timesheet-level) */}
      <ConfirmDialog
        open={!!kickBackConfirm}
        onClose={() => setKickBackConfirm(null)}
        onConfirm={handleTimesheetKickBack}
        title="Kick Back Timesheet"
        message={
          kickBackConfirm
            ? `All entries corresponding to timesheet ${formatTimesheetNumber(kickBackConfirm.timesheetNumber)} will be kicked back to the supervisor for review. This may affect other employees on this timesheet.`
            : ''
        }
        confirmLabel="Kick Back"
        loading={kickingBack}
        variant="danger"
      />

      {/* Run Payroll with Unapproved Employees Confirmation */}
      <ConfirmDialog
        open={runPayrollUnapprovedConfirm}
        onClose={() => setRunPayrollUnapprovedConfirm(false)}
        onConfirm={() => handleRunPayroll(true)}
        title="Unapproved Employees"
        message="Not all employee entries have been approved. Unapproved entries will be excluded from this payroll run. Continue?"
        confirmLabel="Continue"
        loading={submitting}
        variant="primary"
      />
    </div>
  );
}

// =============================================================================
// Employee Section Component
// =============================================================================

function EmployeeSectionComponent({
  section,
  monday,
  homeBaseOptions,
  payClassifications,
  payClassMap,
  benefitsOptions,
  benefitsMap,
  homeBaseMap,
  shiftOptions,
  projectOptions,
  projectMap,
  approvingEmployee,
  isDirty,
  isSaving,
  isEditing,
  onEdit,
  onCancelEdit,
  onSave,
  onApprove,
  onRowKickBack,
  onUpdateEntryField,
  onUpdateRowField,
}: {
  section: EmployeeSection;
  monday: Date;
  homeBaseOptions: Array<{ value: string; label: string }>;
  payClassifications: EmployeeFormOptionsResponse['payClassifications'];
  payClassMap: Record<string, string>;
  benefitsOptions: Array<{ value: string; label: string }>;
  benefitsMap: Record<string, string>;
  homeBaseMap: Record<string, string>;
  shiftOptions: Array<{ value: string; label: string }>;
  projectOptions: Array<{ value: string; label: string }>;
  projectMap: Map<string, { name: string; jobNumber: string }>;
  approvingEmployee: number | null;
  isDirty: boolean;
  isSaving: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onApprove: () => void;
  onRowKickBack: (timeSheetId: string, timesheetNumber: number | null) => void;
  onUpdateEntryField: (entryId: string, field: string, value: unknown) => void;
  onUpdateRowField: (entryIds: string[], field: string, value: unknown) => void;
}) {
  const isApproving = approvingEmployee === section.employeeId;

  return (
    <div className="border-b border-border last:border-b-0">
      {/* Employee header with actions */}
      <div className="flex items-center justify-between bg-sidebar/50 px-4 py-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-text-primary">{section.employeeName}</h3>
        </div>
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <Button size="sm" variant="outline" onClick={onCancelEdit}>
                Cancel
              </Button>
              <Button size="sm" onClick={onSave} loading={isSaving} disabled={!isDirty}>
                Save
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={onEdit}>
              Edit
            </Button>
          )}
          {section.allApproved ? (
            <Badge variant="success" className="px-3 py-1.5 text-xs">
              Approved
            </Badge>
          ) : (
            <Button size="sm" onClick={onApprove} disabled={isApproving} loading={isApproving}>
              Approve All
            </Button>
          )}
        </div>
      </div>

      {/* Grid table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1750px] border-collapse text-xs">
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
                Shift Differential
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
              <th className="border-b border-border px-2 py-2 text-center font-semibold text-text-primary w-14">
                Total
              </th>
              <th className="border-b border-border px-1 py-2 w-8" />
            </tr>
            {/* Sub-header: ST/OT/DT */}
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
              // Filter pay classifications by selected home base
              const filteredPcOptions = payClassifications
                .filter((pc) => !row.homeBaseId || pc.homeBaseId === row.homeBaseId)
                .map((pc) => ({ value: pc.id, label: pc.title }));

              // Calculate row total
              const isPtoRow = row.projectId === null;
              let rowTotal = 0;
              for (const wd of WEEKDAY_ORDER) {
                const cell = row.days[wd];
                if (cell) {
                  rowTotal += isPtoRow ? cell.pto : cell.st + cell.ot + cell.dt;
                }
              }

              return (
                <tr
                  key={`${row.projectId}-${row.shift}-${rowIdx}`}
                  className={cn(
                    'hover:bg-sidebar/30 transition-colors',
                    isPtoRow ? 'bg-blue-50/30' : rowIdx % 2 === 1 && 'bg-sidebar/10',
                  )}
                >
                  <td className="border-b border-r border-border px-2 py-1.5 text-xs text-text-secondary">
                    {row.timesheetNumber ? formatTimesheetNumber(row.timesheetNumber) : '—'}
                  </td>
                  <td className="border-b border-r border-border px-1 py-1">
                    {isEditing ? (
                      <SearchableSelect
                        size="sm"
                        value={row.projectId ? String(row.projectId) : ''}
                        onChange={(val) => {
                          const numId = val ? parseInt(val, 10) : null;
                          const project = projectMap.get(val);
                          onUpdateRowField(row.entryIds, 'projectId', numId);
                          onUpdateRowField(row.entryIds, 'projectName', project?.name ?? null);
                          onUpdateRowField(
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
                        size="sm"
                        value={row.homeBaseId ?? ''}
                        onChange={(val) => {
                          onUpdateRowField(row.entryIds, 'homeBaseId', val || null);
                          if (val && row.payClassificationId) {
                            const pcValid = payClassifications.some(
                              (pc) => pc.id === row.payClassificationId && pc.homeBaseId === val,
                            );
                            if (!pcValid) {
                              onUpdateRowField(row.entryIds, 'payClassificationId', null);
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
                        size="sm"
                        value={row.payClassificationId ?? ''}
                        onChange={(val) =>
                          onUpdateRowField(row.entryIds, 'payClassificationId', val || null)
                        }
                        options={filteredPcOptions}
                        placeholder="—"
                      />
                    ) : (
                      <span className="px-1 text-text-primary">
                        {(row.payClassificationId && payClassMap[row.payClassificationId]) || '—'}
                      </span>
                    )}
                  </td>
                  <td className="border-b border-r border-border px-1 py-1 bg-amber-50/40">
                    {isEditing ? (
                      <SearchableSelect
                        size="sm"
                        value={row.benefitsId ?? ''}
                        onChange={(val) =>
                          onUpdateRowField(row.entryIds, 'benefitsId', val || null)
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
                        size="sm"
                        value={row.shift}
                        onChange={(val) =>
                          onUpdateRowField(row.entryIds, 'shift', val || Shift.FIRST)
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
                    if (isPtoRow) {
                      return (
                        <td
                          key={wd}
                          colSpan={3}
                          className="border-b border-r border-border px-0.5 py-1 text-center bg-blue-50/30"
                        >
                          <span className="text-blue-700 text-xs font-medium">
                            {cell && cell.pto > 0 ? cell.pto : '-'}
                          </span>
                        </td>
                      );
                    }
                    return (
                      <React.Fragment key={wd}>
                        <td className="border-b border-border px-0.5 py-1 text-center">
                          {cell ? (
                            isEditing ? (
                              <HoursInput
                                value={cell.st}
                                onChange={(v) =>
                                  onUpdateEntryField(cell.entryId, 'standardTimeHours', v)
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
                                  onUpdateEntryField(cell.entryId, 'overtimeHours', v)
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
                                  onUpdateEntryField(cell.entryId, 'doubleTimeHours', v)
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
                  <td className="border-b border-border px-2 py-1.5 text-center font-semibold text-text-primary">
                    {rowTotal > 0 ? rowTotal : '-'}
                  </td>
                  <td className="border-b border-border px-1 py-1 text-center">
                    {row.timeSheetId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="px-1 py-0.5 text-text-secondary hover:text-danger"
                        title={`Kick back ${formatTimesheetNumber(row.timesheetNumber)}`}
                        onClick={() => onRowKickBack(row.timeSheetId!, row.timesheetNumber)}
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
                          <polyline points="9 14 4 9 9 4" />
                          <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
                        </svg>
                      </Button>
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
                let dayPto = 0;
                for (const row of section.rows) {
                  const cell = row.days[wd];
                  if (cell) {
                    daySt += cell.st;
                    dayOt += cell.ot;
                    dayDt += cell.dt;
                    dayPto += cell.pto;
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
                      {dayPto > 0 && (
                        <div className="text-[9px] text-blue-600 font-medium">PTO: {dayPto}</div>
                      )}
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
                      if (cell) total += cell.st + cell.ot + cell.dt + cell.pto;
                    }
                  }
                  return total > 0 ? total : '-';
                })()}
              </td>
              <td className="border-b border-border" />
            </tr>
            {/* Weekly summary totals row (per-shift ST/OT/DT + PTO) */}
            {(() => {
              const shiftTotals = new Map<ShiftType, { st: number; ot: number; dt: number }>();
              let weekPto = 0;
              let weekTotal = 0;
              for (const row of section.rows) {
                if (!shiftTotals.has(row.shift)) {
                  shiftTotals.set(row.shift, { st: 0, ot: 0, dt: 0 });
                }
                const st = shiftTotals.get(row.shift)!;
                for (const wd of WEEKDAY_ORDER) {
                  const cell = row.days[wd];
                  if (cell) {
                    st.st += cell.st;
                    st.ot += cell.ot;
                    st.dt += cell.dt;
                    weekPto += cell.pto;
                    weekTotal += cell.st + cell.ot + cell.dt + cell.pto;
                  }
                }
              }

              // Order shifts: 1st, 2nd, 3rd
              const shiftOrder: ShiftType[] = [Shift.FIRST, Shift.SECOND, Shift.THIRD];
              const activeShifts = shiftOrder.filter((s) => {
                const t = shiftTotals.get(s);
                return t && (t.st > 0 || t.ot > 0 || t.dt > 0);
              });

              return (
                <tr className="bg-sidebar/50 font-semibold">
                  <td
                    colSpan={7}
                    className="border-b border-r border-border px-2 py-2 text-right align-top text-text-primary"
                  >
                    WEEKLY TOTALS
                  </td>
                  <td colSpan={7} className="border-b border-border px-3 py-2 text-text-primary">
                    <div className="flex flex-col gap-1">
                      {activeShifts.map((shift) => {
                        const t = shiftTotals.get(shift)!;
                        return (
                          <div key={shift} className="flex items-center gap-4">
                            <span className="w-16 text-text-secondary">{ShiftLabels[shift]}:</span>
                            <span>ST: {t.st}</span>
                            <span>OT: {t.ot}</span>
                            <span>DT: {t.dt}</span>
                          </div>
                        );
                      })}
                      {weekPto > 0 && (
                        <div className="flex items-center gap-4">
                          <span>PTO: {weekPto}</span>
                        </div>
                      )}
                    </div>
                  </td>
                  <td
                    colSpan={15}
                    className="border-b border-border px-3 py-2 text-right align-top text-text-primary"
                  >
                    Total: {weekTotal > 0 ? weekTotal : 0} hrs
                  </td>
                </tr>
              );
            })()}
          </tbody>
        </table>
      </div>
    </div>
  );
}
