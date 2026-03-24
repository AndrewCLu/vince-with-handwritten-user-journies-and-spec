import { z } from 'zod';

export const BillingStage = {
  PENCIL_COPY: 'PENCIL_COPY',
  FINAL_INVOICE: 'FINAL_INVOICE',
} as const;

export type BillingStageValue = (typeof BillingStage)[keyof typeof BillingStage];

export const createBillingEntrySchema = z.object({
  projectId: z.number().int().positive(),
  stage: z
    .enum([BillingStage.PENCIL_COPY, BillingStage.FINAL_INVOICE])
    .default(BillingStage.PENCIL_COPY),
  amountBilled: z.number(),
  amountReceived: z.number().nullable().optional(),
  dateBilled: z.string(),
  dateReceived: z.string().nullable().optional(),
  quickbooksInvoiceNumber: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export type CreateBillingEntryRequest = z.infer<typeof createBillingEntrySchema>;

export const updateBillingEntrySchema = createBillingEntrySchema.partial();
export type UpdateBillingEntryRequest = z.infer<typeof updateBillingEntrySchema>;

export interface BillingEntryResponse {
  id: string;
  projectId: number;
  stage: BillingStageValue;
  amountBilled: number;
  amountReceived: number | null;
  dateBilled: string;
  dateReceived: string | null;
  quickbooksInvoiceNumber: string | null;
  notes: string | null;
  createdAt: string;
}

export interface BillingEventItem {
  projectId: number;
  projectName: string;
  jobNumber: string;
  customerName: string;
  customerId: number;
  stage: BillingStageValue;
  dueDate: string;
  isOverdue: boolean;
}

export interface BillingEventsResponse {
  events: BillingEventItem[];
}
