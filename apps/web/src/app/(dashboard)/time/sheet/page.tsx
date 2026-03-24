'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { getFullName } from '@spectra/shared';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useToast } from '@/components/ui/toast';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/lib/permissions-context';
import { useSession } from '@/lib/auth-client';
import type {
  TimeSheetResponse,
  ApiSuccessResponse,
  ProjectListItem,
  EmployeeLookupItem,
  PtoBalance,
  PtoExceededDetail,
  PtoExceededWarningResponse,
  WeekdayType,
  ShiftType,
  CreateTimeEntryRequest,
} from '@spectra/shared';
import {
  Weekday,
  Shift,
  ShiftLabels,
  MAX_TIME_ENTRY_HOURS,
  PERMISSIONS,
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

function toISODateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// --- PTO options ---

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

const PTO_PROJECT_IDS: Set<string> = new Set(PTO_OPTIONS.map((o) => o.value));

// --- Grid types ---

interface DayCellHours {
  st: number;
  ot: number;
  dt: number;
}

interface GridRow {
  id: string;
  employeeId: string;
  projectId: string;
  shift: ShiftType;
  days: Record<WeekdayType, DayCellHours>;
  homeBaseId: string | null;
  payClassificationId: string | null;
  benefitsId: string | null;
  additionalHourlyRate: number | null;
}

function emptyDayCellHours(): DayCellHours {
  return { st: 0, ot: 0, dt: 0 };
}

function createEmptyRow(): GridRow {
  const days: Record<string, DayCellHours> = {};
  for (const wd of WEEKDAY_ORDER) {
    days[wd] = emptyDayCellHours();
  }
  return {
    id: crypto.randomUUID(),
    employeeId: '',
    projectId: '',
    shift: Shift.FIRST as ShiftType,
    days: days as Record<WeekdayType, DayCellHours>,
    homeBaseId: null,
    payClassificationId: null,
    benefitsId: null,
    additionalHourlyRate: null,
  };
}

function rowTotal(row: GridRow): number {
  let total = 0;
  for (const wd of WEEKDAY_ORDER) {
    const d = row.days[wd];
    total += d.st + d.ot + d.dt;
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
      pto += row.days[wd].st;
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

function isWeekendDay(wd: WeekdayType): boolean {
  return wd === Weekday.SATURDAY || wd === Weekday.SUNDAY;
}

function getPtoOption(projectId: string | null | undefined) {
  return PTO_OPTIONS.find((option) => option.value === projectId);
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

// --- Compact number input ---

function HoursInput({
  value,
  onChange,
  disabled = false,
  title,
  isWeekend = false,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  title?: string;
  isWeekend?: boolean;
}) {
  return (
    <input
      type="number"
      min={0}
      max={MAX_TIME_ENTRY_HOURS}
      step={0.25}
      value={disabled ? '' : value || ''}
      placeholder={disabled ? '-' : '0'}
      title={title}
      disabled={disabled}
      onChange={(e) => {
        if (disabled) return;
        const parsed = parseFloat(e.target.value);
        onChange(isNaN(parsed) ? 0 : clampHours(parsed));
      }}
      className={cn(
        'w-12 rounded border border-border bg-white px-1 py-0.5 text-center text-xs text-text-primary',
        'focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary',
        '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
        !disabled && isWeekend && 'bg-blue-50/50 border-blue-200',
      )}
    />
  );
}

// --- Sortable table row ---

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

// =============================================================================
// Main Page Component
// =============================================================================

export default function TimeSheetFormPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sheetId = searchParams.get('id');
  const weekStartParam = searchParams.get('weekStart');
  const isEditing = !!sheetId;

  const { addToast } = useToast();
  const { data: session } = useSession();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sheetCreatorId, setSheetCreatorId] = useState<string | null>(null);

  // Reference data
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);

  // Sheet metadata (when editing)
  const [sheetStatus, setSheetStatus] = useState<string | null>(null);
  const [kickbackNote, setKickbackNote] = useState<string | null>(null);
  const [timesheetNumber, setTimesheetNumber] = useState<number | null>(null);

  // Week selector
  const [weekMonday, setWeekMonday] = useState<Date>(() => {
    if (weekStartParam) {
      const d = new Date(`${weekStartParam}T12:00:00`);
      return Number.isNaN(d.getTime()) ? getMonday(new Date()) : getMonday(d);
    }
    return getMonday(new Date());
  });

  // Grid rows
  const [rows, setRows] = useState<GridRow[]>([createEmptyRow()]);
  const [ptoBal, setPtoBal] = useState<Record<string, PtoBalance>>({});

  // Sorting state
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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

  // PTO exceeded warning state
  const [ptoWarningOpen, setPtoWarningOpen] = useState(false);
  const [ptoWarningDetails, setPtoWarningDetails] = useState<PtoExceededDetail[]>([]);
  const [pendingSheetId, setPendingSheetId] = useState<string | null>(null);
  const { hasAnyPermission: ctxHasAnyPermission, isWorkspaceOwner } = usePermissions();
  const canSeeEmployeeNumbers =
    isWorkspaceOwner ||
    ctxHasAnyPermission([PERMISSIONS.PROJECTS_CREATE_EDIT, PERMISSIONS.PAYROLL_VIEW]);

  // Read-only state (submitted or approved sheets — only editable when PENDING, KICKED_BACK, or REJECTED)
  const isReadOnly =
    sheetStatus === 'SUBMITTED' ||
    sheetStatus === 'APPROVED_BY_SUPERVISOR' ||
    sheetStatus === 'APPROVED_BY_PAYROLL';
  const isRejected =
    sheetStatus === 'KICKED_BACK_TO_AUTHOR' ||
    sheetStatus === 'REJECTED_BY_PAYROLL' ||
    (sheetStatus === 'PENDING' && kickbackNote != null);

  // --- Data fetching ---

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

  const loadSheetIntoGrid = useCallback(
    (sheet: TimeSheetResponse) => {
      // Group entries by employee+project+shift to build grid rows
      const rowMap = new Map<string, GridRow>();
      for (const entry of sheet.entries) {
        const isPto =
          entry.ptoVacationHours > 0 ||
          entry.ptoHolidayHours > 0 ||
          entry.ptoSickHours > 0 ||
          entry.ptoPersonalHours > 0;

        let projectId: string;
        if (isPto && !entry.projectId) {
          if (entry.ptoVacationHours > 0) projectId = 'PTO_VACATION';
          else if (entry.ptoHolidayHours > 0) projectId = 'PTO_HOLIDAY';
          else if (entry.ptoSickHours > 0) projectId = 'PTO_SICK';
          else projectId = 'PTO_PERSONAL';
        } else {
          projectId = entry.projectId ? String(entry.projectId) : '';
        }

        const key = `${entry.employeeId}-${projectId}-${entry.shift}`;
        let row = rowMap.get(key);
        if (!row) {
          row = createEmptyRow();
          row.employeeId = String(entry.employeeId);
          row.projectId = projectId;
          row.shift = entry.shift;
          row.homeBaseId = entry.homeBaseId ?? null;
          row.payClassificationId = entry.payClassificationId ?? null;
          row.benefitsId = entry.benefitsId ?? null;
          row.additionalHourlyRate = entry.additionalHourlyRate ?? null;
          rowMap.set(key, row);
        } else {
          // Take payroll fields from the first entry that has them
          if (!row.homeBaseId && entry.homeBaseId) row.homeBaseId = entry.homeBaseId;
          if (!row.payClassificationId && entry.payClassificationId)
            row.payClassificationId = entry.payClassificationId;
          if (!row.benefitsId && entry.benefitsId) row.benefitsId = entry.benefitsId;
          if (row.additionalHourlyRate == null && entry.additionalHourlyRate != null)
            row.additionalHourlyRate = entry.additionalHourlyRate;
        }

        const wd = entry.weekday;
        if (isPto && !entry.projectId) {
          const ptoHours =
            entry.ptoVacationHours +
            entry.ptoHolidayHours +
            entry.ptoSickHours +
            entry.ptoPersonalHours;
          row.days[wd].st = ptoHours;
        } else {
          row.days[wd].st = entry.standardTimeHours;
          row.days[wd].ot = entry.overtimeHours;
          row.days[wd].dt = entry.doubleTimeHours;
        }
      }

      const newRows = Array.from(rowMap.values());
      setRows(newRows.length > 0 ? newRows : [createEmptyRow()]);

      // Fetch PTO balances for all employees in the sheet
      const empIds = [...new Set(newRows.map((r) => r.employeeId).filter(Boolean))];
      for (const empId of empIds) {
        void fetchPtoBalance(empId);
      }
    },
    [fetchPtoBalance],
  );

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [projectsRes, employeesRes] = await Promise.all([
          apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
          apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        ]);
        setProjects(projectsRes.data);
        setEmployees(employeesRes.data);

        // If editing, load the sheet
        if (sheetId) {
          const res = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
            `/api/time-sheets/${sheetId}`,
          );
          const sheet = res.data;
          setSheetStatus(sheet.status);
          setTimesheetNumber(sheet.timesheetNumber ?? null);
          setKickbackNote(sheet.kickbackNote ?? null);
          setSheetCreatorId(sheet.createdByUserId);
          setWeekMonday(getMonday(new Date(`${sheet.weekStartDate.slice(0, 10)}T12:00:00`)));
          loadSheetIntoGrid(sheet);
        }
        // Reset PTO warning state when data is loaded/reloaded
        setPendingSheetId(null);
        setPtoWarningOpen(false);
        setPtoWarningDetails([]);
      } catch {
        addToast('error', 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };
    void fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetId]);

  // Fetch PTO balances for employees in rows
  useEffect(() => {
    for (const row of rows) {
      if (row.employeeId && !ptoBal[row.employeeId]) {
        void fetchPtoBalance(row.employeeId);
      }
    }
  }, [rows, ptoBal, fetchPtoBalance]);

  // --- Week navigation ---

  const currentMonday = getMonday(new Date());
  const isCurrentWeek = weekMonday.getTime() === currentMonday.getTime();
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
  const goToThisWeek = () => {
    if (isEditing) return;
    setWeekMonday(currentMonday);
  };

  const handleWeekEndingChange = (value: string) => {
    if (isEditing) return;
    const parsed = new Date(`${value}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return;
    const mondayForWeekEnding = getMonday(parsed);
    setWeekMonday(mondayForWeekEnding > currentMonday ? currentMonday : mondayForWeekEnding);
  };

  // --- Grid row mutations ---

  const updateRow = (rowId: string, updater: (row: GridRow) => GridRow) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? updater(r) : r)));
  };

  const updateDayHours = (
    rowId: string,
    wd: WeekdayType,
    field: keyof DayCellHours,
    value: number,
  ) => {
    updateRow(rowId, (r) => ({
      ...r,
      days: {
        ...r.days,
        [wd]: { ...r.days[wd], [field]: value },
      },
    }));
  };

  const addRow = () => {
    setRows((prev) => [...prev, createEmptyRow()]);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== rowId);
      return next.length === 0 ? [createEmptyRow()] : next;
    });
  };

  // --- Submit handler ---

  const buildEntries = (): CreateTimeEntryRequest[] => {
    const entries: CreateTimeEntryRequest[] = [];

    for (const row of rows) {
      if (!row.employeeId || !row.projectId) continue;

      const isPto = PTO_PROJECT_IDS.has(row.projectId);
      const ptoOption = getPtoOption(row.projectId);

      for (let i = 0; i < WEEKDAY_ORDER.length; i++) {
        const wd = WEEKDAY_ORDER[i];
        const d = row.days[wd];

        let st = d.st,
          ot = d.ot,
          dt = d.dt;
        let ptoVac = 0,
          ptoHol = 0,
          ptoSick = 0,
          ptoPers = 0;

        if (isPto && ptoOption) {
          const ptoHours = st;
          st = 0;
          ot = 0;
          dt = 0;
          if (ptoOption.field === 'ptoVacationHours') ptoVac = ptoHours;
          if (ptoOption.field === 'ptoHolidayHours') ptoHol = ptoHours;
          if (ptoOption.field === 'ptoSickHours') ptoSick = ptoHours;
          if (ptoOption.field === 'ptoPersonalHours') ptoPers = ptoHours;
        }

        const hasHours =
          st > 0 || ot > 0 || dt > 0 || ptoVac > 0 || ptoHol > 0 || ptoSick > 0 || ptoPers > 0;

        if (!hasHours) continue;

        const dateForDay = addDays(weekMonday, i);

        entries.push({
          projectId: isPto ? null : parseInt(row.projectId, 10),
          employeeId: parseInt(row.employeeId, 10),
          date: toISODateString(dateForDay),
          weekday: wd,
          shift: row.shift,
          standardTimeHours: st,
          overtimeHours: ot,
          doubleTimeHours: dt,
          ptoVacationHours: ptoVac,
          ptoHolidayHours: ptoHol,
          ptoSickHours: ptoSick,
          ptoPersonalHours: ptoPers,
          homeBaseId: row.homeBaseId,
          payClassificationId: row.payClassificationId,
          benefitsId: row.benefitsId,
          additionalHourlyRate: row.additionalHourlyRate,
        });
      }
    }

    return entries;
  };

  const handleSubmit = async (forceSubmit = false, existingSheetId?: string) => {
    const entries = buildEntries();

    if (entries.length === 0) {
      addToast('error', 'Enter hours for at least one day');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && sheetId) {
        // Resubmit: update entries then submit
        const updateEntries = entries.map((entry) => ({
          ...entry,
          shift: entry.shift ?? (Shift.FIRST as ShiftType),
        }));

        // Get existing entry IDs for deletion
        const sheetRes = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
          `/api/time-sheets/${sheetId}`,
        );
        const existingEntryIds = sheetRes.data.entries.map((e) => e.id);

        await apiPut(`/api/time-sheets/${sheetId}`, {
          entries: updateEntries,
          deletedEntryIds: existingEntryIds,
        });

        const submitRes = await apiPost<
          ApiSuccessResponse<TimeSheetResponse> | PtoExceededWarningResponse
        >(`/api/time-sheets/${sheetId}/submit`, forceSubmit ? { forceSubmit: true } : {});

        if ('warning' in submitRes && submitRes.warning === 'ptoExceeded') {
          setPendingSheetId(sheetId);
          setPtoWarningDetails(submitRes.details);
          setPtoWarningOpen(true);
          return;
        }

        addToast(
          'success',
          isRejected ? 'Time sheet resubmitted for approval' : 'Time sheet submitted for approval',
        );
      } else {
        // Create new sheet (or update a previously created one if user cancelled a PTO warning)
        const priorSheetId = existingSheetId ?? pendingSheetId;
        let sheetIdToSubmit: string;

        if (priorSheetId) {
          // A sheet was previously created but user cancelled the PTO warning and edited entries.
          // Update the existing sheet instead of creating a new one to avoid orphaned sheets
          // with stale PTO data that would cause false PTO exceeded warnings.
          const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
            `/api/time-sheets/${priorSheetId}`,
          );
          const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

          const updateEntries = entries.map((entry) => ({
            ...entry,
            shift: entry.shift ?? (Shift.FIRST as ShiftType),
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
              entries,
            })
          ).data.id;
        }

        const submitRes = await apiPost<
          ApiSuccessResponse<TimeSheetResponse> | PtoExceededWarningResponse
        >(`/api/time-sheets/${sheetIdToSubmit}/submit`, forceSubmit ? { forceSubmit: true } : {});

        if ('warning' in submitRes && submitRes.warning === 'ptoExceeded') {
          setPendingSheetId(sheetIdToSubmit);
          setPtoWarningDetails(submitRes.details);
          setPtoWarningOpen(true);
          return;
        }

        setPendingSheetId(null);
        addToast('success', 'Time sheet submitted for approval');
      }

      router.push('/time');
    } catch {
      addToast(
        'error',
        isEditing ? 'Failed to resubmit time sheet' : 'Failed to submit time sheet',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForceSubmit = async () => {
    if (!pendingSheetId) return;
    setPtoWarningOpen(false);
    await handleSubmit(true, isEditing ? undefined : pendingSheetId);
  };

  const handleSaveDraft = async () => {
    const entries = buildEntries();

    if (entries.length === 0) {
      addToast('error', 'Enter hours for at least one day');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && sheetId) {
        // Update existing draft
        const sheetRes = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
          `/api/time-sheets/${sheetId}`,
        );
        const existingEntryIds = sheetRes.data.entries.map((e) => e.id);

        const updateEntries = entries.map((entry) => ({
          ...entry,
          shift: entry.shift ?? (Shift.FIRST as ShiftType),
        }));

        await apiPut(`/api/time-sheets/${sheetId}`, {
          entries: updateEntries,
          deletedEntryIds: existingEntryIds,
        });
      } else {
        // Create new draft without submitting
        const priorSheetId = pendingSheetId;

        if (priorSheetId) {
          const existingSheet = await apiGet<ApiSuccessResponse<TimeSheetResponse>>(
            `/api/time-sheets/${priorSheetId}`,
          );
          const existingEntryIds = existingSheet.data.entries.map((e) => e.id);

          const updateEntries = entries.map((entry) => ({
            ...entry,
            shift: entry.shift ?? (Shift.FIRST as ShiftType),
          }));

          await apiPut(`/api/time-sheets/${priorSheetId}`, {
            entries: updateEntries,
            deletedEntryIds: existingEntryIds.length > 0 ? existingEntryIds : undefined,
          });
        } else {
          await apiPost<ApiSuccessResponse<TimeSheetResponse>>('/api/time-sheets', {
            weekStartDate: toISODateString(weekMonday),
            entries,
          });
        }
      }

      addToast('success', 'Draft saved');
      router.push('/time');
    } catch {
      addToast('error', 'Failed to save draft');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Build select options ---

  const employeeOptions = useMemo(
    () =>
      employees.map((e) => ({
        value: String(e.id),
        label: canSeeEmployeeNumbers ? `${getFullName(e)} (${e.employeeNumber})` : getFullName(e),
      })),
    [employees, canSeeEmployeeNumbers],
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => p.jobStatus === 'ACTIVE'),
    [projects],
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
      const projectJobOptions = activeProjects.map((p) => ({
        value: String(p.id),
        label: p.jobNumber,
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
    for (const p of activeProjects) {
      map.set(String(p.id), { jobName: p.name, isPto: false });
    }
    for (const pto of PTO_OPTIONS) {
      map.set(pto.value, { jobName: pto.jobName, isPto: true });
    }
    return map;
  }, [activeProjects]);

  const shiftOptions = useMemo(
    () => Object.entries(ShiftLabels).map(([value, label]) => ({ value, label })),
    [],
  );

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

    if (sortField !== null) {
      setSortField(null);
      setSortDirection('asc');
    }

    setRows((prev) => {
      const oldIndex = prev.findIndex((r) => r.id === active.id);
      const newIndex = prev.findIndex((r) => r.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  // --- Render ---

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
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => router.push('/time')}>
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-text-primary">
              {isEditing ? 'Edit Timesheet' : 'New Timesheet'}
              {isEditing && timesheetNumber != null && (
                <span className="ml-2 text-lg font-normal text-text-secondary">
                  {formatTimesheetNumber(timesheetNumber)}
                </span>
              )}
            </h1>
            {isEditing && sheetStatus && (
              <div className="flex items-center gap-2 mt-1">
                <Badge
                  variant={
                    isRejected
                      ? 'danger'
                      : sheetStatus === 'APPROVED_BY_PAYROLL'
                        ? 'success'
                        : sheetStatus === 'APPROVED_BY_SUPERVISOR'
                          ? 'primary'
                          : sheetStatus === 'SUBMITTED'
                            ? 'warning'
                            : 'default'
                  }
                >
                  {isRejected
                    ? sheetStatus === 'REJECTED_BY_PAYROLL'
                      ? 'Rejected by Payroll'
                      : 'Rejected by Supervisor'
                    : sheetStatus === 'APPROVED_BY_PAYROLL'
                      ? 'Approved by Payroll'
                      : sheetStatus === 'APPROVED_BY_SUPERVISOR'
                        ? 'Approved by Supervisor'
                        : sheetStatus === 'SUBMITTED'
                          ? 'Submitted'
                          : 'Draft'}
                </Badge>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rejection reason banner */}
      {isRejected && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3">
          <p className="text-sm text-red-800">
            <span className="font-semibold">Reason for rejection:</span>{' '}
            {kickbackNote || 'No reason provided'}
          </p>
        </div>
      )}

      {/* Read-only notice */}
      {isReadOnly && (
        <Card className="mb-4">
          <p className="text-sm text-text-secondary">
            {sheetStatus === 'SUBMITTED'
              ? 'This timesheet has been submitted and is pending approval. It cannot be edited.'
              : 'This timesheet has been approved and is read-only.'}
          </p>
        </Card>
      )}

      {/* Week selector */}
      <Card className="mb-6" padding="md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={goToPrevWeek}
              disabled={isEditing}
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
              disabled={isCurrentWeek || isEditing}
              aria-label="Next week"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </Button>
            {!isCurrentWeek && !isEditing && (
              <Button variant="ghost" size="sm" onClick={goToThisWeek}>
                This Week
              </Button>
            )}
          </div>

          <div className="min-w-[200px]">
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Payroll Week Ending
            </label>
            <input
              type="date"
              value={toISODateString(weekEndingDate)}
              max={toISODateString(addDays(currentMonday, 6))}
              onChange={(e) => handleWeekEndingChange(e.target.value)}
              disabled={isEditing}
              className={cn(
                'w-full rounded border border-border bg-white px-3 py-1.5 text-sm text-text-primary',
                'focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary',
                isEditing && 'opacity-50 cursor-not-allowed',
              )}
            />
          </div>
        </div>
      </Card>

      {/* Grid actions */}
      {!isReadOnly && (!isEditing || sheetCreatorId === session?.user?.id) && (
        <div className="flex items-center justify-between px-1 py-3">
          <Button variant="outline" size="sm" onClick={addRow}>
            + Add Row
          </Button>
          <div className="flex items-center gap-2">
            {(!isEditing ||
              sheetStatus === 'PENDING' ||
              sheetStatus === 'KICKED_BACK_TO_AUTHOR') && (
              <Button
                variant="outline"
                size="md"
                onClick={handleSaveDraft}
                loading={submitting}
                disabled={submitting}
              >
                Save Draft
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={() => handleSubmit()}
              loading={submitting}
              disabled={submitting}
            >
              {isRejected ? 'Resubmit for Approval' : 'Submit for Approval'}
            </Button>
          </div>
        </div>
      )}

      {/* Entry grid */}
      <Card className="mb-6 overflow-x-auto" padding="none">
        <table className="min-w-[1450px] border-separate border-spacing-0 text-xs table-fixed">
          <thead>
            {/* Top header: day labels with dates */}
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
                label="Shift Differential"
                field="shift"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-28 max-w-28"
                style={getFreezeStyle(4, true)}
              >
                Shift Differential
              </SortableHeader>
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
                colSpan={hasPtoRows ? 5 : 4}
                className="border-b border-l border-border px-2 py-2 text-center font-semibold text-text-primary"
              />
              <th className="border-b border-border px-1 py-2 w-8" />
            </tr>
            {/* Sub-header: ST/OT/DT per day + lock icons */}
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
                {sortedRows.map((row) => {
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
                          size="sm"
                          options={employeeOptions}
                          value={row.employeeId}
                          onChange={(val) => {
                            if (val) void fetchPtoBalance(val);
                            updateRow(row.id, (r) => ({ ...r, employeeId: val }));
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
                          size="sm"
                          options={getJobOptions(row.employeeId)}
                          value={row.projectId}
                          onChange={(val) => updateRow(row.id, (r) => ({ ...r, projectId: val }))}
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
                          size="sm"
                          options={shiftOptions}
                          value={row.shift}
                          onChange={(val) =>
                            updateRow(row.id, (r) => ({
                              ...r,
                              shift: val as ShiftType,
                            }))
                          }
                          placeholder="Shift..."
                          disabled={isReadOnly}
                        />
                      </td>
                      {WEEKDAY_ORDER.map((wd) => (
                        <React.Fragment key={wd}>
                          {isPtoRow ? (
                            <td
                              colSpan={3}
                              className="border-b border-r border-border px-0.5 py-1 text-center"
                            >
                              <HoursInput
                                value={row.days[wd].st}
                                onChange={(v) => updateDayHours(row.id, wd, 'st', v)}
                                title="PTO hours"
                                disabled={isReadOnly}
                              />
                            </td>
                          ) : (
                            <>
                              <td className="border-b border-border px-0.5 py-1 text-center">
                                <HoursInput
                                  value={row.days[wd].st}
                                  onChange={(v) => updateDayHours(row.id, wd, 'st', v)}
                                  isWeekend={isWeekendDay(wd)}
                                  disabled={isReadOnly}
                                />
                              </td>
                              <td className="border-b border-border px-0.5 py-1 text-center">
                                <HoursInput
                                  value={row.days[wd].ot}
                                  onChange={(v) => updateDayHours(row.id, wd, 'ot', v)}
                                  isWeekend={isWeekendDay(wd)}
                                  disabled={isReadOnly}
                                />
                              </td>
                              <td className="border-b border-r border-border px-0.5 py-1 text-center">
                                <HoursInput
                                  value={row.days[wd].dt}
                                  onChange={(v) => updateDayHours(row.id, wd, 'dt', v)}
                                  isWeekend={isWeekendDay(wd)}
                                  disabled={isReadOnly}
                                />
                              </td>
                            </>
                          )}
                        </React.Fragment>
                      ))}
                      {(() => {
                        const totals = rowTotalByType(row);
                        const hasHours =
                          totals.st > 0 || totals.ot > 0 || totals.dt > 0 || totals.pto > 0;
                        const rowTotalHours = totals.st + totals.ot + totals.dt + totals.pto;
                        return (
                          <>
                            <td className="border-b border-l border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                              {hasHours && totals.st > 0 ? totals.st : '-'}
                            </td>
                            <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                              {hasHours && totals.ot > 0 ? totals.ot : '-'}
                            </td>
                            <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                              {hasHours && totals.dt > 0 ? totals.dt : '-'}
                            </td>
                            {hasPtoRows && (
                              <td className="border-b border-border px-1 py-1 text-center font-semibold text-text-primary text-xs">
                                {totals.pto > 0 ? totals.pto : '-'}
                              </td>
                            )}
                            <td className="border-b border-border px-1 py-1 text-center font-bold text-text-primary text-xs">
                              {rowTotalHours > 0 ? rowTotalHours : '-'}
                            </td>
                          </>
                        );
                      })()}
                      <td className="border-b border-border px-1 py-1 text-center">
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            className="flex h-8 w-8 items-center justify-center rounded text-text-secondary hover:text-danger hover:bg-red-50 text-xl leading-none font-bold transition-colors"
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
            <Button
              variant="primary"
              className="flex-1"
              onClick={handleForceSubmit}
              loading={submitting}
            >
              Submit Anyway
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
