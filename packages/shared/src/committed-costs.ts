import { z } from 'zod';

export const createVendorInvoiceSchema = z.object({
  invoiceNumber: z.number(),
  invoiceDate: z.string(),
  invoiceAmount: z.number(),
  invoiceUrl: z.string().nullable().optional(),
  isPaid: z.boolean().default(false),
  paidAmount: z.number().nullable().optional(),
  paidDate: z.string().nullable().optional(),
  invoiceDueDate: z.string().nullable().optional(),
});

export const createCommittedCostSchema = z.object({
  projectId: z.number().int().positive(),
  vendorName: z.string().min(1),
  description: z.string().nullable().optional(),
  costType: z.enum(['MATERIAL', 'SUBCONTRACTOR']).nullable().optional(),
  poNumber: z.string().nullable().optional(),
  poAmount: z.number().nullable().optional(),
  amountInvoiced: z.number().min(0).nullable().optional(),
  poDate: z.string().nullable().optional(),
  w9Url: z.string().nullable().optional(),
  coiUrl: z.string().nullable().optional(),
  subcontractorAgreementUrl: z.string().nullable().optional(),
  retainagePercentage: z.number().min(0).max(100).default(0),
  retainedAmount: z.number().min(0).default(0),
  invoices: z.array(createVendorInvoiceSchema).optional(),
});

export type CreateCommittedCostRequest = z.infer<typeof createCommittedCostSchema>;

export const updateCommittedCostSchema = createCommittedCostSchema.partial();
export type UpdateCommittedCostRequest = z.infer<typeof updateCommittedCostSchema>;

export interface VendorInvoiceResponse {
  id: string;
  committedCostEntryId: string;
  invoiceNumber: number;
  invoiceDate: string;
  invoiceAmount: number;
  invoiceUrl: string | null;
  isPaid: boolean;
  paidAmount: number | null;
  paidDate: string | null;
  invoiceDueDate: string | null;
  createdAt: string;
}

export interface CommittedCostResponse {
  id: string;
  projectId: number;
  vendorName: string;
  description: string | null;
  costType: string | null;
  poNumber: string | null;
  poAmount: number | null;
  amountInvoiced: number | null;
  poDate: string | null;
  w9Url: string | null;
  coiUrl: string | null;
  subcontractorAgreementUrl: string | null;
  retainagePercentage: number;
  retainedAmount: number;
  invoices: VendorInvoiceResponse[];
  createdAt: string;
}
