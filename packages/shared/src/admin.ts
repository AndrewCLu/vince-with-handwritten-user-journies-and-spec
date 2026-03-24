import { z } from 'zod';
import { ALL_PERMISSIONS } from './permissions.js';

export const updateUserPermissionsSchema = z.object({
  employeeId: z.number().int().positive(),
  permissions: z.array(z.string().refine((p) => (ALL_PERMISSIONS as string[]).includes(p))),
});

export type UpdateUserPermissionsRequest = z.infer<typeof updateUserPermissionsSchema>;

export const transferOwnershipSchema = z.object({
  newOwnerEmployeeId: z.number().int().positive(),
});

export type TransferOwnershipRequest = z.infer<typeof transferOwnershipSchema>;

export interface AdminUserInfo {
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  employeeNumber: string;
  userId: string | null;
  email: string | null;
  permissions: string[];
  isActive: boolean;
  isWorkspaceOwner: boolean;
  isSupervisor: boolean;
}

export interface HomeBaseResponse {
  id: string;
  title: string;
  isActive: boolean;
  createdAt: string;
}

export interface PayClassificationResponse {
  id: string;
  homeBaseId: string;
  title: string;
  isSalary: boolean;
  hourlyRate: number;
  isActive: boolean;
  createdAt: string;
}

export interface BenefitsResponse {
  id: string;
  title: string;
  isActive: boolean;
  lineItems: BenefitLineItemResponse[];
  createdAt: string;
}

export interface BenefitLineItemResponse {
  id: string;
  benefitId: string;
  title: string;
  isDeduction: boolean;
  isHourly: boolean;
  hourlyRate: number | null;
  percentage: number | null;
  createdAt: string;
}

// ─── Benefit Line Item Update ─────────────────────────────────

export const updateBenefitLineItemSchema = z.object({
  title: z.string().min(1).optional(),
  isDeduction: z.boolean().optional(),
  isHourly: z.boolean().optional(),
  hourlyRate: z.number().nullable().optional(),
  percentage: z.number().nullable().optional(),
});

export type UpdateBenefitLineItemRequest = z.infer<typeof updateBenefitLineItemSchema>;

export const updateTmDefaultRecipientsSchema = z.object({
  emails: z.array(z.string().email()),
});

// ─── Departments ─────────────────────────────────────────────

export interface DepartmentResponse {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export const createDepartmentSchema = z.object({
  name: z.string().min(1),
});

export const updateDepartmentSchema = z.object({
  name: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

export type CreateDepartmentRequest = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentRequest = z.infer<typeof updateDepartmentSchema>;

// ─── QB Account Mapping ────────────────────────────────────────

export const QB_ACCOUNT_TYPES = ['GROSS_PAY', 'BENEFITS', 'PAYROLL_TAX', 'WORKERS_COMP'] as const;
export type QbAccountType = (typeof QB_ACCOUNT_TYPES)[number];

export const QB_ACCOUNT_TYPE_LABELS: Record<QbAccountType, string> = {
  GROSS_PAY: 'Gross Pay',
  BENEFITS: 'Benefits',
  PAYROLL_TAX: 'Payroll Tax',
  WORKERS_COMP: 'Workers Comp',
};

export interface QbAccountMappingResponse {
  id: string;
  departmentId: string;
  departmentName: string;
  accountType: string;
  accountNumber: string;
  createdAt: string;
  updatedAt: string;
}

export const upsertQbAccountMappingSchema = z.object({
  departmentId: z.string().uuid(),
  accountType: z.enum(QB_ACCOUNT_TYPES),
  accountNumber: z.string().min(1),
});

export type UpdateTmDefaultRecipientsRequest = z.infer<typeof updateTmDefaultRecipientsSchema>;

export interface TmDefaultRecipientsResponse {
  emails: string[];
}

// ─── Company Info ─────────────────────────────────────────────

export interface CompanyInfoResponse {
  name: string;
  address: string;
  phone: string;
  website: string;
}

export const updateCompanyInfoSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
  phone: z.string().min(1),
  website: z.string().optional().default(''),
});
