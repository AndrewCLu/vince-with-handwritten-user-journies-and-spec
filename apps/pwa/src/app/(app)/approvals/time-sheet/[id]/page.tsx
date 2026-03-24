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
import { usePermissions } from '@/lib/permissions-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { PageLoading } from '@/components/ui/loading';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import type {
  TimeSheetResponse,
  TimeSheetEntryResponse,
  ApiSuccessResponse,
  PtoBalance,
  PtoExceededDetail,
  WeekdayType,
  ShiftType,
  EmployeeBasicInfo,
  EmployeeSummaryEntry,
} from '@spectra/shared';
import {
  Weekday,
  Shift,
  ShiftLabels,
  TimeSheetStatus,
  TimeSheetStatusLabels,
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
  jobStatus: string;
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
  if (status === 'REJECTED_BY_PAYROLL' || status === 'KICKED_BACK_TO_AUTHOR') return 'danger';
  if (status === 'APPROVED_BY_PAYROLL') return 'success';
  if (status === 'APPROVED_BY_SUPERVISOR') return 'primary';
  if (status === 'SUBMITTED') return 'warning';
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
          row.days[wd] = {
            ...row.days[wd],
            entryId: entry.id,
            [type]: hours,
          };
        }
      }
    } else {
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

// --- Sorting types ---

type SortField =
  | 'employee'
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

// --- Table components ---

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
  className: rowClassName,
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
      className={cn('hover:bg-sidebar/20 transition-colors', rowClassName)}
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
  className: inputClassName,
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
        inputClassName,
      )}
    />
  );
}

export default function TimeSheetApprovalPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { addToast } = useToast();
  const {
    isWorkspaceOwner,
    hasPermission,
    isSupervisor: ctxIsSupervisor,
    employeeId: currentEmployeeId,
    loading: permLoading,
  } = usePermissions();
  const sheetId = params.id;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sheet, setSheet] = useState<TimeSheetResponse | null>(null);
  const [rows, setRows] = useState<GridRow[]>([]);
  const [homeBases, setHomeBases] = useState<HomeBaseOption[]>([]);
  const [payClassifications, setPayClassifications] = useState<PayClassificationOption[]>([]);
  const [benefitsList, setBenefitsList] = useState<BenefitsOption[]>([]);
  const [projectsList, setProjectsList] = useState<ProjectOption[]>([]);
  const [employeesList, setEmployeesList] = useState<EmployeeBasicInfo[]>([]);
  const [newRowCounter, setNewRowCounter] = useState(0);
  const [isPayroll, setIsPayroll] = useState(false);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [canViewBenefits, setCanViewBenefits] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ApprovalViewMode>('sheet');
  const [ptoBal, setPtoBal] = useState<Record<string, PtoBalance>>({});
  const [ptoExceededDetails, setPtoExceededDetails] = useState<PtoExceededDetail[]>([]);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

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
      const [sheetRes, hbRes, pcRes, bRes, projRes, empRes] = await Promise.all([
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
        apiGet<ApiSuccessResponse<ProjectOption[]>>('/api/projects').catch(() => ({
          data: [] as ProjectOption[],
        })),
        apiGet<ApiSuccessResponse<EmployeeBasicInfo[]>>('/api/employees/basic-info').catch(() => ({
          data: [] as EmployeeBasicInfo[],
        })),
      ]);
      setSheet(sheetRes.data);
      setRows(buildGridRows(sheetRes.data.entries));
      setPtoExceededDetails(sheetRes.data.ptoExceededDetails ?? []);
      setHomeBases(hbRes.data);
      setPayClassifications(pcRes.data);
      setBenefitsList(bRes.data);
      setProjectsList(projRes.data);
      setEmployeesList(empRes.data);
      const payrollUser = isWorkspaceOwner || hasPermission(PERMISSIONS.PAYROLL_VIEW);
      setIsPayroll(payrollUser);
      setIsSupervisor(
        !payrollUser && (ctxIsSupervisor || hasPermission(PERMISSIONS.TIMESHEETS_APPROVE)),
      );
      setCanViewBenefits(
        isWorkspaceOwner ||
          hasPermission(PERMISSIONS.TIMESHEETS_APPROVE) ||
          hasPermission(PERMISSIONS.PAYROLL_VIEW),
      );
    } catch {
      addToast('error', 'Failed to load time sheet');
      router.push('/approvals');
    } finally {
      setLoading(false);
    }
  }, [sheetId, addToast, router, isWorkspaceOwner, hasPermission, ctxIsSupervisor]);

  useEffect(() => {
    if (!permLoading) fetchSheet();
  }, [fetchSheet, permLoading]);

  // Compute hasPtoHours for the grid
  const hasPtoHours = useMemo(() => rows.some((r) => r.ptoType !== null), [rows]);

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

  function getProjectSelectValue(row: GridRow): string {
    if (row.ptoType) return `PTO_${row.ptoType}`;
    return row.projectId ? String(row.projectId) : '';
  }

  function updateRowField(rowKey: string, field: string, value: string | null) {
    setRows((prev) =>
      prev.map((r) => {
        if (getRowKey(r) !== rowKey) return r;
        if (field === 'employeeId') {
          const numVal = value ? parseInt(value, 10) : 0;
          const emp = employeesList.find((e) => e.id === numVal);
          return {
            ...r,
            employeeId: numVal,
            employeeName: emp ? getFullName(emp) : '',
            employeeFirstName: emp?.name ?? '',
            employeeLastName: emp?.lastName ?? '',
          };
        }
        if (field === 'homeBaseId') {
          return { ...r, homeBaseId: value, payClassificationId: null };
        }
        if (field === 'projectId') {
          const strVal = value ?? '';
          // Check if selecting a PTO type
          if (strVal.startsWith('PTO_')) {
            const ptoKey = strVal.replace('PTO_', '') as PtoTypeKey;
            return {
              ...r,
              projectId: 0,
              projectName: PTO_TYPE_LABELS[ptoKey],
              projectJobNumber: '',
              ptoType: ptoKey,
              days: Object.fromEntries(
                WEEKDAY_ORDER.map((wd) => [wd, { ...r.days[wd], st: 0, ot: 0, dt: 0 }]),
              ) as Record<WeekdayType, DayHours>,
            };
          }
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
      addToast('success', 'Time sheet approved');
      router.push('/approvals');
    } catch {
      addToast('error', 'Failed to approve');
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
      addToast('success', 'Time sheet sent back');
      router.push('/approvals');
    } catch {
      addToast('error', 'Failed to reject');
    } finally {
      setSubmitting(false);
    }
  }

  const uniqueEmployees = useMemo(() => {
    const empMap = new Map<number, string>();
    for (const row of rows) {
      if (!empMap.has(row.employeeId)) {
        empMap.set(row.employeeId, row.employeeName);
      }
    }
    return Array.from(empMap.entries()).map(([id, name]) => ({ id, name }));
  }, [rows]);

  const showPayrollView =
    isPayroll &&
    sheet !== null &&
    (sheet.status === TimeSheetStatus.APPROVED_BY_SUPERVISOR ||
      sheet.status === TimeSheetStatus.APPROVED_BY_PAYROLL);

  // Show three-tab view toggle for supervisors/PMs and also for Admin/Payroll users
  const showSupervisorViewToggle = isSupervisor || isPayroll;
  const showSupervisorPerEmployee = showSupervisorViewToggle && viewMode === 'per-employee';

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
      if (sortField === 'employee') {
        aVal = a.employeeName;
        bVal = b.employeeName;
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

  const approvedEmployeeIds = new Set(sheet?.payrollApprovedEmployeeIds ?? []);

  async function handleApproveEmployee() {
    if (!sheet || selectedEmployeeId === null) return;
    setSubmitting(true);
    try {
      const { entries, deletedEntryIds } = buildSaveEntries();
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
      addToast('success', 'Employee approved');
      await fetchSheet();
      const updatedApproved = new Set([...approvedEmployeeIds, selectedEmployeeId]);
      const nextEmployee = uniqueEmployees.find((e) => !updatedApproved.has(e.id));
      if (nextEmployee) {
        setSelectedEmployeeId(nextEmployee.id);
      }
    } catch {
      addToast('error', 'Failed to approve');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || permLoading) return <PageLoading />;

  if (!sheet) {
    return (
      <div>
        <Button variant="ghost" size="sm" onClick={() => router.push('/approvals')}>
          Back to Approvals
        </Button>
        <Card className="text-center mt-4">
          <p className="text-text-secondary text-sm">Time sheet not found.</p>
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

        {!isReadOnly && !showPayrollView && (
          <div className="flex gap-3">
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
          </div>
        )}

        {showPayrollView && !isReadOnly && (
          <div className="flex gap-3">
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
          </div>
        )}
      </div>

      {/* PM/Supervisor view toggle */}
      {showSupervisorViewToggle && (
        <div className="mb-4 flex rounded-lg border border-border bg-sidebar p-1">
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
              viewMode === 'sheet' ? 'bg-white text-text-primary shadow-sm' : 'text-text-secondary'
            }`}
            onClick={() => {
              setViewMode('sheet');
              setSelectedEmployeeId(null);
            }}
          >
            Sheet View
          </button>
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
              viewMode === 'per-employee'
                ? 'bg-white text-text-primary shadow-sm'
                : 'text-text-secondary'
            }`}
            onClick={() => {
              setViewMode('per-employee');
              if (uniqueEmployees.length > 0) {
                setSelectedEmployeeId(uniqueEmployees[0].id);
              }
            }}
          >
            Per Employee
          </button>
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors min-h-[40px] ${
              viewMode === 'employee-summary'
                ? 'bg-white text-text-primary shadow-sm'
                : 'text-text-secondary'
            }`}
            onClick={() => {
              setViewMode('employee-summary');
            }}
          >
            Summary
          </button>
        </div>
      )}

      {/* PM per-employee navigation (non-payroll, or payroll when sheet is not in payroll status) */}
      {showSupervisorPerEmployee &&
        !showPayrollView &&
        uniqueEmployees.length > 1 &&
        selectedEmployeeId !== null && (
          <Card padding="sm" className="mb-3">
            <div className="flex items-center justify-between">
              <Button
                variant="ghost"
                size="sm"
                disabled={uniqueEmployees.findIndex((e) => e.id === selectedEmployeeId) === 0}
                onClick={() => {
                  const idx = uniqueEmployees.findIndex((e) => e.id === selectedEmployeeId);
                  if (idx > 0) setSelectedEmployeeId(uniqueEmployees[idx - 1].id);
                }}
              >
                Prev
              </Button>
              <span className="text-sm font-semibold text-text-primary">
                {uniqueEmployees.find((e) => e.id === selectedEmployeeId)?.name}
                <span className="ml-1 text-xs text-text-secondary font-normal">
                  ({uniqueEmployees.findIndex((e) => e.id === selectedEmployeeId) + 1}/
                  {uniqueEmployees.length})
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={
                  uniqueEmployees.findIndex((e) => e.id === selectedEmployeeId) ===
                  uniqueEmployees.length - 1
                }
                onClick={() => {
                  const idx = uniqueEmployees.findIndex((e) => e.id === selectedEmployeeId);
                  if (idx < uniqueEmployees.length - 1)
                    setSelectedEmployeeId(uniqueEmployees[idx + 1].id);
                }}
              >
                Next
              </Button>
            </div>
          </Card>
        )}

      {/* Payroll employee tabs (with approval checkmarks) - only in per-employee mode */}
      {showPayrollView && viewMode === 'per-employee' && uniqueEmployees.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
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
                      : 'border-border bg-white text-text-primary',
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
          {summaryData.length === 0 ? (
            <Card className="text-center">
              <p className="text-text-secondary text-sm">No time entries for this week</p>
            </Card>
          ) : (
            <Card padding="none" className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-sm">
                <thead>
                  <tr className="bg-sidebar">
                    <th className="border-b border-border px-4 py-3 text-left font-semibold text-text-primary">
                      Employee Name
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
                  {summaryData.map((entry) => {
                    const hasMultipleShifts = entry.shiftBreakdown.length > 1;
                    return (
                      <React.Fragment key={entry.employeeId}>
                        <tr className="hover:bg-sidebar/30 transition-colors">
                          <td className="border-b border-border px-4 py-3 text-text-primary font-medium">
                            {entry.employeeName}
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
                              <td className="border-b border-border px-4 py-2 pl-8 text-text-secondary text-xs">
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
          )}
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
                    label="Employee"
                    field="employee"
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-36"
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
                    <th className="border-b border-r border-border px-2 py-2 text-left font-semibold text-text-primary w-28 bg-amber-50/50">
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
                            <td
                              className={cn(
                                'border-b border-r border-border px-2 py-1.5 font-medium',
                                rowHasPtoExceeded ? 'text-red-800' : 'text-text-primary',
                              )}
                            >
                              {row.isNewRow ? (
                                <SearchableSelect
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
                              ) : (
                                <>
                                  {row.employeeName}
                                  {rowHasPtoExceeded && (
                                    <span className="ml-1 text-[10px] font-bold text-red-600">
                                      PTO EXCEEDED
                                    </span>
                                  )}
                                </>
                              )}
                            </td>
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
                            {canViewBenefits && (
                              <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20">
                                <SearchableSelect
                                  options={[
                                    { value: '', label: '—' },
                                    ...benefitsList.map((b) => ({ value: b.id, label: b.title })),
                                  ]}
                                  value={row.benefitsId ?? ''}
                                  disabled={rowDisabled}
                                  onChange={(val) =>
                                    updateRowField(rowKey, 'benefitsId', val || null)
                                  }
                                  placeholder="—"
                                />
                              </td>
                            )}
                            {canViewBenefits && (
                              <td className="border-b border-r border-border px-1 py-1 bg-amber-50/20 text-center text-xs text-text-primary">
                                {(() => {
                                  const isEmployeePM = employeesList.find(
                                    (e) => e.id === row.employeeId,
                                  )?.isProjectManager;
                                  const shouldHide =
                                    !isPayroll &&
                                    isEmployeePM &&
                                    row.employeeId !== currentEmployeeId;
                                  if (shouldHide) return '—';
                                  return row.additionalHourlyRate != null
                                    ? `$${row.additionalHourlyRate.toFixed(3)}`
                                    : '—';
                                })()}
                              </td>
                            )}
                            {/* Shift column */}
                            <td className="border-b border-r border-border px-1 py-1 text-center">
                              <SearchableSelect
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
                This time sheet has been approved by payroll and is read-only.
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
