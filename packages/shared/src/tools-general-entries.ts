import { z } from 'zod';

export const createToolsGeneralEntrySchema = z.object({
  projectId: z.number().int().positive(),
  employeeId: z.number().int().positive().nullable().optional(),
  receiptUrl: z.string().nullable().optional(),
  date: z.string(),
  vendor: z.string().min(1),
  amount: z.number().positive(),
  poNumber: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  isDraft: z.boolean().optional(),
});

export type CreateToolsGeneralEntryRequest = z.infer<typeof createToolsGeneralEntrySchema>;

export const updateToolsGeneralEntrySchema = createToolsGeneralEntrySchema.partial();
export type UpdateToolsGeneralEntryRequest = z.infer<typeof updateToolsGeneralEntrySchema>;

export interface ToolsGeneralEntryResponse {
  id: string;
  projectId: number;
  projectName: string;
  projectJobNumber: string;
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
  isDraft: boolean;
  isSentToAccountsPayable: boolean;
  isApprovedByAccountsPayable: boolean;
  createdAt: string;
}
