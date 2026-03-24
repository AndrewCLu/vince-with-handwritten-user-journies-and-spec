import { z } from 'zod';

export const createCustomerRepresentativeSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phoneNumber: z.string().optional(),
  canSignTm: z.boolean().default(false),
  canReceiveTmEmail: z.boolean().default(true),
});

export const createCustomerSchema = z.object({
  name: z.string().min(1),
  customerNumber: z.string().regex(/^\d{3}$/, 'Customer number must be exactly 3 digits'),
  address: z.string().min(1),
  pointOfContactId: z.number().int().positive().nullable().optional(),
  representatives: z.array(createCustomerRepresentativeSchema).optional(),
  spectraRepresentativeIds: z.array(z.number().int().positive()).optional(),
});

export type CreateCustomerRequest = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = createCustomerSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateCustomerRequest = z.infer<typeof updateCustomerSchema>;

export interface CustomerRepresentativeResponse {
  id: number;
  customerId: number;
  name: string;
  email: string;
  phoneNumber: string | null;
  canSignTm: boolean;
  canReceiveTmEmail: boolean;
  createdAt: string;
}

export interface CustomerListItem {
  id: number;
  name: string;
  customerNumber: string;
  address: string;
  isActive: boolean;
  pointOfContactId: number | null;
  createdAt: string;
}

export interface CustomerDetailResponse {
  id: number;
  name: string;
  customerNumber: string;
  address: string;
  isActive: boolean;
  pointOfContactId: number | null;
  representatives: CustomerRepresentativeResponse[];
  spectraRepresentatives: {
    id: string;
    employeeId: number;
    employeeName: string;
    employeeFirstName: string;
    employeeLastName: string;
    employeeEmail: string | null;
    departmentName: string | null;
  }[];
  projects: {
    id: number;
    name: string;
    jobNumber: string;
    startDate: string | null;
    completionDeadline: string | null;
    isCompleted: boolean;
    jobStatus: string;
    isRecurringBilling: boolean;
    pencilCopyMonthlyDate: number | null;
    invoiceMonthlyDate: number | null;
  }[];
  createdAt: string;
}
