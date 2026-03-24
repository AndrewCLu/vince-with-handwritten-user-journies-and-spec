import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logging.js';
import { sendEmail } from '../lib/email.js';
import { uploadBase64File, getDownloadUrl } from '../lib/storage.js';
import { generateTmSheetPdf, type TmSheetPdfData } from '../lib/tm-pdf.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getEmployeePermissions, isWorkspaceOwner } from '../middleware/permissions.js';
import { randomBytes } from 'crypto';
import {
  createTmSheetSchema,
  updateTmSheetSchema,
  tmEmployeeSignatureSchema,
  tmCustomerSignatureSchema,
  redistributeTmFinalCopySchema,
  sendSignatureRequestSchema,
  customerSignaturePublicSchema,
  PERMISSIONS,
  type TmSheetResponse,
  type TmProjectDataResponse,
  type TmEmailRecipientPreview,
  type TmEmailPreviewResponse,
  type TmActionResponse,
  type TmSheetStatus,
  type TmSheetSignPageResponse,
  type CompanyInfoResponse,
  getFullName,
} from '@spectra/shared';

const router = Router();

const includeFields = {
  project: {
    select: {
      name: true,
      jobNumber: true,
      siteAddress: true,
      customerId: true,
      customer: { select: { id: true, name: true, address: true } },
    },
  },
  employees: {
    include: { employee: { select: { name: true, lastName: true } } },
  },
  equipment: true,
  subcontractors: true,
  materials: true,
  others: true,
};

const DEFAULT_COMPANY_INFO: CompanyInfoResponse = {
  name: 'Spectra Electrical Construction LLC',
  address: '2703 Bellows Court\nWilmington, DE 19810',
  phone: '(302) 287-0473',
  website: '',
};

async function getCompanyInfo(): Promise<CompanyInfoResponse> {
  const setting = await prisma.adminSetting.findUnique({
    where: { key: 'company_info' },
  });
  if (setting && typeof setting.value === 'object' && setting.value !== null) {
    return { ...DEFAULT_COMPANY_INFO, ...(setting.value as Record<string, unknown>) };
  }
  return DEFAULT_COMPANY_INFO;
}

/**
 * Maps a database T&M sheet to the API response format.
 */
function getTmSheetStatus(sheet: {
  isDraft?: boolean;
  signatureUrl?: string | null;
  spectraSignatureUrl?: string | null;
  spectraSignatureSkipped?: boolean;
  customerSignatureSkipped?: boolean;
}): TmSheetStatus {
  if (sheet.isDraft) return 'DRAFT';
  const hasSpectra = sheet.spectraSignatureUrl || sheet.spectraSignatureSkipped;
  const hasCustomer = sheet.signatureUrl || sheet.customerSignatureSkipped;
  if (hasSpectra && hasCustomer) return 'COMPLETE';
  return 'AWAITING_SIGNATURES';
}

async function mapTmSheet(sheet: any): Promise<TmSheetResponse> {
  // Resolve storage keys to pre-signed download URLs for signature images
  const [signatureUrl, spectraSignatureUrl] = await Promise.all([
    sheet.signatureUrl ? getDownloadUrl(sheet.signatureUrl) : Promise.resolve(null),
    sheet.spectraSignatureUrl ? getDownloadUrl(sheet.spectraSignatureUrl) : Promise.resolve(null),
  ]);

  // Check for active signature request
  let signatureRequestSentTo: string | null = null;
  if (!sheet.signatureUrl && !sheet.customerSignatureSkipped && !sheet.isDraft) {
    const activeToken = await prisma.tmSignatureToken.findFirst({
      where: { tmSheetId: sheet.id, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (activeToken) {
      signatureRequestSentTo =
        activeToken.recipientEmail ?? sheet.customerRepresentativeEmail ?? null;
    }
  }

  return {
    id: sheet.id,
    projectId: sheet.projectId,
    projectName: sheet.project.name,
    projectJobNumber: sheet.project.jobNumber,
    projectSiteAddress: sheet.project.siteAddress ?? null,
    customerId: sheet.project.customer?.id ?? sheet.project.customerId,
    customerName: sheet.project.customer?.name ?? '',
    customerAddress: sheet.project.customer?.address ?? '',
    tmNumber: sheet.tmNumber,
    tmSheetUrl: sheet.tmSheetUrl,
    description: sheet.description,
    pictureUrls: sheet.pictureUrls,
    laborPhotos: sheet.laborPhotos ?? [],
    materialPhotos: sheet.materialPhotos ?? [],
    equipmentPhotos: sheet.equipmentPhotos ?? [],
    subcontractorPhotos: sheet.subcontractorPhotos ?? [],
    otherPhotos: sheet.otherPhotos ?? [],
    customerRepresentativeName: sheet.customerRepresentativeName,
    customerRepresentativeEmail: sheet.customerRepresentativeEmail,
    customerRepresentativePhoneNumber: sheet.customerRepresentativePhoneNumber,
    signatureUrl,
    signerName: sheet.signerName ?? null,
    spectraSignerEmployeeId: sheet.spectraSignerEmployeeId ?? null,
    spectraSignerName: sheet.spectraSignerName ?? null,
    spectraSignatureUrl,
    spectraSignatureSkipped: sheet.spectraSignatureSkipped ?? false,
    customerSignatureSkipped: sheet.customerSignatureSkipped ?? false,
    isDraft: sheet.isDraft ?? false,
    isComplete: sheet.isComplete ?? false,
    status: getTmSheetStatus(sheet),
    emailRecipients: sheet.emailRecipients,
    emailCcRecipients: sheet.emailCcRecipients ?? [],
    signatureRequestSentTo,
    employees: sheet.employees.map((e: any) => ({
      id: e.id,
      employeeId: e.employeeId,
      employeeName: getFullName(e.employee),
      employeeFirstName: e.employee.name,
      employeeLastName: e.employee.lastName ?? '',
      date: e.date.toISOString(),
      straightTimeHours: e.straightTimeHours,
      overtimeHours: e.overtimeHours,
      doubleTimeHours: e.doubleTimeHours,
      rate: e.rate ?? null,
      amount: e.amount ?? null,
    })),
    equipment: sheet.equipment.map((e: any) => ({
      id: e.id,
      equipment: e.equipment,
      date: e.date.toISOString(),
      unitOfMeasure: e.unitOfMeasure ?? null,
      quantity: e.quantity,
    })),
    subcontractors: sheet.subcontractors.map((s: any) => ({
      id: s.id,
      subcontractor: s.subcontractor,
      hours: s.hours,
      date: s.date.toISOString(),
    })),
    materials: sheet.materials.map((m: any) => ({
      id: m.id,
      material: m.material,
      date: m.date.toISOString(),
      unitOfMeasure: m.unitOfMeasure,
      quantity: m.quantity,
    })),
    others: (sheet.others ?? []).map((o: any) => ({
      id: o.id,
      name: o.name,
      description: o.description ?? null,
      quantity: o.quantity,
      unitOfMeasure: o.unitOfMeasure ?? null,
      total: o.total ?? null,
      date: o.date.toISOString(),
    })),
    createdAt: sheet.createdAt.toISOString(),
  };
}

/**
 * Builds a TmSheetPdfData object from a fully-included database sheet.
 */
async function buildPdfData(sheet: any): Promise<TmSheetPdfData> {
  // Resolve storage keys to signed download URLs
  const [signatureUrl, spectraSignatureUrl, companyInfo] = await Promise.all([
    sheet.signatureUrl ? getDownloadUrl(sheet.signatureUrl) : Promise.resolve(null),
    sheet.spectraSignatureUrl ? getDownloadUrl(sheet.spectraSignatureUrl) : Promise.resolve(null),
    getCompanyInfo(),
  ]);
  const pictureUrls = await Promise.all(
    (sheet.pictureUrls as string[]).map((key) => getDownloadUrl(key)),
  );
  const laborPhotos = await Promise.all(
    ((sheet.laborPhotos as string[]) ?? []).map((key) => getDownloadUrl(key)),
  );
  const materialPhotos = await Promise.all(
    ((sheet.materialPhotos as string[]) ?? []).map((key) => getDownloadUrl(key)),
  );
  const equipmentPhotos = await Promise.all(
    ((sheet.equipmentPhotos as string[]) ?? []).map((key) => getDownloadUrl(key)),
  );
  const subcontractorPhotos = await Promise.all(
    ((sheet.subcontractorPhotos as string[]) ?? []).map((key) => getDownloadUrl(key)),
  );
  const otherPhotos = await Promise.all(
    ((sheet.otherPhotos as string[]) ?? []).map((key) => getDownloadUrl(key)),
  );

  return {
    companyName: companyInfo.name,
    companyAddress: companyInfo.address,
    companyPhone: companyInfo.phone,
    tmNumber: sheet.tmNumber,
    projectName: sheet.project.name,
    projectJobNumber: sheet.project.jobNumber,
    projectSiteAddress: sheet.project.siteAddress ?? null,
    customerName: sheet.project.customer.name,
    customerAddress: sheet.project.customer.address,
    description: sheet.description,
    customerRepresentativeName: sheet.customerRepresentativeName,
    signatureUrl,
    signerName: sheet.signerName ?? null,
    spectraSignerName: sheet.spectraSignerName ?? null,
    spectraSignatureUrl,
    pictureUrls,
    laborPhotos,
    materialPhotos,
    equipmentPhotos,
    subcontractorPhotos,
    otherPhotos,
    employees: sheet.employees.map((e: any) => ({
      employeeName: getFullName(e.employee),
      date: e.date,
      straightTimeHours: e.straightTimeHours,
      overtimeHours: e.overtimeHours,
      doubleTimeHours: e.doubleTimeHours,
    })),
    equipment: sheet.equipment.map((e: any) => ({
      equipment: e.equipment,
      date: e.date,
      unitOfMeasure: e.unitOfMeasure ?? null,
      quantity: e.quantity,
    })),
    materials: sheet.materials.map((m: any) => ({
      material: m.material,
      date: m.date,
      unitOfMeasure: m.unitOfMeasure,
      quantity: m.quantity,
    })),
    subcontractors: sheet.subcontractors.map((s: any) => ({
      subcontractor: s.subcontractor,
      date: s.date,
      hours: s.hours,
    })),
    others: (sheet.others ?? []).map((o: any) => ({
      name: o.name,
      description: o.description ?? null,
      quantity: o.quantity,
      unitOfMeasure: o.unitOfMeasure ?? null,
      total: o.total ?? null,
      date: o.date,
    })),
    createdAt: sheet.createdAt,
  };
}

/**
 * Collects all email recipients for a T&M sheet (deduplicated).
 * The emailRecipients array from the sheet is the source of truth — it is
 * managed by the frontend and already includes project recipients, customer
 * reps, and signers. We just add the submitter's email.
 */
function collectRecipients(submitterEmail: string, sheetRecipients: string[]): string[] {
  const emails = new Set<string>(sheetRecipients.map((e) => e.toLowerCase()));
  emails.add(submitterEmail.toLowerCase());
  return Array.from(emails);
}

function collectCcRecipients(sheetCcRecipients: string[]): string[] {
  return [...new Set(sheetCcRecipients.map((e) => e.toLowerCase()))];
}

async function canManageTmSheet(
  authReq: AuthenticatedRequest,
  createdByUserId: string,
): Promise<boolean> {
  if (createdByUserId === authReq.user.id) return true;
  if (!authReq.user.employeeId) return false;
  const permissions = await getEmployeePermissions(authReq.user.employeeId);
  return permissions.has(PERMISSIONS.PROJECTS_VIEW) || permissions.has(PERMISSIONS.TM_CREATE_EDIT);
}

const SIGNATURE_TOKEN_EXPIRY_DAYS = 7;

async function sendSignatureRequestEmailWithLink(
  sheet: any,
  repEmail: string,
  repName: string,
  signUrl: string,
): Promise<void> {
  const companyInfo = await getCompanyInfo();
  await sendEmail({
    to: [repEmail],
    subject: `Signature requested: T&M Tag #${sheet.tmNumber} - ${sheet.project.jobNumber}`,
    html: `
<div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: 0 auto;">
  <div style="background-color: #1a237e; padding: 20px 24px;">
    <h1 style="color: #ffffff; margin: 0; font-size: 20px;">${companyInfo.name}</h1>
  </div>
  <div style="padding: 24px; border: 1px solid #e5e7eb; border-top: none;">
    <p style="font-size: 16px; color: #111827;">Hello${repName ? ` ${repName}` : ''},</p>
    <p style="font-size: 14px; color: #374151; line-height: 1.6;">
      ${companyInfo.name} is requesting your signature on a Time & Material (T&M) tag documenting work performed on your project.
    </p>
    <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
      <tr>
        <td style="padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; font-size: 13px; color: #6b7280; width: 120px;">T&M Tag #</td>
        <td style="padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-weight: 600;">SEC-${sheet.tmNumber}</td>
      </tr>
      <tr>
        <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-size: 13px; color: #6b7280;">Job Number</td>
        <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-size: 13px; color: #111827;">${sheet.project.jobNumber}</td>
      </tr>
      <tr>
        <td style="padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; font-size: 13px; color: #6b7280;">Project</td>
        <td style="padding: 8px 12px; background: #f9fafb; border: 1px solid #e5e7eb; font-size: 13px; color: #111827;">${sheet.project.name}</td>
      </tr>
    </table>
    <div style="text-align: center; margin: 24px 0;">
      <a href="${signUrl}" style="display: inline-block; background-color: #1a237e; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; font-size: 16px; font-weight: 600;">View &amp; Sign T&amp;M Sheet</a>
    </div>
    <p style="font-size: 13px; color: #6b7280; line-height: 1.5;">
      This link is unique to you and does not require a login. It will expire in ${SIGNATURE_TOKEN_EXPIRY_DAYS} days.
    </p>
    <p style="font-size: 13px; color: #6b7280;">If you have questions, please contact your ${companyInfo.name} foreman.</p>
  </div>
</div>
`,
  });
}

async function sendFinalTmCopyEmail(sheet: any, submitterEmail: string): Promise<void> {
  const pdfData = await buildPdfData(sheet);
  const pdfBuffer = await generateTmSheetPdf(pdfData);
  const recipients = collectRecipients(submitterEmail, sheet.emailRecipients);
  const ccRecipients = collectCcRecipients(sheet.emailCcRecipients ?? []);
  const filename = `TM-Tag-${sheet.tmNumber}-${sheet.project.jobNumber}.pdf`;

  await sendEmail({
    to: recipients,
    cc: ccRecipients.length > 0 ? ccRecipients : undefined,
    subject: `T&M Tag #${sheet.tmNumber} - ${sheet.project.jobNumber} - ${sheet.project.name}`,
    html: `<p>Please find attached the signed Time and Material Tag #${sheet.tmNumber} for project ${sheet.project.jobNumber} - ${sheet.project.name}.</p>`,
    attachments: [
      {
        filename,
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });
}

/**
 * GET /api/tm-sheets
 * Returns all T&M sheets for any authenticated user.
 * Optional query params:
 *   - projectId: filter by project
 *   - customerId: filter by customer (via project.customerId)
 *   - startDate: filter T&M sheets created on or after this date (ISO string)
 *   - endDate: filter T&M sheets created on or before this date (ISO string)
 *   - sortBy: 'tmNumber' | 'createdAt' | 'projectName' (default: 'createdAt')
 *   - sortOrder: 'asc' | 'desc' (default: 'desc')
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;
    const customerId = req.query.customerId ? parseInt(req.query.customerId as string) : undefined;
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

    const where: Prisma.TmSheetWhereInput = {};
    if (projectId && !isNaN(projectId)) {
      where.projectId = projectId;
    }
    if (customerId && !isNaN(customerId)) {
      where.project = { customerId };
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate && !isNaN(startDate.getTime())) {
        (where.createdAt as Prisma.DateTimeFilter).gte = startDate;
      }
      if (endDate && !isNaN(endDate.getTime())) {
        (where.createdAt as Prisma.DateTimeFilter).lte = endDate;
      }
    }

    // Sorting
    const sortBy = (req.query.sortBy as string) || 'createdAt';
    const sortOrder = (req.query.sortOrder as string) === 'asc' ? 'asc' : 'desc';

    let orderBy: Record<string, unknown>;
    switch (sortBy) {
      case 'tmNumber':
        orderBy = { tmNumber: sortOrder };
        break;
      case 'projectName':
        orderBy = { project: { name: sortOrder } };
        break;
      case 'createdAt':
      default:
        orderBy = { createdAt: sortOrder };
        break;
    }

    const sheets = await prisma.tmSheet.findMany({
      where,
      include: includeFields,
      orderBy,
    });

    res.json({ data: await Promise.all(sheets.map(mapTmSheet)) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch T&M sheets');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tm-sheets/email-preview/:projectId
 * Returns the list of email recipients that would receive a T&M sheet for this project.
 * Includes customer reps with canReceiveTmEmail and project-level TM recipients.
 */
router.get('/email-preview/:projectId', requireAuth, async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId as string);
    if (isNaN(projectId)) {
      res.status(400).json({ error: 'Invalid project ID' });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { customerId: true },
    });
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const recipients: TmEmailRecipientPreview[] = [];
    const seen = new Set<string>();

    // Customer reps with canReceiveTmEmail
    const reps = await prisma.customerRepresentative.findMany({
      where: { customerId: project.customerId, canReceiveTmEmail: true },
      select: { email: true, name: true },
    });
    for (const r of reps) {
      const key = r.email.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        recipients.push({ email: r.email, name: r.name, source: 'customer_rep' });
      }
    }

    // Spectra representatives (CC recipients)
    const spectraReps = await prisma.customerSpectraRepresentative.findMany({
      where: { customerId: project.customerId },
      include: { employee: { select: { companyEmail: true, name: true, lastName: true } } },
    });
    for (const r of spectraReps) {
      if (!r.employee.companyEmail) continue;
      const key = r.employee.companyEmail.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        recipients.push({
          email: r.employee.companyEmail,
          name: getFullName(r.employee),
          source: 'spectra_rep',
        });
      }
    }

    // Project-level TM recipients (Spectra members)
    const projectRecipients = await prisma.projectTmRecipient.findMany({
      where: { projectId },
      select: { email: true, name: true },
    });
    for (const r of projectRecipients) {
      const key = r.email.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        recipients.push({ email: r.email, name: r.name, source: 'project_recipient' });
      }
    }

    const data: TmEmailPreviewResponse = { recipients };
    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch T&M email preview');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tm-sheets/project-data/:projectId
 * Returns existing project entries (time, materials, subcontractors, equipment/rentals)
 * for pre-populating a T&M sheet. Includes receipt URLs for auto-attachment.
 */
router.get('/project-data/:projectId', requireAuth, async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId as string);
    if (isNaN(projectId)) {
      res.status(400).json({ error: 'Invalid project ID' });
      return;
    }

    const [timeEntries, materialEntries, subcontractorEntries, rentalEntries] = await Promise.all([
      prisma.timeEntry.findMany({
        where: { projectId },
        include: { employee: { select: { name: true, lastName: true } } },
        orderBy: { date: 'desc' },
      }),
      prisma.materialEntry.findMany({
        where: { projectId },
        orderBy: { date: 'desc' },
      }),
      prisma.subcontractorEntry.findMany({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.rentalEntry.findMany({
        where: { projectId },
        orderBy: { date: 'desc' },
      }),
    ]);

    // Collect all receipt URLs for auto-attachment
    const receiptUrls: string[] = [];
    for (const e of materialEntries) {
      if (e.receiptUrl) receiptUrls.push(e.receiptUrl);
    }
    for (const e of subcontractorEntries) {
      if (e.receiptUrl) receiptUrls.push(e.receiptUrl);
    }
    for (const e of rentalEntries) {
      if (e.receiptUrl) receiptUrls.push(e.receiptUrl);
    }

    const data: TmProjectDataResponse = {
      timeEntries: timeEntries.map((e) => ({
        employeeId: e.employeeId,
        employeeName: getFullName(e.employee),
        employeeFirstName: e.employee.name,
        employeeLastName: e.employee.lastName ?? '',
        date: e.date.toISOString(),
        standardTimeHours: e.standardTimeHours,
        overtimeHours: e.overtimeHours,
        doubleTimeHours: e.doubleTimeHours,
      })),
      materialEntries: materialEntries.map((e) => ({
        material: e.vendor,
        date: e.date.toISOString(),
        unitOfMeasure: e.description ?? null,
        quantity: 1,
        amount: e.amount,
        receiptUrl: e.receiptUrl ?? null,
      })),
      subcontractorEntries: subcontractorEntries.map((e) => ({
        subcontractor: e.subcontractorName,
        date: e.createdAt.toISOString(),
        amount: e.amount,
        receiptUrl: e.receiptUrl ?? null,
      })),
      equipmentEntries: rentalEntries.map((e) => ({
        equipment: e.vendor,
        date: e.date.toISOString(),
        quantity: 1,
        amount: e.amount,
        receiptUrl: e.receiptUrl ?? null,
      })),
      receiptUrls,
    };

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch T&M project data');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tm-sheets/equipment-options
 * Returns a deduplicated list of known equipment names for dropdown/typeahead.
 */
router.get('/equipment-options', requireAuth, async (_req, res) => {
  try {
    const [tmEquipment, rentalVendors] = await Promise.all([
      prisma.tmEquipmentEntry.findMany({
        where: { equipment: { not: '' } },
        select: { equipment: true },
        distinct: ['equipment'],
      }),
      prisma.rentalEntry.findMany({
        where: { vendor: { not: '' } },
        select: { vendor: true },
        distinct: ['vendor'],
      }),
    ]);

    const options = Array.from(
      new Set<string>([
        ...tmEquipment.map((entry) => entry.equipment.trim()),
        ...rentalVendors.map((entry) => entry.vendor.trim()),
      ]),
    )
      .filter((value) => value.length > 0)
      .sort((a, b) => a.localeCompare(b));

    res.json({ data: options });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch equipment options');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tm-sheets/:id/sign-page
 * Public endpoint - returns T&M sheet summary for sign page. Requires valid token in query.
 */
router.get('/:id/sign-page', async (req, res) => {
  try {
    const id = req.params.id as string;
    const token = (req.query.token as string) || '';

    if (!token) {
      res.status(400).json({ error: 'Token is required' });
      return;
    }

    const tokenRecord = await prisma.tmSignatureToken.findUnique({
      where: { token },
      include: {
        tmSheet: {
          include: includeFields,
        },
      },
    });

    if (!tokenRecord || tokenRecord.tmSheetId !== id) {
      res.status(404).json({ error: 'Invalid or expired link' });
      return;
    }

    if (tokenRecord.expiresAt < new Date()) {
      res.status(410).json({ error: 'This link has expired' });
      return;
    }

    const sheet = tokenRecord.tmSheet;
    if (sheet.signatureUrl) {
      res.status(400).json({ error: 'This T&M sheet has already been signed' });
      return;
    }

    const pictureUrls = await Promise.all(
      (sheet.pictureUrls as string[]).map((key) => getDownloadUrl(key)),
    );

    const data: TmSheetSignPageResponse = {
      id: sheet.id,
      tmNumber: sheet.tmNumber,
      projectName: sheet.project.name,
      projectJobNumber: sheet.project.jobNumber,
      customerName: sheet.project.customer.name,
      description: sheet.description,
      customerRepresentativeName: sheet.customerRepresentativeName,
      employees: sheet.employees.map((e: any) => ({
        id: e.id,
        employeeId: e.employeeId,
        employeeName: getFullName(e.employee),
        employeeFirstName: e.employee.name,
        employeeLastName: e.employee.lastName ?? '',
        date: e.date.toISOString(),
        straightTimeHours: e.straightTimeHours,
        overtimeHours: e.overtimeHours,
        doubleTimeHours: e.doubleTimeHours,
        rate: e.rate ?? null,
        amount: e.amount ?? null,
      })),
      equipment: sheet.equipment.map((e: any) => ({
        id: e.id,
        equipment: e.equipment,
        date: e.date.toISOString(),
        unitOfMeasure: e.unitOfMeasure ?? null,
        quantity: e.quantity,
      })),
      materials: sheet.materials.map((m: any) => ({
        id: m.id,
        material: m.material,
        date: m.date.toISOString(),
        unitOfMeasure: m.unitOfMeasure,
        quantity: m.quantity,
      })),
      subcontractors: sheet.subcontractors.map((s: any) => ({
        id: s.id,
        subcontractor: s.subcontractor,
        hours: s.hours,
        date: s.date.toISOString(),
      })),
      others: (sheet.others ?? []).map((o: any) => ({
        id: o.id,
        name: o.name,
        description: o.description ?? null,
        quantity: o.quantity,
        unitOfMeasure: o.unitOfMeasure ?? null,
        total: o.total ?? null,
        date: o.date.toISOString(),
      })),
      pictureUrls,
    };

    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch T&M sign page');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/signatures/customer-public
 * Public endpoint - captures customer signature via token. No auth required.
 */
router.post('/:id/signatures/customer-public', async (req, res) => {
  try {
    const id = req.params.id as string;
    const parsed = customerSignaturePublicSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const tokenRecord = await prisma.tmSignatureToken.findUnique({
      where: { token: parsed.data.token },
      include: {
        tmSheet: { include: includeFields },
        customerRepresentative: true,
      },
    });

    if (!tokenRecord || tokenRecord.tmSheetId !== id) {
      res.status(404).json({ error: 'Invalid or expired link' });
      return;
    }

    if (tokenRecord.expiresAt < new Date()) {
      res.status(410).json({ error: 'This link has expired' });
      return;
    }

    const sheet = tokenRecord.tmSheet;
    if (sheet.signatureUrl) {
      res.status(400).json({ error: 'This T&M sheet has already been signed' });
      return;
    }

    const hasSpectra = sheet.spectraSignatureUrl || sheet.spectraSignatureSkipped;
    if (!hasSpectra) {
      res
        .status(400)
        .json({ error: 'Spectra employee signature is required before customer can sign' });
      return;
    }

    const key = `signatures/tm-customer-${id}-${Date.now()}.png`;
    const signatureUrl = await uploadBase64File(parsed.data.signatureData, key);

    const rep = tokenRecord.customerRepresentative;
    const signerName =
      parsed.data.signerName ||
      rep?.name ||
      tokenRecord.recipientName ||
      sheet.customerRepresentativeName ||
      'Customer Representative';

    const recipientSet = new Set(sheet.emailRecipients.map((email) => email.toLowerCase()));
    if (sheet.customerRepresentativeEmail) {
      recipientSet.add(sheet.customerRepresentativeEmail.toLowerCase());
    }
    // Add the Spectra signer email
    if (sheet.spectraSignerEmployeeId) {
      const signer = await prisma.employee.findUnique({
        where: { id: sheet.spectraSignerEmployeeId },
        select: { companyEmail: true },
      });
      if (signer?.companyEmail) {
        recipientSet.add(signer.companyEmail.toLowerCase());
      }
    }

    const updated = await prisma.tmSheet.update({
      where: { id },
      data: {
        signatureUrl,
        signerName,
        emailRecipients: Array.from(recipientSet),
      },
      include: includeFields,
    });

    const creator = await prisma.user.findUnique({
      where: { id: sheet.createdByUserId },
      select: { email: true },
    });

    await sendFinalTmCopyEmail(updated, creator?.email ?? '');
    logger.info({ tmNumber: updated.tmNumber }, 'T&M sheet signed via public link');

    res.json({ data: { success: true, message: 'Signature submitted successfully' } });
  } catch (error) {
    logger.error({ error }, 'Failed to capture customer signature via public link');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tm-sheets/:id/pdf
 * Generates and downloads a PDF for a T&M sheet.
 * Query param `?preview=true` adds a "DRAFT - SIGNATURE PENDING" watermark
 * when the sheet is not yet complete (missing signatures).
 * Registered before GET /:id to avoid route conflict.
 */
router.get('/:id/pdf', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    // Allow creator or anyone with projects:view permission
    if (sheet.createdByUserId !== authReq.user.id) {
      const perms = authReq.user.employeeId
        ? await getEmployeePermissions(authReq.user.employeeId)
        : new Set<string>();
      const ownerBypass = authReq.user.employeeId
        ? await isWorkspaceOwner(authReq.user.employeeId)
        : false;
      if (!perms.has(PERMISSIONS.PROJECTS_VIEW) && !ownerBypass) {
        res.status(403).json({ error: 'You do not have permission to download this T&M sheet' });
        return;
      }
    }

    const isPreview = req.query.preview === 'true';
    const isComplete = getTmSheetStatus(sheet) === 'COMPLETE';
    const useWatermark = isPreview && !isComplete;

    const pdfData = await buildPdfData(sheet);
    const pdfBuffer = await generateTmSheetPdf(pdfData, useWatermark);

    const filename = `TM-Tag-${sheet.tmNumber}-${sheet.project.jobNumber}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (error) {
    logger.error({ error }, 'Failed to generate T&M sheet PDF');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/finalize
 * Finalizes a draft T&M sheet: generates PDF and sends email.
 */
router.post('/:id/finalize', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'You can only finalize your own T&M sheets' });
      return;
    }

    if (!sheet.isDraft) {
      res.status(400).json({ error: 'T&M sheet is already finalized' });
      return;
    }

    const updated = await prisma.tmSheet.update({
      where: { id },
      data: { isDraft: false },
      include: includeFields,
    });

    // Finalize locks editing and starts signature workflow. No email is sent here.
    // User explicitly sends "Email for Signature" from the Customer Signature page.

    res.json({ data: await mapTmSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to finalize T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/unfinalize
 * Reverts a finalized T&M sheet back to draft so it can be edited.
 * Preserves the employee signature. Deletes pending signature request tokens.
 * Only allowed before the customer signature has been captured or skipped.
 */
router.post('/:id/unfinalize', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can edit this T&M sheet' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'T&M sheet is already a draft' });
      return;
    }

    if (sheet.signatureUrl || sheet.customerSignatureSkipped) {
      res
        .status(400)
        .json({ error: 'Cannot edit after customer signature has been captured or skipped' });
      return;
    }

    // Delete any pending signature tokens
    await prisma.tmSignatureToken.deleteMany({ where: { tmSheetId: id } });

    // Revert to draft — preserve employee signature so it carries through editing
    const updated = await prisma.tmSheet.update({
      where: { id },
      data: { isDraft: true },
      include: includeFields,
    });

    res.json({ data: await mapTmSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to unfinalize T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/signatures/skip-customer
 * Completes the T&M sheet without customer signature. Sends final PDF to recipients.
 */
router.post('/:id/signatures/skip-customer', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can skip customer signature' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'Finalize the T&M sheet first' });
      return;
    }

    if (sheet.signatureUrl) {
      res.status(400).json({ error: 'Customer signature already captured' });
      return;
    }

    const hasSpectra = sheet.spectraSignatureUrl || sheet.spectraSignatureSkipped;
    if (!hasSpectra) {
      res.status(400).json({ error: 'Employee signature (or skip) is required first' });
      return;
    }

    const updated = await prisma.tmSheet.update({
      where: { id },
      data: { customerSignatureSkipped: true },
      include: includeFields,
    });

    const creator = await prisma.user.findUnique({
      where: { id: sheet.createdByUserId },
      select: { email: true },
    });

    await sendFinalTmCopyEmail(updated, creator?.email ?? '');
    logger.info({ tmNumber: updated.tmNumber }, 'T&M sheet completed without customer signature');

    res.json({ data: await mapTmSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to skip customer signature');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/signatures/skip-employee
 * Skips the Spectra employee signature and proceeds to customer signature step.
 */
router.post('/:id/signatures/skip-employee', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can skip employee signature' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'Finalize the T&M sheet first' });
      return;
    }

    if (sheet.spectraSignatureUrl) {
      res.status(400).json({ error: 'Employee signature already captured' });
      return;
    }

    await prisma.tmSheet.update({
      where: { id },
      data: { spectraSignatureSkipped: true },
      include: includeFields,
    });

    res.json({ data: { success: true, message: 'Employee signature skipped' } });
  } catch (error) {
    logger.error({ error }, 'Failed to skip employee signature');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/signatures/employee
 * Captures the Spectra employee signature on a finalized T&M sheet.
 */
router.post('/:id/signatures/employee', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;
    const parsed = tmEmployeeSignatureSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can capture signatures' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'Finalize the T&M sheet before collecting signatures' });
      return;
    }

    const resolvedEmployeeId =
      parsed.data.employeeId ?? sheet.spectraSignerEmployeeId ?? authReq.user.employeeId ?? null;

    if (!resolvedEmployeeId) {
      res.status(400).json({ error: 'A Spectra signer must be selected' });
      return;
    }

    const signerEmployee = await prisma.employee.findUnique({
      where: { id: resolvedEmployeeId },
      select: { id: true, name: true, companyEmail: true },
    });
    if (!signerEmployee) {
      res.status(400).json({ error: 'Spectra signer employee not found' });
      return;
    }

    const key = `signatures/tm-spectra-${id}-${Date.now()}.png`;
    const spectraSignatureUrl = await uploadBase64File(parsed.data.signatureData, key);

    // Add signer email to recipients
    const recipientSet = new Set<string>(sheet.emailRecipients.map((e) => e.toLowerCase()));
    if (signerEmployee.companyEmail) {
      recipientSet.add(signerEmployee.companyEmail.toLowerCase());
    }

    const updated = await prisma.tmSheet.update({
      where: { id },
      data: {
        spectraSignerEmployeeId: signerEmployee.id,
        spectraSignerName: signerEmployee.name,
        spectraSignatureUrl,
        emailRecipients: Array.from(recipientSet),
      },
      include: includeFields,
    });

    res.json({ data: await mapTmSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to capture Spectra signature for T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/signatures/customer
 * Captures customer signature, marks the sheet complete, and emails signed PDF.
 */
router.post('/:id/signatures/customer', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;
    const parsed = tmCustomerSignatureSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'Only the creator can capture signatures' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'Finalize the T&M sheet before collecting signatures' });
      return;
    }

    const hasSpectra = sheet.spectraSignatureUrl || sheet.spectraSignatureSkipped;
    if (!hasSpectra) {
      res.status(400).json({ error: 'Spectra employee signature is required first (or skip it)' });
      return;
    }

    const key = `signatures/tm-customer-${id}-${Date.now()}.png`;
    const signatureUrl = await uploadBase64File(parsed.data.signatureData, key);

    // If a customer rep ID was provided, resolve and set the customer rep fields
    let customerRepData: Record<string, string | null> = {};
    if (parsed.data.customerRepresentativeId) {
      const rep = await prisma.customerRepresentative.findUnique({
        where: { id: parsed.data.customerRepresentativeId },
      });
      if (rep) {
        customerRepData = {
          customerRepresentativeName: rep.name,
          customerRepresentativeEmail: rep.email,
          customerRepresentativePhoneNumber: rep.phoneNumber,
        };
      }
    } else if (parsed.data.signerName) {
      // Manual rep entry — use provided name, email, phone
      customerRepData = {
        customerRepresentativeName: parsed.data.signerName,
        customerRepresentativeEmail: parsed.data.customerRepresentativeEmail ?? null,
        customerRepresentativePhoneNumber: parsed.data.customerRepresentativePhoneNumber ?? null,
      };
    }

    const recipientSet = new Set<string>(sheet.emailRecipients.map((email) => email.toLowerCase()));
    // Add the customer rep email
    const customerEmail =
      customerRepData.customerRepresentativeEmail ?? sheet.customerRepresentativeEmail;
    if (customerEmail) {
      recipientSet.add(customerEmail.toLowerCase());
    }
    // Add the Spectra signer email
    if (sheet.spectraSignerEmployeeId) {
      const signer = await prisma.employee.findUnique({
        where: { id: sheet.spectraSignerEmployeeId },
        select: { companyEmail: true },
      });
      if (signer?.companyEmail) {
        recipientSet.add(signer.companyEmail.toLowerCase());
      }
    }
    for (const extraRecipient of parsed.data.additionalRecipients ?? []) {
      recipientSet.add(extraRecipient.toLowerCase());
    }

    const signerName =
      parsed.data.signerName ??
      customerRepData.customerRepresentativeName ??
      sheet.signerName ??
      sheet.customerRepresentativeName ??
      'Customer Representative';

    const updated = await prisma.tmSheet.update({
      where: { id },
      data: {
        ...customerRepData,
        signatureUrl,
        signerName,
        emailRecipients: Array.from(recipientSet),
      },
      include: includeFields,
    });

    await sendFinalTmCopyEmail(updated, authReq.user.email);
    logger.info(
      {
        tmNumber: updated.tmNumber,
        recipientCount: collectRecipients(authReq.user.email, updated.emailRecipients).length,
      },
      'Signed T&M final copy emailed',
    );

    res.json({ data: await mapTmSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to capture customer signature for T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/send-signature-request
 * Sends signature request email with sign link to selected customer representative.
 */
router.post('/:id/send-signature-request', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;
    const parsed = sendSignatureRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: { ...includeFields, project: { include: { customer: true } } },
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    const canManage = await canManageTmSheet(authReq, sheet.createdByUserId);
    if (!canManage) {
      res.status(403).json({ error: 'Insufficient permissions to send signature request' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'T&M sheet must be finalized first' });
      return;
    }

    if (sheet.signatureUrl) {
      res.status(400).json({ error: 'T&M sheet is already signed by customer' });
      return;
    }

    let recipientEmail: string;
    let recipientName: string;
    let repId: number | null = null;

    if (parsed.data.customerRepresentativeId) {
      const rep = await prisma.customerRepresentative.findFirst({
        where: {
          id: parsed.data.customerRepresentativeId,
          customerId: sheet.project.customer.id,
          canSignTm: true,
        },
      });

      if (!rep) {
        res.status(400).json({ error: 'Invalid customer representative' });
        return;
      }

      recipientEmail = rep.email;
      recipientName = rep.name;
      repId = rep.id;

      await prisma.tmSheet.update({
        where: { id },
        data: {
          customerRepresentativeName: rep.name,
          customerRepresentativeEmail: rep.email,
          customerRepresentativePhoneNumber: rep.phoneNumber,
        },
      });
    } else {
      recipientEmail = parsed.data.email!;
      recipientName = parsed.data.name ?? '';

      await prisma.tmSheet.update({
        where: { id },
        data: {
          customerRepresentativeName: recipientName || null,
          customerRepresentativeEmail: recipientEmail,
        },
      });
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + SIGNATURE_TOKEN_EXPIRY_DAYS);

    await prisma.tmSignatureToken.create({
      data: {
        tmSheetId: id,
        customerRepresentativeId: repId ?? undefined,
        recipientEmail: repId ? undefined : recipientEmail,
        recipientName: repId ? undefined : recipientName || undefined,
        token,
        expiresAt,
      },
    });

    const pwaUrl = process.env.PWA_URL || process.env.WEB_URL || '[REDACTED]';
    const signUrl = `${pwaUrl}/tm-sign/${id}?token=${token}`;

    await sendSignatureRequestEmailWithLink(sheet, recipientEmail, recipientName, signUrl);

    res.json({
      data: {
        success: true,
        message: 'Signature request sent',
        sentTo: recipientEmail,
      },
    });
  } catch (error) {
    logger.error({ error }, 'Failed to send T&M signature request');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/redistribute-signature
 * Re-sends signature request email with sign link. Uses sheet's customer rep.
 */
router.post('/:id/redistribute-signature', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;
    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    const canManage = await canManageTmSheet(authReq, sheet.createdByUserId);
    if (!canManage) {
      res.status(403).json({ error: 'Insufficient permissions to redistribute signature request' });
      return;
    }

    if (sheet.isDraft) {
      res.status(400).json({ error: 'T&M sheet must be finalized first' });
      return;
    }

    if (sheet.signatureUrl) {
      res.status(400).json({ error: 'T&M sheet is already fully signed' });
      return;
    }

    if (!sheet.customerRepresentativeEmail) {
      res.status(400).json({
        error: 'No customer representative set. Use "Email for Signature" to select one first.',
      });
      return;
    }

    // Try to find matching customer rep; if not found, use sheet values directly
    const customerId =
      (sheet.project as { customerId?: number }).customerId ?? sheet.project.customer?.id;
    const rep = customerId
      ? await prisma.customerRepresentative.findFirst({
          where: {
            email: sheet.customerRepresentativeEmail,
            customerId,
            canSignTm: true,
          },
        })
      : null;

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + SIGNATURE_TOKEN_EXPIRY_DAYS);

    await prisma.tmSignatureToken.create({
      data: {
        tmSheetId: id,
        customerRepresentativeId: rep?.id ?? undefined,
        recipientEmail: rep ? undefined : sheet.customerRepresentativeEmail,
        recipientName: rep ? undefined : sheet.customerRepresentativeName,
        token,
        expiresAt,
      },
    });

    const recipientEmail = sheet.customerRepresentativeEmail;
    const recipientName = sheet.customerRepresentativeName ?? '';
    const pwaUrl = process.env.PWA_URL || process.env.WEB_URL || '[REDACTED]';
    const signUrl = `${pwaUrl}/tm-sign/${id}?token=${token}`;

    await sendSignatureRequestEmailWithLink(sheet, recipientEmail, recipientName, signUrl);

    const data: TmActionResponse = {
      success: true,
      message: 'Signature request re-sent',
    };
    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to redistribute T&M signature request');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets/:id/redistribute-final-copy
 * Re-sends signed T&M PDF to all recipients.
 */
router.post('/:id/redistribute-final-copy', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;
    const parsed = redistributeTmFinalCopySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    const canManage = await canManageTmSheet(authReq, sheet.createdByUserId);
    if (!canManage) {
      res.status(403).json({ error: 'Insufficient permissions to redistribute final copy' });
      return;
    }

    const hasSpectra = sheet.spectraSignatureUrl || sheet.spectraSignatureSkipped;
    const hasCustomer = sheet.signatureUrl || sheet.customerSignatureSkipped;
    if (sheet.isDraft || !hasSpectra || !hasCustomer) {
      res
        .status(400)
        .json({ error: 'T&M sheet must be complete before redistributing final copy' });
      return;
    }

    const newRecipients = parsed.data.additionalRecipients ?? [];

    // Save new recipients to the sheet
    let sheetForSend = sheet;
    if (newRecipients.length > 0) {
      const recipientSet = new Set(sheet.emailRecipients.map((email) => email.toLowerCase()));
      for (const email of newRecipients) {
        recipientSet.add(email.toLowerCase());
      }

      sheetForSend = await prisma.tmSheet.update({
        where: { id },
        data: { emailRecipients: Array.from(recipientSet) },
        include: includeFields,
      });
    }

    // When adding new recipients, only send to them; otherwise re-send to all
    const pdfData = await buildPdfData(sheetForSend);
    const pdfBuffer = await generateTmSheetPdf(pdfData);
    const filename = `TM-Tag-${sheetForSend.tmNumber}-${sheetForSend.project.jobNumber}.pdf`;
    const sendTo =
      newRecipients.length > 0
        ? newRecipients
        : collectRecipients(authReq.user.email, sheetForSend.emailRecipients);

    const ccRecipients =
      newRecipients.length > 0
        ? undefined
        : collectCcRecipients(sheetForSend.emailCcRecipients ?? []);

    await sendEmail({
      to: sendTo,
      cc: ccRecipients?.length ? ccRecipients : undefined,
      subject: `T&M Tag #${sheetForSend.tmNumber} - ${sheetForSend.project.jobNumber} - ${sheetForSend.project.name}`,
      html: `<p>Please find attached the signed Time and Material Tag #${sheetForSend.tmNumber} for project ${sheetForSend.project.jobNumber} - ${sheetForSend.project.name}.</p>`,
      attachments: [{ filename, content: pdfBuffer, contentType: 'application/pdf' }],
    });

    const data: TmActionResponse = {
      success: true,
      message:
        newRecipients.length > 0
          ? `Final copy sent to ${newRecipients.join(', ')}`
          : 'Final signed copy re-sent',
    };
    res.json({ data });
  } catch (error) {
    logger.error({ error }, 'Failed to redistribute T&M final copy');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tm-sheets/:id
 * Returns a single T&M sheet by ID. Creators and project-view users can access it.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({
      where: { id },
      include: includeFields,
    });

    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    const canManage = await canManageTmSheet(authReq, sheet.createdByUserId);
    if (!canManage) {
      res.status(403).json({ error: 'You do not have permission to view this T&M sheet' });
      return;
    }

    res.json({ data: await mapTmSheet(sheet) });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/tm-sheets
 * Creates a new T&M sheet with employees, equipment, subcontractors, and materials.
 * For drafts, saves editable data only. For non-drafts, starts signature workflow.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const parsed = createTmSheetSchema.safeParse(req.body);
    if (!parsed.success) {
      logger.warn(
        { validationErrors: parsed.error.flatten() },
        'T&M sheet creation validation failed',
      );
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const {
      employees,
      equipment,
      subcontractors,
      materials,
      others,
      signatureData,
      spectraSignatureData,
      ...sheetData
    } = parsed.data;

    // Validate dates are not empty strings (would produce Invalid Date)
    const invalidEmployeeDates = employees?.filter(
      (e) => !e.date || isNaN(new Date(e.date).getTime()),
    );
    if (invalidEmployeeDates?.length) {
      logger.warn(
        { invalidEntries: invalidEmployeeDates },
        'T&M sheet has employee entries with invalid dates',
      );
      res.status(400).json({ error: 'All employee entries must have a valid date' });
      return;
    }
    const invalidEquipmentDates = equipment?.filter(
      (e) => !e.date || isNaN(new Date(e.date).getTime()),
    );
    if (invalidEquipmentDates?.length) {
      res.status(400).json({ error: 'All equipment entries must have a valid date' });
      return;
    }
    const invalidMaterialDates = materials?.filter(
      (m) => !m.date || isNaN(new Date(m.date).getTime()),
    );
    if (invalidMaterialDates?.length) {
      res.status(400).json({ error: 'All material entries must have a valid date' });
      return;
    }
    const invalidSubDates = subcontractors?.filter(
      (s) => !s.date || isNaN(new Date(s.date).getTime()),
    );
    if (invalidSubDates?.length) {
      res.status(400).json({ error: 'All subcontractor entries must have a valid date' });
      return;
    }
    const invalidOtherDates = others?.filter((o) => !o.date || isNaN(new Date(o.date).getTime()));
    if (invalidOtherDates?.length) {
      res.status(400).json({ error: 'All other entries must have a valid date' });
      return;
    }

    // Verify project exists and get customerId for spectra rep lookup
    const project = await prisma.project.findUnique({
      where: { id: sheetData.projectId },
      select: { id: true, customerId: true },
    });
    if (!project) {
      logger.warn(
        { projectId: sheetData.projectId },
        'T&M sheet creation failed: project not found',
      );
      res.status(400).json({ error: `Project with ID ${sheetData.projectId} not found` });
      return;
    }

    // Auto-populate customer representatives as email To recipients
    const customerReps = await prisma.customerRepresentative.findMany({
      where: { customerId: project.customerId, canReceiveTmEmail: true },
      select: { email: true },
    });
    const customerRepEmails = customerReps
      .map((r) => r.email)
      .filter((email): email is string => !!email);
    if (customerRepEmails.length > 0) {
      const existingTo = (sheetData.emailRecipients ?? []).map((e) => e.toLowerCase());
      const toSet = new Set(existingTo);
      for (const email of customerRepEmails) {
        toSet.add(email.toLowerCase());
      }
      sheetData.emailRecipients = Array.from(toSet);
    }

    // Auto-populate spectra representatives as email CC recipients
    const spectraReps = await prisma.customerSpectraRepresentative.findMany({
      where: { customerId: project.customerId },
      include: { employee: { select: { companyEmail: true, name: true, lastName: true } } },
    });
    const spectraRepEmails = spectraReps
      .map((r) => r.employee.companyEmail)
      .filter((email): email is string => !!email);
    if (spectraRepEmails.length > 0) {
      const existingCc = (sheetData.emailCcRecipients ?? []).map((e) => e.toLowerCase());
      const ccSet = new Set(existingCc);
      for (const email of spectraRepEmails) {
        ccSet.add(email.toLowerCase());
      }
      sheetData.emailCcRecipients = Array.from(ccSet);
    }

    // Verify all employee IDs exist
    if (employees?.length) {
      const employeeIds = [...new Set(employees.map((e) => e.employeeId))];
      const found = await prisma.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { id: true },
      });
      const foundIds = new Set(found.map((e) => e.id));
      const missing = employeeIds.filter((id) => !foundIds.has(id));
      if (missing.length) {
        logger.warn(
          { missingEmployeeIds: missing },
          'T&M sheet creation failed: employees not found',
        );
        res.status(400).json({ error: `Employee(s) not found: ${missing.join(', ')}` });
        return;
      }
    }

    // Upload customer signature if provided
    let signatureUrl: string | null = null;
    if (signatureData) {
      try {
        const key = `signatures/tm-${Date.now()}.png`;
        signatureUrl = await uploadBase64File(signatureData, key);
      } catch (error) {
        logger.error({ error }, 'Failed to upload customer signature for T&M sheet');
        res.status(500).json({ error: 'Failed to upload customer signature' });
        return;
      }
    }

    // Upload spectra signer signature if provided
    let spectraSignatureUrl: string | null = null;
    if (spectraSignatureData) {
      try {
        const key = `signatures/tm-spectra-${Date.now()}.png`;
        spectraSignatureUrl = await uploadBase64File(spectraSignatureData, key);
      } catch (error) {
        logger.error({ error }, 'Failed to upload Spectra signature for T&M sheet');
        res.status(500).json({ error: 'Failed to upload Spectra employee signature' });
        return;
      }
    }

    // Look up spectra signer name if employeeId provided
    let spectraSignerName: string | null = null;
    if (sheetData.spectraSignerEmployeeId) {
      const emp = await prisma.employee.findUnique({
        where: { id: sheetData.spectraSignerEmployeeId },
        select: { name: true },
      });
      if (!emp) {
        logger.warn(
          { spectraSignerEmployeeId: sheetData.spectraSignerEmployeeId },
          'T&M sheet creation: Spectra signer employee not found',
        );
        res.status(400).json({ error: 'Spectra signer employee not found' });
        return;
      }
      spectraSignerName = emp.name;
    }

    logger.info(
      {
        projectId: sheetData.projectId,
        employeeCount: employees?.length ?? 0,
        equipmentCount: equipment?.length ?? 0,
        materialCount: materials?.length ?? 0,
        subcontractorCount: subcontractors?.length ?? 0,
        otherCount: others?.length ?? 0,
        isDraft: sheetData.isDraft ?? false,
        userId: authReq.user.id,
      },
      'Creating T&M sheet',
    );

    const sheet = await prisma.tmSheet.create({
      data: {
        project: { connect: { id: sheetData.projectId } },
        description: sheetData.description ?? null,
        pictureUrls: sheetData.pictureUrls ?? [],
        laborPhotos: sheetData.laborPhotos ?? [],
        materialPhotos: sheetData.materialPhotos ?? [],
        equipmentPhotos: sheetData.equipmentPhotos ?? [],
        subcontractorPhotos: sheetData.subcontractorPhotos ?? [],
        otherPhotos: sheetData.otherPhotos ?? [],
        customerRepresentativeName: sheetData.customerRepresentativeName ?? null,
        customerRepresentativeEmail: sheetData.customerRepresentativeEmail ?? null,
        customerRepresentativePhoneNumber: sheetData.customerRepresentativePhoneNumber ?? null,
        signatureUrl,
        signerName: sheetData.signerName ?? null,
        spectraSignerEmployee: sheetData.spectraSignerEmployeeId
          ? { connect: { id: sheetData.spectraSignerEmployeeId } }
          : undefined,
        spectraSignerName,
        spectraSignatureUrl,
        emailRecipients: sheetData.emailRecipients ?? [],
        emailCcRecipients: sheetData.emailCcRecipients ?? [],
        createdByUserId: authReq.user.id,
        isDraft: sheetData.isDraft ?? false,
        isComplete: sheetData.isComplete ?? false,
        employees: employees?.length
          ? {
              create: employees.map((e) => ({
                employee: { connect: { id: e.employeeId } },
                date: new Date(e.date),
                straightTimeHours: e.straightTimeHours ?? 0,
                overtimeHours: e.overtimeHours ?? 0,
                doubleTimeHours: e.doubleTimeHours ?? 0,
                rate: e.rate ?? null,
                amount: e.amount ?? null,
              })),
            }
          : undefined,
        equipment: equipment?.length
          ? {
              create: equipment.map((e) => ({
                equipment: e.equipment,
                date: new Date(e.date),
                unitOfMeasure: e.unitOfMeasure ?? null,
                quantity: e.quantity ?? 1,
              })),
            }
          : undefined,
        subcontractors: subcontractors?.length
          ? {
              create: subcontractors.map((s) => ({
                subcontractor: s.subcontractor,
                hours: s.hours ?? null,
                date: new Date(s.date),
              })),
            }
          : undefined,
        materials: materials?.length
          ? {
              create: materials.map((m) => ({
                material: m.material,
                date: new Date(m.date),
                unitOfMeasure: m.unitOfMeasure ?? null,
                quantity: m.quantity ?? 1,
              })),
            }
          : undefined,
        others: others?.length
          ? {
              create: others.map((o) => ({
                name: o.name,
                description: o.description ?? null,
                quantity: o.quantity ?? 1,
                unitOfMeasure: o.unitOfMeasure ?? null,
                total: o.total ?? null,
                date: new Date(o.date),
              })),
            }
          : undefined,
      },
      include: includeFields,
    });

    logger.info({ tmNumber: sheet.tmNumber, sheetId: sheet.id }, 'T&M sheet created successfully');

    // For non-drafts with both signatures already present, send final copy.
    // Signature request emails are NOT auto-sent — the user must explicitly
    // click "Send Email for Signature" from the customer signature step.
    if (!sheet.isDraft && sheet.signatureUrl && sheet.spectraSignatureUrl) {
      await sendFinalTmCopyEmail(sheet, authReq.user.email);
    }

    res.status(201).json({ data: await mapTmSheet(sheet) });
  } catch (error) {
    logger.error(
      { error, stack: error instanceof Error ? error.stack : undefined },
      'Failed to create T&M sheet',
    );
    const message = error instanceof Error ? error.message : 'Internal server error';
    res.status(500).json({ error: message });
  }
});

/**
 * PUT /api/tm-sheets/:id
 * Edits own T&M sheet.
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({ where: { id } });
    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'You can only edit your own T&M sheets' });
      return;
    }

    if (!sheet.isDraft) {
      res.status(400).json({ error: 'Finalized T&M sheets are locked and cannot be edited' });
      return;
    }

    const parsed = updateTmSheetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation error', details: parsed.error.flatten() });
      return;
    }

    const {
      employees,
      equipment,
      subcontractors,
      materials,
      others,
      signatureData,
      spectraSignatureData,
      ...sheetData
    } = parsed.data;

    // Upload customer signature if provided
    let signatureUrl: string | undefined;
    if (signatureData) {
      const key = `signatures/tm-${id}-${Date.now()}.png`;
      signatureUrl = await uploadBase64File(signatureData, key);
    }

    // Upload spectra signer signature if provided
    let spectraSignatureUrl: string | undefined;
    if (spectraSignatureData) {
      const key = `signatures/tm-spectra-${id}-${Date.now()}.png`;
      spectraSignatureUrl = await uploadBase64File(spectraSignatureData, key);
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (employees !== undefined) {
        await tx.tmEmployeeEntry.deleteMany({ where: { tmSheetId: id } });
        if (employees.length > 0) {
          await tx.tmEmployeeEntry.createMany({
            data: employees.map((e) => ({
              tmSheetId: id,
              employeeId: e.employeeId,
              date: new Date(e.date),
              straightTimeHours: e.straightTimeHours ?? 0,
              overtimeHours: e.overtimeHours ?? 0,
              doubleTimeHours: e.doubleTimeHours ?? 0,
              rate: e.rate ?? null,
              amount: e.amount ?? null,
            })),
          });
        }
      }

      if (equipment !== undefined) {
        await tx.tmEquipmentEntry.deleteMany({ where: { tmSheetId: id } });
        if (equipment.length > 0) {
          await tx.tmEquipmentEntry.createMany({
            data: equipment.map((e) => ({
              tmSheetId: id,
              equipment: e.equipment,
              date: new Date(e.date),
              unitOfMeasure: e.unitOfMeasure ?? null,
              quantity: e.quantity ?? 1,
            })),
          });
        }
      }

      if (subcontractors !== undefined) {
        await tx.tmSubcontractorEntry.deleteMany({ where: { tmSheetId: id } });
        if (subcontractors.length > 0) {
          await tx.tmSubcontractorEntry.createMany({
            data: subcontractors.map((s) => ({
              tmSheetId: id,
              subcontractor: s.subcontractor,
              hours: s.hours ?? null,
              date: new Date(s.date),
            })),
          });
        }
      }

      if (materials !== undefined) {
        await tx.tmMaterialEntry.deleteMany({ where: { tmSheetId: id } });
        if (materials.length > 0) {
          await tx.tmMaterialEntry.createMany({
            data: materials.map((m) => ({
              tmSheetId: id,
              material: m.material,
              date: new Date(m.date),
              unitOfMeasure: m.unitOfMeasure ?? null,
              quantity: m.quantity ?? 1,
            })),
          });
        }
      }

      if (others !== undefined) {
        await tx.tmOtherEntry.deleteMany({ where: { tmSheetId: id } });
        if (others.length > 0) {
          await tx.tmOtherEntry.createMany({
            data: others.map((o) => ({
              tmSheetId: id,
              name: o.name,
              description: o.description ?? null,
              quantity: o.quantity ?? 1,
              unitOfMeasure: o.unitOfMeasure ?? null,
              total: o.total ?? null,
              date: new Date(o.date),
            })),
          });
        }
      }

      const updateData: Record<string, unknown> = {};
      if (sheetData.projectId !== undefined) updateData.projectId = sheetData.projectId;
      if (sheetData.description !== undefined) updateData.description = sheetData.description;
      if (sheetData.pictureUrls !== undefined) updateData.pictureUrls = sheetData.pictureUrls;
      if (sheetData.laborPhotos !== undefined) updateData.laborPhotos = sheetData.laborPhotos;
      if (sheetData.materialPhotos !== undefined)
        updateData.materialPhotos = sheetData.materialPhotos;
      if (sheetData.equipmentPhotos !== undefined)
        updateData.equipmentPhotos = sheetData.equipmentPhotos;
      if (sheetData.subcontractorPhotos !== undefined)
        updateData.subcontractorPhotos = sheetData.subcontractorPhotos;
      if (sheetData.otherPhotos !== undefined) updateData.otherPhotos = sheetData.otherPhotos;
      if (sheetData.customerRepresentativeName !== undefined)
        updateData.customerRepresentativeName = sheetData.customerRepresentativeName;
      if (sheetData.customerRepresentativeEmail !== undefined)
        updateData.customerRepresentativeEmail = sheetData.customerRepresentativeEmail;
      if (sheetData.customerRepresentativePhoneNumber !== undefined)
        updateData.customerRepresentativePhoneNumber = sheetData.customerRepresentativePhoneNumber;
      if (sheetData.emailRecipients !== undefined)
        updateData.emailRecipients = sheetData.emailRecipients;
      if (sheetData.emailCcRecipients !== undefined)
        updateData.emailCcRecipients = sheetData.emailCcRecipients;
      if (signatureUrl !== undefined) updateData.signatureUrl = signatureUrl;
      if (sheetData.signerName !== undefined) updateData.signerName = sheetData.signerName;
      if (sheetData.isComplete !== undefined) updateData.isComplete = sheetData.isComplete;
      if (sheetData.spectraSignerEmployeeId !== undefined) {
        updateData.spectraSignerEmployeeId = sheetData.spectraSignerEmployeeId;
        if (sheetData.spectraSignerEmployeeId) {
          const emp = await tx.employee.findUnique({
            where: { id: sheetData.spectraSignerEmployeeId },
            select: { name: true },
          });
          updateData.spectraSignerName = emp?.name ?? null;
        } else {
          updateData.spectraSignerName = null;
        }
      }
      if (spectraSignatureUrl !== undefined) updateData.spectraSignatureUrl = spectraSignatureUrl;

      return tx.tmSheet.update({
        where: { id },
        data: updateData,
        include: includeFields,
      });
    });

    res.json({ data: await mapTmSheet(updated) });
  } catch (error) {
    logger.error({ error }, 'Failed to update T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/tm-sheets/:id
 * Deletes own T&M sheet.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const id = req.params.id as string;

    const sheet = await prisma.tmSheet.findUnique({ where: { id } });
    if (!sheet) {
      res.status(404).json({ error: 'T&M sheet not found' });
      return;
    }

    if (sheet.createdByUserId !== authReq.user.id) {
      res.status(403).json({ error: 'You can only delete your own T&M sheets' });
      return;
    }

    await prisma.tmSheet.delete({ where: { id } });
    res.json({ data: { success: true } });
  } catch (error) {
    logger.error({ error }, 'Failed to delete T&M sheet');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
