import { z } from 'zod';

export const runPayrollSchema = z.object({
  weekEndingDate: z.string().optional(),
  payrollTaxRate: z.number().min(0).max(1).default(0.0765),
  excludeUnapprovedEmployees: z.boolean().optional(),
});

export const bulkExportPayrollSchema = z.object({
  payrollRunIds: z.array(z.string().uuid()).min(1),
});

export const updatePayrollTaxRateSchema = z.object({
  payrollTaxRate: z.number().min(0).max(1),
});

export const updatePayrollEntrySchema = z.object({
  totalStHours: z.number().min(0).optional(),
  totalOtHours: z.number().min(0).optional(),
  totalDtHours: z.number().min(0).optional(),
  ptoVacationHours: z.number().min(0).optional(),
  ptoHolidayHours: z.number().min(0).optional(),
  ptoSickHours: z.number().min(0).optional(),
  ptoPersonalHours: z.number().min(0).optional(),
  hourlyRate: z.number().min(0).optional(),
  qbAccountNumber: z.string().optional(),
});

export type UpdatePayrollEntryRequest = z.infer<typeof updatePayrollEntrySchema>;

export type RunPayrollRequest = z.infer<typeof runPayrollSchema>;
export type BulkExportPayrollRequest = z.infer<typeof bulkExportPayrollSchema>;

export interface PayrollBenefitSnapshotResponse {
  id: string;
  payrollEntryId: string;
  benefitLineItemId: string | null;
  title: string;
  isDeduction: boolean;
  isHourly: boolean;
  rate: number;
  totalHoursApplied: number;
  calculatedAmount: number;
  createdAt: string;
}

export interface PayrollEntryResponse {
  id: string;
  payrollRunId: string;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  employeeNumber: string;
  homeBaseTitle: string;
  payClassificationTitle: string;
  hourlyRate: number;
  totalStHours: number;
  totalOtHours: number;
  totalDtHours: number;
  ptoVacationHours: number;
  ptoHolidayHours: number;
  ptoSickHours: number;
  ptoPersonalHours: number;
  totalLaborCost: number;
  totalPtoCost: number;
  totalBenefitsCost: number;
  totalDeductionsCost: number;
  additionalPay: number;
  payrollTaxAmount: number;
  benefitsAppliedToPto: boolean;
  qbAccountNumber: string | null;
  benefitSnapshots: PayrollBenefitSnapshotResponse[];
  createdAt: string;
}

export interface PayrollRunResponse {
  id: string;
  weekEndingDate: string;
  runDate: string;
  runByUserId: string;
  isLocked: boolean;
  payrollTaxRate: number;
  entries: PayrollEntryResponse[];
  totalLaborCost: number;
  totalPtoCost: number;
  totalBenefitsCost: number;
  totalDeductionsCost: number;
  totalAdditionalPay: number;
  totalPayrollTax: number;
  createdAt: string;
}

export interface PayrollRunListItem {
  id: string;
  weekEndingDate: string;
  runDate: string;
  isLocked: boolean;
  payrollTaxRate: number;
  totalLaborCost: number;
  totalBenefitsCost: number;
  totalPayrollTax: number;
  employeeCount: number;
}

export interface MyPayrollHistoryEntry {
  id: string;
  payrollRunId: string;
  weekEndingDate: string;
  runDate: string;
  hourlyRate: number;
  totalStHours: number;
  totalOtHours: number;
  totalDtHours: number;
  ptoVacationHours: number;
  ptoHolidayHours: number;
  ptoSickHours: number;
  ptoPersonalHours: number;
  totalLaborCost: number;
  totalPtoCost: number;
  totalBenefitsCost: number;
  totalDeductionsCost: number;
  additionalPay: number;
  payrollTaxAmount: number;
}
