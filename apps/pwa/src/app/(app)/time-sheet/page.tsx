'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useRouter, useSearchParams } from 'next/navigation';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { useSession } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type {
  ApiSuccessResponse,
  CreateTimeEntryRequest,
  EmployeeLookupItem,
  ProjectListItem,
  PtoBalance,
  PtoExceededDetail,
  PtoExceededWarningResponse,
  ShiftType,
  TimeSheetEntryResponse,
  TimeSheetResponse,
  TimeSheetStatusType,
  UpdateTimeSheetRequest,
  WeekdayType,
} from '@spectra/shared';
import {
  MAX_TIME_ENTRY_HOURS,
  PERMISSIONS,
  Shift,
  ShiftLabels,
  TimeSheetStatus,
  TimeSheetStatusLabels,
  Weekday,
  formatTimesheetNumber,
} from '@spectra/shared';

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

type PtoField = 'ptoVacationHours' | 'ptoHolidayHours' | 'ptoSickHours' | 'ptoPersonalHours';

const PTO_OPTIONS = [
  {
    value: 'PTO_VACATION',
    jobNumber: 'PTO-VAC',
    jobName: 'PTO Vacation',
    field: 'ptoVacationHours' as PtoField,
  },
  {
    value: 'PTO_HOLIDAY',
    jobNumber: 'PTO-HOL',
    jobName: 'PTO Holiday',
    field: 'ptoHolidayHours' as PtoField,
  },
  {
    value: 'PTO_SICK',
    jobNumber: 'PTO-SICK',
    jobName: 'PTO Sick',
    field: 'ptoSickHours' as PtoField,
  },
  {
    value: 'PTO_PERSONAL',
    jobNumber: 'PTO-PERS',
    jobName: 'PTO Personal',
    field: 'ptoPersonalHours' as PtoField,
  },
] as const;

const PTO_PROJECT_IDS: Set<string> = new Set(PTO_OPTIONS.map((option) => option.value));

interface DayCellHours {
  st: number;
  ot: number;
  dt: number;
  entryId?: string;
}

interface BenefitsOption {
  id: string;
  title: string;
}

interface GridRow {
  id: string;
  employeeId: string;
  projectId: string;
  shift: ShiftType;
  benefitsId: string | null;
  homeBaseId: string | null;
  payClassificationId: string | null;
  additionalHourlyRate: number | null;
  days: Record<WeekdayType, DayCellHours>;
}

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
  const monStr = `${monday.getMonth() + 1}/${monday.getDate()}`;
  const sunStr = `${sunday.getMonth() + 1}/${sunday.getDate()}/${String(sunday.getFullYear()).slice(2)}`;
  return `${monStr} - ${sunStr}`;
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function emptyDayCellHours(): DayCellHours {
  return { st: 0, ot: 0, dt: 0 };
}

function createEmptyRow(): GridRow {
  const days = {} as Record<WeekdayType, DayCellHours>;
  for (const wd of WEEKDAY_ORDER) {
    days[wd] = emptyDayCellHours();
  }
  return {
    id: crypto.randomUUID(),
    employeeId: '',
    projectId: '',
    shift: Shift.FIRST as ShiftType,
    benefitsId: null,
    homeBaseId: null,
    payClassificationId: null,
    additionalHourlyRate: null,
    days,
  };
}

function rowTotal(row: GridRow): number {
  let total = 0;
  for (const wd of WEEKDAY_ORDER) {
    total += row.days[wd].st + row.days[wd].ot + row.days[wd].dt;
  }
  return total;
}

function rowTotalByType(row: GridRow): { st: number; ot: number; dt: number; pto: number } {
  let st = 0,
    ot = 0,
    dt = 0,
    pto = 0;
  const isPtoRow = PTO_PROJECT_IDS.has(row.projectId);
  for (const wd of WEEKDAY_ORDER) {
    if (isPtoRow) {
      pto += row.days[wd].st; // PTO hours stored in st field for PTO rows
    } else {
      st += row.days[wd].st;
      ot += row.days[wd].ot;
      dt += row.days[wd].dt;
    }
  }
  return { st, ot, dt, pto };
}

function clampHours(value: number): number {
  return Math.min(MAX_TIME_ENTRY_HOURS, Math.max(0, value));
}

function getPtoOption(projectId: string | null | undefined) {
  return PTO_OPTIONS.find((option) => option.value === projectId);
}

function detectPtoOption(entry: TimeSheetEntryResponse) {
  if (entry.ptoVacationHours > 0) return PTO_OPTIONS[0];
  if (entry.ptoHolidayHours > 0) return PTO_OPTIONS[1];
  if (entry.ptoSickHours > 0) return PTO_OPTIONS[2];
  if (entry.ptoPersonalHours > 0) return PTO_OPTIONS[3];
  return undefined;
}

function getPtoHours(entry: TimeSheetEntryResponse, field: PtoField): number {
  if (field === 'ptoVacationHours') return entry.ptoVacationHours;
  if (field === 'ptoHolidayHours') return entry.ptoHolidayHours;
  if (field === 'ptoSickHours') return entry.ptoSickHours;
  return entry.ptoPersonalHours;
}

function buildRowsFromEntries(entries: TimeSheetEntryResponse[]): GridRow[] {
  const rowsByKey = new Map<string, GridRow>();

  for (const entry of entries) {
    const detectedPto = entry.projectId == null ? detectPtoOption(entry) : undefined;
    const projectKey =
      entry.projectId != null ? String(entry.projectId) : (detectedPto?.value ?? 'PTO_VACATION');
    const rowKey = `${entry.employeeId}-${projectKey}`;

    if (!rowsByKey.has(rowKey)) {
      rowsByKey.set(rowKey, {
        ...createEmptyRow(),
        employeeId: String(entry.employeeId),
        projectId: projectKey,
        shift: entry.shift,
        benefitsId: entry.benefitsId ?? null,
        homeBaseId: entry.homeBaseId ?? null,
        payClassificationId: entry.payClassificationId ?? null,
        additionalHourlyRate: entry.additionalHourlyRate ?? null,
      });
    }

    const row = rowsByKey.get(rowKey)!;
    const weekday = entry.weekday as WeekdayType;
    const ptoOption = getPtoOption(projectKey);

    row.days[weekday] = {
      st: ptoOption ? getPtoHours(entry, ptoOption.field) : entry.standardTimeHours,
      ot: ptoOption ? 0 : entry.overtimeHours,
      dt: ptoOption ? 0 : entry.doubleTimeHours,
      entryId: entry.id,
    };
  }

  const rows = Array.from(rowsByKey.values());
  return rows.length > 0 ? rows : [createEmptyRow()];
}

const WEEKEND_DISABLED_CLASS = 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200';

function isWeekendDay(wd: WeekdayType): boolean {
  return wd === Weekday.SATURDAY || wd === Weekday.SUNDAY;
}

function getStatusBadgeVariant(
  status: TimeSheetStatusType,
): 'default' | 'primary' | 'success' | 'danger' | 'warning' {
  if (status === TimeSheetStatus.APPROVED_BY_PAYROLL) return 'success';
  if (status === TimeSheetStatus.APPROVED_BY_SUPERVISOR) return 'primary';
  if (status === TimeSheetStatus.SUBMITTED) return 'warning';
  return 'default';
}

// --- Sorting types ---

type SortField =
  | 'employee'
  | 'job'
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
  children,
  style,
}: {
  label: string;
  field: SortField;
  sortField: SortField | null;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
  className?: string;
  colSpan?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}) {
  const isActive = sortField === field;
  return (
    <th
      className={cn('cursor-pointer select-none', className)}
      colSpan={colSpan}
      onClick={() => onSort(field)}
      title={`Sort by ${label}`}
      style={style}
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
  freezePoint,
  children,
}: {
  id: string;
  disabled: boolean;
  freezePoint?: number;
  children: React.ReactNode;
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

  const dragFreezeStyle: React.CSSProperties | undefined =
    freezePoint && freezePoint > 0 ? { position: 'sticky', left: 0, zIndex: 10 } : undefined;

  return (
    <tr ref={setNodeRef} style={style} className="hover:bg-sidebar/20 transition-colors group/row">
      <td
        className="border-b border-border px-0.5 py-1 text-center w-8 bg-white group-hover/row:bg-sidebar/20 transition-colors"
        style={dragFreezeStyle}
      >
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

// Arrow key navigation handler for hour inputs
function handleHoursKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
  const target = e.currentTarget;
  const row = parseInt(target.getAttribute('data-row') || '-1', 10);
  const col = parseInt(target.getAttribute('data-col') || '-1', 10);
  if (row < 0 || col < 0) return;

  let nextRow = row;
  let nextCol = col;

  if (e.key === 'ArrowUp') nextRow = row - 1;
  else if (e.key === 'ArrowDown') nextRow = row + 1;
  else if (e.key === 'ArrowLeft') nextCol = col - 1;
  else if (e.key === 'ArrowRight') nextCol = col + 1;
  else return;

  e.preventDefault();
  const next = document.querySelector<HTMLInputElement>(
    `input[data-row="${nextRow}"][data-col="${nextCol}"]`,
  );
  if (next) {
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  }
}

function HoursInput({
  value,
  onChange,
  disabled = false,
  title,
  isWeekend = false,
  rowIdx,
  colIdx,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  title?: string;
  isWeekend?: boolean;
  rowIdx?: number;
  colIdx?: number;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      data-row={rowIdx}
      data-col={colIdx}
      value={disabled ? '' : value || ''}
      placeholder={disabled ? '-' : '0'}
      title={title}
      disabled={disabled}
      onKeyDown={handleHoursKeyDown}
      onChange={(event) => {
        if (disabled) return;
        const sanitized = event.target.value.replace(/[^0-9.]/g, '');
        const parsed = parseFloat(sanitized);
        onChange(isNaN(parsed) ? 0 : clampHours(parsed));
      }}
      className={cn(
        'w-14 rounded border border-border bg-white px-1 py-1.5 text-center text-sm text-text-primary',
        'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
        '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
        disabled && WEEKEND_DISABLED_CLASS,
        !disabled && isWeekend && 'bg-blue-50/50 border-blue-200',
      )}
    />
  );
}

export default function WeeklyTimeSheetPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addToast } = useToast();
  const { data: session } = useSession();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();

  const sheetId = searchParams.get('id');
  const weekStartParam = searchParams.get('weekStart');
  const isEditing = Boolean(sheetId);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<TimeSheetStatusType>(TimeSheetStatus.PENDING);
  const [sheetKickbackNote, setSheetKickbackNote] = useState<string | null>(null);
  const [sheetCreatorId, setSheetCreatorId] = useState<string | null>(null);
  const [timesheetNumber, setTimesheetNumber] = useState<number | null>(null);

  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [benefitsList, setBenefitsList] = useState<BenefitsOption[]>([]);
  const [canViewBenefits, setCanViewBenefits] = useState(false);
  const [canSeeEmployeeNumbers, setCanSeeEmployeeNumbers] = useState(false);
  const [rows, setRows] = useState<GridRow[]>([createEmptyRow()]);
  const [ptoBal, setPtoBal] = useState<Record<string, PtoBalance>>({});
  const [ptoWarningOpen, setPtoWarningOpen] = useState(false);
  const [ptoWarningDetails, setPtoWarningDetails] = useState<PtoExceededDetail[]>([]);
  const [pendingSheetId, setPendingSheetId] = useState<string | null>(null);

  // Frozen columns: 0=none, 1=Employee, 2=Job Number, 3=Job Name, 4=Shift Differential
  const [freezePoint, setFreezePoint] = useState(4);

  // Measure actual column widths from the first header row using callback ref
  const [headerRowEl, setHeaderRowEl] = useState<HTMLTableRowElement | null>(null);
  const [colOffsets, setColOffsets] = useState<number[]>([0, 0, 0, 0, 0]);

  useEffect(() => {
    if (!headerRowEl) return;
    const measure = () => {
      const cells = headerRowEl.children;
      if (cells.length < 5) return;
      const offsets: number[] = [];
      let cumulative = 0;
      for (let i = 0; i < 5; i++) {
        offsets.push(cumulative);
        cumulative += (cells[i] as HTMLElement).offsetWidth;
      }
      setColOffsets(offsets);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(headerRowEl);
    return () => observer.disconnect();
  }, [headerRowEl, freezePoint]);

  const offsetsReady = colOffsets.some((v) => v > 0);
  function getFreezeStyle(colIndex: number, isHeader: boolean): React.CSSProperties | undefined {
    if (freezePoint === 0 || colIndex > freezePoint || !offsetsReady) return undefined;
    return {
      position: 'sticky' as const,
      left: colOffsets[colIndex] ?? 0,
      zIndex: isHeader ? 20 : 10,
      ...(isHeader ? { background: '#f1f5f9' } : {}),
      ...(colIndex === freezePoint ? { borderRight: '2px solid #e2e8f0' } : {}),
    };
  }

  // Sorting state
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const [weekMonday, setWeekMonday] = useState<Date>(() => {
    if (weekStartParam) {
      const parsed = new Date(`${weekStartParam}T12:00:00`);
      if (!Number.isNaN(parsed.getTime())) return getMonday(parsed);
    }
    return getMonday(new Date());
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [projectsRes, employeesRes, benefitsRes] = await Promise.all([
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<BenefitsOption[]>>('/api/admin/benefits').catch(() => ({
          data: [] as BenefitsOption[],
        })),
      ]);

      setProjects(projectsRes.data);
      setEmployees(employeesRes.data);
      setBenefitsList(benefitsRes.data);
      const hasManagerOrPayrollOrAdmin =
        isWorkspaceOwner ||
        hasPermission(PERMISSIONS.TIMESHEETS_APPROVE) ||
        hasPermission(PERMISSIONS.PAYROLL_VIEW);
      setCanViewBenefits(hasManagerOrPayrollOrAdmin);
      setCanSeeEmployeeNumbers(hasManagerOrPayrollOrAdmin);

      if (sheetId) {
        const sheetRes = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
          `/api/time-sheets/${sheetId}`,
        );
        setSheetStatus(sheetRes.data.status);
        setSheetKickbackNote(sheetRes.data.kickbackNote ?? null);
        setSheetCreatorId(sheetRes.data.createdByUserId);
        setTimesheetNumber(sheetRes.data.timesheetNumber ?? null);
        setWeekMonday(getMonday(new Date(sheetRes.data.weekStartDate)));
        setRows(buildRowsFromEntries(sheetRes.data.entries));
      } else {
        setSheetStatus(TimeSheetStatus.PENDING);
        setSheetKickbackNote(null);
        setRows([createEmptyRow()]);
      }
      // Reset PTO warning state when data is loaded/reloaded
      setPendingSheetId(null);
      setPtoWarningOpen(false);
      setPtoWarningDetails([]);
    } catch {
      addToast('error', 'Failed to load timesheet data');
    } finally {
      setLoading(false);
    }
  }, [addToast, sheetId]);

  const fetchPtoBalance = useCallback(
    async (employeeId: string) => {
      if (ptoBal[employeeId]) return;
      try {
        const res = await apiGet<ApiSuccessResponse<PtoBalance>>(
          `/api/employees/${employeeId}/pto-balance`,
        );
        setPtoBal((prev) => ({ ...prev, [employeeId]: res.data }));
      } catch {
        // PTO balance not available
      }
    },
    [ptoBal],
  );

  useEffect(() => {
    if (!permLoading) void fetchData();
  }, [fetchData, permLoading]);

  // Fetch PTO balances for employees in rows
  useEffect(() => {
    for (const row of rows) {
      if (row.employeeId && !ptoBal[row.employeeId]) {
        void fetchPtoBalance(row.employeeId);
      }
    }
  }, [rows, ptoBal, fetchPtoBalance]);

  const currentMonday = getMonday(new Date());
  const isCurrentWeek = weekMonday.getTime() === currentMonday.getTime();
  const isReadOnly =
    sheetStatus === TimeSheetStatus.SUBMITTED ||
    sheetStatus === TimeSheetStatus.APPROVED_BY_SUPERVISOR ||
    sheetStatus === TimeSheetStatus.APPROVED_BY_PAYROLL;
  const isRejected =
    sheetStatus === TimeSheetStatus.KICKED_BACK_TO_AUTHOR ||
    sheetStatus === TimeSheetStatus.REJECTED_BY_PAYROLL ||
    (sheetStatus === TimeSheetStatus.PENDING && sheetKickbackNote != null);
  const weekEndingDate = addDays(weekMonday, 6);

  const goToPrevWeek = () => {
    if (isEditing) return;
    setWeekMonday((prev) => addDays(prev, -7));
  };

  const goToNextWeek = () => {
    if (isEditing) return;
    const next = addDays(weekMonday, 7);
    if (next <= currentMonday) setWeekMonday(next);
  };

  const handleWeekEndingChange = (value: string) => {
    if (isEditing) return;
    const parsed = new Date(`${value}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return;
    const mondayForWeekEnding = addDays(getMonday(parsed), 0);
    setWeekMonday(mondayForWeekEnding > currentMonday ? currentMonday : mondayForWeekEnding);
  };

  const updateRow = (rowId: string, updater: (row: GridRow) => GridRow) => {
    setRows((prev) => prev.map((row) => (row.id === rowId ? updater(row) : row)));
  };

  const updateDayHours = (
    rowId: string,
    wd: WeekdayType,
    field: keyof Omit<DayCellHours, 'entryId'>,
    value: number,
  ) => {
    updateRow(rowId, (row) => ({
      ...row,
      days: {
        ...row.days,
        [wd]: { ...row.days[wd], [field]: value },
      },
    }));
  };

  const addRow = () => {
    setRows((prev) => [...prev, createEmptyRow()]);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => {
      const next = prev.filter((row) => row.id !== rowId);
      return next.length > 0 ? next : [createEmptyRow()];
    });
  };

  const activeProjects = useMemo(
    () => projects.filter((project) => project.jobStatus === 'ACTIVE'),
    [projects],
  );

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        value: String(employee.id),
        label: canSeeEmployeeNumbers
          ? `${getFullName(employee)} (${employee.employeeNumber})`
          : getFullName(employee),
      })),
    [employees, canSeeEmployeeNumbers],
  );

  const shiftOptions = useMemo(
    () => Object.entries(ShiftLabels).map(([value, label]) => ({ value, label })),
    [],
  );

  // Collect PTO project IDs already used in the grid so they always appear as options
  const usedPtoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of rows) {
      if (row.projectId && PTO_PROJECT_IDS.has(row.projectId)) {
        ids.add(row.projectId);
      }
    }
    return ids;
  }, [rows]);

  const getJobOptions = useCallback(
    (employeeId: string) => {
      const projectJobOptions = activeProjects.map((project) => ({
        value: String(project.id),
        label: project.jobNumber,
      }));
      const balance = ptoBal[employeeId];
      const filteredPtoOptions = PTO_OPTIONS.filter((pto) => {
        // Always include PTO options already used in the grid
        if (usedPtoIds.has(pto.value)) return true;
        if (!balance) return false;
        if (pto.field === 'ptoVacationHours') return balance.vacationTotal > 0;
        if (pto.field === 'ptoHolidayHours') return balance.holidayTotal > 0;
        if (pto.field === 'ptoSickHours') return balance.sickTotal > 0;
        if (pto.field === 'ptoPersonalHours') return balance.personalTotal > 0;
        return false;
      });
      const ptoJobOptions = filteredPtoOptions.map((pto) => ({
        value: pto.value,
        label: pto.jobNumber,
      }));
      return [...projectJobOptions, ...ptoJobOptions].sort((a, b) =>
        a.label.localeCompare(b.label),
      );
    },
    [activeProjects, ptoBal, usedPtoIds],
  );

  const jobMetadataByValue = useMemo(() => {
    const map = new Map<string, { jobName: string; isPto: boolean }>();
    for (const project of activeProjects) {
      map.set(String(project.id), { jobName: project.name, isPto: false });
    }
    for (const pto of PTO_OPTIONS) {
      map.set(pto.value, { jobName: pto.jobName, isPto: true });
    }
    return map;
  }, [activeProjects]);

  const buildUpdatePayload = (): {
    entries: UpdateTimeSheetRequest['entries'];
    deletedEntryIds: string[];
  } => {
    const entries: UpdateTimeSheetRequest['entries'] = [];
    const deletedEntryIds = new Set<string>();

    for (const row of rows) {
      if (!row.employeeId || !row.projectId) continue;

      const isPtoRow = PTO_PROJECT_IDS.has(row.projectId);
      const ptoOption = getPtoOption(row.projectId);
      const parsedEmployeeId = parseInt(row.employeeId, 10);

      if (Number.isNaN(parsedEmployeeId)) continue;

      for (let index = 0; index < WEEKDAY_ORDER.length; index++) {
        const weekday = WEEKDAY_ORDER[index];
        const day = row.days[weekday];
        const entryDate = toISODateString(addDays(weekMonday, index));

        if (isPtoRow && ptoOption) {
          const ptoHours = clampHours(day.st);

          if (ptoHours <= 0) {
            if (day.entryId) deletedEntryIds.add(day.entryId);
            continue;
          }

          const ptoEntry: UpdateTimeSheetRequest['entries'][number] = {
            employeeId: parsedEmployeeId,
            projectId: null,
            date: entryDate,
            weekday,
            shift: row.shift,
            standardTimeHours: 0,
            overtimeHours: 0,
            doubleTimeHours: 0,
            ptoVacationHours: 0,
            ptoHolidayHours: 0,
            ptoSickHours: 0,
            ptoPersonalHours: 0,
            benefitsId: row.benefitsId,
            homeBaseId: row.homeBaseId,
            payClassificationId: row.payClassificationId,
            additionalHourlyRate: row.additionalHourlyRate,
          };

          ptoEntry[ptoOption.field] = ptoHours;

          if (day.entryId) {
            ptoEntry.id = day.entryId;
          }

          entries.push(ptoEntry);
          continue;
        }

        const parsedProjectId = parseInt(row.projectId, 10);
        if (Number.isNaN(parsedProjectId)) continue;

        const st = clampHours(day.st);
        const ot = clampHours(day.ot);
        const dt = clampHours(day.dt);
        const hasHours = st > 0 || ot > 0 || dt > 0;

        if (!hasHours) {
          if (day.entryId) deletedEntryIds.add(day.entryId);
          continue;
        }

        const entry: UpdateTimeSheetRequest['entries'][number] = {
          employeeId: parsedEmployeeId,
          projectId: parsedProjectId,
          date: entryDate,
          weekday,
          shift: row.shift,
          standardTimeHours: st,
          overtimeHours: ot,
          doubleTimeHours: dt,
          ptoVacationHours: 0,
          ptoHolidayHours: 0,
          benefitsId: row.benefitsId,
          homeBaseId: row.homeBaseId,
          payClassificationId: row.payClassificationId,
          additionalHourlyRate: row.additionalHourlyRate,
          ptoSickHours: 0,
          ptoPersonalHours: 0,
        };

        if (day.entryId) {
          entry.id = day.entryId;
        }

        entries.push(entry);
      }
    }

    return { entries, deletedEntryIds: Array.from(deletedEntryIds) };
  };

  const handleSubmitTimesheet = async (forceSubmit = false, existingSheetId?: string) => {
    const { entries } = buildUpdatePayload();
    const createEntries: CreateTimeEntryRequest[] = entries.map(({ id: _id, ...entry }) => entry);

    if (createEntries.length === 0) {
      addToast('error', 'Enter hours for at least one day');
      return;
    }

    setSubmitting(true);
    try {
      // If a sheet was previously created (e.g. user cancelled a PTO warning and edited entries),
      // update it instead of creating a new one to avoid orphaned sheets with stale PTO data.
      const priorSheetId = existingSheetId ?? pendingSheetId;
      let sheetIdToSubmit: string;

      if (priorSheetId) {
        // Fetch existing entries so we can delete them and replace with current entries
        const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
          `/api/time-sheets/${priorSheetId}`,
        );
        const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

        const updateEntries = createEntries.map((entry) => ({
          ...entry,
          shift: entry.shift ?? ('FIRST' as ShiftType),
        }));

        await apiPut(`/api/time-sheets/${priorSheetId}`, {
          entries: updateEntries,
          deletedEntryIds: existingEntryIds.length > 0 ? existingEntryIds : undefined,
        });

        sheetIdToSubmit = priorSheetId;
      } else {
        sheetIdToSubmit = (
          await apiPost<ApiSuccessResponse<TimeSheetResponse>>('/api/time-sheets', {
            weekStartDate: toISODateString(weekMonday),
            entries: createEntries,
          })
        ).data.id;
      }

      const submitRes = await apiPost<
        ApiSuccessResponse<TimeSheetResponse> | PtoExceededWarningResponse
      >(`/api/time-sheets/${sheetIdToSubmit}/submit`, forceSubmit ? { forceSubmit: true } : {});

      // Check if the response is a PTO exceeded warning
      if ('warning' in submitRes && submitRes.warning === 'ptoExceeded') {
        setPendingSheetId(sheetIdToSubmit);
        setPtoWarningDetails(submitRes.details);
        setPtoWarningOpen(true);
        return;
      }

      setPendingSheetId(null);
      addToast('success', 'Timesheet submitted');
      router.push('/timesheets');
    } catch {
      addToast('error', 'Failed to submit timesheet');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForceSubmit = async () => {
    if (!pendingSheetId) return;
    setPtoWarningOpen(false);
    if (isRejected || (isEditing && sheetStatus === TimeSheetStatus.PENDING)) {
      await handleResubmit(true);
    } else {
      await handleSubmitTimesheet(true, pendingSheetId);
    }
  };

  const handleSaveDraft = async () => {
    const { entries } = buildUpdatePayload();
    const createEntries: CreateTimeEntryRequest[] = entries.map(({ id: _id, ...entry }) => entry);

    if (createEntries.length === 0) {
      addToast('error', 'Enter hours for at least one day');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && sheetId) {
        // Update existing draft
        const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
          `/api/time-sheets/${sheetId}`,
        );
        const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

        const updateEntries = createEntries.map((entry) => ({
          ...entry,
          shift: entry.shift ?? ('FIRST' as ShiftType),
        }));

        await apiPut(`/api/time-sheets/${sheetId}`, {
          entries: updateEntries,
          deletedEntryIds: existingEntryIds.length > 0 ? existingEntryIds : undefined,
        });
      } else {
        // Create new draft without submitting
        const priorSheetId = pendingSheetId;

        if (priorSheetId) {
          const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
            `/api/time-sheets/${priorSheetId}`,
          );
          const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

          const updateEntries = createEntries.map((entry) => ({
            ...entry,
            shift: entry.shift ?? ('FIRST' as ShiftType),
          }));

          await apiPut(`/api/time-sheets/${priorSheetId}`, {
            entries: updateEntries,
            deletedEntryIds: existingEntryIds.length > 0 ? existingEntryIds : undefined,
          });
        } else {
          await apiPost<ApiSuccessResponse<TimeSheetResponse>>('/api/time-sheets', {
            weekStartDate: toISODateString(weekMonday),
            entries: createEntries,
          });
        }
      }

      addToast('success', 'Draft saved');
      router.push('/timesheets');
    } catch {
      addToast('error', 'Failed to save draft');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveChanges = async () => {
    if (!sheetId) return;
    const { entries } = buildUpdatePayload();
    const createEntries: CreateTimeEntryRequest[] = entries.map(({ id: _id, ...entry }) => entry);

    if (createEntries.length === 0) {
      addToast('error', 'No changes to save');
      return;
    }

    setSubmitting(true);
    try {
      // Fetch all existing entries and replace them to ensure removed rows are deleted
      const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
        `/api/time-sheets/${sheetId}`,
      );
      const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

      const updateEntries = createEntries.map((entry) => ({
        ...entry,
        shift: entry.shift ?? ('FIRST' as ShiftType),
      }));

      await apiPut(`/api/time-sheets/${sheetId}`, {
        entries: updateEntries,
        deletedEntryIds: existingEntryIds.length > 0 ? existingEntryIds : undefined,
      });
      addToast('success', 'Timesheet updated');
      router.push('/timesheets');
    } catch {
      addToast('error', 'Failed to update timesheet');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = async (forceSubmit = false) => {
    if (!sheetId) return;
    const { entries } = buildUpdatePayload();
    const createEntries: CreateTimeEntryRequest[] = entries.map(({ id: _id, ...entry }) => entry);

    setSubmitting(true);
    try {
      // Fetch all existing entries and replace them to ensure removed rows are deleted
      const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
        `/api/time-sheets/${sheetId}`,
      );
      const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

      const updateEntries = createEntries.map((entry) => ({
        ...entry,
        shift: entry.shift ?? ('FIRST' as ShiftType),
      }));

      await apiPut(`/api/time-sheets/${sheetId}`, {
        entries: updateEntries,
        deletedEntryIds: existingEntryIds.length > 0 ? existingEntryIds : undefined,
      });

      // Then submit
      const submitRes = await apiPost<
        ApiSuccessResponse<TimeSheetResponse> | PtoExceededWarningResponse
      >(`/api/time-sheets/${sheetId}/submit`, forceSubmit ? { forceSubmit: true } : {});

      if ('warning' in submitRes && submitRes.warning === 'ptoExceeded') {
        setPendingSheetId(sheetId);
        setPtoWarningDetails(submitRes.details);
        setPtoWarningOpen(true);
        return;
      }

      addToast('success', isRejected ? 'Timesheet resubmitted' : 'Timesheet submitted');
      router.push('/timesheets');
    } catch {
      addToast('error', 'Failed to resubmit timesheet');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Sorting logic ---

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

  const sortedRows = useMemo(() => {
    if (!sortField) return rows;

    const sorted = [...rows].sort((a, b) => {
      let aVal: string | number = '';
      let bVal: string | number = '';

      if (sortField === 'employee') {
        const aEmp = employees.find((e) => String(e.id) === a.employeeId);
        const bEmp = employees.find((e) => String(e.id) === b.employeeId);
        aVal = aEmp?.name ?? '';
        bVal = bEmp?.name ?? '';
      } else if (sortField === 'job') {
        const aJob = jobMetadataByValue.get(a.projectId);
        const bJob = jobMetadataByValue.get(b.projectId);
        aVal = aJob?.jobName ?? '';
        bVal = bJob?.jobName ?? '';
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
        aVal = ad.st + ad.ot + ad.dt;
        bVal = bd.st + bd.ot + bd.dt;
      }

      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return aVal.localeCompare(bVal);
      }
      return (aVal as number) - (bVal as number);
    });

    return sortDirection === 'desc' ? sorted.reverse() : sorted;
  }, [rows, sortField, sortDirection, employees, jobMetadataByValue]);

  const hasPtoRows = useMemo(
    () => rows.some((r) => PTO_PROJECT_IDS.has(r.projectId) && rowTotal(r) > 0),
    [rows],
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    if (sortField) {
      setSortField(null);
      setSortDirection('asc');
    }

    setRows((prev) => {
      const oldIndex = prev.findIndex((r) => r.id === active.id);
      const newIndex = prev.findIndex((r) => r.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  if (loading || permLoading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            {isEditing
              ? `Edit Timesheet${timesheetNumber != null ? ` ${formatTimesheetNumber(timesheetNumber)}` : ''}`
              : 'Weekly Timesheet'}
          </h1>
          {isEditing && (
            <div className="mt-1">
              <Badge variant={isRejected ? 'danger' : getStatusBadgeVariant(sheetStatus)}>
                {isRejected
                  ? sheetStatus === TimeSheetStatus.REJECTED_BY_PAYROLL
                    ? 'Rejected by Payroll'
                    : 'Rejected by Supervisor'
                  : TimeSheetStatusLabels[sheetStatus]}
              </Badge>
            </div>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => router.push('/timesheets')}>
          Back
        </Button>
      </div>

      <Card className="mb-4" padding="sm">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goToPrevWeek}
              disabled={isEditing}
              className={cn(
                'p-1.5 rounded-lg shrink-0',
                isEditing
                  ? 'text-border cursor-not-allowed'
                  : 'text-text-secondary active:bg-sidebar',
              )}
              aria-label="Previous week"
            >
              <svg
                className="h-5 w-5"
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
            </button>

            <p className="text-sm font-semibold text-text-primary">{formatWeekRange(weekMonday)}</p>

            {!isCurrentWeek && !isEditing && (
              <button
                type="button"
                onClick={() => setWeekMonday(currentMonday)}
                className="text-xs text-primary ml-1 shrink-0"
              >
                Current
              </button>
            )}
          </div>

          <div className="w-full sm:w-auto sm:min-w-[220px]">
            <DateInput
              label="Payroll Week Ending"
              value={toISODateString(weekEndingDate)}
              max={toISODateString(addDays(currentMonday, 6))}
              disabled={isEditing}
              onChange={(event) => handleWeekEndingChange(event.target.value)}
            />
          </div>
        </div>
      </Card>

      {isRejected && (
        <Card padding="md" className="mb-4 border-amber-300 bg-amber-50">
          <p className="text-sm font-semibold text-amber-800 mb-1">
            {sheetStatus === TimeSheetStatus.REJECTED_BY_PAYROLL
              ? 'Rejected by Payroll'
              : 'Rejected by Supervisor'}
          </p>
          <p className="text-sm text-amber-700">{sheetKickbackNote || 'No reason provided'}</p>
        </Card>
      )}

      {!isReadOnly && (!isEditing || sheetCreatorId === session?.user?.id) && (
        <div className="flex items-center justify-between px-1 py-3">
          <Button variant="outline" size="sm" onClick={addRow}>
            + Add Row
          </Button>
          <div className="flex items-center gap-2">
            {(!isEditing ||
              sheetStatus === TimeSheetStatus.PENDING ||
              sheetStatus === TimeSheetStatus.KICKED_BACK_TO_AUTHOR) && (
              <Button variant="outline" onClick={handleSaveDraft} loading={submitting}>
                Save Draft
              </Button>
            )}
            <Button
              onClick={isEditing ? () => handleResubmit() : () => handleSubmitTimesheet()}
              loading={submitting}
            >
              {isRejected ? 'Resubmit for Approval' : 'Submit for Approval'}
            </Button>
          </div>
        </div>
      )}

      <Card className="overflow-x-auto" padding="none">
        <table className="min-w-[1500px] border-separate border-spacing-0 text-sm table-fixed">
          <thead>
            <tr ref={setHeaderRowEl} className="bg-sidebar">
              <th
                className="border-b border-border px-1 py-2 w-8"
                style={getFreezeStyle(0, true)}
              />
              <SortableHeader
                label="Employee"
                field="employee"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-44 max-w-44"
                style={getFreezeStyle(1, true)}
              />
              <SortableHeader
                label="Job Number"
                field="job"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-36 max-w-36"
                style={getFreezeStyle(2, true)}
              />
              <th
                className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-48 max-w-48"
                style={getFreezeStyle(3, true)}
              >
                Job Name
              </th>
              <SortableHeader
                label="Shift"
                field="shift"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-28 max-w-28"
                style={getFreezeStyle(4, true)}
              >
                Shift Differential
              </SortableHeader>
              {canViewBenefits && (
                <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-36 bg-amber-50/50">
                  Benefits
                </th>
              )}
              {WEEKDAY_ORDER.map((weekday, index) => {
                const dayKey = SHORT_DAY_LABELS[weekday].toLowerCase() as SortField;
                return (
                  <SortableHeader
                    key={weekday}
                    label={SHORT_DAY_LABELS[weekday]}
                    field={dayKey}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    colSpan={3}
                    className={cn(
                      'border-b border-r border-border px-1 py-2 text-center font-semibold text-text-primary',
                      isWeekendDay(weekday) && 'bg-blue-50/60',
                    )}
                  >
                    <div>
                      <div>{SHORT_DAY_LABELS[weekday]}</div>
                      <div className="text-[10px] font-normal text-text-secondary">
                        {formatShortDate(addDays(weekMonday, index))}
                      </div>
                    </div>
                  </SortableHeader>
                );
              })}
              <SortableHeader
                label="Totals"
                field="total"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                colSpan={hasPtoRows ? 5 : 4}
                className="border-b border-l border-border px-2 py-2 text-center font-semibold text-text-primary"
              />
              <th className="border-b border-border px-1 py-2 w-8" />
            </tr>
            <tr className="bg-sidebar/50">
              <th className="border-b border-border" style={getFreezeStyle(0, true)} />
              {[1, 2, 3, 4].map((colIndex) => (
                <th
                  key={colIndex}
                  className="border-b border-r border-border px-1 py-0.5 text-center cursor-pointer select-none"
                  style={getFreezeStyle(colIndex, true)}
                  onClick={() =>
                    setFreezePoint((prev) => (prev >= colIndex ? colIndex - 1 : colIndex))
                  }
                  title={freezePoint >= colIndex ? 'Unfreeze column' : 'Freeze up to this column'}
                >
                  <svg
                    className={cn(
                      'h-3 w-3 mx-auto',
                      freezePoint >= colIndex
                        ? 'text-primary'
                        : 'text-text-secondary/30 hover:text-text-secondary',
                    )}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    {freezePoint >= colIndex ? (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                      />
                    ) : (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.5 10.5V6.75a4.5 4.5 0 119 0v3.75M3.75 21.75h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H3.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                      />
                    )}
                  </svg>
                </th>
              ))}
              {canViewBenefits && <th className="border-b border-r border-border bg-amber-50/30" />}
              {WEEKDAY_ORDER.map((weekday) => (
                <React.Fragment key={weekday}>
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
              {hasPtoRows && (
                <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
                  PTO
                </th>
              )}
              <th className="border-b border-border px-0.5 py-1 text-center text-[10px] font-medium text-text-secondary">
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
              items={sortedRows.map((r) => r.id)}
              strategy={verticalListSortingStrategy}
            >
              <tbody>
                {sortedRows.map((row, rowIndex) => {
                  const selectedJobMeta = row.projectId
                    ? jobMetadataByValue.get(row.projectId)
                    : undefined;
                  const isPtoRow = PTO_PROJECT_IDS.has(row.projectId);

                  return (
                    <SortableRow
                      key={row.id}
                      id={row.id}
                      disabled={sortField !== null}
                      freezePoint={freezePoint}
                    >
                      <td
                        className="border-b border-r border-border px-1 py-1.5 bg-white group-hover/row:bg-sidebar/20 transition-colors w-44 max-w-44 overflow-hidden"
                        style={getFreezeStyle(1, false)}
                      >
                        <SearchableSelect
                          options={employeeOptions}
                          value={row.employeeId}
                          onChange={(value) => {
                            if (value) void fetchPtoBalance(value);
                            updateRow(row.id, (existing) => ({
                              ...existing,
                              employeeId: value,
                            }));
                          }}
                          placeholder="Employee..."
                          disabled={isReadOnly}
                        />
                      </td>

                      <td
                        className="border-b border-r border-border px-1 py-1.5 bg-white group-hover/row:bg-sidebar/20 transition-colors w-36 max-w-36 overflow-hidden"
                        style={getFreezeStyle(2, false)}
                      >
                        <SearchableSelect
                          options={getJobOptions(row.employeeId)}
                          value={row.projectId}
                          onChange={(value) =>
                            updateRow(row.id, (existing) => ({ ...existing, projectId: value }))
                          }
                          placeholder="Job number..."
                          disabled={isReadOnly}
                        />
                      </td>

                      <td
                        className="border-b border-r border-border px-2 py-1.5 text-text-primary bg-white group-hover/row:bg-sidebar/20 transition-colors w-48 max-w-48 overflow-hidden"
                        style={getFreezeStyle(3, false)}
                      >
                        <span className={cn('text-xs', !selectedJobMeta && 'text-text-secondary')}>
                          {selectedJobMeta?.jobName ?? '-'}
                        </span>
                      </td>

                      <td
                        className="border-b border-r border-border px-1 py-1.5 bg-white group-hover/row:bg-sidebar/20 transition-colors w-28 max-w-28 overflow-hidden"
                        style={getFreezeStyle(4, false)}
                      >
                        <SearchableSelect
                          options={shiftOptions}
                          value={row.shift}
                          onChange={(val) =>
                            updateRow(row.id, (existing) => ({
                              ...existing,
                              shift: val as ShiftType,
                            }))
                          }
                          placeholder="Shift..."
                          disabled={isReadOnly}
                        />
                      </td>

                      {canViewBenefits && (
                        <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20">
                          <SearchableSelect
                            options={[
                              { value: '', label: '—' },
                              ...benefitsList.map((b) => ({ value: b.id, label: b.title })),
                            ]}
                            value={row.benefitsId ?? ''}
                            onChange={(val) =>
                              updateRow(row.id, (existing) => ({
                                ...existing,
                                benefitsId: val || null,
                              }))
                            }
                            placeholder="—"
                            disabled={isReadOnly}
                          />
                        </td>
                      )}

                      {WEEKDAY_ORDER.map((weekday, dayIdx) => (
                        <React.Fragment key={weekday}>
                          {isPtoRow ? (
                            <td
                              colSpan={3}
                              className="border-b border-r border-border px-0.5 py-1 text-center"
                            >
                              <HoursInput
                                value={row.days[weekday].st}
                                onChange={(value) => updateDayHours(row.id, weekday, 'st', value)}
                                disabled={isReadOnly}
                                title="PTO hours"
                                isWeekend={isWeekendDay(weekday)}
                                rowIdx={rowIndex}
                                colIdx={dayIdx * 3}
                              />
                            </td>
                          ) : (
                            <>
                              <td className="border-b border-border px-0.5 py-1 text-center">
                                <HoursInput
                                  value={row.days[weekday].st}
                                  onChange={(value) => updateDayHours(row.id, weekday, 'st', value)}
                                  disabled={isReadOnly}
                                  isWeekend={isWeekendDay(weekday)}
                                  rowIdx={rowIndex}
                                  colIdx={dayIdx * 3}
                                />
                              </td>
                              <td className="border-b border-border px-0.5 py-1 text-center">
                                <HoursInput
                                  value={row.days[weekday].ot}
                                  onChange={(value) => updateDayHours(row.id, weekday, 'ot', value)}
                                  disabled={isReadOnly}
                                  isWeekend={isWeekendDay(weekday)}
                                  rowIdx={rowIndex}
                                  colIdx={dayIdx * 3 + 1}
                                />
                              </td>
                              <td className="border-b border-r border-border px-0.5 py-1 text-center">
                                <HoursInput
                                  value={row.days[weekday].dt}
                                  onChange={(value) => updateDayHours(row.id, weekday, 'dt', value)}
                                  disabled={isReadOnly}
                                  isWeekend={isWeekendDay(weekday)}
                                  rowIdx={rowIndex}
                                  colIdx={dayIdx * 3 + 2}
                                />
                              </td>
                            </>
                          )}
                        </React.Fragment>
                      ))}

                      {(() => {
                        const totals = rowTotalByType(row);
                        const hasHours = totals.st > 0 || totals.ot > 0 || totals.dt > 0;
                        const rowGrandTotal = totals.st + totals.ot + totals.dt + totals.pto;
                        return (
                          <>
                            <td className="border-b border-l border-border px-1 py-1 text-center font-semibold text-text-primary text-sm">
                              {isPtoRow ? '-' : hasHours && totals.st > 0 ? totals.st : '-'}
                            </td>
                            <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-sm">
                              {isPtoRow ? '-' : hasHours && totals.ot > 0 ? totals.ot : '-'}
                            </td>
                            <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-sm">
                              {isPtoRow ? '-' : hasHours && totals.dt > 0 ? totals.dt : '-'}
                            </td>
                            {hasPtoRows && (
                              <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-sm">
                                {totals.pto > 0 ? totals.pto : '-'}
                              </td>
                            )}
                            <td className="border-b border-border px-1 py-1 text-center font-bold text-text-primary text-sm">
                              {rowGrandTotal > 0 ? rowGrandTotal : '-'}
                            </td>
                          </>
                        );
                      })()}

                      <td className="border-b border-border px-1 py-1 text-center">
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            className="flex h-10 w-10 items-center justify-center rounded text-text-secondary hover:text-danger hover:bg-red-50 text-2xl leading-none font-bold transition-colors"
                            title="Remove row"
                          >
                            &times;
                          </button>
                        )}
                      </td>
                    </SortableRow>
                  );
                })}
              </tbody>
            </SortableContext>
          </DndContext>
        </table>
      </Card>

      {isReadOnly && (
        <Card padding="sm" className="mt-4">
          <p className="text-sm text-center text-primary">
            {sheetStatus === TimeSheetStatus.SUBMITTED
              ? 'This timesheet has been submitted and is pending approval. It cannot be edited.'
              : 'This timesheet has been approved and is read-only.'}
          </p>
        </Card>
      )}

      {/* PTO Exceeded Warning Dialog */}
      <Dialog
        open={ptoWarningOpen}
        onClose={() => setPtoWarningOpen(false)}
        title="PTO Balance Exceeded"
      >
        <div className="space-y-3">
          <p className="text-sm text-text-secondary">
            The following PTO balances have been exceeded. Please correct or submit anyway.
          </p>
          <div className="space-y-2">
            {ptoWarningDetails.map((detail, idx) => (
              <div
                key={`${detail.employeeId}-${detail.ptoType}-${idx}`}
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2"
              >
                <p className="text-sm font-semibold text-red-800">{detail.employeeName}</p>
                <p className="text-sm text-red-700">
                  {detail.ptoType.charAt(0).toUpperCase() + detail.ptoType.slice(1)} PTO exceeded by{' '}
                  <span className="font-bold">{detail.exceeded}h</span>
                </p>
                <p className="text-xs text-red-600">
                  Allocated: {detail.allocated}h | Used: {detail.used}h
                </p>
              </div>
            ))}
          </div>
          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setPtoWarningOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button className="flex-1" onClick={handleForceSubmit} loading={submitting}>
              Submit Anyway
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
