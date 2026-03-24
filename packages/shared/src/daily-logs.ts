import { z } from 'zod';
import { Weekday } from './time.js';

export const createSubcontractorLogSchema = z.object({
  name: z.string().min(1),
  crewSize: z.number().int().min(0).nullable().optional(),
  hours: z.number().min(0).nullable().optional(),
});

export const createDailyLogSchema = z.object({
  projectId: z.number().int().positive(),
  date: z.string(),
  weekday: z.enum([
    Weekday.MONDAY,
    Weekday.TUESDAY,
    Weekday.WEDNESDAY,
    Weekday.THURSDAY,
    Weekday.FRIDAY,
    Weekday.SATURDAY,
    Weekday.SUNDAY,
  ]),
  weather: z.string().nullable().optional(),
  temperature: z.string().nullable().optional(),
  projectDelays: z.string().nullable().optional(),
  subcontractors: z.array(createSubcontractorLogSchema).optional(),
  notes: z.string().nullable().optional(),
  pictureUrls: z.array(z.string()).optional(),
  crewDescription: z.string().nullable().optional(),
  crewSize: z.number().int().min(0).nullable().optional(),
});

export type CreateDailyLogRequest = z.infer<typeof createDailyLogSchema>;

export const updateDailyLogSchema = createDailyLogSchema.partial();
export type UpdateDailyLogRequest = z.infer<typeof updateDailyLogSchema>;

export interface SubcontractorLogResponse {
  id: string;
  name: string;
  crewSize: number | null;
  hours: number | null;
}

export interface DailyLogResponse {
  id: string;
  projectId: number;
  projectName: string;
  projectJobNumber: string;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  date: string;
  weekday: string;
  weather: string | null;
  temperature: string | null;
  projectDelays: string | null;
  subcontractors: SubcontractorLogResponse[];
  notes: string | null;
  pictureUrls: string[];
  crewDescription: string | null;
  crewSize: number | null;
  createdAt: string;
}
