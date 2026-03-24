import { z } from 'zod';

// --- Calendar Event Category ---

export const CALENDAR_EVENT_CATEGORIES = [
  'PTO',
  'MEETING',
  'HOLIDAY',
  'TRAINING',
  'OTHER',
] as const;
export type CalendarEventCategory = (typeof CALENDAR_EVENT_CATEGORIES)[number];

export const CATEGORY_COLORS: Record<CalendarEventCategory, string> = {
  PTO: '#10B981',
  MEETING: '#3B82F6',
  HOLIDAY: '#F59E0B',
  TRAINING: '#8B5CF6',
  OTHER: '#6B7280',
};

export const CATEGORY_LABELS: Record<CalendarEventCategory, string> = {
  PTO: 'PTO',
  MEETING: 'Meeting',
  HOLIDAY: 'Holiday',
  TRAINING: 'Training',
  OTHER: 'Other',
};

// --- Calendar Event schemas ---

export const createCalendarEventSchema = z
  .object({
    title: z.string().min(1),
    startDate: z.string(),
    endDate: z.string(),
    allDay: z.boolean().default(false),
    category: z.enum(CALENDAR_EVENT_CATEGORIES).default('OTHER'),
    notes: z.string().nullable().optional(),
  })
  .refine((data) => new Date(data.endDate) >= new Date(data.startDate), {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  });

export type CreateCalendarEventRequest = z.input<typeof createCalendarEventSchema>;

export const updateCalendarEventSchema = z
  .object({
    title: z.string().min(1).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    allDay: z.boolean().optional(),
    category: z.enum(CALENDAR_EVENT_CATEGORIES).optional(),
    notes: z.string().nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.endDate) >= new Date(data.startDate);
      }
      return true;
    },
    {
      message: 'endDate must be on or after startDate',
      path: ['endDate'],
    },
  );

export type UpdateCalendarEventRequest = z.input<typeof updateCalendarEventSchema>;

export interface CalendarEventResponse {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  category: CalendarEventCategory;
  categoryColor: string;
  categoryLabel: string;
  employeeId: number | null;
  employeeName: string | null;
  employeeFirstName: string | null;
  employeeLastName: string | null;
  notes: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}
