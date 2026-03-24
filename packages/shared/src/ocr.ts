import { z } from 'zod';

export const extractReceiptSchema = z.object({
  fileUrl: z.string().min(1),
});

export type ExtractReceiptRequest = z.infer<typeof extractReceiptSchema>;

export interface ExtractReceiptResponse {
  date: string | null;
  vendor: string | null;
  amount: number | null;
  poNumber: string | null;
  confidence: {
    date: number;
    vendor: number;
    amount: number;
    poNumber: number;
  };
}

export const extractInvoiceSchema = z.object({
  fileUrl: z.string().min(1),
});

export type ExtractInvoiceRequest = z.infer<typeof extractInvoiceSchema>;

export interface ExtractInvoiceResponse {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  invoiceAmount: number | null;
  confidence: {
    invoiceNumber: number;
    invoiceDate: number;
    invoiceAmount: number;
  };
}
