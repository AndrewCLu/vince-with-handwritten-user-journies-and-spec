import { z } from 'zod';
import type {
  BenefitsResponse,
  DepartmentResponse,
  HomeBaseResponse,
  PayClassificationResponse,
} from './admin.js';

export const createEmployeeSchema = z.object({
  name: z.string().min(1),
  lastName: z.string().nullable().optional(),
  employeeNumber: z.string().min(1),
  companyEmail: z.string().email().nullable().optional(),
  phoneNumber: z.string().nullable().optional(),
  supervisorId: z.number().int().positive().nullable().optional(),
  isHourly: z.boolean(),
  departmentId: z.string().uuid(),
  workersCompRate: z.number().min(0).max(1).default(0),
  annualSalary: z.number().nullable().optional(),
  ptoVacationHours: z.number().nullable().optional(),
  ptoHolidayHours: z.number().nullable().optional(),
  ptoSickHours: z.number().nullable().optional(),
  ptoPersonalHours: z.number().nullable().optional(),
  ptoVacationDays: z.number().nullable().optional(),
  ptoHolidayDays: z.number().nullable().optional(),
  ptoSickDays: z.number().nullable().optional(),
  ptoPersonalDays: z.number().nullable().optional(),
  defaultHomeBaseId: z.string().uuid().nullable().optional(),
  defaultPayClassificationId: z.string().uuid().nullable().optional(),
  defaultBenefitsId: z.string().uuid().nullable().optional(),
  benefitsAppliedToPto: z.boolean().optional(),
  shiftDiff2nd: z.number().nullable().optional(),
  shiftDiff3rd: z.number().nullable().optional(),
  additionalHourlyRate: z.number().nullable().optional(),
  isProjectManager: z.boolean().optional(),
  isActive: z.boolean().default(true),
});

export type CreateEmployeeRequest = z.infer<typeof createEmployeeSchema>;

export const updateEmployeeSchema = createEmployeeSchema.partial();
export type UpdateEmployeeRequest = z.infer<typeof updateEmployeeSchema>;

export const updateEmployeeAdministrativeSettingsSchema = z.object({
  departmentId: z.string().uuid(),
  defaultHomeBaseId: z.string().uuid().nullable(),
  defaultPayClassificationId: z.string().uuid().nullable(),
  defaultBenefitsId: z.string().uuid().nullable(),
});

export type UpdateEmployeeAdministrativeSettingsRequest = z.infer<
  typeof updateEmployeeAdministrativeSettingsSchema
>;

export const updateEmployeeSupervisorSchema = z.object({
  supervisorId: z.number().int().positive().nullable(),
});

export type UpdateEmployeeSupervisorRequest = z.infer<typeof updateEmployeeSupervisorSchema>;

export const inviteEmployeeSchema = z.object({
  employeeId: z.number().int().positive(),
  email: z.string().email(),
});

export type InviteEmployeeRequest = z.infer<typeof inviteEmployeeSchema>;

export const employeeAccountStatusSchema = z.enum(['NOT_INVITED', 'INVITE_SENT', 'LINKED']);
export type EmployeeAccountStatus = z.infer<typeof employeeAccountStatusSchema>;

export interface EmployeeLookupItem {
  id: number;
  name: string;
  lastName?: string | null;
  employeeNumber: string;
}

export interface EmployeeBasicInfo {
  id: number;
  name: string;
  lastName?: string | null;
  employeeNumber: string;
  companyEmail: string | null;
  isProjectManager?: boolean;
  defaultHomeBaseId?: string | null;
  defaultPayClassificationId?: string | null;
  defaultBenefitsId?: string | null;
  benefitsAppliedToPto?: boolean | null;
  additionalHourlyRate?: number | null;
}

export interface EmployeeDetailedInfo {
  id: number;
  unique: string;
  name: string;
  lastName: string | null;
  employeeNumber: string;
  companyEmail: string | null;
  phoneNumber: string | null;
  supervisorId: number | null;
  supervisor: { id: number; name: string } | null;
  isHourly: boolean;
  departmentId: string;
  departmentName: string;
  workersCompRate: number;
  annualSalary: number | null;
  ptoVacationHours: number | null;
  ptoHolidayHours: number | null;
  ptoSickHours: number | null;
  ptoPersonalHours: number | null;
  ptoVacationDays: number | null;
  ptoHolidayDays: number | null;
  ptoSickDays: number | null;
  ptoPersonalDays: number | null;
  defaultHomeBaseId: string | null;
  defaultPayClassificationId: string | null;
  defaultBenefitsId: string | null;
  defaultHomeBaseTitle: string | null;
  defaultPayClassificationTitle: string | null;
  defaultBenefitsTitle: string | null;
  benefitsAppliedToPto: boolean | null;
  shiftDiff2nd: number | null;
  shiftDiff3rd: number | null;
  additionalHourlyRate: number | null;
  isProjectManager: boolean;
  isActive: boolean;
  userId: string | null;
  accountStatus: EmployeeAccountStatus;
  permissions: string[];
  createdAt: string;
}

export interface InvitationDetailsResponse {
  name: string;
  email: string;
}

export interface EmployeeFormOptionsResponse {
  homeBases: HomeBaseResponse[];
  payClassifications: PayClassificationResponse[];
  benefits: BenefitsResponse[];
  departments: DepartmentResponse[];
}

export interface PtoBalance {
  vacationRemaining: number;
  vacationTotal: number;
  holidayRemaining: number;
  holidayTotal: number;
  sickRemaining: number;
  sickTotal: number;
  personalRemaining: number;
  personalTotal: number;
  vacationDaysRemaining: number | null;
  vacationDaysTotal: number | null;
  holidayDaysRemaining: number | null;
  holidayDaysTotal: number | null;
  sickDaysRemaining: number | null;
  sickDaysTotal: number | null;
  personalDaysRemaining: number | null;
  personalDaysTotal: number | null;
}
