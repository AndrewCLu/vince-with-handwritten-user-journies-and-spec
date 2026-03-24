import { z } from 'zod';

export const createChangeOrderSchema = z.object({
  projectId: z.number().int().positive(),
  amount: z.number().nullable().optional(),
  isApproved: z.boolean().default(true),
  laborHours: z.number().nullable().optional(),
  laborDollarValue: z.number().nullable().optional(),
  averageHourlyRate: z.number().nullable().optional(),
  materialAmount: z.number().nullable().optional(),
  subcontractorAmount: z.number().nullable().optional(),
  rentalAmount: z.number().nullable().optional(),
  toolsGeneralAmount: z.number().nullable().optional(),
  description: z.string().nullable().optional(),
  dateCompleted: z.string().nullable().optional(),
});

export type CreateChangeOrderRequest = z.infer<typeof createChangeOrderSchema>;

export const updateChangeOrderSchema = createChangeOrderSchema.partial();
export type UpdateChangeOrderRequest = z.infer<typeof updateChangeOrderSchema>;

export interface ChangeOrderResponse {
  id: string;
  projectId: number;
  amount: number | null;
  isApproved: boolean;
  laborHours: number | null;
  laborDollarValue: number | null;
  averageHourlyRate: number | null;
  materialAmount: number | null;
  subcontractorAmount: number | null;
  rentalAmount: number | null;
  toolsGeneralAmount: number | null;
  description: string | null;
  dateCompleted: string | null;
  createdAt: string;
}
