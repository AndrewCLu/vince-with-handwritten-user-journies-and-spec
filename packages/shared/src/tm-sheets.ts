import { z } from 'zod';

export const createTmEmployeeEntrySchema = z.object({
  employeeId: z.number().int().positive(),
  date: z.string(),
  straightTimeHours: z.number().min(0).default(0),
  overtimeHours: z.number().min(0).default(0),
  doubleTimeHours: z.number().min(0).default(0),
  rate: z.number().min(0).nullable().optional(),
  amount: z.number().min(0).nullable().optional(),
});

export const createTmEquipmentEntrySchema = z.object({
  equipment: z.string().min(1),
  date: z.string(),
  unitOfMeasure: z.string().nullable().optional(),
  quantity: z.number().int().positive().default(1),
});

export const createTmSubcontractorEntrySchema = z.object({
  subcontractor: z.string().min(1),
  hours: z.number().min(0).nullable().optional(),
  date: z.string(),
});

export const createTmMaterialEntrySchema = z.object({
  material: z.string().min(1),
  date: z.string(),
  unitOfMeasure: z.string().nullable().optional(),
  quantity: z.number().int().positive().default(1),
});

export const createTmOtherEntrySchema = z.object({
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  quantity: z.number().min(0).default(1),
  unitOfMeasure: z.string().nullable().optional(),
  total: z.number().nullable().optional(),
  date: z.string(),
});

export const createTmSheetSchema = z.object({
  projectId: z.number().int().positive(),
  description: z.string().nullable().optional(),
  pictureUrls: z.array(z.string()).optional(),
  laborPhotos: z.array(z.string()).optional(),
  materialPhotos: z.array(z.string()).optional(),
  equipmentPhotos: z.array(z.string()).optional(),
  subcontractorPhotos: z.array(z.string()).optional(),
  otherPhotos: z.array(z.string()).optional(),
  customerRepresentativeName: z.string().nullable().optional(),
  customerRepresentativeEmail: z.string().email().nullable().optional(),
  customerRepresentativePhoneNumber: z.string().nullable().optional(),
  signerName: z.string().nullable().optional(),
  signatureData: z.string().nullable().optional(),
  spectraSignerEmployeeId: z.number().int().positive().nullable().optional(),
  spectraSignatureData: z.string().nullable().optional(),
  emailRecipients: z.array(z.string().email()).optional(),
  emailCcRecipients: z.array(z.string().email()).optional(),
  isDraft: z.boolean().optional(),
  isComplete: z.boolean().optional(),
  employees: z.array(createTmEmployeeEntrySchema).optional(),
  equipment: z.array(createTmEquipmentEntrySchema).optional(),
  subcontractors: z.array(createTmSubcontractorEntrySchema).optional(),
  materials: z.array(createTmMaterialEntrySchema).optional(),
  others: z.array(createTmOtherEntrySchema).optional(),
});

export type CreateTmSheetRequest = z.infer<typeof createTmSheetSchema>;

export const updateTmSheetSchema = createTmSheetSchema.partial();
export type UpdateTmSheetRequest = z.infer<typeof updateTmSheetSchema>;

export const tmEmployeeSignatureSchema = z.object({
  signatureData: z.string().min(1),
  employeeId: z.number().int().positive().optional(),
});

export type TmEmployeeSignatureRequest = z.infer<typeof tmEmployeeSignatureSchema>;

export const tmCustomerSignatureSchema = z.object({
  signatureData: z.string().min(1),
  signerName: z.string().min(1).nullable().optional(),
  customerRepresentativeId: z.number().int().positive().optional(),
  customerRepresentativeEmail: z.string().email().optional(),
  customerRepresentativePhoneNumber: z.string().optional(),
  additionalRecipients: z.array(z.string().email()).optional(),
});

export type TmCustomerSignatureRequest = z.infer<typeof tmCustomerSignatureSchema>;

export const redistributeTmFinalCopySchema = z.object({
  additionalRecipients: z.array(z.string().email()).optional(),
});

export type RedistributeTmFinalCopyRequest = z.infer<typeof redistributeTmFinalCopySchema>;

export const sendSignatureRequestSchema = z
  .object({
    customerRepresentativeId: z.number().int().positive().optional(),
    email: z.string().email().optional(),
    name: z.string().optional(),
  })
  .refine((d) => d.customerRepresentativeId != null || (d.email != null && d.email.length > 0), {
    message: 'Either customerRepresentativeId or email is required',
  });

export type SendSignatureRequestRequest = z.infer<typeof sendSignatureRequestSchema>;

export const customerSignaturePublicSchema = z.object({
  token: z.string().min(1),
  signatureData: z.string().min(1),
  signerName: z.string().optional(),
});

export type CustomerSignaturePublicRequest = z.infer<typeof customerSignaturePublicSchema>;

export interface TmActionResponse {
  success: boolean;
  message: string;
}

export type TmSheetStatus = 'DRAFT' | 'AWAITING_SIGNATURES' | 'COMPLETE';

export interface TmEmployeeEntryResponse {
  id: string;
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  date: string;
  straightTimeHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  rate: number | null;
  amount: number | null;
}

export interface TmEquipmentEntryResponse {
  id: string;
  equipment: string;
  date: string;
  unitOfMeasure: string | null;
  quantity: number;
}

export interface TmSubcontractorEntryResponse {
  id: string;
  subcontractor: string;
  hours: number | null;
  date: string;
}

export interface TmMaterialEntryResponse {
  id: string;
  material: string;
  date: string;
  unitOfMeasure: string | null;
  quantity: number;
}

export interface TmOtherEntryResponse {
  id: string;
  name: string;
  description: string | null;
  quantity: number;
  unitOfMeasure: string | null;
  total: number | null;
  date: string;
}

export interface TmSheetResponse {
  id: string;
  projectId: number;
  projectName: string;
  projectJobNumber: string;
  projectSiteAddress: string | null;
  customerId: number;
  customerName: string;
  customerAddress: string;
  tmNumber: number;
  tmSheetUrl: string | null;
  description: string | null;
  pictureUrls: string[];
  laborPhotos: string[];
  materialPhotos: string[];
  equipmentPhotos: string[];
  subcontractorPhotos: string[];
  otherPhotos: string[];
  customerRepresentativeName: string | null;
  customerRepresentativeEmail: string | null;
  customerRepresentativePhoneNumber: string | null;
  signerName: string | null;
  signatureUrl: string | null;
  spectraSignerEmployeeId: number | null;
  spectraSignerName: string | null;
  spectraSignatureUrl: string | null;
  spectraSignatureSkipped: boolean;
  customerSignatureSkipped: boolean;
  isDraft: boolean;
  isComplete: boolean;
  status: TmSheetStatus;
  emailRecipients: string[];
  emailCcRecipients: string[];
  signatureRequestSentTo: string | null;
  employees: TmEmployeeEntryResponse[];
  equipment: TmEquipmentEntryResponse[];
  subcontractors: TmSubcontractorEntryResponse[];
  materials: TmMaterialEntryResponse[];
  others: TmOtherEntryResponse[];
  createdAt: string;
}

/** Read-only summary for public sign page (no auth required) */
export interface TmSheetSignPageResponse {
  id: string;
  tmNumber: number;
  projectName: string;
  projectJobNumber: string;
  customerName: string;
  description: string | null;
  customerRepresentativeName: string | null;
  employees: TmEmployeeEntryResponse[];
  equipment: TmEquipmentEntryResponse[];
  materials: TmMaterialEntryResponse[];
  subcontractors: TmSubcontractorEntryResponse[];
  others: TmOtherEntryResponse[];
  pictureUrls: string[];
}

export interface TmEmailRecipientPreview {
  email: string;
  name: string | null;
  source: 'customer_rep' | 'project_recipient' | 'spectra_rep' | 'submitter';
}

export interface TmEmailPreviewResponse {
  recipients: TmEmailRecipientPreview[];
}

// Auto-pull project data types for pre-populating T&M sheets
export interface TmProjectTimeEntry {
  employeeId: number;
  employeeName: string;
  employeeFirstName: string;
  employeeLastName: string;
  date: string;
  standardTimeHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
}

export interface TmProjectMaterialEntry {
  material: string;
  date: string;
  unitOfMeasure: string | null;
  quantity: number;
  amount: number;
  receiptUrl: string | null;
}

export interface TmProjectSubcontractorEntry {
  subcontractor: string;
  date: string;
  amount: number;
  receiptUrl: string | null;
}

export interface TmProjectEquipmentEntry {
  equipment: string;
  date: string;
  quantity: number;
  amount: number;
  receiptUrl: string | null;
}

export interface TmProjectDataResponse {
  timeEntries: TmProjectTimeEntry[];
  materialEntries: TmProjectMaterialEntry[];
  subcontractorEntries: TmProjectSubcontractorEntry[];
  equipmentEntries: TmProjectEquipmentEntry[];
  receiptUrls: string[];
}

// ─── Equipment settings CRUD ───────────────────────────────────

export interface EquipmentResponse {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
}

export const createEquipmentSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.string().max(255).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
});

export type CreateEquipmentRequest = z.infer<typeof createEquipmentSchema>;

export const updateEquipmentSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  type: z.string().max(255).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateEquipmentRequest = z.infer<typeof updateEquipmentSchema>;
