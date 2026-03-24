import { z } from 'zod';

export const createReminderSchema = z.object({
  projectId: z.number().int().positive(),
  title: z.string().min(1),
  message: z.string().nullable().optional(),
  reminderDate: z.string(),
});

export type CreateReminderRequest = z.infer<typeof createReminderSchema>;

export const updateReminderSchema = z.object({
  title: z.string().min(1).optional(),
  message: z.string().nullable().optional(),
  reminderDate: z.string().optional(),
});

export type UpdateReminderRequest = z.infer<typeof updateReminderSchema>;

export interface ReminderResponse {
  id: string;
  projectId: number;
  title: string;
  message: string | null;
  reminderDate: string;
  isCompleted: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}
