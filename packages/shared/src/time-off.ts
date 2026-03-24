import { z } from 'zod';

// --- Time Off Types ---

export const TIME_OFF_TYPES = ['VACATION', 'SICK', 'PERSONAL', 'HOLIDAY'] as const;
export type TimeOffType = (typeof TIME_OFF_TYPES)[number];

export const TIME_OFF_TYPE_LABELS: Record<TimeOffType, string> = {
  VACATION: 'Vacation',
  SICK: 'Sick',
  PERSONAL: 'Personal',
  HOLIDAY: 'Holiday',
};

export const TIME_OFF_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'DENIED'] as const;
export type TimeOffRequestStatus = (typeof TIME_OFF_REQUEST_STATUSES)[number];

// --- Schemas ---

export const createTimeOffRequestSchema = z
  .object({
    type: z.enum(TIME_OFF_TYPES),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
    employeeId: z.number().int().positive(),
    notes: z.string().nullable().optional(),
  })
  .refine((data) => new Date(data.endDate) >= new Date(data.startDate), {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  });

export type CreateTimeOffRequestRequest = z.input<typeof createTimeOffRequestSchema>;

// --- Response ---

export interface TimeOffRequestResponse {
  id: string;
  type: TimeOffType;
  startDate: string;
  endDate: string;
  notes: string | null;
  status: TimeOffRequestStatus;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  requestedByEmployeeId: number;
  requestedByEmployeeName: string;
  supervisorEmployeeId: number;
  supervisorEmployeeName: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  calendarEventId: string | null;
  createdAt: string;
  updatedAt: string;
}
