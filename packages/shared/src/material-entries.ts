import { z } from 'zod';

export const bulkApproveMaterialEntriesSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, 'At least one entry ID is required'),
});

export type BulkApproveMaterialEntriesRequest = z.infer<typeof bulkApproveMaterialEntriesSchema>;

export interface BulkApproveMaterialEntriesResponse {
  approvedCount: number;
  errors: { id: string; error: string }[];
}

export const createMaterialEntrySchema = z.object({
  projectId: z.number().int().positive().nullable().optional(),
  employeeId: z.number().int().positive().nullable().optional(),
  receiptUrl: z.string().nullable().optional(),
  date: z.string(),
  vendor: z.string().min(1),
  amount: z.number().positive(),
  poNumber: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  committedCostEntryId: z.string().uuid().nullable().optional(),
  expenseCategoryId: z.string().uuid().nullable().optional(),
  isDraft: z.boolean().optional(),
});

export type CreateMaterialEntryRequest = z.infer<typeof createMaterialEntrySchema>;

export const updateMaterialEntrySchema = createMaterialEntrySchema.partial();
export type UpdateMaterialEntryRequest = z.infer<typeof updateMaterialEntrySchema>;

export interface MaterialEntryResponse {
  id: string;
  projectId: number | null;
  projectName: string | null;
  projectJobNumber: string | null;
  employeeId: number | null;
  employeeName: string | null;
  employeeFirstName: string | null;
  employeeLastName: string | null;
  receiptUrl: string | null;
  date: string;
  vendor: string;
  amount: number;
  poNumber: string | null;
  description: string | null;
  committedCostEntryId: string | null;
  expenseCategoryId: string | null;
  expenseCategoryName: string | null;
  isDraft: boolean;
  isSentToAccountsPayable: boolean;
  isApprovedByAccountsPayable: boolean;
  createdAt: string;
}
