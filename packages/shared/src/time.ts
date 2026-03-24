import { z } from 'zod';
import { isValidIsoDateString, MAX_TIME_ENTRY_HOURS } from './validation.js';

export const Weekday = {
  MONDAY: 'MONDAY',
  TUESDAY: 'TUESDAY',
  WEDNESDAY: 'WEDNESDAY',
  THURSDAY: 'THURSDAY',
  FRIDAY: 'FRIDAY',
  SATURDAY: 'SATURDAY',
  SUNDAY: 'SUNDAY',
} as const;

export type WeekdayType = (typeof Weekday)[keyof typeof Weekday];

export const WeekdayLabels: Record<WeekdayType, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

export const Shift = {
  FIRST: 'FIRST',
  SECOND: 'SECOND',
  THIRD: 'THIRD',
} as const;

export type ShiftType = (typeof Shift)[keyof typeof Shift];

export const ShiftLabels: Record<ShiftType, string> = {
  FIRST: '1st Shift',
  SECOND: '2nd Shift',
  THIRD: '3rd Shift',
};

export const TimeEntryStatus = {
  PENDING: 'PENDING',
  SENT_TO_SUPERVISOR: 'SENT_TO_SUPERVISOR',
  UNDER_REVIEW_BY_SUPERVISOR: 'UNDER_REVIEW_BY_SUPERVISOR',
  APPROVED_BY_SUPERVISOR: 'APPROVED_BY_SUPERVISOR',
  SENT_TO_PAYROLL: 'SENT_TO_PAYROLL',
  UNDER_REVIEW_BY_PAYROLL: 'UNDER_REVIEW_BY_PAYROLL',
  APPROVED_BY_PAYROLL: 'APPROVED_BY_PAYROLL',
} as const;

export type TimeEntryStatusType = (typeof TimeEntryStatus)[keyof typeof TimeEntryStatus];

export const TimeEntryStatusLabels: Record<TimeEntryStatusType, string> = {
  PENDING: 'Pending',
  SENT_TO_SUPERVISOR: 'Sent to Supervisor',
  UNDER_REVIEW_BY_SUPERVISOR: 'Under review by Supervisor',
  APPROVED_BY_SUPERVISOR: 'Approved by Supervisor',
  SENT_TO_PAYROLL: 'Sent to Payroll',
  UNDER_REVIEW_BY_PAYROLL: 'Under review by Payroll',
  APPROVED_BY_PAYROLL: 'Approved by Payroll',
};

const dateSchema = z.string().refine(isValidIsoDateString, {
  message: 'Date must be a valid YYYY-MM-DD string',
});

const hoursSchema = z.number().min(0).max(MAX_TIME_ENTRY_HOURS);

export const createTimeEntrySchema = z.object({
  projectId: z.number().int().positive().nullable().optional(),
  employeeId: z.number().int().positive(),
  date: dateSchema,
  weekday: z.enum([
    Weekday.MONDAY,
    Weekday.TUESDAY,
    Weekday.WEDNESDAY,
    Weekday.THURSDAY,
    Weekday.FRIDAY,
    Weekday.SATURDAY,
    Weekday.SUNDAY,
  ]),
  shift: z.enum([Shift.FIRST, Shift.SECOND, Shift.THIRD]),
  standardTimeHours: hoursSchema.default(0),
  overtimeHours: hoursSchema.default(0),
  doubleTimeHours: hoursSchema.default(0),
  ptoVacationHours: hoursSchema.default(0),
  ptoHolidayHours: hoursSchema.default(0),
  ptoSickHours: hoursSchema.default(0),
  ptoPersonalHours: hoursSchema.default(0),
  homeBaseId: z.string().uuid().nullable().optional(),
  payClassificationId: z.string().uuid().nullable().optional(),
  benefitsId: z.string().uuid().nullable().optional(),
  additionalHourlyRate: z.number().nullable().optional(),
});

export type CreateTimeEntryRequest = z.infer<typeof createTimeEntrySchema>;

export const updateTimeEntrySchema = createTimeEntrySchema.partial();
export type UpdateTimeEntryRequest = z.infer<typeof updateTimeEntrySchema>;

export const previewSubmissionSchema = z.object({
  timeEntryIds: z.array(z.string().uuid()).min(1),
});

export type PreviewSubmissionRequest = z.infer<typeof previewSubmissionSchema>;

export interface TimeEntryResponse {
  id: string;
  projectId: number | null;
  projectName: string | null;
  projectJobNumber: string | null;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  date: string;
  weekday: WeekdayType;
  shift: ShiftType;
  standardTimeHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  ptoVacationHours: number;
  ptoHolidayHours: number;
  ptoSickHours: number;
  ptoPersonalHours: number;
  status: TimeEntryStatusType;
  homeBaseId: string | null;
  payClassificationId: string | null;
  benefitsId: string | null;
  additionalHourlyRate: number | null;
  payrollRunId: string | null;
  timeSheetId: string | null;
  timesheetNumber: number | null;
  createdAt: string;
}

export interface TimeEntryPreviewFlags {
  isNonFirstShift: boolean;
  hasOvertimeOrDoubleTime: boolean;
  straightTimeOver40: boolean;
  ptoAutoCorrected: boolean;
  weekendStandardTime: boolean;
}

export interface TimeEntryPreviewResponse extends TimeEntryResponse {
  flags: TimeEntryPreviewFlags;
}

export interface PtoAutoCorrectionInfo {
  category: string;
  original: number;
  corrected: number;
}

// ─── TimeSheet types ────────────────────────────────────────────

export const TimeSheetStatus = {
  PENDING: 'PENDING',
  SUBMITTED: 'SUBMITTED',
  APPROVED_BY_SUPERVISOR: 'APPROVED_BY_SUPERVISOR',
  APPROVED_BY_PAYROLL: 'APPROVED_BY_PAYROLL',
  REJECTED_BY_PAYROLL: 'REJECTED_BY_PAYROLL',
  KICKED_BACK_TO_AUTHOR: 'KICKED_BACK_TO_AUTHOR',
} as const;

export type TimeSheetStatusType = (typeof TimeSheetStatus)[keyof typeof TimeSheetStatus];

export const TimeSheetStatusLabels: Record<TimeSheetStatusType, string> = {
  PENDING: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED_BY_SUPERVISOR: 'Approved by Supervisor',
  APPROVED_BY_PAYROLL: 'Approved by Payroll',
  REJECTED_BY_PAYROLL: 'Rejected by Payroll',
  KICKED_BACK_TO_AUTHOR: 'Rejected by Supervisor',
};

/** Format a timesheet number as TIME-001 */
export function formatTimesheetNumber(n: number | null | undefined): string {
  if (n == null) return '';
  return `TIME-${String(n).padStart(3, '0')}`;
}

/** Get full employee name from first name + optional last name */
export function getFullName(employee: { name: string; lastName?: string | null }): string {
  return employee.lastName ? `${employee.name} ${employee.lastName}` : employee.name;
}

const timeSheetEntrySchema = z.object({
  projectId: z.number().int().positive().nullable().optional(),
  employeeId: z.number().int().positive(),
  date: dateSchema,
  weekday: z.enum([
    Weekday.MONDAY,
    Weekday.TUESDAY,
    Weekday.WEDNESDAY,
    Weekday.THURSDAY,
    Weekday.FRIDAY,
    Weekday.SATURDAY,
    Weekday.SUNDAY,
  ]),
  standardTimeHours: hoursSchema.default(0),
  overtimeHours: hoursSchema.default(0),
  doubleTimeHours: hoursSchema.default(0),
  ptoVacationHours: hoursSchema.default(0),
  ptoHolidayHours: hoursSchema.default(0),
  ptoSickHours: hoursSchema.default(0),
  ptoPersonalHours: hoursSchema.default(0),
  shift: z.enum([Shift.FIRST, Shift.SECOND, Shift.THIRD]).default(Shift.FIRST),
  homeBaseId: z.string().uuid().nullable().optional(),
  payClassificationId: z.string().uuid().nullable().optional(),
  benefitsId: z.string().uuid().nullable().optional(),
  additionalHourlyRate: z.number().nullable().optional(),
});

const timeSheetUpdateEntrySchema = timeSheetEntrySchema.extend({
  id: z.string().uuid().optional(),
});

export const createTimeSheetSchema = z.object({
  weekStartDate: z.string(),
  entries: z.array(timeSheetEntrySchema).min(1),
});

export type CreateTimeSheetRequest = z.infer<typeof createTimeSheetSchema>;

export const updateTimeSheetSchema = z.object({
  entries: z.array(timeSheetUpdateEntrySchema),
  deletedEntryIds: z.array(z.string().uuid()).optional(),
});

export type UpdateTimeSheetRequest = z.infer<typeof updateTimeSheetSchema>;

export interface TimeSheetEntryResponse {
  id: string;
  timeSheetId: string;
  projectId: number | null;
  projectName: string | null;
  projectJobNumber: string | null;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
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
  homeBaseId: string | null;
  payClassificationId: string | null;
  benefitsId: string | null;
  additionalHourlyRate: number | null;
  createdAt: string;
}

export interface TimeSheetResponse {
  id: string;
  timesheetNumber: number | null;
  weekStartDate: string;
  status: TimeSheetStatusType;
  payrollApprovedEmployeeIds: number[];
  kickbackNote: string | null;
  submittedAt: string | null;
  createdByUserId: string;
  entries: TimeSheetEntryResponse[];
  ptoExceededDetails?: PtoExceededDetail[];
  createdAt: string;
}

export interface TimeSheetSummary {
  id: string;
  timesheetNumber: number | null;
  weekStartDate: string;
  status: TimeSheetStatusType;
  kickbackNote: string | null;
  submittedAt: string | null;
  totalHours: number;
  entryCount: number;
  employees: string[];
  projects: string[];
  createdAt: string;
}

// ─── Per-employee payroll approval ──────────────────────────────

export const approveEmployeeSchema = z.object({
  employeeId: z.number().int().positive(),
});

export type ApproveEmployeeRequest = z.infer<typeof approveEmployeeSchema>;

// ─── Bulk time entry action types ──────────────────────────────

export const bulkApproveTimeEntriesSchema = z.object({
  timeEntryIds: z.array(z.string().uuid()).min(1),
});

export type BulkApproveTimeEntriesRequest = z.infer<typeof bulkApproveTimeEntriesSchema>;

export const bulkReopenTimeEntriesSchema = z.object({
  timeEntryIds: z.array(z.string().uuid()).min(1),
});

export type BulkReopenTimeEntriesRequest = z.infer<typeof bulkReopenTimeEntriesSchema>;

export interface BulkTimeEntryActionResponse {
  succeeded: string[];
  failed: Array<{ id: string; error: string }>;
}

// ─── TimeSheet submit schema ────────────────────────────────────

export const submitTimeSheetSchema = z.object({
  forceSubmit: z.boolean().optional(),
});

export type SubmitTimeSheetRequest = z.infer<typeof submitTimeSheetSchema>;

// ─── PTO exceeded warning types ─────────────────────────────────

export interface PtoExceededDetail {
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  ptoType: 'vacation' | 'holiday' | 'sick' | 'personal';
  allocated?: number;
  used?: number;
  exceeded: number;
}

export interface PtoExceededWarningResponse {
  warning: 'ptoExceeded';
  details: PtoExceededDetail[];
}

// ─── Reopen with kickback note ─────────────────────────────────

export const reopenTimeSheetSchema = z.object({
  note: z.string().max(1000).optional(),
});

export type ReopenTimeSheetRequest = z.infer<typeof reopenTimeSheetSchema>;

// ─── Employee summary for PM aggregate view ────────────────────

export interface EmployeeSummaryEntry {
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  totalStHours: number;
  totalOtHours: number;
  totalDtHours: number;
  totalPtoHours: number;
  totalHours: number;
  shiftBreakdown: {
    shift: ShiftType;
    stHours: number;
    otHours: number;
    dtHours: number;
  }[];
}
