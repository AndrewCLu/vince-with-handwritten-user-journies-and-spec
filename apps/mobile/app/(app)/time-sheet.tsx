import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  useWindowDimensions,
  TextInput,
} from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Weekday,
  Shift,
  ShiftLabels,
  TimeSheetStatus,
  TimeSheetStatusLabels,
  type WeekdayType,
  type TimeSheetStatusType,
  type TimeSheetResponse,
  type ProjectListItem,
  type EmployeeLookupItem,
  type ApiSuccessResponse,
} from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const TABLET_BREAKPOINT = 768;

const WEEKDAYS: WeekdayType[] = [
  Weekday.MONDAY,
  Weekday.TUESDAY,
  Weekday.WEDNESDAY,
  Weekday.THURSDAY,
  Weekday.FRIDAY,
  Weekday.SATURDAY,
  Weekday.SUNDAY,
];

const DAY_ABBREVS: Record<WeekdayType, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

interface DayHours {
  standardTimeHours: string;
  overtimeHours: string;
  doubleTimeHours: string;
  ptoVacationHours: string;
  ptoHolidayHours: string;
  ptoSickHours: string;
  ptoPersonalHours: string;
}

interface TimesheetRow {
  customerId: number | null;
  projectId: number | null;
  employeeId: number | null;
  shift: string;
  days: Record<WeekdayType, DayHours & { entryId?: string }>;
  ptoExpanded: boolean;
}

function createEmptyDayHours(): DayHours & { entryId?: string } {
  return {
    standardTimeHours: '',
    overtimeHours: '',
    doubleTimeHours: '',
    ptoVacationHours: '',
    ptoHolidayHours: '',
    ptoSickHours: '',
    ptoPersonalHours: '',
  };
}

function createEmptyRow(): TimesheetRow {
  const days = {} as Record<WeekdayType, DayHours & { entryId?: string }>;
  for (const wd of WEEKDAYS) {
    days[wd] = createEmptyDayHours();
  }
  return {
    customerId: null,
    projectId: null,
    employeeId: null,
    shift: Shift.FIRST,
    days,
    ptoExpanded: false,
  };
}

function getWeekMonday(date: Date): Date {
  const d = new Date(date);
  const dayOfWeek = d.getDay();
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + diff);
  d.setHours(12, 0, 0, 0);
  return d;
}

function getWeekDates(monday: Date): Date[] {
  const dates: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    dates.push(d);
  }
  return dates;
}

function formatDateShort(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatWeekRange(monday: Date, sunday: Date): string {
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
  return `${monStr} – ${sunStr}`;
}

function parseHours(value: string): number {
  const n = parseFloat(value);
  return isNaN(n) ? 0 : n;
}

function getStatusBadgeVariant(status: string): 'default' | 'success' | 'warning' | 'destructive' {
  if (status.includes('APPROVED')) return 'success';
  if (status === 'SUBMITTED') return 'warning';
  return 'default';
}

function HoursInput({
  value,
  onChangeText,
  label,
  color,
  disabled,
}: {
  value: string;
  onChangeText: (v: string) => void;
  label: string;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <View className="flex-row items-center gap-1 mb-1">
      <Text className="text-xs font-medium w-6" style={{ color: color ?? colors.text.secondary }}>
        {label}
      </Text>
      <TextInput
        className="flex-1 px-1.5 py-1 rounded border border-border bg-card text-xs text-text-primary text-center"
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.text.muted}
        selectTextOnFocus
        editable={!disabled}
      />
    </View>
  );
}

export default function TimeSheetScreen() {
  const router = useRouter();
  const {
    id,
    weekStart: weekStartParam,
    from,
  } = useLocalSearchParams<{
    id?: string;
    weekStart?: string;
    from?: string;
  }>();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  const isEditing = !!id;
  const isApprovalMode = from === 'approvals';
  const returnTo = isApprovalMode ? '/(app)/approvals' : '/(app)';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);

  // Sheet state
  const [sheetStatus, setSheetStatus] = useState<TimeSheetStatusType>(TimeSheetStatus.PENDING);
  const [weekMonday, setWeekMonday] = useState<Date>(() => {
    if (weekStartParam) {
      const parsed = new Date(weekStartParam + 'T12:00:00');
      if (!isNaN(parsed.getTime())) return getWeekMonday(parsed);
    }
    return getWeekMonday(new Date());
  });

  const [rows, setRows] = useState<TimesheetRow[]>([createEmptyRow()]);
  const [deletedEntryIds, setDeletedEntryIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const weekDates = getWeekDates(weekMonday);
  const weekSunday = weekDates[6];

  const isReadOnly = isApprovalMode
    ? sheetStatus === TimeSheetStatus.APPROVED_BY_PAYROLL
    : sheetStatus === TimeSheetStatus.APPROVED_BY_SUPERVISOR ||
      sheetStatus === TimeSheetStatus.APPROVED_BY_PAYROLL;

  const canApprove =
    isApprovalMode &&
    (sheetStatus === TimeSheetStatus.SUBMITTED ||
      sheetStatus === TimeSheetStatus.APPROVED_BY_SUPERVISOR);

  const fetchData = useCallback(async () => {
    try {
      const [projectsRes, employeesRes] = await Promise.all([
        api.get<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        api.get<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      ]);
      setAllProjects(projectsRes.data);
      setEmployees(employeesRes.data);

      // If editing, load existing sheet
      if (id) {
        const sheetRes = await api.get<ApiSuccessResponse<TimeSheetResponse>>(
          `/api/time-sheets/${id}`,
        );
        const sheet = sheetRes.data;
        setSheetStatus(sheet.status);
        setWeekMonday(getWeekMonday(new Date(sheet.weekStartDate)));

        // Group entries by (employeeId, projectId) to reconstruct rows
        const rowMap = new Map<string, TimesheetRow>();

        for (const entry of sheet.entries) {
          const key = `${entry.employeeId}-${entry.projectId}`;
          let row = rowMap.get(key);
          if (!row) {
            // Find the customer for this project
            const project = projectsRes.data.find((p: ProjectListItem) => p.id === entry.projectId);
            row = createEmptyRow();
            row.customerId = project?.customerId ?? null;
            row.projectId = entry.projectId;
            row.employeeId = entry.employeeId;
            // Use the first entry's shift for this row
            row.shift = entry.shift;
            rowMap.set(key, row);
          }

          // Map weekday to the day
          const wd = entry.weekday as WeekdayType;
          row.days[wd] = {
            entryId: entry.id,
            standardTimeHours: entry.standardTimeHours > 0 ? String(entry.standardTimeHours) : '',
            overtimeHours: entry.overtimeHours > 0 ? String(entry.overtimeHours) : '',
            doubleTimeHours: entry.doubleTimeHours > 0 ? String(entry.doubleTimeHours) : '',
            ptoVacationHours: entry.ptoVacationHours > 0 ? String(entry.ptoVacationHours) : '',
            ptoHolidayHours: entry.ptoHolidayHours > 0 ? String(entry.ptoHolidayHours) : '',
            ptoSickHours: entry.ptoSickHours > 0 ? String(entry.ptoSickHours) : '',
            ptoPersonalHours: entry.ptoPersonalHours > 0 ? String(entry.ptoPersonalHours) : '',
          };

          // Check if any PTO hours exist to auto-expand
          if (
            entry.ptoVacationHours > 0 ||
            entry.ptoHolidayHours > 0 ||
            entry.ptoSickHours > 0 ||
            entry.ptoPersonalHours > 0
          ) {
            row.ptoExpanded = true;
          }
        }

        const loadedRows = Array.from(rowMap.values());
        setRows(loadedRows.length > 0 ? loadedRows : [createEmptyRow()]);
      }
    } catch {
      Alert.alert('Error', 'Failed to load data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function navigateWeek(direction: -1 | 1) {
    if (isEditing) return; // Cannot change week when editing
    setWeekMonday((prev) => {
      const next = new Date(prev);
      next.setDate(prev.getDate() + direction * 7);
      return next;
    });
  }

  function addRow() {
    setRows((prev) => [...prev, createEmptyRow()]);
  }

  function removeRow(index: number) {
    if (rows.length <= 1) return;
    const row = rows[index];
    // Collect entry IDs being removed for deletion on save
    const idsToDelete: string[] = [];
    for (const wd of WEEKDAYS) {
      const entryId = row.days[wd].entryId;
      if (entryId) idsToDelete.push(entryId);
    }
    if (idsToDelete.length > 0) {
      setDeletedEntryIds((prev) => [...prev, ...idsToDelete]);
    }
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  function updateRowField(
    index: number,
    field: 'customerId' | 'projectId' | 'employeeId' | 'shift',
    value: number | string | null,
  ) {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        if (field === 'customerId') {
          return { ...row, customerId: value as number | null, projectId: null };
        }
        if (field === 'shift') {
          return { ...row, shift: value as string };
        }
        return { ...row, [field]: value };
      }),
    );
  }

  function updateDayHours(
    rowIndex: number,
    weekday: WeekdayType,
    field: keyof DayHours,
    value: string,
  ) {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== rowIndex) return row;
        return {
          ...row,
          days: {
            ...row.days,
            [weekday]: { ...row.days[weekday], [field]: value },
          },
        };
      }),
    );
  }

  function togglePto(rowIndex: number) {
    setRows((prev) =>
      prev.map((row, i) => (i === rowIndex ? { ...row, ptoExpanded: !row.ptoExpanded } : row)),
    );
  }

  function countEntries(): number {
    let count = 0;
    for (const row of rows) {
      if (!row.projectId || !row.employeeId) continue;
      for (const wd of WEEKDAYS) {
        const dh = row.days[wd];
        const total =
          parseHours(dh.standardTimeHours) +
          parseHours(dh.overtimeHours) +
          parseHours(dh.doubleTimeHours) +
          parseHours(dh.ptoVacationHours) +
          parseHours(dh.ptoHolidayHours) +
          parseHours(dh.ptoSickHours) +
          parseHours(dh.ptoPersonalHours);
        if (total > 0) count++;
      }
    }
    return count;
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};

    const hasAnyRow = rows.some((r) => r.projectId && r.employeeId);
    if (!hasAnyRow) {
      newErrors.rows = 'At least one row with a project and employee is required';
    }

    const entryCount = countEntries();
    if (entryCount === 0 && hasAnyRow) {
      newErrors.rows = 'At least one day must have hours entered';
    }

    rows.forEach((row, i) => {
      const hasHours = WEEKDAYS.some((wd) => {
        const dh = row.days[wd];
        return (
          parseHours(dh.standardTimeHours) +
            parseHours(dh.overtimeHours) +
            parseHours(dh.doubleTimeHours) +
            parseHours(dh.ptoVacationHours) +
            parseHours(dh.ptoHolidayHours) +
            parseHours(dh.ptoSickHours) +
            parseHours(dh.ptoPersonalHours) >
          0
        );
      });

      if (hasHours && !row.projectId) {
        newErrors[`row_${i}_project`] = 'Project required';
      }
      if (hasHours && !row.employeeId) {
        newErrors[`row_${i}_employee`] = 'Employee required';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  function buildEntries() {
    const entries: Array<{
      id?: string;
      projectId: number;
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
    }> = [];

    for (const row of rows) {
      if (!row.projectId || !row.employeeId) continue;

      for (let dayIdx = 0; dayIdx < WEEKDAYS.length; dayIdx++) {
        const wd = WEEKDAYS[dayIdx];
        const dh = row.days[wd];
        const st = parseHours(dh.standardTimeHours);
        const ot = parseHours(dh.overtimeHours);
        const dt = parseHours(dh.doubleTimeHours);
        const ptoVac = parseHours(dh.ptoVacationHours);
        const ptoHol = parseHours(dh.ptoHolidayHours);
        const ptoSick = parseHours(dh.ptoSickHours);
        const ptoPers = parseHours(dh.ptoPersonalHours);

        const total = st + ot + dt + ptoVac + ptoHol + ptoSick + ptoPers;
        if (total <= 0) {
          // If this was an existing entry with hours cleared, track for deletion
          const entryId = dh.entryId;
          if (entryId) {
            setDeletedEntryIds((prev) => (prev.includes(entryId) ? prev : [...prev, entryId]));
          }
          continue;
        }

        const entry: any = {
          projectId: row.projectId || null,
          employeeId: row.employeeId,
          date: formatDateYMD(weekDates[dayIdx]),
          weekday: wd,
          shift: row.shift,
          standardTimeHours: st,
          overtimeHours: ot,
          doubleTimeHours: dt,
          ptoVacationHours: ptoVac,
          ptoHolidayHours: ptoHol,
          ptoSickHours: ptoSick,
          ptoPersonalHours: ptoPers,
        };

        // Include entry ID for existing entries (edit mode)
        if (dh.entryId) {
          entry.id = dh.entryId;
        }

        entries.push(entry);
      }
    }

    return entries;
  }

  async function handleSave() {
    if (!validate()) return;

    const entryCount = countEntries();
    if (entryCount === 0) return;

    setSubmitting(true);
    try {
      const entries = buildEntries();

      if (isEditing) {
        await api.put(`/api/time-sheets/${id}`, {
          entries,
          deletedEntryIds: deletedEntryIds.length > 0 ? deletedEntryIds : undefined,
        });
      } else {
        await api.post('/api/time-sheets', {
          weekStartDate: formatDateYMD(weekMonday),
          entries,
        });
      }

      router.navigate(returnTo as any);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save time sheet';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitForApproval() {
    if (!id) return;
    setSubmitting(true);
    try {
      await api.post(`/api/time-sheets/${id}/submit`);
      router.navigate(returnTo as any);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to submit time sheet';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!id) return;
    Alert.alert('Delete Time Sheet', 'Are you sure you want to delete this time sheet?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setSubmitting(true);
          try {
            await api.delete(`/api/time-sheets/${id}`);
            router.navigate(returnTo as any);
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to delete time sheet';
            Alert.alert('Error', message);
          } finally {
            setSubmitting(false);
          }
        },
      },
    ]);
  }

  async function handleApprove() {
    if (!id || !validate()) return;
    setSubmitting(true);
    try {
      const entries = buildEntries();
      await api.put(`/api/time-sheets/${id}`, {
        entries,
        deletedEntryIds: deletedEntryIds.length > 0 ? deletedEntryIds : undefined,
      });
      await api.post(`/api/time-sheets/${id}/approve`);
      router.navigate(returnTo as any);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to approve time sheet';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReject() {
    if (!id) return;
    setSubmitting(true);
    try {
      await api.post(`/api/time-sheets/${id}/reopen`);
      router.navigate(returnTo as any);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reject time sheet';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingSpinner message="Loading..." />;
  }

  const activeProjects = allProjects.filter((p) => p.jobStatus === 'ACTIVE');

  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([cId, name]) => ({
    label: name,
    value: cId,
  }));

  const employeeOptions = employees.map((e) => ({
    label: `${e.name} (${e.employeeNumber})`,
    value: e.id,
  }));

  const shiftOptions = Object.entries(ShiftLabels).map(([key, label]) => ({
    label,
    value: key,
  }));

  function getProjectOptions(custId: number | null) {
    const filtered = custId
      ? activeProjects.filter((p) => p.customerId === custId)
      : activeProjects;
    return filtered.map((p) => ({
      label: `${p.jobNumber} - ${p.name}`,
      value: p.id,
    }));
  }

  const entryCount = countEntries();

  const title = isApprovalMode
    ? 'Review Time Sheet'
    : isEditing
      ? 'Edit Time Sheet'
      : 'New Time Sheet';

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title,
          headerBackTitle: 'Back',
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.navigate(returnTo as any)} className="mr-2">
              <Ionicons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          ),
        }}
      />
      <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1"
        >
          <ScrollView contentContainerClassName="px-3 py-4" keyboardShouldPersistTaps="handled">
            <View className={isTablet ? 'max-w-4xl self-center w-full' : ''}>
              {/* Status badge for editing */}
              {isEditing && (
                <View className="flex-row items-center justify-between mb-3">
                  <Badge variant={getStatusBadgeVariant(sheetStatus)}>
                    {TimeSheetStatusLabels[sheetStatus]}
                  </Badge>
                  {sheetStatus === TimeSheetStatus.PENDING && (
                    <TouchableOpacity onPress={handleDelete}>
                      <Ionicons name="trash-outline" size={20} color={colors.destructive} />
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Week selector */}
              <View className="flex-row items-center justify-between mb-4 bg-card rounded-xl border border-border px-3 py-3">
                <TouchableOpacity
                  onPress={() => navigateWeek(-1)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  disabled={isEditing}
                >
                  <Ionicons
                    name="chevron-back"
                    size={24}
                    color={isEditing ? colors.text.muted : colors.primary.DEFAULT}
                  />
                </TouchableOpacity>
                <Text className="text-sm font-semibold text-text-primary text-center flex-1">
                  {formatWeekRange(weekMonday, weekSunday)}
                </Text>
                <TouchableOpacity
                  onPress={() => navigateWeek(1)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  disabled={isEditing}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={24}
                    color={isEditing ? colors.text.muted : colors.primary.DEFAULT}
                  />
                </TouchableOpacity>
              </View>

              {/* Error messages */}
              {errors.rows && (
                <View className="bg-destructive/10 rounded-lg px-3 py-2 mb-3">
                  <Text className="text-sm text-destructive">{errors.rows}</Text>
                </View>
              )}

              {/* Timesheet rows */}
              {rows.map((row, rowIndex) => (
                <TimesheetRowCard
                  key={rowIndex}
                  row={row}
                  rowIndex={rowIndex}
                  rowCount={rows.length}
                  weekDates={weekDates}
                  isTablet={isTablet}
                  isReadOnly={isReadOnly}
                  customerOptions={customerOptions}
                  projectOptions={getProjectOptions(row.customerId)}
                  employeeOptions={employeeOptions}
                  shiftOptions={shiftOptions}
                  errors={errors}
                  onUpdateField={(field, value) => updateRowField(rowIndex, field, value)}
                  onUpdateShift={(value) => updateRowField(rowIndex, 'shift', value)}
                  onUpdateDayHours={(wd, field, value) =>
                    updateDayHours(rowIndex, wd, field, value)
                  }
                  onTogglePto={() => togglePto(rowIndex)}
                  onRemove={() => removeRow(rowIndex)}
                />
              ))}

              {/* Add row - only when editable */}
              {!isReadOnly && (
                <TouchableOpacity
                  onPress={addRow}
                  className="flex-row items-center justify-center py-3 mb-4 border border-dashed border-primary/40 rounded-xl"
                >
                  <Ionicons name="add-circle-outline" size={20} color={colors.primary.DEFAULT} />
                  <Text className="text-sm font-medium text-primary ml-2">Add Row</Text>
                </TouchableOpacity>
              )}

              {/* Action buttons (not shown in approval mode) */}
              {!isReadOnly && !isApprovalMode && (
                <View className="gap-3 mb-4">
                  <Button onPress={handleSave} loading={submitting}>
                    {isEditing
                      ? `Save Changes (${entryCount} entries)`
                      : `Create Time Sheet (${entryCount} entries)`}
                  </Button>

                  {isEditing && sheetStatus === TimeSheetStatus.PENDING && (
                    <Button
                      variant="outline"
                      onPress={handleSubmitForApproval}
                      loading={submitting}
                    >
                      Submit for Approval
                    </Button>
                  )}
                </View>
              )}

              {/* Approve/Reject buttons for approval mode */}
              {canApprove && (
                <View className="gap-3 mb-4">
                  <Button onPress={handleApprove} loading={submitting}>
                    Save & Approve
                  </Button>
                  <Button variant="outline" onPress={handleReject} loading={submitting}>
                    <Text className="text-destructive font-semibold">Reject</Text>
                  </Button>
                </View>
              )}

              {/* Read-only notice */}
              {isReadOnly && (
                <View className="bg-primary-50 rounded-lg px-4 py-3 mb-4">
                  <Text className="text-sm text-primary text-center">
                    This time sheet has been approved and is read-only.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

function TimesheetRowCard({
  row,
  rowIndex,
  rowCount,
  weekDates,
  isTablet,
  isReadOnly,
  customerOptions,
  projectOptions,
  employeeOptions,
  shiftOptions,
  errors,
  onUpdateField,
  onUpdateShift,
  onUpdateDayHours,
  onTogglePto,
  onRemove,
}: {
  row: TimesheetRow;
  rowIndex: number;
  rowCount: number;
  weekDates: Date[];
  isTablet: boolean;
  isReadOnly: boolean;
  customerOptions: { label: string; value: number }[];
  projectOptions: { label: string; value: number }[];
  employeeOptions: { label: string; value: number }[];
  shiftOptions: { label: string; value: string }[];
  errors: Record<string, string>;
  onUpdateField: (field: 'customerId' | 'projectId' | 'employeeId', value: number | null) => void;
  onUpdateShift: (value: string) => void;
  onUpdateDayHours: (wd: WeekdayType, field: keyof DayHours, value: string) => void;
  onTogglePto: () => void;
  onRemove: () => void;
}) {
  return (
    <Card className="mb-3" padded={false}>
      {/* Row header: dropdowns */}
      <View className="p-3 border-b border-border">
        <View className="flex-row items-center justify-between mb-2">
          <Text className="text-sm font-semibold text-text-primary">Row {rowIndex + 1}</Text>
          {rowCount > 1 && !isReadOnly && (
            <TouchableOpacity onPress={onRemove} hitSlop={8}>
              <Ionicons name="trash-outline" size={18} color={colors.destructive} />
            </TouchableOpacity>
          )}
        </View>
        <View className={isTablet ? 'flex-row gap-3' : 'gap-3'}>
          <View className={isTablet ? 'flex-1' : ''}>
            <Select
              label="Customer"
              placeholder="Select customer"
              options={customerOptions}
              value={row.customerId}
              onChange={(v) => onUpdateField('customerId', v as number)}
              disabled={isReadOnly}
            />
          </View>
          <View className={isTablet ? 'flex-1' : ''}>
            <Select
              label="Project"
              placeholder={row.customerId ? 'Select project' : 'Select customer first'}
              options={projectOptions}
              value={row.projectId}
              onChange={(v) => onUpdateField('projectId', v as number)}
              error={errors[`row_${rowIndex}_project`]}
              disabled={isReadOnly}
            />
          </View>
          <View className={isTablet ? 'flex-1' : ''}>
            <Select
              label="Employee"
              placeholder="Select employee"
              options={employeeOptions}
              value={row.employeeId}
              onChange={(v) => onUpdateField('employeeId', v as number)}
              error={errors[`row_${rowIndex}_employee`]}
              disabled={isReadOnly}
            />
          </View>
          <View className={isTablet ? 'flex-1' : ''}>
            <Select
              label="Shift"
              options={shiftOptions}
              value={row.shift}
              onChange={(v) => onUpdateShift(v as string)}
              disabled={isReadOnly}
            />
          </View>
        </View>
      </View>

      {/* Day columns */}
      <ScrollView
        horizontal={!isTablet}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName={isTablet ? 'flex-row' : ''}
      >
        <View className={isTablet ? 'flex-row flex-1' : 'flex-row'}>
          {WEEKDAYS.map((wd, dayIdx) => {
            const date = weekDates[dayIdx];
            const dh = row.days[wd];
            const isWeekend = wd === Weekday.SATURDAY || wd === Weekday.SUNDAY;

            return (
              <View
                key={wd}
                className={`px-2 py-2 border-r border-border ${isTablet ? 'flex-1' : ''}`}
                style={!isTablet ? { width: 100 } : undefined}
              >
                <View
                  className={`items-center mb-2 pb-1 border-b ${isWeekend ? 'border-warning/30' : 'border-border'}`}
                >
                  <Text
                    className={`text-xs font-semibold ${isWeekend ? 'text-warning' : 'text-text-primary'}`}
                  >
                    {DAY_ABBREVS[wd]}
                  </Text>
                  <Text className="text-xs text-text-secondary">{formatDateShort(date)}</Text>
                </View>

                <HoursInput
                  label="ST"
                  value={dh.standardTimeHours}
                  onChangeText={(v) => onUpdateDayHours(wd, 'standardTimeHours', v)}
                  disabled={isReadOnly}
                />
                <HoursInput
                  label="OT"
                  value={dh.overtimeHours}
                  onChangeText={(v) => onUpdateDayHours(wd, 'overtimeHours', v)}
                  color={colors.warning}
                  disabled={isReadOnly}
                />
                <HoursInput
                  label="DT"
                  value={dh.doubleTimeHours}
                  onChangeText={(v) => onUpdateDayHours(wd, 'doubleTimeHours', v)}
                  color={colors.destructive}
                  disabled={isReadOnly}
                />

                {row.ptoExpanded && (
                  <View className="mt-1 pt-1 border-t border-border">
                    <HoursInput
                      label="Vac"
                      value={dh.ptoVacationHours}
                      onChangeText={(v) => onUpdateDayHours(wd, 'ptoVacationHours', v)}
                      disabled={isReadOnly}
                    />
                    <HoursInput
                      label="Hol"
                      value={dh.ptoHolidayHours}
                      onChangeText={(v) => onUpdateDayHours(wd, 'ptoHolidayHours', v)}
                      disabled={isReadOnly}
                    />
                    <HoursInput
                      label="Sick"
                      value={dh.ptoSickHours}
                      onChangeText={(v) => onUpdateDayHours(wd, 'ptoSickHours', v)}
                      disabled={isReadOnly}
                    />
                    <HoursInput
                      label="Pers"
                      value={dh.ptoPersonalHours}
                      onChangeText={(v) => onUpdateDayHours(wd, 'ptoPersonalHours', v)}
                      disabled={isReadOnly}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* PTO toggle */}
      <TouchableOpacity
        onPress={onTogglePto}
        className="flex-row items-center justify-center py-2 border-t border-border"
      >
        <Ionicons
          name={row.ptoExpanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.primary.DEFAULT}
        />
        <Text className="text-xs font-medium text-primary ml-1">
          {row.ptoExpanded ? 'Hide PTO' : 'Show PTO'}
        </Text>
      </TouchableOpacity>
    </Card>
  );
}
