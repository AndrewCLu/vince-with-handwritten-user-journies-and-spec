import { z } from 'zod';

export const createSubcontractorEntrySchema = z.object({
  projectId: z.number().int().positive(),
  employeeId: z.number().int().positive().nullable().optional(),
  subcontractorName: z.string().min(1),
  date: z.string().nullable().optional(),
  amount: z.number().positive(),
  poNumber: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  receiptUrl: z.string().nullable().optional(),
  committedCostEntryId: z.string().uuid().nullable().optional(),
  isDraft: z.boolean().optional(),
});

export type CreateSubcontractorEntryRequest = z.infer<typeof createSubcontractorEntrySchema>;

export const updateSubcontractorEntrySchema = createSubcontractorEntrySchema.partial();
export type UpdateSubcontractorEntryRequest = z.infer<typeof updateSubcontractorEntrySchema>;

export interface SubcontractorEntryResponse {
  id: string;
  projectId: number;
  projectName: string;
  projectJobNumber: string;
  employeeId: number | null;
  employeeName: string | null;
  employeeFirstName: string | null;
  employeeLastName: string | null;
  subcontractorName: string;
  date: string | null;
  amount: number;
  poNumber: string | null;
  description: string | null;
  receiptUrl: string | null;
  committedCostEntryId: string | null;
  isDraft: boolean;
  isSentToAccountsPayable: boolean;
  isApprovedByAccountsPayable: boolean;
  createdAt: string;
}
