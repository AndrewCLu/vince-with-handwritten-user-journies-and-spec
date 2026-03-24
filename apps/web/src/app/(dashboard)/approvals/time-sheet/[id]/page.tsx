'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { getFullName } from '@spectra/shared';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useParams, useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { PageLoading } from '@/components/ui/loading';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TabBar } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/lib/permissions-context';
import type {
  TimeSheetResponse,
  TimeSheetEntryResponse,
  ApiSuccessResponse,
  PtoBalance,
  PtoExceededDetail,
  WeekdayType,
  EmployeeBasicInfo,
  EmployeeSummaryEntry,
  ShiftType,
} from '@spectra/shared';
import {
  Weekday,
  Shift,
  TimeSheetStatus,
  TimeSheetStatusLabels,
  ShiftLabels,
  PERMISSIONS,
  formatTimesheetNumber,
} from '@spectra/shared';

type ApprovalViewMode = 'sheet' | 'per-employee' | 'employee-summary';

interface HomeBaseOption {
  id: string;
  title: string;
}

interface PayClassificationOption {
  id: string;
  title: string;
  homeBaseId: string;
}

interface BenefitsOption {
  id: string;
  title: string;
}

interface ProjectOption {
  id: number;
  jobNumber: string;
  name: string;
}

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

function addDays(d: Date, n: number): Date {
  const date = new Date(d);
  date.setDate(date.getDate() + n);
  return date;
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getStatusBadgeVariant(
  status: string,
): 'default' | 'primary' | 'success' | 'danger' | 'warning' {
  if (status === 'APPROVED_BY_PAYROLL') return 'success';
  if (status === 'APPROVED_BY_SUPERVISOR') return 'primary';
  if (status === 'SUBMITTED') return 'warning';
  if (status === 'REJECTED_BY_PAYROLL' || status === 'KICKED_BACK_TO_AUTHOR') return 'danger';
  return 'default';
}

// Grid row types
interface DayHours {
  entryId?: string;
  st: number;
  ot: number;
  dt: number;
  ptoVacation: number;
  ptoHoliday: number;
  ptoSick: number;
  ptoPersonal: number;
}

type PtoTypeKey = 'ptoVacation' | 'ptoHoliday' | 'ptoSick' | 'ptoPersonal';

const PTO_TYPE_LABELS: Record<PtoTypeKey, string> = {
  ptoVacation: 'PTO Vacation',
  ptoHoliday: 'PTO Holiday',
  ptoSick: 'PTO Sick',
  ptoPersonal: 'PTO Personal',
};

interface GridRow {
  rowId: string;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  projectId: number;
  projectName: string;
  projectJobNumber: string;
  shift: ShiftType;
  days: Record<WeekdayType, DayHours>;
  ptoType: PtoTypeKey | null;
  homeBaseId: string | null;
  payClassificationId: string | null;
  benefitsId: string | null;
  additionalHourlyRate: number | null;
  isNewRow?: boolean;
  newRowId?: number;
}

function emptyDayHours(): DayHours {
  return { st: 0, ot: 0, dt: 0, ptoVacation: 0, ptoHoliday: 0, ptoSick: 0, ptoPersonal: 0 };
}

function rowTotal(row: GridRow): number {
  let total = 0;
  for (const wd of WEEKDAY_ORDER) {
    const d = row.days[wd];
    total += d.st + d.ot + d.dt + d.ptoVacation + d.ptoHoliday + d.ptoSick + d.ptoPersonal;
  }
  return total;
}

function rowTotalByType(row: GridRow): { st: number; ot: number; dt: number } {
  let st = 0,
    ot = 0,
    dt = 0;
  for (const wd of WEEKDAY_ORDER) {
    st += row.days[wd].st;
    ot += row.days[wd].ot;
    dt += row.days[wd].dt;
  }
  return { st, ot, dt };
}

function rowPtoTotal(row: GridRow): number {
  let total = 0;
  for (const wd of WEEKDAY_ORDER) {
    const d = row.days[wd];
    total += d.ptoVacation + d.ptoHoliday + d.ptoSick + d.ptoPersonal;
  }
  return total;
}

// --- Sorting types ---

type SortField =
  | 'employeeFirstName'
  | 'employeeLastName'
  | 'project'
  | 'shift'
  | 'mon'
  | 'tue'
  | 'wed'
  | 'thu'
  | 'fri'
  | 'sat'
  | 'sun'
  | 'total';

type SortDirection = 'asc' | 'desc';

const SORT_FIELD_WEEKDAY: Record<string, WeekdayType> = {
  mon: Weekday.MONDAY,
  tue: Weekday.TUESDAY,
  wed: Weekday.WEDNESDAY,
  thu: Weekday.THURSDAY,
  fri: Weekday.FRIDAY,
  sat: Weekday.SATURDAY,
  sun: Weekday.SUNDAY,
};

function SortableHeader({
  label,
  field,
  sortField,
  sortDirection,
  onSort,
  className,
  colSpan,
  rowSpan,
  children,
}: {
  label: string;
  field: SortField;
  sortField: SortField | null;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
  className?: string;
  colSpan?: number;
  rowSpan?: number;
  children?: React.ReactNode;
}) {
  const isActive = sortField === field;
  return (
    <th
      className={cn('cursor-pointer select-none', className)}
      colSpan={colSpan}
      rowSpan={rowSpan}
      onClick={() => onSort(field)}
      title={`Sort by ${label}`}
    >
      <div className="flex items-center justify-center gap-0.5">
        <span>{children ?? label}</span>
        <span className="text-[10px] leading-none">
          {isActive ? (sortDirection === 'asc' ? ' \u25B2' : ' \u25BC') : ''}
        </span>
      </div>
    </th>
  );
}

function SortableRow({
  id,
  disabled,
  children,
  className,
}: {
  id: string;
  disabled: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={cn('hover:bg-sidebar/20 transition-colors', className)}
    >
      <td className="border-b border-border px-0.5 py-1 text-center w-8">
        <span
          {...attributes}
          {...listeners}
          className={cn(
            'inline-flex items-center justify-center cursor-grab text-text-secondary',
            disabled && 'cursor-not-allowed opacity-30',
          )}
          title={disabled ? 'Clear sort to enable drag' : 'Drag to reorder'}
        >
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="5" cy="3" r="1.2" />
            <circle cx="11" cy="3" r="1.2" />
            <circle cx="5" cy="8" r="1.2" />
            <circle cx="11" cy="8" r="1.2" />
            <circle cx="5" cy="13" r="1.2" />
            <circle cx="11" cy="13" r="1.2" />
          </svg>
        </span>
      </td>
      {children}
    </tr>
  );
}

function HoursInput({
  value,
  onChange,
  className,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="number"
      min={0}
      step={0.25}
      value={value || ''}
      placeholder="0"
      disabled={disabled}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        onChange(isNaN(parsed) ? 0 : Math.max(0, parsed));
      }}
      className={cn(
        'w-12 rounded border border-border bg-white px-1 py-0.5 text-center text-xs text-text-primary',
        'focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary',
        '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
        disabled && 'bg-sidebar cursor-not-allowed',
        className,
      )}
    />
  );
}

// Build grid rows from time sheet entries.
// PTO entries (projectId=null) are split into separate rows per PTO type.
function buildGridRows(entries: TimeSheetEntryResponse[]): GridRow[] {
  const rowMap = new Map<string, GridRow>();

  function getOrCreateRow(
    key: string,
    entry: TimeSheetEntryResponse,
    ptoType: PtoTypeKey | null,
  ): GridRow {
    let row = rowMap.get(key);
    if (!row) {
      const days = {} as Record<WeekdayType, DayHours>;
      for (const wd of WEEKDAY_ORDER) {
        days[wd] = emptyDayHours();
      }
      row = {
        rowId: key,
        employeeId: entry.employeeId,
        employeeName: entry.employeeName,
        employeeFirstName: entry.employeeFirstName,
        employeeLastName: entry.employeeLastName,
        projectId: entry.projectId ?? 0,
        projectName: ptoType ? PTO_TYPE_LABELS[ptoType] : (entry.projectName ?? 'Unknown'),
        projectJobNumber: entry.projectJobNumber ?? '',
        shift: (entry.shift as ShiftType) ?? Shift.FIRST,
        days,
        ptoType,
        homeBaseId: entry.homeBaseId ?? null,
        payClassificationId: entry.payClassificationId ?? null,
        benefitsId: entry.benefitsId ?? null,
        additionalHourlyRate: entry.additionalHourlyRate ?? null,
      };
      rowMap.set(key, row);
    }
    return row;
  }

  for (const entry of entries) {
    const wd = entry.weekday as WeekdayType;
    const isPtoEntry = !entry.projectId;

    if (isPtoEntry) {
      // Split PTO entries into separate rows per PTO type
      const ptoTypes: { type: PtoTypeKey; hours: number }[] = [
        { type: 'ptoVacation', hours: entry.ptoVacationHours },
        { type: 'ptoHoliday', hours: entry.ptoHolidayHours },
        { type: 'ptoSick', hours: entry.ptoSickHours },
        { type: 'ptoPersonal', hours: entry.ptoPersonalHours },
      ];
      for (const { type, hours } of ptoTypes) {
        if (hours > 0) {
          const key = `${entry.employeeId}-PTO_${type}`;
          const row = getOrCreateRow(key, entry, type);
          // Store the PTO hours in the specific PTO field, and keep entryId reference
          row.days[wd] = {
            ...row.days[wd],
            entryId: entry.id,
            [type]: hours,
          };
        }
      }
    } else {
      // Regular project row
      const key = `${entry.employeeId}-${entry.projectId}`;
      const row = getOrCreateRow(key, entry, null);
      row.days[wd] = {
        entryId: entry.id,
        st: entry.standardTimeHours,
        ot: entry.overtimeHours,
        dt: entry.doubleTimeHours,
        ptoVacation: entry.ptoVacationHours,
        ptoHoliday: entry.ptoHolidayHours,
        ptoSick: entry.ptoSickHours,
        ptoPersonal: entry.ptoPersonalHours,
      };
    }
  }

  return Array.from(rowMap.values());
}

export default function TimeSheetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { addToast } = useToast();
  const sheetId = params.id;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sheet, setSheet] = useState<TimeSheetResponse | null>(null);
  const [rows, setRows] = useState<GridRow[]>([]);
  const [homeBases, setHomeBases] = useState<HomeBaseOption[]>([]);
  const [payClassifications, setPayClassifications] = useState<PayClassificationOption[]>([]);
  const [benefitsList, setBenefitsList] = useState<BenefitsOption[]>([]);
  const [employeesList, setEmployeesList] = useState<EmployeeBasicInfo[]>([]);
  const [projectsList, setProjectsList] = useState<ProjectOption[]>([]);
  const [newRowCounter, setNewRowCounter] = useState(0);
  const {
    hasPermission: ctxHasPermission,
    hasAnyPermission: ctxHasAnyPermission,
    isWorkspaceOwner,
    isSupervisor: ctxIsSupervisor,
    employeeId: currentUserEmployeeId,
  } = usePermissions();
  const isPayroll =
    isWorkspaceOwner ||
    ctxHasAnyPermission([PERMISSIONS.PAYROLL_VIEW, PERMISSIONS.PAYROLL_PROCESS]);
  const isSupervisor =
    !isPayroll && (ctxIsSupervisor || ctxHasPermission(PERMISSIONS.PROJECTS_CREATE_EDIT));
  const canViewBenefits =
    isWorkspaceOwner ||
    ctxHasAnyPermission([PERMISSIONS.PROJECTS_CREATE_EDIT, PERMISSIONS.PAYROLL_VIEW]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ApprovalViewMode>('sheet');
  const [ptoBal, setPtoBal] = useState<Record<string, PtoBalance>>({});
  const [ptoExceededDetails, setPtoExceededDetails] = useState<PtoExceededDetail[]>([]);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [summaryScope, setSummaryScope] = useState<'this-sheet' | 'all-sheets'>('this-sheet');
  const [allSheetsSummary, setAllSheetsSummary] = useState<EmployeeSummaryEntry[]>([]);
  const [loadingAllSheets, setLoadingAllSheets] = useState(false);

  // Employee summary computed from current timesheet rows
  const summaryData = useMemo<EmployeeSummaryEntry[]>(() => {
    const empMap = new Map<
      number,
      {
        name: string;
        firstName: string;
        lastName: string;
        st: number;
        ot: number;
        dt: number;
        pto: number;
        shiftMap: Map<string, { st: number; ot: number; dt: number }>;
      }
    >();
    for (const row of rows) {
      let emp = empMap.get(row.employeeId);
      if (!emp) {
        emp = {
          name: row.employeeName,
          firstName: row.employeeFirstName,
          lastName: row.employeeLastName,
          st: 0,
          ot: 0,
          dt: 0,
          pto: 0,
          shiftMap: new Map(),
        };
        empMap.set(row.employeeId, emp);
      }
      const totals = rowTotalByType(row);
      const ptoTotal = rowPtoTotal(row);
      emp.st += totals.st;
      emp.ot += totals.ot;
      emp.dt += totals.dt;
      emp.pto += ptoTotal;
      if (!row.ptoType) {
        let shiftEntry = emp.shiftMap.get(row.shift);
        if (!shiftEntry) {
          shiftEntry = { st: 0, ot: 0, dt: 0 };
          emp.shiftMap.set(row.shift, shiftEntry);
        }
        shiftEntry.st += totals.st;
        shiftEntry.ot += totals.ot;
        shiftEntry.dt += totals.dt;
      }
    }
    return Array.from(empMap.entries()).map(([employeeId, emp]) => ({
      employeeId,
      employeeName: emp.name,
      employeeFirstName: emp.firstName,
      employeeLastName: emp.lastName,
      totalStHours: emp.st,
      totalOtHours: emp.ot,
      totalDtHours: emp.dt,
      totalPtoHours: emp.pto,
      totalHours: emp.st + emp.ot + emp.dt + emp.pto,
      shiftBreakdown: Array.from(emp.shiftMap.entries()).map(([shift, s]) => ({
        shift: shift as ShiftType,
        stHours: s.st,
        otHours: s.ot,
        dtHours: s.dt,
      })),
    }));
  }, [rows]);

  // Sorting state
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const fetchSheet = useCallback(async () => {
    try {
      const [sheetRes, hbRes, pcRes, bRes, empRes, projRes] = await Promise.all([
        apiGet<ApiSuccessResponse<TimeSheetResponse>>(`/api/time-sheets/${sheetId}`),
        apiGet<ApiSuccessResponse<HomeBaseOption[]>>('/api/admin/home-bases').catch(() => ({
          data: [] as HomeBaseOption[],
        })),
        apiGet<ApiSuccessResponse<PayClassificationOption[]>>(
          '/api/admin/pay-classifications',
        ).catch(() => ({ data: [] as PayClassificationOption[] })),
        apiGet<ApiSuccessResponse<BenefitsOption[]>>('/api/admin/benefits').catch(() => ({
          data: [] as BenefitsOption[],
        })),
        apiGet<ApiSuccessResponse<EmployeeBasicInfo[]>>('/api/employees/basic-info').catch(() => ({
          data: [] as EmployeeBasicInfo[],
        })),
        apiGet<ApiSuccessResponse<ProjectOption[]>>('/api/projects').catch(() => ({
          data: [] as ProjectOption[],
        })),
      ]);
      setSheet(sheetRes.data);
      setRows(buildGridRows(sheetRes.data.entries));
      setPtoExceededDetails(sheetRes.data.ptoExceededDetails ?? []);
      setHomeBases(hbRes.data);
      setPayClassifications(pcRes.data);
      setBenefitsList(bRes.data);
      setEmployeesList(empRes.data);
      setProjectsList(projRes.data);
    } catch {
      // Error state - sheet not found
    } finally {
      setLoading(false);
    }
  }, [sheetId]);

  useEffect(() => {
    fetchSheet();
  }, [fetchSheet]);

  // Fetch all-sheets employee summary when scope changes to 'all-sheets'
  useEffect(() => {
    if (summaryScope !== 'all-sheets' || !sheet) return;
    const weekStart = sheet.weekStartDate.slice(0, 10);
    setLoadingAllSheets(true);
    apiGet<ApiSuccessResponse<EmployeeSummaryEntry[]>>(
      `/api/time-sheets/employee-summary?weekStart=${weekStart}`,
    )
      .then((res) => setAllSheetsSummary(res.data))
      .catch(() => addToast('error', 'Failed to load cross-sheet summary'))
      .finally(() => setLoadingAllSheets(false));
  }, [summaryScope, sheet, addToast]);

  // Fetch PTO balances for employees in the timesheet
  useEffect(() => {
    for (const row of rows) {
      const empKey = String(row.employeeId);
      if (empKey && !ptoBal[empKey]) {
        apiGet<ApiSuccessResponse<PtoBalance>>(`/api/employees/${empKey}/pto-balance`)
          .then((res) => setPtoBal((prev) => ({ ...prev, [empKey]: res.data })))
          .catch(() => {});
      }
    }
  }, [rows, ptoBal]);

  function getRowKey(r: GridRow): string {
    return r.isNewRow ? `new-${r.newRowId}` : r.rowId;
  }

  function updateDayHours(rowKey: string, wd: WeekdayType, field: keyof DayHours, value: number) {
    setRows((prev) =>
      prev.map((r) => {
        if (getRowKey(r) !== rowKey) return r;
        return {
          ...r,
          days: {
            ...r.days,
            [wd]: { ...r.days[wd], [field]: value },
          },
        };
      }),
    );
  }

  // Build project/PTO options for the project select dropdown
  const projectPtoOptions = useMemo(() => {
    const ptoOptions: { value: string; label: string }[] = [
      { value: 'PTO_ptoVacation', label: 'PTO Vacation' },
      { value: 'PTO_ptoHoliday', label: 'PTO Holiday' },
      { value: 'PTO_ptoSick', label: 'PTO Sick' },
      { value: 'PTO_ptoPersonal', label: 'PTO Personal' },
    ];
    const projOptions = projectsList.map((p) => ({
      value: String(p.id),
      label: `${p.jobNumber} - ${p.name}`,
    }));
    return [...ptoOptions, ...projOptions];
  }, [projectsList]);

  // Get the current value for the project/PTO select
  function getProjectSelectValue(row: GridRow): string {
    if (row.ptoType) return `PTO_${row.ptoType}`;
    return row.projectId ? String(row.projectId) : '';
  }

  function updateRowField(rowKey: string, field: string, value: string | number | null) {
    setRows((prev) =>
      prev.map((r) => {
        if (getRowKey(r) !== rowKey) return r;
        if (field === 'employeeId') {
          const numVal = typeof value === 'number' ? value : value ? parseInt(value, 10) : 0;
          const emp = employeesList.find((e) => e.id === numVal);
          return {
            ...r,
            employeeId: numVal,
            employeeName: emp ? getFullName(emp) : '',
            employeeFirstName: emp ? emp.name : '',
            employeeLastName: emp?.lastName ?? '',
          };
        }
        if (field === 'projectId') {
          const strVal = typeof value === 'string' ? value : value ? String(value) : '';
          // Check if selecting a PTO type
          if (strVal.startsWith('PTO_')) {
            const ptoKey = strVal.replace('PTO_', '') as PtoTypeKey;
            return {
              ...r,
              projectId: 0,
              projectName: PTO_TYPE_LABELS[ptoKey],
              projectJobNumber: '',
              ptoType: ptoKey,
              // Clear ST/OT/DT when switching to PTO - keep PTO hours
              days: Object.fromEntries(
                WEEKDAY_ORDER.map((wd) => [
                  wd,
                  {
                    ...r.days[wd],
                    st: 0,
                    ot: 0,
                    dt: 0,
                  },
                ]),
              ) as Record<WeekdayType, DayHours>,
            };
          }
          // Regular project selection
          const numVal = strVal ? parseInt(strVal, 10) : 0;
          const proj = projectsList.find((p) => p.id === numVal);
          return {
            ...r,
            projectId: numVal,
            projectName: proj ? proj.name : '',
            projectJobNumber: proj ? proj.jobNumber : '',
            ptoType: null,
          };
        }
        if (field === 'homeBaseId') {
          return { ...r, homeBaseId: value as string | null, payClassificationId: null };
        }
        return { ...r, [field]: value };
      }),
    );
  }

  function addNewRow() {
    const days = {} as Record<WeekdayType, DayHours>;
    for (const wd of WEEKDAY_ORDER) {
      days[wd] = emptyDayHours();
    }
    const nextId = newRowCounter + 1;
    setNewRowCounter(nextId);
    setRows((prev) => [
      ...prev,
      {
        rowId: `new-${nextId}`,
        employeeId: 0,
        employeeName: '',
        employeeFirstName: '',
        employeeLastName: '',
        projectId: 0,
        projectName: '',
        projectJobNumber: '',
        shift: Shift.FIRST,
        days,
        ptoType: null,
        homeBaseId: null,
        payClassificationId: null,
        benefitsId: null,
        additionalHourlyRate: null,
        isNewRow: true,
        newRowId: nextId,
      },
    ]);
  }

  function removeNewRow(rowKey: string) {
    setRows((prev) => prev.filter((r) => getRowKey(r) !== rowKey));
  }

  function buildSaveEntries() {
    const entries: Array<{
      id?: string;
      projectId: number | null;
      employeeId: number;
      date: string;
      weekday: WeekdayType;
      standardTimeHours: number;
      overtimeHours: number;
      doubleTimeHours: number;
      ptoVacationHours: number;
      ptoHolidayHours: number;
      ptoSickHours: number;
      ptoPersonalHours: number;
      shift: ShiftType;
      homeBaseId?: string | null;
      payClassificationId?: string | null;
      benefitsId?: string | null;
      additionalHourlyRate?: number | null;
    }> = [];

    if (!sheet) return { entries, deletedEntryIds: [] };

    const weekMonday = new Date(sheet.weekStartDate.slice(0, 10) + 'T12:00:00');
    const deletedEntryIds: string[] = [];

    // Separate PTO rows from regular rows
    const regularRows = rows.filter((r) => !r.ptoType);
    const ptoRows = rows.filter((r) => r.ptoType);

    // Process regular project rows
    for (const row of regularRows) {
      if (row.isNewRow && row.employeeId === 0) continue;

      for (let dayIdx = 0; dayIdx < WEEKDAY_ORDER.length; dayIdx++) {
        const wd = WEEKDAY_ORDER[dayIdx];
        const dh = row.days[wd];
        const total =
          dh.st + dh.ot + dh.dt + dh.ptoVacation + dh.ptoHoliday + dh.ptoSick + dh.ptoPersonal;

        if (total <= 0) {
          if (dh.entryId) deletedEntryIds.push(dh.entryId);
          continue;
        }

        entries.push({
          id: row.isNewRow ? undefined : dh.entryId,
          projectId: row.projectId || null,
          employeeId: row.employeeId,
          date: formatDateYMD(addDays(weekMonday, dayIdx)),
          weekday: wd,
          standardTimeHours: dh.st,
          overtimeHours: dh.ot,
          doubleTimeHours: dh.dt,
          ptoVacationHours: dh.ptoVacation,
          ptoHolidayHours: dh.ptoHoliday,
          ptoSickHours: dh.ptoSick,
          ptoPersonalHours: dh.ptoPersonal,
          shift: row.shift,
          homeBaseId: row.homeBaseId,
          payClassificationId: row.payClassificationId,
          benefitsId: row.benefitsId,
          additionalHourlyRate: row.additionalHourlyRate,
        });
      }
    }

    // Merge PTO rows back: group by employee+weekday into single entries
    const ptoMerged = new Map<
      string,
      {
        entryId?: string;
        employeeId: number;
        dayIdx: number;
        wd: WeekdayType;
        ptoVacation: number;
        ptoHoliday: number;
        ptoSick: number;
        ptoPersonal: number;
        shift: ShiftType;
        homeBaseId: string | null;
        payClassificationId: string | null;
        benefitsId: string | null;
        additionalHourlyRate: number | null;
      }
    >();

    for (const row of ptoRows) {
      if (row.isNewRow && row.employeeId === 0) continue;
      for (let dayIdx = 0; dayIdx < WEEKDAY_ORDER.length; dayIdx++) {
        const wd = WEEKDAY_ORDER[dayIdx];
        const dh = row.days[wd];
        const ptoHours = row.ptoType ? dh[row.ptoType] : 0;
        if (ptoHours <= 0 && !dh.entryId) continue;

        const mergeKey = `${row.employeeId}-${wd}`;
        let merged = ptoMerged.get(mergeKey);
        if (!merged) {
          merged = {
            employeeId: row.employeeId,
            dayIdx,
            wd,
            ptoVacation: 0,
            ptoHoliday: 0,
            ptoSick: 0,
            ptoPersonal: 0,
            shift: row.shift,
            homeBaseId: row.homeBaseId,
            payClassificationId: row.payClassificationId,
            benefitsId: row.benefitsId,
            additionalHourlyRate: row.additionalHourlyRate,
          };
          ptoMerged.set(mergeKey, merged);
        }
        if (dh.entryId && !merged.entryId) merged.entryId = dh.entryId;
        if (row.ptoType) merged[row.ptoType] = ptoHours;
      }
    }

    // Collect all PTO entryIds for deletion tracking
    const ptoEntryIds = new Set<string>();
    for (const row of ptoRows) {
      for (const wd of WEEKDAY_ORDER) {
        if (row.days[wd].entryId) ptoEntryIds.add(row.days[wd].entryId!);
      }
    }

    for (const merged of ptoMerged.values()) {
      const total = merged.ptoVacation + merged.ptoHoliday + merged.ptoSick + merged.ptoPersonal;
      if (total <= 0) {
        if (merged.entryId) deletedEntryIds.push(merged.entryId);
        continue;
      }
      entries.push({
        id: merged.entryId,
        projectId: null,
        employeeId: merged.employeeId,
        date: formatDateYMD(addDays(weekMonday, merged.dayIdx)),
        weekday: merged.wd,
        standardTimeHours: 0,
        overtimeHours: 0,
        doubleTimeHours: 0,
        ptoVacationHours: merged.ptoVacation,
        ptoHolidayHours: merged.ptoHoliday,
        ptoSickHours: merged.ptoSick,
        ptoPersonalHours: merged.ptoPersonal,
        shift: merged.shift,
        homeBaseId: merged.homeBaseId,
        payClassificationId: merged.payClassificationId,
        benefitsId: merged.benefitsId,
        additionalHourlyRate: merged.additionalHourlyRate,
      });
    }

    // Delete PTO entries that are no longer referenced
    for (const entryId of ptoEntryIds) {
      if (!entries.some((e) => e.id === entryId) && !deletedEntryIds.includes(entryId)) {
        deletedEntryIds.push(entryId);
      }
    }

    return { entries, deletedEntryIds };
  }

  const [exportingPdf, setExportingPdf] = useState(false);

  async function handleExportPdf() {
    if (!sheet) return;
    setExportingPdf(true);
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/time-sheets/${sheetId}/pdf`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        throw new Error(errorBody || `Server returned ${response.status}`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const weekStart = new Date(sheet.weekStartDate).toISOString().split('T')[0];
      a.download = `Timesheet-${weekStart}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (error) {
      addToast('error', 'Failed to export PDF');
      console.error('PDF export failed:', error);
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleSaveAndApprove() {
    if (!sheet) return;
    setSubmitting(true);
    try {
      const { entries, deletedEntryIds } = buildSaveEntries();
      await apiPut(`/api/time-sheets/${sheetId}`, {
        entries,
        deletedEntryIds: deletedEntryIds.length > 0 ? deletedEntryIds : undefined,
      });
      await apiPost(`/api/time-sheets/${sheetId}/approve`);
      router.push('/approvals');
    } catch {
      addToast('error', 'Failed to approve time sheet');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReject() {
    setSubmitting(true);
    try {
      await apiPost(`/api/time-sheets/${sheetId}/reopen`, {
        note: rejectNote || undefined,
      });
      setShowRejectDialog(false);
      addToast('success', 'Time sheet sent back successfully');
      router.push('/approvals');
    } catch {
      addToast('error', 'Failed to reject time sheet');
    } finally {
      setSubmitting(false);
    }
  }

  const uniqueEmployees = React.useMemo(() => {
    const empMap = new Map<number, string>();
    for (const row of rows) {
      if (!empMap.has(row.employeeId)) {
        empMap.set(row.employeeId, row.employeeName);
      }
    }
    return Array.from(empMap.entries()).map(([id, name]) => ({ id, name }));
  }, [rows]);

  // Payroll per-employee view logic
  const showPayrollView =
    isPayroll &&
    sheet !== null &&
    (sheet.status === TimeSheetStatus.APPROVED_BY_SUPERVISOR ||
      sheet.status === TimeSheetStatus.APPROVED_BY_PAYROLL);

  // Show three-tab view toggle for supervisors/PMs and also for Admin/Payroll users
  const showSupervisorViewToggle = isSupervisor || isPayroll;
  const showSupervisorPerEmployee = showSupervisorViewToggle && viewMode === 'per-employee';

  // Auto-select first employee when entering payroll view or PM per-employee view
  React.useEffect(() => {
    if (showPayrollView && selectedEmployeeId === null && uniqueEmployees.length > 0) {
      setSelectedEmployeeId(uniqueEmployees[0].id);
    }
  }, [showPayrollView, selectedEmployeeId, uniqueEmployees]);

  React.useEffect(() => {
    if (showSupervisorPerEmployee && selectedEmployeeId === null && uniqueEmployees.length > 0) {
      setSelectedEmployeeId(uniqueEmployees[0].id);
    }
  }, [showSupervisorPerEmployee, selectedEmployeeId, uniqueEmployees]);

  // Filter rows to selected employee when in per-employee view mode
  const isPerEmployeeFiltered =
    (showSupervisorPerEmployee || (showPayrollView && viewMode === 'per-employee')) &&
    selectedEmployeeId !== null;
  const preFilteredRows = isPerEmployeeFiltered
    ? rows.filter((r) => r.employeeId === selectedEmployeeId)
    : rows;

  const filteredRows = useMemo(() => {
    if (!sortField) return preFilteredRows;
    const sorted = [...preFilteredRows].sort((a, b) => {
      let aVal: string | number = '';
      let bVal: string | number = '';
      if (sortField === 'employeeFirstName') {
        aVal = a.employeeFirstName;
        bVal = b.employeeFirstName;
      } else if (sortField === 'employeeLastName') {
        aVal = a.employeeLastName;
        bVal = b.employeeLastName;
      } else if (sortField === 'project') {
        aVal = `${a.projectJobNumber} ${a.projectName}`;
        bVal = `${b.projectJobNumber} ${b.projectName}`;
      } else if (sortField === 'shift') {
        aVal = a.shift;
        bVal = b.shift;
      } else if (sortField === 'total') {
        aVal = rowTotal(a);
        bVal = rowTotal(b);
      } else if (SORT_FIELD_WEEKDAY[sortField]) {
        const wd = SORT_FIELD_WEEKDAY[sortField];
        const ad = a.days[wd];
        const bd = b.days[wd];
        aVal = ad.st + ad.ot + ad.dt + ad.ptoVacation + ad.ptoHoliday + ad.ptoSick + ad.ptoPersonal;
        bVal = bd.st + bd.ot + bd.dt + bd.ptoVacation + bd.ptoHoliday + bd.ptoSick + bd.ptoPersonal;
      }
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return aVal.localeCompare(bVal);
      }
      return (aVal as number) - (bVal as number);
    });
    return sortDirection === 'desc' ? sorted.reverse() : sorted;
  }, [preFilteredRows, sortField, sortDirection]);

  if (loading) return <PageLoading />;

  if (!sheet) {
    return (
      <div>
        <div className="mb-6">
          <a href="/approvals" className="text-sm text-primary hover:underline">
            &larr; Back to Approvals
          </a>
        </div>
        <Card className="text-center">
          <p className="text-text-secondary">Time sheet not found.</p>
        </Card>
      </div>
    );
  }

  const weekMonday = new Date(sheet.weekStartDate.slice(0, 10) + 'T12:00:00');
  const weekSunday = addDays(weekMonday, 6);
  const weekRange = `Week Ending ${weekSunday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const totalHours = rows.reduce((sum, r) => sum + rowTotal(r), 0);
  const isRejectedByPayroll = sheet.status === TimeSheetStatus.REJECTED_BY_PAYROLL;
  const isReadOnly =
    sheet.status === TimeSheetStatus.APPROVED_BY_PAYROLL || (isRejectedByPayroll && !isSupervisor);
  const canAddRows =
    !isReadOnly && (isPayroll || isSupervisor || canViewBenefits) && viewMode === 'sheet';

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortField(null);
        setSortDirection('asc');
      }
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    if (sortField) {
      setSortField(null);
      setSortDirection('asc');
    }
    setRows((prev) => {
      const oldIndex = prev.findIndex((r) => r.rowId === active.id);
      const newIndex = prev.findIndex((r) => r.rowId === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  // Check if any row in the current view has PTO hours
  const hasPtoHours = filteredRows.some((r) => r.ptoType !== null);

  const approvedEmployeeIds = new Set(sheet.payrollApprovedEmployeeIds ?? []);

  async function handleApproveEmployee() {
    if (!sheet || selectedEmployeeId === null) return;
    setSubmitting(true);
    try {
      const { entries, deletedEntryIds } = buildSaveEntries();
      // Save entries for this employee first
      const employeeEntries = entries.filter((e) => e.employeeId === selectedEmployeeId);
      const employeeDeletedIds = deletedEntryIds.filter((id) => {
        const entry = sheet.entries.find((e) => e.id === id);
        return entry && entry.employeeId === selectedEmployeeId;
      });
      if (employeeEntries.length > 0 || employeeDeletedIds.length > 0) {
        await apiPut(`/api/time-sheets/${sheetId}`, {
          entries: employeeEntries,
          deletedEntryIds: employeeDeletedIds.length > 0 ? employeeDeletedIds : undefined,
        });
      }
      await apiPost(`/api/time-sheets/${sheetId}/approve-employee`, {
        employeeId: selectedEmployeeId,
      });
      // Refresh data
      await fetchSheet();
      // Move to next unapproved employee
      const updatedApproved = new Set([...approvedEmployeeIds, selectedEmployeeId]);
      const nextEmployee = uniqueEmployees.find((e) => !updatedApproved.has(e.id));
      if (nextEmployee) {
        setSelectedEmployeeId(nextEmployee.id);
      }
    } catch {
      addToast('error', 'Failed to approve employee');
    } finally {
      setSubmitting(false);
    }
  }

  // Compute per-employee totals
  function computeEmployeeTotals(employeeRows: GridRow[]) {
    let totalSt = 0,
      totalOt = 0,
      totalDt = 0;
    for (const row of employeeRows) {
      for (const wd of WEEKDAY_ORDER) {
        totalSt += row.days[wd].st;
        totalOt += row.days[wd].ot;
        totalDt += row.days[wd].dt;
      }
    }
    return { totalSt, totalOt, totalDt };
  }

  return (
    <div>
      {/* Back link */}
      <div className="mb-4">
        <a href="/approvals" className="text-sm text-primary hover:underline">
          &larr; Back to Approvals
        </a>
      </div>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            {sheet.timesheetNumber != null && (
              <span className="text-text-secondary mr-2">
                {formatTimesheetNumber(sheet.timesheetNumber)}
              </span>
            )}
            Time Sheet — {weekRange}
          </h1>
          <div className="mt-2 flex items-center gap-3">
            <Badge variant={getStatusBadgeVariant(sheet.status)}>
              {TimeSheetStatusLabels[sheet.status]}
            </Badge>
            <span className="text-sm text-text-secondary">{totalHours} total hours</span>
            {sheet.submittedAt && (
              <span className="text-sm text-text-secondary">
                Submitted{' '}
                {new Date(sheet.submittedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-3">
          <Button variant="outline" onClick={handleExportPdf} loading={exportingPdf}>
            Export PDF
          </Button>

          {!isReadOnly && !showPayrollView && (
            <>
              {!showSupervisorViewToggle && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setViewMode(viewMode === 'employee-summary' ? 'sheet' : 'employee-summary');
                  }}
                >
                  {viewMode === 'employee-summary'
                    ? 'Switch to Timesheet View'
                    : 'Switch to Per-Employee View'}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setRejectNote('');
                  setShowRejectDialog(true);
                }}
                disabled={submitting}
              >
                {isRejectedByPayroll ? 'Kick Back to Author' : 'Reject'}
              </Button>
              <Button onClick={handleSaveAndApprove} loading={submitting} disabled={submitting}>
                Save & Approve
              </Button>
            </>
          )}

          {showPayrollView && !isReadOnly && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setRejectNote('');
                  setShowRejectDialog(true);
                }}
                disabled={submitting}
              >
                Send Back
              </Button>
            </>
          )}
        </div>
      </div>

      {/* PM/Supervisor view toggle */}
      {showSupervisorViewToggle && (
        <div className="mb-4">
          <TabBar
            tabs={[
              { id: 'sheet', label: 'Sheet View' },
              { id: 'per-employee', label: 'Per Employee' },
              { id: 'employee-summary', label: 'Employee Summary' },
            ]}
            activeTab={viewMode}
            onTabChange={(id) => {
              setViewMode(id as ApprovalViewMode);
              if (id === 'per-employee' && uniqueEmployees.length > 0) {
                setSelectedEmployeeId(uniqueEmployees[0].id);
              }
            }}
          />
        </div>
      )}

      {/* PM per-employee tabs (non-payroll users, or payroll users when sheet is not in payroll status) */}
      {showSupervisorPerEmployee && !showPayrollView && uniqueEmployees.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {uniqueEmployees.map((emp) => {
            const isSelected = selectedEmployeeId === emp.id;
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => setSelectedEmployeeId(emp.id)}
                className={cn(
                  'rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  isSelected
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-text-primary hover:bg-sidebar',
                )}
              >
                {emp.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Payroll employee tabs (with approval checkmarks) - only in per-employee mode */}
      {showPayrollView && viewMode === 'per-employee' && uniqueEmployees.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {uniqueEmployees.map((emp) => {
            const isApproved = approvedEmployeeIds.has(emp.id);
            const isSelected = selectedEmployeeId === emp.id;
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => setSelectedEmployeeId(emp.id)}
                className={cn(
                  'rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  isSelected
                    ? 'border-primary bg-primary text-white'
                    : isApproved
                      ? 'border-green-300 bg-green-50 text-green-700'
                      : 'border-border bg-white text-text-primary hover:bg-sidebar',
                )}
              >
                {emp.name}
                {isApproved && ' ✓'}
              </button>
            );
          })}
        </div>
      )}

      {/* Employee Summary View */}
      {viewMode === 'employee-summary' && (
        <div>
          <div className="mb-4">
            <TabBar
              tabs={[
                { id: 'this-sheet', label: 'This Sheet' },
                { id: 'all-sheets', label: 'All Sheets' },
              ]}
              activeTab={summaryScope}
              onTabChange={(id) => setSummaryScope(id as 'this-sheet' | 'all-sheets')}
            />
          </div>
          {(() => {
            const displayData = summaryScope === 'all-sheets' ? allSheetsSummary : summaryData;
            if (loadingAllSheets && summaryScope === 'all-sheets') {
              return (
                <Card className="text-center">
                  <p className="text-text-secondary text-sm">Loading...</p>
                </Card>
              );
            }
            if (displayData.length === 0) {
              return (
                <Card className="text-center">
                  <p className="text-text-secondary text-sm">No time entries for this week</p>
                </Card>
              );
            }
            return (
              <Card padding="none" className="overflow-x-auto">
                <table className="w-full min-w-[800px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-sidebar">
                      <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                        First Name
                      </th>
                      <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                        Last Name
                      </th>
                      <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                        ST Hours
                      </th>
                      <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                        OT Hours
                      </th>
                      <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                        DT Hours
                      </th>
                      <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                        PTO Hours
                      </th>
                      <th className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                        Total Hours
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayData.map((entry) => {
                      const hasMultipleShifts = entry.shiftBreakdown.length > 1;
                      return (
                        <React.Fragment key={entry.employeeId}>
                          <tr className="hover:bg-sidebar/30 transition-colors">
                            <td className="border-b border-border px-4 py-3 text-text-primary font-medium">
                              {entry.employeeFirstName}
                            </td>
                            <td className="border-b border-border px-4 py-3 text-text-primary font-medium">
                              {entry.employeeLastName}
                            </td>
                            <td className="border-b border-border px-4 py-3 text-right text-text-primary">
                              {entry.totalStHours}
                            </td>
                            <td className="border-b border-border px-4 py-3 text-right text-text-primary">
                              {entry.totalOtHours}
                            </td>
                            <td className="border-b border-border px-4 py-3 text-right text-text-primary">
                              {entry.totalDtHours}
                            </td>
                            <td className="border-b border-border px-4 py-3 text-right text-text-primary">
                              {entry.totalPtoHours}
                            </td>
                            <td className="border-b border-border px-4 py-3 text-right font-semibold text-text-primary">
                              {entry.totalHours}
                            </td>
                          </tr>
                          {hasMultipleShifts &&
                            entry.shiftBreakdown.map((shift) => (
                              <tr
                                key={`${entry.employeeId}-${shift.shift}`}
                                className="bg-sidebar/20"
                              >
                                <td
                                  colSpan={2}
                                  className="border-b border-border px-4 py-2 pl-8 text-text-secondary text-xs"
                                >
                                  {ShiftLabels[shift.shift as ShiftType]}
                                </td>
                                <td className="border-b border-border px-4 py-2 text-right text-text-secondary text-xs">
                                  {shift.stHours}
                                </td>
                                <td className="border-b border-border px-4 py-2 text-right text-text-secondary text-xs">
                                  {shift.otHours}
                                </td>
                                <td className="border-b border-border px-4 py-2 text-right text-text-secondary text-xs">
                                  {shift.dtHours}
                                </td>
                                <td className="border-b border-border px-4 py-2 text-right text-text-secondary text-xs">
                                  —
                                </td>
                                <td className="border-b border-border px-4 py-2 text-right text-text-secondary text-xs">
                                  {shift.stHours + shift.otHours + shift.dtHours}
                                </td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            );
          })()}
        </div>
      )}

      {/* Kickback Note Warning Banner */}
      {viewMode !== 'employee-summary' && sheet.kickbackNote && (
        <Card padding="md" className="mb-4 border-amber-300 bg-amber-50">
          <p className="text-sm font-semibold text-amber-800 mb-1">Sent Back</p>
          <p className="text-sm text-amber-700">{sheet.kickbackNote}</p>
        </Card>
      )}

      {/* PTO Exceeded Warning Banner */}
      {viewMode !== 'employee-summary' && ptoExceededDetails.length > 0 && (
        <Card padding="md" className="mb-4 border-red-300 bg-red-50">
          <p className="text-sm font-semibold text-red-800 mb-2">PTO EXCEEDED, PLEASE CORRECT</p>
          <div className="space-y-1">
            {ptoExceededDetails.map((detail, idx) => (
              <p
                key={`${detail.employeeId}-${detail.ptoType}-${idx}`}
                className="text-sm text-red-700"
              >
                <span className="font-medium">{detail.employeeName}</span> &mdash;{' '}
                {detail.ptoType.charAt(0).toUpperCase() + detail.ptoType.slice(1)} PTO exceeded by{' '}
                <span className="font-bold">{detail.exceeded}h</span>
                {detail.allocated != null &&
                  ` (Allocated: ${detail.allocated}h, Used: ${detail.used}h)`}
              </p>
            ))}
          </div>
        </Card>
      )}

      {/* Entries grid */}
      {viewMode !== 'employee-summary' && (
        <>
          <Card padding="none" className="overflow-x-auto">
            <table className="w-full min-w-[1550px] border-collapse text-xs">
              <thead>
                <tr className="bg-sidebar">
                  <th className="border-b border-border px-1 py-2 w-8" />
                  <SortableHeader
                    label="First Name"
                    field="employeeFirstName"
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-24"
                  />
                  <SortableHeader
                    label="Last Name"
                    field="employeeLastName"
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-24"
                  />
                  <SortableHeader
                    label="Project"
                    field="project"
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-44"
                  />
                  {canViewBenefits && (
                    <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-32 bg-amber-50/50">
                      Home Base
                    </th>
                  )}
                  {canViewBenefits && (
                    <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-36 bg-amber-50/50">
                      Pay Class
                    </th>
                  )}
                  {canViewBenefits && (
                    <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-36 bg-amber-50/50">
                      Benefits
                    </th>
                  )}
                  {canViewBenefits && (
                    <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-24 bg-amber-50/50">
                      Addtl. Hourly
                    </th>
                  )}
                  <SortableHeader
                    label="Shift"
                    field="shift"
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    rowSpan={2}
                    className="border-b border-r border-border px-2 py-2 text-center font-semibold text-text-primary w-20"
                  />
                  {WEEKDAY_ORDER.map((wd, i) => {
                    const dayKey = SHORT_DAY_LABELS[wd].toLowerCase() as SortField;
                    return (
                      <SortableHeader
                        key={wd}
                        label={SHORT_DAY_LABELS[wd]}
                        field={dayKey}
                        sortField={sortField}
                        sortDirection={sortDirection}
                        onSort={handleSort}
                        colSpan={3}
                        className="border-b border-r border-border px-1 py-2 text-center font-semibold text-text-primary"
                      >
                        <div>
                          <div>{SHORT_DAY_LABELS[wd]}</div>
                          <div className="text-[10px] font-normal text-text-secondary">
                            {formatShortDate(addDays(weekMonday, i))}
                          </div>
                        </div>
                      </SortableHeader>
                    );
                  })}
                  <SortableHeader
                    label="Total"
                    field="total"
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    colSpan={hasPtoHours ? 5 : 4}
                    className="border-b border-l border-border px-2 py-2 text-center font-semibold text-text-primary"
                  />
                  <th className="border-b border-border px-1 py-2 w-8" />
                </tr>
                <tr className="bg-sidebar/50">
                  <th className="border-b border-border" />
                  <th className="border-b border-r border-border" />
                  <th className="border-b border-r border-border" />
                  <th className="border-b border-r border-border" />
                  {canViewBenefits && (
                    <th className="border-b border-r border-border bg-amber-50/30" />
                  )}
                  {canViewBenefits && (
                    <th className="border-b border-r border-border bg-amber-50/30" />
                  )}
                  {canViewBenefits && (
                    <th className="border-b border-r border-border bg-amber-50/30" />
                  )}
                  {canViewBenefits && (
                    <th className="border-b border-r border-border bg-amber-50/30" />
                  )}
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
                  <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                    ST
                  </th>
                  <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                    OT
                  </th>
                  <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                    DT
                  </th>
                  {hasPtoHours && (
                    <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary bg-blue-50/50">
                      PTO
                    </th>
                  )}
                  <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-semibold text-text-primary">
                    Total
                  </th>
                  <th className="border-b border-border" />
                </tr>
              </thead>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={filteredRows.map((r) => r.rowId)}
                  strategy={verticalListSortingStrategy}
                >
                  <tbody>
                    {filteredRows.map((row) => {
                      const rowKey = getRowKey(row);
                      const employeeApproved = approvedEmployeeIds.has(row.employeeId);
                      const rowDisabled = isReadOnly || (showPayrollView && employeeApproved);
                      const employeePtoExceeded = ptoExceededDetails.filter(
                        (d) => d.employeeId === row.employeeId,
                      );
                      const isPtoRow = row.ptoType !== null;
                      const rowHasPtoExceeded = isPtoRow && employeePtoExceeded.length > 0;
                      return (
                        <React.Fragment key={rowKey}>
                          <SortableRow
                            id={row.rowId}
                            disabled={sortField !== null}
                            className={cn(
                              rowHasPtoExceeded && 'bg-red-50 hover:bg-red-100/60',
                              isPtoRow && !rowHasPtoExceeded && 'bg-blue-50/30',
                              row.isNewRow && 'bg-green-50/30',
                            )}
                          >
                            {row.isNewRow ? (
                              <td
                                colSpan={2}
                                className={cn(
                                  'border-b border-r border-border px-2 py-1.5 font-medium',
                                  rowHasPtoExceeded ? 'text-red-800' : 'text-text-primary',
                                )}
                              >
                                <SearchableSelect
                                  size="sm"
                                  options={employeesList.map((e) => ({
                                    value: String(e.id),
                                    label: getFullName(e),
                                  }))}
                                  value={row.employeeId ? String(row.employeeId) : ''}
                                  onChange={(val) =>
                                    updateRowField(rowKey, 'employeeId', val || null)
                                  }
                                  placeholder="Select employee"
                                />
                              </td>
                            ) : (
                              <>
                                <td
                                  className={cn(
                                    'border-b border-r border-border px-2 py-1.5 font-medium',
                                    rowHasPtoExceeded ? 'text-red-800' : 'text-text-primary',
                                  )}
                                >
                                  {row.employeeFirstName}
                                  {rowHasPtoExceeded && (
                                    <span className="ml-1 text-[10px] font-bold text-red-600">
                                      PTO EXCEEDED
                                    </span>
                                  )}
                                </td>
                                <td
                                  className={cn(
                                    'border-b border-r border-border px-2 py-1.5 font-medium',
                                    rowHasPtoExceeded ? 'text-red-800' : 'text-text-primary',
                                  )}
                                >
                                  {row.employeeLastName}
                                </td>
                              </>
                            )}
                            <td className="border-b border-r border-border px-2 py-1.5 text-text-primary">
                              {rowDisabled ? (
                                isPtoRow ? (
                                  <span className="text-blue-700 font-medium">
                                    {row.projectName}
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-text-secondary">
                                      {row.projectJobNumber}
                                    </span>{' '}
                                    {row.projectName}
                                  </>
                                )
                              ) : (
                                <SearchableSelect
                                  size="sm"
                                  options={projectPtoOptions}
                                  value={getProjectSelectValue(row)}
                                  onChange={(val) =>
                                    updateRowField(rowKey, 'projectId', val || null)
                                  }
                                  placeholder="Select project or PTO"
                                />
                              )}
                            </td>
                            {canViewBenefits && (
                              <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20">
                                <SearchableSelect
                                  size="sm"
                                  options={[
                                    { value: '', label: '—' },
                                    ...homeBases.map((hb) => ({ value: hb.id, label: hb.title })),
                                  ]}
                                  value={row.homeBaseId ?? ''}
                                  disabled={rowDisabled}
                                  onChange={(val) =>
                                    updateRowField(rowKey, 'homeBaseId', val || null)
                                  }
                                  placeholder="—"
                                />
                              </td>
                            )}
                            {canViewBenefits && (
                              <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20">
                                <SearchableSelect
                                  size="sm"
                                  options={[
                                    { value: '', label: '—' },
                                    ...payClassifications
                                      .filter(
                                        (pc) => !row.homeBaseId || pc.homeBaseId === row.homeBaseId,
                                      )
                                      .map((pc) => ({ value: pc.id, label: pc.title })),
                                  ]}
                                  value={row.payClassificationId ?? ''}
                                  disabled={rowDisabled}
                                  onChange={(val) =>
                                    updateRowField(rowKey, 'payClassificationId', val || null)
                                  }
                                  placeholder="—"
                                />
                              </td>
                            )}
                            {canViewBenefits &&
                              (() => {
                                const empInfo = employeesList.find((e) => e.id === row.employeeId);
                                const hideBenefitsForPto =
                                  isPtoRow && empInfo?.benefitsAppliedToPto === false;
                                return (
                                  <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20">
                                    {hideBenefitsForPto ? (
                                      <span className="block text-center text-xs text-text-secondary">
                                        —
                                      </span>
                                    ) : (
                                      <SearchableSelect
                                        size="sm"
                                        options={[
                                          { value: '', label: '—' },
                                          ...benefitsList.map((b) => ({
                                            value: b.id,
                                            label: b.title,
                                          })),
                                        ]}
                                        value={row.benefitsId ?? ''}
                                        disabled={rowDisabled}
                                        onChange={(val) =>
                                          updateRowField(rowKey, 'benefitsId', val || null)
                                        }
                                        placeholder="—"
                                      />
                                    )}
                                  </td>
                                );
                              })()}
                            {canViewBenefits &&
                              (() => {
                                const empInfo = employeesList.find((e) => e.id === row.employeeId);
                                const hideForSupervisor =
                                  !isPayroll &&
                                  empInfo?.isProjectManager === true &&
                                  row.employeeId !== currentUserEmployeeId;
                                return (
                                  <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20 text-center text-xs text-text-primary">
                                    {hideForSupervisor
                                      ? '—'
                                      : row.additionalHourlyRate != null
                                        ? `$${row.additionalHourlyRate.toFixed(3)}`
                                        : '—'}
                                  </td>
                                );
                              })()}
                            {/* Shift column */}
                            <td className="border-b border-r border-border px-1 py-1 text-center">
                              <SearchableSelect
                                size="sm"
                                options={Object.entries(ShiftLabels).map(([val, label]) => ({
                                  value: val,
                                  label,
                                }))}
                                value={row.shift}
                                disabled={rowDisabled}
                                onChange={(val) =>
                                  updateRowField(rowKey, 'shift', val || Shift.FIRST)
                                }
                                placeholder="1st"
                              />
                            </td>
                            {/* Day cells: PTO rows show single input, regular rows show ST/OT/DT */}
                            {isPtoRow
                              ? WEEKDAY_ORDER.map((wd) => (
                                  <td
                                    key={wd}
                                    colSpan={3}
                                    className="border-b border-r border-border px-0.5 py-1 text-center"
                                  >
                                    <HoursInput
                                      value={row.days[wd][row.ptoType!]}
                                      onChange={(v) => updateDayHours(rowKey, wd, row.ptoType!, v)}
                                      disabled={rowDisabled}
                                      className="w-16 bg-blue-50"
                                    />
                                  </td>
                                ))
                              : WEEKDAY_ORDER.map((wd) => (
                                  <React.Fragment key={wd}>
                                    <td className="border-b border-border px-0.5 py-1 text-center">
                                      <HoursInput
                                        value={row.days[wd].st}
                                        onChange={(v) => updateDayHours(rowKey, wd, 'st', v)}
                                        disabled={rowDisabled}
                                      />
                                    </td>
                                    <td className="border-b border-border px-0.5 py-1 text-center">
                                      <HoursInput
                                        value={row.days[wd].ot}
                                        onChange={(v) => updateDayHours(rowKey, wd, 'ot', v)}
                                        disabled={rowDisabled}
                                      />
                                    </td>
                                    <td className="border-b border-r border-border px-0.5 py-1 text-center">
                                      <HoursInput
                                        value={row.days[wd].dt}
                                        onChange={(v) => updateDayHours(rowKey, wd, 'dt', v)}
                                        disabled={rowDisabled}
                                      />
                                    </td>
                                  </React.Fragment>
                                ))}
                            {/* Total columns */}
                            {(() => {
                              const totals = rowTotalByType(row);
                              const ptoTot = rowPtoTotal(row);
                              const grandTotal = totals.st + totals.ot + totals.dt + ptoTot;
                              const hasHours = totals.st > 0 || totals.ot > 0 || totals.dt > 0;
                              return (
                                <>
                                  <td className="border-b border-l border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                                    {hasHours && totals.st > 0 ? totals.st : '—'}
                                  </td>
                                  <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                                    {hasHours && totals.ot > 0 ? totals.ot : '—'}
                                  </td>
                                  <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                                    {hasHours && totals.dt > 0 ? totals.dt : '—'}
                                  </td>
                                  {hasPtoHours && (
                                    <td className="border-b border-border px-1 py-1 text-center font-semibold text-xs bg-blue-50/50">
                                      {isPtoRow ? (ptoTot > 0 ? ptoTot : '—') : '—'}
                                    </td>
                                  )}
                                  <td className="border-b border-border px-1 py-1 text-center font-bold text-text-primary text-xs">
                                    {grandTotal > 0 ? grandTotal : '—'}
                                  </td>
                                </>
                              );
                            })()}
                            <td className="border-b border-border px-1 py-1 text-center">
                              {row.isNewRow && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="px-0 py-0 text-[10px] leading-none text-red-500"
                                  title="Remove row"
                                  onClick={() => removeNewRow(rowKey)}
                                >
                                  Remove
                                </Button>
                              )}
                            </td>
                          </SortableRow>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </SortableContext>
              </DndContext>

              {/* Per-employee totals footer in payroll or PM per-employee view */}
              {(showSupervisorPerEmployee || (showPayrollView && viewMode === 'per-employee')) &&
                selectedEmployeeId !== null && (
                  <tfoot>
                    <tr className="bg-sidebar font-semibold">
                      <td className="border-t border-border" />
                      <td
                        colSpan={canViewBenefits ? 8 : 4}
                        className="border-t border-border px-2 py-2 text-right text-text-primary"
                      >
                        Totals
                      </td>
                      {WEEKDAY_ORDER.map((wd) => {
                        const daySt = filteredRows.reduce((sum, r) => sum + r.days[wd].st, 0);
                        const dayOt = filteredRows.reduce((sum, r) => sum + r.days[wd].ot, 0);
                        const dayDt = filteredRows.reduce((sum, r) => sum + r.days[wd].dt, 0);
                        return (
                          <React.Fragment key={wd}>
                            <td className="border-t border-border px-0.5 py-2 text-center text-xs">
                              {daySt > 0 ? daySt : '—'}
                            </td>
                            <td className="border-t border-border px-0.5 py-2 text-center text-xs">
                              {dayOt > 0 ? dayOt : '—'}
                            </td>
                            <td className="border-t border-r border-border px-0.5 py-2 text-center text-xs">
                              {dayDt > 0 ? dayDt : '—'}
                            </td>
                          </React.Fragment>
                        );
                      })}
                      {(() => {
                        const grandSt = filteredRows.reduce(
                          (sum, r) => sum + rowTotalByType(r).st,
                          0,
                        );
                        const grandOt = filteredRows.reduce(
                          (sum, r) => sum + rowTotalByType(r).ot,
                          0,
                        );
                        const grandDt = filteredRows.reduce(
                          (sum, r) => sum + rowTotalByType(r).dt,
                          0,
                        );
                        const grandPto = filteredRows.reduce((sum, r) => sum + rowPtoTotal(r), 0);
                        const grandTotal = grandSt + grandOt + grandDt + grandPto;
                        return (
                          <>
                            <td className="border-t border-l border-border px-1 py-2 text-center text-xs">
                              {grandSt > 0 ? grandSt : '—'}
                            </td>
                            <td className="border-t border-border px-1 py-2 text-center text-xs">
                              {grandOt > 0 ? grandOt : '—'}
                            </td>
                            <td className="border-t border-border px-1 py-2 text-center text-xs">
                              {grandDt > 0 ? grandDt : '—'}
                            </td>
                            {hasPtoHours && (
                              <td className="border-t border-border px-1 py-2 text-center text-xs font-semibold bg-blue-50/50">
                                {grandPto > 0 ? grandPto : '—'}
                              </td>
                            )}
                            <td className="border-t border-border px-1 py-2 text-center text-xs font-bold">
                              {grandTotal > 0 ? grandTotal : '—'}
                            </td>
                          </>
                        );
                      })()}
                      <td className="border-t border-border" />
                    </tr>
                    {(() => {
                      const { totalSt, totalOt, totalDt } = computeEmployeeTotals(filteredRows);
                      const totalPto = filteredRows.reduce((sum, r) => sum + rowPtoTotal(r), 0);
                      return (
                        <tr className="bg-sidebar/60">
                          <td className="border-t border-border" />
                          <td
                            colSpan={canViewBenefits ? 8 : 4}
                            className="border-t border-border"
                          />
                          <td
                            colSpan={21 + (hasPtoHours ? 2 : 1)}
                            className="border-t border-border px-2 py-2 text-xs text-text-secondary"
                          >
                            <span className="font-semibold text-text-primary">ST:</span> {totalSt}
                            <span className="ml-4 font-semibold text-text-primary">OT:</span>{' '}
                            {totalOt}
                            <span className="ml-4 font-semibold text-text-primary">DT:</span>{' '}
                            {totalDt}
                            {totalPto > 0 && (
                              <>
                                <span className="ml-4 font-semibold text-text-primary">PTO:</span>{' '}
                                {totalPto}
                              </>
                            )}
                            <span className="ml-4 font-semibold text-text-primary">Total:</span>{' '}
                            {totalSt + totalOt + totalDt + totalPto}
                          </td>
                          <td className="border-t border-border" />
                        </tr>
                      );
                    })()}
                  </tfoot>
                )}
            </table>
          </Card>

          {/* Add Row button for sheet view */}
          {canAddRows && (
            <div className="mt-3 mb-4">
              <Button variant="outline" size="sm" onClick={addNewRow}>
                + Add Row
              </Button>
            </div>
          )}

          {/* Per-employee approve button in payroll view */}
          {showPayrollView &&
            viewMode === 'per-employee' &&
            selectedEmployeeId !== null &&
            !approvedEmployeeIds.has(selectedEmployeeId) && (
              <div className="mt-4 flex justify-end">
                <Button onClick={handleApproveEmployee} loading={submitting} disabled={submitting}>
                  Approve {uniqueEmployees.find((e) => e.id === selectedEmployeeId)?.name}
                </Button>
              </div>
            )}

          {showPayrollView &&
            viewMode === 'per-employee' &&
            selectedEmployeeId !== null &&
            approvedEmployeeIds.has(selectedEmployeeId) && (
              <div className="mt-4 rounded-lg bg-green-50 px-4 py-3 text-center">
                <p className="text-sm text-green-700">
                  {uniqueEmployees.find((e) => e.id === selectedEmployeeId)?.name} has been
                  approved.
                </p>
              </div>
            )}

          {isReadOnly && (
            <div className="mt-4 rounded-lg bg-primary-100 px-4 py-3 text-center">
              <p className="text-sm text-primary-700">
                {sheet.status === TimeSheetStatus.APPROVED_BY_PAYROLL
                  ? 'This time sheet has been approved by payroll and is read-only.'
                  : 'This time sheet is read-only.'}
              </p>
            </div>
          )}
        </>
      )}

      {/* Send-back / Reject dialog */}
      <Dialog
        open={showRejectDialog}
        onClose={() => setShowRejectDialog(false)}
        title="Send Back Time Sheet"
      >
        <Textarea
          label="Note (optional)"
          placeholder="Explain why this time sheet is being sent back..."
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
          maxLength={1000}
        />
        <div className="mt-4 flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => setShowRejectDialog(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleReject} loading={submitting}>
            Send Back
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
