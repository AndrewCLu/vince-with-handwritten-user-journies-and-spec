import { z } from 'zod';

export const JobStatus = {
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

export type JobStatusValue = (typeof JobStatus)[keyof typeof JobStatus];

export const createProjectSchema = z.object({
  name: z.string().min(1),
  jobNumber: z.string().min(1),
  customerId: z.number().int().positive(),
  siteAddress: z.string().nullable().optional(),
  billingAddress: z.string().nullable().optional(),
  startDate: z.string().nullable().optional(),
  completionDeadline: z.string().nullable().optional(),
  overhead: z.string().nullable().optional(),
  markup: z.string().nullable().optional(),
  projectManagerId: z.number().int().positive().nullable().optional(),
  estimator: z.string().nullable().optional(),
  estimateNumber: z.string().nullable().optional(),
  estimateMaterialAmount: z.number().nullable().optional(),
  estimateSubcontractorAmount: z.number().nullable().optional(),
  estimateRentalAmount: z.number().nullable().optional(),
  estimateToolsGeneralAmount: z.number().nullable().optional(),
  dateAwarded: z.string().nullable().optional(),
  jobStatus: z
    .enum([JobStatus.ACTIVE, JobStatus.COMPLETED, JobStatus.CANCELLED])
    .default(JobStatus.ACTIVE),
  customerPoNumber: z.string().nullable().optional(),
  generalContractor: z.string().nullable().optional(),
  generalContractorJobNumber: z.string().nullable().optional(),
  generalContractorOfficePhoneNumber: z.string().nullable().optional(),
  generalContractorProjectManager: z.string().nullable().optional(),
  generalContractorProjectManagerCellNumber: z.string().nullable().optional(),
  generalContractorSuperIntendent: z.string().nullable().optional(),
  generalContractorSuperIntendentCellNumber: z.string().nullable().optional(),
  projectBidAmount: z.number().nullable().optional(),
  bidAverageHourlyRate: z.number().nullable().optional(),
  bidTotalHours: z.number().nullable().optional(),
  isRecurringBilling: z.boolean().default(false),
  pencilCopyMonthlyDate: z.number().int().min(1).max(31).nullable().optional(),
  invoiceMonthlyDate: z.number().int().min(1).max(31).nullable().optional(),
});

export type CreateProjectRequest = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = createProjectSchema.partial();
export type UpdateProjectRequest = z.infer<typeof updateProjectSchema>;

export const updateProjectStatusSchema = z.object({
  jobStatus: z.enum([JobStatus.ACTIVE, JobStatus.COMPLETED, JobStatus.CANCELLED]),
});

export type UpdateProjectStatusRequest = z.infer<typeof updateProjectStatusSchema>;

export interface ProjectListItem {
  id: number;
  name: string;
  jobNumber: string;
  customerId: number;
  startDate: string | null;
  completionDeadline: string | null;
  isCompleted: boolean;
  customerName: string;
  customerIsActive: boolean;
  jobStatus: JobStatusValue;
}

export interface ProjectFinancialSummary {
  projectBidAmount: number | null;
  totalSpent: number;
  laborTotal: number;
  laborSpent: number;
  laborBaseCost: number;
  laborEmployerBenefits: number;
  laborPayrollTax: number;
  laborWorkersComp: number;
  laborFullyBurdenedCost: number;
  changeOrdersApproved: number;
  tmAmount: number;
  totalProjectAmount: number;
  materialBudget: number;
  materialSpent: number;
  materialRemaining: number;
  subcontractorBudget: number;
  subcontractorSpent: number;
  subcontractorRemaining: number;
  rentalBudget: number;
  rentalSpent: number;
  rentalRemaining: number;
  toolsGeneralBudget: number;
  toolsGeneralSpent: number;
  toolsGeneralRemaining: number;
  bidAmountBilled: number;
  bidAmountReceived: number;
  bidAverageHourlyRate: number | null;
  bidTotalHours: number | null;
  currentAverageHourlyRate: number;
  totalHoursWorked: number;
  hoursRemaining: number;
  actualBurdenedHourlyRate: number;
  adjustedHoursRemaining: number;
}

export interface ProjectDetailResponse {
  id: number;
  name: string;
  jobNumber: string;
  customerId: number;
  customerName: string;
  siteAddress: string | null;
  billingAddress: string | null;
  startDate: string | null;
  completionDeadline: string | null;
  dateCompleted: string | null;
  dateClosed: string | null;
  invoiceNumbers: string[];
  overhead: string | null;
  markup: string | null;
  projectManagerId: number | null;
  projectManagerName: string | null;
  estimator: string | null;
  estimateNumber: string | null;
  estimateMaterialAmount: number | null;
  estimateSubcontractorAmount: number | null;
  estimateRentalAmount: number | null;
  estimateToolsGeneralAmount: number | null;
  dateAwarded: string | null;
  jobStatus: JobStatusValue;
  customerPoNumber: string | null;
  generalContractor: string | null;
  generalContractorJobNumber: string | null;
  generalContractorOfficePhoneNumber: string | null;
  generalContractorProjectManager: string | null;
  generalContractorProjectManagerCellNumber: string | null;
  generalContractorSuperIntendent: string | null;
  generalContractorSuperIntendentCellNumber: string | null;
  projectBidAmount: number | null;
  bidAverageHourlyRate: number | null;
  bidTotalHours: number | null;
  isRecurringBilling: boolean;
  pencilCopyMonthlyDate: number | null;
  invoiceMonthlyDate: number | null;
  isCompleted: boolean;
  financialSummary: ProjectFinancialSummary;
  createdAt: string;
}

export interface ProjectTmRecipientResponse {
  id: string;
  projectId: number;
  email: string;
  name: string | null;
  isSigner: boolean;
  createdAt: string;
}

export const createProjectTmRecipientSchema = z.object({
  projectId: z.number().int().positive(),
  email: z.string().email(),
  name: z.string().nullable().optional(),
  isSigner: z.boolean().optional(),
});

export type CreateProjectTmRecipientRequest = z.infer<typeof createProjectTmRecipientSchema>;

export const updateProjectTmRecipientSchema = z.object({
  isSigner: z.boolean().optional(),
});

export type UpdateProjectTmRecipientRequest = z.infer<typeof updateProjectTmRecipientSchema>;
